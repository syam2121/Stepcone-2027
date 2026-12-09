// Page addresses. Readable paths, e.g. /stepcone/login (the old base64-looking addresses still redirect here).
export const PATHS = {
  about: '/about',
  eventDetails: '/event-details',
  register: '/register',
  general: '/general-registration',
  eventForm: '/event-registration',
  signup: '/signup',
  login: '/login',
  profile: '/profile',
  team: '/team',
  resetPassword: '/reset-password',
};

// Old address (before it was base64-encoded) -> new path. Used only to keep old links and emails working.
const OLD = {
  '/stepcone_$_@*502378r 34374 #$%3$%245 details': PATHS.about,
  '/stepcone_$_**23209@&***)(714)530$2-++ &&77886756event-details': PATHS.eventDetails,
  '/stepcone_$_**23209@&***)(714)530$2-++ && --registrations': '/events?view=all',
  "/stepcone_$_**23209@&***(072462)8''8&#%$@^#@#%$^&*^&%^$%#$@#General-Registration": PATHS.general,
  '/stepcone_$_**23209@&***)(714)530$2-++ && --eventRegsitrationForm': PATHS.eventForm,
  '/stepcone_$_@&&& 530$215 3478rg3 fv348r34 && --signup': PATHS.signup,
  '/stepcone_$_@&&& 530$215 && --login': PATHS.login,
  '/stepcone_$_@*502&502##$ -++==002) && --profile': PATHS.profile,
  '/stepcone_$_@*502&502##$ -++==*(&^%$#----developers and team': PATHS.team,
  '/stepcone_$_@&***)(714)530$215 && --event': '/events',
};
export const LEGACY_ROUTES = Object.entries(OLD).map(([old, to]) => ({ from: `/${btoa(old)}`, to }));

// The site folder, e.g. "/stepcone/" (or "/" on a preview host)
export const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

// Lite site: the same website under /stepcone/lite/ (fewest animations). The normal site stays at /stepcone/.
export const IS_LITE_PATH = (() => {
  try { return new RegExp('^' + BASE + 'lite(/|$)').test(window.location.pathname); } catch { return false; }
})();
// The folder the pages live in: /stepcone/ for the normal site, /stepcone/lite/ for Lite
export const APP_BASE = IS_LITE_PATH ? BASE + 'lite/' : BASE;
