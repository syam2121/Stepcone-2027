import { createRoot } from 'react-dom/client'
import React, { Suspense, lazy } from 'react'
import './index.css'
import App from './App.jsx'
import './bootstrap-lite.css';
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";

import ScrollToTop from './Components/ScrollToTop.jsx';
import { applyContentOverrides } from './contentOverride.js';
import { startThemeEffects } from './themeEffects.js';
import { isAdmin } from './adminAuth.js';
import { isLite } from './lite.js';
import './modern.css';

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
const SoveniourBook = lazy(() => import('./Components/SoveniourBook.jsx'));

const encodePath = (path) => btoa(path); // Encode using Base64
const decodePath = (encodedPath) => atob(encodedPath); // 

// Admin and treasurer pages: checked every time the route renders, so signing in or out takes effect at once.
const RequireAdmin = ({ children, from }) => (isAdmin() ? children : <Navigate to="/admin" replace state={{ from }} />);


applyContentOverrides().finally(() => createRoot(document.getElementById('root')).render(
  <>
    <HashRouter >
      <ScrollToTop />
      <Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#000' }}><div style={{ color: '#fff' }}>Loading...</div></div>}>
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/events" element={<EventsLanding />} />
          <Route path="/events/:category" element={<EventsPage />} />
          <Route path={`/${encodePath("/stepcone_$_@&***)(714)530$215 && --event")}`} element={<Navigate to="/events" replace />} />
          <Route path={`/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ &&77886756event-details")}`} element={<EventDetails />} />
          <Route path={`/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ && --registrations")}`} element={<Registrations />} />
          <Route path={`/${encodePath("/stepcone_$_**23209@&***(072462)8''8&#%$@^#@#%$^&*^&%^$%#$@#General-Registration")}`} element={<GeneralRegistration />} />
          <Route path={`/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ && --eventRegsitrationForm")}`} element={<EventRegisterForm />} />
          <Route path={`${encodePath("/stepcone_$_@&&& 530$215 3478rg3 fv348r34 && --signup")}`} element={<SignUp />} />
          <Route path={`${encodePath("/stepcone_$_@&&& 530$215 && --login")}`} element={<Login />} />
          <Route path={`${encodePath("/stepcone_$_@*502&502##$ -++==002) && --profile")}`} element={<Profile />} />
          <Route path={`/${encodePath("/stepcone_$_@*502&502##$ -++==*(&^%$#----developers and team")}`} element={<AboutPage />} />
          <Route path={`/${encodePath("/stepcone_$_@*502378r 34374 #$%3$%245 details")}`} element={<Details />} />
          <Route path="/B90sc86-2025-adm-g19M98R" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R"><StepconeAdmin /></RequireAdmin>} />
          <Route path="/treasurer-dashboard" element={<RequireAdmin from="/treasurer-dashboard"><TreasurerDashboard /></RequireAdmin>} />
          <Route path="/treasurer" element={<RequireAdmin from="/treasurer"><TreasurerDashboard /></RequireAdmin>} />
          <Route path="/90sc86-2025-adm-g19M98R/stepcone-queries" element={<RequireAdmin from="/90sc86-2025-adm-g19M98R/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/B90sc86-2025-adm-g19M98R/stepcone-queries" element={<RequireAdmin from="/B90sc86-2025-adm-g19M98R/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/treasurer-dashboard/stepcone-queries" element={<RequireAdmin from="/treasurer-dashboard/stepcone-queries"><Queries /></RequireAdmin>} />
          <Route path="/aboutTeam" element={<AboutPage />} />
          <Route path="/privacypolicy" element={<Privacy_policy />} />
          <Route path="/termsconditions" element={<Terms_conditions />} />
          <Route path="/checkout" element={<CheckoutEvent />} />
          <Route path="/admin" element={<Admin_Login />} />
          <Route path="/souvenir" element={<SoveniourBook />} />
          <Route path='*' element={<InvalidPage />} />
        </Routes>
      </Suspense>
      <App />
    </HashRouter>
  </>
));



if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => {
      registration.unregister();
    });
  });
}
