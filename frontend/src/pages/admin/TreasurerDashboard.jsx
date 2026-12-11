// Treasurer dashboard: its own page (/stepcone/treasurer), separate from the admin panel.
// The admin turns it on or off from the admin panel (sidebar switch). While it is off, or before the server has
// answered, the page is a blank white screen: nothing of the dashboard is shown.
import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BASE } from '../../utils/paths';
import { adminLogout } from '../../utils/adminAuth';
import { ADMIN_BASE_PATH } from './AdminShell';
import ThemeSwitch from '../../Components/ThemeSwitch.jsx';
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
    axios.get(STATUS_URL, { headers: { 'Cache-Control': 'no-cache' } })
      .then((r) => { if (alive) setOn(r.data?.treasurer_on === true); })
      .catch(() => { if (alive) setOn(false); });
    return () => { alive = false; };
  }, []);
  if (on !== true) return <BlankPage />;
  return children;
}

/** The dashboard itself, shown only when it is on and an admin/treasurer is signed in. */
export function TreasurerScreen() {
  const navigate = useNavigate();
  const signOut = () => { adminLogout(); navigate('/admin', { replace: true, state: { from: '/treasurer' } }); };
  const openEventEditor = (eventName) => {
    const qs = eventName ? `?tab=settings&event=${encodeURIComponent(eventName)}` : '?tab=settings';
    navigate(`${ADMIN_BASE_PATH}${qs}`);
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
              <AdminFinance onEditEvent={openEventEditor} />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
