// Logos in the home page "Our Professional Student Bodies" section.
// They come from siteConfig.json -> "studentBodies" (editable in Admin > Settings > Student Bodies logos):
//   [{ name: 'ISTE', logo: 'Assets/stud_chapterLogos/iste.webp', link: 'https://...' }, ...]
// A logo is a path inside the site (Assets/...) or an uploaded file (/stepcone/stepcone_backend/upload/logos/....webp).
import siteConfig from '../../public/Assets/siteConfig.json';
import { BASE } from './paths.js';

const ISTE = 'https://www.instagram.com/_iste_gmrit?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw==';
const EDC = 'https://www.instagram.com/edc_gmrit_?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw==';
const ACM = 'https://www.instagram.com/acm_gmrit?evlk=emUwdmxqc2Rhd2xw';
const L = (f) => `Assets/stud_chapterLogos/${f}.webp`;

// (the file names do not match the societies: csi.webp is the ISTE logo, iste.webp is EDC, acm.webp is CSI, acm-w.webp is ACM, iiche.webp is IEEE)
export const DEFAULT_STUDENT_BODIES = [
  { name: 'ISTE', logo: L('csi'), link: ISTE },
  { name: 'EDC', logo: L('iste'), link: EDC },
  { name: 'CSI', logo: L('acm'), link: '' },
  { name: 'ACM', logo: L('acm-w'), link: ACM },
  { name: 'IE (India)', logo: L('ie'), link: '' },
  { name: 'IEEE', logo: L('iiche'), link: '' },
  { name: 'SAEINDIA', logo: L('saeindia'), link: '' },
  { name: 'IETE', logo: L('iete'), link: '' },
  { name: 'IIC', logo: L('iic'), link: EDC },
  { name: 'IGBC', logo: L('igbc'), link: '' },
];

// current list (siteConfig is updated in place when the admin saves; call inside a component that uses useContentVersion())
export function studentBodies() {
  const list = Array.isArray(siteConfig.studentBodies) ? siteConfig.studentBodies : DEFAULT_STUDENT_BODIES;
  return list.filter((b) => b && String(b.logo || '').trim());
}

export function logoUrl(logo) {
  const s = String(logo || '').trim();
  if (/^(https?:)?\/\//i.test(s) || s.startsWith('/') || s.startsWith('blob:') || s.startsWith('data:')) return s;
  return BASE + s.replace(/^\.?\//, '');
}

// only web links open from a logo
export function safeLink(link) {
  const s = String(link || '').trim();
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : '';
}
