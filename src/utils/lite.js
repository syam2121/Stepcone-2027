import { IS_LITE_PATH } from './paths.js';

// "Lite mode": the same website with the heavy animations and effects switched off. It lives at /stepcone/lite/
// (the normal site at /stepcone/ always stays normal). ?lite=1 forces it for a page load (handy for testing).
export function isLiteChosen() {
  try { return IS_LITE_PATH || /[?&]lite=1\b/.test(window.location.search); } catch { return false; }
}

export function isLite() {
  try {
    if (isLiteChosen()) return true;
    if (/[?&]lite=0\b/.test(window.location.search)) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;   // the visitor's own system setting
  } catch { return false; }
}

// A device that is probably too weak for the full site. Only used to SUGGEST the Lite address, never to switch.
export function looksWeak() {
  try {
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return true;
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return true;
    if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
      && ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 6) || (navigator.deviceMemory && navigator.deviceMemory <= 4))) return true;
    if (localStorage.getItem('sc-slow') === '1') return true;   // an earlier visit measured slow frames
  } catch { /* unknown */ }
  return false;
}

// Runs once per device: counts how long 40 frames take while the page is idle. A slow result is remembered
// so the next visit starts in Lite mode. (Never switches anything on the current visit.)
export function probePerformance() {
  try {
    if (localStorage.getItem('sc-slow') !== null) return;
    let n = 0, t0 = 0;
    const tick = (t) => {
      if (document.hidden) return requestAnimationFrame(tick);
      if (!t0) t0 = t;
      if (++n < 40) return requestAnimationFrame(tick);
      localStorage.setItem('sc-slow', (t - t0) / 39 > 34 ? '1' : '0');
    };
    setTimeout(() => requestAnimationFrame(tick), 6000);
  } catch { /* ignore */ }
}
