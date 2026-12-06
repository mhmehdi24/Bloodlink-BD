import { Router } from 'express';
import { getDb } from '../db.ts';
import {
  authenticateOptional,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { isValidCoordinates } from '../utils/geo.ts';
import {
  isValidBdPhone,
  isValidBloodGroup,
  normalizeBdPhone,
  sanitizeText,
} from '../utils/validation.ts';

const router = Router();

router.post('/', authenticateOptional, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const body = req.body ?? {};

  const guardianName = sanitizeText(body.full_name || body.guardian_name, 120);
  const phone = normalizeBdPhone(body.phone || body.contact_number);
  const whatsapp = normalizeBdPhone(body.whatsapp || body.whatsapp_number || phone);
  const patientName = sanitizeText(body.patient_name, 120);
  const bloodGroup = body.required_blood_group || body.blood_group;
  const units = Math.max(1, Math.min(20, Number(body.units_required || body.units) || 1));

  const hospitalName = sanitizeText(body.hospital_name, 160);
  const division = sanitizeText(body.division, 60);
  const district = sanitizeText(body.district, 60);
  const upazila = sanitizeText(body.upazila, 80);
  const area = sanitizeText(body.area, 120) || upazila;
  const hospitalAddress = sanitizeText(body.hospital_address, 300);

  const hospitalLat =
    body.hospital_lat !== undefined && body.hospital_lat !== null && body.hospital_lat !== ''
      ? Number(body.hospital_lat)
      : null;
  const hospitalLng =
    body.hospital_lng !== undefined && body.hospital_lng !== null && body.hospital_lng !== ''
      ? Number(body.hospital_lng)
      : null;

  const requiredDate = sanitizeText(body.required_date, 20);
  const requiredTime = sanitizeText(body.required_time, 20);
  const diseaseName = sanitizeText(body.disease_name, 120) || null;
  const additionalInfo = sanitizeText(body.additional_info, 400) || null;

  if (!guardianName || !patientName) {
    res.status(400).json({ error: 'Guardian name and patient name are required' });
    return;
  }
  if (!isValidBdPhone(phone)) {
    res.status(400).json({ error: 'Valid Bangladesh phone number (01XXXXXXXXX) is required' });
    return;
  }
  if (!isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid blood group is required' });
    return;
  }
  if (!hospitalName || !division || !district || !upazila || !hospitalAddress) {
    res.status(400).json({ error: 'Complete hospital and location information is required' });
    return;
  }
  if (
    hospitalLat === null ||
    hospitalLng === null ||
    !isValidCoordinates(hospitalLat, hospitalLng)
  ) {
    res.status(400).json({ error: 'Please select hospital location on the map' });
    return;
  }
  if (!requiredDate || !requiredTime) {
    res.status(400).json({ error: 'Required date and time are required' });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const patientResult = await tx.run(
        `INSERT INTO patients (
          user_id, guardian_name, phone, whatsapp, patient_name,
          required_blood_group, division, district, upazila, disease_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user?.userId ?? null,
          guardianName,
          phone,
          whatsapp,
          patientName,
          bloodGroup,
          division,
          district,
          upazila,
          diseaseName,
        ]
      );

      const patientId = patientResult.lastInsertRowid;

      const requestResult = await tx.run(
        `INSERT INTO blood_requests (
          patient_id, user_id, is_emergency, guardian_name, patient_name,
          contact_number, whatsapp_number, blood_group, units_required,
          hospital_name, division, district, upazila, area, hospital_address,
          hospital_lat, hospital_lng, required_date, required_time,
          disease_name, additional_info, status
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          patientId,
          req.user?.userId ?? null,
          guardianName,
          patientName,
          phone,
          whatsapp,
          bloodGroup,
          units,
          hospitalName,
          division,
          district,
          upazila,
          area,
          hospitalAddress,
          hospitalLat,
          hospitalLng,
          requiredDate,
          requiredTime,
          diseaseName,
          additionalInfo,
        ]
      );

      const row = await tx.get(
        `SELECT id, is_emergency, blood_group, units_required, hospital_name,
                division, district, upazila, area, hospital_address,
                hospital_lat, hospital_lng, required_date, required_time,
                contact_number, whatsapp_number, additional_info, status, created_at
         FROM blood_requests WHERE id = ?`,
        [requestResult.lastInsertRowid]
      );

      return { request: row, patient_id: patientId };
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create blood request error:', err);
    res.status(500).json({ error: 'Failed to submit blood request' });
  }
});

router.post('/emergency', authenticateOptional, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const body = req.body ?? {};

  const patientName = sanitizeText(body.patient_name, 120);
  const contactNumber = normalizeBdPhone(body.contact_number);
  const bloodGroup = body.blood_group;
  const units = Math.max(1, Math.min(20, Number(body.units_required) || 1));
  const hospitalName = sanitizeText(body.hospital_name, 160);
  const hospitalLocation = sanitizeText(body.hospital_location, 250);
  const division = sanitizeText(body.division, 60) || null;
  const district = sanitizeText(body.district, 60) || null;
  const upazila = sanitizeText(body.upazila, 80) || null;
  const area = sanitizeText(body.area, 120) || hospitalLocation;

  const hospitalLat =
    body.hospital_lat !== undefined && body.hospital_lat !== null && body.hospital_lat !== ''
      ? Number(body.hospital_lat)
      : null;
  const hospitalLng =
    body.hospital_lng !== undefined && body.hospital_lng !== null && body.hospital_lng !== ''
      ? Number(body.hospital_lng)
      : null;

  const requiredDate = sanitizeText(body.required_date, 20);
  const requiredTime = sanitizeText(body.required_time, 20);
  const additionalInfo = sanitizeText(body.additional_info, 400) || null;

  if (!patientName) {
    res.status(400).json({ error: 'Patient name is required' });
    return;
  }
  if (!isValidBdPhone(contactNumber)) {
    res.status(400).json({ error: 'Valid contact phone number (01XXXXXXXXX) is required' });
    return;
  }
  if (!isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid blood group is required' });
    return;
  }
  if (!hospitalName || !hospitalLocation) {
    res.status(400).json({ error: 'Hospital name and location are required' });
    return;
  }
  if (
    (hospitalLat !== null || hospitalLng !== null) &&
    !isValidCoordinates(hospitalLat, hospitalLng)
  ) {
    res.status(400).json({ error: 'Invalid hospital map coordinates' });
    return;
  }
  if (!requiredDate || !requiredTime) {
    res.status(400).json({ error: 'Required date and time are required' });
    return;
  }

  const result = await db.run(
    `INSERT INTO blood_requests (
      user_id, is_emergency, patient_name, contact_number, whatsapp_number,
      blood_group, units_required, hospital_name, division, district, upazila,
      area, hospital_address, hospital_lat, hospital_lng,
      required_date, required_time, additional_info, status
    ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      req.user?.userId ?? null,
      patientName,
      contactNumber,
      contactNumber,
      bloodGroup,
      units,
      hospitalName,
      division,
      district,
      upazila,
      area,
      hospitalLocation,
      hospitalLat,
      hospitalLng,
      requiredDate,
      requiredTime,
      additionalInfo,
    ]
  );

  const created = await db.get(
    `SELECT id, is_emergency, blood_group, units_required, hospital_name,
            division, district, upazila, area, hospital_address,
            hospital_lat, hospital_lng, required_date, required_time,
            contact_number, whatsapp_number, additional_info, status, created_at
     FROM blood_requests WHERE id = ?`,
    [result.lastInsertRowid]
  );

  res.status(201).json({ request: created });
});

router.get('/', async (req, res) => {
  const db = await getDb();
  const { blood_group, emergency_only } = req.query;

  const conditions: string[] = ["status = 'active'"];
  const params: Array<string | number> = [];

  if (typeof blood_group === 'string' && blood_group.trim()) {
    if (!isValidBloodGroup(blood_group.trim())) {
      res.status(400).json({ error: 'Invalid blood group filter' });
      return;
    }
    conditions.push('blood_group = ?');
    params.push(blood_group.trim());
  }

  if (emergency_only === 'true' || emergency_only === '1') {
    conditions.push('is_emergency = 1');
  }

  const rows = await db.all(
    `SELECT
       id,
       is_emergency,
       blood_group,
       units_required,
       hospital_name,
       division,
       district,
       upazila,
       area,
       hospital_lat,
       hospital_lng,
       required_date,
       required_time,
       contact_number,
       additional_info,
       status,
       created_at
     FROM blood_requests
     WHERE ${conditions.join(' AND ')}
     ORDER BY is_emergency DESC, created_at DESC`,
    params
  );

  res.json({ requests: rows });
});

router.get('/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const requests = await db.all<Record<string, unknown>>(
    `SELECT * FROM blood_requests WHERE user_id = ? ORDER BY created_at DESC`,
    [req.user!.userId]
  );

  const enriched = await Promise.all(
    requests.map(async (r) => {
      const acceptedDonors = await db.all(
        `SELECT
           dr.id,
           dr.status,
           dr.share_exact_location,
           dr.meeting_note,
           dr.created_at,
           d.full_name AS donor_name,
           d.blood_group AS donor_blood_group,
           d.phone AS donor_phone,
           d.whatsapp AS donor_whatsapp,
           d.upazila AS donor_upazila,
           d.district AS donor_district,
           CASE WHEN dr.share_exact_location = 1 THEN d.latitude ELSE NULL END AS exact_lat,
           CASE WHEN dr.share_exact_location = 1 THEN d.longitude ELSE NULL END AS exact_lng
         FROM donor_responses dr
         JOIN donors d ON d.id = dr.donor_id
         WHERE dr.request_id = ? AND dr.status = 'accepted'`,
        [Number(r.id)]
      );
      return {
        ...r,
        accepted_donors: acceptedDonors,
      };
    })
  );

  res.json({ requests: enriched });
});

router.patch('/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const status = req.body?.status;

  if (!['active', 'fulfilled', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const existing = await db.get<{ id: number; user_id: number | null }>(
    'SELECT id, user_id FROM blood_requests WHERE id = ?',
    [id]
  );

  if (!existing) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  if (existing.user_id !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to update this request' });
    return;
  }

  await db.run(
    `UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`,
    [status, id]
  );

  res.json({ success: true, status });
});

export default router;
