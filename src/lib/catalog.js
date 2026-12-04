import * as XLSX from 'xlsx';
import { supabase } from './supabase';

export const normKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
// make a user string safe inside PostgREST ilike / or() filters
export const like = (s) => String(s || '').replace(/[\\%_]/g, (m) => '\\' + m).replace(/[,()"*]/g, ' ').trim();

const CAT = { injector: 'Injector', nozzle: 'Nozzle', nozzel: 'Nozzle', plunger: 'Plunger', deliveryvalve: 'Delivery Valve', dv: 'Delivery Valve', kit: 'KIT' };
export const normCategory = (c) => {
  const s = String(c || '').trim();
  return CAT[s.toLowerCase().replace(/[^a-z]/g, '')] || s || null;
};

// ---------- search ----------
function score(r, t, cat) {
  const k = normKey(t); const pk = r.part_key || '';
  let s = 0;
  if (pk === k) s += 100; else if (pk.startsWith(k)) s += 60; else if (pk.includes(k)) s += 40;
  if (normKey(r.oem_number) === k || normKey(r.stamping_number) === k) s += 50;
  if (cat) s += !r.category ? 0 : r.category === cat ? 10 : -5;
  return s;
}
export async function searchCatalog(text, category) {
  const t = String(text || '').trim();
  if (!t) return [];
  const words = t.toLowerCase().split(/\s+/).slice(0, 5);
  let q = supabase.from('catalog_parts').select('*').limit(40);
  if (words.length === 1) {
    const w = like(words[0]); const alt = like(words[0].replace(/[^a-z0-9]/g, ''));
    q = q.or(alt && alt !== w ? `search_text.ilike.%${w}%,search_text.ilike.%${alt}%` : `search_text.ilike.%${w}%`);
  } else words.forEach((w) => { q = q.ilike('search_text', `%${like(w)}%`); });
  const { data } = await q;
  return (data || []).map((r) => ({ r, s: score(r, t, category) })).sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.r);
}
export async function lookupExact(partNumber) {
  const { data } = await supabase.from('catalog_parts').select('*').eq('part_key', normKey(partNumber)).maybeSingle();
  return data || null;
}
export async function searchBenchNames(t) {
  const { data } = await supabase.from('bench_catalog').select('name,model').ilike('name', `%${like(t)}%`).order('name').limit(80);
  const seen = new Set();
  return (data || []).filter((r) => { const k = r.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 15);
}
export async function searchBenchModels(t, name) {
  let q = supabase.from('bench_catalog').select('name,model').not('model', 'is', null).ilike('model', `%${like(t)}%`).order('model').limit(40);
  if (name?.trim()) q = q.ilike('name', like(name));
  const { data } = await q;
  const seen = new Set();
  return (data || []).filter((r) => { const k = r.model.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 15);
}
export async function searchSuppliers(t) {
  const x = like(t);
  let q = supabase.from('suppliers').select('*').limit(15);
  q = x ? q.or(`shop_name.ilike.%${x}%,person_name.ilike.%${x}%,phone.ilike.%${x}%`) : q.order('shop_name');
  const { data } = await q;
  return data || [];
}

// ---------- merge helpers (RPCs; any signed-in user may ADD, never overwrite) ----------
export const mergeCatalog = (rows) => rows.length ? supabase.rpc('catalog_merge', { rows }) : Promise.resolve({});
export const mergeBenches = (rows) => rows.length ? supabase.rpc('bench_merge', { rows }) : Promise.resolve({});
export const mergeSuppliers = (rows) => rows.length ? supabase.rpc('supplier_merge', { rows }) : Promise.resolve({});

// ---------- spreadsheet parsing (bulk upload) ----------
export const CATALOG_ALIASES = {
  partnumber: 'part_number', partno: 'part_number', part: 'part_number',
  oemnumber: 'oem_number', oem: 'oem_number', oempartnumber: 'oem_number', oemno: 'oem_number',
  stampingnumber: 'stamping_number', stamping: 'stamping_number', stampingno: 'stamping_number',
  name: 'name', partname: 'name', description: 'description',
  usedvehiclemodelnumber: 'vehicle_models', usedvehiclemodel: 'vehicle_models', vehiclemodel: 'vehicle_models', vehiclemodels: 'vehicle_models', vehiclemodelnumber: 'vehicle_models', vehicle: 'vehicle_models',
  pumpmodel: 'pump_model', pump: 'pump_model', price: 'price',
  category: 'category', type: 'category', brand: 'brand',
  relatedpart: 'related_part', plungerdeliveryvalveused: 'related_part', deliveryvalveused: 'related_part', plungerused: 'related_part', dvused: 'related_part', deliveryvalve: 'related_part',
  kitusedin: 'kit_used_in', kitused: 'kit_used_in',
};
export const BENCH_ALIASES = { benchname: 'name', name: 'name', bench: 'name', model: 'model', modelnumber: 'model', benchmodel: 'model' };
export const SUPPLIER_ALIASES = { personname: 'person_name', person: 'person_name', name: 'person_name', ownername: 'person_name', shopname: 'shop_name', shop: 'shop_name', contactnumber: 'phone', contact: 'phone', phone: 'phone', mobile: 'phone', phonenumber: 'phone' };

export async function parseSheet(file, aliases) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
  const headers = raw.length ? Object.keys(raw[0]) : [];
  const map = {}; const unmapped = [];
  headers.forEach((h) => { const c = aliases[h.toLowerCase().replace(/[^a-z0-9]/g, '')]; if (c) map[h] = c; else unmapped.push(h); });
  const rows = raw.map((r) => { const o = {}; Object.entries(map).forEach(([h, c]) => { o[c] = String(r[h] ?? '').trim(); }); return o; });
  return { rows, columns: [...new Set(Object.values(map))], unmapped };
}

const toPrice = (v) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : null; };

export async function importCatalog(rows, columns, onProgress) {
  const byKey = new Map(); let skipped = 0;
  rows.forEach((r) => {
    const pn = String(r.part_number || '').trim();
    if (!pn) { skipped++; return; }
    byKey.set(normKey(pn), { ...(byKey.get(normKey(pn)) || {}), ...r, part_number: pn });
  });
  const cols = columns.filter((c) => c !== 'part_number');
  const list = [...byKey.entries()].map(([k, r]) => {
    const o = { part_number: r.part_number, part_key: k, source: 'upload' };
    cols.forEach((c) => { o[c] = c === 'price' ? toPrice(r[c]) : c === 'category' ? normCategory(r[c]) : (r[c] === '' || r[c] == null ? null : r[c]); });
    return o;
  });
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await supabase.from('catalog_parts').upsert(list.slice(i, i + 500), { onConflict: 'part_key' });
    if (error) throw error;
    onProgress?.(Math.min(list.length, i + 500), list.length);
  }
  return { imported: list.length, skipped };
}

export async function importMerge(fn, rows, onProgress) {
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await fn(rows.slice(i, i + 500));
    if (error) throw error;
    added += data || 0;
    onProgress?.(Math.min(rows.length, i + 500), rows.length);
  }
  return added;
}

export function downloadTemplate() {
  const head = ['Part Number', 'OEM Number', 'Stamping Number', 'Name', 'Description', 'Used Vehicle Model Number', 'Pump Model', 'Price', 'Category', 'Brand', 'Plunger / Delivery Valve Used', 'Kit Used In'];
  const ex = ['095000-5471', 'DLLA150P866', '', 'Nozzle', 'Common rail nozzle', 'Toyota Hilux 1KD', 'HP3', 1200, 'Nozzle', 'Denso', '', ''];
  const ws = XLSX.utils.aoa_to_sheet([head, ex]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, 'product-list-template.xlsx');
}
