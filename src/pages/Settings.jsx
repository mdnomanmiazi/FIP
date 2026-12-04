import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import {
  like, parseSheet, importCatalog, importMerge, downloadTemplate, mergeBenches, mergeSuppliers,
  CATALOG_ALIASES, BENCH_ALIASES, SUPPLIER_ALIASES, normCategory, normKey,
} from '../lib/catalog';
import { normPhone } from '../lib/util';
import { Field, Modal } from '../components/ui';

const PAGE = 30;
const CATALOG_COLS = [
  ['part_number', 'Part number'], ['oem_number', 'OEM number'], ['stamping_number', 'Stamping number'], ['name', 'Name'], ['description', 'Description'],
  ['vehicle_models', 'Used vehicle model number'], ['pump_model', 'Pump model'], ['price', 'Price'], ['category', 'Category'], ['brand', 'Brand'],
  ['related_part', 'Plunger / Delivery valve used'], ['kit_used_in', 'Kit used in'],
];

// file picker -> preview -> import
function Uploader({ aliases, required, onImport, extraHelp, templateButton }) {
  const [parsed, setParsed] = useState(null);
  const [prog, setProg] = useState(null);
  const [msg, setMsg] = useState('');
  async function choose(f) {
    setMsg(''); setParsed(null);
    if (!f) return;
    try { const p = await parseSheet(f, aliases); setParsed({ ...p, name: f.name }); } catch (e) { setMsg(`Could not read the file: ${e.message}`); }
  }
  async function run() {
    setMsg(''); setProg([0, parsed.rows.length]);
    try { const m = await onImport(parsed, (a, b) => setProg([a, b])); setMsg(m); setParsed(null); } catch (e) { setMsg(`Import failed: ${e.message}`); }
    setProg(null);
  }
  const missing = parsed && !parsed.columns.includes(required);
  return (
    <div className="card stack">
      <div className="row between wrap gap"><strong>Bulk upload (Excel or CSV)</strong>{templateButton}</div>
      {extraHelp && <p className="muted">{extraHelp}</p>}
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => choose(e.target.files?.[0])} />
      {parsed && (
        <div className="stack">
          <div><strong>{parsed.name}</strong>: {parsed.rows.length} rows. Columns recognised: {parsed.columns.join(', ') || 'none'}.</div>
          {parsed.unmapped.length > 0 && <div className="muted">Ignored columns: {parsed.unmapped.join(', ')}</div>}
          {missing ? <p className="err">A “{required.replace('_', ' ')}” column is required.</p> : <button className="btn primary" disabled={!!prog} onClick={run}>{prog ? `Importing ${prog[0]} / ${prog[1]}…` : `Import ${parsed.rows.length} rows`}</button>}
        </div>
      )}
      {prog && <div className="progress"><div style={{ width: `${(prog[0] / Math.max(1, prog[1])) * 100}%` }} /></div>}
      {msg && <p className={msg.startsWith('Import failed') || msg.startsWith('Could not') ? 'err' : 'ok'}>{msg}</p>}
    </div>
  );
}

function ProductsTab() {
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [edit, setEdit] = useState(null);

  const load = useCallback(async () => {
    let query = supabase.from('catalog_parts').select('*', { count: 'exact' }).order('part_number').range(0, limit - 1);
    const x = like(q).toLowerCase();
    if (x) query = query.ilike('search_text', `%${x}%`);
    const { data, count, error } = await query;
    if (error) alert(error.message);
    setRows(data || []); setTotal(count || 0);
  }, [q, limit]);
  useEffect(() => { const h = setTimeout(load, 250); return () => clearTimeout(h); }, [load]);

  async function save() {
    const e = edit;
    if (!e.part_number?.trim()) return alert('Part number is required.');
    const row = {};
    CATALOG_COLS.forEach(([k]) => { row[k] = e[k] === '' || e[k] == null ? null : e[k]; });
    row.part_number = e.part_number.trim(); row.part_key = normKey(row.part_number);
    row.price = row.price == null ? null : Number(row.price);
    row.category = normCategory(row.category);
    const { error } = e.id ? await supabase.from('catalog_parts').update(row).eq('id', e.id) : await supabase.from('catalog_parts').insert({ ...row, source: 'manual' });
    if (error) return alert(error.code === '23505' ? 'That part number already exists.' : error.message);
    setEdit(null); load();
  }
  async function remove() {
    if (!window.confirm(`Delete ${edit.part_number} from the product list?`)) return;
    const { error } = await supabase.from('catalog_parts').delete().eq('id', edit.id);
    if (error) return alert(error.message);
    setEdit(null); load();
  }

  return (
    <div className="stack">
      <Uploader aliases={CATALOG_ALIASES} required="part_number"
        templateButton={<button className="btn outline" onClick={downloadTemplate}>Download template</button>}
        extraHelp="Columns: Part Number, OEM Number, Stamping Number, Name, Description, Used Vehicle Model Number, Pump Model, Price. Optional extras: Category, Brand, Plunger / Delivery Valve Used, Kit Used In. Re-uploading updates existing part numbers with the columns in your file (blank cells in an included column clear that field)."
        onImport={async (p, prog) => {
          const r = await importCatalog(p.rows, p.columns, prog);
          load();
          return `Done: ${r.imported} part numbers saved${r.skipped ? `, ${r.skipped} rows skipped (no part number)` : ''}.`;
        }} />
      <div className="row between wrap gap"><h3>Product list <span className="muted">({total})</span></h3><button className="btn primary" onClick={() => setEdit({})}>+ Add product</button></div>
      <input type="search" placeholder="Search part, OEM, stamping, name, description" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
      {rows.map((r) => (
        <button key={r.id} className="card shop rowbtn" onClick={() => setEdit({ ...r })}>
          <strong>{r.part_number}</strong>
          <span className="muted">{[r.oem_number && `OEM ${r.oem_number}`, r.stamping_number && `Stamp ${r.stamping_number}`, r.name, r.brand, r.category].filter(Boolean).join(' · ')}</span>
          <span className="muted">{[r.vehicle_models, r.pump_model, r.price != null && `৳${r.price}`].filter(Boolean).join(' · ')} {r.source === 'manual' && <span className="chip s-off">added in field</span>}</span>
        </button>
      ))}
      {rows.length < total && <button className="btn outline" onClick={() => setLimit(limit + PAGE)}>Load more</button>}
      {edit && (
        <Modal title={edit.id ? 'Edit product' : 'Add product'} onClose={() => setEdit(null)}>
          <div className="stack">
            <div className="grid2">
              {CATALOG_COLS.map(([k, l]) => (
                <Field key={k} label={l}>
                  <input type={k === 'price' ? 'number' : 'text'} value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
                </Field>
              ))}
            </div>
            <button className="btn primary" onClick={save}>Save</button>
            {edit.id && <button className="btn danger" onClick={remove}>Delete product</button>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function SimpleList({ table, cols, aliases, required, mergeFn, label, makeRow, templateHeaders }) {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [f, setF] = useState({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from(table).select('*').order(cols[0][0]).range(0, 4999);
    if (error) alert(error.message);
    setRows(data || []);
  }, [table, cols]);
  useEffect(() => { load(); }, [load]);

  const shown = rows.filter((r) => !q.trim() || cols.some(([k]) => String(r[k] || '').toLowerCase().includes(q.trim().toLowerCase())));
  async function add(e) {
    e.preventDefault();
    const { error } = await mergeFn([makeRow(f)]);
    if (error) return alert(error.message);
    setF({}); load();
  }
  async function del(r) {
    if (!window.confirm('Delete this entry?')) return;
    const { error } = await supabase.from(table).delete().eq('id', r.id);
    if (error) return alert(error.message);
    load();
  }
  return (
    <div className="stack">
      <Uploader aliases={aliases} required={required}
        extraHelp={`Columns: ${templateHeaders}. Existing entries are never duplicated.`}
        onImport={async (p, prog) => {
          const added = await importMerge(mergeFn, p.rows.map(makeRow), prog);
          load();
          return `Done: ${added} new ${label} added (${p.rows.length - added} already existed or were empty).`;
        }} />
      <form className="card stack" onSubmit={add}>
        <strong>Add one {label}</strong>
        <div className="grid2">{cols.map(([k, l]) => <Field key={k} label={l}><input value={f[k] || ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}</div>
        <button className="btn primary">Add</button>
      </form>
      <input type="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="muted">{shown.length} of {rows.length}</div>
      {shown.map((r) => (
        <div className="card row between" key={r.id}>
          <div>{cols.map(([k]) => r[k]).filter(Boolean).join(' · ')}</div>
          <button className="btn ghost danger" onClick={() => del(r)}>Delete</button>
        </div>
      ))}
    </div>
  );
}

export default function Settings() {
  const { isAdmin, loading } = useAuth();
  const [tab, setTab] = useState('products');
  if (loading) return null;
  if (!isAdmin) return <Navigate to="/" replace />;
  return (
    <div className="stack">
      <h1>Settings</h1>
      <div className="tabs three">
        <button className={tab === 'products' ? 'on' : ''} onClick={() => setTab('products')}>Product list</button>
        <button className={tab === 'benches' ? 'on' : ''} onClick={() => setTab('benches')}>Test benches</button>
        <button className={tab === 'suppliers' ? 'on' : ''} onClick={() => setTab('suppliers')}>Retailers</button>
      </div>
      {tab === 'products' && <ProductsTab />}
      {tab === 'benches' && (
        <SimpleList table="bench_catalog" cols={[['name', 'Bench name'], ['model', 'Model number']]} aliases={BENCH_ALIASES} required="name"
          mergeFn={mergeBenches} label="benches" templateHeaders="Bench Name, Model" makeRow={(r) => ({ name: r.name, model: r.model })} />
      )}
      {tab === 'suppliers' && (
        <SimpleList table="suppliers" cols={[['shop_name', 'Shop name'], ['person_name', 'Person name'], ['phone', 'Contact number']]} aliases={SUPPLIER_ALIASES} required="shop_name"
          mergeFn={mergeSuppliers} label="retailers" templateHeaders="Shop Name, Person Name, Contact Number"
          makeRow={(r) => ({ shop_name: r.shop_name, person_name: r.person_name, phone: r.phone ? normPhone(r.phone) : '' })} />
      )}
    </div>
  );
}
