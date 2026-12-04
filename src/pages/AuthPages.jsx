import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { Field } from '../components/ui';
import { t } from '../lib/i18n';

const Card = ({ title, children }) => (
  <div className="auth-wrap"><div className="auth-card"><img className="auth-logo" src="/logo.svg" alt="" /><h1 className="center">{title}</h1>{children}</div></div>
);

export async function setupNeeded() {
  const { data, error } = await supabase.functions.invoke('setup-admin', { body: { action: 'status' } });
  if (error) return false;
  return !!data?.needed;
}

export function Login() {
  const { session } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [needSetup, setNeedSetup] = useState(false);
  const nav = useNavigate();
  useEffect(() => { setupNeeded().then((n) => { if (n) nav('/setup', { replace: true }); else setNeedSetup(false); }); }, [nav]);
  if (session) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setErr('Wrong email or password.');
  }
  return (
    <Card title={t("appName")}>
      <form onSubmit={submit} className="stack">
        <Field label={t('email')}><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t('password')}><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <p className="err">{err}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : t('signIn')}</button>
        <Link to="/forgot" className="center">{t('forgot')}</Link>
      </form>
    </Card>
  );
}

export function Setup() {
  const nav = useNavigate();
  const [ok, setOk] = useState(null);
  const [f, setF] = useState({ full_name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setupNeeded().then((n) => { setOk(n); if (!n) nav('/login', { replace: true }); }); }, [nav]);
  if (!ok) return <Card title="Checking setup…"><p className="muted">Please wait.</p></Card>;

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    const { data, error } = await supabase.functions.invoke('setup-admin', { body: { action: 'create', ...f } });
    if (error || data?.error) { setBusy(false); return setErr(data?.error || 'Could not create the admin account.'); }
    const { error: e2 } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
    setBusy(false);
    if (e2) nav('/login'); else nav('/');
  }
  return (
    <Card title="Create admin account">
      <p className="muted">This screen appears only once. After the first admin exists it is permanently disabled.</p>
      <form onSubmit={submit} className="stack">
        <Field label="Full name"><input required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label={t('email')}><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('password')} hint="At least 8 characters"><input type="password" minLength={8} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {err && <p className="err">{err}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create admin account'}</button>
      </form>
    </Card>
  );
}

export function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault(); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset` });
    if (error) setErr(error.message); else setSent(true);
  }
  return (
    <Card title="Reset password">
      {sent ? <p>If that email has an account, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="stack">
          <Field label={t('email')}><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {err && <p className="err">{err}</p>}
          <button className="btn primary">Send reset link</button>
        </form>
      )}
      <Link to="/login" className="center">Back to sign in</Link>
    </Card>
  );
}

export function Reset() {
  const { session, loading, setRecovery } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr('');
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setErr(error.message);
    setDone(true); setRecovery(false);
    setTimeout(() => nav('/'), 1200);
  }
  if (loading) return <Card title="Reset password"><p className="muted">Loading…</p></Card>;
  if (!session) return <Card title="Reset password"><p className="err">This reset link is invalid or has expired.</p><Link to="/forgot" className="center">Request a new link</Link></Card>;
  return (
    <Card title="Choose a new password">
      {done ? <p>Password updated.</p> : (
        <form onSubmit={submit} className="stack">
          <Field label="New password" hint="At least 8 characters"><input type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          {err && <p className="err">{err}</p>}
          <button className="btn primary">Update password</button>
        </form>
      )}
    </Card>
  );
}
