import { createRoot } from 'react-dom/client'
import React, { Suspense, lazy } from 'react'
import './styles/index.css'
import App from './App.jsx'
import './styles/bootstrap-lite.css';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { PATHS, LEGACY_ROUTES, APP_BASE } from './utils/paths.js';

import ScrollToTop from './Components/ScrollToTop.jsx';
import RouteTitle from './Components/RouteTitle.jsx';
import OfflineBar from './Components/OfflineBar.jsx';
import SiteBackground from './Components/SiteBackground.jsx';
import './utils/network.js';
import RouteErrorBoundary from './Components/RouteErrorBoundary.jsx';
import RouteLoading from './Components/RouteLoading.jsx';
import { hydrateCachedOverrides, refreshContentOverrides, useContentVersion, isPageHidden } from './utils/contentOverride.js';
import { startThemeEffects } from './utils/themeEffects.js';
import { isAdmin } from './utils/adminAuth.js';
import { isLite } from './utils/lite.js';
import './styles/modern.css';
import './styles/theme2027.css';
import './styles/classic.css';
import './styles/light.css';

startThemeEffects();
if (isLite()) document.body.classList.add('lite');

const MainPage = lazy(() => import('./pages/MainPage.jsx'));
const EventsPage = lazy(() => import('./pages/EventsPage.jsx'));
const EventsLanding = lazy(() => import('./pages/EventsLanding.jsx'));
const EventDetails = lazy(() => import('./pages/EventDetails.jsx'));
const SignUp = lazy(() => import('./pages/SignUp.jsx'));
const AboutPage = lazy(() => import('./pages/AboutPage.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const SpocDashboard = lazy(() => import('./pages/admin/SpocDashboard.jsx'));
const EventRegisterForm = lazy(() => import('./pages/EventRegisterForm.jsx'));
const InvalidPage = lazy(() => import('./pages/InvalidPage.jsx'));
const GeneralRegistration = lazy(() => import('./pages/GeneralRegistration.jsx'));
const BulkRegistration = lazy(() => import('./pages/BulkRegistration.jsx'));
const StepconeAdmin = lazy(() => import('./pages/admin/StepconeAdmin.jsx'));
const Details = lazy(() => import('./pages/Details.jsx'));
const Privacy_policy = lazy(() => import('./pages/Privacy_policy.jsx'));
const Terms_conditions = lazy(() => import('./pages/Terms_conditions.jsx'));
const Admin_Login = lazy(() => import('./pages/admin/Admin_Login.jsx'));
const EventMonitors = lazy(() => import('./pages/EventMonitors.jsx'));
const CouncilReferrals = lazy(() => import('./pages/CouncilReferrals.jsx'));
const TreasurerGate = lazy(() => import('./pages/admin/TreasurerDashboard.jsx'));
const TreasurerScreen = lazy(() => import('./pages/admin/TreasurerDashboard.jsx').then((m) => ({ default: m.TreasurerScreen })));
const CheckoutEvent = lazy(() => import('./pages/CheckoutEvent.jsx'));


// Admin pages: checked every time the route renders, so signing in or out takes effect at once.
// (/treasurer handles its own separate Treasurer sign-in and ON/OFF gate inside TreasurerDashboard.)
const RequireAdmin = ({ children }) => {
  const loc = useLocation();
  return isAdmin() ? children : <Navigate to="/admin" replace state={{ from: loc.pathname + loc.search }} />;
};

// Public page visibility gate controlled from Admin Panel -> Settings -> Pages & Contact (never blocks admin/spocs/treasurer).
// Hidden pages are removed from Navbar/Footer links; direct visits redirect smoothly to the first visible page instead of an error screen.
const PageGate = ({ pageKey, children }) => {
  useContentVersion();
  if (!isPageHidden(pageKey)) return children;
  if (pageKey !== 'home' && !isPageHidden('home')) return <Navigate to="/" replace />;
  if (pageKey !== 'events' && !isPageHidden('events')) return <Navigate to="/events" replace />;
  if (pageKey !== 'about' && !isPageHidden('about')) return <Navigate to={PATHS.about} replace />;
  return <InvalidPage />;
};


// Links made before the site used clean addresses look like /stepcone/#/login: turn them into /stepcone/login
if (window.location.hash.startsWith('#/')) {
  window.history.replaceState(null, '', APP_BASE + window.location.hash.slice(2));
}

// Render immediately with cached theme/config; sync server overrides in the background (0ms boot block)
hydrateCachedOverrides();
// website switched OFF (index.html already replaced the page with the 500 screen): do not start the app
if (!window.__scSiteOff && document.getElementById('root')) createRoot(document.getElementById('root')).render(
  <>
    <BrowserRouter basename={APP_BASE.replace(/\/$/, '')}>
      <ScrollToTop />
      <RouteTitle />
      <OfflineBar />
      <SiteBackground />
      <Suspense fallback={<RouteLoading />}>
        <div id="content" tabIndex={-1} style={{ outline: 'none' }}>
        <RouteErrorBoundary>
        <Routes>
          <Route path="/" element={<PageGate pageKey="home"><MainPage /></PageGate>} />
          <Route path="/events" element={<PageGate pageKey="events"><EventsLanding /></PageGate>} />
          <Route path="/events/:category" element={<PageGate pageKey="events"><EventsPage /></PageGate>} />
          <Route path={PATHS.eventDetails} element={<PageGate pageKey="eventDetails"><EventDetails /></PageGate>} />
          <Route path={PATHS.register} element={<Navigate to="/events?view=all" replace />} />
          <Route path={PATHS.general} element={<PageGate pageKey="generalReg"><GeneralRegistration /></PageGate>} />
          <Route path="/bulk-registration" element={<PageGate pageKey="bulkReg"><BulkRegistration /></PageGate>} />
          <Route path={PATHS.eventForm} element={<PageGate pageKey="eventForm"><EventRegisterForm /></PageGate>} />
          <Route path={PATHS.signup} element={<PageGate pageKey="signup"><SignUp /></PageGate>} />
          <Route path={PATHS.login} element={<PageGate pageKey="login"><Login /></PageGate>} />
          <Route path={PATHS.profile} element={<PageGate pageKey="profile"><Profile /></PageGate>} />
          <Route path={PATHS.resetPassword} element={<ResetPassword />} />
          <Route path={PATHS.team} element={<PageGate pageKey="team"><AboutPage /></PageGate>} />
          <Route path={PATHS.about} element={<PageGate pageKey="about"><Details /></PageGate>} />
          {LEGACY_ROUTES.map((r) => <Route key={r.from} path={r.from} element={<Navigate to={r.to} replace />} />)}
          <Route path="/B90sc86-2025-adm-g19M98R" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R"><StepconeAdmin /></RequireAdmin>} />
          <Route path="/B90sc86-2025-adm-g19M98R/settings" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=settings" replace />} />
          <Route path="/B90sc86-2025-adm-g19M98R/spocs" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=spocs" replace />} />
          <Route path="/B90sc86-2025-adm-g19M98R/coordinators" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=spocs" replace />} />
          <Route path="/B90sc86-2025-adm-g19M98R/certificates" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=certificates" replace />} />
          <Route path="/B90sc86-2025-adm-g19M98R/stepcone-queries" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=queries" replace />} />
          <Route path="/90sc86-2025-adm-g19M98R/stepcone-queries" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=queries" replace />} />
          <Route path="/treasurer-dashboard" element={<Navigate to="/treasurer" replace />} />
          <Route path="/treasurer" element={<TreasurerGate><TreasurerScreen /></TreasurerGate>} />
          <Route path="/treasurer-dashboard/stepcone-queries" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=queries" replace />} />
          <Route path="/admin-control/*" element={<Navigate to="/B90sc86-2025-adm-g19M98R?tab=system" replace />} />
          <Route path="/spocs" element={<SpocDashboard />} />
          <Route path="/spoc" element={<Navigate to="/spocs" replace />} />
          <Route path="/coordinator" element={<Navigate to="/spocs" replace />} />
          <Route path="/aboutTeam" element={<PageGate pageKey="team"><AboutPage /></PageGate>} />
          <Route path="/techcrew" element={<Navigate to="/aboutTeam#tech-crew" replace />} />
          <Route path="/tech-crew" element={<Navigate to="/aboutTeam#tech-crew" replace />} />
          <Route path="/event-monitors" element={<PageGate pageKey="eventMonitors"><EventMonitors /></PageGate>} />
          <Route path="/council-referrals" element={<PageGate pageKey="councilReferrals"><CouncilReferrals /></PageGate>} />
          <Route path="/privacypolicy" element={<PageGate pageKey="privacy"><Privacy_policy /></PageGate>} />
          <Route path="/termsconditions" element={<PageGate pageKey="terms"><Terms_conditions /></PageGate>} />
          <Route path="/checkout" element={<PageGate pageKey="checkout"><CheckoutEvent /></PageGate>} />
          <Route path="/admin" element={<Admin_Login />} />
          <Route path='*' element={<InvalidPage />} />
        </Routes>
        </RouteErrorBoundary>
        </div>
      </Suspense>
      <App />
    </BrowserRouter>
  </>
);
refreshContentOverrides(true);



if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => {
      registration.unregister();
    });
  });
}
