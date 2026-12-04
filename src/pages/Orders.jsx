import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { STATUSES, inRange, normPhone } from '../lib/util';
import { ALL_DISTRICTS } from '../lib/geo';
import { exportOrders } from '../lib/export';
import OrderCard from '../components/OrderCard';
import OrderEditor from '../components/OrderEditor';

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState('active');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [district, setDistrict] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('orders').select('*, shops(name,phone,district), order_items(*)').order('created_at', { ascending: false }).range(0, 4999);
    if (error) alert(error.message);
    setOrders(data || []); setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const inTab = (o) => (tab === 'active' ? o.status !== 'Completed' : o.status === 'Completed');
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase(); const digits = normPhone(q);
    return orders.filter((o) =>
      (!s || o.shops?.name?.toLowerCase().includes(s) || (digits.length > 2 && normPhone(o.shops?.phone).includes(digits))) &&
      (!status || o.status === status) && (!district || o.shops?.district === district) &&
      ((!from && !to) || inRange(o.created_at, from || null, to || null)));
  }, [orders, q, status, district, from, to]);
  const list = filtered.filter(inTab);
  const activeCount = filtered.filter((o) => o.status !== 'Completed').length;
  const doneCount = filtered.length - activeCount;
  const statusOptions = tab === 'active' ? STATUSES.filter((x) => x !== 'Completed') : ['Completed'];

  return (
    <div className="stack">
      <div className="row between"><h1>Orders</h1>
        <div className="row gap"><button className="btn outline" disabled={!filtered.length} onClick={() => exportOrders(filtered)}>Download Excel</button>
          <button className="btn primary" onClick={() => setEditor({})}>+ New order</button></div></div>
      <div className="tabs">
        <button className={tab === 'active' ? 'on' : ''} onClick={() => { setTab('active'); setStatus(''); }}>Active Orders ({activeCount})</button>
        <button className={tab === 'completed' ? 'on' : ''} onClick={() => { setTab('completed'); setStatus(''); }}>Completed Orders ({doneCount})</button>
      </div>
      <div className="card filters">
        <input type="search" placeholder="Search shop name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{statusOptions.map((x) => <option key={x}>{x}</option>)}</select>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">All districts</option>{ALL_DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>
      {loading ? <p className="muted">Loading…</p> : list.length ? list.map((o) => <OrderCard key={o.id} order={o} onChanged={load} onEdit={(order) => setEditor({ order })} />)
        : <div className="card empty">No {tab} orders match.</div>}
      {editor && <OrderEditor order={editor.order} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); load(); }} />}
    </div>
  );
}
