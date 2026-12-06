# BloodLink – Blood Donor Finder Bangladesh

**রক্ত খুঁজুন, জীবন বাঁচান** (*Find Blood Donors Near You*)

A simple, mobile-first, bilingual (Bangla default + English toggle) blood donor finder web application for Bangladesh built with React, TypeScript, Express, LibSQL/SQLite (`@libsql/client`), and Leaflet / OpenStreetMap (with optional Google Maps JavaScript API support).

---

## Features

- **3 Registration Options**:
  1. **Donor + Finder (Best / Recommended)** — donate blood and track blood requests in one account
  2. **Donor Only** — join the map and respond to requests
  3. **Finder Only** — quick 10-second signup to submit and track requests
- **Bilingual UI (Bangla default, English option)**: Large tap targets, mobile-first layout.
- **Zero-Key Interactive Maps (+ Optional Google Maps)**: Works immediately with Leaflet + OpenStreetMap (no API key needed) and automatically upgrades to Google Maps JavaScript API if `VITE_GOOGLE_MAPS_API_KEY` is configured.
- **90-Day Donation Eligibility Indicator**: Shows cooldown status and `Eligible only (90+ days)` filtering.
- **Privacy Protection**: Exact donor residential coordinates & private addresses are never exposed publicly; patient identity & medical details are hidden on public request boards.

---

## Deploy Live on Vercel (Free + Persistent Database)

Because Vercel serverless functions have an ephemeral filesystem, connect a free **Turso** cloud SQLite database (`@libsql/client` is already built in!):

1. **Create a free Turso database** at https://turso.tech (1 database, e.g. `bloodlink-bd`), and copy:
   - `TURSO_DATABASE_URL` (e.g. `libsql://bloodlink-bd-yourname.turso.io`)
   - `TURSO_AUTH_TOKEN`
2. **Import your GitHub repo** (`mhmehdi24/Bloodlink-BD`) at https://vercel.com/new.
3. **Add Environment Variables in Vercel Project Settings**:
   - `TURSO_DATABASE_URL` = your Turso URL
   - `TURSO_AUTH_TOKEN` = your Turso token
   - `JWT_SECRET` = a long random string
   - `GEO_PRIVACY_SALT` = another long random string
   - `ADMIN_PHONE` = your admin phone (e.g. `01700000000`)
   - `ADMIN_PASSWORD` = a strong admin password
   - `SKIP_DEMO_SEED` = `1` (recommended once ready for real friends' data; omit or set `0` if you want the 14 sample test donors)
4. Click **Deploy**! Vercel provides HTTPS automatically (which enables mobile GPS `Use Current GPS Location`!).

---

## Running Locally

```bash
cd bloodlink
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- Local database: `bloodlink/data/bloodlink.db`

## Running Tests & Build

```bash
npm run test:api
npm run build
```
