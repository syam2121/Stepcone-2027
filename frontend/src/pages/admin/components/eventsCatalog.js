import axios from 'axios';
import { BASE } from '../../../utils/paths';

export const BRANCH_OPTIONS = ['ALL', 'CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];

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
