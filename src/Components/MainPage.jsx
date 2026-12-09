import { useEffect, lazy, Suspense } from 'react';
import './MainPage.css';
import AOS from 'aos';
import 'aos/dist/aos.css';

import Navbar from './Navbar';
const PosterPage_pg3 = lazy(() => import('./PosterPage_pg3'));
const MediaPartner = lazy(() => import('./MediaPartner'));
const StudentBodies_pg4 = lazy(() => import('./StudentBodies_pg4'));
const Footer = lazy(() => import('./Footer'));
const Faq = lazy(() => import('./Faq.jsx'));
import StartingPage from './StartingPage.jsx';
import ThemeDivider from './ThemeDivider.jsx';
import IntroSplash from './IntroSplash.jsx';
import LivingCircuit from './LivingCircuit.jsx';
import { isLite, probePerformance } from '../lite.js';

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
      <StartingPage />
      <ThemeDivider />
      <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
        <PosterPage_pg3 />
        <ThemeDivider />
        <MediaPartner />
        <ThemeDivider />
        <StudentBodies_pg4 />
        <Footer />
        <Faq />
      </Suspense>
    </>
  );
};

export default MainPage;
