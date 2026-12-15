import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PATHS, IS_LITE_PATH } from '../utils/paths.js';

const SITE = 'STEPCONE 2027';
const PAGES = {
  '/': ['STEPCONE 2027 | National technical fest at GMRIT, Rajam', 'STEPCONE 2027, the 19th edition: Genesis to Regenesis. National level technical project and paper contest exhibition at GMR Institute of Technology, Rajam. 29 and 30 January 2027.'],
  '/events': ['Events', 'Browse all STEPCONE 2027 events by category and department.'],
  [PATHS.about]: ['About STEPCONE', 'About STEPCONE, the annual national technical festival of GMR Institute of Technology, Rajam.'],
  [PATHS.team]: ['Event crew', 'The faculty convenors and the team behind STEPCONE 2027.'],
  '/aboutTeam': ['Event crew', 'The faculty convenors and the team behind STEPCONE 2027.'],
  '/council-referrals': ['Council referrals', 'Student council members check their STEPCONE 2027 referral progress.'],
  '/bulk-registration': ['Bulk registration', 'Register 10 or more students from your college for STEPCONE 2027 at a group discount.'],
  '/event-monitors': ['Event monitors', 'The student council and the department SPOCs who monitor STEPCONE 2027 events.'],
  [PATHS.eventForm]: ['Event registration', 'Register your team for a STEPCONE 2027 event.'],
  [PATHS.eventDetails]: ['Event details', 'Details, rules and registration for a STEPCONE 2027 event.'],
  [PATHS.general]: ['General registration', 'Choose the general registration package for STEPCONE 2027.'],
  [PATHS.signup]: ['Create an account', 'Create your STEPCONE 2027 account.'],
  [PATHS.login]: ['Sign in', 'Sign in to your STEPCONE 2027 account.'],
  [PATHS.resetPassword]: ['Reset password', 'Choose a new STEPCONE 2027 password.'],
  [PATHS.profile]: ['Your profile', 'Your STEPCONE 2027 profile and registered events.'],
  '/spocs': ['SPOCs Dashboard', 'Department SPOC sign-in for STEPCONE 2027.'],
  '/spoc': ['SPOCs Dashboard', 'Department SPOC sign-in for STEPCONE 2027.'],
  '/coordinator': ['SPOCs Dashboard', 'Department SPOC sign-in for STEPCONE 2027.'],
  '/B90sc86-2025-adm-g19M98R/settings': ['Admin Settings', 'Configure registration gates, theme colors, popup alerts, and events.'],
  '/B90sc86-2025-adm-g19M98R/spocs': ['Department SPOCs', 'Manage department SPOC logins for STEPCONE 2027.'],
  '/checkout': ['Checkout', 'Review your registration and pay.'],
  '/privacypolicy': ['Privacy policy', 'How STEPCONE 2027 handles your personal data.'],
  '/termsconditions': ['Terms and conditions', 'Terms and conditions for STEPCONE 2027.'],
};
const PRIVATE = /^\/(admin|treasurer|B90sc86|90sc86|checkout|profile|reset-password|coordinator|spocs?)/;

function setMeta(name, content) {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute('name', name); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

// Gives every page its own browser-tab title and description (and keeps private pages out of search results).
const RouteTitle = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const p = pathname.replace(/\/+$/, '') || '/';
    let entry = PAGES[p];
    const cat = p.match(/^\/events\/([^/]+)$/);
    if (!entry && cat) {
      const name = decodeURIComponent(cat[1]).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      entry = [`${name} events`, `${name} events at STEPCONE 2027.`];
    }
    if (!entry && PRIVATE.test(p)) entry = ['Admin', 'STEPCONE 2027.'];
    document.title = entry ? (p === '/' ? entry[0] : `${entry[0]} | ${SITE}`) : `Page not found | ${SITE}`;
    if (entry) setMeta('description', entry[1]);
    setMeta('robots', PRIVATE.test(p) || IS_LITE_PATH ? 'noindex, nofollow' : 'index, follow');
  }, [pathname]);
  return null;
};

export default RouteTitle;
