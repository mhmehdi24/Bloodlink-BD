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

/**
 * Create a Patient / Guardian blood request (also creates a patients record).
 */
router.post('/', authenticateOptional, (req: AuthenticatedRequest, res) => {
  const db = getDb();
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
    res.status(400).json({ error: 'Please select hospital location on Google Maps' });
    return;
  }
  if (!requiredDate || !requiredTime) {
    res.status(400).json({ error: 'Required date and time are required' });
    return;
  }

  try {
    db.exec('BEGIN');
    const patientResult = db
      .prepare(
        `INSERT INTO patients (
          user_id, guardian_name, phone, whatsapp, patient_name,
          required_blood_group, division, district, upazila, disease_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user?.userId ?? null,
        guardianName,
        phone,
        whatsapp,
        patientName,
        bloodGroup,
        division,
        district,
        upazila,
        diseaseName
      );

    const patientId = Number(patientResult.lastInsertRowid);

    const requestResult = db
      .prepare(
        `INSERT INTO blood_requests (
          patient_id, user_id, is_emergency, guardian_name, patient_name,
          contact_number, whatsapp_number, blood_group, units_required,
          hospital_name, division, district, upazila, area, hospital_address,
          hospital_lat, hospital_lng, required_date, required_time,
          disease_name, additional_info, status
        ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
      )
      .run(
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
        additionalInfo
      );

    db.exec('COMMIT');

    const created = db
      .prepare(
        `SELECT id, is_emergency, blood_group, units_required, hospital_name,
                division, district, upazila, area, hospital_address,
                hospital_lat, hospital_lng, required_date, required_time,
                contact_number, whatsapp_number, additional_info, status, created_at
         FROM blood_requests WHERE id = ?`
      )
      .get(Number(requestResult.lastInsertRowid));

    res.status(201).json({ request: created, patient_id: patientId });
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Create blood request error:', err);
    res.status(500).json({ error: 'Failed to submit blood request' });
  }
});

/**
 * Submit a quick Emergency Blood Request.
 */
router.post('/emergency', authenticateOptional, (req: AuthenticatedRequest, res) => {
  const db = getDb();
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

  const result = db
    .prepare(
      `INSERT INTO blood_requests (
        user_id, is_emergency, patient_name, contact_number, whatsapp_number,
        blood_group, units_required, hospital_name, division, district, upazila,
        area, hospital_address, hospital_lat, hospital_lng,
        required_date, required_time, additional_info, status
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    )
    .run(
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
      additionalInfo
    );

  const created = db
    .prepare(
      `SELECT id, is_emergency, blood_group, units_required, hospital_name,
              division, district, upazila, area, hospital_address,
              hospital_lat, hospital_lng, required_date, required_time,
              contact_number, whatsapp_number, additional_info, status, created_at
       FROM blood_requests WHERE id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ request: created });
});

/**
 * Public list of active requests.
 * Private patient details (patient_name, disease_name, guardian_name) are withheld from public exposure.
 */
router.get('/', (req, res) => {
  const db = getDb();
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

  const rows = db
    .prepare(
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
       ORDER BY is_emergency DESC, created_at DESC`
    )
    .all(...params);

  res.json({ requests: rows });
});

/**
 * Authenticated user's own submitted blood requests, including accepted donor responses.
 * Exact donor meeting coordinates are only shared if the donor explicitly permitted it.
 */
router.get('/mine', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const requests = db
    .prepare(
      `SELECT * FROM blood_requests WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(req.user!.userId) as Array<Record<string, unknown>>;

  const responsesStmt = db.prepare(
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
       d.area AS donor_area,
       CASE WHEN dr.share_exact_location = 1 THEN d.latitude ELSE NULL END AS exact_lat,
       CASE WHEN dr.share_exact_location = 1 THEN d.longitude ELSE NULL END AS exact_lng
     FROM donor_responses dr
     JOIN donors d ON d.id = dr.donor_id
     WHERE dr.request_id = ? AND dr.status = 'accepted'`
  );

  const enriched = requests.map((r) => ({
    ...r,
    accepted_donors: responsesStmt.all(Number(r.id)),
  }));

  res.json({ requests: enriched });
});

router.patch('/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const status = req.body?.status;

  if (!['active', 'fulfilled', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const existing = db
    .prepare('SELECT id, user_id FROM blood_requests WHERE id = ?')
    .get(id) as { id: number; user_id: number | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  if (existing.user_id !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to update this request' });
    return;
  }

  db.prepare(
    `UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(status, id);

  res.json({ success: true, status });
});

export default router;
