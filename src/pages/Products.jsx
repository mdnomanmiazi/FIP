import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { like } from '../lib/catalog';
import { exportMatrix } from '../lib/export';
import { money } from '../lib/util';
import { groupLabel } from '../components/ItemsEditor';

const PAGE = 40;

function Matrix() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [max, setMax] = useState(1);

  const load = useCallback(async (offset, term) => {
    setLoading(true);
    let query = supabase.from('part_matrix').select('*').order('shops_count', { ascending: false }).order('entries', { ascending: false }).order('part_number').range(offset, offset + PAGE - 1);
    const x = like(term);
    if (x) query = query.or(`part_number.ilike.%${x}%,name.ilike.%${x}%,brand.ilike.%${x}%`);
    const { data, error } = await query;
    if (error) alert(error.message);
    const list = data || [];
    setRows((prev) => (offset ? [...prev, ...list] : list));
    if (!offset) setMax(Math.max(1, ...list.map((r) => r.shops_count)));
    setMore(list.length === PAGE);
    setLoading(false);
  }, []);
  useEffect(() => { const h = setTimeout(() => load(0, q), 300); return () => clearTimeout(h); }, [q, load]);

  return (
    <div className="stack">
      <p className="muted">One row per part number across all shops. “Shops dealing” is how many different shops recorded it: the higher it is, the stronger the demand.</p>
      <div className="row gap"><input type="search" placeholder="Search part number, name or brand" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn outline" disabled={!rows.length} onClick={() => exportMatrix(rows)}>Excel</button></div>
      {rows.map((r) => (
        <div className="card matrix" key={r.part_key}>
          <div className="row between"><strong className="title">{r.part_number}</strong><span className="chip">{r.category || '–'}</span></div>
          <div className="muted">{[r.name, r.brand].filter(Boolean).join(' · ')}</div>
          <div className="bar"><div style={{ width: `${(r.shops_count / max) * 100}%` }} /></div>
          <div className="stats">
            <div><strong>{r.shops_count}</strong><span className="muted">shops dealing</span></div>
            <div><strong>{r.will_buy_shops}</strong><span className="muted">will buy at our price</span></div>
            <div><strong>{r.fast_count}/{r.slow_count}</strong><span className="muted">fast / slow votes</span></div>
            <div><strong>{Number(r.monthly_sales_total)}</strong><span className="muted">sold per month</span></div>
            <div><strong>{r.avg_buy_price != null ? money(Math.round(r.avg_buy_price)) : '–'}</strong><span className="muted">avg buy price</span></div>
            <div><strong>{r.required_shops}</strong><span className="muted">shops need it</span></div>
          </div>
        </div>
      ))}
      {!loading && !rows.length && <div className="card empty">No part numbers recorded yet.</div>}
      {more && <button className="btn outline" disabled={loading} onClick={() => load(rows.length, q)}>{loading ? 'Loading…' : 'Load more'}</button>}
    </div>
  );
}

function All() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (offset, term, category) => {
    setLoading(true);
    let query = supabase.from('shop_items').select('*, shops(id,name,district,phone)').order('created_at', { ascending: false }).range(offset, offset + PAGE - 1);
    const x = like(term);
    if (x) query = query.or(['part_number', 'oem_number', 'stamping_number', 'name', 'brand', 'vehicle_models'].map((c) => `${c}.ilike.%${x}%`).join(','));
    if (category) query = query.eq('category', category);
    const { data, error } = await query;
    if (error) alert(error.message);
    const list = data || [];
    setRows((prev) => (offset ? [...prev, ...list] : list));
    setMore(list.length === PAGE);
    setLoading(false);
  }, []);
  useEffect(() => { const h = setTimeout(() => load(0, q, cat), 300); return () => clearTimeout(h); }, [q, cat, load]);

  return (
    <div className="stack">
      <div className="filters two">
        <input type="search" placeholder="Search part, OEM, stamping, name, brand, vehicle" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{['Injector', 'Nozzle', 'Plunger', 'Delivery Valve', 'KIT', 'Others'].map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {rows.map((r) => (
        <div className="card shop" key={r.id}>
          <div className="row between wrap"><strong className="title">{r.part_number || r.name || '(no part number)'}</strong>
            <span className="chip">{groupLabel(`${r.origin}|${r.category}|${r.category === 'Others' ? r.sub_type || 'Other' : ''}`)}</span></div>
          <div className="muted">{[r.oem_number && `OEM ${r.oem_number}`, r.stamping_number && `Stamp ${r.stamping_number}`, r.brand, r.name].filter(Boolean).join(' · ')}</div>
          <div>{r.shops && <Link to={`/shops/${r.shops.id}`}>{r.shops.name}</Link>} <span className="muted">{r.shops?.district}</span></div>
          <div className="muted">{[r.buy_price != null && `Buys at ${money(r.buy_price)}`, r.asking_price != null && `Asks ${money(r.asking_price)}`, r.movement && `${r.movement} moving`, r.monthly_sales != null && `${Number(r.monthly_sales)}/month`, r.will_buy && 'will buy if price met'].filter(Boolean).join(' · ')}</div>
        </div>
      ))}
      {!loading && !rows.length && <div className="card empty">No products match.</div>}
      {more && <button className="btn outline" disabled={loading} onClick={() => load(rows.length, q, cat)}>{loading ? 'Loading…' : 'Load more'}</button>}
    </div>
  );
}

export default function Products() {
  const [tab, setTab] = useState('matrix');
  return (
    <div className="stack">
      <h1>Product list</h1>
      <div className="tabs"><button className={tab === 'matrix' ? 'on' : ''} onClick={() => setTab('matrix')}>Demand matrix</button><button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>All products</button></div>
      {tab === 'matrix' ? <Matrix /> : <All />}
    </div>
  );
}
