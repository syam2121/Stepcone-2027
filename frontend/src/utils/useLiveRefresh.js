import { useEffect, useRef } from 'react';

// Keeps an admin / SPOC panel current without pressing "Refresh": calls `reload` when the tab or window comes back
// into view (e.g. after testing a payment in another tab) and every `everyMs` while the panel is visible.
// Skips while offline or hidden, and never runs two reloads at once.
export default function useLiveRefresh(reload, { everyMs = 30000, enabled = true } = {}) {
  const ref = useRef(reload);
  ref.current = reload;

  useEffect(() => {
    if (!enabled) return undefined;
    let busy = false;
    let last = Date.now();
    const run = async () => {
      if (busy || document.hidden || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      busy = true;
      last = Date.now();
      try { await ref.current?.(); } catch { /* the panel shows its own errors */ } finally { busy = false; }
    };
    // coming back to the tab: refresh unless it was just refreshed
    const onBack = () => { if (!document.hidden && Date.now() - last > 3000) run(); };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    const timer = everyMs > 0 ? window.setInterval(run, everyMs) : null;
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      if (timer) window.clearInterval(timer);
    };
  }, [enabled, everyMs]);
}
