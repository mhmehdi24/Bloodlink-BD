import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Globe, Menu, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { t, lang, toggleLang } = useLanguage();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand-link" onClick={closeMenu}>
          <svg
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 2C16 2 6 13.2 6 20C6 25.5228 10.4772 30 16 30C21.5228 30 26 25.5228 26 20C26 13.2 16 2 16 2Z"
              fill="#D62828"
            />
            <path
              d="M12.5 20.5H19.5M16 17V24"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <span>{t('brand')}</span>
          <span className="brand-tag">{t('brandTag')}</span>
        </Link>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={toggleLang}
            aria-label="Switch language"
          >
            <Globe size={16} aria-hidden="true" />
            {t('langToggle')}
          </button>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        <nav
          id="primary-navigation"
          aria-label="Primary"
          className={`main-nav ${menuOpen ? 'open' : ''}`}
        >
          <NavLink to="/find-donors" onClick={closeMenu}>
            {t('navFindBlood')}
          </NavLink>
          <NavLink to="/register-donor" onClick={closeMenu}>
            {t('navBecomeDonor')}
          </NavLink>
          <NavLink to="/nearby-donors" onClick={closeMenu}>
            {t('navNearbyDonors')}
          </NavLink>
          <NavLink to="/emergency" onClick={closeMenu}>
            {t('navEmergency')}
          </NavLink>
          <NavLink to="/patient-request" onClick={closeMenu}>
            {t('navPatientRequest')}
          </NavLink>

          {!user && (
            <NavLink to="/login" onClick={closeMenu}>
              {t('navLoginRegister')}
            </NavLink>
          )}

          {user?.role === 'donor' && (
            <NavLink to="/dashboard" onClick={closeMenu}>
              {t('navDashboard')}
            </NavLink>
          )}

          {user && user.role !== 'admin' && (
            <NavLink to="/my-requests" onClick={closeMenu}>
              {lang === 'bn' ? 'আমার অনুরোধ' : 'My Requests'}
            </NavLink>
          )}

          {user?.role === 'admin' && (
            <NavLink to="/admin" onClick={closeMenu}>
              {t('navAdmin')}
            </NavLink>
          )}

          {user && (
            <button type="button" onClick={handleLogout}>
              {t('navLogout')}
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
