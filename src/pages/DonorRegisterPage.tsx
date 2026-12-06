import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth, type AuthUser, type DonorProfile } from '../context/AuthContext';
import { BLOOD_GROUPS, getLocationCenter } from '../data/bangladeshLocations';
import { LocationSelector } from '../components/LocationSelector';
import { GoogleMapPicker } from '../components/GoogleMapPicker';
import { apiFetch } from '../api/client';

export function DonorRegisterPage() {
  const { t, lang } = useLanguage();
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mapCenter = getLocationCenter(loc.division, loc.district);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (coords.lat === null || coords.lng === null) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে গুগল ম্যাপে ক্লিক করে অথবা জিপিএস দিয়ে আপনার অবস্থান নির্বাচন করুন।'
          : 'Please select your location on Google Maps or use current GPS location.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<{
        token: string;
        user: AuthUser;
        donor: DonorProfile;
      }>('/auth/register-donor', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          blood_group: bloodGroup,
          phone,
          whatsapp: whatsapp || phone,
          facebook_url: facebookUrl,
          email: email || undefined,
          password,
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

      setSession(data.token, data.user, data.donor);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section" style={{ maxWidth: 860 }}>
      <h1 style={{ marginBottom: '0.35rem' }}>{t('donorRegTitle')}</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1.25rem' }}>
        {t('donorRegSubtitle')}
      </p>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <fieldset className="fieldset-box">
          <legend>{t('personalInfo')}</legend>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="donor-name">
                {t('fullName')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="donor-name"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="donor-blood">
                {t('bloodGroup')} <span aria-hidden="true">*</span>
              </label>
              <select
                id="donor-blood"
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
              <label htmlFor="donor-phone">
                {t('phoneNumber')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="donor-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby="donor-phone-hint"
              />
              <span id="donor-phone-hint" className="hint">
                {t('phoneHint')}
              </span>
            </div>

            <div className="field">
              <label htmlFor="donor-whatsapp">
                {t('whatsappNumber')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="donor-whatsapp"
                name="whatsapp"
                type="tel"
                inputMode="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="donor-fb">{t('facebookLink')}</label>
              <input
                id="donor-fb"
                name="facebook_url"
                type="url"
                inputMode="url"
                autoCorrect="off"
                autoCapitalize="none"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://facebook.com/username"
              />
            </div>

            <div className="field">
              <label htmlFor="donor-email">{t('emailOptional')}</label>
              <input
                id="donor-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="donor-password">
                {t('password')} <span aria-hidden="true">*</span>
              </label>
              <input
                id="donor-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="fieldset-box">
          <legend>{t('locationInfo')}</legend>
          <div className="form-grid" style={{ marginBottom: '1rem' }}>
            <LocationSelector
              idPrefix="donor-reg"
              division={loc.division}
              district={loc.district}
              upazila={loc.upazila}
              onChange={setLoc}
              required
            />
          </div>

          <div className="field" style={{ marginBottom: '1rem' }}>
            <label htmlFor="donor-private-address">
              {t('fullAddressPrivate')} <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="donor-private-address"
              name="full_address_private"
              autoComplete="street-address"
              required
              value={fullAddressPrivate}
              onChange={(e) => setFullAddressPrivate(e.target.value)}
              aria-describedby="private-address-hint"
            />
            <span id="private-address-hint" className="hint">
              {t('fullAddressPrivateHint')}
            </span>
          </div>

          <div className="field">
            <label>
              {t('mapLocationLabel')} <span aria-hidden="true">*</span>
            </label>
            <GoogleMapPicker
              lat={coords.lat}
              lng={coords.lng}
              centerLat={mapCenter.lat}
              centerLng={mapCenter.lng}
              centerZoom={mapCenter.zoom}
              onChange={(lat, lng) => setCoords({ lat, lng })}
              markerTitle={lang === 'bn' ? 'রক্তদাতার অবস্থান' : 'Donor Location'}
            />
          </div>
        </fieldset>

        <fieldset className="fieldset-box">
          <legend>{t('donationInfo')}</legend>
          <div className="form-grid" style={{ marginBottom: '1rem' }}>
            <div className="field">
              <label htmlFor="donor-last-date">{t('lastDonationDate')}</label>
              <input
                id="donor-last-date"
                name="last_donation_date"
                type="date"
                value={lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
              />
            </div>

            <div className="field">
              <span style={{ fontWeight: 600, fontSize: '0.96rem' }}>
                {t('donationType')}
              </span>
              <div className="radio-group">
                <label className="choice-label">
                  <input
                    type="radio"
                    name="donation_type"
                    value="free"
                    checked={donationType === 'free'}
                    onChange={() => setDonationType('free')}
                  />
                  <span>{t('freeDonation')}</span>
                </label>
                <label className="choice-label">
                  <input
                    type="radio"
                    name="donation_type"
                    value="compensated"
                    checked={donationType === 'compensated'}
                    onChange={() => setDonationType('compensated')}
                  />
                  <span>{t('compensatedDonation')}</span>
                </label>
              </div>
            </div>

            <div className="field">
              <span style={{ fontWeight: 600, fontSize: '0.96rem' }}>
                {t('availability')}
              </span>
              <div className="radio-group">
                <label className="choice-label">
                  <input
                    type="radio"
                    name="availability"
                    value="available"
                    checked={availability === 'available'}
                    onChange={() => setAvailability('available')}
                  />
                  <span>{t('available')}</span>
                </label>
                <label className="choice-label">
                  <input
                    type="radio"
                    name="availability"
                    value="unavailable"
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
              name="public_consent"
              checked={publicConsent}
              onChange={(e) => setPublicConsent(e.target.checked)}
            />
            <span>{t('publicConsentLabel')}</span>
          </label>
        </fieldset>

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={submitting}
        >
          {t('registerDonorBtn')}
        </button>

        <p style={{ textAlign: 'center', marginTop: '1rem' }}>
          <Link to="/login">{t('loginBtn')}</Link>
        </p>
      </form>
    </div>
  );
}
