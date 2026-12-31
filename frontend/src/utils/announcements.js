// Home page scrolling announcement bar / 3D perspective marquee config.
// Reads from siteConfig.json -> "announcements" (editable in Admin > Settings).
import siteConfig from '../../public/Assets/siteConfig.json';

export const DEFAULT_ANNOUNCEMENTS = {
  enabled: true,
  style: 'ticker', // 'ticker' | 'perspective'
  speed: 32,       // seconds per full loop (10..80)
  items: [
    {
      badge: 'AWARD',
      text: 'Paper Presentation 1st Prize: 45g Silver Medal — PADMASHRI Dr. N. Prabhakar Memorial Award (Open to Internal & External Students)! Register Now',
      url: '/event-details?event=Technical%20Paper%20Presentation',
      active: true,
    },
    {
      badge: 'NEW',
      text: 'STEPCONE 2027 — Registrations are now open! Register early for Technical, Signature & Workshop events.',
      url: '/events?view=all',
      active: true,
    },
    {
      badge: 'INFO',
      text: 'GMRIT-DU, Rajam · 29 & 30 January 2027 — View updated event rulebooks & schedules.',
      url: '/events',
      active: true,
    },
  ],
};

export function safeAnnouncementUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^https?:\/\/\S+$/i.test(s)) return s;
  return '';
}

export function getAnnouncementsConfig() {
  const src = siteConfig && typeof siteConfig.announcements === 'object' && siteConfig.announcements !== null
    ? siteConfig.announcements
    : DEFAULT_ANNOUNCEMENTS;

  const enabled = typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_ANNOUNCEMENTS.enabled;
  const style = src.style === 'perspective' ? 'perspective' : 'ticker';
  const rawSpeed = Number(src.speed);
  const speed = Number.isFinite(rawSpeed) ? Math.min(80, Math.max(10, Math.round(rawSpeed))) : DEFAULT_ANNOUNCEMENTS.speed;

  const rawItems = Array.isArray(src.items) ? src.items : DEFAULT_ANNOUNCEMENTS.items;
  const items = rawItems
    .map((it) => {
      if (!it || typeof it !== 'object') return null;
      const text = String(it.text || '').trim();
      if (!text) return null;
      return {
        badge: String(it.badge || '').trim().slice(0, 16),
        text: text.slice(0, 260),
        url: safeAnnouncementUrl(it.url),
        active: it.active !== false,
      };
    })
    .filter(Boolean)
    .slice(0, 20);

  return { enabled, style, speed, items };
}
