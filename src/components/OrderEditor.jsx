import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { num, money } from '../lib/util';
import { Modal, Field, ListEditor, ItemFields } from './ui';

const blank = () => ({ part_no: '', name: '', description: '', qty: 1, price: '' });

export default function OrderEditor({ shopId, order, onClose, onSaved }) {
  const [shop, setShop] = useState(shopId || order?.shop_id || '');
  const [shops, setShops] = useState([]);
  const [items, setItems] = useState(order?.order_items?.length ? order.order_items.map(({ id, ...r }) => r) : [blank()]);
  const [notes, setNotes] = useState(order?.notes || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!shopId && !order) supabase.from('shops').select('id,name,phone').order('name').then(({ data }) => setShops(data || []));
  }, [shopId, order]);

  const total = items.reduce((a, i) => a + (num(i.qty) || 0) * (num(i.price) || 0), 0);

  async function save() {
    if (!shop) return alert('Choose a shop.');
    const clean = items.filter((i) => i.part_no || i.name).map((i) => ({ part_no: i.part_no, name: i.name, description: i.description, qty: num(i.qty) ?? 1, price: num(i.price) ?? 0 }));
    if (!clean.length) return alert('Add at least one item with a part number or name.');
    setBusy(true);
    try {
      let id = order?.id;
      if (id) {
        const { error } = await supabase.from('orders').update({ notes }).eq('id', id);
        if (error) throw error;
        const d = await supabase.from('order_items').delete().eq('order_id', id);
        if (d.error) throw d.error;
      } else {
        const { data, error } = await supabase.from('orders').insert({ shop_id: shop, notes }).select('id').single();
        if (error) throw error;
        id = data.id;
      }
      const { error } = await supabase.from('order_items').insert(clean.map((i) => ({ ...i, order_id: id })));
      if (error) throw error;
      onSaved();
    } catch (e) { alert(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal title={order ? 'Edit order' : 'New order'} onClose={onClose}>
      <div className="stack">
        {!shopId && !order && (
          <Field label="Shop">
            <select value={shop} onChange={(e) => setShop(e.target.value)}>
              <option value="">Select a shop…</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name}{s.phone ? ` (${s.phone})` : ''}</option>)}
            </select>
          </Field>
        )}
        <ListEditor items={items} onChange={setItems} blank={blank} addLabel="item"
          render={(it, set) => <ItemFields it={it} set={set} priceKey="price" priceLabel="Our selling price (৳)" />} />
        <Field label="Notes"><textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="row between"><strong>Total</strong><strong className="amount">{money(total)}</strong></div>
        <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save order'}</button>
      </div>
    </Modal>
  );
}
