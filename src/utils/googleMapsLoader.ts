declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    google?: any;
    gm_authFailure?: () => void;
    __bloodlinkMapsPromise?: Promise<void>;
  }
}

export async function resolveGoogleMapsApiKey(): Promise<string> {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (envKey) return envKey;

  const sessionKey = (sessionStorage.getItem('bloodlink_gmaps_key') || '').trim();
  if (sessionKey) return sessionKey;

  try {
    const res = await fetch('/api/config/maps');
    if (res.ok) {
      const data = await res.json();
      if (data.apiKey) return String(data.apiKey).trim();
    }
  } catch {
    // ignore fetch error
  }
  return '';
}

export function setTemporaryGoogleMapsKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed) {
    sessionStorage.setItem('bloodlink_gmaps_key', trimmed);
  } else {
    sessionStorage.removeItem('bloodlink_gmaps_key');
  }
  window.__bloodlinkMapsPromise = undefined;
}

export async function loadGoogleMaps(apiKey: string): Promise<void> {
  if (window.google?.maps) return;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  if (window.__bloodlinkMapsPromise) {
    return window.__bloodlinkMapsPromise;
  }

  window.__bloodlinkMapsPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-bloodlink-gmaps="true"]'
    );
    if (existingScript) {
      existingScript.remove();
    }

    window.gm_authFailure = () => {
      window.__bloodlinkMapsPromise = undefined;
      reject(new Error('AUTH_FAILURE'));
    };

    const script = document.createElement('script');
    script.dataset.bloodlinkGmaps = 'true';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=weekly`;
    script.async = true;
    script.defer = true;

    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        window.__bloodlinkMapsPromise = undefined;
        reject(new Error('LOAD_FAILED'));
      }
    };

    script.onerror = () => {
      window.__bloodlinkMapsPromise = undefined;
      reject(new Error('LOAD_FAILED'));
    };

    document.head.appendChild(script);
  });

  return window.__bloodlinkMapsPromise;
}
