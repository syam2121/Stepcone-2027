import React, { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import './OldFlagship.css';
import { APP_BASE } from '../utils/paths.js';

// The 5D theme (Discover, Design, Develop, Decarbonise, Deliver) on the Genesis-to-Regenesis infinity loop.
// While this section is pinned, scrolling draws the loop; each word pops out as the drawing reaches it.
// Two layouts: a wide loop for laptops, a vertical loop for phones.

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function loopPath({ cx, cy, a, k, vertical }, steps = 260) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = Math.PI + (i / steps) * Math.PI * 2; // start at the left (or top) end
    const s = Math.sin(t), c = Math.cos(t), den = 1 + s * s;
    const u = (a * c) / den;
    const v = ((a * s * c) / den) * k;
    const x = vertical ? cx + v : cx + u;
    const y = vertical ? cy + u : cy + v;
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

// line icons, 24x24
const ICONS = {
  code: <><path d="m16 18 6-6-6-6" /><path d="m8 6-6 6 6 6" /></>,
  chip: <><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" rx="1" /><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2" /></>,
  paper: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M16 13H8M16 17H8M10 9H8" /></>,
  drone: <><path d="M7.5 7.5 16.5 16.5M16.5 7.5 7.5 16.5" /><circle cx="5" cy="5" r="3" /><circle cx="19" cy="5" r="3" /><circle cx="5" cy="19" r="3" /><circle cx="19" cy="19" r="3" /><rect x="10" y="10" width="4" height="4" rx="1" /></>,
  forge: <><path d="m15 12-8.4 8.4a2.1 2.1 0 1 1-3-3L12 9" /><path d="m18 15 4-4" /><path d="m21.5 11.5-1.9-1.9A2 2 0 0 1 19 8.2V7l-2.3-2.3a6 6 0 0 0-4.2-1.7L9 3l.9.8A6.2 6.2 0 0 1 12 8.4V10l2 2h1.2a2 2 0 0 1 1.4.6l1.9 1.9" /></>,
  x: <><rect x="3" y="3" width="18" height="18" rx="5" /><path d="m15.5 8.5-7 7M8.5 8.5l7 7" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  leaf: <><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.5 2 8 0 5.5-4.8 10-10 10Z" /><path d="M2 21c0-3 1.9-5.4 5.2-6.4" /></>,
  flag: <><path d="M4 22V4" /><path d="M4 4h13l-2 4 2 4H4" /></>,
  trophy: <><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22" /><path d="M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8" /><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" /></>,
};

// The 5D theme around the loop, in order. `at` is how far along the drawing (0..1) each one lights up; side picks its colour.
// d = laptop layout (viewBox 1000x600), m = phone layout (viewBox 400x800).
const EVENTS = [
  { name: ['Discover'], icon: 'search', side: 'g', at: 0.06,
    d: { x: 130, y: 150, line: 'M168 150 H272 L335 190', label: 'below' },
    m: { x: 200, y: 64, line: 'M200 96 V150', label: 'right' } },
  { name: ['Design'], icon: 'pen', side: 'g', at: 0.2,
    d: { x: 130, y: 450, line: 'M168 450 H272 L335 410', label: 'below' },
    m: { x: 345, y: 232, line: 'M316 240 L288 247', label: 'below' } },
  { name: ['Develop'], icon: 'code', side: 'c', at: 0.34,
    d: { x: 500, y: 86, line: 'M500 124 V292', label: 'right' },
    m: { x: 55, y: 400, line: 'M86 400 H192', label: 'below' } },
  { name: ['Decarbonise'], icon: 'leaf', side: 'r', at: 0.5,
    d: { x: 870, y: 150, line: 'M832 150 H728 L665 190', label: 'below' },
    m: { x: 345, y: 568, line: 'M316 560 L288 553', label: 'below' } },
  { name: ['Deliver'], icon: 'flag', side: 'r', at: 0.68,
    d: { x: 870, y: 450, line: 'M832 450 H728 L665 410', label: 'below' },
    m: { x: 200, y: 736, line: 'M200 704 V650', label: 'right' } },
];

const LAYOUTS = {
  d: { view: '0 0 1000 600', loop: { cx: 500, cy: 300, a: 270, k: 1.15, vertical: false }, r: 36, icon: 1.3, font: 15 },
  m: { view: '0 0 400 800', loop: { cx: 200, cy: 400, a: 250, k: 1, vertical: true }, r: 29, icon: 1.05, font: 13 },
};

function Stage({ which }) {
  const L = LAYOUTS[which];
  const d = useMemo(() => loopPath(L.loop), [L]);
  const gid = `flGrad-${which}`;
  return (
    <svg className={`fl-svg fl-svg-${which}`} viewBox={L.view} aria-hidden="true">
      <defs>
        {which === 'd' ? (
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="220" y1="0" x2="780" y2="0">
            <stop offset="0%" stopColor="#2468ff" /><stop offset="32%" stopColor="#19c3ff" /><stop offset="50%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#7dff6b" /><stop offset="100%" stopColor="#ffc94a" />
          </linearGradient>
        ) : (
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" y1="140" x2="0" y2="660">
            <stop offset="0%" stopColor="#2468ff" /><stop offset="32%" stopColor="#19c3ff" /><stop offset="50%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#7dff6b" /><stop offset="100%" stopColor="#ffc94a" />
          </linearGradient>
        )}
      </defs>

      <path d={d} className="fl-track" />
      <path d={d} className="fl-path fl-path-glow" stroke={`url(#${gid})`} pathLength="1000" />
      <path d={d} className="fl-path" stroke={`url(#${gid})`} pathLength="1000" data-comet-path />
      <circle className="fl-core" cx={L.loop.cx} cy={L.loop.cy} r="7" />
      <circle className="fl-comet" r={which === 'd' ? 6 : 5} cx={-20} cy={-20} />

      {EVENTS.map((e) => {
        const p = e[which];
        const s = L.icon;
        const lines = e.name;
        const below = p.label === 'below';
        const tx = below ? p.x : p.x + L.r + 12;
        const ty = below ? p.y + L.r + L.font + 6 : p.y - (lines.length > 1 ? L.font * 0.35 : -L.font * 0.35);
        return (
          <a key={e.icon} href={`${APP_BASE}events`} className={`fl-node fl-${e.side}`} data-at={e.at} aria-label={lines.join(' ')}>
            <path d={p.line} className="fl-link" pathLength="100" />
            <g className="fl-dot">
              <circle cx={p.x} cy={p.y} r={L.r} className="fl-ring" />
              <g transform={`translate(${p.x - 12 * s} ${p.y - 12 * s}) scale(${s})`} className="fl-icon">{ICONS[e.icon]}</g>
            </g>
            <text x={tx} y={ty} className="fl-label" textAnchor={below ? 'middle' : 'start'} style={{ fontSize: L.font }}>
              {lines.map((t, i) => <tspan key={t} x={tx} dy={i === 0 ? 0 : L.font * 1.25}>{t}</tspan>)}
            </text>
          </a>
        );
      })}
    </svg>
  );
}

const FlagshipLoop = () => {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const nodes = Array.from(root.querySelectorAll('[data-at]'));
    const svgs = Array.from(root.querySelectorAll('.fl-svg'));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const setDraw = (draw, done) => {
      root.style.setProperty('--draw', draw.toFixed(4));
      nodes.forEach((n) => n.classList.toggle('on', draw >= parseFloat(n.dataset.at)));
      root.classList.toggle('is-done', done);
      svgs.forEach((svg) => {
        if (svg.getBoundingClientRect().width === 0) return; // the hidden layout
        const path = svg.querySelector('[data-comet-path]');
        const comet = svg.querySelector('.fl-comet');
        if (!path || !comet) return;
        const len = path.getTotalLength();
        const pt = path.getPointAtLength(len * draw);
        comet.setAttribute('cx', pt.x.toFixed(1));
        comet.setAttribute('cy', pt.y.toFixed(1));
        comet.style.opacity = draw > 0.002 && draw < 0.998 ? '1' : '0';
      });
    };

    if (reduce) {
      root.classList.add('is-static');
      setDraw(1, true);
      return undefined;
    }

    let ticking = false;
    const update = () => {
      ticking = false;
      const r = root.getBoundingClientRect();
      const total = Math.max(1, r.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / total));
      const draw = smooth(0.05, 0.8, p);
      setDraw(draw, p > 0.84);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div className="flagship" ref={rootRef} role="region" aria-labelledby="flagship-title">
      <div className="flagship-stage">
        <div className="flagship-head">
          <p className="flagship-eyebrow">The 5D theme</p>
          <h2 id="flagship-title" className="flagship-title">
            From <span className="g">Genesis</span> to <span className="r">Regenesis</span>
          </h2>
        </div>

        <div className="flagship-art">
          <Stage which="d" />
          <Stage which="m" />
        </div>

        <div className="flagship-foot">
          <Link to="/events" className="flagship-cta">Explore all events</Link>
        </div>

        {/* readable list for screen readers */}
        <ul className="visually-hidden">
          {EVENTS.map((e) => <li key={e.icon}>{e.name.join(' ')}</li>)}
        </ul>
      </div>
    </div>
  );
};

export default FlagshipLoop;
