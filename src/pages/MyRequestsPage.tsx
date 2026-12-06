import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { MapPin, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatWhatsAppLink } from '../api/client';

interface AcceptedDonor {
  id: number;
  donor_name: string;
  donor_blood_group: string;
  donor_phone: string;
  donor_whatsapp: string;
  donor_upazila: string;
  donor_district: string;
  share_exact_location: number;
  meeting_note: string | null;
  exact_lat: number | null;
  exact_lng: number | null;
}

interface MyBloodRequest {
  id: number;
  is_emergency: number;
  patient_name: string;
  blood_group: string;
  units_required: number;
  hospital_name: string;
  required_date: string;
  required_time: string;
  status: 'active' | 'fulfilled' | 'cancelled';
  accepted_donors: AcceptedDonor[];
}

export function MyRequestsPage() {
  const { t, lang } = useLanguage();
  const { user, loading: authLoading } = useAuth();
  const [requests, setRequests] = useState<MyBloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMine = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ requests: MyBloodRequest[] }>('/requests/mine');
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadMine();
    }
  }, [user, loadMine]);

  if (authLoading) {
    return (
      <div className="container page-section">
        <p role="status">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const updateStatus = async (id: number, status: 'fulfilled' | 'cancelled') => {
    await apiFetch(`/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadMine();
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
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.5rem' }}>
            {lang === 'bn' ? 'আমার রক্তের অনুরোধসমূহ' : 'My Blood Requests'}
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            {user.full_name} • {user.phone}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Link to="/patient-request" className="btn btn-primary btn-sm">
            {t('navPatientRequest')}
          </Link>
          <Link to="/emergency" className="btn btn-outline btn-sm">
            {t('navEmergency')}
          </Link>
          <Link to="/nearby-donors" className="btn btn-secondary btn-sm">
            {t('navNearbyDonors')}
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p role="status">Loading...</p>
      ) : requests.length === 0 ? (
        <div className="card">
          <p style={{ margin: '0 0 0.75rem' }}>
            {lang === 'bn'
              ? 'আপনি এখনো কোনো রক্তের অনুরোধ পাঠাননি।'
              : 'You have not submitted any blood requests yet.'}
          </p>
          <Link to="/patient-request" className="btn btn-primary btn-sm">
            {t('submitPatientRequestBtn')}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {requests.map((req) => (
            <article key={req.id} className="card">
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.6rem',
                  marginBottom: '0.65rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span className="blood-badge">{req.blood_group}</span>
                  <strong>
                    {req.units_required} {t('unitsBag')}
                  </strong>
                  <span
                    className={`badge ${
                      req.status === 'active'
                        ? 'badge-success'
                        : req.status === 'fulfilled'
                          ? 'badge-red'
                          : 'badge-warning'
                    }`}
                  >
                    {req.status.toUpperCase()}
                  </span>
                </div>

                {req.status === 'active' && (
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => updateStatus(req.id, 'fulfilled')}
                    >
                      {lang === 'bn' ? 'রক্ত পাওয়া গেছে' : 'Mark Fulfilled'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => updateStatus(req.id, 'cancelled')}
                    >
                      {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>

              <h2 style={{ fontSize: '1.12rem', marginBottom: '0.25rem' }}>
                {req.hospital_name}
              </h2>
              <p style={{ margin: '0 0 0.65rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                {req.patient_name} • {req.required_date} {req.required_time}
              </p>

              <div
                style={{
                  borderTop: '1px solid var(--border)',
                  paddingTop: '0.75rem',
                  marginTop: '0.5rem',
                }}
              >
                <strong style={{ display: 'block', marginBottom: '0.5rem' }}>
                  {lang === 'bn'
                    ? `সম্মতিপ্রাপ্ত রক্তদাতা (${req.accepted_donors.length})`
                    : `Accepted Donors (${req.accepted_donors.length})`}
                </strong>

                {req.accepted_donors.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    {lang === 'bn'
                      ? 'এখনো কোনো রক্তদাতা গ্রহণ করেনি। সরাসরি যোগাযোগ করতে "রক্ত খুঁজুন" পেজ দেখুন।'
                      : 'No donor responses yet. You can call nearby donors directly from Find Blood.'}
                  </p>
                ) : (
                  <div className="grid-2">
                    {req.accepted_donors.map((d) => (
                      <div
                        key={d.id}
                        style={{
                          padding: '0.75rem',
                          border: '1px solid var(--border)',
                          borderRadius: '10px',
                          background: 'var(--bg)',
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>
                          {d.donor_name} ({d.donor_blood_group})
                        </div>
                        <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                          {d.donor_upazila}, {d.donor_district}
                        </div>
                        {d.meeting_note && (
                          <div style={{ fontSize: '0.88rem', marginTop: '0.25rem' }}>
                            {d.meeting_note}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.55rem' }}>
                          <a href={`tel:${d.donor_phone}`} className="btn btn-primary btn-sm">
                            <Phone size={15} aria-hidden="true" />
                            {d.donor_phone}
                          </a>
                          <a
                            href={formatWhatsAppLink(d.donor_whatsapp)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-whatsapp btn-sm"
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            WhatsApp
                          </a>
                          {d.exact_lat !== null && d.exact_lng !== null && (
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${d.exact_lat}&mlon=${d.exact_lng}#map=16/${d.exact_lat}/${d.exact_lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-outline btn-sm"
                            >
                              <MapPin size={15} aria-hidden="true" />
                              {lang === 'bn' ? 'সাক্ষাতের অবস্থান' : 'Meeting Location'}
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
