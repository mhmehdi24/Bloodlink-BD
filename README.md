# BloodLink – Blood Donor Finder Bangladesh

**রক্ত খুঁজুন, জীবন বাঁচান** (*Find Blood Donors Near You*)

A simple, mobile-first, bilingual (Bangla default + English toggle) blood donor finder web application for Bangladesh built with React, TypeScript, Express, SQLite (`node:sqlite`), and Google Maps JavaScript API.

---

## Features

- **Bilingual UI (Bangla default, English option)**: Simple, large-button interface designed for ordinary users in Bangladesh.
- **Donor Registration & Authentication**: Personal info, Bangladesh Division/District/Upazila/Area, private full address, interactive Google Map marker placement + GPS current location, donation type (Free / Compensated), availability, and public consent.
- **Patient / Guardian Blood Request**: Submit detailed blood requests with hospital Google Maps pin and directly jump to nearby donors.
- **Emergency Blood Requests**: Quick emergency request posting and live active requests feed (protecting private patient identity and medical conditions).
- **Donor Search & Google Maps Nearby Finder**:
  - Filter by Blood Group, Division, District, Upazila, Area, and optional Hospital distance.
  - Real interactive Google Map showing Hospital pin and approximate donor pins within `5 km`, `10 km`, `20 km`, or `50 km`, sorted nearest-first.
  - Distances are straight-line Haversine approximations and clearly labeled as approximate (not driving distance).
  - Privacy-by-design: Exact residential coordinates and private addresses are never exposed publicly.
- **Donor Dashboard**: Update profile, edit map pin, toggle availability, respond to incoming requests (Accept/Reject + optional exact meeting location sharing), and manage donation history.
- **Admin Panel**: Verify/unverify donors, edit or remove donor records, remove fake requests, and manage user accounts.

---

## Google Maps API Configuration

Google Maps is a core feature of BloodLink. To load the interactive map:

1. Open [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Create or select a project and enable **Maps JavaScript API**.
3. Create an API key (optionally restrict it to your domain / `http://localhost:5173/*`).
4. Open `bloodlink/.env` and set:
   ```env
   VITE_GOOGLE_MAPS_API_KEY=YOUR_GOOGLE_MAPS_API_KEY
   GOOGLE_MAPS_API_KEY=YOUR_GOOGLE_MAPS_API_KEY
   ```
5. Restart the dev server (`npm run dev`).

*(If you don't have `.env` configured yet, the map component also displays an inline input box where you can paste a temporary Google Maps API key for testing.)*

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

### Default Admin Credentials (from `.env`)
- **Phone**: `01700000000`
- **Password**: `Admin@BloodLink2026`

---

## Running Tests & Build Verification

```bash
npm run test:api
npm run build
```
