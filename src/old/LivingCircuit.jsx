import { useEffect, useRef } from 'react';
import { useTheme } from '../utils/theme.js';
import './LivingCircuit.css';

// "Genesis to Regenesis" backdrop: faint circuit traces with small chips, light pulses running along
// the traces, and leaves at some trace ends that light up when a pulse reaches them.
// fixed: one layer behind the whole page. It drifts slower than the scroll and its pulses turn from
//        Genesis blue at the top of the page to Regenesis green at the bottom.
// otherwise: fills its positioned parent (used in the sign-in and sign-up side panels).

const RAMP = [
  [0, [96, 150, 255]],
  [0.38, [40, 196, 255]],
  [0.72, [52, 211, 153]],
  [1, [150, 255, 120]],
];
// light mode: the same blue-to-green journey in the site's brand colours, drawn softly (no hot white cores, small halos)
const RAMP_LIGHT = [
  [0, [37, 99, 235]],
  [0.38, [6, 182, 212]],
  [0.72, [16, 185, 129]],
  [1, [34, 197, 94]],
];
const SHADES = 8;
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function rampColor(t, ramp = RAMP) {
  const RAMP = ramp;
  for (let i = 1; i < RAMP.length; i++) {
    if (t <= RAMP[i][0]) {
      const [t0, c0] = RAMP[i - 1];
      const [t1, c1] = RAMP[i];
      const k = (t - t0) / (t1 - t0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
    }
  }
  return RAMP[RAMP.length - 1][1];
}

// a soft round glow, drawn once per shade and stamped for every pulse head
function makeGlow(rgb, r, light = false) {
  const c = document.createElement('canvas');
  c.width = c.height = r * 2;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, light ? `rgba(${rgb},0.95)` : 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, `rgba(${rgb},${light ? 0.7 : 0.95})`);
  grad.addColorStop(0.45, `rgba(${rgb},${light ? 0.22 : 0.28})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
  return c;
}

function leafPath(ctx, x, y, ang, len, wid) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const p = (u, v) => [x + u * ca - v * sa, y + u * sa + v * ca];
  const [tx, ty] = p(len, 0);
  const [c1x, c1y] = p(len * 0.45, wid);
  const [c2x, c2y] = p(len * 0.45, -wid);
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(c1x, c1y, tx, ty);
  ctx.quadraticCurveTo(c2x, c2y, x, y);
}

// Lay out chips and traces on a grid. Traces run straight, bend 45 degrees, run diagonally for a
// cell or two and bend back, like tracks on a circuit board. Nothing crosses the top or bottom edge,
// so the tile repeats down the page without cut lines.
function buildBoard(W, TH, step) {
  const cols = Math.max(4, Math.floor(W / step));
  const rows = Math.max(6, Math.floor(TH / step));
  const ox = (W - cols * step) / 2 + step / 2;
  const used = new Uint8Array(cols * rows);
  const crossed = new Set();
  const inside = (c, r) => c >= 1 && c < cols - 1 && r >= 2 && r < rows - 2;
  const free = (c, r) => inside(c, r) && !used[r * cols + c];
  const take = (c, r) => { used[r * cols + c] = 1; };
  const px = (c) => ox + c * step;
  const py = (r) => step / 2 + r * step;

  // dim the traces that run behind the centre column, where the text and cards sit
  const floor = W < 640 ? 0.62 : 0.4;
  const fade = (x) => floor + (1 - floor) * smooth(0.12, 0.8, Math.abs(x / W - 0.5) * 2);

  const traces = [];
  const walk = (c, r, d, startPoint, fromChip) => {
    if (!free(c, r)) return;
    const cells = [[c, r]];
    take(c, r);
    const pts = [startPoint || [px(c), py(r)]];
    if (startPoint) pts.push([px(c), py(r)]);
    let segs = irand(2, 5);
    while (segs-- > 0) {
      const diag = d % 2 === 1;
      let len = diag ? irand(1, 3) : irand(2, 9);
      let moved = 0;
      while (len-- > 0) {
        const [dc, dr] = DIRS[d];
        const nc = c + dc, nr = r + dr;
        if (!free(nc, nr)) break;
        if (diag) {
          const key = Math.min(c, nc) + ',' + Math.min(r, nr);
          if (crossed.has(key)) break;
          crossed.add(key);
        }
        c = nc; r = nr;
        take(c, r);
        cells.push([c, r]);
        moved++;
      }
      if (moved) pts.push([px(c), py(r)]);
      if (!moved && pts.length > 1) break;
      d = (d + (Math.random() < 0.5 ? 1 : 7)) % 8;
    }
    if (cells.length < 4) return;
    // merge points that lie on one straight run
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i];
      const [lx, ly] = clean[clean.length - 1];
      if (x !== lx || y !== ly) clean.push(pts[i]);
    }
    const lens = [0];
    for (let i = 1; i < clean.length; i++) {
      lens.push(lens[i - 1] + Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]));
    }
    const last = clean[clean.length - 1];
    const prev = clean[clean.length - 2];
    let minY = Infinity, maxY = -Infinity, sx = 0;
    for (const [x, y] of clean) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); sx += x; }
    traces.push({
      pts: clean,
      lens,
      len: lens[lens.length - 1],
      minY,
      maxY,
      alpha: fade(sx / clean.length),
      fromChip,
      leaf: Math.random() < 0.34,
      endAng: Math.atan2(last[1] - prev[1], last[0] - prev[0]),
      glow: 0,
    });
  };

  // chips first, with traces leaving from their pins
  const chips = [];
  const chipCount = Math.max(2, Math.round((cols * rows) / 650));
  for (let k = 0; k < chipCount * 4 && chips.length < chipCount; k++) {
    const w = irand(2, 3), h = irand(2, 3);
    const c0 = irand(3, cols - w - 4), r0 = irand(4, rows - h - 5);
    let ok = true;
    for (let r = r0 - 2; r < r0 + h + 2 && ok; r++) for (let c = c0 - 2; c < c0 + w + 2; c++) if (!free(c, r)) { ok = false; break; }
    if (!ok) continue;
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) take(c, r);
    const x0 = px(c0) - step / 2, y0 = py(r0) - step / 2;
    chips.push({ x: x0 + 3, y: y0 + 3, w: w * step - 6, h: h * step - 6, alpha: fade(x0 + (w * step) / 2) });
    // pins: one trace from some of the cells along each side
    for (let c = c0; c < c0 + w; c++) {
      if (Math.random() < 0.7) walk(c, r0 - 1, 6, [px(c), y0 + 3], true);
      if (Math.random() < 0.7) walk(c, r0 + h, 2, [px(c), y0 + h * step - 3], true);
    }
    for (let r = r0; r < r0 + h; r++) {
      if (Math.random() < 0.7) walk(c0 - 1, r, 4, [x0 + 3, py(r)], true);
      if (Math.random() < 0.7) walk(c0 + w, r, 0, [x0 + w * step - 3, py(r)], true);
    }
  }

  // then loose traces across the rest of the board
  const tries = Math.round((cols * rows) / 46);
  for (let k = 0; k < tries; k++) {
    const c = irand(1, cols - 2), r = irand(2, rows - 3);
    if (!free(c, r)) continue;
    walk(c, r, irand(0, 3) * 2, null, false);
  }
  return { traces, chips };
}

function drawBoard(board, W, TH, dpr, light = false) {
  // dark mode: pale blue lines on the dark page; light mode: slate-teal lines on the pale page
  const ink = light ? '60, 100, 140' : '150, 180, 230';
  const chipFill = light ? '60, 100, 140' : '140, 170, 220';
  const k = light ? 1.35 : 1;
  const tile = document.createElement('canvas');
  tile.width = Math.round(W * dpr);
  tile.height = Math.round(TH * dpr);
  const g = tile.getContext('2d');
  g.scale(dpr, dpr);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  for (const ch of board.chips) {
    g.fillStyle = `rgba(${chipFill}, ${0.035 * k * ch.alpha})`;
    g.strokeStyle = `rgba(${ink}, ${0.2 * k * ch.alpha})`;
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect ? g.roundRect(ch.x, ch.y, ch.w, ch.h, 4) : g.rect(ch.x, ch.y, ch.w, ch.h);
    g.fill();
    g.stroke();
    // die mark in the corner
    g.beginPath();
    g.arc(ch.x + 6, ch.y + 6, 1.6, 0, Math.PI * 2);
    g.fillStyle = `rgba(${ink}, ${0.25 * k * ch.alpha})`;
    g.fill();
  }

  for (const t of board.traces) {
    g.strokeStyle = `rgba(${ink}, ${0.15 * k * t.alpha})`;
    g.lineWidth = 1.15;
    g.beginPath();
    g.moveTo(t.pts[0][0], t.pts[0][1]);
    for (let i = 1; i < t.pts.length; i++) g.lineTo(t.pts[i][0], t.pts[i][1]);
    g.stroke();

    const [ex, ey] = t.pts[t.pts.length - 1];
    if (t.leaf) {
      g.beginPath();
      leafPath(g, ex, ey, t.endAng - 0.5, 11, 4.6);
      g.fillStyle = `rgba(${light ? '5, 150, 105' : '52, 211, 153'}, ${0.2 * k * t.alpha})`;
      g.fill();
    } else {
      g.beginPath();
      g.arc(ex, ey, 2.6, 0, Math.PI * 2);
      g.lineWidth = 1.1;
      g.strokeStyle = `rgba(${ink}, ${0.22 * k * t.alpha})`;
      g.stroke();
    }
    if (!t.fromChip) {
      const [sx, sy] = t.pts[0];
      g.beginPath();
      g.arc(sx, sy, 2.2, 0, Math.PI * 2);
      g.fillStyle = `rgba(${ink}, ${0.2 * k * t.alpha})`;
      g.fill();
    }
  }
  return tile;
}

// point and heading at distance s along a trace
function pointAt(t, s) {
  const { pts, lens } = t;
  let i = 1;
  while (i < lens.length - 1 && lens[i] < s) i++;
  const seg = lens[i] - lens[i - 1] || 1;
  const k = Math.min(1, Math.max(0, (s - lens[i - 1]) / seg));
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k, i];
}

const LivingCircuit = ({ fixed = false, className = '' }) => {
  const light = useTheme() === 'light';
  const rootRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (fixed) document.body.classList.add('lc-on');

    let W = 0, H = 0, TH = 0, dpr = 1, builtW = 0;
    let board = null, tile = null;
    let glows = [];
    let pulses = [];
    let raf = 0, last = 0, lastDraw = 0, spawnIn = 0;
    let offset = 0, progress = 0;
    let mouse = null;

    const shadeFor = (t) => Math.max(0, Math.min(SHADES - 1, Math.round(t * (SHADES - 1))));
    const shadeRgb = Array.from({ length: SHADES }, (_, i) => rampColor(i / (SHADES - 1), light ? RAMP_LIGHT : RAMP));

    const readScroll = () => {
      if (!fixed) return;
      const y = window.scrollY || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      offset = y * 0.3;
      progress = Math.min(1, Math.max(0, y / max));
      root.style.setProperty('--lc-p', progress.toFixed(3));
    };

    const build = () => {
      const rect = fixed ? { width: window.innerWidth, height: window.innerHeight } : root.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      // rebuild the board only when the width changes (phones resize the height while scrolling)
      if (!board || Math.abs(W - builtW) > 2) {
        const step = W < 640 ? 24 : 28;
        TH = fixed ? Math.max(1000, Math.round((H * 1.5) / step) * step) : H + step * 2;
        board = buildBoard(W, TH, step);
        tile = drawBoard(board, W, TH, dpr, light);
        builtW = W;
        pulses = [];
      }
      if (!glows.length) glows = shadeRgb.map((c) => makeGlow(c.join(','), 16, light));
    };

    // pick a trace that is on screen now, near the pointer when there is one
    const pickTrace = (off) => {
      const tr = board.traces;
      if (!tr.length) return null;
      if (mouse && Math.random() < 0.45) {
        const my = (((mouse.y + off) % TH) + TH) % TH;
        let best = null, bestD = 170;
        for (const t of tr) {
          if (my < t.minY - 170 || my > t.maxY + 170) continue;
          for (const [x, y] of t.pts) {
            const d = Math.abs(x - mouse.x) + Math.abs(y - my);
            if (d < bestD) { bestD = d; best = t; }
          }
        }
        if (best) return best;
      }
      for (let k = 0; k < 12; k++) {
        const t = tr[Math.floor(Math.random() * tr.length)];
        const top = (((t.minY - off) % TH) + TH) % TH;
        if (top < H + 20 || top + (t.maxY - t.minY) > TH - 20) return t;
      }
      return tr[Math.floor(Math.random() * tr.length)];
    };

    const spawn = (off) => {
      const t = pickTrace(off);
      if (!t) return;
      const base = fixed ? progress : 0.5;
      const shade = shadeFor(base + (Math.random() - 0.5) * (fixed ? 0.55 : 1));
      pulses.push({ t, s: 0, speed: rand(70, 150), tail: rand(40, 80), shade });
    };

    const draw = (dt) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const off = fixed ? offset % TH : 0;
      ctx.drawImage(tile, 0, -off, W, TH);
      if (TH - off < H) ctx.drawImage(tile, 0, TH - off, W, TH);
      if (!dt && reduce) return;

      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      ctx.lineCap = 'round';
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        const t = p.t;
        p.s += p.speed * dt;
        if (p.s - p.tail >= t.len) {
          pulses.splice(i, 1);
          continue;
        }
        if (p.s >= t.len && !p.done) { p.done = true; t.glow = 1; t.glowShade = p.shade; }
        // draw this trace in whichever copy of the tile is on screen
        let shift = -off;
        if (t.maxY + shift < -20) shift += TH;
        if (t.minY + shift > H + 20) continue;

        const head = Math.min(p.s, t.len);
        const from = Math.max(0, p.s - p.tail);
        const [hx, hy, hi] = pointAt(t, head);
        const [fx, fy, fi] = pointAt(t, from);
        const rgb = shadeRgb[p.shade].join(',');
        const grad = ctx.createLinearGradient(fx, fy + shift, hx, hy + shift);
        grad.addColorStop(0, `rgba(${rgb},0)`);
        grad.addColorStop(1, `rgba(${rgb},${(light ? 0.9 : 0.85) * t.alpha + 0.1})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = light ? 1.8 : 1.7;
        ctx.beginPath();
        ctx.moveTo(fx, fy + shift);
        for (let j = fi; j < hi; j++) ctx.lineTo(t.pts[j][0], t.pts[j][1] + shift);
        ctx.lineTo(hx, hy + shift);
        ctx.stroke();
        if (p.s < t.len) {
          ctx.globalAlpha = light ? 0.35 + 0.45 * t.alpha : 0.55 + 0.45 * t.alpha;
          if (light) ctx.drawImage(glows[p.shade], hx - 15, hy + shift - 15, 30, 30);
          else ctx.drawImage(glows[p.shade], hx - 16, hy + shift - 16, 32, 32);
          ctx.globalAlpha = 1;
        }
      }

      // trace ends that a pulse just reached: leaves light up, pads flash
      for (const t of board.traces) {
        if (t.glow <= 0.01) continue;
        t.glow = Math.max(0, t.glow - dt * 0.7);
        let shift = -off;
        if (t.maxY + shift < -20) shift += TH;
        const [ex, ey] = t.pts[t.pts.length - 1];
        const a = t.glow;
        if (t.leaf) {
          ctx.globalAlpha = a * (light ? 0.8 : 0.9);
          ctx.fillStyle = light ? 'rgb(34, 197, 94)' : 'rgb(125, 255, 150)';
          ctx.beginPath();
          leafPath(ctx, ex, ey + shift, t.endAng - 0.5, 11, 4.6);
          ctx.fill();
          ctx.globalAlpha = a * (light ? 0.6 : 0.8);
          ctx.drawImage(glows[SHADES - 2], ex - 18, ey + shift - 18, 36, 36);
        } else {
          ctx.globalAlpha = a * (light ? 0.6 : 0.7);
          ctx.drawImage(glows[t.glowShade ?? 3], ex - 12, ey + shift - 12, 24, 24);
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';

      spawnIn -= dt;
      const cap = Math.min(26, Math.max(8, Math.round(board.traces.length * 0.3)));
      if (spawnIn <= 0 && pulses.length < cap) {
        spawn(fixed ? offset : 0);
        spawnIn = rand(0.08, 0.32);
      }
    };

    let frameGap = 0;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || document.body.classList.contains('intro-active')) { last = now; return; }
      if (frameGap && now - lastDraw < frameGap) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      lastDraw = now;
      draw(dt);
    };

    build();
    readScroll();
    // phones and tablets: 30 frames a second is plenty for slow pulses and saves battery
    frameGap = 32; // about 30 frames a second everywhere
    // light up a few pulses right away so the board never looks empty
    if (!reduce) for (let i = 0; i < 6; i++) { spawn(offset); pulses[pulses.length - 1] && (pulses[pulses.length - 1].s = rand(0, 120)); }
    draw(0);
    if (!reduce) raf = requestAnimationFrame(loop);

    let resizeRaf = 0;
    const onResize = () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => { build(); readScroll(); draw(0); });
    };
    const onScroll = () => {
      readScroll();
      if (reduce) draw(0);
    };
    const onMove = (e) => {
      const r = fixed ? { left: 0, top: 0 } : root.getBoundingClientRect();
      mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onLeave = () => { mouse = null; };

    window.addEventListener('resize', onResize);
    if (fixed) window.addEventListener('scroll', onScroll, { passive: true });
    if (finePointer && !reduce) {
      window.addEventListener('mousemove', onMove, { passive: true });
      document.addEventListener('mouseleave', onLeave);
    }
    let ro = null;
    if (!fixed && 'ResizeObserver' in window) {
      ro = new ResizeObserver(onResize);
      ro.observe(root);
    }

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      if (ro) ro.disconnect();
      if (fixed) document.body.classList.remove('lc-on');
    };
  }, [fixed, light]);

  return (
    <div ref={rootRef} className={`lc ${fixed ? 'lc--fixed' : 'lc--fill'} ${className}`.trim()} aria-hidden="true">
      {fixed && <div className="lc-glow lc-glow--genesis" />}
      {fixed && <div className="lc-glow lc-glow--regenesis" />}
      <canvas ref={canvasRef} className="lc-canvas" />
    </div>
  );
};

export default LivingCircuit;
