import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Client, type InArgs, type Row } from '@libsql/client';
import bcrypt from 'bcryptjs';

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;
let seededAdmin = false;

export interface DbWrapper {
  raw: Client;
  get<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T[]>;
  run(
    sql: string,
    args?: InArgs
  ): Promise<{ lastInsertRowid: number; rowsAffected: number }>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T>;
}

export interface DbTx {
  get<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, args?: InArgs): Promise<T[]>;
  run(
    sql: string,
    args?: InArgs
  ): Promise<{ lastInsertRowid: number; rowsAffected: number }>;
}

function rowToPlain<T>(row: Row): T {
  const obj: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    const val = (row as Record<string, unknown>)[key];
    obj[key] = typeof val === 'bigint' ? Number(val) : val;
  }
  return obj as T;
}

function resolveClientConfig(): { url: string; authToken?: string } {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (tursoUrl) {
    return { url: tursoUrl, authToken: tursoToken };
  }

  const customDbPath = process.env.DB_PATH?.trim();
  if (customDbPath === ':memory:') {
    return { url: ':memory:' };
  }

  // On Vercel serverless without TURSO_DATABASE_URL, /tmp is the only writable path
  const defaultPath = process.env.VERCEL
    ? '/tmp/bloodlink.db'
    : path.resolve(process.cwd(), 'data', 'bloodlink.db');
  const dbPath = customDbPath || defaultPath;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return { url: `file:${dbPath}` };
}

function wrapClient(client: Client): DbWrapper {
  return {
    raw: client,
    async get<T = Record<string, unknown>>(sql: string, args: InArgs = []) {
      const res = await client.execute({ sql, args });
      if (!res.rows.length) return undefined;
      return rowToPlain<T>(res.rows[0]);
    },
    async all<T = Record<string, unknown>>(sql: string, args: InArgs = []) {
      const res = await client.execute({ sql, args });
      return res.rows.map((r) => rowToPlain<T>(r));
    },
    async run(sql: string, args: InArgs = []) {
      const res = await client.execute({ sql, args });
      return {
        lastInsertRowid:
          res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
        rowsAffected: res.rowsAffected ?? 0,
      };
    },
    async exec(sql: string) {
      await client.executeMultiple(sql);
    },
    async transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
      const tx = await client.transaction('write');
      try {
        const txWrapper: DbTx = {
          async get<R = Record<string, unknown>>(sql: string, args: InArgs = []) {
            const res = await tx.execute({ sql, args });
            if (!res.rows.length) return undefined;
            return rowToPlain<R>(res.rows[0]);
          },
          async all<R = Record<string, unknown>>(sql: string, args: InArgs = []) {
            const res = await tx.execute({ sql, args });
            return res.rows.map((r) => rowToPlain<R>(r));
          },
          async run(sql: string, args: InArgs = []) {
            const res = await tx.execute({ sql, args });
            return {
              lastInsertRowid:
                res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
              rowsAffected: res.rowsAffected ?? 0,
            };
          },
        };
        const result = await fn(txWrapper);
        await tx.commit();
        return result;
      } catch (err) {
        await tx.rollback();
        throw err;
      }
    },
  };
}

export async function getDb(): Promise<DbWrapper> {
  if (!clientInstance) {
    const cfg = resolveClientConfig();
    if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
      console.warn(
        '[BloodLink] Running on Vercel without TURSO_DATABASE_URL; falling back to ephemeral /tmp/bloodlink.db.'
      );
    }
    clientInstance = createClient(cfg);
  }

  const db = wrapClient(clientInstance);

  if (!initPromise) {
    initPromise = (async () => {
      await initSchema(db);
      if (!seededAdmin) {
        await seedAdminUser(db);
        seededAdmin = true;
      }
      if (process.env.SKIP_DEMO_SEED !== '1') {
        await seedSampleTestData(db);
      }
    })();
  }

  await initPromise;
  return db;
}

export async function initSchema(db: DbWrapper): Promise<void> {
  await db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('donor', 'patient', 'admin')) DEFAULT 'donor',
      account_mode TEXT NOT NULL DEFAULT 'donor_finder',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      facebook_url TEXT,
      division TEXT NOT NULL,
      district TEXT NOT NULL,
      upazila TEXT NOT NULL,
      area TEXT NOT NULL,
      full_address_private TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      last_donation_date TEXT,
      donation_type TEXT NOT NULL CHECK(donation_type IN ('free', 'compensated')) DEFAULT 'free',
      availability TEXT NOT NULL CHECK(availability IN ('available', 'unavailable')) DEFAULT 'available',
      public_consent INTEGER NOT NULL DEFAULT 1,
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      guardian_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      required_blood_group TEXT NOT NULL CHECK(required_blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      division TEXT NOT NULL,
      district TEXT NOT NULL,
      upazila TEXT NOT NULL,
      disease_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blood_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_emergency INTEGER NOT NULL DEFAULT 0,
      guardian_name TEXT,
      patient_name TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      whatsapp_number TEXT,
      blood_group TEXT NOT NULL CHECK(blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_required INTEGER NOT NULL DEFAULT 1,
      hospital_name TEXT NOT NULL,
      division TEXT,
      district TEXT,
      upazila TEXT,
      area TEXT,
      hospital_address TEXT,
      hospital_lat REAL,
      hospital_lng REAL,
      required_date TEXT NOT NULL,
      required_time TEXT NOT NULL,
      disease_name TEXT,
      additional_info TEXT,
      status TEXT NOT NULL CHECK(status IN ('active', 'fulfilled', 'cancelled', 'removed')) DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donor_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
      donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('accepted', 'rejected')),
      share_exact_location INTEGER NOT NULL DEFAULT 0,
      meeting_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(request_id, donor_id)
    );

    CREATE TABLE IF NOT EXISTS donation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL REFERENCES donors(id) ON DELETE CASCADE,
      request_id INTEGER REFERENCES blood_requests(id) ON DELETE SET NULL,
      donation_date TEXT NOT NULL,
      hospital_name TEXT,
      units INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_donors_search
      ON donors(blood_group, division, district, upazila, availability, public_consent);
    CREATE INDEX IF NOT EXISTS idx_requests_status
      ON blood_requests(status, blood_group, is_emergency);
  `);

  // Safe migration for existing local databases created before account_mode existed
  try {
    await db.exec(
      "ALTER TABLE users ADD COLUMN account_mode TEXT NOT NULL DEFAULT 'donor_finder';"
    );
  } catch {
    // Column already exists
  }
}

async function seedAdminUser(db: DbWrapper): Promise<void> {
  const adminPhone = process.env.ADMIN_PHONE || '01700000000';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@BloodLink2026';

  const existing = await db.get<{ id: number }>(
    'SELECT id FROM users WHERE role = ? LIMIT 1',
    ['admin']
  );

  if (!existing) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    await db.run(
      `INSERT INTO users (full_name, phone, email, password_hash, role, account_mode, is_active)
       VALUES (?, ?, ?, ?, 'admin', 'admin', 1)`,
      ['BloodLink Admin', adminPhone, 'admin@bloodlink.bd', hash]
    );
  }
}

export async function seedSampleTestData(db: DbWrapper): Promise<void> {
  const countRow = await db.get<{ c: number }>('SELECT COUNT(*) as c FROM donors');
  if ((countRow?.c ?? 0) > 0) return;

  const sampleDonors = [
    {
      name: 'তানভীর হাসান (Tanvir Hasan)',
      blood: 'O+',
      phone: '01712000001',
      div: 'Dhaka',
      dist: 'Dhaka',
      upa: 'Dhanmondi',
      lat: 23.7461,
      lng: 90.3742,
      type: 'free',
      verified: 1,
      lastDate: '2026-06-15',
    },
    {
      name: 'সাব্বির আহমেদ (Sabbir Ahmed)',
      blood: 'A+',
      phone: '01712000002',
      div: 'Dhaka',
      dist: 'Dhaka',
      upa: 'Mirpur',
      lat: 23.8069,
      lng: 90.3687,
      type: 'free',
      verified: 1,
      lastDate: '2026-05-10',
    },
    {
      name: 'নুসরাত জাহান (Nusrat Jahan)',
      blood: 'B+',
      phone: '01712000003',
      div: 'Dhaka',
      dist: 'Dhaka',
      upa: 'Uttara',
      lat: 23.8759,
      lng: 90.3795,
      type: 'free',
      verified: 1,
      lastDate: '2026-07-01',
    },
    {
      name: 'মাহমুদুল ইসলাম (Mahmudul Islam)',
      blood: 'AB+',
      phone: '01712000004',
      div: 'Dhaka',
      dist: 'Dhaka',
      upa: 'Shahbagh',
      lat: 23.7389,
      lng: 90.3958,
      type: 'compensated',
      verified: 0,
      lastDate: null,
    },
    {
      name: 'রাফিউল করিম (Rafiul Karim)',
      blood: 'O-',
      phone: '01712000005',
      div: 'Dhaka',
      dist: 'Dhaka',
      upa: 'Mohammadpur',
      lat: 23.7654,
      lng: 90.3586,
      type: 'free',
      verified: 1,
      lastDate: '2026-04-20',
    },
    {
      name: 'আরিফুর রহমান (Arifur Rahman)',
      blood: 'A-',
      phone: '01712000006',
      div: 'Dhaka',
      dist: 'Gazipur',
      upa: 'Tongi',
      lat: 23.8975,
      lng: 90.4026,
      type: 'free',
      verified: 1,
      lastDate: '2026-03-11',
    },
    {
      name: 'সাইফুল ইসলাম (Saiful Islam)',
      blood: 'B-',
      phone: '01812000007',
      div: 'Chattogram',
      dist: 'Chattogram',
      upa: 'Panchlaish',
      lat: 22.3647,
      lng: 91.8325,
      type: 'free',
      verified: 1,
      lastDate: '2026-06-05',
    },
    {
      name: 'ফারহান সাদিক (Farhan Sadik)',
      blood: 'O+',
      phone: '01812000008',
      div: 'Chattogram',
      dist: 'Chattogram',
      upa: 'Kotwali',
      lat: 22.3375,
      lng: 91.8389,
      type: 'compensated',
      verified: 0,
      lastDate: null,
    },
    {
      name: 'মেহেদী হাসান (Mehedi Hasan)',
      blood: 'AB-',
      phone: '01912000009',
      div: 'Sylhet',
      dist: 'Sylhet',
      upa: 'Sylhet Sadar',
      lat: 24.8949,
      lng: 91.8687,
      type: 'free',
      verified: 1,
      lastDate: '2026-05-22',
    },
    {
      name: 'তাহমিদ চৌধুরী (Tahmid Chowdhury)',
      blood: 'A+',
      phone: '01612000010',
      div: 'Rajshahi',
      dist: 'Rajshahi',
      upa: 'Boalia',
      lat: 24.3745,
      lng: 88.6042,
      type: 'free',
      verified: 1,
      lastDate: '2026-07-19',
    },
    {
      name: 'নাঈম হোসেন (Nayeem Hossain)',
      blood: 'B+',
      phone: '01512000011',
      div: 'Khulna',
      dist: 'Khulna',
      upa: 'Khulna Sadar',
      lat: 22.8456,
      lng: 89.5403,
      type: 'free',
      verified: 1,
      lastDate: '2026-06-28',
    },
    {
      name: 'রাকিবুল হাসান (Rakibul Hasan)',
      blood: 'O+',
      phone: '01712000012',
      div: 'Rangpur',
      dist: 'Rangpur',
      upa: 'Rangpur Sadar',
      lat: 25.7439,
      lng: 89.2752,
      type: 'free',
      verified: 0,
      lastDate: null,
    },
    {
      name: 'জাহিদুল ইসলাম (Zahidul Islam)',
      blood: 'A+',
      phone: '01712000013',
      div: 'Barishal',
      dist: 'Barishal',
      upa: 'Barishal Sadar',
      lat: 22.701,
      lng: 90.3535,
      type: 'free',
      verified: 1,
      lastDate: '2026-08-01',
    },
    {
      name: 'ইমরান হোসেন (Imran Hossain)',
      blood: 'B+',
      phone: '01712000014',
      div: 'Mymensingh',
      dist: 'Mymensingh',
      upa: 'Mymensingh Sadar',
      lat: 24.7471,
      lng: 90.4203,
      type: 'free',
      verified: 1,
      lastDate: '2026-05-30',
    },
  ];

  const defaultPassHash = bcrypt.hashSync('Test@1234', 10);

  await db.transaction(async (tx) => {
    for (const d of sampleDonors) {
      const existingUser = await tx.get<{ id: number }>(
        'SELECT id FROM users WHERE phone = ?',
        [d.phone]
      );
      if (existingUser) continue;

      const userRes = await tx.run(
        `INSERT INTO users (full_name, phone, email, password_hash, role, account_mode, is_active)
         VALUES (?, ?, NULL, ?, 'donor', 'donor_finder', 1)`,
        [d.name, d.phone, defaultPassHash]
      );
      await tx.run(
        `INSERT INTO donors (
          user_id, full_name, blood_group, phone, whatsapp, facebook_url,
          division, district, upazila, area, full_address_private,
          latitude, longitude, last_donation_date, donation_type,
          availability, public_consent, is_verified
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', 1, ?)`,
        [
          userRes.lastInsertRowid,
          d.name,
          d.blood,
          d.phone,
          d.phone,
          d.div,
          d.dist,
          d.upa,
          d.upa,
          `Sample Test Address, ${d.upa}, ${d.dist}`,
          d.lat,
          d.lng,
          d.lastDate,
          d.type,
          d.verified,
        ]
      );
    }

    const reqCount = await tx.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM blood_requests'
    );

    if ((reqCount?.c ?? 0) === 0) {
      const insertReqSql = `INSERT INTO blood_requests (
          is_emergency, patient_name, contact_number, whatsapp_number,
          blood_group, units_required, hospital_name, division, district,
          upazila, area, hospital_address, hospital_lat, hospital_lng,
          required_date, required_time, additional_info, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`;

      await tx.run(insertReqSql, [
        1,
        'Sample Patient 1',
        '01715000101',
        '01715000101',
        'O+',
        2,
        'ঢাকা মেডিকেল কলেজ হাসপাতাল (DMCH)',
        'Dhaka',
        'Dhaka',
        'Shahbagh',
        'Shahbagh',
        'Secretariat Rd, Shahbagh, Dhaka',
        23.7257,
        90.3976,
        '2026-12-06',
        '14:00',
        'জরুরি অপারেশনের জন্য প্রয়োজন',
      ]);

      await tx.run(insertReqSql, [
        1,
        'Sample Patient 2',
        '01815000102',
        '01815000102',
        'B-',
        1,
        'চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল (CMCH)',
        'Chattogram',
        'Chattogram',
        'Panchlaish',
        'Panchlaish',
        'K.B. Fazlul Kader Rd, Panchlaish, Chattogram',
        22.3596,
        91.8308,
        '2026-12-06',
        '16:30',
        'জরুরি থ্যালাসেমিয়া রোগীর জন্য',
      ]);
    }
  });
}

export function resetDbForTests(): void {
  if (clientInstance) {
    try {
      clientInstance.close();
    } catch {
      // ignore close errors
    }
  }
  clientInstance = null;
  initPromise = null;
  seededAdmin = false;
}
