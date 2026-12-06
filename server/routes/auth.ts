import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.ts';
import {
  requireAuth,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  isValidBdPhone,
  isValidBloodGroup,
  isValidOptionalUrl,
  normalizeBdPhone,
  normalizeUrl,
  sanitizeText,
} from '../utils/validation.ts';
import { isValidCoordinates } from '../utils/geo.ts';

const router = Router();

router.post('/register-donor', async (req, res) => {
  const db = await getDb();
  const body = req.body ?? {};

  const fullName = sanitizeText(body.full_name, 120);
  const bloodGroup = body.blood_group;
  const phone = normalizeBdPhone(body.phone);
  const whatsapp = normalizeBdPhone(body.whatsapp || body.phone);
  const facebookUrl = normalizeUrl(body.facebook_url);
  const email = sanitizeText(body.email, 120).toLowerCase() || null;
  const password = typeof body.password === 'string' ? body.password : '';
  const accountMode =
    body.account_mode === 'donor' ? 'donor' : 'donor_finder';

  const division = sanitizeText(body.division, 60);
  const district = sanitizeText(body.district, 60);
  const upazila = sanitizeText(body.upazila, 80);
  const area = sanitizeText(body.area, 120) || upazila;
  const fullAddressPrivate = sanitizeText(body.full_address_private, 300);

  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);

  const lastDonationDate = sanitizeText(body.last_donation_date, 20) || null;
  const donationType = body.donation_type === 'compensated' ? 'compensated' : 'free';
  const availability = body.availability === 'unavailable' ? 'unavailable' : 'available';
  const publicConsent = body.public_consent === false || body.public_consent === 0 ? 0 : 1;

  if (!fullName) {
    res.status(400).json({ error: 'Full name is required' });
    return;
  }
  if (!isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid blood group is required' });
    return;
  }
  if (!isValidBdPhone(phone)) {
    res.status(400).json({ error: 'Valid Bangladesh phone number (01XXXXXXXXX) is required' });
    return;
  }
  if (!isValidBdPhone(whatsapp)) {
    res.status(400).json({ error: 'Valid WhatsApp number (01XXXXXXXXX) is required' });
    return;
  }
  if (!isValidOptionalUrl(body.facebook_url)) {
    res.status(400).json({ error: 'Invalid Facebook profile link' });
    return;
  }
  if (!division || !district || !upazila || !fullAddressPrivate) {
    res.status(400).json({ error: 'Complete location information is required' });
    return;
  }
  if (!isValidCoordinates(latitude, longitude)) {
    res.status(400).json({ error: 'Please select a valid location on the map' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  const existingPhone = await db.get('SELECT id FROM users WHERE phone = ?', [phone]);
  if (existingPhone) {
    res.status(409).json({ error: 'An account with this phone number already exists' });
    return;
  }

  if (email) {
    const existingEmail = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  try {
    const created = await db.transaction(async (tx) => {
      const userResult = await tx.run(
        `INSERT INTO users (full_name, phone, email, password_hash, role, account_mode, is_active)
         VALUES (?, ?, ?, ?, 'donor', ?, 1)`,
        [fullName, phone, email, passwordHash, accountMode]
      );

      const userId = userResult.lastInsertRowid;

      const donorResult = await tx.run(
        `INSERT INTO donors (
          user_id, full_name, blood_group, phone, whatsapp, facebook_url,
          division, district, upazila, area, full_address_private,
          latitude, longitude, last_donation_date, donation_type,
          availability, public_consent, is_verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          userId,
          fullName,
          bloodGroup,
          phone,
          whatsapp,
          facebookUrl,
          division,
          district,
          upazila,
          area,
          fullAddressPrivate,
          latitude,
          longitude,
          lastDonationDate,
          donationType,
          availability,
          publicConsent,
        ]
      );

      if (lastDonationDate) {
        await tx.run(
          `INSERT INTO donation_history (donor_id, donation_date, hospital_name, units, notes)
           VALUES (?, ?, ?, 1, ?)`,
          [
            donorResult.lastInsertRowid,
            lastDonationDate,
            'Previous donation (recorded at registration)',
            'Initial record',
          ]
        );
      }

      const donor = await tx.get('SELECT * FROM donors WHERE id = ?', [
        donorResult.lastInsertRowid,
      ]);

      return { userId, donor };
    });

    const token = signAuthToken({
      userId: created.userId,
      role: 'donor',
      phone,
    });

    res.status(201).json({
      token,
      user: {
        id: created.userId,
        full_name: fullName,
        phone,
        email,
        role: 'donor',
        account_mode: accountMode,
      },
      donor: created.donor,
    });
  } catch (err) {
    console.error('Donor registration error:', err);
    res.status(500).json({ error: 'Failed to register donor' });
  }
});

router.post('/register-patient', async (req, res) => {
  const db = await getDb();
  const body = req.body ?? {};

  const fullName = sanitizeText(body.full_name, 120);
  const phone = normalizeBdPhone(body.phone);
  const email = sanitizeText(body.email, 120).toLowerCase() || null;
  const password = typeof body.password === 'string' ? body.password : '';

  if (!fullName) {
    res.status(400).json({ error: 'Full name is required' });
    return;
  }
  if (!isValidBdPhone(phone)) {
    res.status(400).json({ error: 'Valid Bangladesh phone number (01XXXXXXXXX) is required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  const existing = await db.get('SELECT id FROM users WHERE phone = ?', [phone]);
  if (existing) {
    res.status(409).json({ error: 'An account with this phone number already exists' });
    return;
  }

  if (email) {
    const existingEmail = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = await db.run(
    `INSERT INTO users (full_name, phone, email, password_hash, role, account_mode, is_active)
     VALUES (?, ?, ?, ?, 'patient', 'finder', 1)`,
    [fullName, phone, email, passwordHash]
  );

  const userId = result.lastInsertRowid;
  const token = signAuthToken({ userId, role: 'patient', phone });

  res.status(201).json({
    token,
    user: {
      id: userId,
      full_name: fullName,
      phone,
      email,
      role: 'patient',
      account_mode: 'finder',
    },
    donor: null,
  });
});

router.post('/login', async (req, res) => {
  const db = await getDb();
  const body = req.body ?? {};
  const identifier = sanitizeText(body.identifier || body.phone || body.email, 120);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!identifier || !password) {
    res.status(400).json({ error: 'Phone/email and password are required' });
    return;
  }

  const normalizedPhone = normalizeBdPhone(identifier);
  const user = await db.get<{
    id: number;
    full_name: string;
    phone: string;
    email: string | null;
    password_hash: string;
    role: 'donor' | 'patient' | 'admin';
    account_mode: string;
    is_active: number;
  }>(`SELECT * FROM users WHERE phone = ? OR lower(email) = lower(?) LIMIT 1`, [
    normalizedPhone,
    identifier,
  ]);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'Account is deactivated. Please contact admin.' });
    return;
  }

  const token = signAuthToken({
    userId: user.id,
    role: user.role,
    phone: user.phone,
  });

  const donor =
    user.role === 'donor'
      ? await db.get('SELECT * FROM donors WHERE user_id = ?', [user.id])
      : null;

  res.json({
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      account_mode: user.account_mode || (user.role === 'patient' ? 'finder' : 'donor_finder'),
    },
    donor,
  });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const user = await db.get<{
    id: number;
    full_name: string;
    phone: string;
    email: string | null;
    role: 'donor' | 'patient' | 'admin';
    account_mode: string;
    is_active: number;
    created_at: string;
  }>(
    `SELECT id, full_name, phone, email, role, account_mode, is_active, created_at
     FROM users WHERE id = ?`,
    [req.user!.userId]
  );

  if (!user || !user.is_active) {
    res.status(401).json({ error: 'Account unavailable' });
    return;
  }

  const donor =
    user.role === 'donor'
      ? await db.get('SELECT * FROM donors WHERE user_id = ?', [user.id])
      : null;

  res.json({ user, donor });
});

export default router;
