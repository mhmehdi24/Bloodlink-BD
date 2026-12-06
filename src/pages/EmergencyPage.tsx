import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS } from '../data/bangladeshLocations';
import { GoogleMapPicker } from '../components/GoogleMapPicker';
import { apiFetch, formatWhatsAppLink } from '../api/client';

interface PublicBloodRequest {
  id: number;
  is_emergency: number;
  blood_group: string;
  units_required: number;
  hospital_name: string;
  division: string | null;
  district: string | null;
  upazila: string | null;
  area: string | null;
  hospital_lat: number | null;
  hospital_lng: number | null;
  required_date: string;
  required_time: string;
  contact_number: string;
  additional_info: string | null;
  status: 'active' | 'fulfilled' | 'cancelled';
  created_at: string;
}

export function EmergencyPage() {
  const { t, lang } = useLanguage();

  const [patientName, setPatientName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [units, setUnits] = useState(1);
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalLocation, setHospitalLocation] = useState('');
  const [requiredDate, setRequiredDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [requiredTime, setRequiredTime] = useState('12:00');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });

  const [filterBlood, setFilterBlood] = useState('');
  const [requests, setRequests] = useState<PublicBloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterBlood) qs.set('blood_group', filterBlood);
      const data = await apiFetch<{ requests: PublicBloodRequest[] }>(
        `/requests?${qs.toString()}`
      );
      setRequests(data.requests);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [filterBlood]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);

    try {
      await apiFetch('/requests/emergency', {
        method: 'POST',
        body: JSON.stringify({
          patient_name: patientName,
          contact_number: contactNumber,
          blood_group: bloodGroup,
          units_required: units,
          hospital_name: hospitalName,
          hospital_location: hospitalLocation,
          hospital_lat: coords.lat,
          hospital_lng: coords.lng,
          required_date: requiredDate,
          required_time: requiredTime,
          additional_info: additionalInfo || undefined,
        }),
      });

      setSuccess(t('requestSubmittedSuccess'));
      setPatientName('');
      setContactNumber('');
      setBloodGroup('');
      setUnits(1);
      setHospitalName('');
      setHospitalLocation('');
      setAdditionalInfo('');
      setCoords({ lat: null, lng: null });
      loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section">
      <h1 style={{ marginBottom: '0.3rem', color: 'var(--primary)' }}>
        {t('emergencyTitle')}
      </h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1rem' }}>
        {t('emergencySubtitle')}
      </p>

      <div className="grid-2" style={{ alignItems: 'start', gap: '1.5rem' }}>
        <section className="card" aria-labelledby="emg-form-heading">
          <h2 id="emg-form-heading" style={{ fontSize: '1.2rem', marginBottom: '0.85rem' }}>
            {t('emergencyFormTitle')}
          </h2>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="alert alert-success" role="status">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.85rem' }}>
            <div className="field">
              <label htmlFor="emg-patient">
                {t('patientName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="emg-patient"
                name="patient_name"
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="emg-contact">
                {t('contactNumber')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="emg-contact"
                name="contact_number"
                type="tel"
                inputMode="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="017XXXXXXXX"
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="emg-blood">
                  {t('bloodGroup')} <span aria-hidden="true">*</span>
                </label>
                <select
                  id="emg-blood"
                  name="blood_group"
                  required
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                >
                  <option value="">{t('selectBloodGroup')}</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="emg-units">
                  {t('unitsRequired')} <span aria-hidden="true">*</span>
                </label>
                <input
                  id="emg-units"
                  name="units_required"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={units}
                  onChange={(e) => setUnits(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="emg-hospital">
                {t('hospitalName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="emg-hospital"
                name="hospital_name"
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="emg-location">
                {t('hospitalLocationText')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="emg-location"
                name="hospital_location"
                type="text"
                required
                value={hospitalLocation}
                onChange={(e) => setHospitalLocation(e.target.value)}
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="emg-date">
                  {t('requiredDate')} <span aria-hidden="true">*</span>
                </label>
                <input
                  id="emg-date"
                  name="required_date"
                  type="date"
                  required
                  value={requiredDate}
                  onChange={(e) => setRequiredDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="emg-time">
                  {t('requiredTime')} <span aria-hidden="true">*</span>
                </label>
                <input
                  id="emg-time"
                  name="required_time"
                  type="time"
                  required
                  value={requiredTime}
                  onChange={(e) => setRequiredTime(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-expanded={showMap}
                onClick={() => setShowMap((s) => !s)}
              >
                <MapPin size={16} aria-hidden="true" />
                {t('hospitalMapLabel')}
              </button>
              {showMap && (
                <div style={{ marginTop: '0.65rem' }}>
                  <GoogleMapPicker
                    lat={coords.lat}
                    lng={coords.lng}
                    onChange={(lat, lng) => setCoords({ lat, lng })}
                    markerTitle={hospitalName || 'Hospital'}
                  />
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="emg-info">{t('additionalInfo')}</label>
              <textarea
                id="emg-info"
                name="additional_info"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <AlertCircle size={18} aria-hidden="true" />
              {t('sendEmergencyBtn')}
            </button>
          </form>
        </section>

        <section aria-labelledby="active-req-heading">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              marginBottom: '0.75rem',
            }}
          >
            <h2 id="active-req-heading" style={{ margin: 0, fontSize: '1.2rem' }}>
              {t('activeEmergencyHeading')}
            </h2>

            <select
              aria-label={t('bloodGroup')}
              value={filterBlood}
              onChange={(e) => setFilterBlood(e.target.value)}
              style={{ width: 'auto', minWidth: 160 }}
            >
              <option value="">{t('allBloodGroups')}</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>

          <div className="alert alert-info" style={{ marginBottom: '0.85rem', fontSize: '0.9rem' }}>
            {t('emergencyPrivacyNote')}
          </div>

          {loading ? (
            <p role="status">Loading...</p>
          ) : requests.length === 0 ? (
            <div className="card">
              <p style={{ margin: 0 }}>{t('noActiveRequests')}</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              {requests.map((req) => (
                <article key={req.id} className="card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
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
                      <span className="badge badge-success">{t('statusActive')}</span>
                    </div>
                  </div>

                  <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.08rem' }}>
                    {req.hospital_name}
                  </h3>
                  <p style={{ margin: '0 0 0.35rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                    <strong>{lang === 'bn' ? 'অবস্থান:' : 'Location:'}</strong>{' '}
                    {[req.upazila, req.district, req.area].filter(Boolean).join(', ')}
                  </p>
                  <p style={{ margin: '0 0 0.35rem', fontSize: '0.92rem' }}>
                    <strong>{t('requiredDate')}:</strong> {req.required_date} •{' '}
                    {req.required_time}
                  </p>
                  {req.additional_info && (
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                      {req.additional_info}
                    </p>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.65rem' }}>
                    <a href={`tel:${req.contact_number}`} className="btn btn-primary btn-sm">
                      <Phone size={16} aria-hidden="true" />
                      {req.contact_number}
                    </a>
                    <a
                      href={formatWhatsAppLink(req.contact_number)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-whatsapp btn-sm"
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      {t('whatsappBtn')}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
