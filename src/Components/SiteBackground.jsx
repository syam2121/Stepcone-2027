import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { isLite } from '../utils/lite.js';

const OldBackground = lazy(() => import('../old/OldBackground.jsx'));

// The moving circuit-board background, behind every public page (home, about, events, event crew, sign-in...).
// Admin, treasurer and coordinator dashboards keep a plain background, and the Lite site never draws it.
const NO_BACKGROUND = /^\/(B?90sc86-2025-adm|treasurer|coordinator|spocs?|admin\b)/;

const SiteBackground = () => {
  const { pathname } = useLocation();
  if (isLite() || NO_BACKGROUND.test(pathname)) return null;
  return <Suspense fallback={null}><OldBackground /></Suspense>;
};

export default SiteBackground;
