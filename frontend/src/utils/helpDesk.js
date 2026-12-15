// Help desk phone numbers shown in the site footer and the FAQ.
// They come from siteConfig.json -> "helpDesk" (editable in Admin > Settings > Footer help desk numbers).
import siteConfig from '../../public/Assets/siteConfig.json';

const FALLBACK = [
  { name: 'P. Khyathi Hasini', role: 'Vice-President', phone: '+91 80744 74892' },
  { name: 'V. V. Pavan Naidu', role: 'Joint Secretary 4', phone: '+91 94942 75867' },
];

// The current list (siteConfig is updated in place when the admin saves; call inside a component that uses useContentVersion()).
export function helpDeskContacts() {
  const list = Array.isArray(siteConfig.helpDesk) ? siteConfig.helpDesk : FALLBACK;
  return list.filter((c) => c && String(c.phone || '').replace(/\D/g, '').length >= 10);
}

// tel: link. A 10-digit Indian number gets +91 in front.
export function telHref(phone) {
  let digits = String(phone || '').replace(/[^\d+]/g, '');
  if (/^\d{10}$/.test(digits)) digits = '+91' + digits;
  return 'tel:' + digits;
}
