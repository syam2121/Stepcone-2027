import { createRoot } from 'react-dom/client'
import React, { Suspense, lazy } from 'react'
import './styles/index.css'
import App from './App.jsx'
import './styles/bootstrap-lite.css';
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { PATHS, LEGACY_ROUTES, APP_BASE } from './utils/paths.js';

import ScrollToTop from './components/ScrollToTop.jsx';
import RouteTitle from './components/RouteTitle.jsx';
import OfflineBar from './components/OfflineBar.jsx';
import SiteBackground from './components/SiteBackground.jsx';
import './utils/network.js';
import RouteErrorBoundary from './components/RouteErrorBoundary.jsx';
import RouteLoading from './components/RouteLoading.jsx';
import { applyContentOverrides } from './utils/contentOverride.js';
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
const AdminSpocs = lazy(() => import('./pages/admin/AdminSpocs.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings.jsx'));
const EventRegisterForm = lazy(() => import('./pages/EventRegisterForm.jsx'));
const InvalidPage = lazy(() => import('./pages/InvalidPage.jsx'));
const GeneralRegistration = lazy(() => import('./pages/GeneralRegistration.jsx'));
const StepconeAdmin = lazy(() => import('./pages/admin/StepconeAdmin.jsx'));
const TreasurerDashboard = lazy(() => import('./pages/admin/TreasurerDashboard.jsx'));
const Details = lazy(() => import('./pages/Details.jsx'));
const Queries = lazy(() => import('./pages/admin/Queries.jsx'));
const Privacy_policy = lazy(() => import('./pages/Privacy_policy.jsx'));
const Terms_conditions = lazy(() => import('./pages/Terms_conditions.jsx'));
const Admin_Login = lazy(() => import('./pages/admin/Admin_Login.jsx'));
const CheckoutEvent = lazy(() => import('./pages/CheckoutEvent.jsx'));


// Admin and treasurer pages: checked every time the route renders, so signing in or out takes effect at once.
const RequireAdmin = ({ children, from }) => (isAdmin() ? children : <Navigate to="/admin" replace state={{ from }} />);


// Links made before the site used clean addresses look like /stepcone/#/login: turn them into /stepcone/login
if (window.location.hash.startsWith('#/')) {
  window.history.replaceState(null, '', APP_BASE + window.location.hash.slice(2));
}

applyContentOverrides().finally(() => createRoot(document.getElementById('root')).render(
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
          <Route path="/" element={<MainPage />} />
          <Route path="/events" element={<EventsLanding />} />
          <Route path="/events/:category" element={<EventsPage />} />
          <Route path={PATHS.eventDetails} element={<EventDetails />} />
          <Route path={PATHS.register} element={<Navigate to="/events?view=all" replace />} />
          <Route path={PATHS.general} element={<GeneralRegistration />} />
          <Route path={PATHS.eventForm} element={<EventRegisterForm />} />
          <Route path={PATHS.signup} element={<SignUp />} />
          <Route path={PATHS.login} element={<Login />} />
          <Route path={PATHS.profile} element={<Profile />} />
          <Route path={PATHS.resetPassword} element={<ResetPassword />} />
          <Route path={PATHS.team} element={<AboutPage />} />
          <Route path={PATHS.about} element={<Details />} />
          {LEGACY_ROUTES.map((r) => <Route key={r.from} path={r.from} element={<Navigate to={r.to} replace />} />)}
          <Route path="/B90sc86-2025-adm-g19M98R" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R"><StepconeAdmin /></RequireAdmin>} />
          <Route path="/treasurer-dashboard" element={<RequireAdmin from="/treasurer-dashboard"><TreasurerDashboard /></RequireAdmin>} />
          <Route path="/treasurer" element={<RequireAdmin from="/treasurer"><TreasurerDashboard /></RequireAdmin>} />
          <Route path="/90sc86-2025-adm-g19M98R/stepcone-queries" element={<RequireAdmin from="/90sc86-2025-adm-g19M98R/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/B90sc86-2025-adm-g19M98R/stepcone-queries" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/treasurer-dashboard/stepcone-queries" element={<RequireAdmin from="/treasurer-dashboard/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/spocs" element={<SpocDashboard />} />
          <Route path="/spoc" element={<Navigate to="/spocs" replace />} />
          <Route path="/coordinator" element={<Navigate to="/spocs" replace />} />
          <Route path="/B90sc86-2025-adm-g19M98R/spocs" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R/spocs"><AdminSpocs /></RequireAdmin>} />
          <Route path="/B90sc86-2025-adm-g19M98R/settings" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R/settings"><AdminSettings /></RequireAdmin>} />
          <Route path="/B90sc86-2025-adm-g19M98R/coordinators" element={<Navigate to="/B90sc86-2025-adm-g19M98R/spocs" replace />} />
          <Route path="/aboutTeam" element={<AboutPage />} />
          <Route path="/privacypolicy" element={<Privacy_policy />} />
          <Route path="/termsconditions" element={<Terms_conditions />} />
          <Route path="/checkout" element={<CheckoutEvent />} />
          <Route path="/admin" element={<Admin_Login />} />
          <Route path='*' element={<InvalidPage />} />
        </Routes>
        </RouteErrorBoundary>
        </div>
      </Suspense>
      <App />
    </BrowserRouter>
  </>
));



if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => {
      registration.unregister();
    });
  });
}
