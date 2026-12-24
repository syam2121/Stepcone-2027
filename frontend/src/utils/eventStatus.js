import { getSiteConfig, getAvailabilityMap } from './contentOverride.js';
import { BASE } from './paths.js';

const DEPT_ALIASES = { 'AI&ML': 'AIML', 'AI&DS': 'AIDS', MECHANICAL: 'MECH' };

/** Checks central, department-wise (from Admin Gates), and event-level closed status cleanly. */
export const isEventClosed = (ev, category = '') => {
  if (!ev) return true;
  if (ev.registrationClosed === true || ev.registrationOpen === false) return true;
  if (String(ev.registrationFee ?? '').trim().toLowerCase() === 'closed') return true;

  const regs = getSiteConfig()?.registrations;
  if (regs && typeof regs === 'object') {
    const cat = String(category || ev._category || ev.eventType || '').trim().toLowerCase();
    if (cat === 'central' && regs.centralOpen === false) return true;

    const deptsOpen = regs.departmentsOpen;
    const deptRaw = String(ev.dept || ev._dept || '').trim().toUpperCase();
    if (deptRaw && deptsOpen && typeof deptsOpen === 'object') {
      const tokens = deptRaw.split(/[\s/,|]+/).filter(Boolean);
      const matched = [];
      for (const rawTok of tokens) {
        const tok = DEPT_ALIASES[rawTok] || rawTok;
        if (Object.prototype.hasOwnProperty.call(deptsOpen, tok)) {
          matched.push(Boolean(deptsOpen[tok]));
        }
      }
      if (matched.length > 0 && !matched.includes(true)) return true;
    }
  }
  return false;
};

export const getDeptBlockMessage = (ev, category = '') => {
  if (!ev) return '';
  const regs = getSiteConfig()?.registrations;
  if (!regs || typeof regs !== 'object') return '';
  const errs = regs.departmentErrors && typeof regs.departmentErrors === 'object' ? regs.departmentErrors : {};
  const cat = String(category || ev._category || ev.eventType || '').trim().toLowerCase();
  if (cat === 'central' && regs.centralOpen === false) {
    return String(errs.CENTRAL || '').trim() || 'Central event registrations are currently stopped. Please try again later.';
  }
  const deptsOpen = regs.departmentsOpen;
  const deptRaw = String(ev.dept || ev._dept || '').trim().toUpperCase();
  if (deptRaw && deptsOpen && typeof deptsOpen === 'object') {
    const tokens = deptRaw.split(/[\s/,|]+/).filter(Boolean);
    for (const rawTok of tokens) {
      const tok = DEPT_ALIASES[rawTok] || rawTok;
      if (Object.prototype.hasOwnProperty.call(deptsOpen, tok) && deptsOpen[tok] === false) {
        const msg = String(errs[tok] || errs.CSE_ALLIED || '').trim();
        return msg || `${tok} department event registrations are currently stopped. Please try again later.`;
      }
    }
  }
  return '';
};

export const isGeneralRegistrationOpen = () => {
  const regs = getSiteConfig()?.registrations;
  return !regs || regs.generalOpen !== false;
};

/** Resolves stored ruleBook paths cleanly (either static /EVENT_SOP/... or uploaded /stepcone/stepcone_backend/upload/sops/...). */
export const resolvePublicRuleBookUrl = (ruleBook) => {
  const raw = String(ruleBook || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith(BASE) || raw.startsWith('/stepcone/')) return raw;
  return `${BASE}Assets/events_info${raw.startsWith('/') ? raw : `/${raw}`}`;
};

/** Finds the latest overridden copy of an event inside events.json by exact name (and attaches category). */
export const findLiveEvent = (eventsDoc, targetName) => {
  const wanted = String(targetName || '').trim();
  if (!wanted || !Array.isArray(eventsDoc?.events)) return null;
  for (const cat of eventsDoc.events) {
    const catType = cat?.eventType || '';
    for (const dp of cat?.departments || []) {
      for (const ev of dp?.events || []) {
        if (String(ev?.name || '').trim() === wanted) {
          return { event: ev, category: catType, dept: ev.dept || dp.dept || '' };
        }
      }
    }
  }
  return null;
};

/** Computes live team slot capacity & fill state for a given event. */
export const getEventSlotInfo = (ev, category = '') => {
  if (!ev) return { target: 0, filled: 0, participants: 0, remaining: null, full: false, closed: true };
  const name = String(ev.name || '').trim();
  const av = getAvailabilityMap()[name];
  let target = Number(av?.teamTarget ?? ev.teamTarget ?? 0);
  if (target <= 0) {
    const sub = Number(ev.internalTeamsTarget ?? 0) + Number(ev.externalTeamsTarget ?? 0);
    if (sub > 0) target = sub;
  }
  const filled = Number(av?.teams ?? 0);
  const participants = Number(av?.participants ?? 0);
  const full = Boolean(av?.slotsFull) || (target > 0 && filled >= target);
  const remaining = target > 0 ? Math.max(0, target - filled) : null;
  const closed = isEventClosed(ev, category);
  return { target, filled, participants, remaining, full, closed };
};

const normDeptKey = (d = '') => String(d).replace(/\s+/g, '').toLowerCase();

/**
 * Recommends open, non-full events in the same department ordered by lowest current registration count first.
 */
export const getRecommendedDeptEvents = (eventsDoc, currentEvent, limit = 4) => {
  if (!currentEvent || !Array.isArray(eventsDoc?.events)) return [];
  const curName = String(currentEvent.name || '').trim();
  const curDept = normDeptKey(currentEvent.dept || currentEvent._dept || '');
  const list = [];
  for (const cat of eventsDoc.events) {
    const catType = cat?.eventType || '';
    for (const dp of cat?.departments || []) {
      const grpDept = normDeptKey(dp?.dept || '');
      for (const ev of dp?.events || []) {
        const name = String(ev?.name || '').trim();
        if (!name || name === curName) continue;
        const evDept = normDeptKey(ev?.dept || grpDept);
        if (curDept && evDept !== curDept) continue;
        const slots = getEventSlotInfo(ev, catType);
        if (slots.closed || slots.full) continue;
        list.push({
          event: ev,
          category: catType,
          dept: ev.dept || dp.dept || '',
          slots,
        });
      }
    }
  }
  // Least registered teams first, then fewer participants, then alphabetical
  list.sort((a, b) =>
    a.slots.filled - b.slots.filled ||
    a.slots.participants - b.slots.participants ||
    String(a.event.name).localeCompare(String(b.event.name))
  );
  return list.slice(0, limit);
};
