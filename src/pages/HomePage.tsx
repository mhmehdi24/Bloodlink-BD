import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  HeartHandshake,
  MapPin,
  Phone,
  Search,
  UserPlus,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS, getLocationCenter } from '../data/bangladeshLocations';
import { LocationSelector } from '../components/LocationSelector';
import { NearbyDonorsMap, type PublicDonorPin } from '../components/NearbyDonorsMap';
import { DonorCard } from '../components/DonorCard';
import { apiFetch } from '../api/client';

interface PublicRequest {
  id: number;
  is_emergency: number;
  blood_group: string;
  units_required: number;
  hospital_name: string;
  upazila: string | null;
  district: string | null;
  required_date: string;
  required_time: string;
  contact_number: string;
  status: string;
}

export function HomePage() {
  const { t, lang } = useLanguage();

  const [bloodGroup, setBloodGroup] = useState('');
  const [loc, setLoc] = useState({ division: '', district: '', upazila: '' });
  const [activeRequests, setActiveRequests] = useState<PublicRequest[]>([]);

  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResults, setSearchResults] = useState<PublicDonorPin[]>([]);
  const [selectedDonor, setSelectedDonor] = useState<PublicDonorPin | null>(null);

  useEffect(() => {
    apiFetch<{ requests: PublicRequest[] }>('/requests?emergency_only=1')
      .then((data) => setActiveRequests(data.requests.slice(0, 4)))
      .catch(() => setActiveRequests([]));
  }, []);

  const handleQuickSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSearched(true);
    setSearching(true);
    setSearchError('');
    setSelectedDonor(null);

    try {
      const params = new URLSearchParams();
      if (bloodGroup) params.set('blood_group', bloodGroup);
      if (loc.division) params.set('division', loc.division);
      if (loc.district) params.set('district', loc.district);
      if (loc.upazila) params.set('upazila', loc.upazila);

      const data = await apiFetch<{ donors: PublicDonorPin[] }>(
        `/donors?${params.toString()}`
      );
      setSearchResults(data.donors);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const mapCenter = getLocationCenter(loc.division, loc.district);
  const effectiveCenter =
    !loc.division && searchResults.length > 0
      ? { lat: searchResults[0].approx_lat, lng: searchResults[0].approx_lng, zoom: 7 }
      : mapCenter;

  const fullSearchQs = new URLSearchParams();
  if (bloodGroup) fullSearchQs.set('blood_group', bloodGroup);
  if (loc.division) fullSearchQs.set('division', loc.division);
  if (loc.district) fullSearchQs.set('district', loc.district);
  if (loc.upazila) fullSearchQs.set('upazila', loc.upazila);

  return (
    <div className="container page-section">
      <section className="hero-card" aria-labelledby="hero-title">
        <h1 id="hero-title">{t('heroHeading')}</h1>
        <p className="hero-subtitle">{t('heroSubtitle')}</p>
        <p className="hero-desc">{t('heroDesc')}</p>
      </section>

      <section className="card" aria-labelledby="quick-search-heading" style={{ marginBottom: '1.5rem' }}>
        <h2 id="quick-search-heading" style={{ marginBottom: '1rem', fontSize: '1.25rem' }}>
          {t('quickSearchTitle')}
        </h2>

        <search>
          <form onSubmit={handleQuickSearch}>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="field">
                <label htmlFor="home-blood-group">{t('bloodGroup')}</label>
                <select
                  id="home-blood-group"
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
                idPrefix="home"
                division={loc.division}
                district={loc.district}
                upazila={loc.upazila}
                onChange={setLoc}
                allowAll
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={searching}>
              <Search size={20} aria-hidden="true" />
              {t('findDonorsBtn')}
            </button>
          </form>
        </search>
      </section>

      {hasSearched && (
        <section
          className="card"
          aria-labelledby="home-results-heading"
          style={{ marginBottom: '1.75rem' }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              marginBottom: '0.85rem',
            }}
          >
            <h2 id="home-results-heading" style={{ margin: 0, fontSize: '1.2rem' }}>
              {lang === 'bn'
                ? `অনুসন্ধানের ফলাফল (${searchResults.length} জন রক্তদাতা)`
                : `Search Results (${searchResults.length} donors found)`}
            </h2>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <Link
                to={`/find-donors?${fullSearchQs.toString()}`}
                className="btn btn-outline btn-sm"
              >
                {t('navFindBlood')}
              </Link>
              <Link
                to={`/nearby-donors?lat=${effectiveCenter.lat}&lng=${effectiveCenter.lng}${
                  bloodGroup ? `&blood_group=${encodeURIComponent(bloodGroup)}` : ''
                }`}
                className="btn btn-secondary btn-sm"
              >
                <MapPin size={16} aria-hidden="true" />
                {t('navNearbyDonors')}
              </Link>
            </div>
          </div>

          {searchError && (
            <div className="alert alert-error" role="alert">
              {searchError}
            </div>
          )}

          {searching ? (
            <p role="status">{lang === 'bn' ? 'খোঁজা হচ্ছে...' : 'Searching...'}</p>
          ) : (
            <>
              <div style={{ marginBottom: '1rem' }}>
                <NearbyDonorsMap
                  hospitalLat={effectiveCenter.lat}
                  hospitalLng={effectiveCenter.lng}
                  zoom={effectiveCenter.zoom}
                  radiusKm={0}
                  showHospitalMarker={false}
                  donors={searchResults}
                  selectedDonorId={selectedDonor?.id ?? null}
                  onSelectDonor={(donor) => setSelectedDonor(donor)}
                />
              </div>

              {searchResults.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                  {t('noDonorsFound')}
                </p>
              ) : (
                <div className="grid-2">
                  {searchResults.map((donor) => (
                    <DonorCard
                      key={donor.id}
                      donor={donor}
                      highlighted={selectedDonor?.id === donor.id}
                      onViewOnMap={(d) => setSelectedDonor(d)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="grid-4" aria-label="Quick actions" style={{ marginBottom: '1.75rem' }}>
        <Link to="/nearby-donors" className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <MapPin size={28} color="#D62828" aria-hidden="true" style={{ marginBottom: '0.5rem' }} />
          <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem' }}>{t('ctaNearbyTitle')}</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {t('ctaNearbyDesc')}
          </p>
        </Link>

        <Link to="/register-donor" className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <UserPlus size={28} color="#D62828" aria-hidden="true" style={{ marginBottom: '0.5rem' }} />
          <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem' }}>{t('ctaDonorTitle')}</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {t('ctaDonorDesc')}
          </p>
        </Link>

        <Link to="/patient-request" className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
          <HeartHandshake size={28} color="#D62828" aria-hidden="true" style={{ marginBottom: '0.5rem' }} />
          <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem' }}>{t('ctaPatientTitle')}</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {t('ctaPatientDesc')}
          </p>
        </Link>

        <Link to="/emergency" className="card" style={{ textDecoration: 'none', color: 'inherit', borderColor: '#f3b7b7' }}>
          <AlertCircle size={28} color="#D62828" aria-hidden="true" style={{ marginBottom: '0.5rem' }} />
          <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem', color: 'var(--primary)' }}>
            {t('ctaEmergencyTitle')}
          </h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            {t('ctaEmergencyDesc')}
          </p>
        </Link>
      </section>

      <section className="card" aria-labelledby="active-emergency-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <h2 id="active-emergency-heading" style={{ margin: 0, fontSize: '1.2rem' }}>
            {t('activeEmergencyHeading')}
          </h2>
          <Link to="/emergency" className="btn btn-outline btn-sm">
            {t('viewAllRequests')}
          </Link>
        </div>

        {activeRequests.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('noActiveRequests')}</p>
        ) : (
          <div className="grid-2">
            {activeRequests.map((req) => (
              <div
                key={req.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '0.9rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span className="blood-badge">{req.blood_group}</span>
                    <strong>
                      {req.units_required} {t('unitsBag')}
                    </strong>
                  </div>
                  <div style={{ fontWeight: 600 }}>{req.hospital_name}</div>
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    {[req.upazila, req.district].filter(Boolean).join(', ')} • {req.required_date}{' '}
                    {req.required_time}
                  </div>
                </div>

                <a
                  href={`tel:${req.contact_number}`}
                  className="btn btn-primary btn-sm"
                  aria-label={`${lang === 'bn' ? 'কল করুন' : 'Call'} ${req.contact_number}`}
                >
                  <Phone size={16} aria-hidden="true" />
                  {t('callBtn')}
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
