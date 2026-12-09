// STEPCONE 2027 site-wide motion: unified scroll progress, scroll-stage color shifts (#13),
// section-active typography/highlight tracking (#12/#14/#15), first-open reveals (#2), tap sparks, and tilt.
import './themeEffects.css';

const REVEAL_SELECTORS = [
  '.poster-text-wrapper', '.poster-img-container',
  '.media-partner-heading:not(.cultural-heading)', '.media-partner-card',
  '.studbodies-heading', '.circles-div > *',
  '.event-card-parent', '.events-help', '.flow-root-node', '.flow-node-button', '.department-row',
  '.sc-card-wrapper', '.dx-hi-card', '.dx-card', '.ed-section',
].join(',');

const SECTION_SELECTORS = '.starting-page-main, .poster-section, .media-partner-main, .bodies-main, .footer-wrapper, .ed-section, .dx-card';

const SPARK_TARGETS = 'button, .btn, a.nav-links, .event-details-btn, .department-chip, .social-link';
const SPARK_COLORS = ['#19c3ff', '#7dff6b', '#ffc94a', '#ffffff'];

function reducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function setupScrollEffects(withParallax) {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  const body = document.body;
  const root = document.documentElement;
  let lastY = window.scrollY;
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;

    bar.style.transform = `scaleX(${p})`;
    root.style.setProperty('--scroll-p', p.toFixed(4));
    body.dataset.scrollStage = p < 0.2 ? 'top' : p < 0.65 ? 'mid' : 'deep';
    body.classList.toggle('has-scrolled', y > 40);

    const menuOpen = document.querySelector('.menu--open');
    if (y < 140 || menuOpen) {
      body.classList.remove('nav-hide');
      lastY = y;
    } else if (y > lastY + 8) {
      body.classList.add('nav-hide');
      lastY = y;
    } else if (y < lastY - 8) {
      body.classList.remove('nav-hide');
      lastY = y;
    }

    if (withParallax) {
      root.style.setProperty('--hero-y', Math.min(y * 0.35, 400).toFixed(1));
    }
  };

  const kick = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };

  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick, { passive: true });
  update();
}

function setupScrollSectionObserver() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      entry.target.classList.toggle('is-scroll-active', entry.isIntersecting);
    });
  }, { rootMargin: '-18% 0px -32% 0px', threshold: 0.05 });

  const attach = (node) => {
    if (!(node instanceof Element)) return;
    if (node.matches(SECTION_SELECTORS) && !node.dataset.scObs) {
      node.dataset.scObs = '1';
      io.observe(node);
    }
    node.querySelectorAll(SECTION_SELECTORS).forEach((el) => {
      if (!el.dataset.scObs) {
        el.dataset.scObs = '1';
        io.observe(el);
      }
    });
  };

  new MutationObserver((muts) => {
    muts.forEach((m) => m.addedNodes.forEach(attach));
  }).observe(document.body, { childList: true, subtree: true });
  attach(document.body);
}

function setupReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('rv-in');
        io.unobserve(e.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  const prepare = (el) => {
    if (el.dataset.rvDone || el.hasAttribute('data-aos')) return;
    el.dataset.rvDone = '1';
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.92) {
      el.classList.add('rv-in');
      return;
    }
    const siblings = el.parentElement ? Array.from(el.parentElement.children) : [];
    const idx = Math.max(0, siblings.indexOf(el));
    const cap = el.parentElement && el.parentElement.matches('.circles-div') ? 10 : 6;
    el.style.setProperty('--rv-delay', `${Math.min(idx, cap) * 70}ms`);
    el.classList.add('rv');
    io.observe(el);
  };

  const scan = (node) => {
    if (!(node instanceof Element)) return;
    if (node.matches(REVEAL_SELECTORS)) prepare(node);
    node.querySelectorAll(REVEAL_SELECTORS).forEach(prepare);
  };

  let pending = [];
  let queued = false;
  const flush = () => { queued = false; const list = pending; pending = []; list.forEach(scan); };
  new MutationObserver((muts) => {
    muts.forEach((m) => m.addedNodes.forEach((n) => pending.push(n)));
    if (!queued && pending.length) { queued = true; requestAnimationFrame(flush); }
  }).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
}

function setupSparks() {
  document.addEventListener('pointerdown', (ev) => {
    const target = ev.target instanceof Element ? ev.target.closest(SPARK_TARGETS) : null;
    if (!target) return;
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.className = 'tap-spark';
      s.style.left = `${ev.clientX}px`;
      s.style.top = `${ev.clientY}px`;
      s.style.background = SPARK_COLORS[i % SPARK_COLORS.length];
      document.body.appendChild(s);
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const dist = 26 + Math.random() * 26;
      s.animate(
        [
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(.2)`, opacity: 0 },
        ],
        { duration: 520 + Math.random() * 200, easing: 'cubic-bezier(.2,.8,.2,1)' },
      ).onfinish = () => s.remove();
    }
  }, { passive: true });
}

function setupTilt() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const PAIRS = [
    ['.poster-img-container', '.poster-img-frame'],
    ['.media-partner-link', '.media-partner-card'],
  ];
  const HOSTS = PAIRS.map((p) => p[0]).join(', ');
  let host = null, el = null;
  let tx = 0, ty = 0, x = 0, y = 0, gx = 50, gy = 50;
  let raf = 0;

  const step = () => {
    raf = 0;
    if (!el) return;
    x += (tx - x) * 0.14;
    y += (ty - y) * 0.14;
    const settled = Math.abs(tx - x) < 0.01 && Math.abs(ty - y) < 0.01;
    if (settled && !host && tx === 0 && ty === 0) {
      el.style.transform = '';
      el.classList.remove('is-tilting');
      el = null;
      return;
    }
    el.style.transform = `perspective(1000px) rotateX(${y.toFixed(2)}deg) rotateY(${x.toFixed(2)}deg)`;
    el.style.setProperty('--gx', `${gx.toFixed(1)}%`);
    el.style.setProperty('--gy', `${gy.toFixed(1)}%`);
    if (!settled) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

  const release = () => {
    host = null;
    tx = 0; ty = 0;
    kick();
  };

  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const h = e.target instanceof Element ? e.target.closest(HOSTS) : null;
    if (!h) { if (host) release(); return; }
    const pair = PAIRS.find(([hs]) => h.matches(hs));
    const target = pair ? h.querySelector(pair[1]) : null;
    if (!target) return;
    if (el && el !== target) { el.style.transform = ''; el.classList.remove('is-tilting'); x = 0; y = 0; }
    host = h;
    el = target;
    el.classList.add('is-tilting');
    const r = h.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    tx = (px - 0.5) * 9;
    ty = (0.5 - py) * 7;
    gx = px * 100;
    gy = py * 100;
    kick();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (host) release(); });
  window.addEventListener('blur', () => { if (host) release(); });
}

export function startThemeEffects() {
  if (typeof window === 'undefined' || window.__stepconeFx) return;
  window.__stepconeFx = true;
  const calm = reducedMotion();
  setupScrollEffects(!calm);
  setupScrollSectionObserver();
  if (calm) return;
  setupReveal();
  setupSparks();
  setupTilt();
}
