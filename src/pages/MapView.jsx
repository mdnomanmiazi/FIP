import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MarkerClusterer } from '@googlemaps/markerclusterer';
import { supabase } from '../lib/supabase';
import { loadGoogle, DEFAULT_CENTER, directionsUrl } from '../lib/maps';
import { ALL_DISTRICTS } from '../lib/geo';

function popup(s, go) {
  const d = document.createElement('div');
  d.style.cssText = 'min-width:210px;font:14px "IBM Plex Sans",system-ui;color:#17222b;line-height:1.5';
  const line = (txt, strong) => { if (!txt) return; const e = document.createElement(strong ? 'strong' : 'div'); e.textContent = txt; d.append(e); };
  line(s.name, true); line(s.owner_name); line(s.phone); line(s.district);
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;margin-top:8px';
  const b1 = document.createElement('button');
  b1.textContent = 'View details';
  b1.style.cssText = 'padding:8px 10px;border:0;border-radius:6px;background:#17222b;color:#fff;font:inherit';
  b1.onclick = () => go(`/shops/${s.id}`);
  const a = document.createElement('a');
  a.textContent = 'Open in Google Maps';
  a.href = directionsUrl(s.lat, s.lng); a.target = '_blank'; a.rel = 'noreferrer';
  a.style.cssText = 'padding:8px 10px;border:1px solid #17222b;border-radius:6px;color:#17222b;text-decoration:none';
  row.append(b1, a); d.append(row);
  return d;
}

export default function MapView() {
  const nav = useNavigate();
  const box = useRef(null);
  const map = useRef(null);
  const clusterer = useRef(null);
  const info = useRef(null);
  const [shops, setShops] = useState([]);
  const [district, setDistrict] = useState('');
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.from('shops').select('id,name,owner_name,phone,district,lat,lng').not('lat', 'is', null).not('lng', 'is', null).range(0, 4999)
      .then(({ data }) => setShops(data || []));
    loadGoogle().then((g) => {
      map.current = new g.maps.Map(box.current, { center: DEFAULT_CENTER, zoom: 7, streetViewControl: false, mapTypeControl: false, gestureHandling: 'greedy' });
      info.current = new g.maps.InfoWindow();
      setReady(true);
    }).catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const g = window.google;
    clusterer.current?.clearMarkers();
    const list = shops.filter((s) => !district || s.district === district);
    const bounds = new g.maps.LatLngBounds();
    const markers = list.map((s) => {
      const pos = { lat: s.lat, lng: s.lng };
      bounds.extend(pos);
      const m = new g.maps.Marker({ position: pos, title: s.name });
      m.addListener('click', () => { info.current.setContent(popup(s, nav)); info.current.open({ map: map.current, anchor: m }); });
      return m;
    });
    clusterer.current = new MarkerClusterer({ map: map.current, markers });
    if (list.length) { map.current.fitBounds(bounds, 60); if (list.length === 1) map.current.setZoom(15); }
  }, [shops, district, ready, nav]);

  return (
    <div className="stack">
      <div className="row between wrap gap"><h1>Map</h1>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">All districts</option>{ALL_DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select></div>
      {err ? <div className="card warn">{err}</div> : <div ref={box} className="map-big" />}
      <p className="muted">{shops.filter((s) => !district || s.district === district).length} shop(s) with a saved location.</p>
    </div>
  );
}
