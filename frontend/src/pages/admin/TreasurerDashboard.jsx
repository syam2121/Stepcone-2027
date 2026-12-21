// Treasurer dashboard: its own page (/stepcone/treasurer), separate from the admin panel.
// The admin turns it on or off from the admin panel (sidebar switch / Portal Security).
// While it is off, or before the server has answered, the page is a blank white screen.
// Signing in requires separate Treasurer credentials (set & resettable from the Admin Panel).
import { lazy, Suspense, useEffect, useState } from 'react';
import axios from 'axios';
import StepconeLogo from '/Assets/STEPCONE[1].webp';
import { BASE } from '../../utils/paths';
import { isTreasurerSignedIn, treasurerLogin, treasurerLogout } from '../../utils/adminAuth';
import ThemeSwitch from '../../Components/ThemeSwitch.jsx';
import './Admin_Login.css';
import './Spoc.css';
import './AdminPortal.css';
import './AdminTheme.css';
import './AdminRedesign.css';

const AdminFinance = lazy(() => import('./components/AdminFinance'));

const STATUS_URL = `${BASE}stepcone_backend/admin_api/index.php?action=treasurer_status`;

/** A plain white page over everything (used while the dashboard is off). */
export function BlankPage() {
  useEffect(() => {
    const prev = document.title;
    document.title = '‎';
    return () => { document.title = prev; };
  }, []);
  return <div aria-hidden="true" style={{ position: 'fixed', inset: 0, background: '#ffffff', zIndex: 2147483647 }} />;
}

export default function TreasurerDashboard({ children }) {
  const [on, setOn] = useState(null); // null = still asking the server
  useEffect(() => {
    let alive = true;
    const checkStatus = () => {
      axios.get(`${STATUS_URL}&t=${Date.now()}`)
        .then((r) => {
          if (!alive) return;
          const isOn = r.data?.treasurer_on === true;
          if (!isOn) treasurerLogout();
          setOn(isOn);
        })
        .catch(() => { if (alive) setOn(false); });
    };
    checkStatus();
    const onVis = () => { if (!document.hidden) checkStatus(); };
    document.addEventListener('visibilitychange', onVis);
    const id = setInterval(checkStatus, 30000);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(id);
    };
  }, []);
  if (on !== true) return <BlankPage />;
  return children;
}

/** Standalone Treasurer login screen rendered directly on /treasurer. */
function TreasurerLoginCard({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await treasurerLogin(username.trim(), password);
      onSuccess();
    } catch (err) {
      setError(err.message || 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="al-page">
      <form className="al-card" onSubmit={submit}>
        <img src={StepconeLogo} height="40" alt="STEPCONE" />
        <h1>Treasurer sign-in</h1>
        <p className="al-sub">Enter Treasurer credentials (managed in Admin Panel)</p>
        <label htmlFor="tr-login-user">Treasurer Username / Email</label>
        <input id="tr-login-user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        <label htmlFor="tr-login-pass">Password</label>
        <input id="tr-login-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        {error && <p className="al-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

/** The dashboard itself, shown only when it is ON and signed in with Treasurer credentials. */
export function TreasurerScreen() {
  const [authed, setAuthed] = useState(() => isTreasurerSignedIn());

  useEffect(() => {
    const onUnauthorized = () => setAuthed(false);
    window.addEventListener('sc-treasurer-unauthorized', onUnauthorized);
    return () => window.removeEventListener('sc-treasurer-unauthorized', onUnauthorized);
  }, []);

  if (!authed) {
    return <TreasurerLoginCard onSuccess={() => setAuthed(true)} />;
  }

  const signOut = () => {
    treasurerLogout();
    setAuthed(false);
  };

  return (
    <div className="ap-shell ap-v2 ap-treasurer">
      <div className="ap-col">
        <header className="ap-top">
          <div className="ap-top-left">
            <img className="ap-tr-logo" src={`${BASE}Assets/stepcone_favicon.png`} alt="" />
            <div className="ap-tr-brand">
              <span className="ap-side-brand-title">STEPCONE <b>2027</b></span>
              <span className="ap-side-brand-sub">Treasurer dashboard</span>
            </div>
          </div>
          <div className="ap-top-right">
            <ThemeSwitch className="ap-ts" />
            <button type="button" className="cd-btn cd-btn--danger ap-tr-signout" onClick={signOut}>Sign out</button>
          </div>
        </header>
        <main className="ap-main">
          <div className="ap-container ap-embedded">
            <Suspense fallback={<p className="cd-sub">Loading the treasurer dashboard…</p>}>
              <AdminFinance readOnly />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
