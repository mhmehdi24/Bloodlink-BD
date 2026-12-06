import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth, type AuthUser, type DonorProfile } from '../context/AuthContext';
import { apiFetch } from '../api/client';

export function LoginPage() {
  const { t } = useLanguage();
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await apiFetch<{
        token: string;
        user: AuthUser;
        donor: DonorProfile | null;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });

      setSession(data.token, data.user, data.donor);

      if (data.user.role === 'admin') {
        navigate('/admin');
      } else if (data.user.role === 'donor') {
        navigate('/dashboard');
      } else {
        navigate('/my-requests');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.35rem' }}>{t('loginTitle')}</h1>
        <p style={{ color: 'var(--text-muted)', marginTop: 0, marginBottom: '1rem' }}>
          {t('loginSubtitle')}
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.9rem' }}>
          <div className="field">
            <label htmlFor="login-id">{t('identifierLabel')}</label>
            <input
              id="login-id"
              name="identifier"
              type="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">{t('password')}</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {t('loginBtn')}
          </button>
        </form>

        <p style={{ marginTop: '1rem', marginBottom: 0, textAlign: 'center', fontSize: '0.95rem' }}>
          {t('noAccountText')}{' '}
          <Link to="/register-donor" style={{ fontWeight: 700 }}>
            {t('registerNow')}
          </Link>
        </p>
      </div>
    </div>
  );
}
