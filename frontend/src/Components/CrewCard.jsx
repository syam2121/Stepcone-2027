import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './CrewCard.css';
import { getSiteConfig, useContentVersion } from '../utils/contentOverride.js';

// One profile card for everyone on the Event Crew page (faculty, staff and developers).
// Icons share one 24px grid, one stroke weight and one size, and sit centred in equal buttons.

const ICONS = {
  mail: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 10.5V16" />
      <path d="M8 7.6v.01" strokeWidth="2.4" />
      <path d="M12 16v-3.2a2.3 2.3 0 0 1 4.6 0V16" />
      <path d="M12 10.5V16" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.2 6.8v.01" strokeWidth="2.4" />
    </svg>
  ),
  website: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </svg>
  ),
  person: (
    <svg viewBox="0 0 24 24" width="42%" height="42%" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
    </svg>
  ),
};

const gmail = (address) => `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(address)}`;
const normalizeSocialUrl = (raw = '', kind = '') => {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (kind === 'instagram') return `https://www.instagram.com/${s.replace(/^@+/, '').replace(/^instagram\.com\//i, '')}`;
  if (kind === 'linkedin') {
    if (/linkedin\.com/i.test(s)) return `https://${s.replace(/^\/+/, '')}`;
    return `https://www.linkedin.com/in/${s.replace(/^@+/, '')}`;
  }
  return /^[\w.-]+\.[a-z]{2,}/i.test(s) ? `https://${s}` : s;
};

const CrewCard = ({ name, photo, badge, lines = [], email, showEmail = false, linkedin, instagram, website, phone, branch, lead = false, uniformSocials = false, referral = '' }) => {
  useContentVersion();   // re-draw when the admin changes which buttons are shown
  const btn = { linkedin: true, instagram: true, website: true, mail: false, ...(getSiteConfig()?.crewButtons || {}) };
  const [photoOpen, setPhotoOpen] = useState(false);
  const pending = !name || !String(name).trim();
  const who = pending ? 'this person' : name;
  const visibleLines = lines.filter(Boolean);
  const igUrl = normalizeSocialUrl(instagram, 'instagram');
  const liUrl = normalizeSocialUrl(linkedin, 'linkedin');
  const webUrl = normalizeSocialUrl(website, 'website');
  // Students (uniformSocials): exactly the same buttons on every card, in the same order, whether or not a link has been added yet.
  // The admin panel (People > Buttons & Links) decides which of the four buttons exist.
  const uniformLinks = [
    btn.mail && email && { key: 'mail', href: gmail(email), label: `Email ${who}`, icon: ICONS.mail },
    btn.linkedin && { key: 'linkedin', href: liUrl, label: liUrl ? `${who} on LinkedIn` : `${who}'s LinkedIn not added yet`, icon: ICONS.linkedin },
    btn.instagram && { key: 'instagram', href: igUrl, label: igUrl ? `${who} on Instagram` : `${who}'s Instagram not added yet`, icon: ICONS.instagram },
    btn.website && { key: 'website', href: webUrl, label: webUrl ? `${who}'s portfolio website` : `${who}'s portfolio not added yet`, icon: ICONS.website },
  ].filter(Boolean);
  const links = uniformSocials ? uniformLinks : [
    email && { key: 'mail', href: gmail(email), label: `Email ${who}`, icon: ICONS.mail },
    (igUrl || uniformSocials) && {
      key: 'instagram',
      href: igUrl,
      label: igUrl ? `${who} on Instagram` : `${who}'s Instagram not added yet`,
      icon: ICONS.instagram,
    },
    (liUrl || uniformSocials) && {
      key: 'linkedin',
      href: liUrl,
      label: liUrl ? `${who} on LinkedIn` : `${who}'s LinkedIn not added yet`,
      icon: ICONS.linkedin,
    },
    webUrl && { key: 'website', href: webUrl, label: `${who}'s portfolio website`, icon: ICONS.website },
  ].filter(Boolean);

  const renderLinks = (cls) => (
    <div className={cls}>
      {links.map((l) => (l.href ? (
        <a key={l.key} className={`cc-link cc-link--${l.key}`} href={l.href} target="_blank" rel="noopener noreferrer" aria-label={l.label} title={l.label}>
          {l.icon}
        </a>
      ) : (
        <span key={l.key} className={`cc-link cc-link--${l.key} cc-link--empty`} role="img" aria-label={l.label} title={l.label}>
          {l.icon}
        </span>
      )))}
    </div>
  );

  useEffect(() => {
    if (!photoOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setPhotoOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [photoOpen]);

  return (
    <article className={`cc-card${lead ? ' cc-card--lead' : ''}${pending ? ' cc-card--pending' : ''}${branch ? ' cc-card--branch' : ''}`} data-branch={branch || undefined}>
      {photo ? (
        <button
          type="button"
          className="cc-photo cc-photo--btn"
          onClick={() => setPhotoOpen(true)}
          aria-label={`View ${who} photo`}
          title={`View ${who} photo`}
        >
          <img src={photo} alt={pending ? '' : name} loading="lazy" decoding="async" />
        </button>
      ) : (
        <div className="cc-photo">
          <span className="cc-photo-empty">{ICONS.person}</span>
        </div>
      )}
      <h3 className="cc-name">{pending ? 'To be announced' : name}</h3>
      {badge && <p className="cc-badge">{badge}</p>}
      {visibleLines.map((line) => <p className="cc-line" key={line}>{line}</p>)}
      {referral && <p className="cc-ref">Referral: <b>{referral}</b></p>}
      {showEmail && email && <a className="cc-mail" href={`mailto:${email}`}>{email}</a>}
      {phone && <a className="cc-phone" href={`tel:+91${phone}`}>+91 {phone}</a>}
      {!showEmail && links.length > 0 && renderLinks('cc-links')}

      {photoOpen && photo && createPortal(
        <div
          className="cc-modal-bg"
          role="dialog"
          aria-modal="true"
          aria-label={`${who} portrait preview`}
          onClick={(e) => { if (e.target === e.currentTarget) setPhotoOpen(false); }}
        >
          <div className={`cc-modal${lead ? ' cc-modal--lead' : ''}`}>
            <button
              type="button"
              className="cc-modal-close"
              onClick={() => setPhotoOpen(false)}
              aria-label="Close photo preview"
            >
              ✕
            </button>
            <div className="cc-modal-imgwrap">
              <img src={photo} alt={pending ? '' : name} />
            </div>
            <div className="cc-modal-info">
              <h3 className="cc-modal-name">{pending ? 'To be announced' : name}</h3>
              {badge && <p className="cc-modal-badge">{badge}</p>}
              {visibleLines.map((line) => <p className="cc-modal-line" key={line}>{line}</p>)}
              {showEmail && email && (
                <a className="cc-modal-mail" href={`mailto:${email}`}>{email}</a>
              )}
              {!showEmail && links.length > 0 && renderLinks('cc-modal-links')}
            </div>
          </div>
        </div>,
        document.body
      )}
    </article>
  );
};

export default CrewCard;
