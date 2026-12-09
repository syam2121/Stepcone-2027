import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE, APP_BASE } from '../../utils/paths.js';
import { resolveRuleBookUrl } from '../../utils/exportTools.js';
import { posterFor } from '../../utils/eventPosters.js';
import { refreshContentOverrides } from '../../utils/contentOverride.js';

const ADMIN_API = '/stepcone/stepcone_backend/admin_api/index.php';
const DEPTS = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];
const CATEGORY_CHOICES = [
  ['central', 'Central'],
  ['signature', 'Signature'],
  ['frontline', 'Frontline'],
  ['onsite', 'On-site'],
  ['workshops', 'Workshops'],
];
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

const toLines = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? [v] : [])
  .map((s) => String(s || '').trim())
  .filter(Boolean)
  .join('\n');

const fromLines = (text) => String(text || '')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

const normalizeRounds = (ev) => {
  if (Array.isArray(ev.rounds) && ev.rounds.length > 0) {
    return ev.rounds.map((r) => ({ name: r?.name || r?.title || '', details: r?.details || r?.description || '' }));
  }
  const out = [];
  if (Array.isArray(ev.agenda)) {
    ev.agenda.forEach((a, i) => {
      if (!a || typeof a !== 'object') return;
      const key = Object.keys(a).find((k) => /^round/i.test(k));
      out.push({ name: (key && a[key]) || `Round ${i + 1}`, details: a.topics || a.details || a.description || '' });
    });
  }
  return out;
};

const normalizePeople = (arr, withPhoto = false) => (Array.isArray(arr) ? arr : [])
  .filter((p) => p && typeof p === 'object')
  .map((p) => ({
    name: String(p.name || ''),
    details: String(p.details || ''),
    ...(withPhoto ? { photo: String(p.photo || ''), designation: String(p.designation || '') } : {}),
  }));

const buildEventDraft = (catIndex, deptIndex, evIndex, category, dept, ev, waUrl = '') => ({
  catIndex,
  deptIndex,
  evIndex,
  origCategory: category || '',
  origName: ev.name || '',
  category: category || '',
  name: ev.name || '',
  dept: ev.dept || dept || '',
  registrationClosed: ev.registrationClosed === true || String(ev.registrationFee || '').toLowerCase() === 'closed',
  registrationFee: ev.registrationFee ?? '',
  feeUnit: ev.feeUnit || '',
  teamTarget: Number(ev.teamTarget ?? 0),
  minTeamSize: ev.minTeamSize ?? '',
  teamSize: ev.teamSize ?? '',
  totalPrize: ev.totalPrize || '',
  firstPrize: ev.firstPrize || '',
  secondPrize: ev.secondPrize || '',
  thirdPrize: ev.thirdPrize || '',
  date: Array.isArray(ev.date) ? ev.date[0] || '' : (ev.date || ''),
  schedule: Array.isArray(ev.schedule) ? ev.schedule[0] || '' : (ev.schedule || ''),
  time: ev.time || '',
  duration: ev.duration || '',
  venue: ev.venue || '',
  overnight: !!ev.overnight,
  registration: Array.isArray(ev.registration) ? ev.registration[0] || '' : (ev.registration || ev.registrationNote || ''),
  poster: ev.poster || '',
  posterColor: ev.posterColor || '',
  ruleBook: ev.ruleBook || '',
  problemStatements: ev.problemStatements || '',
  waLink: waUrl || '',
  description: ev.description || '',
  rounds: normalizeRounds(ev),
  hadLegacyAgenda: !Array.isArray(ev.rounds) && Array.isArray(ev.agenda) && ev.agenda.length > 0,
  highlightsText: toLines(ev.highlights),
  facultySpoc: ev.facultySpoc || '',
  facultyCoordinators: normalizePeople(ev.facultyCoordinators, true),
  studentCoordinators: normalizePeople(ev.studentCoordinators, false),
  externalJudges: normalizePeople(ev.externalJudges, false),
});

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
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [waLinks, setWaLinks] = useState({});
  const [savingWa, setSavingWa] = useState(false);

  // Full Event Details Editor modal state
  const [editDraft, setEditDraft] = useState(null);
  const [editTab, setEditTab] = useState('basics'); // basics | content | coordinators
  const [savingModal, setSavingModal] = useState(false);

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
        refreshContentOverrides(true);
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
        refreshContentOverrides(true);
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

  const syncEventsRevAfterFileUpload = async (catIndex, deptIndex, evIndex, evName, patch) => {
    try {
      const evRes = await axios.get(`${ADMIN_API}?action=content_get&name=events`);
      if (evRes.data?.rev) setEventsRev(evRes.data.rev);
    } catch { /* ignore */ }
    patchEvent(catIndex, deptIndex, evIndex, patch);
    setEditDraft((prev) => (prev && prev.origName === evName ? { ...prev, ...patch } : prev));
    refreshContentOverrides(true);
  };

  const uploadAdminSop = async (catIndex, deptIndex, evIndex, eventName, file) => {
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
        await syncEventsRevAfterFileUpload(catIndex, deptIndex, evIndex, eventName, { ruleBook: r.data.ruleBook });
        notify(`SOP updated for ${eventName}.`, 'ok');
      } else {
        notify(r.data?.message || 'Upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'SOP upload failed.', 'error');
    }
    setUploadingEv('');
  };

  const uploadAdminPoster = async (file) => {
    if (!file || !editDraft) return;
    setUploadingPoster(true);
    try {
      const fd = new FormData();
      fd.append('event_name', editDraft.origName || editDraft.name);
      fd.append('poster_file', file);
      const r = await axios.post('/stepcone/stepcone_backend/sc_upload_poster.php', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (r.data?.status === 'success') {
        await syncEventsRevAfterFileUpload(
          editDraft.catIndex,
          editDraft.deptIndex,
          editDraft.evIndex,
          editDraft.origName,
          { poster: r.data.poster }
        );
        notify(`Poster image updated for ${editDraft.name}.`, 'ok');
      } else {
        notify(r.data?.message || 'Poster upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Poster upload failed.', 'error');
    }
    setUploadingPoster(false);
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

  const openEditorModal = (row) => {
    setEditTab('basics');
    setEditDraft(buildEventDraft(
      row.catIndex,
      row.deptIndex,
      row.evIndex,
      row.category,
      row.dept,
      row.ev,
      waLinks[row.ev.name] || ''
    ));
  };

  const saveEditorModal = async (e) => {
    e.preventDefault();
    if (!editDraft || !eventsData) return;
    const cleanName = String(editDraft.name || '').trim();
    if (!cleanName) {
      notify('Event title cannot be empty.', 'error');
      return;
    }

    setSavingModal(true);
    try {
      const nextEvents = structuredClone(eventsData);
      const srcList = nextEvents.events[editDraft.catIndex].departments[editDraft.deptIndex].events;
      const target = srcList[editDraft.evIndex];

      target.name = cleanName;
      target.dept = editDraft.dept.trim();
      target.registrationClosed = !!editDraft.registrationClosed;
      target.registrationOpen = !editDraft.registrationClosed;
      target.registrationFee = String(editDraft.registrationFee ?? '').trim();
      target.feeUnit = editDraft.feeUnit.trim();
      target.teamTarget = Math.max(0, Number(editDraft.teamTarget) || 0);
      if (editDraft.minTeamSize !== '' && editDraft.minTeamSize !== null) target.minTeamSize = Number(editDraft.minTeamSize) || 1;
      if (editDraft.teamSize !== '' && editDraft.teamSize !== null) target.teamSize = Number(editDraft.teamSize) || 1;
      target.totalPrize = editDraft.totalPrize.trim();
      target.firstPrize = editDraft.firstPrize.trim();
      target.secondPrize = editDraft.secondPrize.trim();
      target.thirdPrize = editDraft.thirdPrize.trim();
      target.date = editDraft.date.trim();
      target.schedule = editDraft.schedule.trim();
      target.time = editDraft.time.trim();
      target.duration = editDraft.duration.trim();
      target.venue = editDraft.venue.trim();
      target.overnight = !!editDraft.overnight;
      target.registration = editDraft.registration.trim();
      target.poster = editDraft.poster.trim();
      target.posterColor = editDraft.posterColor.trim();
      target.ruleBook = editDraft.ruleBook.trim();
      target.problemStatements = editDraft.problemStatements.trim();
      target.description = editDraft.description.trim();

      const cleanedRounds = editDraft.rounds
        .map((r) => ({ name: r.name.trim(), details: r.details.trim() }))
        .filter((r) => r.name || r.details);
      target.rounds = cleanedRounds;
      if (editDraft.hadLegacyAgenda && cleanedRounds.length > 0) {
        delete target.agenda;
      }

      target.highlights = fromLines(editDraft.highlightsText);
      target.facultySpoc = editDraft.facultySpoc.trim();
      target.facultyCoordinators = editDraft.facultyCoordinators
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({
          name: p.name.trim(),
          details: p.details.trim(),
          ...(p.photo?.trim() ? { photo: p.photo.trim() } : {}),
          ...(p.designation?.trim() ? { designation: p.designation.trim() } : {}),
        }));
      target.studentCoordinators = editDraft.studentCoordinators
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({ name: p.name.trim(), details: p.details.trim() }));
      target.externalJudges = editDraft.externalJudges
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({ name: p.name.trim(), details: p.details.trim() }));

      if (editDraft.category && editDraft.category !== editDraft.origCategory) {
        srcList.splice(editDraft.evIndex, 1);
        let destCat = nextEvents.events.find((c) => c.eventType === editDraft.category);
        if (!destCat) {
          destCat = { eventType: editDraft.category, departments: [] };
          nextEvents.events.push(destCat);
        }
        if (!Array.isArray(destCat.departments)) destCat.departments = [];
        const deptKey = (target.dept || 'CENTRAL').trim();
        let destDept = destCat.departments.find((dp) => String(dp.dept || '').toLowerCase() === deptKey.toLowerCase())
          || destCat.departments[0];
        if (!destDept) {
          destDept = { dept: deptKey, events: [] };
          destCat.departments.push(destDept);
        }
        if (!Array.isArray(destDept.events)) destDept.events = [];
        destDept.events.push(target);
      }

      const r = await axios.post(`${ADMIN_API}?action=content_save`, { name: 'events', data: nextEvents, rev: eventsRev });
      if (!r.data?.ok) {
        notify(r.data?.error || 'Could not save event details.', 'error');
        setSavingModal(false);
        return;
      }
      setEventsData(nextEvents);
      setEventsRev(r.data.rev);

      if (editDraft.origName && cleanName !== editDraft.origName) {
        await axios.post('/stepcone/stepcone_backend/sc_rename_event.php', {
          old_name: editDraft.origName,
          new_name: cleanName,
        }).catch(() => null);
      }

      const nextWaMap = { ...waLinks };
      if (editDraft.origName && cleanName !== editDraft.origName && Object.prototype.hasOwnProperty.call(nextWaMap, editDraft.origName)) {
        delete nextWaMap[editDraft.origName];
      }
      nextWaMap[cleanName] = (editDraft.waLink || '').trim();
      if ((waLinks[editDraft.origName] || '') !== (editDraft.waLink || '').trim() || cleanName !== editDraft.origName) {
        const wr = await axios.post('/stepcone/stepcone_backend/sc_whatsapp_links.php', { links: nextWaMap }).catch(() => null);
        if (wr?.data?.status === 'success') setWaLinks(wr.data.links || nextWaMap);
        else setWaLinks(nextWaMap);
      }

      refreshContentOverrides(true);
      notify(`Saved full event details for ${cleanName} live.`, 'ok');
      setEditDraft(null);
    } catch (err) {
      notify(err?.response?.data?.error || 'Could not save event details.', 'error');
    }
    setSavingModal(false);
  };

  const updateListPerson = (field, idx, key, value) => {
    setEditDraft((prev) => {
      const nextList = prev[field].map((item, i) => (i === idx ? { ...item, [key]: value } : item));
      return { ...prev, [field]: nextList };
    });
  };
  const removeListPerson = (field, idx) => {
    setEditDraft((prev) => ({ ...prev, [field]: prev[field].filter((_, i) => i !== idx) }));
  };
  const addListPerson = (field, template) => {
    setEditDraft((prev) => ({ ...prev, [field]: [...prev[field], template] }));
  };

  return (
    <div>
      <div className="ap-page-head">
        <div>
          <p className="cd-eyebrow">Event &amp; Content Control</p>
          <h1>Site Settings, Registration Gates &amp; Full Event Editor</h1>
          <p className="ap-page-sub">
            Central control for website availability, theme palette, registration gates (General / Central / Department / Event), category &amp; title, poster styling, schedules, venue, prizes, rounds, coordinators, WhatsApp links, and SOPs.
          </p>
        </div>
        <div className="cd-actions">
          <a className="cd-btn cd-btn--ghost" href={`${APP_BASE}admin-control/`} target="_blank" rel="noopener noreferrer">Legacy Control Centre</a>
        </div>
      </div>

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
                    style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid #d3dbe8', cursor: 'pointer', flexShrink: 0 }} />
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

      {/* Event-wise Registration, Poster Colors, WhatsApp Links, SOPs & Full Details */}
      <section className="cd-card">
        <div className="cd-head">
          <div>
            <h2>Events Catalogue &amp; Page Content ({flatEvents.length} Events)</h2>
            <p className="cd-sub" style={{ marginBottom: 0 }}>
              Quick-edit status, fees, slot caps, poster colors, WhatsApp invite links, and SOPs — or click <strong>Edit Details</strong> to edit Category, Title, Department, Overnight flag, Schedule, Date, Time, Duration, Venue, Team Size, Prizes, Poster, Rounds, Description, and Coordinators.
            </p>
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
              <tr><th>Dept</th><th>Category</th><th>Event Name</th><th>Status</th><th>Fee (₹)</th><th>Slot Cap</th><th>Poster Color</th><th>WhatsApp Invite Link</th><th>SOP PDF</th><th>Full Page</th></tr>
            </thead>
            <tbody>
              {shownEvents.map((row) => {
                const { catIndex, deptIndex, evIndex, category, dept, ev } = row;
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
                        {closed ? 'Closed' : 'Open'}
                      </button>
                    </td>
                    <td style={{ minWidth: 78 }}>
                      <input id={`adm-fee-${fieldKey}`} name={`fee_${fieldKey}`} type="text" aria-label={`Fee for ${ev.name}`} value={ev.registrationFee ?? ''}
                        onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { registrationFee: e.target.value })}
                        style={{ width: 68, padding: '5px 8px' }} />
                    </td>
                    <td style={{ minWidth: 74 }}>
                      <input id={`adm-cap-${fieldKey}`} name={`cap_${fieldKey}`} type="number" min={0} aria-label={`Slot cap teams for ${ev.name}`} value={ev.teamTarget ?? 0}
                        onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { teamTarget: Math.max(0, Number(e.target.value) || 0) })}
                        style={{ width: 66, padding: '5px 8px' }} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input id={`adm-col-${fieldKey}`} name={`color_${fieldKey}`} type="color" aria-label={`Poster color for ${ev.name}`} value={ev.posterColor || cfg.theme.primary || '#2563eb'}
                          onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { posterColor: e.target.value })}
                          style={{ width: 30, height: 28, padding: 1, borderRadius: 6, border: '1px solid #cbd5e1', cursor: 'pointer', flexShrink: 0 }} />
                        <span style={{ fontSize: '.75rem', color: '#475569' }}>{ev.posterColor || 'Default'}</span>
                      </div>
                    </td>
                    <td style={{ minWidth: 150 }}>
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
                            onChange={(e) => { uploadAdminSop(catIndex, deptIndex, evIndex, ev.name, e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                      </div>
                    </td>
                    <td>
                      <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem', whiteSpace: 'nowrap' }}
                        onClick={() => openEditorModal(row)}>
                        Edit Details
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {editDraft && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ev-edit-title"
          onClick={(e) => { if (e.target === e.currentTarget && !savingModal) setEditDraft(null); }}>
          <form className="sc-modal sc-modal--wide" onSubmit={saveEditorModal}>
            <div className="ap-modal-head">
              <div>
                <p className="cd-eyebrow">{String(editDraft.category || '').toUpperCase()} · {editDraft.dept}</p>
                <h2 id="ev-edit-title" style={{ margin: 0 }}>{editDraft.name || 'Edit Event'}</h2>
              </div>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditDraft(null)} disabled={savingModal}>Close ✕</button>
            </div>

            <div className="ap-modal-tabs">
              <button type="button" className={`cd-tab ${editTab === 'basics' ? 'is-active' : ''}`} onClick={() => setEditTab('basics')}>
                Poster, Schedule &amp; Prizes
              </button>
              <button type="button" className={`cd-tab ${editTab === 'content' ? 'is-active' : ''}`} onClick={() => setEditTab('content')}>
                About, Rounds &amp; Highlights
              </button>
              <button type="button" className={`cd-tab ${editTab === 'coordinators' ? 'is-active' : ''}`} onClick={() => setEditTab('coordinators')}>
                Coordinators &amp; SPOC
              </button>
            </div>

            {editTab === 'basics' && (
              <div className="ap-modal-grid">
                <div className="ap-modal-full ap-event-poster-bar">
                  <img
                    className="ap-event-poster-thumb"
                    src={posterFor(editDraft)}
                    alt={`${editDraft.name} preview`}
                    style={editDraft.posterColor ? { borderColor: editDraft.posterColor } : undefined}
                  />
                  <div style={{ flex: 1, minWidth: 220, display: 'grid', gap: 8 }}>
                    <label>
                      Poster Image Path or URL
                      <input value={editDraft.poster} placeholder="/Assets/events_info/POSTERS/ECE/..."
                        onChange={(e) => setEditDraft({ ...editDraft, poster: e.target.value })} />
                    </label>
                    <div className="cd-actions">
                      <label className="cd-btn cd-btn--ghost" style={{ cursor: 'pointer', display: 'inline-flex', padding: '6px 12px', fontSize: '.82rem' }}>
                        {uploadingPoster ? 'Uploading Poster…' : 'Upload Poster Image'}
                        <input type="file" accept="image/webp,image/png,image/jpeg,image/avif" style={{ display: 'none' }}
                          onChange={(e) => { uploadAdminPoster(e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      <label className="cd-btn cd-btn--ghost" style={{ cursor: 'pointer', display: 'inline-flex', padding: '6px 12px', fontSize: '.82rem' }}>
                        {uploadingEv === editDraft.origName ? 'Uploading SOP…' : 'Upload Rule Book PDF'}
                        <input type="file" accept="application/pdf,.pdf" style={{ display: 'none' }}
                          onChange={(e) => { uploadAdminSop(editDraft.catIndex, editDraft.deptIndex, editDraft.evIndex, editDraft.origName, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="color" value={editDraft.posterColor || cfg.theme.primary || '#2563eb'}
                          onChange={(e) => setEditDraft({ ...editDraft, posterColor: e.target.value })}
                          style={{ width: 36, height: 32, padding: 2, borderRadius: 8, border: '1px solid #cbd5e1', cursor: 'pointer' }} />
                        <span style={{ fontSize: '.8rem', color: '#475569' }}>{editDraft.posterColor || 'Default border'}</span>
                        {editDraft.posterColor && (
                          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 8px', fontSize: '.75rem' }}
                            onClick={() => setEditDraft({ ...editDraft, posterColor: '' })}>
                            Reset Color
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <label className="ap-modal-full">
                  Event Title (migrates existing registrations &amp; WhatsApp links automatically if changed)
                  <input value={editDraft.name} required onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} />
                </label>

                <label>
                  Category Badge (e.g. Signature, Frontline, Central)
                  <select value={editDraft.category} onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}>
                    {CATEGORY_CHOICES.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                  </select>
                </label>
                <label>
                  Department Badge (e.g. MECH, ECE, CSE)
                  <input value={editDraft.dept} onChange={(e) => setEditDraft({ ...editDraft, dept: e.target.value })} />
                </label>

                <div className="ap-modal-full" style={{ display: 'flex', flexWrap: 'wrap', gap: 20, padding: '6px 2px' }}>
                  <label className="cd-check">
                    <input type="checkbox" checked={!editDraft.registrationClosed}
                      onChange={(e) => setEditDraft({ ...editDraft, registrationClosed: !e.target.checked })} />
                    <span>Registration Open</span>
                  </label>
                  <label className="cd-check">
                    <input type="checkbox" checked={editDraft.overnight}
                      onChange={(e) => setEditDraft({ ...editDraft, overnight: e.target.checked })} />
                    <span>Overnight Tag Visible</span>
                  </label>
                </div>

                <label>
                  Registration Fee (₹ or &quot;closed&quot;)
                  <input value={editDraft.registrationFee} onChange={(e) => setEditDraft({ ...editDraft, registrationFee: e.target.value })} />
                </label>
                <label>
                  Fee Unit (optional, e.g. Per team / Per head)
                  <input value={editDraft.feeUnit} placeholder="Per team" onChange={(e) => setEditDraft({ ...editDraft, feeUnit: e.target.value })} />
                </label>

                <label>
                  Slot Cap (max teams, 0 = unlimited)
                  <input type="number" min={0} value={editDraft.teamTarget}
                    onChange={(e) => setEditDraft({ ...editDraft, teamTarget: Math.max(0, Number(e.target.value) || 0) })} />
                </label>
                <div className="ap-modal-grid">
                  <label>
                    Min Team Size
                    <input type="number" min={1} value={editDraft.minTeamSize}
                      onChange={(e) => setEditDraft({ ...editDraft, minTeamSize: e.target.value })} />
                  </label>
                  <label>
                    Max Team Size
                    <input type="number" min={1} value={editDraft.teamSize}
                      onChange={(e) => setEditDraft({ ...editDraft, teamSize: e.target.value })} />
                  </label>
                </div>

                <label>
                  Event Date (&quot;When&quot; card)
                  <input value={editDraft.date} placeholder="29 – 30 Jan 2027" onChange={(e) => setEditDraft({ ...editDraft, date: e.target.value })} />
                </label>
                <label>
                  Schedule Override (replaces &quot;When&quot; label with &quot;Duration&quot; if non-empty)
                  <input value={editDraft.schedule} placeholder="Leave blank to show Date" onChange={(e) => setEditDraft({ ...editDraft, schedule: e.target.value })} />
                </label>

                <label>
                  Time (&quot;Time&quot; card prefix)
                  <input value={editDraft.time} placeholder="10:00 pm to 6:00 am" onChange={(e) => setEditDraft({ ...editDraft, time: e.target.value })} />
                </label>
                <label>
                  Duration (&quot;Time&quot; card suffix)
                  <input value={editDraft.duration} placeholder="Overnight (entire night)" onChange={(e) => setEditDraft({ ...editDraft, duration: e.target.value })} />
                </label>

                <label>
                  Venue
                  <input value={editDraft.venue} placeholder="CAD LAB (Block-2, Mechanical Block)" onChange={(e) => setEditDraft({ ...editDraft, venue: e.target.value })} />
                </label>
                <label>
                  Total Prize Pool
                  <input value={editDraft.totalPrize} placeholder="₹6,000" onChange={(e) => setEditDraft({ ...editDraft, totalPrize: e.target.value })} />
                </label>

                <div className="ap-modal-full ap-modal-grid--3">
                  <label>
                    1st Prize
                    <input value={editDraft.firstPrize} placeholder="to be informed" onChange={(e) => setEditDraft({ ...editDraft, firstPrize: e.target.value })} />
                  </label>
                  <label>
                    2nd Prize
                    <input value={editDraft.secondPrize} placeholder="to be informed" onChange={(e) => setEditDraft({ ...editDraft, secondPrize: e.target.value })} />
                  </label>
                  <label>
                    3rd Prize
                    <input value={editDraft.thirdPrize} placeholder="optional" onChange={(e) => setEditDraft({ ...editDraft, thirdPrize: e.target.value })} />
                  </label>
                </div>

                <label>
                  Rule Book SOP Path (or use Upload button above)
                  <input value={editDraft.ruleBook} placeholder="/EVENT_SOP/MECH/..." onChange={(e) => setEditDraft({ ...editDraft, ruleBook: e.target.value })} />
                </label>
                <label>
                  Problem Statements PDF Path (optional)
                  <input value={editDraft.problemStatements} placeholder="/PROBLEM_STATEMENTS/..." onChange={(e) => setEditDraft({ ...editDraft, problemStatements: e.target.value })} />
                </label>

                <label className="ap-modal-full">
                  Registration Note (shown below Register button)
                  <input value={editDraft.registration} placeholder="Optional note about eligibility, kits, or on-spot reporting"
                    onChange={(e) => setEditDraft({ ...editDraft, registration: e.target.value })} />
                </label>

                <label className="ap-modal-full">
                  WhatsApp Group Invite Link (sent in confirmation email &amp; Profile)
                  <input type="url" value={editDraft.waLink} placeholder="https://chat.whatsapp.com/..."
                    onChange={(e) => setEditDraft({ ...editDraft, waLink: e.target.value })} />
                </label>
              </div>
            )}

            {editTab === 'content' && (
              <div className="ap-modal-grid">
                <label className="ap-modal-full">
                  About the Event (Description)
                  <textarea rows={5} value={editDraft.description}
                    onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })} />
                </label>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: '#0f172a' }}>Rounds / Format ({editDraft.rounds.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => setEditDraft({ ...editDraft, rounds: [...editDraft.rounds, { name: `Round ${editDraft.rounds.length + 1}`, details: '' }] })}>
                      + Add Round
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.rounds.map((r, i) => (
                      <div key={i} className="ap-repeat-row">
                        <input placeholder="Round title" value={r.name}
                          onChange={(e) => updateListPerson('rounds', i, 'name', e.target.value)} />
                        <input placeholder="Round description" value={r.details}
                          onChange={(e) => updateListPerson('rounds', i, 'details', e.target.value)} />
                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 10px' }}
                          onClick={() => removeListPerson('rounds', i)}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="ap-modal-full">
                  Highlights (shown in sidebar card, one per line)
                  <textarea rows={3} value={editDraft.highlightsText}
                    onChange={(e) => setEditDraft({ ...editDraft, highlightsText: e.target.value })} />
                </label>
              </div>
            )}

            {editTab === 'coordinators' && (
              <div className="ap-modal-grid">
                <label className="ap-modal-full">
                  Faculty SPOC Name
                  <input value={editDraft.facultySpoc} placeholder="Dr. / Prof. ..."
                    onChange={(e) => setEditDraft({ ...editDraft, facultySpoc: e.target.value })} />
                </label>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: '#0f172a' }}>Faculty Coordinators ({editDraft.facultyCoordinators.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('facultyCoordinators', { name: '', details: '', photo: '', designation: '' })}>
                      + Add Faculty
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.facultyCoordinators.map((p, i) => (
                      <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) auto' }}>
                        <input placeholder="Name" value={p.name}
                          onChange={(e) => updateListPerson('facultyCoordinators', i, 'name', e.target.value)} />
                        <input placeholder="Details (e.g. ph: 9492298254)" value={p.details}
                          onChange={(e) => updateListPerson('facultyCoordinators', i, 'details', e.target.value)} />
                        <input placeholder="Photo path (e.g. /Assets/faculty/52202.webp)" value={p.photo || ''}
                          onChange={(e) => updateListPerson('facultyCoordinators', i, 'photo', e.target.value)} />
                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 10px' }}
                          onClick={() => removeListPerson('facultyCoordinators', i)}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: '#0f172a' }}>Student Coordinators ({editDraft.studentCoordinators.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('studentCoordinators', { name: '', details: '' })}>
                      + Add Student
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.studentCoordinators.map((p, i) => (
                      <div key={i} className="ap-repeat-row">
                        <input placeholder="Name" value={p.name}
                          onChange={(e) => updateListPerson('studentCoordinators', i, 'name', e.target.value)} />
                        <input placeholder="Details (e.g. 3rd year, ph: 9110705452)" value={p.details}
                          onChange={(e) => updateListPerson('studentCoordinators', i, 'details', e.target.value)} />
                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 10px' }}
                          onClick={() => removeListPerson('studentCoordinators', i)}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: '#0f172a' }}>External Judges ({editDraft.externalJudges.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('externalJudges', { name: '', details: '' })}>
                      + Add Judge
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.externalJudges.map((p, i) => (
                      <div key={i} className="ap-repeat-row">
                        <input placeholder="Name" value={p.name}
                          onChange={(e) => updateListPerson('externalJudges', i, 'name', e.target.value)} />
                        <input placeholder="Details / affiliation" value={p.details}
                          onChange={(e) => updateListPerson('externalJudges', i, 'details', e.target.value)} />
                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 10px' }}
                          onClick={() => removeListPerson('externalJudges', i)}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="cd-actions" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e2e8f0', justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditDraft(null)} disabled={savingModal}>Cancel</button>
              <button type="submit" className="cd-btn" disabled={savingModal}>
                {savingModal ? 'Saving Live…' : 'Save Event Details Live'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminSettings;
