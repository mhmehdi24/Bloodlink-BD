import crypto from 'node:crypto';

const EARTH_RADIUS_KM = 6371;
const DEV_SALT_FALLBACK = 'bloodlink-bd-geo-privacy-v1';

function getPrivacySalt(): string {
  const salt = process.env.GEO_PRIVACY_SALT?.trim();
  if (process.env.NODE_ENV === 'production' && (!salt || salt === DEV_SALT_FALLBACK)) {
    throw new Error('GEO_PRIVACY_SALT must be set to a strong unique value in production.');
  }
  return salt || DEV_SALT_FALLBACK;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes straight-line (great-circle) Haversine distance in kilometers.
 * Always presented in UI as approximate straight-line distance, not driving distance.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Deterministically offsets donor coordinates by ~350m-650m so exact residential
 * coordinates are never exposed publicly while keeping neighborhood accuracy.
 */
export function obfuscateDonorCoordinates(
  donorId: number,
  exactLat: number,
  exactLng: number
): { approxLat: number; approxLng: number } {
  const digest = crypto
    .createHmac('sha256', getPrivacySalt())
    .update(`donor:${donorId}`)
    .digest();

  const angleNorm = digest.readUInt16BE(0) / 65535;
  const distNorm = digest.readUInt16BE(2) / 65535;

  const angle = angleNorm * 2 * Math.PI;
  // Offset between 0.35 km and 0.65 km
  const offsetKm = 0.35 + distNorm * 0.3;

  const dLat = (offsetKm / EARTH_RADIUS_KM) * (180 / Math.PI) * Math.sin(angle);
  const dLng =
    ((offsetKm / EARTH_RADIUS_KM) * (180 / Math.PI) * Math.cos(angle)) /
    Math.max(Math.cos(toRad(exactLat)), 0.1);

  return {
    approxLat: Number((exactLat + dLat).toFixed(4)),
    approxLng: Number((exactLng + dLng).toFixed(4)),
  };
}

/**
 * Validates Bangladesh latitude/longitude bounds (or general valid coordinates).
 */
export function isValidCoordinates(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}
