import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { STATUSES, money, fmtDateTime } from '../lib/util';
import { StatusChip, PhoneLinks } from './ui';

export default function OrderCard({ order, onChanged, onEdit, showShop = true }) {
  const [open, setOpen] = useState(false);
  const [hist, setHist] = useState(null);
  const [busy, setBusy] = useState(false);

  async function setStatus(status) {
    setBusy(true);
    const { error } = await supabase.from('orders').update({ status }).eq('id', order.id);
    setBusy(false);
    if (error) return alert(error.message);
    setHist(null);
    onChanged();
  }
  async function toggle() {
    const n = !open;
    setOpen(n);
    if (n && !hist) {
      const { data } = await supabase.from('order_status_history').select('*').eq('order_id', order.id).order('changed_at');
      setHist(data || []);
    }
  }
  const shop = order.shops;
  return (
    <div className="card order">
      <div className="row between">
        <div>
          {showShop && shop && <Link to={`/shops/${order.shop_id}`} className="title">{shop.name}</Link>}
          <div className="muted">{fmtDateTime(order.created_at)} · {order.order_items?.length || 0} item(s)</div>
        </div>
        <strong className="amount">{money(order.total)}</strong>
      </div>
      {showShop && shop && <div className="muted">{shop.district}</div>}
      {showShop && shop?.phone && <PhoneLinks phone={shop.phone} />}
      <div className="row between wrap gap">
        <StatusChip status={order.status} />
        <select className="status-select" value={order.status} disabled={busy} onChange={(e) => setStatus(e.target.value)} aria-label="Change status">
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="row gap">
        <button className="btn ghost" onClick={toggle}>{open ? 'Hide details' : 'Details'}</button>
        <button className="btn ghost" onClick={() => onEdit(order)}>Edit</button>
      </div>
      {open && (
        <div className="stack pad-top">
          <table className="tbl">
            <thead><tr><th>Part no</th><th>Name</th><th>Qty</th><th>Price</th></tr></thead>
            <tbody>
              {order.order_items?.map((i) => (
                <tr key={i.id}><td>{i.part_no}</td><td>{i.name}{i.description ? <div className="muted">{i.description}</div> : null}</td><td>{i.qty}</td><td>{money(i.price)}</td></tr>
              ))}
            </tbody>
          </table>
          {order.notes && <p><strong>Notes:</strong> {order.notes}</p>}
          <div>
            <strong>Status history</strong>
            <ul className="hist">
              {(hist || []).map((h) => <li key={h.id}>{h.from_status ? `${h.from_status} → ` : 'Created as '}{h.to_status} <span className="muted">· {fmtDateTime(h.changed_at)}</span></li>)}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
