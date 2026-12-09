import eventsData from '../public/Assets/events.json';
import siteConfig from '../public/Assets/siteConfig.json';

export function isEventRegistrationOpen(event, category = '') {
  if (!event) return false;
  const fee = String(event.registrationFee ?? '').trim().toLowerCase();
  if (fee === 'closed') return false;

  const controls = siteConfig?.registrationControls || {};
  const cat = String(category || event._cat || '').trim().toLowerCase();
  const dept = String(event.dept || event._dept || '').trim().toUpperCase();

  if (cat === 'central' && controls.centralOpen === false) return false;
  const closedCats = (controls.closedCategories || []).map((c) => String(c).trim().toLowerCase());
  if (cat && closedCats.includes(cat)) return false;

  const closedDepts = (controls.closedDepartments || []).map((d) => String(d).trim().toUpperCase());
  if (dept && closedDepts.some((cd) => cd && (dept === cd || dept.includes(cd)))) return false;

  return true;
}

export function getOpenRegistrations() {
  const featured = new Set((siteConfig?.registrationPopup?.featuredEvents || []).map((n) => String(n).trim().toLowerCase()));
  const list = [];
  (eventsData?.events || []).forEach((cat) => {
    (cat.departments || []).forEach((d) => {
      (d.events || []).forEach((ev) => {
        const dept = ev.dept || d.dept || '';
        if (isEventRegistrationOpen({ ...ev, dept }, cat.eventType)) {
          list.push({
            event: ev,
            category: cat.eventType,
            dept,
            featured: featured.has(String(ev.name || '').trim().toLowerCase()),
          });
        }
      });
    });
  });
  return list.sort((a, b) => Number(b.featured) - Number(a.featured));
}

export function isGeneralRegistrationOpen() {
  return siteConfig?.registrationControls?.generalRegistrationOpen !== false;
}
