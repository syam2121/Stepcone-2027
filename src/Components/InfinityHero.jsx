import React, { useEffect, useMemo, useRef } from 'react';
import './InfinityHero.css';
import LivingCircuit from './LivingCircuit.jsx';

// STEPCONE 2027 "Genesis to Regenesis": an infinity loop that flows from blue (technology)
// on the left to green and gold (nature, renewal) on the right, over a city skyline at dawn.
// backdrop: draw the living-circuit board behind it (off on the home page, which has one page-wide layer).

const CX = 500;
const CY = 250;
const A = 430; // half-width of the loop

function lemniscatePath(steps = 240) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const s = Math.sin(t);
    const d = 1 + s * s;
    pts.push([CX + (A * Math.cos(t)) / d, CY + (A * s * Math.cos(t)) / d * 1.35]);
  }
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L') + ' Z';
}

// Deterministic "random" so the skyline is the same on every load.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildSkyline() {
  const r = rng(2027);
  const buildings = [];
  const windows = [];
  let x = 0;
  while (x < 1000) {
    const w = 18 + r() * 34;
    const h = 30 + r() * (x > 380 && x < 620 ? 120 : 75);
    buildings.push({ x, w, h });
    for (let wy = 150 - h + 8; wy < 146; wy += 9) {
      for (let wx = x + 4; wx < x + w - 5; wx += 7) {
        if (r() < 0.16) windows.push({ x: wx, y: wy, d: (r() * 6).toFixed(2) });
      }
    }
    x += w + 1 + r() * 3;
  }
  return { buildings, windows };
}

const PARTICLES = 10;

const InfinityHero = ({ backdrop = true }) => {
  const path = useMemo(() => lemniscatePath(), []);
  const { buildings, windows } = useMemo(() => buildSkyline(), []);
  const rootRef = useRef(null);

  // Mouse parallax (desktop pointers only): the loop and the city drift slightly with the cursor.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    let tx = 0, ty = 0, x = 0, y = 0;
    const onMove = (e) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    };
    const step = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.setProperty('--mx', x.toFixed(3));
      el.style.setProperty('--my', y.toFixed(3));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => { window.removeEventListener('mousemove', onMove); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="inf-hero" aria-hidden="true" ref={rootRef}>
      {backdrop && <LivingCircuit />}
      <div className="inf-dawn" />

      <svg className="inf-loop" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="infGrad" gradientUnits="userSpaceOnUse" x1="70" y1="0" x2="930" y2="0">
            <stop offset="0%" stopColor="#1a5cff" />
            <stop offset="30%" stopColor="#19c3ff" />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#7dff6b" />
            <stop offset="100%" stopColor="#ffc94a" />
          </linearGradient>
          <radialGradient id="infCore">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="35%" stopColor="#c9f7ff" stopOpacity=".7" />
            <stop offset="100%" stopColor="#7dff6b" stopOpacity="0" />
          </radialGradient>
          <filter id="infBlur" x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
          <filter id="infDot" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <path id="infPath" d={path} />
        </defs>

        <use href="#infPath" className="inf-glow" stroke="url(#infGrad)" filter="url(#infBlur)" />
        <use href="#infPath" className="inf-line" stroke="url(#infGrad)" />
        <use href="#infPath" className="inf-flow" />
        <use href="#infPath" className="inf-flow inf-flow-2" />

        {Array.from({ length: PARTICLES }).map((_, i) => (
          <circle key={i} r={i % 3 === 0 ? 5 : 3.2} className={`inf-dot ${i % 2 ? 'inf-dot-green' : 'inf-dot-blue'}`} filter="url(#infDot)">
            <animateMotion dur="11s" repeatCount="indefinite" begin={`${(-i * 11) / PARTICLES}s`} rotate="auto">
              <mpath href="#infPath" />
            </animateMotion>
          </circle>
        ))}

        <g className="inf-core">
          <circle cx={CX} cy={CY} r="46" fill="url(#infCore)" />
          <path d={`M${CX} ${CY - 34} L${CX + 4} ${CY - 4} L${CX + 34} ${CY} L${CX + 4} ${CY + 4} L${CX} ${CY + 34} L${CX - 4} ${CY + 4} L${CX - 34} ${CY} L${CX - 4} ${CY - 4} Z`} fill="#fff" opacity=".9" />
        </g>
      </svg>

      <svg className="inf-city" viewBox="0 0 1000 150" preserveAspectRatio="none">
        <defs>
          <linearGradient id="infCityGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1f3a" />
            <stop offset="100%" stopColor="#02060d" />
          </linearGradient>
        </defs>
        {buildings.map((b, i) => (
          <rect key={i} x={b.x} y={150 - b.h} width={b.w} height={b.h} fill="url(#infCityGrad)" />
        ))}
        {windows.map((w, i) => (
          <rect key={`w${i}`} x={w.x} y={w.y} width="2.6" height="3.4" className="inf-win" style={{ animationDelay: `${w.d}s` }} />
        ))}
        <g className="inf-turbine" transform="translate(905 60)">
          <rect x="-1.2" y="0" width="2.4" height="90" fill="#0d2540" />
          <g className="inf-blades">
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" />
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" transform="rotate(120)" />
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" transform="rotate(240)" />
          </g>
        </g>
        <g className="inf-turbine" transform="translate(960 80) scale(.7)">
          <rect x="-1.2" y="0" width="2.4" height="100" fill="#0d2540" />
          <g className="inf-blades inf-blades-slow">
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" />
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" transform="rotate(120)" />
            <path d="M0 0 L-2 -34 L0 -36 L2 -34 Z" fill="#cfe9ff" transform="rotate(240)" />
          </g>
        </g>
      </svg>
    </div>
  );
};

export default InfinityHero;
