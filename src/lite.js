// "Lite mode": the heavy animations (intro, circuit background, looping hero) are skipped on weak phones,
// slow connections and for people who asked for less motion. Add ?lite=1 to force it, ?lite=0 to force it off.
export function isLite() {
  try {
    const q = window.location.search;
    if (/[?&]lite=1\b/.test(q)) return true;
    if (/[?&]lite=0\b/.test(q)) return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    const c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return true;
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return true;
    if (localStorage.getItem('sc-slow') === '1') return true; // an earlier visit measured slow frames
  } catch { /* unknown: stay in full mode */ }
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
