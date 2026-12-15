// Home page entrances: sections below the hero glide in as they scroll into view.
// The elements are picked by selector here (so the section components stay untouched), including sections that mount
// later. Nothing is hidden unless this runs: no motion for "reduce motion" users or the Lite site, and if the script
// never starts every element simply stays visible.
import { isLite } from './lite.js';

const RULES = [
  // [selector, entrance, stagger siblings]
  ['.old-home .poster-text-wrapper', 'left', false],
  ['.old-home .poster-img-container', 'right', false],
  ['.mp .mp-card', 'up', true],
  ['.bodies-main .sx-head', 'up', false],
  ['.bodies-main .sb-row', 'fade', true],
  ['footer.sf .sf-inner > *', 'up', true],
];

export function startHomeReveal() {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || isLite() || !('IntersectionObserver' in window)) return () => {};
  const root = document.documentElement;
  root.classList.add('reveal-on');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  const scan = () => {
    RULES.forEach(([sel, kind, stagger]) => {
      document.querySelectorAll(sel).forEach((el, i) => {
        if (el.dataset.reveal) return;
        el.dataset.reveal = kind;
        if (stagger) el.style.setProperty('--ri', String(i % 6));
        io.observe(el);
      });
    });
  };
  let queued = false;
  const mo = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  });
  scan();
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    mo.disconnect();
    io.disconnect();
    root.classList.remove('reveal-on');
    document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
  };
}
