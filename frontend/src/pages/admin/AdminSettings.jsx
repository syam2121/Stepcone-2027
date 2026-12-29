import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import { resolveRuleBookUrl } from '../../utils/exportTools.js';
import { posterFor } from '../../utils/eventPosters.js';
import { refreshContentOverrides } from '../../utils/contentOverride.js';
import { PASS_DEFAULTS } from '../../utils/passPrices.js';
import { DEFAULT_STUDENT_BODIES, logoUrl } from '../../utils/studentBodies.js';
import { DEFAULT_SOCIAL_LINKS, SOCIAL_FIELDS, DEFAULT_NAVX_LINK } from '../../utils/socialLinks.js';
import { DEFAULT_ANNOUNCEMENTS, safeAnnouncementUrl } from '../../utils/announcements.js';
import AnnouncementBar from '../../Components/AnnouncementBar.jsx';

// Any picture the browser can open -> WebP (max 512 px on the longest side, transparency kept).
const toWebp = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 512 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    c.toBlob((b) => (b && b.type === 'image/webp' ? resolve(b) : reject(new Error('nowebp'))), 'image/webp', 0.9);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('badimage')); };
  img.src = url;
});

const ADMIN_API = `${BASE}stepcone_backend/admin_api/index.php`;
const DEPTS = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];
const CATEGORY_CHOICES = [
  ['central', 'Central'],
  ['signature', 'Signature'],
  ['frontline', 'Frontline'],
  ['onsite', 'On-site'],
  ['workshops', 'Workshops'],
];
const DEFAULT_HELP_DESK = [
  { name: 'P. Khyathi Hasini', role: 'Vice-President', phone: '+91 80744 74892' },
  { name: 'V. V. Pavan Naidu', role: 'Joint Secretary 4', phone: '+91 94942 75867' },
];

const DEFAULT_CFG = {
  theme: { primary: '#2563eb', secondary: '#f97316', accent: '#10b981', centralBg: '#060a12', centralAccent: '#2563eb' },
  registrations: {
    generalOpen: true,
    centralOpen: true,
    departmentsOpen: { CSE: true, IT: true, AIML: true, AIDS: true, ECE: true, EEE: true, MECH: true, CIVIL: true },
  },
  passPrices: { ...PASS_DEFAULTS },
  socialLinks: { ...DEFAULT_SOCIAL_LINKS },
  navxLink: { ...DEFAULT_NAVX_LINK },
  announcements: { ...DEFAULT_ANNOUNCEMENTS },
  hiddenPages: {},
};

const SETTINGS_TABS = [
  ['events', 'Events Catalogue'],
  ['gates', 'Gates & Pricing'],
  ['marquee', 'Home Marquee & Logos'],
  ['pages', 'Pages & Contact'],
  ['theme', 'Theme & Palette'],
  ['all', 'Show All'],
];

const PAGE_VISIBILITY_FIELDS = [
  ['home', 'Home Page', '/'],
  ['events', 'Events Listing', '/events'],
  ['eventDetails', 'Event Details', '/event-details'],
  ['eventForm', 'Event Register Form', '/event-register'],
  ['checkout', 'Event Checkout', '/checkout'],
  ['generalReg', 'General Registration', '/general-registration'],
  ['bulkReg', 'Bulk Registration', '/bulk-registration'],
  ['about', 'About STEPCONE', '/about'],
  ['team', 'Team & Tech Crew', '/aboutTeam'],
  ['eventMonitors', 'Event Monitors', '/event-monitors'],
  ['councilReferrals', 'Council Referrals', '/council-referrals'],
  ['login', 'Student Login', '/login'],
  ['signup', 'Student Sign Up', '/signup'],
  ['profile', 'Student Profile', '/profile'],
  ['privacy', 'Privacy Policy', '/privacypolicy'],
  ['terms', 'Terms & Conditions', '/termsconditions'],
];

const PRICE_FIELDS = [
  ['passOnly', 'Pass only (no stay)'],
  ['withStay', 'Pass with stay'],
  ['bulkPassOnly', 'Bulk (college) pass only'],
  ['bulkWithStay', 'Bulk (college) with stay'],
];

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
    ...(withPhoto ? { photo: String(p.photo || ''), designation: String(p.designation || ''), email: String(p.email || p.mail || '') } : {}),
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
  internalTeamsTarget: ev.internalTeamsTarget ?? '',
  externalTeamsTarget: ev.externalTeamsTarget ?? '',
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
  judgingCriteriaText: toLines(ev.judgingCriteria),
  requirementsText: toLines(ev.requirements),
  eventGuidelinesText: toLines(ev.eventGuidelines),
  note: Array.isArray(ev.note) ? ev.note.join('\n') : (ev.note || ''),
  facultySpoc: ev.facultySpoc || '',
  facultyCoordinators: normalizePeople(ev.facultyCoordinators, true),
  studentCoordinators: normalizePeople(ev.studentCoordinators, true),
  externalJudges: normalizePeople(ev.externalJudges, false),
});

const AdminSettings = ({ focusEvent = '', initialTab = '' }) => {
  const autoOpenedRef = useRef('');
  const [settingsTab, setSettingsTab] = useState(() => {
    if (focusEvent) return 'events';
    if (SETTINGS_TABS.some(([k]) => k === initialTab)) return initialTab;
    return 'events';
  });
  useEffect(() => {
    if (focusEvent) setSettingsTab('events');
    else if (SETTINGS_TABS.some(([k]) => k === initialTab)) setSettingsTab(initialTab);
  }, [focusEvent, initialTab]);
  const showTab = (id) => settingsTab === 'all' || settingsTab === id;
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [cfgRev, setCfgRev] = useState('none');
  const [eventsData, setEventsData] = useState(null);
  const [eventsRev, setEventsRev] = useState('none');
  const [evSearch, setEvSearch] = useState('');
  const [evDept, setEvDept] = useState('ALL');
  const [evCategory, setEvCategory] = useState('ALL');
  const [evStatus, setEvStatus] = useState('ALL');
  const [selectedEvKeys, setSelectedEvKeys] = useState([]);
  const [bulkCapInput, setBulkCapInput] = useState('');
  const [liveTeamCounts, setLiveTeamCounts] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [savingEvents, setSavingEvents] = useState(false);
  const [uploadingEv, setUploadingEv] = useState('');
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingCoordKey, setUploadingCoordKey] = useState('');
  const [waLinks, setWaLinks] = useState({});
  const [savingWa, setSavingWa] = useState(false);

  // Full Event Details Editor modal state
  const [editDraft, setEditDraft] = useState(null);
  const [editTab, setEditTab] = useState('basics'); // basics | content | coordinators
  const [savingModal, setSavingModal] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [cfgRes, evRes, waRes, sumRes] = await Promise.all([
        axios.get(`${ADMIN_API}?action=content_get&name=siteConfig`),
        axios.get(`${ADMIN_API}?action=content_get&name=events`),
        axios.get(`${BASE}stepcone_backend/sc_whatsapp_links.php`).catch(() => ({ data: { links: {} } })),
        axios.get(`${ADMIN_API}?action=events_summary`).catch(() => ({ data: { events: [] } })),
      ]);
      if (waRes?.data?.links && typeof waRes.data.links === 'object' && !Array.isArray(waRes.data.links)) setWaLinks(waRes.data.links);
      if (Array.isArray(sumRes?.data?.events)) {
        const counts = {};
        sumRes.data.events.forEach((ev) => {
          if (ev?.name) counts[ev.name] = Number(ev.paid_teams || 0);
        });
        setLiveTeamCounts(counts);
      }

      if (cfgRes.data?.data) {
        setCfg({
          ...cfgRes.data.data,
          helpDesk: Array.isArray(cfgRes.data.data.helpDesk) ? cfgRes.data.data.helpDesk : DEFAULT_HELP_DESK,
          studentBodies: Array.isArray(cfgRes.data.data.studentBodies) ? cfgRes.data.data.studentBodies : DEFAULT_STUDENT_BODIES,
          socialLinks: cfgRes.data.data.socialLinks && typeof cfgRes.data.data.socialLinks === 'object'
            ? { ...DEFAULT_SOCIAL_LINKS, ...cfgRes.data.data.socialLinks }
            : { ...DEFAULT_SOCIAL_LINKS },
          navxLink: cfgRes.data.data.navxLink && typeof cfgRes.data.data.navxLink === 'object'
            ? { ...DEFAULT_NAVX_LINK, ...cfgRes.data.data.navxLink }
            : { ...DEFAULT_NAVX_LINK },
          announcements: cfgRes.data.data.announcements && typeof cfgRes.data.data.announcements === 'object'
            ? {
              ...DEFAULT_ANNOUNCEMENTS,
              ...cfgRes.data.data.announcements,
              items: Array.isArray(cfgRes.data.data.announcements.items)
                ? cfgRes.data.data.announcements.items
                : DEFAULT_ANNOUNCEMENTS.items,
            }
            : { ...DEFAULT_ANNOUNCEMENTS },
          theme: { ...DEFAULT_CFG.theme, ...(cfgRes.data.data.theme || {}) },
          passPrices: { ...DEFAULT_CFG.passPrices, ...(cfgRes.data.data.passPrices || {}) },
          registrations: {
            ...DEFAULT_CFG.registrations,
            ...(cfgRes.data.data.registrations || {}),
            departmentsOpen: { ...DEFAULT_CFG.registrations.departmentsOpen, ...(cfgRes.data.data.registrations?.departmentsOpen || {}) },
          },
        });
      } else {
        const bundled = await fetch(`${BASE}Assets/siteConfig.json`).then((r) => r.json()).catch(() => DEFAULT_CFG);
        setCfg({
          ...bundled,
          helpDesk: Array.isArray(bundled.helpDesk) ? bundled.helpDesk : DEFAULT_HELP_DESK,
          studentBodies: Array.isArray(bundled.studentBodies) ? bundled.studentBodies : DEFAULT_STUDENT_BODIES,
          socialLinks: bundled.socialLinks && typeof bundled.socialLinks === 'object'
            ? { ...DEFAULT_SOCIAL_LINKS, ...bundled.socialLinks }
            : { ...DEFAULT_SOCIAL_LINKS },
          navxLink: bundled.navxLink && typeof bundled.navxLink === 'object'
            ? { ...DEFAULT_NAVX_LINK, ...bundled.navxLink }
            : { ...DEFAULT_NAVX_LINK },
          announcements: bundled.announcements && typeof bundled.announcements === 'object'
            ? {
              ...DEFAULT_ANNOUNCEMENTS,
              ...bundled.announcements,
              items: Array.isArray(bundled.announcements.items)
                ? bundled.announcements.items
                : DEFAULT_ANNOUNCEMENTS.items,
            }
            : { ...DEFAULT_ANNOUNCEMENTS },
          theme: { ...DEFAULT_CFG.theme, ...(bundled.theme || {}) },
          passPrices: { ...DEFAULT_CFG.passPrices, ...(bundled.passPrices || {}) },
          registrations: {
            ...DEFAULT_CFG.registrations,
            ...(bundled.registrations || {}),
            departmentsOpen: { ...DEFAULT_CFG.registrations.departmentsOpen, ...(bundled.registrations?.departmentsOpen || {}) },
          },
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

  const saveSiteConfig = async () => {
    const badPrice = PRICE_FIELDS.find(([k]) => !(Number(cfg.passPrices?.[k]) >= 1 && Number.isInteger(Number(cfg.passPrices?.[k]))));
    if (badPrice) {
      notify(`Enter a whole-rupee price for "${badPrice[1]}" before saving.`, 'error');
      return;
    }
    const desk = (cfg.helpDesk || []).map((c) => ({ name: String(c.name || '').trim(), role: String(c.role || '').trim(), phone: String(c.phone || '').trim() }))
      .filter((c) => c.name || c.role || c.phone);
    const badDesk = desk.find((c) => !c.name || c.phone.replace(/\D/g, '').length < 10);
    if (badDesk) {
      notify(`Help desk: every row needs a name and a phone number with at least 10 digits${badDesk.name ? ` (check ${badDesk.name})` : ''}.`, 'error');
      return;
    }
    const bodies = (cfg.studentBodies || []).map((b) => ({ name: String(b.name || '').trim(), logo: String(b.logo || '').trim(), link: String(b.link || '').trim() }))
      .filter((b) => b.name || b.logo || b.link);
    const noLogo = bodies.find((b) => !b.logo);
    if (noLogo) {
      notify(`Student bodies: upload a logo for ${noLogo.name || 'every row'} (or remove the row).`, 'error');
      return;
    }
    const badLink = bodies.find((b) => b.link && !/^https?:\/\/\S+$/i.test(b.link));
    if (badLink) {
      notify(`Student bodies: the link for ${badLink.name || 'a logo'} must start with https:// (or leave it empty).`, 'error');
      return;
    }
    const socialLinks = {};
    for (const [key, label] of SOCIAL_FIELDS) {
      const val = String(cfg.socialLinks?.[key] ?? '').trim();
      if (val && !/^https?:\/\/\S+$/i.test(val)) {
        notify(`Footer social links: "${label}" must start with https:// (or leave it empty to hide).`, 'error');
        return;
      }
      socialLinks[key] = val;
    }
    const navxRawUrl = String(cfg.navxLink?.url ?? '').trim();
    if (navxRawUrl && !/^https?:\/\/\S+$/i.test(navxRawUrl)) {
      notify('Footer NavX link: URL must start with https:// (or leave it empty to link to NAVX Team).', 'error');
      return;
    }
    const navxLink = {
      enabled: cfg.navxLink?.enabled !== false,
      label: String(cfg.navxLink?.label || DEFAULT_NAVX_LINK.label).trim().slice(0, 40) || DEFAULT_NAVX_LINK.label,
      url: navxRawUrl,
    };
    const rawAnn = cfg.announcements && typeof cfg.announcements === 'object' ? cfg.announcements : DEFAULT_ANNOUNCEMENTS;
    const annItems = (Array.isArray(rawAnn.items) ? rawAnn.items : [])
      .map((it) => ({
        badge: String(it?.badge || '').trim().slice(0, 16),
        text: String(it?.text || '').trim().slice(0, 260),
        url: String(it?.url || '').trim(),
        active: it?.active !== false,
      }))
      .filter((it) => it.text || it.badge || it.url);
    const badAnnText = annItems.find((it) => !it.text);
    if (badAnnText) {
      notify('Announcement Marquee: every row needs announcement text (or remove the blank row).', 'error');
      return;
    }
    const badAnnUrl = annItems.find((it) => it.url && !safeAnnouncementUrl(it.url));
    if (badAnnUrl) {
      notify(`Announcement Marquee: link for "${badAnnUrl.text.slice(0, 32)}…" must start with / or https:// (or leave empty).`, 'error');
      return;
    }
    const announcements = {
      enabled: rawAnn.enabled !== false,
      style: rawAnn.style === 'perspective' ? 'perspective' : 'ticker',
      speed: Math.min(80, Math.max(10, Math.round(Number(rawAnn.speed) || 32))),
      items: annItems.slice(0, 20),
    };
    setSavingCfg(true);
    try {
      const r = await axios.post(`${ADMIN_API}?action=content_save`, { name: 'siteConfig', data: { ...cfg, helpDesk: desk, studentBodies: bodies, socialLinks, navxLink, announcements }, rev: cfgRev });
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
          list.push({
            key: `${ci}:${di}:${ei}`,
            catIndex: ci,
            deptIndex: di,
            evIndex: ei,
            category: cat.eventType,
            dept: ev.dept || dp.dept,
            ev,
          });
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
      if (evCategory !== 'ALL' && category !== evCategory) return false;
      const closed = ev.registrationClosed === true || String(ev.registrationFee || '').toLowerCase() === 'closed';
      if (evStatus === 'open' && closed) return false;
      if (evStatus === 'closed' && !closed) return false;
      if (!q) return true;
      return String(ev.name || '').toLowerCase().includes(q)
        || String(dept || '').toLowerCase().includes(q)
        || String(category || '').toLowerCase().includes(q);
    });
  }, [flatEvents, evSearch, evDept, evCategory, evStatus]);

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

  const [uploadingLogo, setUploadingLogo] = useState(-1);
  const setBody = (i, patch) => setCfg((prev) => ({ ...prev, studentBodies: (prev.studentBodies || []).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const uploadBodyLogo = async (i, file) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) { notify('Choose a picture file (PNG, JPG, WebP, SVG…).', 'error'); return; }
    setUploadingLogo(i);
    try {
      let webp;
      try {
        webp = await toWebp(file);
      } catch (e) {
        notify(e.message === 'nowebp' ? 'This browser cannot make WebP pictures. Please use Chrome or Edge.' : 'Could not open that picture.', 'error');
        setUploadingLogo(-1);
        return;
      }
      const fd = new FormData();
      fd.append('name', (cfg.studentBodies?.[i]?.name || 'logo'));
      fd.append('logo_file', webp, 'logo.webp');
      const r = await axios.post(`${BASE}stepcone_backend/sc_upload_logo.php`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (r.data?.status === 'success' && r.data.url) {
        setBody(i, { logo: r.data.url });
        notify(`Logo converted to WebP (${Math.max(1, Math.round(webp.size / 1024))} KB). Press Save Site Configuration to publish it.`, 'ok');
      } else {
        notify(r.data?.message || 'Logo upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Logo upload failed.', 'error');
    }
    setUploadingLogo(-1);
  };

  const uploadAdminSop = async (catIndex, deptIndex, evIndex, eventName, file) => {
    if (!file) return;
    setUploadingEv(eventName);
    try {
      const fd = new FormData();
      fd.append('event_name', eventName);
      fd.append('sop_file', file);
      const r = await axios.post(`${BASE}stepcone_backend/sc_upload_sop.php`, fd, {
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
      const r = await axios.post(`${BASE}stepcone_backend/sc_upload_poster.php`, fd, {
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

  const previewPhotoUrl = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || s.startsWith(BASE) || s.startsWith('/stepcone/')) return s;
    return `${BASE}${s.replace(/^\/+/, '')}`;
  };

  const uploadCoordPhoto = async (field, idx, file) => {
    if (!file || !editDraft) return;
    const key = `${field}:${idx}`;
    setUploadingCoordKey(key);
    try {
      const fd = new FormData();
      fd.append('label', editDraft[field]?.[idx]?.name || editDraft.name || 'coord');
      fd.append('photo_file', file);
      const r = await axios.post(`${BASE}stepcone_backend/sc_upload_coord_photo.php`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (r.data?.status === 'success' && r.data.photo) {
        updateListPerson(field, idx, 'photo', r.data.photo);
        notify('Coordinator photo uploaded. Click Save Event Details Live to publish.', 'ok');
      } else {
        notify(r.data?.message || 'Photo upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Photo upload failed.', 'error');
    }
    setUploadingCoordKey('');
  };

  const saveWaLinks = async () => {
    setSavingWa(true);
    try {
      const r = await axios.post(`${BASE}stepcone_backend/sc_whatsapp_links.php`, { links: waLinks });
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

  const persistEventsData = async (nextEvents, successMessage) => {
    setSavingEvents(true);
    try {
      const r = await axios.post(`${ADMIN_API}?action=content_save`, { name: 'events', data: nextEvents, rev: eventsRev });
      if (r.data?.ok) {
        setEventsData(nextEvents);
        setEventsRev(r.data.rev);
        refreshContentOverrides(true);
        notify(successMessage, 'ok');
        return true;
      }
      notify(r.data?.error || 'Could not save events.', 'error');
    } catch (e) {
      notify(e?.response?.data?.error || 'Could not save events.', 'error');
    } finally {
      setSavingEvents(false);
    }
    return false;
  };

  const toggleAllDeptsOpen = (openState) => {
    const nextDepts = {};
    DEPTS.forEach((d) => { nextDepts[d] = !!openState; });
    setCfg((prev) => ({
      ...prev,
      registrations: { ...prev.registrations, departmentsOpen: nextDepts },
    }));
  };

  const toggleSelectEv = (key) => {
    setSelectedEvKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const allShownSelected = shownEvents.length > 0 && shownEvents.every((r) => selectedEvKeys.includes(r.key));
  const toggleSelectAllShown = () => {
    const shownKeys = shownEvents.map((r) => r.key);
    if (allShownSelected) {
      setSelectedEvKeys((prev) => prev.filter((k) => !shownKeys.includes(k)));
    } else {
      setSelectedEvKeys((prev) => Array.from(new Set([...prev, ...shownKeys])));
    }
  };

  const applyBulkEventPatch = async (patchFn, successMsg) => {
    if (!eventsData || !selectedEvKeys.length) return;
    const keySet = new Set(selectedEvKeys);
    const nextEvents = structuredClone(eventsData);
    (nextEvents.events || []).forEach((cat, ci) => {
      (cat.departments || []).forEach((dp, di) => {
        (dp.events || []).forEach((ev, ei) => {
          if (keySet.has(`${ci}:${di}:${ei}`)) patchFn(ev);
        });
      });
    });
    const ok = await persistEventsData(nextEvents, successMsg);
    if (ok) setSelectedEvKeys([]);
  };

  const executeDeleteEvents = async () => {
    if (!eventsData || !deleteConfirm?.items?.length) return;
    const keySet = new Set(deleteConfirm.items.map((x) => x.key));
    const nextEvents = structuredClone(eventsData);
    (nextEvents.events || []).forEach((cat, ci) => {
      (cat.departments || []).forEach((dp, di) => {
        if (!Array.isArray(dp.events)) return;
        dp.events = dp.events.filter((_, ei) => !keySet.has(`${ci}:${di}:${ei}`));
      });
    });
    const ok = await persistEventsData(nextEvents, `Deleted ${deleteConfirm.items.length} event(s) from catalogue.`);
    if (ok) {
      setSelectedEvKeys((prev) => prev.filter((k) => !keySet.has(k)));
      setDeleteConfirm(null);
    }
  };

  useEffect(() => {
    const targetName = String(focusEvent || '').trim();
    if (!targetName || !flatEvents.length || autoOpenedRef.current === targetName) return;
    const match = flatEvents.find((r) => String(r.ev?.name || '').trim().toLowerCase() === targetName.toLowerCase());
    if (match) {
      autoOpenedRef.current = targetName;
      setEditTab('basics');
      setEditDraft(buildEventDraft(
        match.catIndex,
        match.deptIndex,
        match.evIndex,
        match.category,
        match.dept,
        match.ev,
        waLinks[match.ev.name] || ''
      ));
    }
  }, [focusEvent, flatEvents, waLinks]);

  const openEditorModal = (row, tab = 'basics') => {
    setEditTab(tab);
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

  const openCreateModal = () => {
    const defaultCat = evCategory !== 'ALL' ? evCategory : 'central';
    const defaultDept = evDept !== 'ALL' ? evDept : 'CSE';
    setEditTab('basics');
    setEditDraft({
      ...buildEventDraft(-1, -1, -1, defaultCat, defaultDept, {
        name: '',
        dept: defaultDept,
        registrationClosed: false,
        registrationFee: '300',
        teamTarget: 50,
        minTeamSize: 1,
        teamSize: 4,
      }, ''),
      isNew: true,
    });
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
      const isNew = !!editDraft.isNew;
      const srcList = !isNew ? nextEvents.events[editDraft.catIndex].departments[editDraft.deptIndex].events : null;
      const target = isNew ? {} : srcList[editDraft.evIndex];

      target.name = cleanName;
      target.dept = editDraft.dept.trim();
      target.registrationClosed = !!editDraft.registrationClosed;
      target.registrationOpen = !editDraft.registrationClosed;
      target.registrationFee = String(editDraft.registrationFee ?? '').trim();
      target.feeUnit = editDraft.feeUnit.trim();
      target.teamTarget = Math.max(0, Number(editDraft.teamTarget) || 0);
      if (editDraft.internalTeamsTarget !== '' && editDraft.internalTeamsTarget !== null) {
        target.internalTeamsTarget = Math.max(0, Number(editDraft.internalTeamsTarget) || 0);
      } else {
        delete target.internalTeamsTarget;
      }
      if (editDraft.externalTeamsTarget !== '' && editDraft.externalTeamsTarget !== null) {
        target.externalTeamsTarget = Math.max(0, Number(editDraft.externalTeamsTarget) || 0);
      } else {
        delete target.externalTeamsTarget;
      }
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
      const jc = fromLines(editDraft.judgingCriteriaText);
      if (jc.length) target.judgingCriteria = jc; else delete target.judgingCriteria;
      const reqs = fromLines(editDraft.requirementsText);
      if (reqs.length) target.requirements = reqs; else delete target.requirements;
      const gl = fromLines(editDraft.eventGuidelinesText);
      if (gl.length) target.eventGuidelines = gl; else delete target.eventGuidelines;
      const noteClean = String(editDraft.note || '').trim();
      if (noteClean) target.note = noteClean; else delete target.note;
      target.facultySpoc = editDraft.facultySpoc.trim();
      target.facultyCoordinators = editDraft.facultyCoordinators
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({
          name: p.name.trim(),
          details: p.details.trim(),
          ...(p.email?.trim() ? { email: p.email.trim() } : {}),
          ...(p.photo?.trim() ? { photo: p.photo.trim() } : {}),
          ...(p.designation?.trim() ? { designation: p.designation.trim() } : {}),
        }));
      target.studentCoordinators = editDraft.studentCoordinators
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({
          name: p.name.trim(),
          details: p.details.trim(),
          ...(p.email?.trim() ? { email: p.email.trim() } : {}),
          ...(p.photo?.trim() ? { photo: p.photo.trim() } : {}),
          ...(p.designation?.trim() ? { designation: p.designation.trim() } : {}),
        }));
      target.externalJudges = editDraft.externalJudges
        .filter((p) => p.name.trim() || p.details.trim())
        .map((p) => ({ name: p.name.trim(), details: p.details.trim() }));

      const srcDeptObj = !isNew ? nextEvents.events[editDraft.catIndex]?.departments?.[editDraft.deptIndex] : null;
      const srcDeptName = String(srcDeptObj?.dept || '').trim();
      const normDeptBucket = (raw) => {
        const u = String(raw || '').toUpperCase().replace(/[\s_()]+/g, '');
        if (u.includes('CSE') || u.includes('AIML') || u.includes('AI&ML') || u.includes('AIDS') || u.includes('AI&DS') || u === 'IT' || u.includes('SOAC')) {
          return 'CSE/IT/AI&ML/AI&DS';
        }
        if (u.includes('MECH')) return 'MECH';
        if (u.includes('CIVIL')) return 'CIVIL';
        if (u.includes('ECE')) return 'ECE';
        if (u.includes('EEE')) return 'EEE';
        if (u.includes('CENTRAL')) return 'CENTRAL';
        return String(raw || '').trim();
      };
      const targetDeptKey = normDeptBucket(target.dept || srcDeptName || 'CENTRAL') || 'CENTRAL';
      const catChanged = !!(editDraft.category && editDraft.category !== editDraft.origCategory);
      const deptChanged = !isNew && srcDeptName !== '' && normDeptBucket(srcDeptName).toLowerCase() !== targetDeptKey.toLowerCase();

      if (isNew || catChanged || deptChanged) {
        if (!isNew && srcList) srcList.splice(editDraft.evIndex, 1);
        const catKey = editDraft.category || editDraft.origCategory || 'central';
        let destCat = nextEvents.events.find((c) => c.eventType === catKey);
        if (!destCat) {
          destCat = { eventType: catKey, departments: [] };
          nextEvents.events.push(destCat);
        }
        if (!Array.isArray(destCat.departments)) destCat.departments = [];
        // Never fall back to destCat.departments[0] (which wrongly moved CSE/EEE events into CIVIL).
        let destDept = destCat.departments.find((dp) => normDeptBucket(dp.dept).toLowerCase() === targetDeptKey.toLowerCase());
        if (!destDept) {
          destDept = { dept: targetDeptKey, events: [] };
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

      if (!isNew && editDraft.origName && cleanName !== editDraft.origName) {
        await axios.post(`${BASE}stepcone_backend/sc_rename_event.php`, {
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
        const wr = await axios.post(`${BASE}stepcone_backend/sc_whatsapp_links.php`, { links: nextWaMap }).catch(() => null);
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
  const moveListPerson = (field, idx, dir) => {
    setEditDraft((prev) => {
      const next = [...prev[field]];
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= next.length) return prev;
      [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      return { ...prev, [field]: next };
    });
  };

  return (
    <div>
      <div className="ap-page-head">
        <div>
          <h1>Site Settings, Marquee, Gates &amp; Events</h1>
          <p className="ap-page-sub">
            Organized controls for the events catalogue, registration gates, home page announcement marquee, student bodies, page visibility, footer contacts, and theme palette.
          </p>
        </div>
      </div>

      <div className="cd-actions" role="tablist" aria-label="Settings sections" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        {SETTINGS_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={settingsTab === id}
            className={`cd-btn ${settingsTab === id ? '' : 'cd-btn--ghost'}`}
            style={{ padding: '7px 14px', fontSize: '.84rem' }}
            onClick={() => setSettingsTab(id)}
          >
            {id === 'events' ? `${label} (${flatEvents.length})` : label}
          </button>
        ))}
      </div>

      {/* Site Configuration Card (Gates, Pricing, Marquee, Logos, Pages, Contact, Palette) */}
      {(showTab('gates') || showTab('marquee') || showTab('pages') || showTab('theme')) && (
      <section className="cd-card">
        <div className="cd-head">
          <div>
            <h2>
              {settingsTab === 'gates' && 'Registration Gates & Pass Pricing'}
              {settingsTab === 'marquee' && 'Home Page Announcement Marquee & Logos'}
              {settingsTab === 'pages' && 'Website Page Visibility & Footer Contacts'}
              {settingsTab === 'theme' && 'Central Theme & Colour Palette'}
              {settingsTab === 'all' && 'Site Configuration, Marquee, Gates & Palette'}
            </h2>
            <p className="cd-sub" style={{ marginBottom: 0 }}>Saved live into <code>siteConfig.json</code> override and applied across the website and PHP payment gateways.</p>
          </div>
          <button type="button" className="cd-btn" onClick={saveSiteConfig} disabled={savingCfg}>
            {savingCfg ? 'Saving…' : 'Save Site Configuration'}
          </button>
        </div>

        {showTab('gates') && (
        <div className="cd-sublist-box">
          <strong>General Pass Prices (₹)</strong>
          <p className="cd-sub" style={{ margin: '4px 0 10px' }}>Used by the General Registration page, the payment gateway, admin tools, stats and emails. Students who already paid keep the package they bought; change a price, then press Save Site Configuration.</p>
          <div className="cd-cov-grid" style={{ marginBottom: 0 }}>
            {PRICE_FIELDS.map(([key, label]) => (
              <label key={key} htmlFor={`price-${key}`} style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
                {label}
                <input id={`price-${key}`} name={`price_${key}`} type="number" min="1" step="1" inputMode="numeric"
                  value={cfg.passPrices?.[key] ?? ''}
                  onChange={(e) => setCfg({ ...cfg, passPrices: { ...cfg.passPrices, [key]: e.target.value === '' ? '' : Math.max(1, Math.round(Number(e.target.value))) } })} />
              </label>
            ))}
          </div>
        </div>
        )}

        {showTab('pages') && (
        <>
        <div className="cd-sublist-box">
          <strong>Footer Help Desk Numbers</strong>
          <p className="cd-sub" style={{ margin: '4px 0 10px' }}>Shown in the Contact column of the footer on every page, and in the FAQ answer &quot;How can I raise a query?&quot;. Phone numbers become tap-to-call links. Edit, then press Save Site Configuration.</p>
          {(cfg.helpDesk || []).map((c, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,1.3fr) minmax(120px,1fr) minmax(140px,1fr) auto', gap: 8, alignItems: 'end', marginBottom: 8 }}>
              {[['name', 'Name', 'P. Khyathi Hasini'], ['role', 'Role (optional)', 'Vice-President'], ['phone', 'Phone', '+91 80744 74892']].map(([k, label, ph]) => (
                <label key={k} htmlFor={`hd-${k}-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
                  {label}
                  <input id={`hd-${k}-${i}`} name={`helpdesk_${k}_${i}`} value={c[k] || ''} placeholder={ph} inputMode={k === 'phone' ? 'tel' : undefined}
                    onChange={(e) => setCfg({ ...cfg, helpDesk: cfg.helpDesk.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) })} />
                </label>
              ))}
              <div className="cd-actions" style={{ gap: 4 }}>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '6px 9px' }} disabled={i === 0} aria-label={`Move ${c.name || 'row'} up`}
                  onClick={() => { const l = [...cfg.helpDesk]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setCfg({ ...cfg, helpDesk: l }); }}>↑</button>
                <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 9px' }} aria-label={`Remove ${c.name || 'row'}`}
                  onClick={() => setCfg({ ...cfg, helpDesk: cfg.helpDesk.filter((_, j) => j !== i) })}>Remove</button>
              </div>
            </div>
          ))}
          {(cfg.helpDesk || []).length === 0 && <p className="cd-sub">No numbers: the footer will show only the email addresses.</p>}
          <button type="button" className="cd-btn cd-btn--ghost" style={{ marginTop: 4 }}
            onClick={() => setCfg({ ...cfg, helpDesk: [...(cfg.helpDesk || []), { name: '', role: '', phone: '' }] })}>+ Add number</button>
        </div>

        <div className="cd-sublist-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <strong>Hide / Show Website Pages</strong>
            <div className="cd-actions" style={{ gap: 6 }}>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                onClick={() => setCfg({ ...cfg, hiddenPages: {} })}>Show All Pages</button>
              <button type="button" className="cd-btn" style={{ padding: '4px 12px', fontSize: '.78rem' }}
                onClick={saveSiteConfig} disabled={savingCfg}>{savingCfg ? 'Saving…' : 'Save Pages'}</button>
            </div>
          </div>
          <p className="cd-sub" style={{ margin: '0 0 10px' }}>
            Click any page to hide or show it on the live website. Hidden pages completely disappear from the <strong>Navbar</strong>, mobile menu, and <strong>Footer</strong> — and direct URL visits redirect smoothly to the home page (no error screen). (<code>/admin</code>, <code>/spocs</code>, and <code>/treasurer</code> stay accessible so you are never locked out.)
          </p>
          <div className="cd-cov-grid" style={{ marginBottom: 0 }}>
            {PAGE_VISIBILITY_FIELDS.map(([key, label, path]) => {
              const hidden = Boolean(cfg.hiddenPages?.[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCfg((prev) => ({
                    ...prev,
                    hiddenPages: { ...(prev.hiddenPages || {}), [key]: !hidden },
                  }))}
                  className={`cd-cov-item ${hidden ? 'is-missing' : 'is-covered'}`}
                  aria-pressed={hidden}
                >
                  <strong style={{ fontSize: '.88rem', color: 'var(--ap-ink)' }}>{label}</strong>
                  <span style={{ fontSize: '.74rem', color: 'var(--ap-text-3)' }}>{path}</span>
                  <span style={{ fontSize: '.76rem', fontWeight: 700, color: hidden ? 'var(--ap-red)' : 'var(--ap-ok)' }}>
                    {hidden ? 'HIDDEN (Click to Show)' : 'VISIBLE (Click to Hide)'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="cd-sublist-box">
          <strong>Footer Social Media Links</strong>
          <p className="cd-sub" style={{ margin: '4px 0 10px' }}>The Instagram, X (Twitter), LinkedIn, and Facebook icon buttons in the footer on every page. Leave any link blank to hide that icon, then press Save Site Configuration.</p>
          <div className="cd-grid" style={{ gap: 10 }}>
            {SOCIAL_FIELDS.map(([key, label, , placeholder]) => {
              const val = cfg.socialLinks?.[key] ?? '';
              const valid = /^https?:\/\/\S+$/i.test(String(val).trim());
              return (
                <label key={key} htmlFor={`social-${key}`} style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
                  <span>
                    {label}{' '}
                    {valid && (
                      <a href={String(val).trim()} target="_blank" rel="noopener noreferrer" style={{ fontSize: '.76rem', fontWeight: 600 }}>
                        Test ↗
                      </a>
                    )}
                  </span>
                  <input
                    id={`social-${key}`}
                    name={`social_${key}`}
                    type="url"
                    value={val}
                    placeholder={placeholder}
                    onChange={(e) => setCfg({ ...cfg, socialLinks: { ...(cfg.socialLinks || {}), [key]: e.target.value } })}
                  />
                </label>
              );
            })}
          </div>
        </div>

        <div className="cd-sublist-box">
          <strong>Footer NavX Campus Navigation Button</strong>
          <p className="cd-sub" style={{ margin: '4px 0 10px' }}>Shown as a styled compass pill button next to &quot;Get directions&quot; in the Visit column of the footer. Paste the external NavX app URL below (leave blank to link to the NAVX Team section), then press Save Site Configuration.</p>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '.86rem', fontWeight: 600, marginBottom: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={cfg.navxLink?.enabled !== false}
              onChange={(e) => setCfg({ ...cfg, navxLink: { ...DEFAULT_NAVX_LINK, ...(cfg.navxLink || {}), enabled: e.target.checked } })}
            />
            Show NavX button in footer <span style={{ fontWeight: 400, color: 'var(--ap-text-2)' }}>(only shown when an external URL is set or NAVX Team has members)</span>
          </label>
          <div className="cd-grid" style={{ gap: 10 }}>
            <label htmlFor="navx-label" style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
              Button Label
              <input
                id="navx-label"
                name="navx_label"
                type="text"
                maxLength={40}
                value={cfg.navxLink?.label ?? DEFAULT_NAVX_LINK.label}
                placeholder="Explore NavX"
                onChange={(e) => setCfg({ ...cfg, navxLink: { ...DEFAULT_NAVX_LINK, ...(cfg.navxLink || {}), label: e.target.value } })}
              />
            </label>
            <label htmlFor="navx-url" style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
              <span>
                NavX External URL{' '}
                {/^https?:\/\/\S+$/i.test(String(cfg.navxLink?.url || '').trim()) && (
                  <a href={String(cfg.navxLink.url).trim()} target="_blank" rel="noopener noreferrer" style={{ fontSize: '.76rem', fontWeight: 600 }}>
                    Test ↗
                  </a>
                )}
              </span>
              <input
                id="navx-url"
                name="navx_url"
                type="url"
                value={cfg.navxLink?.url ?? ''}
                placeholder="https://navx.example.com/"
                onChange={(e) => setCfg({ ...cfg, navxLink: { ...DEFAULT_NAVX_LINK, ...(cfg.navxLink || {}), url: e.target.value } })}
              />
            </label>
          </div>
        </div>
        </>
        )}

        {showTab('marquee') && (
        <>
        <div className="cd-sublist-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
            <strong>Home Page Scrolling Announcement Bar / Marquee</strong>
            <label className="cd-check" htmlFor="ann-enabled" style={{ margin: 0 }}>
              <input
                id="ann-enabled"
                type="checkbox"
                checked={cfg.announcements?.enabled !== false}
                onChange={(e) => setCfg({
                  ...cfg,
                  announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), enabled: e.target.checked },
                })}
              />
              Show bar on Home Page
            </label>
          </div>
          <p className="cd-sub" style={{ margin: '0 0 12px' }}>
            Appears pinned at the very top of the Home Page (above the navbar). Add clickable links (internal like <code>/events?view=all</code> or external <code>https://…</code>), pick Classic Ticker or 3D Perspective Marquee, adjust scroll speed, then press <strong>Save Site Configuration</strong>.
          </p>

          <div className="cd-grid" style={{ gap: 12, marginBottom: 12 }}>
            <label htmlFor="ann-style" style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
              Display Style
              <select
                id="ann-style"
                value={cfg.announcements?.style === 'perspective' ? 'perspective' : 'ticker'}
                onChange={(e) => setCfg({
                  ...cfg,
                  announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), style: e.target.value },
                })}
              >
                <option value="ticker">Classic Ticker Bar (black strip + red NEW badge)</option>
                <option value="perspective">3D Perspective Marquee (angled animated ribbon)</option>
              </select>
            </label>
            <label htmlFor="ann-speed" style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
              Scroll Loop Duration: {Number(cfg.announcements?.speed) || 32}s ({(Number(cfg.announcements?.speed) || 32) <= 20 ? 'Fast' : (Number(cfg.announcements?.speed) || 32) >= 50 ? 'Slow' : 'Balanced'})
              <input
                id="ann-speed"
                type="range"
                min={10}
                max={80}
                step={2}
                value={Number(cfg.announcements?.speed) || 32}
                onChange={(e) => setCfg({
                  ...cfg,
                  announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), speed: Number(e.target.value) },
                })}
              />
            </label>
          </div>

          <div style={{ marginBottom: 14, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--ap-line)' }}>
            <div style={{ fontSize: '.72rem', fontWeight: 700, padding: '4px 10px', background: 'var(--ap-surface-2, rgba(148,163,184,.12))', color: 'var(--ap-text-2)' }}>
              LIVE PREVIEW (hover to pause)
            </div>
            <AnnouncementBar
              configOverride={{
                enabled: true,
                style: cfg.announcements?.style === 'perspective' ? 'perspective' : 'ticker',
                speed: Number(cfg.announcements?.speed) || 32,
                items: (cfg.announcements?.items || []).filter((it) => it?.text),
              }}
            />
          </div>

          {(cfg.announcements?.items || []).map((it, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '88px minmax(180px,2fr) minmax(150px,1.2fr) auto', gap: 8, alignItems: 'end', marginBottom: 10 }}>
              <label htmlFor={`ann-badge-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.82rem', fontWeight: 600 }}>
                Badge
                <input
                  id={`ann-badge-${i}`}
                  maxLength={16}
                  value={it.badge || ''}
                  placeholder="NEW"
                  onChange={(e) => {
                    const next = [...(cfg.announcements?.items || [])];
                    next[i] = { ...next[i], badge: e.target.value };
                    setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                  }}
                />
              </label>
              <label htmlFor={`ann-text-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.82rem', fontWeight: 600 }}>
                Announcement Text
                <input
                  id={`ann-text-${i}`}
                  maxLength={260}
                  value={it.text || ''}
                  placeholder="Registration deadline extended to…"
                  onChange={(e) => {
                    const next = [...(cfg.announcements?.items || [])];
                    next[i] = { ...next[i], text: e.target.value };
                    setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                  }}
                />
              </label>
              <label htmlFor={`ann-url-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.82rem', fontWeight: 600 }}>
                Link URL (optional)
                <input
                  id={`ann-url-${i}`}
                  maxLength={400}
                  value={it.url || ''}
                  placeholder="/events?view=all or https://…"
                  onChange={(e) => {
                    const next = [...(cfg.announcements?.items || [])];
                    next[i] = { ...next[i], url: e.target.value };
                    setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                  }}
                />
              </label>
              <div className="cd-actions" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <label className="cd-check" style={{ margin: 0, fontSize: '.78rem' }} title="Active">
                  <input
                    type="checkbox"
                    checked={it.active !== false}
                    onChange={(e) => {
                      const next = [...(cfg.announcements?.items || [])];
                      next[i] = { ...next[i], active: e.target.checked };
                      setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                    }}
                  />
                  On
                </label>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '6px 9px' }} disabled={i === 0} aria-label="Move up"
                  onClick={() => {
                    const next = [...(cfg.announcements?.items || [])];
                    [next[i - 1], next[i]] = [next[i], next[i - 1]];
                    setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                  }}>↑</button>
                <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 9px' }} aria-label="Remove announcement"
                  onClick={() => {
                    const next = (cfg.announcements?.items || []).filter((_, j) => j !== i);
                    setCfg({ ...cfg, announcements: { ...DEFAULT_ANNOUNCEMENTS, ...(cfg.announcements || {}), items: next } });
                  }}>Remove</button>
              </div>
            </div>
          ))}
          {(cfg.announcements?.items || []).length === 0 && (
            <p className="cd-sub">No announcements yet — the bar will stay hidden on the home page.</p>
          )}
          <button
            type="button"
            className="cd-btn cd-btn--ghost"
            style={{ marginTop: 4 }}
            disabled={(cfg.announcements?.items || []).length >= 20}
            onClick={() => setCfg({
              ...cfg,
              announcements: {
                ...DEFAULT_ANNOUNCEMENTS,
                ...(cfg.announcements || {}),
                items: [...(cfg.announcements?.items || []), { badge: 'NEW', text: '', url: '', active: true }],
              },
            })}
          >
            + Add Announcement
          </button>
        </div>

        <div className="cd-sublist-box">
          <strong>Home Page: Student Bodies Logos</strong>
          <p className="cd-sub" style={{ margin: '4px 0 10px' }}>The round logos in &quot;Our Professional Student Bodies&quot; on the home page (first half in the top row, the rest below). Upload any PNG / JPG / WebP / SVG: it is converted to WebP automatically. The link opens when a visitor taps the logo (Instagram, website…); leave it empty for no link. Edit, then press Save Site Configuration.</p>
          {(cfg.studentBodies || []).map((b, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px minmax(120px,.9fr) minmax(180px,1.6fr) auto', gap: 8, alignItems: 'end', marginBottom: 10 }}>
              <div style={{ width: 56, height: 56, borderRadius: '50%', border: '1px solid var(--ap-border, #cbd5e1)', background: `#fff ${b.logo ? `url("${logoUrl(b.logo)}")` : ''} center / contain no-repeat` }}
                role="img" aria-label={b.logo ? `${b.name || 'Logo'} preview` : 'No logo yet'} />
              <label htmlFor={`sb-name-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
                Name
                <input id={`sb-name-${i}`} name={`sb_name_${i}`} value={b.name || ''} placeholder="ISTE" onChange={(e) => setBody(i, { name: e.target.value })} />
              </label>
              <label htmlFor={`sb-link-${i}`} style={{ display: 'grid', gap: 4, fontSize: '.85rem', fontWeight: 600 }}>
                Link (button)
                <input id={`sb-link-${i}`} name={`sb_link_${i}`} type="url" value={b.link || ''} placeholder="https://www.instagram.com/…" onChange={(e) => setBody(i, { link: e.target.value })} />
              </label>
              <div className="cd-actions" style={{ gap: 4, flexWrap: 'wrap' }}>
                <label className="cd-btn cd-btn--ghost" style={{ padding: '6px 9px', cursor: uploadingLogo === i ? 'wait' : 'pointer' }}>
                  {uploadingLogo === i ? 'Converting…' : b.logo ? 'Change logo' : 'Upload logo'}
                  <input type="file" accept="image/*" hidden disabled={uploadingLogo !== -1}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadBodyLogo(i, f); }} />
                </label>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '6px 9px' }} disabled={i === 0} aria-label={`Move ${b.name || 'logo'} up`}
                  onClick={() => { const l = [...cfg.studentBodies]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setCfg({ ...cfg, studentBodies: l }); }}>↑</button>
                <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 9px' }} aria-label={`Remove ${b.name || 'logo'}`}
                  onClick={() => setCfg({ ...cfg, studentBodies: cfg.studentBodies.filter((_, j) => j !== i) })}>Remove</button>
              </div>
            </div>
          ))}
          {(cfg.studentBodies || []).length === 0 && <p className="cd-sub">No logos: the section is hidden on the home page.</p>}
          <button type="button" className="cd-btn cd-btn--ghost" style={{ marginTop: 4 }}
            onClick={() => setCfg({ ...cfg, studentBodies: [...(cfg.studentBodies || []), { name: '', logo: '', link: '' }] })}>+ Add logo</button>
        </div>
        </>
        )}

        {showTab('gates') && (
        <div className="cd-sublist-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <strong>Category &amp; Department Registration Switches</strong>
            <div className="cd-actions" style={{ gap: 6 }}>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                onClick={() => toggleAllDeptsOpen(true)}>Open All Depts</button>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                onClick={() => toggleAllDeptsOpen(false)}>Close All Depts</button>
            </div>
          </div>
          <div className="cd-actions" style={{ gap: 18 }}>
            <label className="cd-check" htmlFor="gate-general">
              <input id="gate-general" type="checkbox" checked={!!cfg.registrations.generalOpen}
                onChange={(e) => setCfg({ ...cfg, registrations: { ...cfg.registrations, generalOpen: e.target.checked } })} />
              General Registration Open (₹{cfg.passPrices?.passOnly} pass / ₹{cfg.passPrices?.withStay} with stay)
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
                <label key={d} className="cd-check" htmlFor={`gate-dept-${d}`} style={{ background: 'var(--ap-card)', padding: '8px 12px', borderRadius: 10, border: '1px solid var(--ap-line)' }}>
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
        )}

        {showTab('theme') && (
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
                    style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: '1px solid var(--ap-line-strong)', cursor: 'pointer', flexShrink: 0 }} />
                  <input id={`theme-${key}`} value={cfg.theme[key] || ''}
                    onChange={(e) => setCfg({ ...cfg, theme: { ...cfg.theme, [key]: e.target.value } })} />
                </div>
              </label>
            ))}
          </div>
        </div>
        )}
      </section>
      )}

      {/* Event-wise Registration, Poster Colors, WhatsApp Links, SOPs & Full Details */}
      {showTab('events') && (
      <section className="cd-card">
        <div className="cd-head">
          <div>
            <h2>Events Catalogue &amp; Page Content ({flatEvents.length} Events)</h2>
            <p className="cd-sub" style={{ marginBottom: 0 }}>
              Quick-edit status, fees, slot caps, poster colors, WhatsApp invite links, and SOPs — or click <strong>Edit Details</strong> to edit Category, Title, Department, Overnight flag, Schedule, Date, Time, Duration, Venue, Team Size, Prizes, Poster, Rounds, Description, and Coordinators.
            </p>
          </div>
          <div className="cd-actions">
            <button type="button" className="cd-btn cd-btn--ghost" onClick={openCreateModal} disabled={!eventsData}>
              + Add New Event
            </button>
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
          <select id="adm-ev-cat" value={evCategory} onChange={(e) => setEvCategory(e.target.value)} aria-label="Filter by category">
            <option value="ALL">All Categories</option>
            {CATEGORY_CHOICES.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
          </select>
          <select id="adm-ev-status" value={evStatus} onChange={(e) => setEvStatus(e.target.value)} aria-label="Filter by status">
            <option value="ALL">Open &amp; Closed</option>
            <option value="open">Open Only</option>
            <option value="closed">Closed Only</option>
          </select>
        </div>

        {selectedEvKeys.length > 0 && (
          <div className="cd-sublist-box" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <strong>{selectedEvKeys.length} selected</strong>
            <button type="button" className="cd-btn cd-btn--green" style={{ padding: '5px 11px', fontSize: '.8rem' }}
              disabled={savingEvents}
              onClick={() => applyBulkEventPatch((ev) => { ev.registrationClosed = false; ev.registrationOpen = true; }, `Opened ${selectedEvKeys.length} event(s).`)}>
              Open Selected
            </button>
            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem' }}
              disabled={savingEvents}
              onClick={() => applyBulkEventPatch((ev) => { ev.registrationClosed = true; ev.registrationOpen = false; }, `Closed ${selectedEvKeys.length} event(s).`)}>
              Close Selected
            </button>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="number" min={0} placeholder="Slot cap" value={bulkCapInput} onChange={(e) => setBulkCapInput(e.target.value)}
                style={{ width: 84, padding: '4px 8px' }} aria-label="Bulk slot cap" />
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem' }}
                disabled={savingEvents || bulkCapInput === ''}
                onClick={() => {
                  const cap = Math.max(0, Number(bulkCapInput) || 0);
                  applyBulkEventPatch((ev) => { ev.teamTarget = cap; }, `Set slot cap to ${cap} for ${selectedEvKeys.length} event(s).`);
                }}>
                Apply Cap
              </button>
            </div>
            <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 11px', fontSize: '.8rem' }}
              disabled={savingEvents}
              onClick={() => {
                const items = flatEvents.filter((r) => selectedEvKeys.includes(r.key)).map((r) => ({ key: r.key, name: r.ev.name }));
                if (items.length) setDeleteConfirm({ items });
              }}>
              Delete Selected
            </button>
            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 10px', fontSize: '.8rem', marginLeft: 'auto' }}
              onClick={() => setSelectedEvKeys([])}>
              Clear
            </button>
          </div>
        )}

        <div className="cd-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input type="checkbox" checked={allShownSelected} onChange={toggleSelectAllShown} aria-label="Select all visible events" />
                </th>
                <th>Dept</th><th>Category</th><th>Event Name</th><th>Status</th><th>Fee (₹)</th><th>Live / Slot Cap</th><th>Poster Color</th><th>WhatsApp Invite Link</th><th>SOP PDF</th><th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {shownEvents.map((row) => {
                const { key, catIndex, deptIndex, evIndex, category, dept, ev } = row;
                const closed = ev.registrationClosed === true || String(ev.registrationFee || '').toLowerCase() === 'closed';
                const sopUrl = resolveRuleBookUrl(ev.ruleBook);
                const fieldKey = `${catIndex}_${deptIndex}_${evIndex}`;
                const checked = selectedEvKeys.includes(key);
                const paidTeams = liveTeamCounts[ev.name];
                return (
                  <tr key={key}>
                    <td>
                      <input type="checkbox" checked={checked} onChange={() => toggleSelectEv(key)} aria-label={`Select ${ev.name}`} />
                    </td>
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
                    <td style={{ minWidth: 110 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input id={`adm-cap-${fieldKey}`} name={`cap_${fieldKey}`} type="number" min={0} aria-label={`Slot cap teams for ${ev.name}`} value={ev.teamTarget ?? 0}
                          onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { teamTarget: Math.max(0, Number(e.target.value) || 0) })}
                          style={{ width: 62, padding: '5px 8px' }} />
                        {typeof paidTeams === 'number' && (
                          <span style={{ fontSize: '.74rem', color: 'var(--ap-text-2)', whiteSpace: 'nowrap' }}>{paidTeams} reg</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input id={`adm-col-${fieldKey}`} name={`color_${fieldKey}`} type="color" aria-label={`Poster color for ${ev.name}`} value={ev.posterColor || cfg.theme.primary || '#2563eb'}
                          onChange={(e) => patchEvent(catIndex, deptIndex, evIndex, { posterColor: e.target.value })}
                          style={{ width: 30, height: 28, padding: 1, borderRadius: 6, border: '1px solid var(--ap-line-strong)', cursor: 'pointer', flexShrink: 0 }} />
                        <span style={{ fontSize: '.75rem', color: 'var(--ap-text-2)' }}>{ev.posterColor || 'Default'}</span>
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
                      <div className="cd-row-actions" style={{ whiteSpace: 'nowrap' }}>
                        <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 9px', fontSize: '.76rem' }}
                          onClick={() => openEditorModal(row, 'coordinators')}>
                          Coords
                        </button>
                        <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 9px', fontSize: '.76rem' }}
                          onClick={() => openEditorModal(row, 'basics')}>
                          Edit
                        </button>
                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '4px 9px', fontSize: '.76rem' }}
                          onClick={() => setDeleteConfirm({ items: [{ key, name: ev.name }] })}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {editDraft && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="ev-edit-title"
          onClick={(e) => { if (e.target === e.currentTarget && !savingModal) setEditDraft(null); }}>
          <form className="sc-modal sc-modal--wide" onSubmit={saveEditorModal}>
            <div className="ap-modal-head">
              <div>
                <span style={{ fontSize: '.78rem', fontWeight: 700, color: 'var(--ap-accent)' }}>
                  {editDraft.isNew ? 'NEW EVENT' : `${String(editDraft.category || '').toUpperCase()} · ${editDraft.dept}`}
                </span>
                <h2 id="ev-edit-title" style={{ margin: '2px 0 0' }}>{editDraft.name || (editDraft.isNew ? 'Create New Event' : 'Edit Event')}</h2>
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
                      {!editDraft.isNew ? (
                        <>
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
                        </>
                      ) : (
                        <span style={{ fontSize: '.78rem', color: 'var(--ap-text-3)' }}>Save event first to upload poster/PDF files.</span>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="color" value={editDraft.posterColor || cfg.theme.primary || '#2563eb'}
                          onChange={(e) => setEditDraft({ ...editDraft, posterColor: e.target.value })}
                          style={{ width: 36, height: 32, padding: 2, borderRadius: 8, border: '1px solid var(--ap-line-strong)', cursor: 'pointer' }} />
                        <span style={{ fontSize: '.8rem', color: 'var(--ap-text-2)' }}>{editDraft.posterColor || 'Default border'}</span>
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
                    Internal Teams Target
                    <input type="number" min={0} placeholder="Optional" value={editDraft.internalTeamsTarget}
                      onChange={(e) => setEditDraft({ ...editDraft, internalTeamsTarget: e.target.value })} />
                  </label>
                  <label>
                    External Teams Target
                    <input type="number" min={0} placeholder="Optional" value={editDraft.externalTeamsTarget}
                      onChange={(e) => setEditDraft({ ...editDraft, externalTeamsTarget: e.target.value })} />
                  </label>
                </div>
                <div className="ap-modal-grid ap-modal-full">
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
                    <strong style={{ fontSize: '.88rem', color: 'var(--ap-ink)' }}>Rounds / Format ({editDraft.rounds.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => setEditDraft({ ...editDraft, rounds: [...editDraft.rounds, { name: `Round ${editDraft.rounds.length + 1}`, details: '' }] })}>
                      + Add Round
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.rounds.map((r, i) => (
                      <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,.9fr) minmax(0,1.4fr) auto' }}>
                        <input placeholder="Round title" value={r.name}
                          onChange={(e) => updateListPerson('rounds', i, 'name', e.target.value)} />
                        <input placeholder="Round description" value={r.details}
                          onChange={(e) => updateListPerson('rounds', i, 'details', e.target.value)} />
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === 0}
                            onClick={() => moveListPerson('rounds', i, -1)} aria-label="Move round up">▲</button>
                          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === editDraft.rounds.length - 1}
                            onClick={() => moveListPerson('rounds', i, 1)} aria-label="Move round down">▼</button>
                          <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 9px' }}
                            onClick={() => removeListPerson('rounds', i)}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="ap-modal-full">
                  Highlights (shown in sidebar card, one per line)
                  <textarea rows={3} value={editDraft.highlightsText}
                    onChange={(e) => setEditDraft({ ...editDraft, highlightsText: e.target.value })} />
                </label>

                <label>
                  Judging Criteria (one per line)
                  <textarea rows={3} value={editDraft.judgingCriteriaText} placeholder="Innovation & Creativity..."
                    onChange={(e) => setEditDraft({ ...editDraft, judgingCriteriaText: e.target.value })} />
                </label>
                <label>
                  Requirements / What Participants Need (one per line)
                  <textarea rows={3} value={editDraft.requirementsText} placeholder="Laptop with required tools..."
                    onChange={(e) => setEditDraft({ ...editDraft, requirementsText: e.target.value })} />
                </label>

                <label className="ap-modal-full">
                  Event Guidelines (one per line — leave blank if covered in SOP PDF)
                  <textarea rows={3} value={editDraft.eventGuidelinesText} placeholder="Reporting instructions, team rules..."
                    onChange={(e) => setEditDraft({ ...editDraft, eventGuidelinesText: e.target.value })} />
                </label>

                <label className="ap-modal-full">
                  Important Note (optional callout text)
                  <input value={editDraft.note} placeholder="Optional announcement or special notice for participants"
                    onChange={(e) => setEditDraft({ ...editDraft, note: e.target.value })} />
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
                    <strong style={{ fontSize: '.88rem', color: 'var(--ap-ink)' }}>Faculty Coordinators ({editDraft.facultyCoordinators.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('facultyCoordinators', { name: '', details: '', email: '', photo: '', designation: '' })}>
                      + Add Faculty
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.facultyCoordinators.map((p, i) => {
                      const imgUrl = previewPhotoUrl(p.photo);
                      const upKey = `facultyCoordinators:${i}`;
                      return (
                        <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: '34px minmax(0,1fr) minmax(0,.75fr) minmax(0,.9fr) minmax(0,.95fr) minmax(0,.9fr) auto' }}>
                          {imgUrl ? (
                            <img src={imgUrl} alt="" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--ap-line-strong)' }} />
                          ) : (
                            <span style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--ap-raised)', border: '1px solid var(--ap-line)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '.7rem', color: 'var(--ap-text-3)' }}>—</span>
                          )}
                          <input placeholder="Name" value={p.name}
                            onChange={(e) => updateListPerson('facultyCoordinators', i, 'name', e.target.value)} />
                          <input placeholder="Designation" value={p.designation || ''}
                            onChange={(e) => updateListPerson('facultyCoordinators', i, 'designation', e.target.value)} />
                          <input placeholder="Details (admin internal ph/dept)" value={p.details}
                            onChange={(e) => updateListPerson('facultyCoordinators', i, 'details', e.target.value)} />
                          <input placeholder="Email (for summary mail)" type="email" value={p.email || ''}
                            onChange={(e) => updateListPerson('facultyCoordinators', i, 'email', e.target.value)} />
                          <div style={{ display: 'flex', gap: 4 }}>
                            <input placeholder="Photo path or URL" value={p.photo || ''} style={{ minWidth: 0 }}
                              onChange={(e) => updateListPerson('facultyCoordinators', i, 'photo', e.target.value)} />
                            <label className="cd-btn cd-btn--ghost" style={{ margin: 0, padding: '4px 8px', fontSize: '.74rem', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}>
                              {uploadingCoordKey === upKey ? '…' : 'Upload'}
                              <input type="file" accept="image/webp,image/png,image/jpeg,image/avif" style={{ display: 'none' }}
                                onChange={(e) => { uploadCoordPhoto('facultyCoordinators', i, e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                          </div>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === 0}
                              onClick={() => moveListPerson('facultyCoordinators', i, -1)} aria-label="Move up">▲</button>
                            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === editDraft.facultyCoordinators.length - 1}
                              onClick={() => moveListPerson('facultyCoordinators', i, 1)} aria-label="Move down">▼</button>
                            <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 9px' }}
                              onClick={() => removeListPerson('facultyCoordinators', i)}>✕</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: 'var(--ap-ink)' }}>Student Coordinators ({editDraft.studentCoordinators.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('studentCoordinators', { name: '', details: '', email: '', photo: '', designation: '' })}>
                      + Add Student
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.studentCoordinators.map((p, i) => {
                      const imgUrl = previewPhotoUrl(p.photo);
                      const upKey = `studentCoordinators:${i}`;
                      return (
                        <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: '34px minmax(0,1fr) minmax(0,.7fr) minmax(0,.9fr) minmax(0,.95fr) minmax(0,.85fr) auto' }}>
                          {imgUrl ? (
                            <img src={imgUrl} alt="" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--ap-line-strong)' }} />
                          ) : (
                            <span style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--ap-raised)', border: '1px solid var(--ap-line)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '.7rem', color: 'var(--ap-text-3)' }}>—</span>
                          )}
                          <input placeholder="Name" value={p.name}
                            onChange={(e) => updateListPerson('studentCoordinators', i, 'name', e.target.value)} />
                          <input placeholder="Year / Role (optional)" value={p.designation || ''}
                            onChange={(e) => updateListPerson('studentCoordinators', i, 'designation', e.target.value)} />
                          <input placeholder="Details (e.g. ph: 9110705452)" value={p.details}
                            onChange={(e) => updateListPerson('studentCoordinators', i, 'details', e.target.value)} />
                          <input placeholder="Email (optional, auto-matched by ph)" type="email" value={p.email || ''}
                            onChange={(e) => updateListPerson('studentCoordinators', i, 'email', e.target.value)} />
                          <div style={{ display: 'flex', gap: 4 }}>
                            <input placeholder="Photo (optional)" value={p.photo || ''} style={{ minWidth: 0 }}
                              onChange={(e) => updateListPerson('studentCoordinators', i, 'photo', e.target.value)} />
                            <label className="cd-btn cd-btn--ghost" style={{ margin: 0, padding: '4px 8px', fontSize: '.74rem', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}>
                              {uploadingCoordKey === upKey ? '…' : 'Upload'}
                              <input type="file" accept="image/webp,image/png,image/jpeg,image/avif" style={{ display: 'none' }}
                                onChange={(e) => { uploadCoordPhoto('studentCoordinators', i, e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                          </div>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === 0}
                              onClick={() => moveListPerson('studentCoordinators', i, -1)} aria-label="Move up">▲</button>
                            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === editDraft.studentCoordinators.length - 1}
                              onClick={() => moveListPerson('studentCoordinators', i, 1)} aria-label="Move down">▼</button>
                            <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 9px' }}
                              onClick={() => removeListPerson('studentCoordinators', i)}>✕</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="ap-modal-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '.88rem', color: 'var(--ap-ink)' }}>External Judges ({editDraft.externalJudges.length})</strong>
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.8rem' }}
                      onClick={() => addListPerson('externalJudges', { name: '', details: '' })}>
                      + Add Judge
                    </button>
                  </div>
                  <div className="ap-repeat-list">
                    {editDraft.externalJudges.map((p, i) => (
                      <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr) auto' }}>
                        <input placeholder="Name" value={p.name}
                          onChange={(e) => updateListPerson('externalJudges', i, 'name', e.target.value)} />
                        <input placeholder="Details / affiliation" value={p.details}
                          onChange={(e) => updateListPerson('externalJudges', i, 'details', e.target.value)} />
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === 0}
                            onClick={() => moveListPerson('externalJudges', i, -1)} aria-label="Move up">▲</button>
                          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 7px' }} disabled={i === editDraft.externalJudges.length - 1}
                            onClick={() => moveListPerson('externalJudges', i, 1)} aria-label="Move down">▼</button>
                          <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 9px' }}
                            onClick={() => removeListPerson('externalJudges', i)}>✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="cd-actions" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--ap-line)', justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditDraft(null)} disabled={savingModal}>Cancel</button>
              <button type="submit" className="cd-btn" disabled={savingModal}>
                {savingModal ? 'Saving Live…' : (editDraft.isNew ? 'Create Event Live' : 'Save Event Details Live')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteConfirm && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !savingEvents) setDeleteConfirm(null); }}>
          <div className="sc-modal">
            <div className="ap-modal-head">
              <h2>Confirm Event Deletion</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteConfirm(null)} disabled={savingEvents}>Close ✕</button>
            </div>
            <p className="cd-sub">
              Remove {deleteConfirm.items.length} event(s) from the live events catalogue? Historical registrations remain untouched in MySQL.
            </p>
            <ul style={{ margin: '0 0 16px', paddingLeft: 18, maxHeight: 160, overflowY: 'auto', fontSize: '.86rem' }}>
              {deleteConfirm.items.map((x) => <li key={x.key}><strong>{x.name}</strong></li>)}
            </ul>
            <div className="cd-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteConfirm(null)} disabled={savingEvents}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" onClick={executeDeleteEvents} disabled={savingEvents}>
                {savingEvents ? 'Deleting…' : 'Delete Event(s)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSettings;
