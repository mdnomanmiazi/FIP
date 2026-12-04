import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { STATUSES, money, startOfDay, startOfWeek, startOfMonth, inRange, dayKey } from '../lib/util';

export default function Dashboard() {
  const [shops, setShops] = useState([]);
  const [orders, setOrders] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState('day');
  const [parts, setParts] = useState({ unique: 0, entries: 0, catalog: 0 });

  useEffect(() => {
    supabase.from('shops').select('id,visited_at,district').range(0, 4999).then(({ data }) => setShops(data || []));
    supabase.from('orders').select('id,status,total').range(0, 4999).then(({ data }) => setOrders(data || []));
    Promise.all([
      supabase.from('part_matrix').select('part_key', { count: 'exact', head: true }),
      supabase.from('shop_items').select('id', { count: 'exact', head: true }),
      supabase.from('catalog_parts').select('id', { count: 'exact', head: true }),
    ]).then(([u, e, c]) => setParts({ unique: u.count || 0, entries: e.count || 0, catalog: c.count || 0 }));
  }, []);

  const count = (f, t) => shops.filter((s) => inRange(s.visited_at, f, t)).length;
  const today = count(startOfDay(), new Date());
  const week = count(startOfWeek(), new Date());
  const month = count(startOfMonth(), new Date());
  const custom = from || to ? count(from || null, to || null) : null;

  const byStatus = useMemo(() => STATUSES.map((s) => ({ s, n: orders.filter((o) => o.status === s).length })), [orders]);
  const active = orders.filter((o) => o.status !== 'Completed').length;
  const pendingValue = orders.filter((o) => o.status === 'Pending').reduce((a, o) => a + Number(o.total), 0);

  const series = useMemo(() => {
    const m = {};
    shops.forEach((s) => {
      let k = dayKey(s.visited_at);
      if (mode === 'week') k = dayKey(startOfWeek(new Date(s.visited_at)));
      m[k] = (m[k] || 0) + 1;
    });
    return Object.keys(m).sort().slice(-14).map((k) => ({ k: k.slice(5), visits: m[k] }));
  }, [shops, mode]);

  const districts = useMemo(() => {
    const m = {};
    shops.forEach((s) => { if (s.district) m[s.district] = (m[s.district] || 0) + 1; });
    return Object.entries(m).map(([d, visits]) => ({ d, visits })).sort((a, b) => b.visits - a.visits).slice(0, 10);
  }, [shops]);

  return (
    <div className="stack">
      <h1>Dashboard</h1>
      <section className="grid4">
        <Stat label="Shops visited today" v={today} />
        <Stat label="This week" v={week} />
        <Stat label="This month" v={month} />
        <div className="card stat">
          <span className="muted">Custom range</span>
          <div className="row gap"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <strong className="big">{custom ?? '–'}</strong>
        </div>
      </section>
      <section className="grid4">
        <Stat label="Active orders" v={active} />
        <Stat label="Pending order value" v={money(pendingValue)} />
        {byStatus.slice(0, 2).map((x) => <Stat key={x.s} label={x.s} v={x.n} />)}
      </section>
      <section className="grid4">
        <Stat label="Unique part numbers (all shops)" v={parts.unique} />
        <Stat label="Part entries recorded" v={parts.entries} />
        <Stat label="Parts in catalog" v={parts.catalog} />
      </section>
      <section className="card">
        <h3>Orders by status</h3>
        <div className="row gap wrap">{byStatus.map((x) => <span key={x.s} className={`chip s-${x.s.toLowerCase()}`}>{x.s}: {x.n}</span>)}</div>
      </section>
      <section className="card">
        <div className="row between"><h3>Visits</h3>
          <div className="seg"><button className={mode === 'day' ? 'on' : ''} onClick={() => setMode('day')}>Per day</button><button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Per week</button></div>
        </div>
        <div className="chart"><ResponsiveContainer><BarChart data={series}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="k" fontSize={12} /><YAxis allowDecimals={false} width={28} fontSize={12} /><Tooltip /><Bar dataKey="visits" fill="#e09f1f" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </section>
      <section className="card">
        <h3>Visits per district</h3>
        <div className="chart tall"><ResponsiveContainer><BarChart data={districts} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="d" width={90} fontSize={12} /><Tooltip /><Bar dataKey="visits" fill="#17222b" radius={[0, 3, 3, 0]} /></BarChart></ResponsiveContainer></div>
      </section>
    </div>
  );
}
const Stat = ({ label, v }) => <div className="card stat"><span className="muted">{label}</span><strong className="big">{v}</strong></div>;
