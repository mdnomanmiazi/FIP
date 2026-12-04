import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { t } from '../lib/i18n';

const NAV = [['/', 'dashboard', '▦'], ['/shops', 'shops', '⌂'], ['/map', 'map', '⌖'], ['/orders', 'orders', '☰'], ['/products', 'products', '⚙']];

export default function Layout() {
  const { profile, isAdmin, signOut } = useAuth();
  const [installEvt, setInstallEvt] = useState(null);
  useEffect(() => {
    const h = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  async function install() { installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand"><img src="/logo.svg" alt="" width="28" height="28" /><span>{t('appName')}</span></Link>
        <nav className="topnav">
          {NAV.map(([to, k]) => <NavLink key={to} to={to} end={to === '/'}>{t(k)}</NavLink>)}
          {isAdmin && <NavLink to="/settings">{t('settings')}</NavLink>}
          {isAdmin && <NavLink to="/users">{t('users')}</NavLink>}
        </nav>
        <div className="who">
          {installEvt && <button className="btn ghost light" onClick={install}>Install app</button>}
          {isAdmin && <Link className="mobile-only users-link" to="/settings">{t('settings')}</Link>}
          {isAdmin && <Link className="mobile-only users-link" to="/users">{t('users')}</Link>}
          <span className="email">{profile?.full_name || profile?.email}</span>
          <button className="btn ghost light" onClick={signOut}>{t('signOut')}</button>
        </div>
      </header>
      <main className="page"><Outlet /></main>
      <nav className="bottomnav">
        {NAV.map(([to, k, ic]) => (
          <NavLink key={to} to={to} end={to === '/'}><span className="ic">{ic}</span>{t(k)}</NavLink>
        ))}
      </nav>
    </div>
  );
}
