import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isLite } from '../lite.js';
import './IntroSplash.css';

// STEPCONE 2026 -> 2027 intro.
// A point of light bursts into particles that spell 2026 (violet, quantum), glitch, jump through a warp,
// flow as the Genesis-to-Regenesis infinity loop while a robot hand and a growing vine meet at its centre,
// and finally settle into 2027. Plays once per browser session on the home page; add ?intro=1 to replay.

const SEEN_KEY = 'sc_intro_2027_seen';

// timeline, in ms from the moment fonts are ready
const TL = {
  release: 380,
  glitchA: 1880,
  glitchB: 2120,
  warpA: 2120,
  warpPeak: 2520,
  loop: 2820,
  touch: 4300,
  formB: 4850,
  end: 7400,
};

const PAL_2026 = [[196, 160, 255], [154, 77, 255], [17, 230, 255], [236, 228, 255]];
const STOPS = [[0, [36, 104, 255]], [0.3, [25, 195, 255]], [0.5, [255, 255, 255]], [0.7, [125, 255, 107]], [1, [255, 201, 74]]];
function gradAt(v) {
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const [p0, c0] = STOPS[i - 1];
      const [p1, c1] = STOPS[i];
      const f = (v - p0) / (p1 - p0);
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
    }
  }
  return STOPS[STOPS.length - 1][1];
}
const LUT_RGB = Array.from({ length: 64 }, (_, i) => gradAt(i / 63));
const LUT = LUT_RGB.map((c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`);

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function shouldPlay() {
  try {
    if (/[?&]intro=1\b/.test(window.location.search)) return true;
    if (isLite()) return false;
    return sessionStorage.getItem(SEEN_KEY) !== '1';
  } catch (e) {
    return false;
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Pixel positions covered by `text` when drawn centred at (W/2, cy).
function sampleText(text, W, H, fontPx, cy) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${fontPx}px Orbitron, "Plus Jakarta Sans", system-ui, sans-serif`;
  if ('letterSpacing' in g) g.letterSpacing = `${Math.round(fontPx * 0.05)}px`;
  g.fillText(text, W / 2, cy);
  const data = g.getImageData(0, 0, W, H).data;
  const gap = Math.max(2, Math.round(fontPx / 52));
  const pts = [];
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y += gap) {
    for (let x = 0; x < W; x += gap) {
      if (data[(y * W + x) * 4 + 3] > 140) {
        pts.push([x, y]);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  return { pts: shuffle(pts), box: { x0, x1, y0, y1 } };
}

const LEAVES = [
  { x: 748, y: 326, r: -40, d: 3.45 },
  { x: 700, y: 296, r: 38, d: 3.6 },
  { x: 646, y: 276, r: -32, d: 3.75 },
  { x: 594, y: 264, r: 42, d: 3.9 },
  { x: 540, y: 258, r: -36, d: 4.02 },
  { x: 486, y: 252, r: 32, d: 4.14 },
  { x: 446, y: 250, r: -30, d: 4.22 },
];

const IntroSplash = () => {
  const [show, setShow] = useState(() => typeof window !== 'undefined' && shouldPlay());
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const rootRef = useRef(null);
  const canvasRef = useRef(null);

  const finish = useCallback(() => {
    setLeaving(true);
    document.body.classList.remove('intro-active'); // lets the hero play its own entrance underneath
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* ignore */ }
    setTimeout(() => setShow(false), 700);
  }, []);

  // lock scrolling, pause the hero, Escape skips
  useEffect(() => {
    if (!show) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('intro-active');
    const onKey = (e) => { if (e.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      document.body.classList.remove('intro-active');
    };
  }, [show, finish]);

  // start only once the display font is available, so the particle text has the right shape
  useEffect(() => {
    if (!show) return undefined;
    let done = false;
    const go = () => { if (!done) { done = true; setReady(true); } };
    const t = setTimeout(go, 700);
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('800 100px Orbitron'), document.fonts.load('700 20px Orbitron')]).then(go, go);
    } else go();
    return () => clearTimeout(t);
  }, [show]);

  // particle engine: physics runs in fixed 1/60 s steps of real time, so every shape lands on cue
  // even when a slow phone only draws 20 frames a second; drawing is batched by colour.
  useEffect(() => {
    if (!show || !ready) return undefined;
    const canvas = canvasRef.current;
    const root = rootRef.current;
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, cx = 0, cy = 0, loopA = 0, fontPx = 0;
    let A26 = null, A27 = null;

    const lem = (u) => {
      const s = Math.sin(u), c = Math.cos(u), d = 1 + s * s;
      return [cx + (loopA * c) / d, cy + ((loopA * s * c) / d) * 1.15];
    };

    const layout = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2;
      cy = H * 0.5;
      fontPx = Math.round(Math.min(W * 0.23, H * 0.27, 250));
      loopA = Math.min(W * 0.42, H * 0.62, 520);
      A26 = sampleText('2026', W, H, fontPx, cy);
      A27 = sampleText('2027', W, H, fontPx, cy);
      root.style.setProperty('--yt', `${A27.box.y0}px`);
      root.style.setProperty('--yb', `${A27.box.y1}px`);
    };
    layout();

    const N = Math.round(Math.min(1100, Math.max(700, (W * H) / 1100)));
    const parts = Array.from({ length: N }, (_, i) => {
      const r = Math.random();
      return {
        x: cx + (Math.random() - 0.5) * 3,
        y: cy + (Math.random() - 0.5) * 3,
        vx: 0,
        vy: 0,
        k: 0.75 + Math.random() * 0.55,
        seed: Math.random() * 6.283,
        delay: Math.random() * 340,
        pi: r < 0.4 ? 0 : r < 0.65 ? 1 : r < 0.88 ? 2 : 3, // 2026 palette index
        g: i % 4, // twinkle group
        u: (i / N) * Math.PI * 2,
        off: (Math.random() - 0.5) * 8,
      };
    });
    const maxR = Math.hypot(W, H) * 0.62;
    const stars = Array.from({ length: Math.round(Math.min(120, (W * H) / 12000)) }, () => ({
      a: Math.random() * 6.283,
      r: Math.random() * maxR,
      z: 0.3 + Math.random() * 0.7,
      pr: 0,
    }));

    const PAL_S = PAL_2026.map((c) => `rgb(${c[0]},${c[1]},${c[2]})`);
    const mixCache = new Map();
    const mixed = (pi, li, m) => {
      const key = pi * 10000 + li * 10 + m;
      let s = mixCache.get(key);
      if (!s) {
        const a = PAL_2026[pi], b = LUT_RGB[li], f = m / 6;
        s = `rgb(${(a[0] + (b[0] - a[0]) * f) | 0},${(a[1] + (b[1] - a[1]) * f) | 0},${(a[2] + (b[2] - a[2]) * f) | 0})`;
        mixCache.set(key, s);
      }
      return s;
    };

    const STEP = 1 / 60;
    let released = false;
    let touched = false;
    let start = 0;
    let last = 0;
    let acc = 0;
    let raf = 0;

    const simulate = (t, dt) => {
      if (t >= TL.release && !released) {
        released = true;
        for (const p of parts) {
          const a = Math.random() * 6.283;
          const sp = 220 + Math.random() * 1150;
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
        }
      }
      if (t >= TL.touch && !touched) {
        touched = true;
        for (const p of parts) {
          const dx = p.x - cx, dy = p.y - cy;
          const d = Math.hypot(dx, dy) + 1;
          const f = 760 * Math.exp(-d / 170);
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        }
      }
      if (!released) return;

      const loopRamp = smooth(TL.loop, TL.loop + 450, t);
      const formRamp = smooth(TL.formB, TL.formB + 500, t);
      for (let i = 0; i < N; i++) {
        const p = parts[i];
        let tx = null, ty = 0, K = 0, C = 0;
        if (t < TL.warpA) {
          if (t - TL.release < p.delay) {
            C = 2.4; // still flying out of the burst
          } else {
            const q = A26.pts[i % A26.pts.length];
            tx = q[0]; ty = q[1];
            if (t > 1250) { tx += Math.sin(t * 0.013 + p.seed) * 1.2; ty += Math.cos(t * 0.011 + p.seed) * 1.2; }
            K = 150 * p.k; C = 1.75 * Math.sqrt(K);
          }
        } else if (t < TL.loop) {
          // warp: spiral outwards
          const dx = p.x - cx, dy = p.y - cy;
          const d = Math.hypot(dx, dy) + 0.01;
          p.vx += ((dx / d) * 1500 - (dy / d) * 1700) * dt;
          p.vy += ((dy / d) * 1500 + (dx / d) * 1700) * dt;
          p.vx *= 0.985; p.vy *= 0.985;
        } else if (t < TL.formB) {
          const pos = lem(p.u + (t - TL.loop) * 0.0008);
          tx = pos[0]; ty = pos[1] + p.off;
          K = (70 + 150 * loopRamp) * p.k; C = 1.8 * Math.sqrt(K);
        } else {
          const q = A27.pts[i % A27.pts.length];
          tx = q[0]; ty = q[1];
          if (t > TL.formB + 1300) { tx += Math.sin(t * 0.009 + p.seed) * 0.8; ty += Math.cos(t * 0.008 + p.seed) * 0.8; }
          K = (40 + 150 * formRamp) * p.k; C = 1.85 * Math.sqrt(K);
        }
        if (tx !== null) {
          p.vx += ((tx - p.x) * K - p.vx * C) * dt;
          p.vy += ((ty - p.y) * K - p.vy * C) * dt;
        } else if (C) {
          p.vx -= p.vx * C * dt;
          p.vy -= p.vy * C * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    };

    const frame = (now) => {
      if (!start) { start = now; last = now; }
      const t = now - start;
      if (import.meta.env.DEV) { window.__introT = t; window.__introParts = parts; } // dev-only inspection hooks
      const real = Math.min(0.25, (now - last) / 1000);
      last = now;

      // physics in fixed steps of real time
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < 16) {
        simulate(t - (acc - STEP) * 1000, STEP);
        acc -= STEP;
        steps++;
      }
      if (steps === 16) acc = 0;

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // ---- background stars, stretched into streaks during the warp ----
      const wf = smooth(TL.warpA, TL.warpPeak, t) * (1 - smooth(TL.warpPeak + 120, TL.loop + 250, t));
      const spd = 0.025 + wf * 3.4;
      ctx.strokeStyle = ctx.fillStyle = t < TL.warpPeak ? 'rgb(214,196,255)' : 'rgb(208,226,255)';
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = wf > 0.04 ? 0.75 : 0.55;
      ctx.beginPath();
      for (const s of stars) {
        const r0 = s.r;
        s.r += (s.r + 10) * spd * real * s.z;
        if (s.r > maxR) { s.r = 6 + Math.random() * 40; s.a = Math.random() * 6.283; continue; }
        const ca = Math.cos(s.a), sa = Math.sin(s.a);
        const x1 = cx + ca * s.r, y1 = cy + sa * s.r;
        if (wf > 0.04) {
          const len = (s.r - r0) * 3 + 1;
          ctx.moveTo(x1 - ca * len, y1 - sa * len);
          ctx.lineTo(x1, y1);
        } else {
          const sz = 0.9 + s.z * 0.9;
          ctx.rect(x1, y1, sz, sz);
        }
      }
      if (wf > 0.04) ctx.stroke(); else ctx.fill();

      // ---- the genesis spark ----
      if (t < TL.release + 500) {
        const grow = smooth(0, TL.release, t);
        const fade = 1 - smooth(TL.release, TL.release + 500, t);
        const r = 6 + 46 * grow + Math.sin(t * 0.03) * 3;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(200,170,255,.75)');
        g.addColorStop(1, 'rgba(154,77,255,0)');
        ctx.globalAlpha = fade;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 6.283);
        ctx.fill();
        ctx.globalAlpha = 0.7 * fade;
        ctx.fillStyle = '#fff';
        ctx.fillRect(cx - r * 2.2, cy - 0.75, r * 4.4, 1.5);
        ctx.fillRect(cx - 0.75, cy - r * 1.4, 1.5, r * 2.8);
      }
      if (!released) { raf = requestAnimationFrame(frame); return; }

      // ---- particles, grouped by colour and twinkle group ----
      const mixQ = Math.round(smooth(2260, 2820, t) * 6); // 0..6
      const toText = smooth(TL.formB, TL.formB + 700, t);
      const gx0 = (cx - loopA) + (A27.box.x0 - (cx - loopA)) * toText;
      const gx1 = (cx + loopA) + (A27.box.x1 - (cx + loopA)) * toText;
      const gw = Math.max(1, gx1 - gx0);
      const glitch = t > TL.glitchA && t < TL.glitchB;
      const gseed = Math.floor(t / 55);
      const bandH = Math.max(6, fontPx * 0.09);
      const size = 2.2;

      const buckets = new Map();
      for (let i = 0; i < N; i++) {
        const p = parts[i];
        let dx = 0;
        if (glitch) {
          const h = hash(Math.floor(p.y / bandH) * 31 + gseed);
          if (h > 0.58) dx = (h - 0.79) * fontPx * 0.55;
        }
        let col;
        if (mixQ === 0) col = PAL_S[p.pi];
        else {
          const li = (clamp01((p.x - gx0) / gw) * 63) | 0;
          col = mixQ === 6 ? LUT[li] : mixed(p.pi, li, mixQ);
        }
        const speed = Math.hypot(p.vx, p.vy);
        const fast = speed > 160;
        const key = (fast ? 'L' : p.g) + col;
        let b = buckets.get(key);
        if (!b) { b = { col, fast, g: p.g, pts: [] }; buckets.set(key, b); }
        if (fast) {
          const tail = Math.min(70, speed * 0.035) / speed;
          b.pts.push(p.x + dx - p.vx * tail, p.y - p.vy * tail, p.x + dx, p.y);
        } else {
          b.pts.push(p.x + dx, p.y);
        }
      }

      ctx.lineWidth = size * 0.9;
      for (const b of buckets.values()) {
        const pts = b.pts;
        ctx.beginPath();
        if (b.fast) {
          ctx.globalAlpha = 0.9;
          for (let j = 0; j < pts.length; j += 4) { ctx.moveTo(pts[j], pts[j + 1]); ctx.lineTo(pts[j + 2], pts[j + 3]); }
          ctx.strokeStyle = b.col;
          ctx.stroke();
        } else {
          ctx.globalAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.0045 + b.g * 1.7));
          const h = size / 2;
          for (let j = 0; j < pts.length; j += 2) ctx.rect(pts[j] - h, pts[j + 1] - h, size, size);
          ctx.fillStyle = b.col;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(layout, 150); };
    window.addEventListener('resize', onResize);
    const endTimer = setTimeout(finish, TL.end);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(rt);
      clearTimeout(endTimer);
      window.removeEventListener('resize', onResize);
    };
  }, [show, ready, finish]);

  if (!show) return null;

  return (
    <div
      ref={rootRef}
      className={`intro ${ready ? 'is-ready' : ''} ${leaving ? 'intro-leave' : ''}`}
      role="dialog"
      aria-label="STEPCONE 2027 intro"
    >
      <div className="intro-bg" />

      {/* quantum orbits behind 2026 */}
      <div className="intro-atom" aria-hidden="true">
        <span className="ia-orbit ia-o1"><i /></span>
        <span className="ia-orbit ia-o2"><i /></span>
        <span className="ia-orbit ia-o3"><i /></span>
      </div>

      <canvas ref={canvasRef} className="intro-canvas" aria-hidden="true" />
      <div className="intro-warpflash" aria-hidden="true" />

      {/* robot hand (Genesis) and growing vine (Regenesis) meet at the centre of the loop */}
      <svg className="intro-scene" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <linearGradient id="isMetal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f2f8ff" />
            <stop offset="42%" stopColor="#a9c4e8" />
            <stop offset="100%" stopColor="#36578a" />
          </linearGradient>
          <linearGradient id="isJoint" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a71a8" />
            <stop offset="100%" stopColor="#132744" />
          </linearGradient>
          <linearGradient id="isLeaf" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d6ffb0" />
            <stop offset="100%" stopColor="#2fbf55" />
          </linearGradient>
          <linearGradient id="isStem" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stopColor="#2a9d4a" />
            <stop offset="100%" stopColor="#8dff72" />
          </linearGradient>
          <radialGradient id="isPetal" cx="50%" cy="85%" r="80%">
            <stop offset="0%" stopColor="#fff6d6" />
            <stop offset="60%" stopColor="#ffd76a" />
            <stop offset="100%" stopColor="#ffb84a" />
          </radialGradient>
        </defs>

        {/* circuit traces on the technology side */}
        <g className="is-circuit" stroke="#19c3ff" fill="none" strokeWidth="1.6">
          <path d="M20 150 H110 L140 180 H214" pathLength="100" />
          <path d="M40 372 H138 L170 340 H236" pathLength="100" />
          <path d="M0 214 H74 L96 236 H140" pathLength="100" />
          <circle cx="214" cy="180" r="3.5" fill="#19c3ff" />
          <circle cx="236" cy="340" r="3.5" fill="#19c3ff" />
          <circle cx="140" cy="236" r="3" fill="#19c3ff" />
        </g>

        <g className="is-robot">
          <g transform="translate(-48 273) rotate(-3)">
            <circle cx="0" cy="0" r="30" fill="url(#isJoint)" stroke="#19c3ff" strokeWidth="2.5" />
            <rect x="0" y="-15" width="200" height="30" rx="15" fill="url(#isMetal)" />
            <rect x="20" y="-10" width="160" height="4" rx="2" fill="#fff" opacity=".6" />
            <rect x="98" y="5" width="62" height="4" rx="2" fill="#19c3ff" className="is-led" />
            <g fill="#2b4a78">
              <rect x="40" y="1" width="3" height="9" rx="1.5" />
              <rect x="48" y="1" width="3" height="9" rx="1.5" />
              <rect x="56" y="1" width="3" height="9" rx="1.5" />
            </g>
            <g className="is-forearm">
              <rect x="200" y="-12" width="150" height="24" rx="12" fill="url(#isMetal)" />
              <rect x="216" y="-8" width="120" height="3" rx="1.5" fill="#fff" opacity=".6" />
              <circle cx="300" cy="5" r="2.4" fill="#19c3ff" className="is-led" />
              <circle cx="310" cy="5" r="2.4" fill="#19c3ff" className="is-led is-led-2" />
              <circle cx="320" cy="5" r="2.4" fill="#19c3ff" className="is-led" />
              <g className="is-hand">
                <rect x="356" y="-16" width="38" height="32" rx="11" fill="url(#isMetal)" />
                <rect x="364" y="-25" width="27" height="9" rx="4.5" fill="url(#isMetal)" transform="rotate(-12 364 -21)" />
                <rect x="388" y="-6" width="48" height="11" rx="5.5" fill="url(#isMetal)" />
                <circle cx="405" cy="-0.5" r="1.7" fill="#2b4a78" />
                <circle cx="420" cy="-0.5" r="1.7" fill="#2b4a78" />
                <rect x="384" y="6" width="22" height="9" rx="4.5" fill="url(#isMetal)" />
                <rect x="380" y="13" width="18" height="8" rx="4" fill="url(#isMetal)" />
                <circle cx="436" cy="-0.5" r="3" fill="#dffaff" className="is-tip" />
              </g>
              <circle cx="350" cy="0" r="14" fill="url(#isJoint)" stroke="#19c3ff" strokeWidth="2.5" />
              <circle cx="350" cy="0" r="4.5" fill="#bff4ff" className="is-led" />
              <circle cx="200" cy="0" r="20" fill="url(#isJoint)" stroke="#19c3ff" strokeWidth="3" />
              <circle cx="200" cy="0" r="7" fill="#19c3ff" className="is-led is-led-2" />
            </g>
          </g>
        </g>

        <g className="is-vine">
          <path className="is-stem" d="M850 350 C 770 350, 735 302, 682 291 S 600 265, 560 262 S 470 251, 414 250" pathLength="1000" />
          <path className="is-curl" d="M592 264 c 4 -28, 36 -34, 42 -12 c 4 15, -14 21, -20 8" pathLength="100" />
          <path className="is-curl is-curl-2" d="M700 296 c -6 26, 22 40, 34 22 c 7 -11, -4 -22, -12 -14" pathLength="100" />
          {LEAVES.map((l, i) => (
            <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.r})`}>
              <path className="is-leaf" style={{ '--d': `${l.d}s` }} d="M0 0 C 8 -15, 28 -15, 36 0 C 28 11, 8 11, 0 0 Z" fill="url(#isLeaf)" />
            </g>
          ))}
          <g transform="translate(414 250)">
            <g className="is-bloom">
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse key={a} cx="0" cy="-9" rx="5.5" ry="9.5" fill="url(#isPetal)" transform={`rotate(${a})`} />
              ))}
              <circle r="4.6" fill="#fffbe8" />
            </g>
          </g>
        </g>

        {[520, 600, 660, 720, 770].map((x, i) => (
          <circle key={x} cx={x} cy="430" r="2.6" className="is-seed" style={{ '--d': `${4.45 + i * 0.22}s` }} />
        ))}
      </svg>

      {/* the touch */}
      <div className="intro-flash" aria-hidden="true" />
      <div className="intro-shock" aria-hidden="true" />
      <div className="intro-shock intro-shock-2" aria-hidden="true" />

      {/* words */}
      <div className="it-top" aria-hidden="true">STEPCONE</div>
      <p className="it-old" aria-hidden="true">Bits to QBits <span>·</span> A quantum leap</p>
      <p className="it-new">
        <b className="it-gen">Genesis</b> <b className="it-to">to</b> <b className="it-regen">Regenesis</b>
      </p>
      <p className="it-meta">
        <span className="it-nw">19<sup>th</sup> edition</span> <span className="it-dot">•</span> <span className="it-nw">29<sup>th</sup> &amp; 30<sup>th</sup> Jan 2027</span>
      </p>
      <span className="visually-hidden">STEPCONE 2027, Genesis to Regenesis</span>

      <p className="it-credit">
        <span className="it-credit-label">Made by</span>{' '}
        <span className="it-credit-name">M. Syam Krishna Reddy</span>
        <span className="it-credit-meta">3rd year · IT</span>
      </p>

      <button type="button" className="intro-skip" onClick={finish}>Skip intro</button>
    </div>
  );
};

export default IntroSplash;
