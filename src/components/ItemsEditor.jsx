import { useRef, useState } from 'react';
import { Field, YesNo } from './ui';
import SuggestBox, { renderPart } from './SuggestBox';
import PhotoPicker from './PhotoPicker';
import { searchCatalog, lookupExact, searchSuppliers, normCategory } from '../lib/catalog';
import { normPhone, num, money } from '../lib/util';

const TOP = ['Injector', 'Nozzle', 'Plunger', 'Delivery Valve', 'KIT', 'China Items', 'Others'];
const CHINA = ['Injector', 'Nozzle', 'Plunger', 'Delivery Valve', 'KIT', 'Others'];
const OTHER_TYPES = ['Injector', 'Nozzle', 'Plunger', 'Delivery Valve', 'KIT', 'Other'];
const KIT_USED = ['Injector', 'Nozzle', 'Delivery Valve', 'Plunger', 'Pump Body'];
const uid = () => Math.random().toString(36).slice(2, 10);

const blank = () => ({
  part_number: '', oem_number: '', stamping_number: '', brand: '', name: '', description: '', vehicle_models: '', related_part: '',
  kit_used_in: [], photo_path: '', buy_price: '', supplier_person: '', supplier_shop: '', supplier_phone: '',
  will_buy: false, asking_price: '', movement: '', monthly_sales: '', ref_photos: [], notes: '',
});

export const groupLabel = (g) => {
  const [origin, category, chosen] = g.split('|');
  return (origin === 'china' ? 'China ' : '') + (category === 'Others' ? `Others – ${chosen}` : category);
};
export function newItem({ origin = 'standard', category, chosen = '' }) {
  return { ...blank(), _k: uid(), _g: `${origin}|${category}|${category === 'Others' ? chosen : ''}`, origin, category, sub_type: category === 'Others' && chosen !== 'Other' ? chosen : '' };
}
export const dbToItem = (r) => ({
  ...blank(), _k: uid(), _catalog: true,
  _g: `${r.origin}|${r.category}|${r.category === 'Others' ? r.sub_type || 'Other' : ''}`,
  origin: r.origin, category: r.category, sub_type: r.sub_type || '',
  part_number: r.part_number || '', oem_number: r.oem_number || '', stamping_number: r.stamping_number || '', brand: r.brand || '',
  name: r.name || '', description: r.description || '', vehicle_models: r.vehicle_models || '', related_part: r.related_part || '',
  kit_used_in: r.kit_used_in || [], photo_path: r.photo_path || '', buy_price: r.buy_price ?? '',
  supplier_person: r.supplier_person || '', supplier_shop: r.supplier_shop || '', supplier_phone: r.supplier_phone || '',
  will_buy: r.will_buy, asking_price: r.asking_price ?? '', movement: r.movement || '', monthly_sales: r.monthly_sales ?? '',
  ref_photos: r.ref_photos || [], notes: r.notes || '',
});
export const hasContent = (it) => !!(it.part_number.trim() || it.oem_number.trim() || it.stamping_number.trim() || it.name.trim());
export const itemToDb = (it, shopId, workingType, position) => ({
  shop_id: shopId, working_type: workingType, origin: it.origin, category: it.category, sub_type: it.sub_type || null,
  part_number: it.part_number.trim() || null, oem_number: it.oem_number.trim() || null, stamping_number: it.stamping_number.trim() || null,
  brand: it.brand.trim() || null, name: it.name.trim() || null, description: it.description.trim() || null,
  vehicle_models: it.vehicle_models.trim() || null, related_part: it.related_part.trim() || null, kit_used_in: it.kit_used_in,
  photo_path: it.photo_path || null, buy_price: num(it.buy_price),
  supplier_person: it.supplier_person.trim() || null, supplier_shop: it.supplier_shop.trim() || null,
  supplier_phone: it.supplier_phone ? normPhone(it.supplier_phone) : null,
  will_buy: it.will_buy, asking_price: num(it.asking_price), movement: it.movement || null, monthly_sales: num(it.monthly_sales),
  ref_photos: it.ref_photos, notes: it.notes.trim() || null, position,
});
export const catalogCategory = (it) => (it.category === 'Others' ? normCategory(it.sub_type) : it.category);

const rowToPatch = (r) => ({
  part_number: r.part_number, oem_number: r.oem_number || '', stamping_number: r.stamping_number || '', brand: r.brand || '',
  name: r.name || '', description: r.description || '', vehicle_models: r.vehicle_models || '', related_part: r.related_part || '',
  kit_used_in: r.kit_used_in ? r.kit_used_in.split(',').map((x) => x.trim()).filter(Boolean) : [], _catalog: true, _list: r.price,
});
function fillEmpty(it, r) {
  const p = rowToPatch(r); const out = { ...it, _catalog: true, _list: r.price };
  ['oem_number', 'stamping_number', 'brand', 'name', 'description', 'vehicle_models', 'related_part'].forEach((k) => { if (!String(it[k] || '').trim()) out[k] = p[k]; });
  if (!it.kit_used_in.length) out.kit_used_in = p.kit_used_in;
  return out;
}

function AddMenu({ onAdd }) {
  const [lvl, setLvl] = useState(null); // null | top | china | types
  const [origin, setOrigin] = useState('standard');
  const choose = (name) => {
    if (lvl === 'top') {
      if (name === 'China Items') return setLvl('china');
      if (name === 'Others') { setOrigin('standard'); return setLvl('types'); }
      onAdd({ origin: 'standard', category: name }); return setLvl(null);
    }
    if (lvl === 'china') {
      if (name === 'Others') { setOrigin('china'); return setLvl('types'); }
      onAdd({ origin: 'china', category: name }); return setLvl(null);
    }
    onAdd({ origin, category: 'Others', chosen: name }); return setLvl(null);
  };
  if (!lvl) return <button type="button" className="btn primary" onClick={() => setLvl('top')}>+ Add item</button>;
  const list = lvl === 'top' ? TOP : lvl === 'china' ? CHINA : OTHER_TYPES;
  const title = lvl === 'top' ? 'What kind of item?' : lvl === 'china' ? 'China item: which kind?' : 'Others: which type?';
  return (
    <div className="card stack">
      <div className="row between"><strong>{title}</strong><button type="button" className="btn ghost" onClick={() => setLvl(null)}>Cancel</button></div>
      <div className="menu-grid">{list.map((n) => <button type="button" key={n} className="btn outline" onClick={() => choose(n)}>{n}{n === 'China Items' ? ' ›' : ''}</button>)}</div>
    </div>
  );
}

function ItemCard({ it, index, onChange, onRemove }) {
  const [open, setOpen] = useState(!it.part_number);
  const latest = useRef(it); latest.current = it;
  const set = (patch) => onChange({ ...latest.current, ...patch });
  const cat = it.category;
  const filter = catalogCategory(it);
  const search = (t) => searchCatalog(t, filter);
  const pick = (r) => set(rowToPatch(r));
  async function exact() {
    const pn = latest.current.part_number.trim();
    if (!pn || latest.current._catalog) return;
    const row = await lookupExact(pn);
    if (row) onChange(fillEmpty(latest.current, row));
  }
  const sugg = (key, label, extra) => (
    <Field label={label} box>
      <SuggestBox value={it[key]} onChange={(v) => set({ [key]: v, ...(key === 'part_number' ? { _catalog: false } : {}) })} search={search} onPick={pick} renderOption={renderPart} {...extra} />
    </Field>
  );
  const text = (key, label) => <Field label={label}><input value={it[key]} onChange={(e) => set({ [key]: e.target.value })} /></Field>;
  const [kitOther, setKitOther] = useState('');
  const toggleKit = (k) => set({ kit_used_in: it.kit_used_in.includes(k) ? it.kit_used_in.filter((x) => x !== k) : [...it.kit_used_in, k] });
  const customKit = it.kit_used_in.filter((k) => !KIT_USED.includes(k));

  return (
    <div className="card item">
      <div className="row between">
        <button type="button" className="linkbtn lefty" onClick={() => setOpen(!open)}>
          <strong>#{index} {it.part_number || 'New item'}</strong>
          <span className="muted"> {[it.brand, it.movement && `${it.movement} moving`, it.buy_price !== '' && `buys at ${money(it.buy_price)}`].filter(Boolean).join(' · ')}</span>
        </button>
        <button type="button" className="btn ghost danger" onClick={() => window.confirm('Remove this item?') && onRemove()}>Remove</button>
      </div>
      {open && (
        <div className="stack pad">
          {it._list != null && <div className="muted">Catalog price: {money(it._list)}</div>}
          <div className="grid2">
            {sugg('part_number', 'Part number', { onBlur: exact })}
            {sugg('oem_number', 'OEM number')}
            {(cat === 'Nozzle' || cat === 'Others') && sugg('stamping_number', 'Stamping number')}
            {text('brand', 'Brand')}
            {cat === 'Others' && text('sub_type', 'Type')}
            {cat === 'Others' && sugg('name', 'Name')}
            {cat === 'Others' && sugg('description', 'Description')}
            {cat === 'Plunger' && text('related_part', 'Delivery valve used in this plunger')}
            {cat === 'Delivery Valve' && text('related_part', 'Plunger used in this delivery valve')}
            {text('vehicle_models', 'Vehicle model where used')}
          </div>
          {cat === 'KIT' && (
            <div className="field"><span className="lbl">Kit used in (select one or more)</span>
              <div className="chips">
                {KIT_USED.map((k) => <button type="button" key={k} className={`tog ${it.kit_used_in.includes(k) ? 'on' : ''}`} onClick={() => toggleKit(k)}>{k}</button>)}
                {customKit.map((k) => <button type="button" key={k} className="tog on" onClick={() => toggleKit(k)}>{k} ×</button>)}
              </div>
              <div className="row gap"><input placeholder="Other (type manually)" value={kitOther} onChange={(e) => setKitOther(e.target.value)} />
                <button type="button" className="btn outline" onClick={() => { if (kitOther.trim()) { set({ kit_used_in: [...it.kit_used_in, kitOther.trim()] }); setKitOther(''); } }}>Add</button></div>
            </div>
          )}
          <PhotoPicker label={`${cat === 'Others' ? 'Item' : cat} photo (optional)`} paths={it.photo_path ? [it.photo_path] : []} onChange={(p) => set({ photo_path: p[0] || '' })} />
          <Field label="Price they buy at (৳)"><input type="number" inputMode="decimal" min="0" value={it.buy_price} onChange={(e) => set({ buy_price: e.target.value })} /></Field>

          <div className="field"><span className="lbl">Who they buy from (optional)</span>
            <div className="grid2">
              <Field label="Shop name (search or type)" box>
                <SuggestBox value={it.supplier_shop} onChange={(v) => set({ supplier_shop: v })} search={searchSuppliers} showAllOnFocus minChars={0}
                  onPick={(r) => set({ supplier_shop: r.shop_name || '', supplier_person: r.person_name || '', supplier_phone: r.phone || '' })}
                  renderOption={(r) => <><strong>{r.shop_name || r.person_name}</strong><span className="muted">{[r.person_name, r.phone].filter(Boolean).join(' · ')}</span></>} />
              </Field>
              {text('supplier_person', 'Person name')}
              <Field label="Contact number"><input type="tel" inputMode="tel" value={it.supplier_phone} onChange={(e) => set({ supplier_phone: e.target.value })} /></Field>
            </div>
          </div>

          <div className="row between"><span className="lbl">Will buy if our price is met?</span><YesNo value={it.will_buy} onChange={(v) => set({ will_buy: v })} /></div>
          <Field label="Their asking price (৳)"><input type="number" inputMode="decimal" min="0" value={it.asking_price} onChange={(e) => set({ asking_price: e.target.value })} /></Field>
          <div className="field"><span className="lbl">Movement</span>
            <div className="seg">
              <button type="button" className={it.movement === 'fast' ? 'on' : ''} onClick={() => set({ movement: it.movement === 'fast' ? '' : 'fast' })}>Fast moving</button>
              <button type="button" className={it.movement === 'slow' ? 'on' : ''} onClick={() => set({ movement: it.movement === 'slow' ? '' : 'slow' })}>Slow moving</button>
            </div>
          </div>
          <Field label="How many they sell per month"><input type="number" inputMode="decimal" min="0" value={it.monthly_sales} onChange={(e) => set({ monthly_sales: e.target.value })} /></Field>
          <PhotoPicker label="Reference photos (optional, add several)" multiple paths={it.ref_photos} onChange={(p) => set({ ref_photos: p })} />
          <Field label="Note"><textarea rows="2" value={it.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        </div>
      )}
    </div>
  );
}

export default function ItemsEditor({ items, onChange }) {
  const groups = [];
  items.forEach((it) => { let g = groups.find((x) => x.g === it._g); if (!g) { g = { g: it._g, list: [] }; groups.push(g); } g.list.push(it); });
  const addLike = (g) => { const [origin, category, chosen] = g.split('|'); onChange([...items, newItem({ origin, category, chosen })]); };
  return (
    <div className="stack">
      {!items.length && <p className="muted">Tap “Add item” to record what this shop deals in. You can add many items of every kind.</p>}
      {groups.map((g) => (
        <section key={g.g} className="stack">
          <h3 className="grouphead">{groupLabel(g.g)} <span className="chip">{g.list.length}</span></h3>
          {g.list.map((it, i) => (
            <ItemCard key={it._k} it={it} index={i + 1}
              onChange={(n) => onChange(items.map((x) => (x._k === it._k ? n : x)))}
              onRemove={() => onChange(items.filter((x) => x._k !== it._k))} />
          ))}
          <button type="button" className="btn outline" onClick={() => addLike(g.g)}>+ Add another {groupLabel(g.g)}</button>
        </section>
      ))}
      <AddMenu onAdd={(spec) => onChange([...items, newItem(spec)])} />
    </div>
  );
}
