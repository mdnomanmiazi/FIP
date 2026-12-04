let promise;
export function loadGoogle() {
  if (window.google?.maps) return Promise.resolve(window.google);
  if (promise) return promise;
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key) return Promise.reject(new Error('Google Maps API key is missing (VITE_GOOGLE_MAPS_API_KEY).'));
  promise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
    s.async = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => { promise = null; reject(new Error('Could not load Google Maps.')); };
    document.head.appendChild(s);
  });
  return promise;
}
export const DEFAULT_CENTER = { lat: 23.8103, lng: 90.4125 };
export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
