# BloodLink – Blood Donor Finder Bangladesh

**রক্ত খুঁজুন, জীবন বাঁচান** (*Find Blood Donors Near You*)

A simple, mobile-first, bilingual (Bangla default + English toggle) blood donor finder web application for Bangladesh built with React, TypeScript, Express, SQLite (`node:sqlite`), and Leaflet / OpenStreetMap (with optional Google Maps JavaScript API support).

---

## Features

- **Bilingual UI (Bangla default, English option)**: Simple, large-button interface designed for ordinary users in Bangladesh.
- **Zero-Key Interactive Maps (+ Optional Google Maps)**: Works out of the box with Leaflet + OpenStreetMap (no API key needed) and automatically upgrades to Google Maps JavaScript API if `VITE_GOOGLE_MAPS_API_KEY` is configured.
- **Donor Registration & Authentication**: Personal info, Bangladesh Division/District/Upazila, private full address, interactive map marker placement + GPS current location, donation type (Free / Compensated), availability, and public consent.
- **90-Day Donation Eligibility Indicator**: Automatically computes days since last blood donation and provides an `Eligible only (90+ days)` filter.
- **Patient / Guardian Blood Request & Emergency Requests**: Submit urgent blood requests with hospital pin and view active requests while protecting private patient identity and medical conditions.
- **Nearby Donors Map**: Pin a hospital on the map and filter available donors within `5 km`, `10 km`, `20 km`, or `50 km`, sorted nearest-first with straight-line approximation notices and privacy-protected donor pins.
- **Donor Dashboard & Admin Panel**: Manage profile, map location, availability, incoming blood request responses, donation history, donor verification, and moderation.

---

## Running Locally

```bash
cd bloodlink
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- Database: `bloodlink/data/bloodlink.db` (auto-created on startup with all 6 tables)

### Production Deployment Checklist

1. **Set strong secrets** in `.env`:
   - `NODE_ENV=production`
   - `JWT_SECRET` (long random string)
   - `GEO_PRIVACY_SALT` (long random string)
   - `ADMIN_PASSWORD` (strong admin password)
2. **Disable sample test data** in production:
   - Set `SKIP_DEMO_SEED=1` so dummy test donors are not created.
3. **Host with HTTPS + Persistent Storage**:
   - Browser GPS (`navigator.geolocation`) requires HTTPS in production.
   - Host on a server/container with a persistent disk volume for `data/bloodlink.db` (e.g., VPS, Railway/Render persistent disk), rather than stateless serverless functions.
4. **Build & Start**:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## Running Tests

```bash
npm run test:api
npm run build
```
