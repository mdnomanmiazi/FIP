import { useEffect } from 'react';
import { telHref, waHref, money } from '../lib/util';
import { searchCatalog } from '../lib/catalog';
import SuggestBox, { renderPart } from './SuggestBox';

export function Field({ label, hint, error, children, box }) {
  const Tag = box ? 'div' : 'label';
  return (
    <Tag className="field">
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
      {error && <span className="err">{error}</span>}
    </Tag>
  );
}

export function YesNo({ value, onChange }) {
  return (
    <div className="seg" role="group">
      <button type="button" className={value ? 'on' : ''} onClick={() => onChange(true)}>Yes</button>
      <button type="button" className={!value ? 'on' : ''} onClick={() => onChange(false)}>No</button>
    </div>
  );
}

export function StatusChip({ status }) {
  return <span className={`chip s-${String(status).toLowerCase()}`}>{status}</span>;
}

export function PhoneLinks({ phone, whatsapp }) {
  if (!phone && !whatsapp) return null;
  return (
    <span className="phones">
      {phone && <a className="pill" href={telHref(phone)}>Call {phone}</a>}
      {(whatsapp || phone) && <a className="pill wa" href={waHref(whatsapp || phone)} target="_blank" rel="noreferrer">WhatsApp</a>}
    </span>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head"><h2>{title}</h2><button className="btn ghost" onClick={onClose}>Close</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

// Repeatable list with "+ Add" button
export function ListEditor({ items, onChange, blank, addLabel, render }) {
  const upd = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, ...(typeof k === 'object' ? k : { [k]: v }) } : it)));
  return (
    <div className="stack">
      {items.map((it, i) => (
        <div className="card sub" key={i}>
          {render(it, (k, v) => upd(i, k, v), i)}
          <button type="button" className="btn ghost danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn outline" onClick={() => onChange([...items, blank()])}>+ Add {addLabel}</button>
    </div>
  );
}

// part no / name / description / qty / price, with catalog auto-suggest (never fills the price)
export function ItemFields({ it, set, priceKey, priceLabel }) {
  const pick = (r) => set({ part_no: r.part_number, name: r.name || '', description: r.description || '', _list: r.price });
  const box = (key, label) => (
    <Field label={label} box>
      <SuggestBox value={it[key] || ''} onChange={(v) => set(key, v)} search={(t) => searchCatalog(t)} onPick={pick} renderOption={renderPart} />
    </Field>
  );
  return (
    <div className="grid2">
      {box('part_no', 'Part number')}
      {box('name', 'Name')}
      {box('description', 'Description')}
      <Field label="Qty"><input type="number" inputMode="decimal" min="0" value={it.qty ?? ''} onChange={(e) => set('qty', e.target.value)} /></Field>
      <Field label={priceLabel} hint={it._list != null ? `List price in catalog: ${money(it._list)}` : undefined}>
        <input type="number" inputMode="decimal" min="0" value={it[priceKey] ?? ''} onChange={(e) => set(priceKey, e.target.value)} />
      </Field>
    </div>
  );
}
