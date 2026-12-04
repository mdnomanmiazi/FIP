import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { BD, DIVISIONS, ALL_DISTRICTS } from '../lib/geo';
import { fmtDate, inRange, normPhone } from '../lib/util';
import { exportShops } from '../lib/export';
import { PhoneLinks } from '../components/ui';

export default function Shops() {
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('shops').select('*').order('visited_at', { ascending: false }).range(0, 4999)
      .then(({ data }) => { setShops(data || []); setLoading(false); });
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = normPhone(q);
    return shops.filter((x) =>
      (!s || x.name?.toLowerCase().includes(s) || x.owner_name?.toLowerCase().includes(s) || (digits.length > 2 && normPhone(x.phone).includes(digits))) &&
      (!division || x.division === division) && (!district || x.district === district) &&
      ((!from && !to) || inRange(x.visited_at, from || null, to || null)));
  }, [shops, q, division, district, from, to]);

  async function download() {
    setBusy(true);
    try { await exportShops(list); } catch (e) { alert(e.message); } finally { setBusy(false); }
  }
  const districts = division ? BD[division] : ALL_DISTRICTS;

  return (
    <div className="stack">
      <div className="row between"><h1>Shops <span className="muted">({list.length})</span></h1>
        <div className="row gap"><button className="btn outline" disabled={busy || !list.length} onClick={download}>{busy ? 'Preparing…' : 'Download Excel'}</button>
          <Link className="btn primary" to="/shops/new">+ Add shop</Link></div></div>
      <div className="card filters">
        <input type="search" placeholder="Search name, owner or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={division} onChange={(e) => { setDivision(e.target.value); setDistrict(''); }}><option value="">All divisions</option>{DIVISIONS.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">All districts</option>{districts.map((d) => <option key={d}>{d}</option>)}</select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>
      {loading ? <p className="muted">Loading…</p> : !list.length ? <div className="card empty">No shops match. Add your first visit with “+ Add shop”.</div> : (
        <div className="stack">
          {list.map((s) => (
            <div className="card shop" key={s.id}>
              <Link to={`/shops/${s.id}`} className="title">{s.name} {s.status === 'draft' && <span className="chip s-off">Draft</span>}</Link>
              <div className="muted">{[s.owner_name, s.district].filter(Boolean).join(' · ')} · {fmtDate(s.visited_at)}</div>
              <PhoneLinks phone={s.phone} whatsapp={s.whatsapp} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
