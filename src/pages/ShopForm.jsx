import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { BD, DIVISIONS } from '../lib/geo';
import { num, normPhone, validPhone, toLocalInput } from '../lib/util';
import { searchBenchNames, searchBenchModels, mergeCatalog, mergeBenches, mergeSuppliers } from '../lib/catalog';
import { Field, YesNo, ListEditor, ItemFields } from '../components/ui';
import SuggestBox from '../components/SuggestBox';
import PhotoPicker from '../components/PhotoPicker';
import MapPicker from '../components/MapPicker';
import ItemsEditor, { dbToItem, itemToDb, hasContent, catalogCategory } from '../components/ItemsEditor';

const STEPS = ['Basics', 'Equipment', 'Diesel items', 'Other work', 'Required parts', 'Orders'];
const DRAFT_KEY = 'shopform:v2:new';
const blankPart = () => ({ part_no: '', name: '', description: '', qty: 1, target_price: '' });
const blankOrder = () => ({ part_no: '', name: '', description: '', qty: 1, price: '' });

const initial = () => ({
  form: { name: '', owner_name: '', phone: '', whatsapp: '', lat: null, lng: null, address: '', division: '', district: '', upazila: '', visited_at: toLocalInput(), photo_path: '', works_other: false, other_type: 'Generator', other_type_text: '' },
  benches: [], vehicles: [], diesel: [], other: [], parts: [], instant: [],
});

export default function ShopForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const [s, setS] = useState(initial);
  const [step, setStep] = useState(0);
  const [errs, setErrs] = useState({});
  const [dup, setDup] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);
  const [geoMsg, setGeoMsg] = useState('');
  const [restored, setRestored] = useState(false);
  const loaded = useRef(false);

  const { form } = s;
  const setForm = (k, v) => setS((p) => ({ ...p, form: { ...p.form, [k]: v } }));
  const setPart = (k, v) => setS((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (editing) return;
    try { const raw = localStorage.getItem(DRAFT_KEY); if (raw) { setS(JSON.parse(raw)); setRestored(true); } } catch { /* ignore */ }
    loaded.current = true;
  }, [editing]);
  useEffect(() => {
    if (!editing && loaded.current) try { localStorage.setItem(DRAFT_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }, [s, editing]);

  useEffect(() => {
    if (!editing) return;
    (async () => {
      const [sh, b, v, p, r] = await Promise.all([
        supabase.from('shops').select('*').eq('id', id).single(),
        supabase.from('test_benches').select('*').eq('shop_id', id),
        supabase.from('shop_vehicles').select('*').eq('shop_id', id),
        supabase.from('shop_items').select('*').eq('shop_id', id).order('position'),
        supabase.from('required_parts').select('*').eq('shop_id', id),
      ]);
      if (sh.error) { alert(sh.error.message); return nav('/shops'); }
      const x = sh.data;
      setS({
        form: { ...initial().form, ...x, visited_at: toLocalInput(x.visited_at), other_type: x.other_type || 'Generator', other_type_text: x.other_type_text || '', phone: x.phone || '', whatsapp: x.whatsapp || '' },
        benches: b.data || [], vehicles: v.data || [],
        diesel: (p.data || []).filter((i) => i.working_type === 'diesel').map(dbToItem),
        other: (p.data || []).filter((i) => i.working_type === 'other').map(dbToItem),
        parts: r.data || [], instant: [],
      });
      setLoading(false);
    })();
  }, [id, editing, nav]);

  async function findDup() {
    if (!validPhone(form.phone)) { setDup(null); return null; }
    let q = supabase.from('shops').select('id,name,owner_name').eq('phone', normPhone(form.phone));
    if (editing) q = q.neq('id', id);
    const { data } = await q.limit(1);
    const d = data?.[0] || null;
    setDup(d);
    return d;
  }

  function pickLocation() {
    if (!navigator.geolocation) return setGeoMsg('This browser does not support GPS.');
    setGeoMsg('Getting location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setForm('lat', pos.coords.latitude); setForm('lng', pos.coords.longitude); setGeoMsg(`Accuracy about ${Math.round(pos.coords.accuracy)} m. Drag the pin to adjust.`); },
      (e) => setGeoMsg(e.code === 1 ? 'Location permission was denied. Allow it in your browser settings.' : 'Could not get your location. Try again outdoors.'),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function validate(draft) {
    const e = {};
    if (!form.name.trim()) e.name = 'Shop name is required.';
    if (!draft && !form.phone) e.phone = 'Contact number is required: it is the unique ID of the shop.';
    else if (form.phone && !validPhone(form.phone)) e.phone = 'Use a Bangladesh mobile number, e.g. 01712345678.';
    if (form.whatsapp && !validPhone(form.whatsapp)) e.whatsapp = 'Use a Bangladesh mobile number, e.g. 01712345678.';
    setErrs(e);
    if (Object.keys(e).length) { setStep(0); return false; }
    return true;
  }

  async function save(draft) {
    if (!validate(draft)) return;
    setBusy(true);
    try {
      if (await findDup()) { setStep(0); setBusy(false); return alert('This contact number already belongs to another shop. Open that shop instead of creating a new one.'); }
      const payload = {
        name: form.name.trim(), owner_name: form.owner_name || null, phone: form.phone ? normPhone(form.phone) : null,
        whatsapp: form.whatsapp ? normPhone(form.whatsapp) : null, lat: num(form.lat), lng: num(form.lng), address: form.address || null,
        division: form.division || null, district: form.district || null, upazila: form.upazila || null,
        visited_at: new Date(form.visited_at).toISOString(), photo_path: form.photo_path || null,
        works_other: form.works_other, other_type: form.works_other ? form.other_type : null,
        other_type_text: form.works_other && form.other_type === 'Other' ? form.other_type_text : null,
        status: draft ? 'draft' : 'complete',
      };
      let shopId = id;
      if (editing) {
        const { error } = await supabase.from('shops').update(payload).eq('id', id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('shops').insert(payload).select('id').single();
        if (error) throw error;
        shopId = data.id;
      }
      for (const t of ['test_benches', 'shop_vehicles', 'shop_items', 'required_parts']) {
        const { error } = await supabase.from(t).delete().eq('shop_id', shopId);
        if (error) throw error;
      }
      const ins = async (t, rows) => { if (rows.length) { const { error } = await supabase.from(t).insert(rows); if (error) throw error; } };
      const benches = s.benches.filter((b) => (b.name || '').trim());
      await ins('test_benches', benches.map((b) => ({ shop_id: shopId, name: b.name.trim(), model: (b.model || '').trim() || null })));
      await ins('shop_vehicles', s.vehicles.filter((v) => v.vehicle_type || v.model_no).map((v) => ({ shop_id: shopId, vehicle_type: v.vehicle_type, model_no: v.model_no })));
      const diesel = s.diesel.filter(hasContent);
      const other = form.works_other ? s.other.filter(hasContent) : [];
      await ins('shop_items', [...diesel.map((it, i) => itemToDb(it, shopId, 'diesel', i)), ...other.map((it, i) => itemToDb(it, shopId, 'other', i))]);
      const parts = s.parts.filter((p) => p.part_no || p.name);
      await ins('required_parts', parts.map((p) => ({ shop_id: shopId, part_no: p.part_no, name: p.name, description: p.description, qty: num(p.qty) ?? 1, target_price: num(p.target_price) })));

      const items = s.instant.filter((i) => i.part_no || i.name);
      if (items.length) {
        const { data: o, error } = await supabase.from('orders').insert({ shop_id: shopId }).select('id').single();
        if (error) throw error;
        await ins('order_items', items.map((i) => ({ order_id: o.id, part_no: i.part_no, name: i.name, description: i.description, qty: num(i.qty) ?? 1, price: num(i.price) ?? 0 })));
      }

      // grow the shared lists: new part numbers, benches and retailers typed by hand are remembered
      const allItems = [...diesel, ...other];
      const catRows = [
        ...allItems.map((it) => ({ part_number: it.part_number, oem_number: it.oem_number, stamping_number: it.stamping_number, name: it.name, description: it.description, vehicle_models: it.vehicle_models, brand: it.brand, related_part: it.related_part, kit_used_in: it.kit_used_in.join(', '), category: catalogCategory(it) })),
        ...parts.map((p) => ({ part_number: p.part_no, name: p.name, description: p.description })),
        ...items.map((p) => ({ part_number: p.part_no, name: p.name, description: p.description })),
      ].filter((r) => (r.part_number || '').trim());
      const supRows = allItems.filter((it) => it.supplier_shop.trim() || it.supplier_person.trim()).map((it) => ({ person_name: it.supplier_person, shop_name: it.supplier_shop, phone: it.supplier_phone ? normPhone(it.supplier_phone) : '' }));
      const results = await Promise.all([mergeCatalog(catRows), mergeBenches(benches), mergeSuppliers(supRows)]);
      const bad = results.find((r) => r?.error);
      if (!editing) localStorage.removeItem(DRAFT_KEY);
      if (bad) alert(`Shop saved, but updating the shared lists failed: ${bad.error.message}`);
      nav(`/shops/${shopId}`);
    } catch (e) {
      alert(e.code === '23505' ? 'This contact number already belongs to another shop.' : e.message);
      if (e.code === '23505') { setStep(0); findDup(); }
    } finally { setBusy(false); }
  }

  if (loading) return <p className="muted">Loading…</p>;
  const pct = Math.round(((step + 1) / STEPS.length) * 100);
  const hasPin = form.lat != null && form.lng != null;

  return (
    <div className="stack form-page">
      <div className="row between"><h1>{editing ? 'Edit shop' : 'New shop visit'}</h1><Link to={editing ? `/shops/${id}` : '/shops'} className="btn ghost">Cancel</Link></div>
      {restored && <div className="card note">Restored your unsaved draft from this phone. <button className="linkbtn" onClick={() => { localStorage.removeItem(DRAFT_KEY); setS(initial()); setRestored(false); }}>Start fresh</button></div>}
      <div className="progress" aria-label={`Step ${step + 1} of ${STEPS.length}`}><div style={{ width: `${pct}%` }} /></div>
      <div className="steps">{STEPS.map((n, i) => <button key={n} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => setStep(i)}>{n}</button>)}</div>

      {step === 0 && (
        <div className="stack">
          <Field label="Contact number * (unique ID of the shop)" error={errs.phone}>
            <input type="tel" inputMode="tel" value={form.phone} onChange={(e) => { setForm('phone', e.target.value); setDup(null); }} onBlur={findDup} placeholder="01XXXXXXXXX" />
          </Field>
          {dup && (
            <div className="card dup">
              <strong>This number is already registered.</strong>
              <div>Shop: <b>{dup.name}</b>{dup.owner_name ? <> · Owner: <b>{dup.owner_name}</b></> : null}</div>
              <div className="muted">One number = one shop, so a second record can’t be created. Spelling of shop names can differ, the number is what counts.</div>
              <div className="row gap wrap"><Link className="btn outline" to={`/shops/${dup.id}`}>View that shop</Link><Link className="btn primary" to={`/shops/${dup.id}/edit`}>Edit that shop</Link></div>
            </div>
          )}
          <Field label="Shop name *" error={errs.name}><input value={form.name} onChange={(e) => setForm('name', e.target.value)} /></Field>
          <div className="grid2">
            <Field label="Owner name"><input value={form.owner_name} onChange={(e) => setForm('owner_name', e.target.value)} /></Field>
            <Field label="WhatsApp number" error={errs.whatsapp}><input type="tel" inputMode="tel" value={form.whatsapp} onChange={(e) => setForm('whatsapp', e.target.value)} /></Field>
          </div>
          <div className="card stack">
            <div className="row between wrap gap"><strong>Location</strong><button type="button" className="btn outline" onClick={pickLocation}>Pick my location</button></div>
            {geoMsg && <p className="muted">{geoMsg}</p>}
            <MapPicker lat={hasPin ? Number(form.lat) : null} lng={hasPin ? Number(form.lng) : null} onChange={(la, ln) => { setForm('lat', la); setForm('lng', ln); }} />
            <p className="muted">{hasPin ? `Pin at ${Number(form.lat).toFixed(5)}, ${Number(form.lng).toFixed(5)}` : 'No pin yet. Tap “Pick my location” or tap the map.'}</p>
          </div>
          <Field label="Address"><textarea rows="2" value={form.address} onChange={(e) => setForm('address', e.target.value)} /></Field>
          <div className="grid2">
            <Field label="Division"><select value={form.division} onChange={(e) => { setForm('division', e.target.value); setForm('district', ''); }}><option value="">Select…</option>{DIVISIONS.map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field label="District"><select value={form.district} disabled={!form.division} onChange={(e) => setForm('district', e.target.value)}><option value="">Select…</option>{(BD[form.division] || []).map((d) => <option key={d}>{d}</option>)}</select></Field>
            <Field label="Upazila (optional)"><input value={form.upazila} onChange={(e) => setForm('upazila', e.target.value)} /></Field>
            <Field label="Visit date / time"><input type="datetime-local" value={form.visited_at} onChange={(e) => setForm('visited_at', e.target.value)} /></Field>
          </div>
          <div className="card"><PhotoPicker label="Shop photo (optional)" paths={form.photo_path ? [form.photo_path] : []} onChange={(p) => setForm('photo_path', p[0] || '')} /></div>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <h3>Diesel fuel injection pump test benches</h3>
          <p className="muted">Search the bench list, or just type a new one: it is saved for next time.</p>
          <ListEditor items={s.benches} onChange={(v) => setPart('benches', v)} blank={() => ({ name: '', model: '' })} addLabel="test bench"
            render={(it, set) => (
              <div className="grid2">
                <Field label="Bench name" box>
                  <SuggestBox value={it.name || ''} onChange={(v) => set('name', v)} search={searchBenchNames} showAllOnFocus minChars={0}
                    onPick={(r) => set({ name: r.name })} renderOption={(r) => <strong>{r.name}</strong>} />
                </Field>
                <Field label="Model number" box>
                  <SuggestBox value={it.model || ''} onChange={(v) => set('model', v)} search={(t) => searchBenchModels(t, it.name)} showAllOnFocus minChars={0}
                    onPick={(r) => set(it.name ? { model: r.model } : { model: r.model, name: r.name })}
                    renderOption={(r) => <><strong>{r.model}</strong>{!it.name && <span className="muted">{r.name}</span>}</>} />
                </Field>
              </div>
            )} />
          <h3>Vehicles served</h3>
          <ListEditor items={s.vehicles} onChange={(v) => setPart('vehicles', v)} blank={() => ({ vehicle_type: '', model_no: '' })} addLabel="vehicle"
            render={(it, set) => <div className="grid2"><Field label="Vehicle type"><input value={it.vehicle_type || ''} onChange={(e) => set('vehicle_type', e.target.value)} /></Field><Field label="Model number"><input value={it.model_no || ''} onChange={(e) => set('model_no', e.target.value)} /></Field></div>} />
        </div>
      )}

      {step === 2 && <div className="stack"><h2>Diesel pump work: items</h2><ItemsEditor items={s.diesel} onChange={(v) => setPart('diesel', v)} /></div>}

      {step === 3 && (
        <div className="stack">
          <div className="card row between"><span className="lbl">Do they also work on other types?</span><YesNo value={form.works_other} onChange={(v) => setForm('works_other', v)} /></div>
          {form.works_other && (
            <>
              <div className="grid2">
                <Field label="Type"><select value={form.other_type} onChange={(e) => setForm('other_type', e.target.value)}><option>Generator</option><option>Other</option></select></Field>
                {form.other_type === 'Other' && <Field label="Which type?"><input value={form.other_type_text} onChange={(e) => setForm('other_type_text', e.target.value)} /></Field>}
              </div>
              <ItemsEditor items={s.other} onChange={(v) => setPart('other', v)} />
            </>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="stack"><h3>Specific parts the shop needs</h3>
          <p className="muted">Type a part number, OEM number, stamping number, name or description to pick from the parts list.</p>
          <ListEditor items={s.parts} onChange={(v) => setPart('parts', v)} blank={blankPart} addLabel="part"
            render={(it, set) => <ItemFields it={it} set={set} priceKey="target_price" priceLabel="Their target price (৳)" />} /></div>
      )}

      {step === 5 && (
        <div className="stack"><h3>Instant orders taken now</h3>
          <p className="muted">Saving creates a Pending order for this shop in the Orders module.</p>
          <ListEditor items={s.instant} onChange={(v) => setPart('instant', v)} blank={blankOrder} addLabel="order item"
            render={(it, set) => <ItemFields it={it} set={set} priceKey="price" priceLabel="Our selling price (৳)" />} /></div>
      )}

      <div className="actionbar">
        <button className="btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <button className="btn outline" disabled={busy} onClick={() => save(true)}>Save draft</button>
        {step < STEPS.length - 1
          ? <button className="btn primary" onClick={() => setStep(step + 1)}>Next</button>
          : <button className="btn primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save shop'}</button>}
      </div>
    </div>
  );
}
