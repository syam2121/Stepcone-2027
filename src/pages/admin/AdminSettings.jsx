import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE, APP_BASE } from '../../utils/paths.js';
import { resolveRuleBookUrl } from '../../utils/exportTools.js';
import './Spoc.css';

const ADMIN_API = '/stepcone/stepcone_backend/admin_api/index.php';
const DEPTS = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];
const DEFAULT_CFG = {
  theme: { primary: '#2563eb', secondary: '#f97316', accent: '#10b981', centralBg: '#060a12', centralAccent: '#2563eb' },
  registrations: {
    generalOpen: true,
    centralOpen: true,
    departmentsOpen: { CSE: true, IT: true, AIML: true, AIDS: true, ECE: true, EEE: true, MECH: true, CIVIL: true },
  },
  registrationPopup: {
    enabled: true,
    title: 'Registration Open',
    subtitle: 'STEPCONE 2027 registrations are live. Pick an event or general pass to apply now.',
    showGeneral: true,
    featuredEvents: [],
  },
};

const AdminSettings = () => {
  const [siteOn, setSiteOn] = useState(true);
  const [health, setHealth] = useState(null);
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [cfgRev, setCfgRev] = useState('none');
  const [eventsData, setEventsData] = useState(null);
  const [eventsRev, setEventsRev] = useState('none');
  const [evSearch, setEvSearch] = useState('');
  const [evDept, setEvDept] = useState('ALL');
  const [savingCfg, setSavingCfg] = useState(false);
  const [savingEvents, setSavingEvents] = useState(false);
  const [uploadingEv, setUploadingEv] = useState('');
  const [waLinks, setWaLinks] = useState({});
  const [savingWa, setSavingWa] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [statusRes, cfgRes, evRes, waRes] = await Promise.all([
        axios.get(`${ADMIN_API}?action=status`),
        axios.get(`${ADMIN_API}?action=content_get&name=siteConfig`),
        axios.get(`${ADMIN_API}?action=content_get&name=events`),
        axios.get('/stepcone/stepcone_backend/sc_whatsapp_links.php').catch(() => ({ data: { links: {} } })),
      ]);
      if (waRes?.data?.links && typeof waRes.data.links === 'object') setWaLinks(waRes.data.links);
      if (statusRes.data?.ok) setSiteOn(!!statusRes.data.site_on);

      if (cfgRes.data?.data) {
        setCfg({
          theme: { ...DEFAULT_CFG.theme, ...(cfgRes.data.data.theme || {}) },
          registrations: {
            ...DEFAULT_CFG.registrations,
            ...(cfgRes.data.data.registrations || {}),
            departmentsOpen: { ...DEFAULT_CFG.registrations.departmentsOpen, ...(cfgRes.data.data.registrations?.departmentsOpen || {}) },
          },
          registrationPopup: { ...DEFAULT_CFG.registrationPopup, ...(cfgRes.data.data.registrationPopup || {}) },
        });
      } else {
        const bundled = await fetch(`${BASE}Assets/siteConfig.json`).then((r) => r.json()).catch(() => DEFAULT_CFG);
        setCfg({
          theme: { ...DEFAULT_CFG.theme, ...(bundled.theme || {}) },
          registrations: {
            ...DEFAULT_CFG.registrations,
            ...(bundled.registrations || {}),
            departmentsOpen: { ...DEFAULT_CFG.registrations.departmentsOpen, ...(bundled.registrations?.departmentsOpen || {}) },
          },
          registrationPopup: { ...DEFAULT_CFG.registrationPopup, ...(bundled.registrationPopup || {}) },
        });
      }
      setCfgRev(cfgRes.data?.rev || 'none');

      if (evRes.data?.data?.events) {
        setEventsData(evRes.data.data);
      } else {
        const bundledEv = await fetch(`${BASE}Assets/events.json`).then((r) => r.json());
        setEventsData(bundledEv);
      }
      setEventsRev(evRes.data?.rev || 'none');
    } catch {
      notify('Could not load admin configuration.', 'error');
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const checkHealth = async () => {
    try {
      const token = localStorage.getItem('adminToken') || '';
      const r = await axios.get('/stepcone/stepcone_backend/health.php', { headers: { 'X-Admin-Token': token } });
      setHealth(r.data);
    } catch (e) {
      setHealth(e?.response?.data || { status: 'degraded' });
    }
  };

  const toggleSite = async () => {
    const next = !siteOn;
    if (!next && !window.confirm('Switch the public website OFF (visitors will see HTTP 500 maintenance)? Admin API stays active.')) return;
    try {
      const r = await axios.post(`${ADMIN_API}?action=site`, { on: next });
      if (r.data?.ok) {
        setSiteOn(!!r.data.site_on);
        notify(`Site is now ${r.data.site_on ? 'ONLINE' : 'OFFLINE'}.`, 'ok');
      }
    } catch {
      notify('Could not change site status.', 'error');
    }
  };

  const saveSiteConfig = async () => {
    setSavingCfg(true);
    try {
      const r = await axios.post(`${ADMIN_API}?action=content_save`, { name: 'siteConfig', data: cfg, rev: cfgRev });
      if (r.data?.ok) {
        setCfgRev(r.data.rev);
        notify('Site configuration & registration gates saved live.', 'ok');
      } else {
        notify(r.data?.error || 'Save failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.error || 'Could not save site configuration.', 'error');
    }
    setSavingCfg(false);
  };

  const saveEvents = async () => {
    if (!eventsData) return;
    setSavingEvents(true);
    try {
      const r = await axios.post(`${ADMIN_API}?action=content_save`, { name: 'events', data: eventsData, rev: eventsRev });
      if (r.data?.ok) {
        setEventsRev(r.data.rev);
        notify('All event registration switches, fees & poster colors saved live.', 'ok');
      } else {
        notify(r.data?.error || 'Save failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.error || 'Could not save events.', 'error');
    }
    setSavingEvents(false);
  };

  const flatEvents = useMemo(() => {
    const list = [];
    (eventsData?.events || []).forEach((cat, ci) => {
      (cat.departments || []).forEach((dp, di) => {
        (dp.events || []).forEach((ev, ei) => {
          list.push({ catIndex: ci, deptIndex: di, evIndex: ei, category: cat.eventType, dept: ev.dept || dp.dept, ev });
        });
      });
    });
    return list;
  }, [eventsData]);

  const deptNames = useMemo(() => [...new Set(flatEvents.map((x) => x.dept).filter(Boolean))], [flatEvents]);

  const shownEvents = useMemo(() => {
    const q = evSearch.trim().toLowerCase();
    return flatEvents.filter(({ category, dept, ev }) => {
      if (evDept !== 'ALL' && dept !== evDept) return false;
      if (!q) return true;
      return String(ev.name || '').toLowerCase().includes(q)
        || String(dept || '').toLowerCase().includes(q)
        || String(category || '').toLowerCase().includes(q);
    });
  }, [flatEvents, evSearch, evDept]);

  const patchEvent = (catIndex, deptIndex, evIndex, patch) => {
    setEventsData((prev) => {
      const next = structuredClone(prev);
      Object.assign(next.events[catIndex].departments[deptIndex].events[evIndex], patch);
      return next;
    });
  };

  const uploadAdminSop = async (eventName, file) => {
    if (!file) return;
    setUploadingEv(eventName);
    try {
      const fd = new FormData();
      fd.append('event_name', eventName);
      fd.append('sop_file', file);
      const r = await axios.post('/stepcone/stepcone_backend/sc_upload_sop.php', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (r.data?.status === 'success') {
        notify(`SOP updated for ${eventName}.`, 'ok');
        loadAll();
      } else {
        notify(r.data?.message || 'Upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'SOP upload failed.', 'error');
    }
    setUploadingEv('');
  };

  const saveWaLinks = async () => {
    setSavingWa(true);
    try {
      const r = await axios.post('/stepcone/stepcone_backend/sc_whatsapp_links.php', { links: waLinks });
      if (r.data?.status === 'success') {
        setWaLinks(r.data.links || {});
        notify('WhatsApp group links saved (included in confirmation emails & Student Profile).', 'ok');
      } else {
        notify(r.data?.message || 'Could not save WhatsApp links.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Could not save WhatsApp links.', 'error');
    }
    setSavingWa(false);
  };

  const toggleFeatured = (eventName) => {
    setCfg((prev) => {
      const cur = prev.registrationPopup?.featuredEvents || [];
      const next = cur.includes(eventName) ? cur.filter((x) => x !== eventName) : [...cur, eventName];
      return { ...prev, registrationPopup: { ...prev.registrationPopup, featuredEvents: next } };
    });
  };

  return (
    <main className="cd-page">
      <div className="cd-wide">
        <header className="cd-head">
          <div>
            <p className="cd-eyebrow">Admin Control</p>
            <h1>Site Settings, Registration Gates &amp; Events</h1>
            <p className="cd-sub">Central configuration for website availability, registration gates (General / Central / Department / Event), poster colors, SOPs, and alert popup.</p>
          </div>
          <div className="cd-actions">
            <a className="cd-btn cd-btn--ghost" href={`${APP_BASE}admin-control/`} target="_blank" rel="noopener noreferrer">Control Centre</a>
            <Link className="cd-btn cd-btn--ghost" to="/B90sc86-2025-adm-g19M98R/spocs">Department SPOCs</Link>
            <Link className="cd-btn cd-btn--ghost" to="/B90sc86-2025-adm-g19M98R">← Back to dashboard</Link>
          </div>
        </header>

        {/* Site switch + Health */}
        <section className="cd-card">
          <div className="cd-head" style={{ marginBottom: 0 }}>
            <div>
              <h2>Website Availability &amp; System Health</h2>
              <p className="cd-sub" style={{ marginBottom: 0 }}>
                Current status: <span className={`cd-badge ${siteOn ? 'cd-badge--approved' : 'cd-badge--rejected'}`}>{siteOn ? 'ONLINE' : 'MAINTENANCE (OFFLINE)'}</span>
              </p>
            </div>
            <div className="cd-actions">
              <button type="button" className="cd-btn cd-btn--ghost" onClick={checkHealth}>Run Health Check</button>
              <button type="button" className={`cd-btn ${siteOn ? 'cd-btn--danger' : 'cd-btn--green'}`} onClick={toggleSite}>
                {siteOn ? 'Switch Site OFF' : 'Switch Site ON'}
              </button>
            </div>
          </div>
          {health && (
            <div className="cd-sublist-box" style={{ fontSize: '.86rem' }}>
              <strong>Health:</strong> {health.status} · PHP {health.php || '—'} · DB {health.checks?.database?.ok ? `OK (${health.checks.database.ms}ms)` : 'ERR'}
              {Array.isArray(health.warnings) && health.warnings.length > 0 && (
                <div style={{ color: '#b45309', marginTop: 4 }}>{health.warnings.join(' · ')}</div>
              )}
            </div>
          )}
        </section>

        {/* Registration Gates + Central Palette + Popup */}
        <section className="cd-card">
          <div className="cd-head">
            <div>
              <h2>Registration Gates, Central Palette &amp; Alert Popup</h2>
              <p className="cd-sub" style={{ marginBottom: 0 }}>Saved live into <code>siteConfig.json</code> override and enforced by both the website and PHP payment gateways.</p>
            </div>
            <button type="button" className="cd-btn" onClick={saveSiteConfig} disabled={savingCfg}>
              {savingCfg ? 'Saving…' : 'Save Site Configuration'}
            </button>
          </div>

          <div className="cd-sublist-box">
            <strong style={{ display: 'block', marginBottom: 8 }}>Category &amp; Department Registration Switches</strong>
            <div className="cd-actions" style={{ gap: 18 }}>
              <label className="cd-check" htmlFor="gate-general">
                <input id="gate-general" type="checkbox" checked={!!cfg.registrations.generalOpen}
                  onChange={(e) => setCfg({ ...cfg, registrations: { ...cfg.registrations, generalOpen: e.target.checked } })} />
                General Registration Open (₹500 / ₹700)
              </label>
              <label className="cd-check" htmlFor="gate-central">
                <input id="gate-central" type="checkbox" checked={!!cfg.registrations.centralOpen}
                  onChange={(e) => setCfg({ ...cfg, registrations: { ...cfg.registrations, centralOpen: e.target.checked } })} />
                Central Events Registration Open
              </label>
            </div>
            <div className="cd-cov-grid" style={{ marginTop: 12, marginBottom: 0 }}>
              {DEPTS.map((d) => {
                const open = cfg.registrations.departmentsOpen?.[d] !== false;
                return (
                  <label key={d} className="cd-check" htmlFor={`gate-dept-${d}`} style={{ background: '#fff', padding: '8px 12px', borderRadius: 10, border: '1px solid #e3e8f1' }}>
                    <input id={`gate-dept-${d}`} type="checkbox" checked={open}
                      onChange={(e) => setCfg({
                        ...cfg,
                        registrations: {
                          ...cfg.registrations,
                          departmentsOpen: { ...cfg.registrations.departmentsOpen, [d]: e.target.checked },
                        },
                      })} />
                    <span><strong>{d}</strong> ({open ? 'Open' : 'Closed'})</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="cd-sublist-box">
            <strong style={{ display: 'block', marginBottom: 8 }}>Central Colour Palette (Applied Across Central &amp; Department Pages)</strong>
            <div className="cd-grid">
              {[
                ['primary', 'Primary Color'],
                ['secondary', 'Secondary Color'],
                ['accent', 'Accent Color'],
                ['centralBg', 'Central Background'],
                ['centralAccent', 'Central Accent'],
              ].map(([key, label]) => (
                <label key={key} htmlFor={`theme-${key}`}>
                  {label}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input id={`theme-${key}-picker`} type="color" value={cfg.theme[key] || '#2563eb'}
                      onChange={(e) => setCfg({ ...cfg, theme: { ...cfg.theme, [key]: e.target.value } })}
                      style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid #d3dbe8', cursor: 'pointer' }} />
                    <input id={`theme-${key}`} value={cfg.theme[key] || ''}
                      onChange={(e) => setCfg({ ...cfg, theme: { ...cfg.theme, [key]: e.target.value } })} />
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="cd-sublist-box">
            <strong style={{ display: 'block', marginBottom: 6 }}>Available Registration Popup</strong>
            <div className="cd-actions" style={{ gap: 18 }}>
              <label className="cd-check" htmlFor="pop-enabled">
                <input id="pop-enabled" type="checkbox" checked={!!cfg.registrationPopup.enabled}
                  onChange={(e) => setCfg({ ...cfg, registrationPopup: { ...cfg.registrationPopup, enabled: e.target.checked } })} />
                Auto-show popup to visitors when registrations are open
              </label>
              <label className="cd-check" htmlFor="pop-general">
                <input id="pop-general" type="checkbox" checked={!!cfg.registrationPopup.showGeneral}
                  onChange={(e) => setCfg({ ...cfg, registrationPopup: { ...cfg.registrationPopup, showGeneral: e.target.checked } })} />
                Include General Registration button in popup
              </label>
            </div>
            <div className="cd-grid" style={{ marginTop: 8 }}>
              <label htmlFor="pop-title">
                Popup Heading
                <input id="pop-title" value={cfg.registrationPopup.title || ''}
                  onChange={(e) => setCfg({ ...cfg, registrationPopup: { ...cfg.registrationPopup, title: e.target.value } })} />
              </label>
              <label htmlFor="pop-sub">
                Popup Subtitle
                <input id="pop-sub" value={cfg.registrationPopup.subtitle || ''}
                  onChange={(e) => setCfg({ ...cfg, registrationPopup: { ...cfg.registrationPopup, subtitle: e.target.value } })} />
              </label>
            </div>
            {flatEvents.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <span style={{ fontSize: '.82rem', fontWeight: 600, color: '#4a5875' }}>
                  Featured Events in Popup ({(cfg.registrationPopup.featuredEvents || []).length} selected — leave empty to auto-show first open events):
                </span>
                <div style={{ maxHeight: 150, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 4, marginTop: 6, padding: 8, background: '#fff', border: '1px solid #e3e8f1', borderRadius: 10 }}>
                  {flatEvents.map(({ ev }, evPos) => (
                    <label key={ev.name} className="cd-check" style={{ marginTop: 0, fontSize: '.8rem' }}>
                      <input id={`adm-feat-${evPos}`} name={`featured_${evPos}`} type="checkbox" checked={(cfg.registrationPopup.featuredEvents || []).includes(ev.name)}
                        onChange={() => toggleFeatured(ev.name)} />
                      <span>{ev.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Event-wise Registration, Poster Colors, WhatsApp Links & SOPs */}
        <section className="cd-card">
          <div className="cd-head">
            <div>
              <h2>Event-Wise Registration, Poster Colours, WhatsApp Links &amp; SOPs ({flatEvents.length} Events)</h2>
              <p className="cd-sub" style={{ marginBottom: 0 }}>Toggle individual events, update fees, poster colors, SOPs, and private WhatsApp invite links sent in confirmation mails.</p>
            </div>
            <div className="cd-actions">
              <button type="button" className="cd-btn cd-btn--green" onClick={saveWaLinks} disabled={savingWa}>
                {savingWa ? 'Saving links…' : 'Save WhatsApp Links'}
              </button>
              <button type="button" className="cd-btn" onClick={saveEvents} disabled={savingEvents || !eventsData}>
                {savingEvents ? 'Saving events…' : 'Save All Event Changes'}
              </button>
            </div>
          </div>

          <div className="cd-toolbar">
            <input id="adm-ev-search" type="search" placeholder="Filter events…" value={evSearch} onChange={(e) => setEvSearch(e.target.value)} aria-label="Filter events" />
            <select id="adm-ev-dept" value={evDept} onChange={(e) => setEvDept(e.target.value)} aria-label="Filter by department">
              <option value="ALL">All Departments ({flatEvents.length})</option>
              {deptNames.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr><th>Dept</th><th>Category</th><th>Event Name</th><th>Status</th><th>Fee (₹)</th><th>Slot Cap</th><th>Poster Color</th><th>WhatsApp Invite Link</th><th>SOP PDF</th></tr>
              </thead>
              <tbody>
                {shownEvents.map(({ catIndex, deptIndex, evIndex, category, dept, ev }) => {
                  const closed = ev.registrationClosed === true || String(ev.registrationFee || '').toLowerCase() === 'closed';
                  const sopUrl = resolveRuleBookUrl(ev.ruleBook);
                  const fieldKey = `${catIndex}_${deptIndex}_${evIndex}`;
                  return (
                    <tr key={`${category}-${dept}-${ev.name}`}>
                      <td><span className="cd-badge">{dept}</span></td>
                      <td>{String(category).toUpperCase()}</td>
                      <td className="cd-wrap"><strong>{ev.name}</strong></td>
                      <td>
                        <button type="button" className={`cd-badge ${closed ? 'cd-badge--rejected' : 'cd-badge--approved'}`} style={{ border: 0, cursor: 'pointer' }}
                          onClick={() => patchEvent(catIndex, deptIndex, evIndex, { registrationClosed: !closed, registrationOpen: closed })}>
                          {closed ? 'Closed (click to open)' : 'Open (click to close)'}
                        </button>
                      </td>
                      <td style={{ minWidth: 82 }}>
                        <input id={`adm-fee-${fieldKey}`} name={`fee_${fieldKey}`} type="text" aria-label={`Fee for ${ev.name}`} value={ev.registrationFee ?? ''}
                          onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { registrationFee: e.target.value })}
                          style={{ width: 68, padding: '5px 8px' }} />
                      </td>
                      <td style={{ minWidth: 78 }}>
                        <input id={`adm-cap-${fieldKey}`} name={`cap_${fieldKey}`} type="number" min={0} aria-label={`Slot cap teams for ${ev.name}`} value={ev.teamTarget ?? 0}
                          onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { teamTarget: Math.max(0, Number(e.target.value) || 0) })}
                          style={{ width: 68, padding: '5px 8px' }} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input id={`adm-col-${fieldKey}`} name={`color_${fieldKey}`} type="color" aria-label={`Poster color for ${ev.name}`} value={ev.posterColor || cfg.theme.primary || '#2563eb'}
                            onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { posterColor: e.target.value })}
                            style={{ width: 32, height: 28, padding: 1, borderRadius: 6, border: '1px solid #cbd5e1', cursor: 'pointer', flexShrink: 0 }} />
                          <span style={{ fontSize: '.75rem', color: '#475569' }}>{ev.posterColor || 'Default'}</span>
                        </div>
                      </td>
                      <td style={{ minWidth: 155 }}>
                        <input id={`adm-wa-${fieldKey}`} name={`wa_${fieldKey}`} type="url" aria-label={`WhatsApp link for ${ev.name}`} placeholder="https://chat.whatsapp.com/..."
                          value={waLinks[ev.name] ?? ''}
                          onChange={(e) => setWaLinks((prev) => ({ ...prev, [ev.name]: e.target.value }))} />
                      </td>
                      <td>
                        <div className="cd-row-actions">
                          {sopUrl && <a href={sopUrl} target="_blank" rel="noopener noreferrer">View</a>}
                          <label style={{ margin: 0, cursor: 'pointer', display: 'inline-block' }}>
                            <span className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}>
                              {uploadingEv === ev.name ? 'Uploading…' : 'Upload PDF'}
                            </span>
                            <input id={`adm-sop-${fieldKey}`} name={`sop_${fieldKey}`} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }}
                              onChange={(e) => { uploadAdminSop(ev.name, e.target.files?.[0]); e.target.value = ''; }} />
                          </label>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
};

export default AdminSettings;
