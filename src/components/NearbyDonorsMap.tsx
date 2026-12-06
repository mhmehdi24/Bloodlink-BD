import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  loadGoogleMaps,
  resolveGoogleMapsApiKey,
} from '../utils/googleMapsLoader';

export interface PublicDonorPin {
  id: number;
  full_name: string;
  blood_group: string;
  phone: string;
  whatsapp: string;
  facebook_url: string | null;
  division: string;
  district: string;
  upazila: string;
  area?: string;
  approx_lat: number;
  approx_lng: number;
  approx_distance_km: number | null;
  last_donation_date: string | null;
  is_eligible?: boolean;
  days_since_last_donation?: number | null;
  days_remaining?: number;
  donation_type: 'free' | 'compensated';
  availability: 'available' | 'unavailable';
  is_verified: boolean;
}

interface NearbyDonorsMapProps {
  hospitalLat: number;
  hospitalLng: number;
  radiusKm?: number;
  zoom?: number;
  showHospitalMarker?: boolean;
  donors: PublicDonorPin[];
  selectedDonorId: number | null;
  onHospitalChange?: (lat: number, lng: number) => void;
  onSelectDonor: (donor: PublicDonorPin) => void;
}

function escapeHtml(text: string): string {
  const el = document.createElement('span');
  el.textContent = text;
  return el.innerHTML;
}

export function NearbyDonorsMap({
  hospitalLat,
  hospitalLng,
  radiusKm = 10,
  zoom = 12,
  showHospitalMarker = true,
  donors,
  selectedDonorId,
  onHospitalChange,
  onSelectDonor,
}: NearbyDonorsMapProps) {
  const { t, lang } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Google Maps refs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gHospitalMarkerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gCircleRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gDonorMarkersRef = useRef<Map<number, any>>(new Map());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gInfoWindowRef = useRef<any>(null);

  // Leaflet fallback refs (works with zero API keys)
  const lMapRef = useRef<L.Map | null>(null);
  const lHospitalMarkerRef = useRef<L.Marker | null>(null);
  const lCircleRef = useRef<L.Circle | null>(null);
  const lDonorsLayerRef = useRef<L.LayerGroup | null>(null);
  const lDonorMarkersRef = useRef<Map<number, L.Marker>>(new Map());

  const onHospitalChangeRef = useRef(onHospitalChange);
  onHospitalChangeRef.current = onHospitalChange;
  const onSelectDonorRef = useRef(onSelectDonor);
  onSelectDonorRef.current = onSelectDonor;

  const [engine, setEngine] = useState<'loading' | 'google' | 'leaflet'>('loading');
  const [gpsMsg, setGpsMsg] = useState('');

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

  // Initialize Google Maps engine if key exists
  useEffect(() => {
    if (engine !== 'google' || !containerRef.current) return;
    const gmaps = window.google.maps;

    const map = new gmaps.Map(containerRef.current, {
      center: { lat: hospitalLat, lng: hospitalLng },
      zoom,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
    });

    const infoWindow = new gmaps.InfoWindow();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let hospitalMarker: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let circle: any = null;

    if (showHospitalMarker) {
      hospitalMarker = new gmaps.Marker({
        map,
        position: { lat: hospitalLat, lng: hospitalLng },
        draggable: Boolean(onHospitalChangeRef.current),
        title: lang === 'bn' ? 'হাসপাতালের অবস্থান' : 'Hospital Location',
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: '#0B57D0',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 3,
        },
        zIndex: 999,
      });

      if (radiusKm > 0) {
        circle = new gmaps.Circle({
          map,
          center: { lat: hospitalLat, lng: hospitalLng },
          radius: radiusKm * 1000,
          fillColor: '#D62828',
          fillOpacity: 0.08,
          strokeColor: '#D62828',
          strokeOpacity: 0.45,
          strokeWeight: 1.5,
          clickable: false,
        });
      }

      if (onHospitalChangeRef.current) {
        map.addListener('click', (e: { latLng: { lat: () => number; lng: () => number } }) => {
          onHospitalChangeRef.current?.(
            Number(e.latLng.lat().toFixed(6)),
            Number(e.latLng.lng().toFixed(6))
          );
        });
        hospitalMarker.addListener('dragend', () => {
          const pos = hospitalMarker.getPosition();
          if (!pos) return;
          onHospitalChangeRef.current?.(
            Number(pos.lat().toFixed(6)),
            Number(pos.lng().toFixed(6))
          );
        });
      }
    }

    gMapRef.current = map;
    gHospitalMarkerRef.current = hospitalMarker;
    gCircleRef.current = circle;
    gInfoWindowRef.current = infoWindow;

    return () => {
      gMapRef.current = null;
      gHospitalMarkerRef.current = null;
      gCircleRef.current = null;
      gInfoWindowRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Initialize Leaflet interactive map (zero-API-key default)
  useEffect(() => {
    if (engine !== 'leaflet' || !containerRef.current) return;

    const map = L.map(containerRef.current).setView([hospitalLat, hospitalLng], zoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const donorsLayer = L.layerGroup().addTo(map);
    lDonorsLayerRef.current = donorsLayer;

    if (showHospitalMarker) {
      const hospIcon = L.divIcon({
        className: '',
        html: `<div class="hospital-pin-badge" title="Hospital">+</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const hospMarker = L.marker([hospitalLat, hospitalLng], {
        draggable: Boolean(onHospitalChangeRef.current),
        icon: hospIcon,
        zIndexOffset: 1000,
      }).addTo(map);

      if (radiusKm > 0) {
        lCircleRef.current = L.circle([hospitalLat, hospitalLng], {
          radius: radiusKm * 1000,
          color: '#D62828',
          weight: 1.5,
          opacity: 0.55,
          fillColor: '#D62828',
          fillOpacity: 0.08,
        }).addTo(map);
      }

      if (onHospitalChangeRef.current) {
        map.on('click', (e: L.LeafletMouseEvent) => {
          onHospitalChangeRef.current?.(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        });
        hospMarker.on('dragend', () => {
          const pos = hospMarker.getLatLng();
          onHospitalChangeRef.current?.(
            Number(pos.lat.toFixed(6)),
            Number(pos.lng.toFixed(6))
          );
        });
      }

      lHospitalMarkerRef.current = hospMarker;
    }

    lMapRef.current = map;

    return () => {
      map.remove();
      lMapRef.current = null;
      lHospitalMarkerRef.current = null;
      lCircleRef.current = null;
      lDonorsLayerRef.current = null;
      lDonorMarkersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // Update center / hospital / radius circle
  useEffect(() => {
    if (engine === 'google' && gMapRef.current) {
      const pos = { lat: hospitalLat, lng: hospitalLng };
      gHospitalMarkerRef.current?.setPosition(pos);
      gCircleRef.current?.setCenter(pos);
      if (radiusKm > 0) gCircleRef.current?.setRadius(radiusKm * 1000);
      gMapRef.current.panTo(pos);
    }

    if (engine === 'leaflet' && lMapRef.current) {
      lHospitalMarkerRef.current?.setLatLng([hospitalLat, hospitalLng]);
      lCircleRef.current?.setLatLng([hospitalLat, hospitalLng]);
      if (radiusKm > 0) lCircleRef.current?.setRadius(radiusKm * 1000);
      lMapRef.current.setView([hospitalLat, hospitalLng], zoom);
    }
  }, [hospitalLat, hospitalLng, radiusKm, zoom, engine]);

  // Render donor markers
  useEffect(() => {
    const buildPopupHtml = (donor: PublicDonorPin) => {
      const typeLabel =
        donor.donation_type === 'free'
          ? lang === 'bn'
            ? 'বিনামূল্যে'
            : 'Free'
          : lang === 'bn'
            ? 'খরচ সাপেক্ষে'
            : 'Compensated';
      const distLine =
        donor.approx_distance_km !== null
          ? `<div style="font-size:13px;color:#166534;font-weight:700;margin-top:4px;">~ ${donor.approx_distance_km} km (${
              lang === 'bn' ? 'আনুমানিক' : 'approx.'
            })</div>`
          : '';
      return `
        <div style="font-family:inherit;min-width:190px;max-width:240px;">
          <div style="font-weight:700;font-size:15px;color:#1b1b1f;margin-bottom:3px;">${escapeHtml(
            donor.full_name
          )}</div>
          <div style="font-weight:700;color:#D62828;margin-bottom:3px;">${escapeHtml(
            donor.blood_group
          )} • ${escapeHtml(typeLabel)}</div>
          <div style="font-size:13px;color:#52555e;">${escapeHtml(
            `${donor.upazila}, ${donor.district}`
          )}</div>
          <div style="font-size:13px;margin-top:3px;"><strong>${escapeHtml(
            donor.phone
          )}</strong></div>
          ${distLine}
        </div>
      `;
    };

    if (engine === 'google' && gMapRef.current && window.google?.maps) {
      const gmaps = window.google.maps;
      gDonorMarkersRef.current.forEach((m) => m.setMap(null));
      gDonorMarkersRef.current.clear();

      donors.forEach((donor) => {
        const marker = new gmaps.Marker({
          map: gMapRef.current,
          position: { lat: donor.approx_lat, lng: donor.approx_lng },
          title: `${donor.full_name} (${donor.blood_group})`,
          label: {
            text: donor.blood_group,
            color: '#FFFFFF',
            fontWeight: 'bold',
            fontSize: '11px',
          },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 16,
            fillColor: selectedDonorId === donor.id ? '#1B1B1F' : '#D62828',
            fillOpacity: 0.95,
            strokeColor: '#FFFFFF',
            strokeWeight: 2,
          },
        });

        marker.addListener('click', () => {
          onSelectDonorRef.current(donor);
          gInfoWindowRef.current?.setContent(buildPopupHtml(donor));
          gInfoWindowRef.current?.open(gMapRef.current, marker);
        });

        gDonorMarkersRef.current.set(donor.id, marker);
      });
    }

    if (engine === 'leaflet' && lMapRef.current && lDonorsLayerRef.current) {
      lDonorsLayerRef.current.clearLayers();
      lDonorMarkersRef.current.clear();

      donors.forEach((donor) => {
        const isSelected = selectedDonorId === donor.id;
        const icon = L.divIcon({
          className: '',
          html: `<div class="donor-pin-badge ${isSelected ? 'selected' : ''}">${escapeHtml(
            donor.blood_group
          )}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });

        const marker = L.marker([donor.approx_lat, donor.approx_lng], { icon });
        marker.bindPopup(buildPopupHtml(donor));
        marker.on('click', () => {
          onSelectDonorRef.current(donor);
        });
        marker.addTo(lDonorsLayerRef.current!);
        lDonorMarkersRef.current.set(donor.id, marker);
      });
    }
  }, [donors, selectedDonorId, engine, lang]);

  // Pan to selected donor when clicked from card list
  useEffect(() => {
    if (!selectedDonorId) return;
    if (engine === 'google' && gMapRef.current) {
      const marker = gDonorMarkersRef.current.get(selectedDonorId);
      if (marker) gMapRef.current.panTo(marker.getPosition());
    }
    if (engine === 'leaflet' && lMapRef.current) {
      const marker = lDonorMarkersRef.current.get(selectedDonorId);
      if (marker) {
        lMapRef.current.panTo(marker.getLatLng());
        marker.openPopup();
      }
    }
  }, [selectedDonorId, engine]);

  const handleUseGpsForHospital = () => {
    if (!onHospitalChange) return;
    if (!navigator.geolocation) {
      setGpsMsg(
        lang === 'bn'
          ? 'ব্রাউজার জিপিএস সমর্থন করে না।'
          : 'Browser does not support GPS.'
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onHospitalChange(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
        setGpsMsg('');
      },
      (err) => {
        setGpsMsg(err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {onHospitalChange ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleUseGpsForHospital}
          >
            <Crosshair size={18} aria-hidden="true" />
            {t('useGpsBtn')}
          </button>
        ) : (
          <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            {lang === 'bn'
              ? 'যেকোনো রক্তদাতার পিনে ক্লিক করে বিস্তারিত দেখুন'
              : 'Click any donor pin on the map for details'}
          </span>
        )}

        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.88rem', fontWeight: 600 }}>
          {showHospitalMarker && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <span
                aria-hidden="true"
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#0B57D0',
                  display: 'inline-block',
                }}
              />
              {lang === 'bn' ? 'হাসপাতাল' : 'Hospital'}
            </span>
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span
              aria-hidden="true"
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: '#D62828',
                display: 'inline-block',
              }}
            />
            {lang === 'bn' ? 'রক্তদাতা (আনুমানিক)' : 'Donor (Approx.)'}
          </span>
        </div>
      </div>

      {gpsMsg && (
        <div className="alert alert-warning" role="status">
          {gpsMsg}
        </div>
      )}

      <div
        ref={containerRef}
        className="map-wrapper map-wrapper-tall"
        role="region"
        aria-label={t('nearbyTitle')}
      />
    </div>
  );
}
