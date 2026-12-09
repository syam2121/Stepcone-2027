/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isLite } from '../lite.js';

const ENTRANCE_VARIANTS = ['sc-enter--fade', 'sc-enter--slide', 'sc-enter--zoom', 'sc-enter--reveal'];
const OPENED_ROUTES_KEY = 'sc_opened_routes_v1';

// Random entrance preset on first open of each route; revisits render immediately (#1 & #2).
const RouteEntrance = ({ children }) => {
  const { pathname } = useLocation();
  const lastVariantRef = useRef('');
  const [cls, setCls] = useState('sc-enter--seen');

  useEffect(() => {
    if (isLite() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setCls('sc-enter--seen');
      return;
    }
    let seen = [];
    try {
      seen = JSON.parse(sessionStorage.getItem(OPENED_ROUTES_KEY) || '[]');
    } catch {
      seen = [];
    }
    if (seen.includes(pathname)) {
      setCls('sc-enter--seen');
      return;
    }
    const pool = ENTRANCE_VARIANTS.filter((v) => v !== lastVariantRef.current);
    const picked = pool[Math.floor(Math.random() * pool.length)] || ENTRANCE_VARIANTS[0];
    lastVariantRef.current = picked;
    setCls(`sc-enter ${picked}`);
    try {
      sessionStorage.setItem(OPENED_ROUTES_KEY, JSON.stringify([...seen, pathname]));
    } catch {
      /* ignore storage quota */
    }
  }, [pathname]);

  return <div key={pathname} className={cls}>{children}</div>;
};

export default RouteEntrance;
