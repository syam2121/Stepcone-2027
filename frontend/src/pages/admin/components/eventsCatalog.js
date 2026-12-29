import axios from 'axios';
import { BASE } from '../../../utils/paths';

export const BRANCH_OPTIONS = ['ALL', 'CSE', 'IT', 'AI&ML', 'AI&DS', 'B.Sc DS', 'ECE', 'EEE', 'MECH', 'CIVIL'];

/**
 * Normalizes branch variants while keeping AI&ML, AI&DS, and B.Sc DS strictly separate:
 * - IT + CYBER -> 'IT'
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
  if (compact === 'IT' || compact.includes('INFORMATIONTECH') || compact.includes('CYBER')) return 'IT';
  if (compact.includes('CSE') || compact.includes('COMPUTER')) return 'CSE';
  if (compact.includes('ECE') || compact.includes('ELECTRONICS')) return 'ECE';
  if (compact.includes('EEE') || compact.includes('ELECTRICAL')) return 'EEE';
  if (compact.includes('MECH')) return 'MECH';
  if (compact.includes('CIVIL') || compact === 'CE') return 'CIVIL';
  return s;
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
