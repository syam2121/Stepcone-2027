import axios from 'axios';
import { BASE } from '../../../utils/paths';

export const BRANCH_OPTIONS = ['ALL', 'CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS', 'ECE', 'EEE', 'MECH', 'CIVIL'];

/**
 * Normalizes branch spelling variants while keeping every real branch visible & separate:
 * - CYBER stays 'CYBER' (NEVER renamed to 'IT'; use 'IT & CYBER' filter/group to view them together!)
 * - IT / Information Tech -> 'IT'
 * - DATA SCIENCE / B.SC. DS -> 'B.Sc DS'
 * - AIML / AI&ML / CSE(AI&ML) -> 'AI&ML'
 * - AIDS / AI&DS / CSE(AI&DS) -> 'AI&DS'
 */
export function normalizeBranch(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === '-' || s === 'NULL' || s === 'N/A') return 'UNKNOWN';
  const compact = s.replace(/[^A-Z]/g, '');
  if (compact.includes('AIML') || compact.includes('MACHINELEARNING')) return 'AI&ML';
  if (compact.includes('BSCDS') || compact === 'BSDS' || compact === 'DATASCIENCE' || (compact.includes('BSC') && compact.includes('DATA'))) return 'B.Sc DS';
  if (compact.includes('AIDS')) return 'AI&DS';
  if (compact.includes('CYBER')) return 'CYBER';
  if (compact === 'IT' || compact.includes('INFORMATIONTECH')) return 'IT';
  if (compact.includes('CSE') || compact.includes('COMPUTER')) return 'CSE';
  if (compact.includes('ECE') || compact.includes('ELECTRONICS')) return 'ECE';
  if (compact.includes('EEE') || compact.includes('ELECTRICAL')) return 'EEE';
  if (compact.includes('MECH')) return 'MECH';
  if (compact.includes('CIVIL') || compact === 'CE') return 'CIVIL';
  return s;
}

/** Checks whether a student's raw branch matches a filter value (supports combined 'IT & CYBER'). */
export function matchesBranchFilter(raw, filter) {
  if (!filter || filter === 'ALL') return true;
  const nb = normalizeBranch(raw);
  if (filter === 'IT & CYBER') return nb === 'IT' || nb === 'CYBER';
  return nb === filter;
}

/** Combined display label for aggregate count tables (keeps individual student rows as 'IT' or 'CYBER'). */
export function groupBranchForStats(raw) {
  const nb = normalizeBranch(raw);
  return (nb === 'IT' || nb === 'CYBER') ? 'IT & CYBER' : nb;
}

export async function loadEventsCatalog() {
  let doc = null;
  try {
    // name=all returns 204 (not 404) when no overrides exist, avoiding browser 404 console errors
    const r = await axios.get(`${BASE}stepcone_backend/content_public.php?name=all`);
    if (r.status === 200 && r.data?.events && Array.isArray(r.data.events.events)) {
      doc = r.data.events;
    }
  } catch {
    /* fallback below */
  }
  if (!doc) {
    try {
      const r = await axios.get(`${BASE}Assets/events.json`);
      if (r.data && Array.isArray(r.data.events)) doc = r.data;
    } catch {
      doc = { events: [] };
    }
  }

  const groups = Array.isArray(doc?.events) ? doc.events : [];
  const flatEvents = [];
  const centralEvents = [];
  const deptSet = new Set();

  groups.forEach((grp) => {
    const eventType = String(grp.eventType || '').trim();
    const depts = Array.isArray(grp.departments) ? grp.departments : [];
    depts.forEach((d) => {
      const dept = String(d.dept || '').trim();
      if (dept) deptSet.add(dept);
      const evs = Array.isArray(d.events) ? d.events : [];
      evs.forEach((ev) => {
        const item = { ...ev, dept: ev.dept || dept, eventType };
        flatEvents.push(item);
        if (eventType.toLowerCase() === 'central') centralEvents.push(item);
      });
    });
  });

  return { groups, flatEvents, centralEvents, deptNames: Array.from(deptSet) };
}
