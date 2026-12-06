import { Router } from 'express';
import { getDb } from '../db.ts';
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  haversineDistanceKm,
  isValidCoordinates,
  obfuscateDonorCoordinates,
} from '../utils/geo.ts';
import {
  isValidBdPhone,
  isValidBloodGroup,
  isValidOptionalUrl,
  normalizeBdPhone,
  normalizeUrl,
  sanitizeText,
} from '../utils/validation.ts';

const router = Router();

interface DonorRow {
  id: number;
  user_id: number;
  full_name: string;
  blood_group: string;
  phone: string;
  whatsapp: string;
  facebook_url: string | null;
  division: string;
  district: string;
  upazila: string;
  area: string;
  full_address_private: string;
  latitude: number;
  longitude: number;
  last_donation_date: string | null;
  donation_type: 'free' | 'compensated';
  availability: 'available' | 'unavailable';
  public_consent: number;
  is_verified: number;
  created_at: string;
  updated_at: string;
}

const MIN_DONATION_INTERVAL_DAYS = 90;

export function computeDonationEligibility(lastDonationDate: string | null) {
  if (!lastDonationDate) {
    return {
      is_eligible: true,
      days_since_last_donation: null as number | null,
      days_remaining: 0,
    };
  }
  const parsedMs = Date.parse(lastDonationDate);
  if (Number.isNaN(parsedMs)) {
    return {
      is_eligible: true,
      days_since_last_donation: null as number | null,
      days_remaining: 0,
    };
  }
  const diffDays = Math.floor((Date.now() - parsedMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      is_eligible: true,
      days_since_last_donation: 0,
      days_remaining: 0,
    };
  }
  const eligible = diffDays >= MIN_DONATION_INTERVAL_DAYS;
  return {
    is_eligible: eligible,
    days_since_last_donation: diffDays,
    days_remaining: eligible ? 0 : MIN_DONATION_INTERVAL_DAYS - diffDays,
  };
}

function toPublicDonor(row: DonorRow, hospitalLat?: number, hospitalLng?: number) {
  const { approxLat, approxLng } = obfuscateDonorCoordinates(
    row.id,
    row.latitude,
    row.longitude
  );

  let approxDistanceKm: number | null = null;
  if (
    typeof hospitalLat === 'number' &&
    typeof hospitalLng === 'number' &&
    Number.isFinite(hospitalLat) &&
    Number.isFinite(hospitalLng)
  ) {
    // Distance computed to approximate point & rounded to 0.1 km to preserve residential privacy
    approxDistanceKm = Number(
      haversineDistanceKm(hospitalLat, hospitalLng, approxLat, approxLng).toFixed(1)
    );
  }

  const eligibility = computeDonationEligibility(row.last_donation_date);

  return {
    id: row.id,
    full_name: row.full_name,
    blood_group: row.blood_group,
    phone: row.phone,
    whatsapp: row.whatsapp,
    facebook_url: row.facebook_url,
    division: row.division,
    district: row.district,
    upazila: row.upazila,
    area: row.area,
    approx_lat: approxLat,
    approx_lng: approxLng,
    approx_distance_km: approxDistanceKm,
    last_donation_date: row.last_donation_date,
    is_eligible: eligibility.is_eligible,
    days_since_last_donation: eligibility.days_since_last_donation,
    days_remaining: eligibility.days_remaining,
    donation_type: row.donation_type,
    availability: row.availability,
    is_verified: Boolean(row.is_verified),
  };
}

/**
 * Public donor search & nearby map query.
 * Only returns donors with public_consent = 1, availability = 'available', and active user account.
 * Never returns exact residential coordinates or private address.
 */
router.get('/', (req, res) => {
  const db = getDb();
  const {
    blood_group,
    division,
    district,
    upazila,
    area,
    hospital_lat,
    hospital_lng,
    max_km,
    eligible_only,
  } = req.query;

  const conditions: string[] = [
    'd.public_consent = 1',
    "d.availability = 'available'",
    'u.is_active = 1',
  ];
  const params: Array<string | number> = [];

  if (typeof blood_group === 'string' && blood_group.trim()) {
    if (!isValidBloodGroup(blood_group.trim())) {
      res.status(400).json({ error: 'Invalid blood group filter' });
      return;
    }
    conditions.push('d.blood_group = ?');
    params.push(blood_group.trim());
  }
  if (typeof division === 'string' && division.trim()) {
    conditions.push('lower(d.division) = lower(?)');
    params.push(division.trim());
  }
  if (typeof district === 'string' && district.trim()) {
    conditions.push('lower(d.district) = lower(?)');
    params.push(district.trim());
  }
  if (typeof upazila === 'string' && upazila.trim()) {
    conditions.push('lower(d.upazila) = lower(?)');
    params.push(upazila.trim());
  }
  if (typeof area === 'string' && area.trim()) {
    conditions.push('lower(d.area) LIKE lower(?)');
    params.push(`%${area.trim()}%`);
  }

  const sql = `
    SELECT d.*
    FROM donors d
    JOIN users u ON u.id = d.user_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY d.is_verified DESC, d.updated_at DESC
  `;

  const rows = db.prepare(sql).all(...params) as unknown as DonorRow[];

  const hLat =
    hospital_lat !== undefined && hospital_lat !== '' ? Number(hospital_lat) : undefined;
  const hLng =
    hospital_lng !== undefined && hospital_lng !== '' ? Number(hospital_lng) : undefined;
  const maxKmNum =
    max_km !== undefined && max_km !== '' ? Number(max_km) : undefined;

  const hasHospital =
    typeof hLat === 'number' &&
    typeof hLng === 'number' &&
    isValidCoordinates(hLat, hLng);

  let results = rows.map((row) =>
    toPublicDonor(row, hasHospital ? hLat : undefined, hasHospital ? hLng : undefined)
  );

  if (eligible_only === '1' || eligible_only === 'true') {
    results = results.filter((d) => d.is_eligible);
  }

  if (hasHospital) {
    if (typeof maxKmNum === 'number' && Number.isFinite(maxKmNum) && maxKmNum > 0) {
      results = results.filter(
        (d) => d.approx_distance_km !== null && d.approx_distance_km <= maxKmNum
      );
    }
    results.sort(
      (a, b) => (a.approx_distance_km ?? Infinity) - (b.approx_distance_km ?? Infinity)
    );
  }

  res.json({
    donors: results,
    total: results.length,
    privacy_note:
      'Approximate locations and straight-line distances are shown to protect donor privacy.',
  });
});

router.get('/me', requireAuth, requireRole('donor'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const donor = db
    .prepare('SELECT * FROM donors WHERE user_id = ?')
    .get(req.user!.userId);

  if (!donor) {
    res.status(404).json({ error: 'Donor profile not found' });
    return;
  }
  res.json({ donor });
});

router.put('/me', requireAuth, requireRole('donor'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM donors WHERE user_id = ?')
    .get(req.user!.userId) as DonorRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Donor profile not found' });
    return;
  }

  const body = req.body ?? {};

  const fullName =
    body.full_name !== undefined ? sanitizeText(body.full_name, 120) : existing.full_name;
  const bloodGroup =
    body.blood_group !== undefined ? body.blood_group : existing.blood_group;
  const phone =
    body.phone !== undefined ? normalizeBdPhone(body.phone) : existing.phone;
  const whatsapp =
    body.whatsapp !== undefined ? normalizeBdPhone(body.whatsapp) : existing.whatsapp;
  const facebookUrl =
    body.facebook_url !== undefined
      ? normalizeUrl(body.facebook_url)
      : existing.facebook_url;

  const division =
    body.division !== undefined ? sanitizeText(body.division, 60) : existing.division;
  const district =
    body.district !== undefined ? sanitizeText(body.district, 60) : existing.district;
  const upazila =
    body.upazila !== undefined ? sanitizeText(body.upazila, 80) : existing.upazila;
  const area = body.area !== undefined ? sanitizeText(body.area, 120) : existing.area;
  const fullAddressPrivate =
    body.full_address_private !== undefined
      ? sanitizeText(body.full_address_private, 300)
      : existing.full_address_private;

  const latitude =
    body.latitude !== undefined ? Number(body.latitude) : existing.latitude;
  const longitude =
    body.longitude !== undefined ? Number(body.longitude) : existing.longitude;

  const lastDonationDate =
    body.last_donation_date !== undefined
      ? sanitizeText(body.last_donation_date, 20) || null
      : existing.last_donation_date;

  const donationType =
    body.donation_type === 'compensated' || body.donation_type === 'free'
      ? body.donation_type
      : existing.donation_type;

  const availability =
    body.availability === 'available' || body.availability === 'unavailable'
      ? body.availability
      : existing.availability;

  const publicConsent =
    body.public_consent !== undefined
      ? body.public_consent
        ? 1
        : 0
      : existing.public_consent;

  if (!fullName || !isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid full name and blood group are required' });
    return;
  }
  if (!isValidBdPhone(phone) || !isValidBdPhone(whatsapp)) {
    res.status(400).json({ error: 'Valid Bangladesh phone and WhatsApp numbers are required' });
    return;
  }
  if (body.facebook_url !== undefined && !isValidOptionalUrl(body.facebook_url)) {
    res.status(400).json({ error: 'Invalid Facebook profile link' });
    return;
  }
  if (!isValidCoordinates(latitude, longitude)) {
    res.status(400).json({ error: 'Valid Google Maps coordinates are required' });
    return;
  }

  db.prepare(
    `UPDATE donors SET
      full_name = ?,
      blood_group = ?,
      phone = ?,
      whatsapp = ?,
      facebook_url = ?,
      division = ?,
      district = ?,
      upazila = ?,
      area = ?,
      full_address_private = ?,
      latitude = ?,
      longitude = ?,
      last_donation_date = ?,
      donation_type = ?,
      availability = ?,
      public_consent = ?,
      updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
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
    req.user!.userId
  );

  db.prepare(
    `UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(fullName, req.user!.userId);

  const updated = db
    .prepare('SELECT * FROM donors WHERE user_id = ?')
    .get(req.user!.userId);

  res.json({ donor: updated });
});

router.get('/me/requests', requireAuth, requireRole('donor'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const donor = db
    .prepare('SELECT * FROM donors WHERE user_id = ?')
    .get(req.user!.userId) as DonorRow | undefined;

  if (!donor) {
    res.status(404).json({ error: 'Donor profile not found' });
    return;
  }

  const requests = db
    .prepare(
      `SELECT
         r.id,
         r.is_emergency,
         r.blood_group,
         r.units_required,
         r.hospital_name,
         r.division,
         r.district,
         r.upazila,
         r.area,
         r.hospital_address,
         r.hospital_lat,
         r.hospital_lng,
         r.required_date,
         r.required_time,
         r.contact_number,
         r.whatsapp_number,
         r.additional_info,
         r.status,
         r.created_at,
         dr.status AS my_response,
         dr.share_exact_location AS my_share_exact_location,
         dr.meeting_note AS my_meeting_note
       FROM blood_requests r
       LEFT JOIN donor_responses dr
         ON dr.request_id = r.id AND dr.donor_id = ?
       WHERE r.status = 'active'
       ORDER BY (r.blood_group = ?) DESC, r.is_emergency DESC, r.created_at DESC`
    )
    .all(donor.id, donor.blood_group) as Array<Record<string, unknown>>;

  const enriched = requests.map((item) => {
    let approxDistanceKm: number | null = null;
    if (
      typeof item.hospital_lat === 'number' &&
      typeof item.hospital_lng === 'number'
    ) {
      approxDistanceKm = Number(
        haversineDistanceKm(
          donor.latitude,
          donor.longitude,
          item.hospital_lat,
          item.hospital_lng
        ).toFixed(1)
      );
    }
    return {
      ...item,
      approx_distance_km: approxDistanceKm,
    };
  });

  res.json({ requests: enriched });
});

router.post(
  '/me/requests/:requestId/respond',
  requireAuth,
  requireRole('donor'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const donor = db
      .prepare('SELECT * FROM donors WHERE user_id = ?')
      .get(req.user!.userId) as DonorRow | undefined;

    if (!donor) {
      res.status(404).json({ error: 'Donor profile not found' });
      return;
    }

    const requestId = Number(req.params.requestId);
    const bloodRequest = db
      .prepare("SELECT id FROM blood_requests WHERE id = ? AND status = 'active'")
      .get(requestId);
    if (!bloodRequest) {
      res.status(404).json({ error: 'Active blood request not found' });
      return;
    }

    const status = req.body?.status;
    if (status !== 'accepted' && status !== 'rejected') {
      res.status(400).json({ error: 'Status must be accepted or rejected' });
      return;
    }

    const shareExactLocation =
      status === 'accepted' && req.body?.share_exact_location ? 1 : 0;
    const meetingNote = sanitizeText(req.body?.meeting_note, 250) || null;

    db.prepare(
      `INSERT INTO donor_responses (request_id, donor_id, status, share_exact_location, meeting_note)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(request_id, donor_id) DO UPDATE SET
         status = excluded.status,
         share_exact_location = excluded.share_exact_location,
         meeting_note = excluded.meeting_note,
         updated_at = datetime('now')`
    ).run(requestId, donor.id, status, shareExactLocation, meetingNote);

    const saved = db
      .prepare(
        'SELECT * FROM donor_responses WHERE request_id = ? AND donor_id = ?'
      )
      .get(requestId, donor.id);

    res.json({ response: saved });
  }
);

router.get('/me/history', requireAuth, requireRole('donor'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const donor = db
    .prepare('SELECT id FROM donors WHERE user_id = ?')
    .get(req.user!.userId) as { id: number } | undefined;

  if (!donor) {
    res.status(404).json({ error: 'Donor profile not found' });
    return;
  }

  const history = db
    .prepare(
      `SELECT * FROM donation_history WHERE donor_id = ? ORDER BY donation_date DESC, id DESC`
    )
    .all(donor.id);

  res.json({ history });
});

router.post('/me/history', requireAuth, requireRole('donor'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const donor = db
    .prepare('SELECT id, last_donation_date FROM donors WHERE user_id = ?')
    .get(req.user!.userId) as { id: number; last_donation_date: string | null } | undefined;

  if (!donor) {
    res.status(404).json({ error: 'Donor profile not found' });
    return;
  }

  const donationDate = sanitizeText(req.body?.donation_date, 20);
  const hospitalName = sanitizeText(req.body?.hospital_name, 160);
  const units = Math.max(1, Math.min(5, Number(req.body?.units) || 1));
  const notes = sanitizeText(req.body?.notes, 250) || null;
  const requestId = req.body?.request_id ? Number(req.body.request_id) : null;

  if (!donationDate) {
    res.status(400).json({ error: 'Donation date is required' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO donation_history (donor_id, request_id, donation_date, hospital_name, units, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(donor.id, requestId, donationDate, hospitalName || null, units, notes);

  if (!donor.last_donation_date || donationDate > donor.last_donation_date) {
    db.prepare(
      `UPDATE donors SET last_donation_date = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(donationDate, donor.id);
  }

  const entry = db
    .prepare('SELECT * FROM donation_history WHERE id = ?')
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ entry });
});

export default router;
