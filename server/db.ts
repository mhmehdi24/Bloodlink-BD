import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath =
    customPath ||
    process.env.DB_PATH ||
    path.resolve(process.cwd(), 'data', 'bloodlink.db');

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initSchema(db);
  seedAdminUser(db);
  if (process.env.SKIP_DEMO_SEED !== '1') {
    seedSampleTestData(db);
  }

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('donor', 'patient', 'admin')) DEFAULT 'donor',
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
}

function seedAdminUser(db: DatabaseSync): void {
  const adminPhone = process.env.ADMIN_PHONE || '01700000000';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@BloodLink2026';

  const existing = db
    .prepare('SELECT id FROM users WHERE role = ? LIMIT 1')
    .get('admin') as { id: number } | undefined;

  if (!existing) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    db.prepare(
      `INSERT INTO users (full_name, phone, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 'admin', 1)`
    ).run('BloodLink Admin', adminPhone, 'admin@bloodlink.bd', hash);
  }
}

export function seedSampleTestData(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM donors').get() as { c: number };
  if (countRow.c > 0) return;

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
  const insertUser = db.prepare(
    `INSERT INTO users (full_name, phone, email, password_hash, role, is_active)
     VALUES (?, ?, NULL, ?, 'donor', 1)`
  );
  const insertDonor = db.prepare(
    `INSERT INTO donors (
      user_id, full_name, blood_group, phone, whatsapp, facebook_url,
      division, district, upazila, area, full_address_private,
      latitude, longitude, last_donation_date, donation_type,
      availability, public_consent, is_verified
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', 1, ?)`
  );

  db.exec('BEGIN');
  try {
    for (const d of sampleDonors) {
      const userRes = insertUser.run(d.name, d.phone, defaultPassHash);
      insertDonor.run(
        Number(userRes.lastInsertRowid),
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
        d.verified
      );
    }

    const reqCount = (
      db.prepare('SELECT COUNT(*) as c FROM blood_requests').get() as { c: number }
    ).c;

    if (reqCount === 0) {
      const insertReq = db.prepare(
        `INSERT INTO blood_requests (
          is_emergency, patient_name, contact_number, whatsapp_number,
          blood_group, units_required, hospital_name, division, district,
          upazila, area, hospital_address, hospital_lat, hospital_lng,
          required_date, required_time, additional_info, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
      );

      insertReq.run(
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
        'জরুরি অপারেশনের জন্য প্রয়োজন'
      );

      insertReq.run(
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
        'জরুরি থ্যালাসেমিয়া রোগীর জন্য'
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Failed to seed sample test data:', err);
  }
}

export function resetDbForTests(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
  }
  dbInstance = null;
}
