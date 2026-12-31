// Event posters come from the event data, not from the code.
//
// In events.json (or in the admin content editor) give each event a "poster": the path of its image inside the
// site's public folder, for example
//     "poster": "/Assets/events_info/POSTERS/ECE/Silicon Innovators.webp"
// An event without a poster (or whose "poster" is not an image path) shows the "coming soon" picture.
// Posters are plain files, so adding or replacing one never needs a rebuild: just upload the image.
import eventsData from '../../public/Assets/events.json';
import ComingSoon from '/Assets/Coming-soon.webp';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // "/stepcone"
const IMAGE_FILE = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
const POSTER_VER = '20261231';

export const fallbackPoster = ComingSoon;

function toUrl(path) {
  let p = path;
  try { p = decodeURI(path); } catch { /* keep as written */ }
  if (!p.startsWith('/')) p = `/Assets/events_info/POSTERS/${p}`; // a bare file name lives in the POSTERS folder
  if (p.startsWith(`${BASE}/`)) p = p.slice(BASE.length);       // already includes the site prefix
  const encoded = BASE + encodeURI(p);
  return encoded.includes('?') ? encoded : `${encoded}?v=${POSTER_VER}`;
}

/** URL of an event's poster picture. */
export function posterFor(event) {
  const ref = event && (event.poster || event.image);
  if (typeof ref !== 'string') return ComingSoon;
  const p = ref.trim();
  if (!p) return ComingSoon;
  if (/^https?:\/\//i.test(p)) return p;
  return IMAGE_FILE.test(p) ? toUrl(p) : ComingSoon;
}

/** Every event in one list. */
export function allEvents() {
  return (eventsData?.events || []).flatMap((cat) =>
    (cat.departments || []).flatMap((d) => (d.events || []).map((ev) => ev)));
}

/** Poster for an event found by its name (used where only the name is known). */
export function posterForName(name) {
  const wanted = String(name || '').trim().toLowerCase();
  if (!wanted) return ComingSoon;
  const ev = allEvents().find((e) => String(e.name || '').trim().toLowerCase() === wanted);
  return posterFor(ev);
}
