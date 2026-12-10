import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BASE } from '../../utils/paths';
import { adminLogout } from '../../utils/adminAuth';
import './Spoc.css';
import './AdminPortal.css';
import './AdminTheme.css';
import ThemeSwitch from '../../Components/ThemeSwitch.jsx';

export const ADMIN_BASE_PATH = '/B90sc86-2025-adm-g19M98R';

export const ADMIN_SECTIONS = [
  {
    group: 'Command Center',
    items: [
      { id: 'overview', label: 'Overview & Analytics', route: ADMIN_BASE_PATH },
      { id: 'registrations', label: 'Registrations & Attendance', route: `${ADMIN_BASE_PATH}?tab=registrations` },
      { id: 'certificates', label: 'Certificates & Verify', route: `${ADMIN_BASE_PATH}?tab=certificates` },
    ],
  },
  {
    group: 'Finance & Treasurer',
    items: [
      { id: 'finance', label: 'Finance & Pending Pay', route: `${ADMIN_BASE_PATH}?tab=finance` },
    ],
  },
  {
    group: 'Event & Content Control',
    items: [
      { id: 'settings', label: 'Events, Fees & Gates', route: `${ADMIN_BASE_PATH}?tab=settings` },
      { id: 'people', label: 'Faculty, Team & Crew', route: `${ADMIN_BASE_PATH}?tab=people` },
    ],
  },
  {
    group: 'Operations & Support',
    items: [
      { id: 'spocs', label: 'Department SPOCs', route: `${ADMIN_BASE_PATH}?tab=spocs`, badgeKey: 'spocs' },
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
  const [badges, setBadges] = useState({ queries: 0, spocs: 0 });

  useEffect(() => {
    let alive = true;
    const loadMeta = async () => {
      try {
        const [st, q, sp] = await Promise.allSettled([
          axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=status`),
          axios.post(`${BASE}stepcone_backend/sc_queries_admin.php`, { filter: 'open' }),
          axios.post(`${BASE}stepcone_backend/sc_coordinators.php`, { action: 'list' }),
        ]);
        if (!alive) return;
        if (st.status === 'fulfilled' && st.value.data?.ok) {
          setSiteOn(!!st.value.data.site_on);
        }
        let openQ = 0;
        if (q.status === 'fulfilled' && Array.isArray(q.value.data?.allQueriesData)) {
          openQ = q.value.data.allQueriesData.filter((row) => String(row.status) === '0').length;
        }
        let pendSpoc = 0;
        if (sp.status === 'fulfilled' && Array.isArray(sp.value.data?.coordinators)) {
          pendSpoc = sp.value.data.coordinators.filter((s) => s.status === 'pending').length;
        }
        setBadges({ queries: openQ, spocs: pendSpoc });
      } catch {
        /* non-fatal indicator load */
      }
    };
    loadMeta();
    return () => { alive = false; };
  }, [activeSection]);

  const handleNav = (item) => {
    setMobileOpen(false);
    if (onSelectSection) {
      onSelectSection(item.id);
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

  const signOut = () => {
    adminLogout();
    navigate('/admin', { replace: true });
  };

  const shellCls = [
    'ap-shell',
    collapsed ? 'is-collapsed' : '',
    mobileOpen ? 'is-mobile-open' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={shellCls}>
      <header className="ap-top">
        <div className="ap-top-left">
          <button
            type="button"
            className="ap-burger"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen || !collapsed}
            onClick={handleMenuToggle}
          >
            ☰
          </button>
          <div
            className="ap-brand"
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer' }}
            onClick={() => handleNav({ id: 'overview', route: ADMIN_BASE_PATH })}
            onKeyDown={(e) => e.key === 'Enter' && handleNav({ id: 'overview', route: ADMIN_BASE_PATH })}
          >
            <img src={`${BASE}Assets/stepcone_favicon.png`} alt="STEPCONE" />
            <div className="ap-brand-text">
              <span className="ap-brand-title">{title}</span>
              <span className="ap-brand-sub ap-hide-sm">{subtitle}</span>
            </div>
          </div>
        </div>

        <div className="ap-top-right">
          {siteOn !== null && (
            <span className={`ap-status-pill ${siteOn ? 'is-online' : 'is-offline'}`}>
              <span className="ap-status-dot" />
              {siteOn ? 'Site Live' : 'Site Offline'}
            </span>
          )}
          <ThemeSwitch className="ap-ts" />
          <Link to="/" className="ap-top-btn ap-hide-sm">Public Site</Link>
          <button type="button" className="ap-top-btn ap-top-btn--danger" onClick={signOut}>
            Sign Out
          </button>
        </div>
      </header>

      <div className="ap-body">
        <div className="ap-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />

        <aside className="ap-side" aria-label="Admin Portal Navigation">
          <div className="ap-side-head-mobile">
            <strong style={{ fontSize: '.95rem', color: 'var(--ap-ink)' }}>Admin Menu</strong>
            <button type="button" className="ap-top-btn" onClick={() => setMobileOpen(false)}>Close</button>
          </div>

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
                      className={`ap-nav-btn ${active ? 'is-active' : ''}`}
                      onClick={() => handleNav(item)}
                    >
                      <span>{item.label}</span>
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

          <div className="ap-side-footer">
            <Link to="/spocs" className="ap-nav-btn" onClick={() => setMobileOpen(false)}>
              <span>Open SPOC Portal</span>
              <span className="ap-nav-pill">↗</span>
            </Link>
            <Link to="/" className="ap-nav-btn" onClick={() => setMobileOpen(false)}>
              <span>Public Website</span>
              <span className="ap-nav-pill">↗</span>
            </Link>
          </div>
        </aside>

        <main className="ap-main">
          <div className="ap-container ap-embedded">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
