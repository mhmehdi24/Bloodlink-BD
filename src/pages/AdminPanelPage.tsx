import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { BLOOD_GROUPS } from '../data/bangladeshLocations';
import { apiFetch } from '../api/client';

interface AdminStats {
  total_donors: number;
  verified_donors: number;
  available_donors: number;
  active_requests: number;
  total_users: number;
}

interface AdminDonor {
  id: number;
  user_id: number;
  full_name: string;
  blood_group: string;
  phone: string;
  district: string;
  upazila: string;
  donation_type: 'free' | 'compensated';
  availability: 'available' | 'unavailable';
  is_verified: number;
}

interface AdminRequest {
  id: number;
  is_emergency: number;
  patient_name: string;
  contact_number: string;
  blood_group: string;
  units_required: number;
  hospital_name: string;
  area: string | null;
  required_date: string;
  status: string;
}

interface AdminUser {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  role: string;
  is_active: number;
}

export function AdminPanelPage() {
  const { t, lang } = useLanguage();
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<'donors' | 'requests' | 'users'>('donors');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [donors, setDonors] = useState<AdminDonor[]>([]);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [donorSearch, setDonorSearch] = useState('');
  const [editingDonor, setEditingDonor] = useState<AdminDonor | null>(null);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [ov, dn, rq, us] = await Promise.all([
        apiFetch<{ stats: AdminStats }>('/admin/overview'),
        apiFetch<{ donors: AdminDonor[] }>(
          `/admin/donors${donorSearch ? `?q=${encodeURIComponent(donorSearch)}` : ''}`
        ),
        apiFetch<{ requests: AdminRequest[] }>('/admin/requests'),
        apiFetch<{ users: AdminUser[] }>('/admin/users'),
      ]);
      setStats(ov.stats);
      setDonors(dn.donors);
      setRequests(rq.requests);
      setUsers(us.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data');
    }
  }, [donorSearch]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAll();
    }
  }, [user, loadAll]);

  if (authLoading) {
    return (
      <div className="container page-section">
        <p role="status">Loading...</p>
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  const handleToggleVerify = async (d: AdminDonor) => {
    await apiFetch(`/admin/donors/${d.id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ is_verified: !d.is_verified }),
    });
    loadAll();
  };

  const handleSaveDonorEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDonor) return;
    await apiFetch(`/admin/donors/${editingDonor.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        full_name: editingDonor.full_name,
        blood_group: editingDonor.blood_group,
        availability: editingDonor.availability,
        donation_type: editingDonor.donation_type,
      }),
    });
    setEditingDonor(null);
    loadAll();
  };

  const handleDeleteDonor = async (id: number) => {
    await apiFetch(`/admin/donors/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const handleRemoveRequest = async (id: number) => {
    await apiFetch(`/admin/requests/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const handleToggleUser = async (u: AdminUser) => {
    await apiFetch(`/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    loadAll();
  };

  const handleDeleteUser = async (id: number) => {
    await apiFetch(`/admin/users/${id}`, { method: 'DELETE' });
    loadAll();
  };

  return (
    <div className="container page-section">
      <h1 style={{ marginBottom: '1rem' }}>{t('adminTitle')}</h1>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid-4" style={{ marginBottom: '1.25rem' }}>
          <div className="card">
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {lang === 'bn' ? 'মোট রক্তদাতা' : 'Total Donors'}
            </div>
            <strong style={{ fontSize: '1.6rem' }}>{stats.total_donors}</strong>
          </div>
          <div className="card">
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {lang === 'bn' ? 'যাচাইকৃত রক্তদাতা' : 'Verified Donors'}
            </div>
            <strong style={{ fontSize: '1.6rem', color: 'var(--success)' }}>
              {stats.verified_donors}
            </strong>
          </div>
          <div className="card">
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {lang === 'bn' ? 'সক্রিয় অনুরোধ' : 'Active Requests'}
            </div>
            <strong style={{ fontSize: '1.6rem', color: 'var(--primary)' }}>
              {stats.active_requests}
            </strong>
          </div>
          <div className="card">
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {lang === 'bn' ? 'মোট অ্যাকাউন্ট' : 'Total Users'}
            </div>
            <strong style={{ fontSize: '1.6rem' }}>{stats.total_users}</strong>
          </div>
        </div>
      )}

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'donors'}
          className={`tab-btn ${tab === 'donors' ? 'active' : ''}`}
          onClick={() => setTab('donors')}
        >
          {t('adminDonors')} ({donors.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          className={`tab-btn ${tab === 'requests' ? 'active' : ''}`}
          onClick={() => setTab('requests')}
        >
          {t('adminRequests')} ({requests.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'users'}
          className={`tab-btn ${tab === 'users' ? 'active' : ''}`}
          onClick={() => setTab('users')}
        >
          {t('adminUsers')} ({users.length})
        </button>
      </div>

      {tab === 'donors' && (
        <div>
          <div style={{ marginBottom: '0.85rem', maxWidth: 360 }}>
            <label htmlFor="admin-donor-search" className="visually-hidden">
              Search donors
            </label>
            <input
              id="admin-donor-search"
              type="search"
              value={donorSearch}
              onChange={(e) => setDonorSearch(e.target.value)}
              placeholder={
                lang === 'bn' ? 'নাম, মোবাইল, জেলা বা গ্রুপ লিখুন...' : 'Search name, phone, district, group...'
              }
            />
          </div>

          {editingDonor && (
            <form
              onSubmit={handleSaveDonorEdit}
              className="card"
              style={{ marginBottom: '1rem', borderColor: 'var(--primary)' }}
            >
              <h2 style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>
                {lang === 'bn' ? 'রক্তদাতা সম্পাদনা' : 'Edit Donor'}
              </h2>
              <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
                <div className="field">
                  <label htmlFor="edit-d-name">{t('fullName')}</label>
                  <input
                    id="edit-d-name"
                    type="text"
                    value={editingDonor.full_name}
                    onChange={(e) =>
                      setEditingDonor({ ...editingDonor, full_name: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-d-blood">{t('bloodGroup')}</label>
                  <select
                    id="edit-d-blood"
                    value={editingDonor.blood_group}
                    onChange={(e) =>
                      setEditingDonor({ ...editingDonor, blood_group: e.target.value })
                    }
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="edit-d-avail">{t('availability')}</label>
                  <select
                    id="edit-d-avail"
                    value={editingDonor.availability}
                    onChange={(e) =>
                      setEditingDonor({
                        ...editingDonor,
                        availability: e.target.value as 'available' | 'unavailable',
                      })
                    }
                  >
                    <option value="available">{t('available')}</option>
                    <option value="unavailable">{t('unavailable')}</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  {t('saveProfileBtn')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingDonor(null)}
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            </form>
          )}

          <div className="table-scroll" role="region" aria-label={t('adminDonors')} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>{t('fullName')}</th>
                  <th>{t('bloodGroup')}</th>
                  <th>{t('phoneNumber')}</th>
                  <th>{t('district')}</th>
                  <th>{t('availability')}</th>
                  <th>{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                  <th>{lang === 'bn' ? 'কার্যক্রম' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {donors.map((d) => (
                  <tr key={d.id}>
                    <td>{d.full_name}</td>
                    <td>
                      <span className="blood-badge">{d.blood_group}</span>
                    </td>
                    <td>{d.phone}</td>
                    <td>
                      {d.upazila}, {d.district}
                    </td>
                    <td>{d.availability === 'available' ? t('available') : t('unavailable')}</td>
                    <td>
                      {d.is_verified ? (
                        <span className="badge badge-success">{t('verifiedBadge')}</span>
                      ) : (
                        <span className="badge badge-warning">Unverified</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleToggleVerify(d)}
                        >
                          {d.is_verified ? t('unverifyBtn') : t('verifyBtn')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingDonor(d)}
                        >
                          {lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDeleteDonor(d.id)}
                        >
                          {t('deleteBtn')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="table-scroll" role="region" aria-label={t('adminRequests')} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>{t('bloodGroup')}</th>
                <th>{t('patientName')}</th>
                <th>{t('hospitalName')}</th>
                <th>{t('contactNumber')}</th>
                <th>{t('requiredDate')}</th>
                <th>{lang === 'bn' ? 'কার্যক্রম' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="blood-badge">{r.blood_group}</span>
                  </td>
                  <td>{r.patient_name}</td>
                  <td>
                    {r.hospital_name} ({r.area})
                  </td>
                  <td>{r.contact_number}</td>
                  <td>{r.required_date}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleRemoveRequest(r.id)}
                    >
                      {t('removeFakeBtn')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'users' && (
        <div className="table-scroll" role="region" aria-label={t('adminUsers')} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>{t('fullName')}</th>
                <th>{t('phoneNumber')}</th>
                <th>Role</th>
                <th>{lang === 'bn' ? 'অবস্থা' : 'Active'}</th>
                <th>{lang === 'bn' ? 'কার্যক্রম' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name}</td>
                  <td>{u.phone}</td>
                  <td>{u.role}</td>
                  <td>
                    {u.is_active ? (
                      <span className="badge badge-success">Active</span>
                    ) : (
                      <span className="badge badge-warning">Disabled</span>
                    )}
                  </td>
                  <td>
                    {u.role !== 'admin' && (
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleToggleUser(u)}
                        >
                          {u.is_active
                            ? lang === 'bn'
                              ? 'নিষ্ক্রিয় করুন'
                              : 'Disable'
                            : lang === 'bn'
                              ? 'সক্রিয় করুন'
                              : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDeleteUser(u.id)}
                        >
                          {t('deleteBtn')}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
