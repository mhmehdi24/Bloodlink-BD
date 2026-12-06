import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.ts';
import { isValidBloodGroup, sanitizeText } from '../utils/validation.ts';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', (_req, res) => {
  const db = getDb();
  const totalDonors = (
    db.prepare('SELECT COUNT(*) as c FROM donors').get() as { c: number }
  ).c;
  const verifiedDonors = (
    db.prepare('SELECT COUNT(*) as c FROM donors WHERE is_verified = 1').get() as { c: number }
  ).c;
  const availableDonors = (
    db
      .prepare("SELECT COUNT(*) as c FROM donors WHERE availability = 'available'")
      .get() as { c: number }
  ).c;
  const activeRequests = (
    db
      .prepare("SELECT COUNT(*) as c FROM blood_requests WHERE status = 'active'")
      .get() as { c: number }
  ).c;
  const totalUsers = (
    db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }
  ).c;

  res.json({
    stats: {
      total_donors: totalDonors,
      verified_donors: verifiedDonors,
      available_donors: availableDonors,
      active_requests: activeRequests,
      total_users: totalUsers,
    },
  });
});

router.get('/donors', (req, res) => {
  const db = getDb();
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const rows = search
    ? db
        .prepare(
          `SELECT d.*, u.is_active AS user_is_active
           FROM donors d
           JOIN users u ON u.id = d.user_id
           WHERE lower(d.full_name) LIKE lower(?)
              OR d.phone LIKE ?
              OR lower(d.district) LIKE lower(?)
              OR lower(d.blood_group) = lower(?)
           ORDER BY d.created_at DESC`
        )
        .all(`%${search}%`, `%${search}%`, `%${search}%`, search)
    : db
        .prepare(
          `SELECT d.*, u.is_active AS user_is_active
           FROM donors d
           JOIN users u ON u.id = d.user_id
           ORDER BY d.created_at DESC`
        )
        .all();

  res.json({ donors: rows });
});

router.patch('/donors/:id/verify', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const isVerified = req.body?.is_verified ? 1 : 0;

  const existing = db.prepare('SELECT id FROM donors WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Donor not found' });
    return;
  }

  db.prepare(
    `UPDATE donors SET is_verified = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(isVerified, id);

  res.json({ success: true, is_verified: Boolean(isVerified) });
});

router.put('/donors/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM donors WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Donor not found' });
    return;
  }

  const body = req.body ?? {};
  const fullName =
    body.full_name !== undefined
      ? sanitizeText(body.full_name, 120)
      : String(existing.full_name);
  const bloodGroup =
    body.blood_group !== undefined ? body.blood_group : String(existing.blood_group);
  const availability =
    body.availability === 'available' || body.availability === 'unavailable'
      ? body.availability
      : String(existing.availability);
  const donationType =
    body.donation_type === 'free' || body.donation_type === 'compensated'
      ? body.donation_type
      : String(existing.donation_type);
  const area =
    body.area !== undefined ? sanitizeText(body.area, 120) : String(existing.upazila);

  if (!fullName || !isValidBloodGroup(bloodGroup)) {
    res.status(400).json({ error: 'Valid name and blood group are required' });
    return;
  }

  db.prepare(
    `UPDATE donors
     SET full_name = ?, blood_group = ?, availability = ?, donation_type = ?, area = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(fullName, bloodGroup, availability, donationType, area, id);

  const updated = db.prepare('SELECT * FROM donors WHERE id = ?').get(id);
  res.json({ donor: updated });
});

router.delete('/donors/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const donor = db
    .prepare('SELECT id, user_id FROM donors WHERE id = ?')
    .get(id) as { id: number; user_id: number } | undefined;

  if (!donor) {
    res.status(404).json({ error: 'Donor not found' });
    return;
  }

  db.prepare('DELETE FROM donors WHERE id = ?').run(id);
  res.json({ success: true });
});

router.get('/requests', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM blood_requests ORDER BY created_at DESC`)
    .all();
  res.json({ requests: rows });
});

router.patch('/requests/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const status = req.body?.status;

  if (!['active', 'fulfilled', 'cancelled', 'removed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const existing = db.prepare('SELECT id FROM blood_requests WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  db.prepare(
    `UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(status, id);

  res.json({ success: true, status });
});

router.delete('/requests/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM blood_requests WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }
  res.json({ success: true });
});

router.get('/users', (_req, res) => {
  const db = getDb();
  const users = db
    .prepare(
      `SELECT id, full_name, phone, email, role, is_active, created_at
       FROM users
       ORDER BY created_at DESC`
    )
    .all();
  res.json({ users });
});

router.patch('/users/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT id, role, is_active FROM users WHERE id = ?')
    .get(id) as { id: number; role: string; is_active: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (id === req.user!.userId && req.body?.is_active === false) {
    res.status(400).json({ error: 'You cannot deactivate your own admin account' });
    return;
  }

  const isActive =
    req.body?.is_active !== undefined
      ? req.body.is_active
        ? 1
        : 0
      : existing.is_active;

  db.prepare(
    `UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(isActive, id);

  res.json({ success: true, is_active: Boolean(isActive) });
});

router.delete('/users/:id', (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const id = Number(req.params.id);

  if (id === req.user!.userId) {
    res.status(400).json({ error: 'Cannot delete your own admin account' });
    return;
  }

  const target = db
    .prepare('SELECT id, role FROM users WHERE id = ?')
    .get(id) as { id: number; role: string } | undefined;

  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ success: true });
});

export default router;
