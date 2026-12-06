import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.ts';
import { isValidBloodGroup, sanitizeText } from '../utils/validation.ts';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', async (_req, res) => {
  const db = await getDb();
  const [totalDonors, verifiedDonors, availableDonors, activeRequests, totalUsers] =
    await Promise.all([
      db.get<{ c: number }>('SELECT COUNT(*) as c FROM donors'),
      db.get<{ c: number }>('SELECT COUNT(*) as c FROM donors WHERE is_verified = 1'),
      db.get<{ c: number }>(
        "SELECT COUNT(*) as c FROM donors WHERE availability = 'available'"
      ),
      db.get<{ c: number }>(
        "SELECT COUNT(*) as c FROM blood_requests WHERE status = 'active'"
      ),
      db.get<{ c: number }>('SELECT COUNT(*) as c FROM users'),
    ]);

  res.json({
    stats: {
      total_donors: totalDonors?.c ?? 0,
      verified_donors: verifiedDonors?.c ?? 0,
      available_donors: availableDonors?.c ?? 0,
      active_requests: activeRequests?.c ?? 0,
      total_users: totalUsers?.c ?? 0,
    },
  });
});

router.get('/donors', async (req, res) => {
  const db = await getDb();
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const rows = search
    ? await db.all(
        `SELECT d.*, u.is_active AS user_is_active
         FROM donors d
         JOIN users u ON u.id = d.user_id
         WHERE lower(d.full_name) LIKE lower(?)
            OR d.phone LIKE ?
            OR lower(d.district) LIKE lower(?)
            OR lower(d.blood_group) = lower(?)
         ORDER BY d.created_at DESC`,
        [`%${search}%`, `%${search}%`, `%${search}%`, search]
      )
    : await db.all(
        `SELECT d.*, u.is_active AS user_is_active
         FROM donors d
         JOIN users u ON u.id = d.user_id
         ORDER BY d.created_at DESC`
      );

  res.json({ donors: rows });
});

router.patch('/donors/:id/verify', async (req, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const isVerified = req.body?.is_verified ? 1 : 0;

  const existing = await db.get('SELECT id FROM donors WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Donor not found' });
    return;
  }

  await db.run(
    `UPDATE donors SET is_verified = ?, updated_at = datetime('now') WHERE id = ?`,
    [isVerified, id]
  );

  res.json({ success: true, is_verified: Boolean(isVerified) });
});

router.put('/donors/:id', async (req, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const existing = await db.get<Record<string, unknown>>(
    'SELECT * FROM donors WHERE id = ?',
    [id]
  );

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

  await db.run(
    `UPDATE donors
     SET full_name = ?, blood_group = ?, availability = ?, donation_type = ?, area = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [fullName, bloodGroup, availability, donationType, area, id]
  );

  const updated = await db.get('SELECT * FROM donors WHERE id = ?', [id]);
  res.json({ donor: updated });
});

router.delete('/donors/:id', async (req, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const donor = await db.get<{ id: number; user_id: number }>(
    'SELECT id, user_id FROM donors WHERE id = ?',
    [id]
  );

  if (!donor) {
    res.status(404).json({ error: 'Donor not found' });
    return;
  }

  await db.run('DELETE FROM donors WHERE id = ?', [id]);
  res.json({ success: true });
});

router.get('/requests', async (_req, res) => {
  const db = await getDb();
  const rows = await db.all(`SELECT * FROM blood_requests ORDER BY created_at DESC`);
  res.json({ requests: rows });
});

router.patch('/requests/:id', async (req, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const status = req.body?.status;

  if (!['active', 'fulfilled', 'cancelled', 'removed'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const existing = await db.get('SELECT id FROM blood_requests WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  await db.run(
    `UPDATE blood_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`,
    [status, id]
  );

  res.json({ success: true, status });
});

router.delete('/requests/:id', async (req, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const result = await db.run('DELETE FROM blood_requests WHERE id = ?', [id]);
  if (result.rowsAffected === 0) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }
  res.json({ success: true });
});

router.get('/users', async (_req, res) => {
  const db = await getDb();
  const users = await db.all(
    `SELECT id, full_name, phone, email, role, account_mode, is_active, created_at
     FROM users
     ORDER BY created_at DESC`
  );
  res.json({ users });
});

router.patch('/users/:id', async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const id = Number(req.params.id);
  const existing = await db.get<{ id: number; role: string; is_active: number }>(
    'SELECT id, role, is_active FROM users WHERE id = ?',
    [id]
  );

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

  await db.run(
    `UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`,
    [isActive, id]
  );

  res.json({ success: true, is_active: Boolean(isActive) });
});

router.delete('/users/:id', async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const id = Number(req.params.id);

  if (id === req.user!.userId) {
    res.status(400).json({ error: 'Cannot delete your own admin account' });
    return;
  }

  const target = await db.get<{ id: number; role: string }>(
    'SELECT id, role FROM users WHERE id = ?',
    [id]
  );

  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await db.run('DELETE FROM users WHERE id = ?', [id]);
  res.json({ success: true });
});

export default router;
