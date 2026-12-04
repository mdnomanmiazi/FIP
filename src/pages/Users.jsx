import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { Field } from '../components/ui';
import { fmtDate } from '../lib/util';

async function call(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* ignore */ } throw new Error(m); }
  if (data?.error) throw new Error(data.error);
  return data;
}

export default function Users() {
  const { isAdmin, loading, session } = useAuth();
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({ full_name: '', email: '', password: '', role: 'agent' });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => call({ action: 'list' }).then((d) => setUsers(d.users)).catch((e) => alert(e.message)), []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);
  if (loading) return null;
  if (!isAdmin) return <Navigate to="/" replace />;

  async function add(e) {
    e.preventDefault(); setBusy(true);
    try { await call({ action: 'create', ...f }); setF({ full_name: '', email: '', password: '', role: 'agent' }); await load(); } catch (x) { alert(x.message); }
    setBusy(false);
  }
  async function remove(u) {
    if (!window.confirm(`Remove ${u.email}? They will lose access immediately.`)) return;
    try { await call({ action: 'delete', id: u.id }); await load(); } catch (x) { alert(x.message); }
  }
  return (
    <div className="stack">
      <h1>Users</h1>
      <form className="card stack" onSubmit={add}>
        <h3>Add a field agent</h3>
        <div className="grid2">
          <Field label="Full name"><input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
          <Field label="Email"><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Temporary password" hint="At least 8 characters"><input type="text" minLength={8} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <Field label="Role"><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="agent">Field agent</option><option value="admin">Admin</option></select></Field>
        </div>
        <button className="btn primary" disabled={busy}>{busy ? 'Adding…' : 'Add user'}</button>
      </form>
      {users.map((u) => (
        <div className="card row between" key={u.id}>
          <div><strong>{u.full_name || u.email}</strong><div className="muted">{u.email} · {u.role} · added {fmtDate(u.created_at)}</div></div>
          {u.id !== session.user.id && <button className="btn danger" onClick={() => remove(u)}>Remove</button>}
        </div>
      ))}
    </div>
  );
}
