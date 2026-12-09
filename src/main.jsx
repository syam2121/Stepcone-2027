import { createRoot } from 'react-dom/client'
import React, { Suspense, lazy } from 'react'
import './index.css'
import App from './App.jsx'
import './bootstrap-lite.css';
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { PATHS, LEGACY_ROUTES, APP_BASE } from './paths.js';

import ScrollToTop from './Components/ScrollToTop.jsx';
import RouteTitle from './Components/RouteTitle.jsx';
import OfflineBar from './Components/OfflineBar.jsx';
import SiteBackground from './Components/SiteBackground.jsx';
import './network.js';
import RouteErrorBoundary from './Components/RouteErrorBoundary.jsx';
import RouteLoading from './Components/RouteLoading.jsx';
import { applyContentOverrides } from './contentOverride.js';
import { startThemeEffects } from './themeEffects.js';
import { isAdmin } from './adminAuth.js';
import { isLite } from './lite.js';
import './modern.css';
import './theme2027.css';
import './classic.css';
import './light.css';

startThemeEffects();
if (isLite()) document.body.classList.add('lite');

const MainPage = lazy(() => import('./Components/MainPage.jsx'));
const EventsPage = lazy(() => import('./Components/EventsPage.jsx'));
const EventsLanding = lazy(() => import('./Components/EventsLanding.jsx'));
const EventDetails = lazy(() => import('./Components/EventDetails.jsx'));
const SignUp = lazy(() => import('./Components/SignUp.jsx'));
const AboutPage = lazy(() => import('./Components/AboutPage.jsx'));
const Registrations = lazy(() => import('./Components/Registrations.jsx'));
const Login = lazy(() => import('./Components/Login.jsx'));
const Profile = lazy(() => import('./Components/Profile.jsx'));
const ResetPassword = lazy(() => import('./Components/ResetPassword.jsx'));
const CoordinatorDashboard = lazy(() => import('./Components/CoordinatorDashboard.jsx'));
const AdminCoordinators = lazy(() => import('./Components/AdminCoordinators.jsx'));
const EventRegisterForm = lazy(() => import('./Components/EventRegisterForm.jsx'));
const InvalidPage = lazy(() => import('./Components/InvalidPage.jsx'));
const GeneralRegistration = lazy(() => import('./Components/GeneralRegistration.jsx'));
const StepconeAdmin = lazy(() => import('./Components/StepconeAdmin.jsx'));
const TreasurerDashboard = lazy(() => import('./Components/TreasurerDashboard.jsx'));
const Details = lazy(() => import('./Components/Details.jsx'));
const Queries = lazy(() => import('./Components/Queries.jsx'));
const Privacy_policy = lazy(() => import('./Components/Privacy_policy.jsx'));
const Terms_conditions = lazy(() => import('./Components/Terms_conditions.jsx'));
const Admin_Login = lazy(() => import('./Components/Admin_Login.jsx'));
const CheckoutEvent = lazy(() => import('./Components/CheckoutEvent.jsx'));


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
          <Route path={PATHS.register} element={<Registrations />} />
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
          <Route path="/coordinator" element={<CoordinatorDashboard />} />
          <Route path="/B90sc86-2025-adm-g19M98R/coordinators" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R/coordinators"><AdminCoordinators /></RequireAdmin>} />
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
