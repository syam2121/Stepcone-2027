import { useEffect, useState, lazy, Suspense } from 'react';
import './MainPage.css';
import AOS from 'aos';
import 'aos/dist/aos.css';

import Navbar from './Navbar';
const PosterPage_pg3 = lazy(() => import('./PosterPage_pg3'));
const MediaPartner = lazy(() => import('./MediaPartner'));
const StudentBodies_pg4 = lazy(() => import('./StudentBodies_pg4'));
const Footer = lazy(() => import('./Footer'));
import StartingPage from './StartingPage.jsx';
import IntroSplash from './IntroSplash.jsx';
import LivingCircuit from './LivingCircuit.jsx';
import AvailableRegistrationsPopup from './AvailableRegistrationsPopup.jsx';
import { isLite, probePerformance } from '../lite.js';

const HOME_SECTIONS = [
  { id: 'home', label: 'Home', selector: '.starting-page-main' },
  { id: 'poster', label: 'Poster', selector: '.poster-section' },
  { id: 'partner', label: 'Partner', selector: '.media-partner-main' },
  { id: 'bodies', label: 'Bodies', selector: '.bodies-main' },
  { id: 'journey', label: 'Journey', selector: '.footer-wrapper' },
];

const SectionScrollNav = () => {
  const [activeId, setActiveId] = useState('home');

  useEffect(() => {
    const updateActive = () => {
      const mid = window.innerHeight * 0.45;
      let current = 'home';
      HOME_SECTIONS.forEach((sec) => {
        const el = document.querySelector(sec.selector);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= mid) current = sec.id;
      });
      setActiveId(current);
    };

    let raf = 0;
    const onScroll = () => {
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          updateActive();
        });
      }
    };
    updateActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const jumpTo = (selector) => {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="sc-scroll-nav" aria-label="Page sections">
      {HOME_SECTIONS.map((sec) => (
        <button
          key={sec.id}
          type="button"
          className={activeId === sec.id ? 'is-on' : ''}
          onClick={() => jumpTo(sec.selector)}
          aria-current={activeId === sec.id ? 'true' : undefined}
        >
          <span>{sec.label}</span>
          <span className="dot" aria-hidden="true" />
        </button>
      ))}
    </nav>
  );
};

const MainPage = () => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    AOS.init({ duration: 800 });
    probePerformance();
  }, []);

  return (
    <>
      <IntroSplash />
      {!isLite() && <LivingCircuit fixed />}

      <Navbar />
      <SectionScrollNav />
      <AvailableRegistrationsPopup />
      <StartingPage />
      <Suspense fallback={<div className="sc-section-fallback" />}>
        <PosterPage_pg3 />
        <MediaPartner />
        <StudentBodies_pg4 />
        <Footer />
      </Suspense>
    </>
  );
};

export default MainPage;
