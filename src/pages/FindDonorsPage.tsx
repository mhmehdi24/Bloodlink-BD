import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS, getLocationCenter } from '../data/bangladeshLocations';
import { LocationSelector } from '../components/LocationSelector';
import { DonorCard } from '../components/DonorCard';
import { GoogleMapPicker } from '../components/GoogleMapPicker';
import type { PublicDonorPin } from '../components/NearbyDonorsMap';
import { apiFetch } from '../api/client';

export function FindDonorsPage() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bloodGroup, setBloodGroup] = useState(searchParams.get('blood_group') || '');
  const [loc, setLoc] = useState({
    division: searchParams.get('division') || '',
    district: searchParams.get('district') || '',
    upazila: searchParams.get('upazila') || '',
  });
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [showHospitalMap, setShowHospitalMap] = useState(false);
  const [hospitalCoords, setHospitalCoords] = useState<{
    lat: number | null;
    lng: number | null;
  }>({ lat: null, lng: null });

  const [donors, setDonors] = useState<PublicDonorPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDonors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (bloodGroup) qs.set('blood_group', bloodGroup);
      if (loc.division) qs.set('division', loc.division);
      if (loc.district) qs.set('district', loc.district);
      if (loc.upazila) qs.set('upazila', loc.upazila);
      if (eligibleOnly) qs.set('eligible_only', '1');
      if (hospitalCoords.lat !== null && hospitalCoords.lng !== null) {
        qs.set('hospital_lat', String(hospitalCoords.lat));
        qs.set('hospital_lng', String(hospitalCoords.lng));
      }

      const data = await apiFetch<{ donors: PublicDonorPin[] }>(
        `/donors?${qs.toString()}`
      );
      setDonors(data.donors);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donors');
    } finally {
      setLoading(false);
    }
  }, [bloodGroup, loc, eligibleOnly, hospitalCoords]);

  useEffect(() => {
    fetchDonors();
  }, [fetchDonors]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (bloodGroup) next.set('blood_group', bloodGroup);
    if (loc.division) next.set('division', loc.division);
    if (loc.district) next.set('district', loc.district);
    if (loc.upazila) next.set('upazila', loc.upazila);
    setSearchParams(next);
    fetchDonors();
  };

  const handleReset = () => {
    setBloodGroup('');
    setLoc({ division: '', district: '', upazila: '' });
    setEligibleOnly(false);
    setHospitalCoords({ lat: null, lng: null });
    setSearchParams({});
  };

  const mapCenter = getLocationCenter(loc.division, loc.district);

  return (
    <div className="container page-section">
      <h1 style={{ marginBottom: '0.3rem' }}>{t('findDonorsTitle')}</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1rem' }}>
        {t('findDonorsSubtitle')}
      </p>

      <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
        {t('privacyBanner')}
      </div>

      <section className="card" style={{ marginBottom: '1.5rem' }}>
        <search>
          <form onSubmit={handleSubmit}>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="field">
                <label htmlFor="find-blood">{t('bloodGroup')}</label>
                <select
                  id="find-blood"
                  name="blood_group"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                >
                  <option value="">{t('allBloodGroups')}</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <LocationSelector
                idPrefix="find"
                division={loc.division}
                district={loc.district}
                upazila={loc.upazila}
                onChange={setLoc}
                allowAll
              />
            </div>

            <div style={{ marginBottom: '0.85rem' }}>
              <label className="choice-label">
                <input
                  type="checkbox"
                  checked={eligibleOnly}
                  onChange={(e) => setEligibleOnly(e.target.checked)}
                />
                <span>
                  {t('langToggle') === 'English'
                    ? 'শুধুমাত্র রক্তদানের উপযুক্ত দাতা দেখান (৯০+ দিন পূর্ণ)'
                    : 'Eligible donors only (90+ days since last donation)'}
                </span>
              </label>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.65rem',
                alignItems: 'center',
                marginBottom: showHospitalMap ? '1rem' : 0,
              }}
            >
              <button type="submit" className="btn btn-primary">
                <Search size={18} aria-hidden="true" />
                {t('filterBtn')}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                {t('resetBtn')}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-expanded={showHospitalMap}
                onClick={() => setShowHospitalMap((v) => !v)}
              >
                <MapPin size={16} aria-hidden="true" />
                {t('toggleHospitalMap')}
              </button>
              {hospitalCoords.lat !== null && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setHospitalCoords({ lat: null, lng: null })}
                >
                  {t('clearHospitalMap')}
                </button>
              )}
            </div>

            {showHospitalMap && (
              <div style={{ marginTop: '0.75rem' }}>
                <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                  {t('optionalHospitalMap')}
                </p>
                <GoogleMapPicker
                  lat={hospitalCoords.lat}
                  lng={hospitalCoords.lng}
                  centerLat={mapCenter.lat}
                  centerLng={mapCenter.lng}
                  centerZoom={mapCenter.zoom}
                  onChange={(lat, lng) => setHospitalCoords({ lat, lng })}
                  markerTitle="Hospital"
                />
              </div>
            )}
          </form>
        </search>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p role="status">Loading...</p>
      ) : donors.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0 }}>{t('noDonorsFound')}</p>
        </div>
      ) : (
        <div className="grid-2">
          {donors.map((donor) => (
            <DonorCard key={donor.id} donor={donor} />
          ))}
        </div>
      )}
    </div>
  );
}
