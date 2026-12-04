import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { signedUrl, uploadPhoto } from '../lib/photos';

export function SignedImg({ path, className = 'thumb' }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let on = true; signedUrl(path).then((u) => on && setUrl(u)); return () => { on = false; }; }, [path]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img className={className} src={url} alt="" /></a> : <div className={`${className} ph`} />;
}

export default function PhotoPicker({ label, paths, onChange, multiple = false }) {
  const { session } = useAuth();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);

  async function pick(files) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const added = [];
      for (const f of Array.from(files)) added.push(await uploadPhoto(f, session.user.id));
      onChange(multiple ? [...paths, ...added] : [added[added.length - 1]]);
    } catch (e) { alert(e.message); }
    setBusy(false);
    if (ref.current) ref.current.value = '';
  }
  return (
    <div className="field">
      <span className="lbl">{label}</span>
      <div className="thumbs">
        {paths.map((p) => (
          <div className="thumb-wrap" key={p}>
            <SignedImg path={p} />
            <button type="button" className="x" aria-label="Remove photo" onClick={() => onChange(paths.filter((x) => x !== p))}>×</button>
          </div>
        ))}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple={multiple} disabled={busy} onChange={(e) => pick(e.target.files)} />
      {busy && <span className="hint">Uploading…</span>}
    </div>
  );
}
