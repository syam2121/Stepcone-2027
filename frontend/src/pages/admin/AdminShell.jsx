import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BASE } from '../../utils/paths';
import { adminLogout } from '../../utils/adminAuth';
import './Spoc.css';
import './AdminPortal.css';
import './AdminTheme.css';
import './AdminRedesign.css';
import ThemeSwitch from '../../Components/ThemeSwitch.jsx';

export const ADMIN_BASE_PATH = '/B90sc86-2025-adm-g19M98R';

export const ADMIN_SECTIONS = [
  {
    group: 'Command Center',
    items: [
      { id: 'overview', label: 'Overview & Analytics', route: ADMIN_BASE_PATH },
      { id: 'finance', label: 'Finance & Treasurer', route: `${ADMIN_BASE_PATH}?tab=finance` },
      { id: 'registrations', label: 'Registrations & Attendance', route: `${ADMIN_BASE_PATH}?tab=registrations` },
      { id: 'certificates', label: 'Certificates', route: `${ADMIN_BASE_PATH}?tab=certificates` },
    ],
  },
  {
    group: 'Website & Content',
    items: [
      { id: 'settings', label: 'Events Catalogue', route: `${ADMIN_BASE_PATH}?tab=settings&sub=events`, sub: 'events' },
      { id: 'marquee', label: 'Home Marquee & Logos', route: `${ADMIN_BASE_PATH}?tab=settings&sub=marquee`, navTarget: 'settings', sub: 'marquee' },
      { id: 'gates', label: 'Gates, Fees & Pages', route: `${ADMIN_BASE_PATH}?tab=settings&sub=gates`, navTarget: 'settings', sub: 'gates' },
      { id: 'people', label: 'Monitors, Team & Crew', route: `${ADMIN_BASE_PATH}?tab=people` },
    ],
  },
  {
    group: 'Operations & Support',
    items: [
      { id: 'spocs', label: 'Department SPOCs', route: `${ADMIN_BASE_PATH}?tab=spocs`, badgeKey: 'spocs' },
      { id: 'referrals', label: 'Council Referrals', route: `${ADMIN_BASE_PATH}?tab=referrals` },
      { id: 'queries', label: 'Help Desk Queries', route: `${ADMIN_BASE_PATH}?tab=queries`, badgeKey: 'queries' },
    ],
  },
  {
    group: 'System',
    items: [
      { id: 'system', label: 'Health, DB & Audit Log', route: `${ADMIN_BASE_PATH}?tab=system` },
    ],
  },
];

export default function AdminShell({
  activeSection = 'overview',
  onSelectSection,
  title = 'STEPCONE Admin Portal',
  subtitle = 'Central event, registration, finance, and operations workspace',
  sidebarExtra = null,
  children,
}) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [siteOn, setSiteOn] = useState(null);
  const [trOn, setTrOn] = useState(null);
  const [trBusy, setTrBusy] = useState(false);
  const [badges, setBadges] = useState({ queries: 0, spocs: 0 });

  useEffect(() => {
    let alive = true;
    // Cache sidebar status & badge counts for 60s so switching tabs is instant (no 3-call burst per click)
    const CACHE_KEY = 'sc-admin-meta-cache-v1';
    const loadMeta = async () => {
      try {
        const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
        if (cached && Date.now() - Number(cached.ts || 0) < 60000) {
          if (typeof cached.siteOn === 'boolean') setSiteOn(cached.siteOn);
          if (typeof cached.treasurerOn === 'boolean') setTrOn(cached.treasurerOn);
          if (cached.badges) setBadges(cached.badges);
          return;
        }
      } catch { /* ignore */ }
      try {
        const [st, q, sp] = await Promise.allSettled([
          axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=status`),
          axios.post(`${BASE}stepcone_backend/sc_queries_admin.php`, { filter: 'open' }),
          axios.post(`${BASE}stepcone_backend/sc_coordinators.php`, { action: 'list' }),
        ]);
        if (!alive) return;
        let nextSite = null;
        let nextTr = true;
        if (st.status === 'fulfilled' && st.value.data?.ok) {
          nextSite = !!st.value.data.site_on;
          setSiteOn(nextSite);
          nextTr = typeof st.value.data.treasurer_on === 'boolean' ? st.value.data.treasurer_on : true;
          setTrOn(nextTr);
        } else {
          setTrOn((prev) => (prev === null ? true : prev));
        }
        let openQ = 0;
        if (q.status === 'fulfilled' && Array.isArray(q.value.data?.allQueriesData)) {
          openQ = q.value.data.allQueriesData.filter((row) => String(row.status) === '0').length;
        }
        let pendSpoc = 0;
        if (sp.status === 'fulfilled' && Array.isArray(sp.value.data?.coordinators)) {
          pendSpoc = sp.value.data.coordinators.filter((s) => s.status === 'pending').length;
        }
        const nextBadges = { queries: openQ, spocs: pendSpoc };
        setBadges(nextBadges);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({
            ts: Date.now(),
            siteOn: nextSite,
            treasurerOn: nextTr,
            badges: nextBadges,
          }));
        } catch { /* ignore */ }
      } catch {
        /* non-fatal indicator load */
      }
    };
    loadMeta();
    const onSync = (e) => {
      if (typeof e?.detail?.treasurer_on === 'boolean') setTrOn(e.detail.treasurer_on);
      try { sessionStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
    };
    window.addEventListener('sc-treasurer-switch', onSync);
    return () => {
      alive = false;
      window.removeEventListener('sc-treasurer-switch', onSync);
    };
  }, [activeSection]);

  const handleNav = (item) => {
    setMobileOpen(false);
    if (onSelectSection) {
      onSelectSection(item.navTarget || item.id, item.sub || '');
      return;
    }
    navigate(item.route);
  };

  const handleMenuToggle = () => {
    if (window.innerWidth <= 1024) {
      setMobileOpen((v) => !v);
    } else {
      setCollapsed((v) => !v);
    }
  };

  // Treasurer dashboard on/off (when off, /treasurer is a blank white page)
  const toggleTreasurer = async () => {
    if (trOn === null || trBusy) return;
    const next = !trOn;
    if (!next && !window.confirm('Turn the Treasurer dashboard OFF? Its page will show a blank white screen until you turn it back on.')) return;
    setTrBusy(true);
    try {
      const r = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=treasurer`, { on: next });
      if (r.data?.ok) {
        const val = !!r.data.treasurer_on;
        setTrOn(val);
        window.dispatchEvent(new CustomEvent('sc-treasurer-switch', { detail: { treasurer_on: val } }));
      } else {
        window.alert(r.data?.error || 'Could not change the Treasurer dashboard switch.');
      }
    } catch (err) {
      window.alert(err?.response?.data?.error || 'Could not change the Treasurer dashboard switch. Please ensure backend files are uploaded.');
    } finally {
      setTrBusy(false);
    }
  };

  const signOut = () => {
    adminLogout();
    navigate('/admin', { replace: true });
  };

  const shellCls = [
    'ap-shell',
    'ap-v2',
    collapsed ? 'is-collapsed' : '',
    mobileOpen ? 'is-mobile-open' : '',
  ].filter(Boolean).join(' ');

  const current = ADMIN_SECTIONS.flatMap((g) => g.items.map((it) => ({ ...it, group: g.group })))
    .find((it) => it.id === activeSection);

  return (
    <div className={shellCls}>
      <div className="ap-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />

      <aside className="ap-side" aria-label="Admin Portal Navigation">
        <div
          className="ap-side-brand"
          role="button"
          tabIndex={0}
          onClick={() => handleNav({ id: 'overview', route: ADMIN_BASE_PATH })}
          onKeyDown={(e) => e.key === 'Enter' && handleNav({ id: 'overview', route: ADMIN_BASE_PATH })}
        >
          <img src={`${BASE}Assets/stepcone_favicon.png`} alt="" />
          <div className="ap-side-brand-text">
            <span className="ap-side-brand-title">STEPCONE <b>2027</b></span>
            <span className="ap-side-brand-sub">Admin console</span>
          </div>
          <button type="button" className="ap-side-close" aria-label="Close menu" onClick={(e) => { e.stopPropagation(); setMobileOpen(false); }}>✕</button>
        </div>

        <nav className="ap-side-nav">
          {ADMIN_SECTIONS.map((grp) => (
            <div key={grp.group} className="ap-nav-group">
              <div className="ap-nav-label">{grp.group}</div>
              <div className="ap-nav-list">
                {grp.items.map((item) => {
                  const count = item.badgeKey ? badges[item.badgeKey] : 0;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`ap-nav-btn ${active ? 'is-active' : ''}`}
                      onClick={() => handleNav(item)}
                    >
                      <NavIcon id={item.id} />
                      <span className="ap-nav-text">{item.label}</span>
                      {count > 0 && (
                        <span className="ap-nav-pill ap-nav-pill--warn">{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {sidebarExtra && (
            <>
              <div className="ap-side-divider" />
              <div className="ap-nav-group">{sidebarExtra}</div>
            </>
          )}
        </nav>

        <div className="ap-side-footer">
          <div className={`ap-tr-row ${trOn === false ? 'is-off' : ''}`}>
            <Link to="/treasurer" target="_blank" rel="noopener noreferrer" className="ap-nav-btn" title="Open the Treasurer dashboard" onClick={() => setMobileOpen(false)}>
              <NavIcon id="finance" />
              <span className="ap-nav-text">Treasurer dashboard</span>
              <span className="ap-nav-ext">↗</span>
            </Link>
            <button
              type="button"
              role="switch"
              aria-checked={trOn === true}
              aria-label={`Treasurer dashboard is ${trOn ? 'on' : 'off'}: click to turn it ${trOn ? 'off' : 'on'}`}
              title={trOn === null ? 'Loading…' : trOn ? 'Treasurer dashboard is ON (click to turn off)' : 'Treasurer dashboard is OFF (click to turn on)'}
              className={`ap-switch ${trOn ? 'is-on' : ''}`}
              disabled={trOn === null || trBusy}
              onClick={toggleTreasurer}
            >
              <span className="ap-switch-knob" />
            </button>
          </div>
          <Link to="/spocs" className="ap-nav-btn" title="Open SPOC Portal" onClick={() => setMobileOpen(false)}>
            <NavIcon id="spoc-portal" />
            <span className="ap-nav-text">SPOC Portal</span>
            <span className="ap-nav-ext">↗</span>
          </Link>
          <Link to="/" className="ap-nav-btn" title="Public Website" onClick={() => setMobileOpen(false)}>
            <NavIcon id="site" />
            <span className="ap-nav-text">Public Website</span>
            <span className="ap-nav-ext">↗</span>
          </Link>
          <button type="button" className="ap-nav-btn ap-signout" title="Sign out" onClick={signOut}>
            <NavIcon id="signout" />
            <span className="ap-nav-text">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="ap-col">
        <header className="ap-top">
          <div className="ap-top-left">
            <button
              type="button"
              className="ap-burger"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen || !collapsed}
              onClick={handleMenuToggle}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
            </button>
            <div className="ap-crumbs" title={subtitle}>
              <span className="ap-crumb-group">{current?.group || 'Admin'}</span>
              <span className="ap-crumb-sep" aria-hidden="true">/</span>
              <span className="ap-crumb-page">{current?.label || title}</span>
            </div>
          </div>

          <div className="ap-top-right">
            {siteOn !== null && (
              <span className={`ap-status-pill ${siteOn ? 'is-online' : 'is-offline'}`}>
                <span className="ap-status-dot" />
                {siteOn ? 'Site live' : 'Site offline'}
              </span>
            )}
            <ThemeSwitch className="ap-ts" />
            <span className="ap-user" title="Signed in as admin">
              <span className="ap-user-avatar" aria-hidden="true">A</span>
              <span className="ap-user-name ap-hide-sm">admin</span>
            </span>
          </div>
        </header>

        <main className="ap-main">
          <div className="ap-container ap-embedded">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/* Small line icons for the menu (inherit the text colour) */
function NavIcon({ id }) {
  const P = {
    overview: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
    registrations: <><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" /><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><path d="M9 13l2 2 4-4" /></>,
    certificates: <><circle cx="12" cy="9" r="5" /><path d="M9 13.5L8 21l4-2 4 2-1-7.5" /></>,
    finance: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /><path d="M7 15h3" /></>,
    settings: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
    marquee: <><path d="M3 10l12-4v12L3 14v-4z" /><path d="M15 8h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4" /><path d="M6 14.5l1.5 5" /></>,
    gates: <><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
    people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17.5" cy="9" r="2.5" /><path d="M16 14.2a5 5 0 0 1 5.5 4.8" /></>,
    spocs: <><path d="M12 3l8 4v5c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V7z" /><path d="M9 12l2 2 4-4" /></>,
    referrals: <><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="6" r="2.6" /><circle cx="18" cy="18" r="2.6" /><path d="M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6" /></>,
    queries: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
    system: <><path d="M3 12h4l3-7 4 14 3-7h4" /></>,
    'spoc-portal': <><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
    site: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    signout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" /></>,
  };
  return (
    <svg className="ap-nav-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[id] || P.overview}
    </svg>
  );
}
