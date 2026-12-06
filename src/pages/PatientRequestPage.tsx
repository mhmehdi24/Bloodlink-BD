import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS, getLocationCenter } from '../data/bangladeshLocations';
import { LocationSelector } from '../components/LocationSelector';
import { GoogleMapPicker } from '../components/GoogleMapPicker';
import { apiFetch } from '../api/client';

export function PatientRequestPage() {
  const { t, lang } = useLanguage();

  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [patientName, setPatientName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [units, setUnits] = useState(1);
  const [hospitalName, setHospitalName] = useState('');
  const [loc, setLoc] = useState({ division: '', district: '', upazila: '' });
  const [hospitalAddress, setHospitalAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: null,
    lng: null,
  });
  const [requiredDate, setRequiredDate] = useState('');
  const [requiredTime, setRequiredTime] = useState('');
  const [diseaseName, setDiseaseName] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    lat: number;
    lng: number;
    bloodGroup: string;
  } | null>(null);

  const mapCenter = getLocationCenter(loc.division, loc.district);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (coords.lat === null || coords.lng === null) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে গুগল ম্যাপে হাসপাতালের অবস্থান চিহ্নিত করুন।'
          : 'Please pin the hospital location on Google Maps.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/requests', {
        method: 'POST',
        body: JSON.stringify({
          full_name: guardianName,
          phone,
          whatsapp: whatsapp || phone,
          patient_name: patientName,
          required_blood_group: bloodGroup,
          units_required: units,
          hospital_name: hospitalName,
          division: loc.division,
          district: loc.district,
          upazila: loc.upazila,
          hospital_address: hospitalAddress,
          hospital_lat: coords.lat,
          hospital_lng: coords.lng,
          required_date: requiredDate,
          required_time: requiredTime,
          disease_name: diseaseName || undefined,
        }),
      });

      setSubmittedInfo({
        lat: coords.lat,
        lng: coords.lng,
        bloodGroup,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section" style={{ maxWidth: 860 }}>
      <h1 style={{ marginBottom: '0.35rem' }}>{t('patientRegTitle')}</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1.25rem' }}>
        {t('patientRegSubtitle')}
      </p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {submittedInfo && (
        <div className="alert alert-success" role="status">
          <p style={{ margin: '0 0 0.75rem', fontWeight: 700 }}>
            {t('requestSubmittedSuccess')}
          </p>
          <Link
            to={`/nearby-donors?lat=${submittedInfo.lat}&lng=${submittedInfo.lng}&blood_group=${encodeURIComponent(
              submittedInfo.bloodGroup
            )}`}
            className="btn btn-primary btn-sm"
          >
            {t('findNearbyForHospitalBtn')}
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <fieldset className="fieldset-box">
          <legend>{t('personalInfo')}</legend>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="p-guardian">
                {t('guardianName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-guardian"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-phone">
                {t('phoneNumber')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-whatsapp">
                {t('whatsappNumber')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-whatsapp"
                name="whatsapp"
                type="tel"
                inputMode="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-patient">
                {t('patientName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-patient"
                name="patient_name"
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-blood">
                {t('requiredBloodGroup')} <span aria-hidden="true">*</span>
              </label>
              <select
                id="p-blood"
                name="required_blood_group"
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
              <label htmlFor="p-units">
                {t('unitsRequired')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-units"
                name="units_required"
                type="number"
                min={1}
                max={20}
                required
                value={units}
                onChange={(e) => setUnits(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label htmlFor="p-date">
                {t('requiredDate')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-date"
                name="required_date"
                type="date"
                required
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-time">
                {t('requiredTime')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-time"
                name="required_time"
                type="time"
                required
                value={requiredTime}
                onChange={(e) => setRequiredTime(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="p-disease">{t('diseaseName')}</label>
              <input
                id="p-disease"
                name="disease_name"
                type="text"
                value={diseaseName}
                onChange={(e) => setDiseaseName(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="fieldset-box">
          <legend>{t('hospitalName')}</legend>
          <div className="form-grid" style={{ marginBottom: '1rem' }}>
            <div className="field">
              <label htmlFor="p-hospital">
                {t('hospitalName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="p-hospital"
                name="hospital_name"
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
              />
            </div>

            <LocationSelector
              idPrefix="patient-req"
              division={loc.division}
              district={loc.district}
              upazila={loc.upazila}
              onChange={setLoc}
              required
            />
          </div>

          <div className="field" style={{ marginBottom: '1rem' }}>
            <label htmlFor="p-hosp-addr">
              {t('hospitalAddress')} <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="p-hosp-addr"
              name="hospital_address"
              required
              value={hospitalAddress}
              onChange={(e) => setHospitalAddress(e.target.value)}
            />
          </div>

          <div className="field">
            <label>
              {t('hospitalMapLabel')} <span aria-hidden="true">*</span>
            </label>
            <GoogleMapPicker
              lat={coords.lat}
              lng={coords.lng}
              centerLat={mapCenter.lat}
              centerLng={mapCenter.lng}
              centerZoom={mapCenter.zoom}
              onChange={(lat, lng) => setCoords({ lat, lng })}
              markerTitle={hospitalName || 'Hospital'}
            />
          </div>
        </fieldset>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={submitting}
        >
          {t('submitPatientRequestBtn')}
        </button>
      </form>
    </div>
  );
}
