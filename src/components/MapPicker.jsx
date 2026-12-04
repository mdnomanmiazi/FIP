import { useEffect, useRef, useState } from 'react';
import { loadGoogle, DEFAULT_CENTER } from '../lib/maps';

export default function MapPicker({ lat, lng, onChange }) {
  const box = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const [err, setErr] = useState('');

  useEffect(() => {
    let dead = false;
    loadGoogle().then((g) => {
      if (dead || !box.current) return;
      const has = lat != null && lng != null;
      const c = has ? { lat, lng } : DEFAULT_CENTER;
      map.current = new g.maps.Map(box.current, { center: c, zoom: has ? 16 : 7, streetViewControl: false, mapTypeControl: false, gestureHandling: 'greedy' });
      marker.current = new g.maps.Marker({ position: c, map: has ? map.current : null, draggable: true });
      marker.current.addListener('dragend', (e) => cb.current(e.latLng.lat(), e.latLng.lng()));
      map.current.addListener('click', (e) => cb.current(e.latLng.lat(), e.latLng.lng()));
    }).catch((e) => setErr(e.message));
    return () => { dead = true; };
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (!marker.current || lat == null || lng == null) return;
    const p = { lat, lng };
    marker.current.setPosition(p);
    marker.current.setMap(map.current);
    map.current.panTo(p);
    if (map.current.getZoom() < 15) map.current.setZoom(16);
  }, [lat, lng]);

  if (err) return <p className="err">{err} You can still type coordinates by using “Pick my location”.</p>;
  return <div ref={box} className="map-box" />;
}
