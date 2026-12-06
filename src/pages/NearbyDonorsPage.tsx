import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS } from '../data/bangladeshLocations';
import { NearbyDonorsMap, type PublicDonorPin } from '../components/NearbyDonorsMap';
import { DonorCard } from '../components/DonorCard';
import { apiFetch } from '../api/client';

const DISTANCE_OPTIONS = [5, 10, 20, 50] as const;

export function NearbyDonorsPage() {
  const { t, lang } = useLanguage();
  const [searchParams] = useSearchParams();

  const initialLat = Number(searchParams.get('lat')) || 23.7257;
  const initialLng = Number(searchParams.get('lng')) || 90.3976;
  const initialBlood = searchParams.get('blood_group') || '';
  const initialDonorId = Number(searchParams.get('donor')) || null;

  const [hospitalLat, setHospitalLat] = useState(initialLat);
  const [hospitalLng, setHospitalLng] = useState(initialLng);
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [bloodGroup, setBloodGroup] = useState(initialBlood);
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [donors, setDonors] = useState<PublicDonorPin[]>([]);
  const [selectedDonor, setSelectedDonor] = useState<PublicDonorPin | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNearby = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        hospital_lat: String(hospitalLat),
        hospital_lng: String(hospitalLng),
        max_km: String(radiusKm),
      });
      if (bloodGroup) qs.set('blood_group', bloodGroup);
      if (eligibleOnly) qs.set('eligible_only', '1');

      const data = await apiFetch<{ donors: PublicDonorPin[] }>(
        `/donors?${qs.toString()}`
      );
      setDonors(data.donors);
      if (initialDonorId) {
        const match = data.donors.find((d) => d.id === initialDonorId);
        if (match) setSelectedDonor(match);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch nearby donors');
    } finally {
      setLoading(false);
    }
  }, [hospitalLat, hospitalLng, radiusKm, bloodGroup, eligibleOnly, initialDonorId]);

  useEffect(() => {
    fetchNearby();
  }, [fetchNearby]);

  return (
    <div className="container page-section">
      <h1 style={{ marginBottom: '0.3rem' }}>{t('nearbyTitle')}</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1rem' }}>
        {t('nearbySubtitle')}
      </p>

      <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
        {t('straightLineNote')}
      </div>

      <section className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-grid" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="nearby-blood">{t('bloodGroup')}</label>
            <select
              id="nearby-blood"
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

          <div className="field">
            <span style={{ fontWeight: 600, fontSize: '0.96rem' }}>
              {t('distanceFilter')}
            </span>
            <div className="radio-group">
              {DISTANCE_OPTIONS.map((km) => (
                <label key={km} className="choice-label">
                  <input
                    type="radio"
                    name="radius_km"
                    value={km}
                    checked={radiusKm === km}
                    onChange={() => setRadiusKm(km)}
                  />
                  <span>
                    {km} {t('kmUnit')}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="choice-label">
              <input
                type="checkbox"
                checked={eligibleOnly}
                onChange={(e) => setEligibleOnly(e.target.checked)}
              />
              <span>
                {lang === 'bn'
                  ? 'শুধুমাত্র উপযুক্ত দাতা (৯০+ দিন)'
                  : 'Eligible only (90+ days)'}
              </span>
            </label>
          </div>
        </div>

        <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>{t('step1Hospital')}</p>

        <NearbyDonorsMap
          hospitalLat={hospitalLat}
          hospitalLng={hospitalLng}
          radiusKm={radiusKm}
          donors={donors}
          selectedDonorId={selectedDonor?.id ?? null}
          onHospitalChange={(lat, lng) => {
            setHospitalLat(lat);
            setHospitalLng(lng);
          }}
          onSelectDonor={(d) => setSelectedDonor(d)}
        />

        <p
          style={{
            marginTop: '0.75rem',
            marginBottom: 0,
            fontSize: '0.9rem',
            color: 'var(--text-muted)',
          }}
        >
          {lang === 'bn' ? 'হাসপাতালের স্থানাঙ্ক:' : 'Hospital Coordinates:'}{' '}
          <strong>
            {hospitalLat.toFixed(5)}, {hospitalLng.toFixed(5)}
          </strong>{' '}
          • <strong>{donors.length}</strong> {t('donorsFoundCount')} ({radiusKm}{' '}
          {t('withinKm')})
        </p>
      </section>

      {selectedDonor && (
        <section style={{ marginBottom: '1.25rem' }} aria-label="Selected donor">
          <h2 style={{ fontSize: '1.15rem', marginBottom: '0.6rem' }}>
            {lang === 'bn' ? 'নির্বাচিত রক্তদাতা' : 'Selected Donor'}
          </h2>
          <DonorCard donor={selectedDonor} highlighted />
        </section>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <section aria-labelledby="nearest-list-heading">
        <h2 id="nearest-list-heading" style={{ fontSize: '1.2rem', marginBottom: '0.85rem' }}>
          {t('nearestListHeading')} ({donors.length})
        </h2>

        {loading ? (
          <p role="status">Loading...</p>
        ) : donors.length === 0 ? (
          <div className="card">
            <p style={{ margin: 0 }}>{t('noDonorsFound')}</p>
          </div>
        ) : (
          <div className="grid-2">
            {donors.map((donor) => (
              <DonorCard
                key={donor.id}
                donor={donor}
                highlighted={selectedDonor?.id === donor.id}
                onViewOnMap={(d) => {
                  setSelectedDonor(d);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
