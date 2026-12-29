import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import './MainPage.css';
import AOS from 'aos';
import 'aos/dist/aos.css';

import Navbar from '../Components/Navbar';
import AnnouncementBar from '../Components/AnnouncementBar.jsx';
const MediaPartner = lazy(() => import('../Components/MediaPartner'));
const StudentBodies_pg4 = lazy(() => import('../Components/StudentBodies_pg4'));
const Footer = lazy(() => import('../Components/Footer'));
const Faq = lazy(() => import('../Components/Faq.jsx'));
const OldTop = lazy(() => import('../old/OldTop.jsx'));
const OldDivider = lazy(() => import('../old/OldDivider.jsx'));
const OldBottom = lazy(() => import('../old/OldBottom.jsx'));
import { isLite, looksWeak, probePerformance } from '../utils/lite.js';
import { isSlowConnection } from '../utils/network.js';
import { BASE } from '../utils/paths.js';
import { startHomeReveal } from '../utils/homeReveal.js';

// On a slow connection a section is only fetched when the visitor scrolls close to it
const NearScreen = ({ children, minHeight = '60vh' }) => {
  const [show, setShow] = useState(!isSlowConnection());
  const ref = useRef(null);
  useEffect(() => startHomeReveal(), []);   // sections glide in as they scroll into view
  useEffect(() => {
    if (show) return undefined;
    if (!('IntersectionObserver' in window)) { setShow(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect(); } }, { rootMargin: '500px 0px' });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [show]);
  return show ? children : <div ref={ref} style={{ minHeight }} />;
};

const MainPage = () => {
  // a slow-looking device on the normal site is only offered the Lite address, never switched without asking
  const [offerLite, setOfferLite] = useState(() => {
    try { return !isLite() && looksWeak() && sessionStorage.getItem('sc-lite-offer') !== 'no'; } catch { return false; }
  });
  const closeOffer = () => { try { sessionStorage.setItem('sc-lite-offer', 'no'); } catch { /* ignore */ } setOfferLite(false); };
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    AOS.init({ duration: 800, disable: isLite() });
    probePerformance();
  }, []);

  return (
    <>
      {offerLite && (
        <div role="status" style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 1500, display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 14, background: 'var(--t-surface)', border: '1px solid var(--t-olive-line)', color: 'var(--t-text)', fontSize: '.9rem' }}>
          <span>Site running slowly? Try the Lite version.</span>
          <span style={{ display: 'flex', gap: 8, flex: 'none' }}>
            <a href={`${BASE}lite/`} style={{ padding: '6px 12px', borderRadius: 999, background: 'var(--t-olive)', color: 'var(--t-on-green)', textDecoration: 'none', fontWeight: 700 }}>Open Lite</a>
            <button type="button" onClick={closeOffer} aria-label="Dismiss" style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
          </span>
        </div>
      )}
      <AnnouncementBar docked="top" />
      <Navbar />
      <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
        <OldTop />
        <NearScreen><MediaPartner /></NearScreen>
        <OldDivider />
        <NearScreen><StudentBodies_pg4 /></NearScreen>
        <OldBottom />
        <NearScreen><Footer /></NearScreen>
        <NearScreen><Faq /></NearScreen>
      </Suspense>
    </>
  );
};

export default MainPage;
