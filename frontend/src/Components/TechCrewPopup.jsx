// "Built by the tech crew" pop-up: shown ONCE per browser, on a public page, after the loading intro has finished.
// The crew comes from aboutDev.json (or the admin content editor). ?crew=1 in the address shows it again (for checking).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import aboutDev from '../../public/Assets/aboutDev.json';
import syam from '/Assets/about_info/syam.webp';
import { useContentVersion } from '../utils/contentOverride.js';
import './TechCrewPopup.css';

const SEEN_KEY = 'sc-crew-popup-seen-v1';
const PHOTOS = { syam };
const photoFor = (key) => PHOTOS[key] || (/[/.]/.test(key || '') ? key : null);
// never on the admin, treasurer, SPOC or sign-in screens
const PRIVATE = /^\/(B90sc86|90sc86|admin|treasurer|spoc|coordinator|login|signup|reset-password|checkout)/i;

const ICON = {
  linkedin: <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05C20.6 8.65 21 11.2 21 14.5V21h-4v-5.8c0-1.4 0-3.2-1.95-3.2s-2.25 1.5-2.25 3.1V21H9z" fill="currentColor" stroke="none" />,
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></>,
  website: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
};
const Icon = ({ k }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[k]}</svg>
);

export default function TechCrewPopup() {
  useContentVersion();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    if (PRIVATE.test(pathname)) return undefined;
    const force = /[?&]crew=1/.test(search);
    let seen = false;
    try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* private mode: show once per load */ }
    if (seen && !force) return undefined;
    let timer = 0;
    // wait for the loading intro (#boot) to leave, then give the page a moment
    const poll = setInterval(() => {
      if (document.getElementById('boot')) return;
      clearInterval(poll);
      timer = setTimeout(() => {
        setOpen(true);
        try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
      }, 1200);
    }, 300);
    return () => { clearInterval(poll); clearTimeout(timer); };
    // only on the first page the visitor opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;
  const crew = Array.isArray(aboutDev) ? aboutDev : [];

  return (
    <div className="tcp-backdrop" onClick={() => setOpen(false)}>
      <div className="tcp-card" role="dialog" aria-modal="true" aria-labelledby="tcp-title" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} type="button" className="tcp-close" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
        <p className="tcp-eyebrow">STEPCONE 2027 · Tech crew</p>
        <h2 id="tcp-title" className="tcp-title">The team that built this website</h2>
        <div className="tcp-grid">
          {crew.map((p, i) => {
            const photo = photoFor(p.image);
            const links = [
              p.website && { k: 'website', href: p.website, label: `${p.name}'s website` },
              p.linkedin && { k: 'linkedin', href: p.linkedin, label: `${p.name} on LinkedIn` },
              p.instagram && { k: 'instagram', href: p.instagram, label: `${p.name} on Instagram` },
            ].filter(Boolean);
            return (
              <div key={p.id ?? i} className={`tcp-person ${p.lead ? 'is-lead' : ''}`} style={{ '--i': i }}>
                <div className="tcp-photo">
                  {photo ? <img src={photo} alt="" loading="lazy" decoding="async" /> : <span>{String(p.name || '?').trim().charAt(0)}</span>}
                </div>
                <strong className="tcp-name">{p.name}</strong>
                <span className="tcp-role">{p.tech}</span>
                <span className="tcp-meta">{[p.Branch, p.year].filter(Boolean).join(' · ')}</span>
                {links.length > 0 && (
                  <div className="tcp-links">
                    {links.map((l) => (
                      <a key={l.k} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label}><Icon k={l.k} /></a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="tcp-actions">
          <Link to="/aboutTeam" className="tcp-btn" onClick={() => setOpen(false)}>Meet the full crew →</Link>
          <button type="button" className="tcp-btn tcp-btn--ghost" onClick={() => setOpen(false)}>Continue to the site</button>
        </div>
      </div>
    </div>
  );
}
