import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth, type DonorProfile } from '../context/AuthContext';
import { BLOOD_GROUPS, getLocationCenter } from '../data/bangladeshLocations';
import { LocationSelector } from '../components/LocationSelector';
import { GoogleMapPicker } from '../components/GoogleMapPicker';
import { apiFetch } from '../api/client';

interface IncomingRequest {
  id: number;
  is_emergency: number;
  blood_group: string;
  units_required: number;
  hospital_name: string;
  division: string | null;
  district: string | null;
  upazila: string | null;
  area: string | null;
  hospital_address: string | null;
  required_date: string;
  required_time: string;
  contact_number: string;
  additional_info: string | null;
  approx_distance_km: number | null;
  my_response: 'accepted' | 'rejected' | null;
  my_share_exact_location: number | null;
}

interface DonationRecord {
  id: number;
  donation_date: string;
  hospital_name: string | null;
  units: number;
  notes: string | null;
}

export function DonorDashboardPage() {
  const { t, lang } = useLanguage();
  const { user, donor, loading: authLoading, refreshMe } = useAuth();

  const [tab, setTab] = useState<'profile' | 'requests' | 'history'>('profile');

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [loc, setLoc] = useState({ division: '', district: '', upazila: '' });
  const [fullAddressPrivate, setFullAddressPrivate] = useState('');
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [donationType, setDonationType] = useState<'free' | 'compensated'>('free');
  const [availability, setAvailability] = useState<'available' | 'unavailable'>('available');
  const [publicConsent, setPublicConsent] = useState(true);

  const [requests, setRequests] = useState<IncomingRequest[]>([]);
  const [shareExactByReq, setShareExactByReq] = useState<Record<number, boolean>>({});
  const [history, setHistory] = useState<DonationRecord[]>([]);
  const [histDate, setHistDate] = useState('');
  const [histHospital, setHistHospital] = useState('');
  const [histUnits, setHistUnits] = useState(1);
  const [histNotes, setHistNotes] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!donor) return;
    setFullName(donor.full_name);
    setBloodGroup(donor.blood_group);
    setPhone(donor.phone);
    setWhatsapp(donor.whatsapp);
    setFacebookUrl(donor.facebook_url || '');
    setLoc({
      division: donor.division,
      district: donor.district,
      upazila: donor.upazila,
    });
    setFullAddressPrivate(donor.full_address_private);
    setCoords({ lat: donor.latitude, lng: donor.longitude });
    setLastDonationDate(donor.last_donation_date || '');
    setDonationType(donor.donation_type);
    setAvailability(donor.availability);
    setPublicConsent(Boolean(donor.public_consent));
  }, [donor]);

  const loadIncomingRequests = useCallback(async () => {
    try {
      const data = await apiFetch<{ requests: IncomingRequest[] }>('/donors/me/requests');
      setRequests(data.requests);
    } catch {
      // ignore
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const data = await apiFetch<{ history: DonationRecord[] }>('/donors/me/history');
      setHistory(data.history);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'donor') {
      loadIncomingRequests();
      loadHistory();
    }
  }, [user, loadIncomingRequests, loadHistory]);

  if (authLoading) {
    return (
      <div className="container page-section">
        <p role="status">Loading...</p>
      </div>
    );
  }

  if (!user || user.role !== 'donor') {
    return <Navigate to="/login" replace />;
  }

  const mapCenter = getLocationCenter(loc.division, loc.district);

  const daysSinceDonation = lastDonationDate
    ? Math.floor((Date.now() - Date.parse(lastDonationDate)) / (1000 * 60 * 60 * 24))
    : null;
  const isEligibleNow = daysSinceDonation === null || daysSinceDonation >= 90;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);

    try {
      await apiFetch<{ donor: DonorProfile }>('/donors/me', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          blood_group: bloodGroup,
          phone,
          whatsapp,
          facebook_url: facebookUrl,
          division: loc.division,
          district: loc.district,
          upazila: loc.upazila,
          full_address_private: fullAddressPrivate,
          latitude: coords.lat,
          longitude: coords.lng,
          last_donation_date: lastDonationDate || null,
          donation_type: donationType,
          availability,
          public_consent: publicConsent,
        }),
      });
      await refreshMe();
      setMessage(
        lang === 'bn' ? 'প্রোফাইল সফলভাবে হালনাগাদ হয়েছে।' : 'Profile updated successfully.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleAvailability = async () => {
    const next = availability === 'available' ? 'unavailable' : 'available';
    setAvailability(next);
    try {
      await apiFetch('/donors/me', {
        method: 'PUT',
        body: JSON.stringify({ availability: next }),
      });
      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update availability');
    }
  };

  const handleRespond = async (requestId: number, status: 'accepted' | 'rejected') => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/donors/me/requests/${requestId}/respond`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          share_exact_location: Boolean(shareExactByReq[requestId]),
        }),
      });
      loadIncomingRequests();
      setMessage(
        lang === 'bn'
          ? status === 'accepted'
            ? 'অনুরোধ গ্রহণ করা হয়েছে।'
            : 'অনুরোধ প্রত্যাখ্যান করা হয়েছে।'
          : `Request ${status}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to respond');
    }
  };

  const handleAddHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiFetch('/donors/me/history', {
        method: 'POST',
        body: JSON.stringify({
          donation_date: histDate,
          hospital_name: histHospital,
          units: histUnits,
          notes: histNotes,
        }),
      });
      setHistDate('');
      setHistHospital('');
      setHistUnits(1);
      setHistNotes('');
      await refreshMe();
      await loadHistory();
      setMessage(
        lang === 'bn' ? 'রক্তদানের ইতিহাস সংরক্ষণ হয়েছে।' : 'Donation history recorded.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save donation record');
    }
  };

  return (
    <div className="container page-section">
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.5rem' }}>{t('dashboardTitle')}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <span className="blood-badge">{donor?.blood_group || bloodGroup}</span>
            <strong>{donor?.full_name || user.full_name}</strong>
            {donor?.is_verified ? (
              <span className="badge badge-success">
                <CheckCircle2 size={14} aria-hidden="true" />
                {t('verifiedBadge')}
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          className={`btn ${availability === 'available' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={handleQuickToggleAvailability}
        >
          {t('quickAvailability')}:{' '}
          {availability === 'available' ? t('available') : t('unavailable')}
        </button>
      </div>

      {message && (
        <div className="alert alert-success" role="status">
          {message}
        </div>
      )}
      {!isEligibleNow && daysSinceDonation !== null && (
        <div className="alert alert-warning" role="status">
          {lang === 'bn'
            ? `স্বাস্থ্য সুরক্ষা তথ্য: আপনি ${daysSinceDonation} দিন আগে রক্ত দিয়েছেন। পরবর্তী রক্তদানের জন্য ৯০ দিন পূর্ণ হতে আরও ${90 - daysSinceDonation} দিন বাকি আছে।`
            : `Health Notice: Your last donation was ${daysSinceDonation} days ago. ${90 - daysSinceDonation} days remaining before the recommended 90-day interval.`}
        </div>
      )}
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Dashboard sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'profile'}
          className={`tab-btn ${tab === 'profile' ? 'active' : ''}`}
          onClick={() => setTab('profile')}
        >
          {t('tabProfile')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          className={`tab-btn ${tab === 'requests' ? 'active' : ''}`}
          onClick={() => setTab('requests')}
        >
          {t('tabIncomingRequests')} ({requests.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'history'}
          className={`tab-btn ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          {t('tabHistory')} ({history.length})
        </button>
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile}>
          <fieldset className="fieldset-box">
            <legend>{t('personalInfo')}</legend>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="dash-name">{t('fullName')}</label>
                <input
                  id="dash-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dash-blood">{t('bloodGroup')}</label>
                <select
                  id="dash-blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="dash-phone">{t('phoneNumber')}</label>
                <input
                  id="dash-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dash-wa">{t('whatsappNumber')}</label>
                <input
                  id="dash-wa"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dash-fb">{t('facebookLink')}</label>
                <input
                  id="dash-fb"
                  type="url"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dash-last-date">{t('lastDonationDate')}</label>
                <input
                  id="dash-last-date"
                  type="date"
                  value={lastDonationDate}
                  onChange={(e) => setLastDonationDate(e.target.value)}
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="fieldset-box">
            <legend>{t('locationInfo')}</legend>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <LocationSelector
                idPrefix="dash"
                division={loc.division}
                district={loc.district}
                upazila={loc.upazila}
                onChange={setLoc}
                required
              />
            </div>

            <div className="field" style={{ marginBottom: '1rem' }}>
              <label htmlFor="dash-private-addr">{t('fullAddressPrivate')}</label>
              <textarea
                id="dash-private-addr"
                required
                value={fullAddressPrivate}
                onChange={(e) => setFullAddressPrivate(e.target.value)}
              />
            </div>

            <GoogleMapPicker
              lat={coords.lat}
              lng={coords.lng}
              centerLat={mapCenter.lat}
              centerLng={mapCenter.lng}
              centerZoom={mapCenter.zoom}
              onChange={(lat, lng) => setCoords({ lat, lng })}
              markerTitle={fullName}
            />
          </fieldset>

          <fieldset className="fieldset-box">
            <legend>{t('donationInfo')}</legend>
            <div className="form-grid" style={{ marginBottom: '1rem' }}>
              <div className="field">
                <span style={{ fontWeight: 600 }}>{t('donationType')}</span>
                <div className="radio-group">
                  <label className="choice-label">
                    <input
                      type="radio"
                      name="dash_donation_type"
                      checked={donationType === 'free'}
                      onChange={() => setDonationType('free')}
                    />
                    <span>{t('freeDonation')}</span>
                  </label>
                  <label className="choice-label">
                    <input
                      type="radio"
                      name="dash_donation_type"
                      checked={donationType === 'compensated'}
                      onChange={() => setDonationType('compensated')}
                    />
                    <span>{t('compensatedDonation')}</span>
                  </label>
                </div>
              </div>

              <div className="field">
                <span style={{ fontWeight: 600 }}>{t('availability')}</span>
                <div className="radio-group">
                  <label className="choice-label">
                    <input
                      type="radio"
                      name="dash_availability"
                      checked={availability === 'available'}
                      onChange={() => setAvailability('available')}
                    />
                    <span>{t('available')}</span>
                  </label>
                  <label className="choice-label">
                    <input
                      type="radio"
                      name="dash_availability"
                      checked={availability === 'unavailable'}
                      onChange={() => setAvailability('unavailable')}
                    />
                    <span>{t('unavailable')}</span>
                  </label>
                </div>
              </div>
            </div>

            <label className="choice-label" style={{ width: '100%' }}>
              <input
                type="checkbox"
                checked={publicConsent}
                onChange={(e) => setPublicConsent(e.target.checked)}
              />
              <span>{t('publicConsentLabel')}</span>
            </label>
          </fieldset>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {t('saveProfileBtn')}
          </button>
        </form>
      )}

      {tab === 'requests' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {requests.length === 0 ? (
            <div className="card">
              <p style={{ margin: 0 }}>{t('noActiveRequests')}</p>
            </div>
          ) : (
            requests.map((req) => (
              <article key={req.id} className="card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginBottom: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span className="blood-badge">{req.blood_group}</span>
                    <strong>
                      {req.units_required} {t('unitsBag')}
                    </strong>
                    {req.is_emergency === 1 && (
                      <span className="badge badge-red">
                        {lang === 'bn' ? 'জরুরি' : 'EMERGENCY'}
                      </span>
                    )}
                    {req.my_response && (
                      <span
                        className={`badge ${
                          req.my_response === 'accepted' ? 'badge-success' : 'badge-warning'
                        }`}
                      >
                        {req.my_response.toUpperCase()}
                      </span>
                    )}
                  </div>

                  {req.approx_distance_km !== null && (
                    <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                      ~ {req.approx_distance_km} {t('kmUnit')} ({t('approxDistanceLabel')})
                    </span>
                  )}
                </div>

                <h3 style={{ margin: '0 0 0.25rem' }}>{req.hospital_name}</h3>
                <p style={{ margin: '0 0 0.35rem', color: 'var(--text-muted)' }}>
                  {[req.hospital_address, req.area, req.upazila, req.district]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p style={{ margin: '0 0 0.65rem' }}>
                  <strong>{t('requiredDate')}:</strong> {req.required_date} • {req.required_time}
                </p>

                <label className="choice-label" style={{ width: '100%', marginBottom: '0.75rem' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(
                      shareExactByReq[req.id] ?? req.my_share_exact_location
                    )}
                    onChange={(e) =>
                      setShareExactByReq((prev) => ({
                        ...prev,
                        [req.id]: e.target.checked,
                      }))
                    }
                  />
                  <span>{t('shareExactLocationLabel')}</span>
                </label>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleRespond(req.id, 'accepted')}
                  >
                    {t('acceptRequestBtn')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRespond(req.id, 'rejected')}
                  >
                    {t('rejectRequestBtn')}
                  </button>
                  <a href={`tel:${req.contact_number}`} className="btn btn-outline btn-sm">
                    <Phone size={16} aria-hidden="true" />
                    {req.contact_number}
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="grid-2" style={{ alignItems: 'start', gap: '1.25rem' }}>
          <section className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>
              {t('addHistoryTitle')}
            </h2>
            <form onSubmit={handleAddHistory} style={{ display: 'grid', gap: '0.85rem' }}>
              <div className="field">
                <label htmlFor="hist-date">{t('requiredDate')}</label>
                <input
                  id="hist-date"
                  type="date"
                  required
                  value={histDate}
                  onChange={(e) => setHistDate(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hist-hosp">{t('hospitalName')}</label>
                <input
                  id="hist-hosp"
                  type="text"
                  required
                  value={histHospital}
                  onChange={(e) => setHistHospital(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hist-units">{t('unitsRequired')}</label>
                <input
                  id="hist-units"
                  type="number"
                  min={1}
                  max={5}
                  value={histUnits}
                  onChange={(e) => setHistUnits(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="hist-notes">{t('additionalInfo')}</label>
                <input
                  id="hist-notes"
                  type="text"
                  value={histNotes}
                  onChange={(e) => setHistNotes(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                {t('addHistoryBtn')}
              </button>
            </form>
          </section>

          <section className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>{t('tabHistory')}</h2>
            {history.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t('neverDonated')}</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {history.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '0.75rem',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                    }}
                  >
                    <strong>{item.donation_date}</strong> • {item.units} {t('unitsBag')}
                    {item.hospital_name && <div>{item.hospital_name}</div>}
                    {item.notes && (
                      <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                        {item.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
