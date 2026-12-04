import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { money, fmtDateTime } from '../lib/util';
import { directionsUrl } from '../lib/maps';
import { PhoneLinks } from '../components/ui';
import { SignedImg } from '../components/PhotoPicker';
import { groupLabel } from '../components/ItemsEditor';
import OrderCard from '../components/OrderCard';
import OrderEditor from '../components/OrderEditor';

function Items({ rows }) {
  if (!rows.length) return <p className="muted">Nothing recorded.</p>;
  const groups = [];
  rows.forEach((r) => {
    const g = `${r.origin}|${r.category}|${r.category === 'Others' ? r.sub_type || 'Other' : ''}`;
    let x = groups.find((y) => y.g === g); if (!x) { x = { g, list: [] }; groups.push(x); } x.list.push(r);
  });
  return groups.map((g) => (
    <div key={g.g} className="stack">
      <h3 className="grouphead">{groupLabel(g.g)} <span className="chip">{g.list.length}</span></h3>
      {g.list.map((r) => (
        <div className="card sub" key={r.id}>
          <div className="row between wrap"><strong>{r.part_number || r.name || '(no part number)'}</strong>
            {r.movement && <span className={`chip ${r.movement === 'fast' ? 's-delivered' : 's-pending'}`}>{r.movement} moving</span>}</div>
          <div className="kv">
            {[['OEM', r.oem_number], ['Stamping', r.stamping_number], ['Brand', r.brand], ['Name', r.name], ['Description', r.description], ['Vehicles', r.vehicle_models],
              [r.category === 'Plunger' ? 'Delivery valve' : 'Plunger', r.related_part], ['Kit used in', (r.kit_used_in || []).join(', ')],
              ['Buys at', r.buy_price != null ? money(r.buy_price) : ''], ['Buys from', [r.supplier_shop, r.supplier_person, r.supplier_phone].filter(Boolean).join(' · ')],
              ['Will buy if price met', r.will_buy ? 'Yes' : 'No'], ['Their asking price', r.asking_price != null ? money(r.asking_price) : ''],
              ['Sells / month', r.monthly_sales ?? ''], ['Note', r.notes]].filter(([, v]) => v !== '' && v != null).map(([k, v]) => <div key={k}><span className="muted">{k}</span> {v}</div>)}
          </div>
          <div className="thumbs">{[r.photo_path, ...(r.ref_photos || [])].filter(Boolean).map((p) => <SignedImg key={p} path={p} />)}</div>
        </div>
      ))}
    </div>
  ));
}

export default function ShopDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { isAdmin } = useAuth();
  const [d, setD] = useState(null);
  const [editor, setEditor] = useState(null);

  const load = useCallback(async () => {
    const [sh, b, v, p, r, o] = await Promise.all([
      supabase.from('shops').select('*').eq('id', id).single(),
      supabase.from('test_benches').select('*').eq('shop_id', id),
      supabase.from('shop_vehicles').select('*').eq('shop_id', id),
      supabase.from('shop_items').select('*').eq('shop_id', id).order('position'),
      supabase.from('required_parts').select('*').eq('shop_id', id),
      supabase.from('orders').select('*, shops(name,phone,district), order_items(*)').eq('shop_id', id).order('created_at', { ascending: false }),
    ]);
    if (sh.error) return setD({ missing: true });
    setD({ shop: sh.data, benches: b.data || [], vehicles: v.data || [], items: p.data || [], parts: r.data || [], orders: o.data || [] });
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function remove() {
    if (!window.confirm('Delete this shop and all its orders? This cannot be undone.')) return;
    const { error } = await supabase.from('shops').delete().eq('id', id);
    if (error) return alert(error.message);
    nav('/shops');
  }

  if (!d) return <p className="muted">Loading…</p>;
  if (d.missing) return <div className="card empty">Shop not found. <Link to="/shops">Back to shops</Link></div>;
  const { shop: s } = d;

  return (
    <div className="stack">
      <div className="row between wrap gap"><h1>{s.name} {s.status === 'draft' && <span className="chip s-off">Draft</span>}</h1>
        <div className="row gap"><Link className="btn outline" to={`/shops/${id}/edit`}>Edit</Link>{isAdmin && <button className="btn danger" onClick={remove}>Delete</button>}</div></div>
      <div className="card stack">
        <div>{s.owner_name && <strong>{s.owner_name}</strong>}<div className="muted">{[s.address, s.upazila, s.district, s.division].filter(Boolean).join(', ')}</div><div className="muted">Visited {fmtDateTime(s.visited_at)}</div></div>
        <PhoneLinks phone={s.phone} whatsapp={s.whatsapp} />
        {s.lat != null && <a className="btn outline" href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer">Open in Google Maps</a>}
        {s.photo_path && <SignedImg path={s.photo_path} className="photo" />}
      </div>

      <section className="card stack"><div className="row between"><h3>Orders</h3><button className="btn primary" onClick={() => setEditor({})}>+ New order</button></div>
        {d.orders.length ? d.orders.map((o) => <OrderCard key={o.id} order={o} showShop={false} onChanged={load} onEdit={(order) => setEditor({ order })} />) : <p className="muted">No orders yet.</p>}
      </section>

      <section className="card stack"><h3>Test benches</h3>{d.benches.length ? d.benches.map((b) => <div key={b.id}>{b.name} <span className="muted">{b.model}</span></div>) : <p className="muted">None recorded.</p>}</section>
      <section className="card stack"><h3>Vehicles served</h3>{d.vehicles.length ? d.vehicles.map((v) => <div key={v.id}>{v.vehicle_type} <span className="muted">{v.model_no}</span></div>) : <p className="muted">None recorded.</p>}</section>
      <section className="card stack"><h2>Diesel pump work: items</h2><Items rows={d.items.filter((i) => i.working_type === 'diesel')} /></section>
      {s.works_other && <section className="card stack"><h2>Other work: {s.other_type === 'Other' ? s.other_type_text : s.other_type}</h2><Items rows={d.items.filter((i) => i.working_type === 'other')} /></section>}
      <section className="card stack"><h3>Parts the shop needs</h3>
        {d.parts.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Part no</th><th>Name</th><th>Qty</th><th>Target price</th></tr></thead><tbody>{d.parts.map((p) => <tr key={p.id}><td>{p.part_no}</td><td>{p.name}{p.description ? <div className="muted">{p.description}</div> : null}</td><td>{p.qty}</td><td>{p.target_price != null ? money(p.target_price) : ''}</td></tr>)}</tbody></table></div> : <p className="muted">None recorded.</p>}
      </section>
      {editor && <OrderEditor shopId={id} order={editor.order} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); load(); }} />}
    </div>
  );
}
