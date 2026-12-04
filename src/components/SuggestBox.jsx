import { useEffect, useRef, useState } from 'react';

// Text input with a live suggestion list. Typing stays free-form (manual entry always works).
export default function SuggestBox({ value, onChange, search, onPick, renderOption, placeholder, minChars = 1, showAllOnFocus = false, onBlur, type = 'text', inputMode }) {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState([]);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const wrap = useRef(null);
  const searchRef = useRef(search);
  searchRef.current = search;

  useEffect(() => {
    if (!open) return undefined;
    const text = value || '';
    if (text.length < minChars && !showAllOnFocus) { setOpts([]); return undefined; }
    const id = ++seq.current;
    const h = setTimeout(async () => {
      setBusy(true);
      try { const r = await searchRef.current(text); if (id === seq.current) setOpts(r || []); } catch { if (id === seq.current) setOpts([]); }
      if (id === seq.current) setBusy(false);
    }, 250);
    return () => clearTimeout(h);
  }, [value, open, minChars, showAllOnFocus]);

  useEffect(() => {
    const away = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);

  return (
    <div className="suggest" ref={wrap}>
      <input type={type} inputMode={inputMode} value={value || ''} placeholder={placeholder} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={onBlur} />
      {open && (opts.length > 0 || busy) && (
        <ul className="suggest-list">
          {busy && !opts.length && <li className="muted pad-sm">Searching…</li>}
          {opts.map((o, i) => (
            <li key={i}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(o); setOpen(false); }}>{renderOption(o)}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const renderPart = (r) => (
  <>
    <strong>{r.part_number}</strong>
    <span className="muted">{[r.oem_number && `OEM ${r.oem_number}`, r.stamping_number && `Stamp ${r.stamping_number}`, r.name, r.brand].filter(Boolean).join(' · ')}</span>
  </>
);
