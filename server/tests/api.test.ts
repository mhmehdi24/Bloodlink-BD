import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const tmpDbPath = path.join(os.tmpdir(), `bloodlink-test-${Date.now()}.db`);
process.env.DB_PATH = tmpDbPath;
process.env.ADMIN_PHONE = '01700000000';
process.env.ADMIN_PASSWORD = 'Admin@TestPassword1';
process.env.SKIP_DEMO_SEED = '1';

import { createApp } from '../app.ts';
import { getDb, resetDbForTests, seedSampleTestData } from '../db.ts';
import { haversineDistanceKm } from '../utils/geo.ts';

let server: http.Server;
let baseUrl = '';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function reqJson<T = any>(
  urlPath: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test.before(async () => {
  await getDb();
  const app = createApp();
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

test.after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve()))
  );
  resetDbForTests();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tmpDbPath}${suffix}`;
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
      } catch {
        // ignore if locked by OS handle
      }
    }
  }
});

test('Schema includes all 6 required tables', async () => {
  const db = await getDb();
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  );
  const names = new Set(tables.map((t) => t.name));

  for (const expected of [
    'users',
    'donors',
    'patients',
    'blood_requests',
    'donor_responses',
    'donation_history',
  ]) {
    assert(names.has(expected), `Missing table: ${expected}`);
  }
});

test('Full donor, patient, maps distance/privacy, dashboard, and admin lifecycle', async () => {
  // 1. Register two real donors in Dhaka (Dhanmondi and Mirpur)
  const d1 = await reqJson('/auth/register-donor', {
    method: 'POST',
    body: {
      full_name: 'Karim Ahmed',
      blood_group: 'O+',
      phone: '01711111111',
      whatsapp: '01711111111',
      facebook_url: 'https://facebook.com/karim',
      account_mode: 'donor_finder',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhanmondi',
      full_address_private: 'House 12, Flat 4B, Dhanmondi',
      latitude: 23.7461,
      longitude: 90.3742,
      last_donation_date: '2026-01-10',
      donation_type: 'free',
      availability: 'available',
      public_consent: true,
      password: 'password123',
    },
  });
  assert.equal(d1.status, 201);
  assert.equal(d1.data.user.account_mode, 'donor_finder');
  const donor1Token = d1.data.token as string;
  const donor1Id = d1.data.donor.id as number;

  const d2 = await reqJson('/auth/register-donor', {
    method: 'POST',
    body: {
      full_name: 'Rahim Mia',
      blood_group: 'O+',
      phone: '01822222222',
      whatsapp: '01822222222',
      account_mode: 'donor',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      full_address_private: 'Section 10, Block B, Mirpur',
      latitude: 23.8069,
      longitude: 90.3687,
      donation_type: 'compensated',
      availability: 'available',
      public_consent: true,
      password: 'password123',
    },
  });
  assert.equal(d2.status, 201);
  assert.equal(d2.data.user.account_mode, 'donor');

  // Finder-only signup + My Requests flow
  const finderReg = await reqJson('/auth/register-patient', {
    method: 'POST',
    body: {
      full_name: 'Finder Salma',
      phone: '01933333333',
      password: 'password123',
    },
  });
  assert.equal(finderReg.status, 201);
  assert.equal(finderReg.data.user.account_mode, 'finder');
  const finderToken = finderReg.data.token as string;

  // 2. Public search from Dhaka Medical College (23.7257, 90.3976)
  const searchNearby = await reqJson(
    '/donors?blood_group=O%2B&hospital_lat=23.7257&hospital_lng=90.3976&max_km=20'
  );
  assert.equal(searchNearby.status, 200);
  assert.equal(searchNearby.data.donors.length, 2);
  assert.equal(searchNearby.data.donors[0].full_name, 'Karim Ahmed');
  assert.equal(searchNearby.data.donors[1].full_name, 'Rahim Mia');
  assert.ok(
    searchNearby.data.donors[0].approx_distance_km <
      searchNearby.data.donors[1].approx_distance_km
  );

  const publicDonor = searchNearby.data.donors[0];
  assert.equal(publicDonor.full_address_private, undefined);
  assert.equal(publicDonor.latitude, undefined);
  assert.equal(publicDonor.longitude, undefined);
  const offsetKm = haversineDistanceKm(
    23.7461,
    90.3742,
    publicDonor.approx_lat,
    publicDonor.approx_lng
  );
  assert.ok(offsetKm >= 0.2 && offsetKm <= 0.8, `Expected privacy offset, got ${offsetKm}`);

  const within5km = await reqJson(
    '/donors?blood_group=O%2B&hospital_lat=23.7257&hospital_lng=90.3976&max_km=5'
  );
  assert.equal(within5km.status, 200);
  assert.equal(within5km.data.donors.length, 1);
  assert.equal(within5km.data.donors[0].full_name, 'Karim Ahmed');

  // 3. Submit Patient / Guardian request as Finder
  const patientReq = await reqJson('/requests', {
    method: 'POST',
    token: finderToken,
    body: {
      full_name: 'Finder Salma',
      phone: '01933333333',
      whatsapp: '01933333333',
      patient_name: 'Confidential Patient X',
      required_blood_group: 'O+',
      units_required: 2,
      hospital_name: 'Dhaka Medical College Hospital',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Shahbagh',
      hospital_address: 'Secretariat Rd, Dhaka 1000',
      hospital_lat: 23.7257,
      hospital_lng: 90.3976,
      required_date: '2026-12-06',
      required_time: '14:00',
      disease_name: 'Dengue Fever',
    },
  });
  assert.equal(patientReq.status, 201);
  const reqId = patientReq.data.request.id as number;

  // 4. Submit Emergency request and verify public privacy protection
  const emgReq = await reqJson('/requests/emergency', {
    method: 'POST',
    body: {
      patient_name: 'Private Emergency Patient',
      contact_number: '01644444444',
      blood_group: 'AB-',
      units_required: 1,
      hospital_name: 'Square Hospital',
      hospital_location: 'Panthapath, Dhaka',
      required_date: '2026-12-05',
      required_time: '18:00',
      additional_info: 'Urgent surgery',
    },
  });
  assert.equal(emgReq.status, 201);

  const publicReqs = await reqJson('/requests');
  assert.equal(publicReqs.status, 200);
  assert.equal(publicReqs.data.requests.length, 2);
  for (const r of publicReqs.data.requests) {
    assert.equal(r.patient_name, undefined);
    assert.equal(r.disease_name, undefined);
  }

  // 5. Donor Dashboard: accept request + Finder checks /requests/mine
  const incoming = await reqJson('/donors/me/requests', { token: donor1Token });
  assert.equal(incoming.status, 200);
  assert.ok(incoming.data.requests.length >= 1);

  const respond = await reqJson(`/donors/me/requests/${reqId}/respond`, {
    method: 'POST',
    token: donor1Token,
    body: { status: 'accepted', share_exact_location: true },
  });
  assert.equal(respond.status, 200);

  const myReqs = await reqJson('/requests/mine', { token: finderToken });
  assert.equal(myReqs.status, 200);
  assert.equal(myReqs.data.requests.length, 1);
  assert.equal(myReqs.data.requests[0].accepted_donors.length, 1);
  assert.equal(myReqs.data.requests[0].accepted_donors[0].exact_lat, 23.7461);

  const addHist = await reqJson('/donors/me/history', {
    method: 'POST',
    token: donor1Token,
    body: {
      donation_date: '2026-12-05',
      hospital_name: 'Dhaka Medical College Hospital',
      units: 1,
    },
  });
  assert.equal(addHist.status, 201);

  const markUnavailable = await reqJson('/donors/me', {
    method: 'PUT',
    token: donor1Token,
    body: { availability: 'unavailable' },
  });
  assert.equal(markUnavailable.status, 200);

  const afterUnavailable = await reqJson('/donors?blood_group=O%2B');
  assert.equal(afterUnavailable.data.donors.length, 1);
  assert.equal(afterUnavailable.data.donors[0].full_name, 'Rahim Mia');

  // 6. Admin Panel login, verify donor, remove fake request
  const adminLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: {
      identifier: process.env.ADMIN_PHONE,
      password: process.env.ADMIN_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token as string;

  const verifyRes = await reqJson(`/admin/donors/${donor1Id}/verify`, {
    method: 'PATCH',
    token: adminToken,
    body: { is_verified: true },
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.is_verified, true);

  const removeReq = await reqJson(`/admin/requests/${emgReq.data.request.id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(removeReq.status, 200);

  const reqsAfterDelete = await reqJson('/requests');
  assert.equal(reqsAfterDelete.data.requests.length, 1);
});

test('Sample test data seeding works cleanly for donor search', async () => {
  const db = await getDb();
  const before = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM donors'))?.c ?? 0;
  assert.ok(before >= 1);
  await db.exec("DELETE FROM donors; DELETE FROM users WHERE role != 'admin';");
  await seedSampleTestData(db);
  const after = (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM donors'))?.c ?? 0;
  assert.equal(after, 14);
});

test('Security headers, rate-limit headers, and 90-day eligibility filter', async () => {
  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(healthRes.headers.get('ratelimit-limit'));

  const tenDaysAgo = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  const recentReg = await reqJson('/auth/register-donor', {
    method: 'POST',
    body: {
      full_name: 'Recent Donor',
      blood_group: 'A-',
      phone: '01755555555',
      whatsapp: '01755555555',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Savar',
      full_address_private: 'Savar Bazar',
      latitude: 23.8583,
      longitude: 90.2667,
      last_donation_date: tenDaysAgo,
      donation_type: 'free',
      availability: 'available',
      public_consent: true,
      password: 'password123',
    },
  });
  assert.equal(recentReg.status, 201);

  const allAMinus = await reqJson('/donors?blood_group=A-');
  const recentEntry = allAMinus.data.donors.find(
    (d: { full_name: string }) => d.full_name === 'Recent Donor'
  );
  assert.ok(recentEntry);
  assert.equal(recentEntry.is_eligible, false);
  assert.ok(recentEntry.days_remaining >= 79 && recentEntry.days_remaining <= 81);

  const eligibleOnly = await reqJson('/donors?blood_group=A-&eligible_only=1');
  const foundInEligible = eligibleOnly.data.donors.find(
    (d: { full_name: string }) => d.full_name === 'Recent Donor'
  );
  assert.equal(foundInEligible, undefined);
});
