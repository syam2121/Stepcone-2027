// Footer social media links shown on every page.
// They come from siteConfig.json -> "socialLinks" (editable in Admin > Settings > Footer Social Media Links).
import siteConfig from '../../public/Assets/siteConfig.json';

export const DEFAULT_SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/gmrit_rajam/',
  x: 'https://x.com/GMRIT1997',
  linkedin: 'https://www.linkedin.com/school/gmrit-rajam/',
  facebook: 'https://www.facebook.com/GMRITofficial/',
};

export const SOCIAL_FIELDS = [
  ['instagram', 'Instagram', 'ig', 'https://www.instagram.com/gmrit_rajam/'],
  ['x', 'X (Twitter)', 'x', 'https://x.com/GMRIT1997'],
  ['linkedin', 'LinkedIn', 'in', 'https://www.linkedin.com/school/gmrit-rajam/'],
  ['facebook', 'Facebook', 'fb', 'https://www.facebook.com/GMRITofficial/'],
];

const safeHttpUrl = (v) => {
  const s = String(v || '').trim();
  return /^https?:\/\/\S+$/i.test(s) ? s : '';
};

// Returns resolved URLs for each social platform (empty string hides that icon).
// Call inside a component that uses useContentVersion() so admin saves re-render live.
export function getSocialLinks() {
  const src = siteConfig && typeof siteConfig.socialLinks === 'object' && siteConfig.socialLinks !== null
    ? siteConfig.socialLinks
    : null;
  const out = {};
  for (const [key] of SOCIAL_FIELDS) {
    const raw = src && Object.prototype.hasOwnProperty.call(src, key) ? src[key] : DEFAULT_SOCIAL_LINKS[key];
    out[key] = safeHttpUrl(raw);
  }
  return out;
}
