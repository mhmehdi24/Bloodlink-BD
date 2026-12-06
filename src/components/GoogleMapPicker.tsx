import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, MapPin } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  loadGoogleMaps,
  resolveGoogleMapsApiKey,
} from '../utils/googleMapsLoader';

interface GoogleMapPickerProps {
  lat: number | null;
  lng: number | null;
  centerLat?: number;
  centerLng?: number;
  centerZoom?: number;
  onChange: (lat: number, lng: number) => void;
  markerTitle?: string;
}

export function GoogleMapPicker({
  lat,
  lng,
  centerLat = 23.8103,
  centerLng = 90.4125,
  centerZoom = 11,
  onChange,
  markerTitle = 'Selected Location',
}: GoogleMapPickerProps) {
  const { t, lang } = useLanguage();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  // Google Maps refs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gMarkerRef = useRef<any>(null);

  // Leaflet fallback refs (works with zero API keys)
  const lMapRef = useRef<L.Map | null>(null);
  const lMarkerRef = useRef<L.Marker | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [engine, setEngine] = useState<'loading' | 'google' | 'leaflet'>('loading');
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [gettingGps, setGettingGps] = useState(false);

  useEffect(() => {
    let active = true;
    resolveGoogleMapsApiKey().then((key) => {
      if (!active) return;
      if (!key) {
        setEngine('leaflet');
        return;
      }
      loadGoogleMaps(key)
        .then(() => {
          if (active) setEngine('google');
        })
        .catch(() => {
          if (active) setEngine('leaflet');
        });
    });
    return () => {
      active = false;
    };
  }, []);

  // Initialize Google Map when API key is available
  useEffect(() => {
    if (engine !== 'google' || !mapContainerRef.current) return;
    const gmaps = window.google.maps;
    const initialPos =
      lat !== null && lng !== null
        ? { lat, lng }
        : { lat: centerLat, lng: centerLng };

    const map = new gmaps.Map(mapContainerRef.current, {
      center: initialPos,
      zoom: lat !== null && lng !== null ? 14 : centerZoom,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
    });

    const marker = new gmaps.Marker({
      map,
      position: lat !== null && lng !== null ? initialPos : null,
      draggable: true,
      title: markerTitle,
    });

    map.addListener('click', (e: { latLng: { lat: () => number; lng: () => number } }) => {
      const nextLat = Number(e.latLng.lat().toFixed(6));
      const nextLng = Number(e.latLng.lng().toFixed(6));
      marker.setPosition({ lat: nextLat, lng: nextLng });
      marker.setMap(map);
      onChangeRef.current(nextLat, nextLng);
    });

    marker.addListener('dragend', () => {
      const pos = marker.getPosition();
      if (!pos) return;
      onChangeRef.current(
        Number(pos.lat().toFixed(6)),
        Number(pos.lng().toFixed(6))
      );
    });

    gMapRef.current = map;
    gMarkerRef.current = marker;

    return () => {
      gMapRef.current = null;
      gMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Initialize Leaflet interactive map when no Google Maps key is configured
  useEffect(() => {
    if (engine !== 'leaflet' || !mapContainerRef.current) return;

    const initialCenter: [number, number] =
      lat !== null && lng !== null ? [lat, lng] : [centerLat, centerLng];
    const initialZoom = lat !== null && lng !== null ? 14 : centerZoom;

    const map = L.map(mapContainerRef.current).setView(initialCenter, initialZoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: '',
      html: `<div class="donor-pin-badge" title="${markerTitle}">📍</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    const marker = L.marker(initialCenter, {
      draggable: true,
      icon: pinIcon,
    });

    if (lat !== null && lng !== null) {
      marker.addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      if (!map.hasLayer(marker)) {
        marker.addTo(map);
      }
      onChangeRef.current(nextLat, nextLng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(
        Number(pos.lat.toFixed(6)),
        Number(pos.lng.toFixed(6))
      );
    });

    lMapRef.current = map;
    lMarkerRef.current = marker;

    return () => {
      map.remove();
      lMapRef.current = null;
      lMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Sync external lat/lng updates
  useEffect(() => {
    if (lat === null || lng === null) return;
    if (engine === 'google' && gMapRef.current && gMarkerRef.current) {
      const pos = { lat, lng };
      gMarkerRef.current.setPosition(pos);
      gMarkerRef.current.setMap(gMapRef.current);
      gMapRef.current.panTo(pos);
    }
    if (engine === 'leaflet' && lMapRef.current && lMarkerRef.current) {
      lMarkerRef.current.setLatLng([lat, lng]);
      if (!lMapRef.current.hasLayer(lMarkerRef.current)) {
        lMarkerRef.current.addTo(lMapRef.current);
      }
      lMapRef.current.setView([lat, lng], Math.max(lMapRef.current.getZoom(), 14));
    }
  }, [lat, lng, engine]);

  // Pan when division/district changes and no pin is placed yet
  useEffect(() => {
    if (lat !== null) return;
    if (engine === 'google' && gMapRef.current) {
      gMapRef.current.setCenter({ lat: centerLat, lng: centerLng });
      gMapRef.current.setZoom(centerZoom);
    }
    if (engine === 'leaflet' && lMapRef.current) {
      lMapRef.current.setView([centerLat, centerLng], centerZoom);
    }
  }, [centerLat, centerLng, centerZoom, lat, engine]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus(
        lang === 'bn'
          ? 'আপনার ব্রাউজার জিপিএস লোকেশন সমর্থন করে না।'
          : 'Geolocation is not supported by your browser.'
      );
      return;
    }

    setGettingGps(true);
    setGpsStatus('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        onChange(nextLat, nextLng);
        setGettingGps(false);
        setGpsStatus(
          lang === 'bn'
            ? 'বর্তমান জিপিএস লোকেশন সফলভাবে নেওয়া হয়েছে।'
            : 'Current GPS location captured.'
        );
      },
      (err) => {
        setGettingGps(false);
        setGpsStatus(
          lang === 'bn'
            ? `জিপিএস পাওয়া যায়নি (${err.message})। অনুগ্রহ করে ম্যাপে ক্লিক করে অবস্থান নির্বাচন করুন।`
            : `Unable to get GPS location (${err.message}). Please click on the map to place a marker.`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={handleUseGps}
          disabled={gettingGps}
        >
          <Crosshair size={18} aria-hidden="true" />
          {gettingGps ? t('gpsLoading') : t('useGpsBtn')}
        </button>
        <span className="hint" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          {t('mapClickHint')}
        </span>
      </div>

      {gpsStatus && (
        <div className="alert alert-info" role="status" style={{ margin: 0, padding: '0.6rem 0.85rem' }}>
          {gpsStatus}
        </div>
      )}

      <div
        ref={mapContainerRef}
        className="map-wrapper"
        role="region"
        aria-label={t('mapLocationLabel')}
      />

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.9rem',
          color: lat !== null ? 'var(--success)' : 'var(--text-muted)',
          fontWeight: 600,
        }}
      >
        <MapPin size={17} aria-hidden="true" />
        <span>
          {t('selectedCoords')}:{' '}
          {lat !== null && lng !== null
            ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
            : lang === 'bn'
              ? 'এখনো নির্বাচিত হয়নি'
              : 'Not selected yet'}
        </span>
      </div>
    </div>
  );
}
