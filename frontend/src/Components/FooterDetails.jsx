import { Link } from 'react-router-dom';
import './SiteFooter.css';
import stepconeLogo from '/Assets/STEPCONE[1].webp';
import { PATHS, BASE, IS_LITE_PATH } from '../utils/paths.js';
import FooterAsk from './FooterAsk.jsx';
import { helpDeskContacts, telHref } from '../utils/helpDesk.js';
import { getSocialLinks, getNavxLink } from '../utils/socialLinks.js';
import { useContentVersion, isPageHidden } from '../utils/contentOverride.js';
import aboutTeam from '../../public/Assets/aboutTeam.json';

const DETAILS_PATH = PATHS.about;
const MAP_URL = 'https://www.google.co.in/maps/place/GMR+Institute+of+Technology/@18.4621944,83.6675039,14.77z/data=!4m6!3m5!1s0x3a3c772724754cc9:0xcf876cd74c2b6b01!8m2!3d18.4664551!4d83.6607752!16s%2Fm%2F02qh6jk';

const SOCIAL_ICONS = [
  { key: 'instagram', kind: 'ig', label: 'Instagram', d: 'M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z' },
  { key: 'x', kind: 'x', label: 'X (Twitter)', d: 'M18.2 2.3h3.3l-7.2 8.2 8.5 11.2h-6.6l-5.2-6.8-6 6.8H1.7l7.7-8.8L1.3 2.3h6.8l4.7 6.2 5.4-6.2zm-1.2 17.5h1.8L7.1 4.1H5.1l11.9 15.7z' },
  { key: 'linkedin', kind: 'in', label: 'LinkedIn', d: 'M20.4 20.5h-3.5v-5.6c0-1.3 0-3-1.9-3s-2.1 1.4-2.1 2.9v5.7H9.4V9h3.4v1.6c.5-.9 1.6-1.9 3.4-1.9 3.6 0 4.3 2.4 4.3 5.5v6.3zM5.3 7.4a2.1 2.1 0 1 1 0-4.1 2.1 2.1 0 0 1 0 4.1zm1.8 13.1H3.6V9h3.5v11.5zM22.2 0H1.8C.8 0 0 .8 0 1.7v20.5c0 1 .8 1.8 1.8 1.8h20.4c1 0 1.8-.8 1.8-1.8V1.7C24 .8 23.2 0 22.2 0z' },
  { key: 'facebook', kind: 'fb', label: 'Facebook', d: 'M24 12.1C24 5.4 18.6 0 12 0S0 5.4 0 12.1C0 18.1 4.4 23 10.1 24v-8.4H7.1v-3.5h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9v2.3h3.3l-.5 3.5h-2.8V24C19.6 23 24 18.1 24 12.1z' },
];

const Ico = ({ className = '', children }) => (
  <svg className={className} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

// Site-wide footer. `visits` (optional) shows the page visit counter in the bottom bar.
const Footer = ({ visits }) => {
  useContentVersion(); // re-render when the admin changes help desk numbers, social links, or NavX link
  const socialMap = getSocialLinks();
  const socialItems = SOCIAL_ICONS.map((s) => ({ ...s, href: socialMap[s.key] })).filter((s) => s.href);
  const navx = getNavxLink();
  const hasNavxTeam = Array.isArray(aboutTeam?.navxTeam) && aboutTeam.navxTeam.length > 0;
  const exploreLinks = [
    !isPageHidden('events') && { to: '/events', label: 'Events' },
    !isPageHidden('events') && { to: '/events?view=all', label: 'All events' },
    !isPageHidden('team') && { to: '/aboutTeam', label: 'Event crew' },
    !isPageHidden('eventMonitors') && { to: '/event-monitors', label: 'Event monitors' },
    !isPageHidden('bulkReg') && { to: '/bulk-registration', label: 'Bulk registration' },
    !isPageHidden('about') && { to: DETAILS_PATH, label: 'Detailed info' },
  ].filter(Boolean);
  const showPrivacy = !isPageHidden('privacy');
  const showTerms = !isPageHidden('terms');
  const showTeam = !isPageHidden('team');
  return (
  <footer className="sf">
    <div className="sf-inner">
      <div className="sf-brand">
        <Link to="/" className="sf-logo" aria-label="STEPCONE home">
          <img src={stepconeLogo} alt="" />
          <span>STEPCONE <b>2027</b></span>
        </Link>
        <p className="sf-theme"><span className="g">Genesis</span> to <span className="r">Regenesis</span></p>
        <p className="sf-about">National level student technical project and paper contest exhibition at GMR Institute of Technology, Rajam. 29 &amp; 30 January 2027.</p>
        {socialItems.length > 0 && (
          <ul className="sf-social" aria-label="GMRIT on social media">
            {socialItems.map((s) => (
              <li key={s.key}>
                <a className={`sf-social-a sf-social-a--${s.kind}`} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d={s.d} /></svg>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {exploreLinks.length > 0 && (
        <nav className="sf-col" aria-label="Explore">
          <h2>Explore</h2>
          <ul>
            {exploreLinks.map((l) => (
              <li key={l.to}><Link to={l.to}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      )}

      <div className="sf-col">
        <h2>Contact</h2>
        <ul>
          <li><a href="mailto:stepcone@gmritdu.edu.in"><Ico className="sf-ico--mail"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></Ico>stepcone@gmritdu.edu.in</a></li>
          <li><a href="mailto:stepcone2027@gmail.com"><Ico className="sf-ico--mail"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></Ico>stepcone2027@gmail.com</a></li>
          {helpDeskContacts().map((c) => (
            <li key={c.phone}><a href={telHref(c.phone)} aria-label={`Help desk: ${c.name}${c.role ? `, ${c.role}` : ''}, ${c.phone}`}><Ico className="sf-ico--phone"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" /></Ico><span>Help desk · {c.name}{c.role ? ` (${c.role})` : ''}<br /><b>{c.phone}</b></span></a></li>
          ))}
        </ul>
      </div>

      <div className="sf-col">
        <h2>Visit</h2>
        <address className="sf-address">
          GMR Institute of Technology<br />
          Rajam, Vizianagaram<br />
          Andhra Pradesh 532127
        </address>
        <div className="sf-visit-actions">
          <a className="sf-map" href={MAP_URL} target="_blank" rel="noopener noreferrer">
            <Ico className="sf-ico--pin"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></Ico>
            Get directions
          </a>
          {navx.enabled && (navx.url || (hasNavxTeam && showTeam)) && (
            navx.url ? (
              <a className="sf-map sf-navx" href={navx.url} target="_blank" rel="noopener noreferrer" aria-label={`${navx.label} (opens in new tab)`}>
                <Ico className="sf-ico--navx"><circle cx="12" cy="12" r="9.5" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></Ico>
                <span>{navx.label}</span>
                <svg className="sf-navx-ext" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7" /><path d="M8 7h9v9" /></svg>
              </a>
            ) : (
              <Link className="sf-map sf-navx" to="/aboutTeam#navx-team" aria-label={`${navx.label} — NAVX Team`}>
                <Ico className="sf-ico--navx"><circle cx="12" cy="12" r="9.5" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></Ico>
                <span>{navx.label}</span>
              </Link>
            )
          )}
        </div>
      </div>
    </div>

    <div className="sf-ask-wrap"><FooterAsk /></div>

    {visits ? (
      <div className="sf-counter" role="status" aria-label={`${Number(visits).toLocaleString('en-IN')} visits so far`}>
        <p className="sf-counter-label">Visitors so far</p>
        <div className="sf-counter-digits" aria-hidden="true">
          {String(Math.max(0, Math.floor(Number(visits)))).padStart(6, '0').split('').map((d, i) => <span key={i} className="sf-digit">{d}</span>)}
        </div>
        <p className="sf-counter-note">Thank you for being part of STEPCONE 2027</p>
      </div>
    ) : null}

    <div className="sf-bar">
      <div className="sf-bar-inner">
        <p className="sf-copy">© 2027 STEPCONE, GMRIT</p>
        {(showPrivacy || showTerms) && (
          <nav className="sf-legal" aria-label="Legal">
            {showPrivacy && <Link to="/privacypolicy">Privacy policy</Link>}
            {showTerms && <Link to="/termsconditions">Terms and conditions</Link>}
          </nav>
        )}
        <p className="sf-lite">
          {IS_LITE_PATH
            ? <a href={BASE}>Switch to full version</a>
            : <a href={`${BASE}lite/`}>Lite version (faster on slow phones)</a>}
        </p>
        {showTeam && (
          <p className="sf-devs">
            <Link to="/aboutTeam#tech-crew" aria-label="Made by Team Phoenix — View Tech Crew">
              Made by <strong>Team Phoenix</strong>
            </Link>
          </p>
        )}
      </div>
    </div>
  </footer>
  );
};

export default Footer;
