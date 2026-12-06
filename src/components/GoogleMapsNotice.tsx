import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { setTemporaryGoogleMapsKey } from '../utils/googleMapsLoader';

interface Props {
  errorType: 'missing' | 'auth' | 'load';
  onKeyApplied: (key: string) => void;
}

export function GoogleMapsNotice({ errorType, onKeyApplied }: Props) {
  const { t, lang } = useLanguage();
  const [inputKey, setInputKey] = useState('');

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputKey.trim()) return;
    setTemporaryGoogleMapsKey(inputKey.trim());
    onKeyApplied(inputKey.trim());
  };

  return (
    <div className="alert alert-warning" role="region" aria-label={t('mapsMissingTitle')}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
        <AlertTriangle size={22} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1 }}>
          <strong>
            {errorType === 'auth'
              ? lang === 'bn'
                ? 'গুগল ম্যাপস API কী সঠিক নয় বা Maps JavaScript API চালু নেই'
                : 'Invalid Google Maps API Key or Maps JavaScript API not enabled'
              : t('mapsMissingTitle')}
          </strong>
          <p style={{ margin: '0.35rem 0 0.65rem', fontSize: '0.94rem' }}>
            {t('mapsMissingDesc')}
          </p>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem' }}>
            <code>VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key</code>
          </p>
          <form
            onSubmit={handleApply}
            style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}
          >
            <label htmlFor="temp-gmaps-key" className="visually-hidden">
              {t('mapsTempKeyPlaceholder')}
            </label>
            <input
              id="temp-gmaps-key"
              type="text"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder={t('mapsTempKeyPlaceholder')}
              style={{ flex: '1 1 240px', background: '#fff' }}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              {t('mapsApplyKeyBtn')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
