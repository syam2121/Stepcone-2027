import * as React from 'react';

// 3D "open journal" carousel: each spread is a double page whose photo runs across both pages and folds at the spine,
// with polaroid prints and handwritten notes pinned on top. Neighbouring spreads stack to the sides like closed pages.
// Drag / swipe, arrow keys, trackpad swipe, or tap a side stack to turn pages; it also turns on its own until touched.
// Ported to plain JS for this project (no TypeScript / shadcn here); colours follow the site's light / dark palette.
//
// spreads: [{ id?, label?, image?, alt?, imagePosition?, paper?,
//             prints?: [{ src, x, y, w, rotate?, caption?, tape? }],     x / y / w are % of the whole spread
//             notes?:  [{ x, y, w, title?, body?, rotate?, style?: 'card' | 'ink' }] }]

// #region pose
const OPEN = 5; // the centre spread's slight V at the spine, degrees
const SIDE = 80; // how far a stacked page turns towards the middle
const FOLD = 174; // a page folding shut over its partner

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Spread shape for a stage: 5:4 on wide stages, taller pages on a portrait phone. */
export function spreadAspect(stageW, stageH) {
  return stageW < 640 && stageH > stageW ? 0.86 : 1.25;
}

/** Spread width for a stage, keeping room for the side stacks. */
export function spreadWidth(stageW, stageH) {
  if (stageW <= 0 || stageH <= 0) return 0;
  const narrow = stageW < 640;
  return Math.round(Math.min(stageW * (narrow ? 0.84 : 0.54), stageH * 0.9 * spreadAspect(stageW, stageH), 980));
}

/** Where spread `p` steps from the centre sits: 0 is open in the middle, ±1 the first page of each stack. */
export function poseFor(p, w) {
  const d = Math.abs(p);
  const a = d < 1 ? d : 1;
  const s = p < 0 ? -1 : 1;
  const out = d > 1 ? d - 1 : 0;
  const x = s * (a * (w * 0.5 + w * 0.03) + out * w * 0.055);
  const z = -(a * w * 0.42 + out * w * 0.06);
  // pages on the side they stack to turn edge-on; the other page folds shut over them (eased so turns overlap)
  const fold = a * a;
  const left = p > 0 ? OPEN + (FOLD - OPEN) * fold : OPEN + (SIDE - OPEN) * a;
  const right = p < 0 ? -(OPEN + (FOLD - OPEN) * fold) : -(OPEN + (SIDE - OPEN) * a);
  const shade = (deg) => clamp((Math.abs(deg) - OPEN) / 95, 0, 0.62);
  return { x, z, left, right, shadeLeft: shade(left), shadeRight: shade(right), opacity: clamp(7.2 - d, 0, 1), hidden: d > 7.2 };
}

/** Where a drag lets go: the nearest spread, nudged by the flick. */
export function settle(pos, velocity, n) {
  return clamp(Math.round(pos + clamp(velocity * 0.18, -1.5, 1.5)), 0, Math.max(0, n - 1));
}

/** Tween length for a jump of `steps` spreads; longer jumps riffle faster per page. */
export function durationFor(steps) {
  return steps <= 0 ? 0 : Math.round(560 * Math.sqrt(Math.min(steps, 12)));
}

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
// #endregion

const HAND = "'Ink Free','Segoe Print','Bradley Hand','Marker Felt','Comic Sans MS',cursive";

const CSS =
  // palette: dark by default (the site's classic theme), light when the site is in light mode
  '.jsc-root{--jsc-bg1:#163444;--jsc-bg2:#0b1f29;--jsc-bg3:#06151c;--jsc-fg:#e9f3f1;--jsc-floor:#020a0e;--jsc-chip:rgba(233,243,241,.08);' +
  '--jsc-btn-bg:#6fdc7a;--jsc-btn-fg:#04130c;--jsc-accent:#6fdc7a}' +
  "html[data-mode='light'] .jsc-root{--jsc-bg1:#ffffff;--jsc-bg2:#eaf3f2;--jsc-bg3:#dbe9e7;--jsc-fg:#0b1f29;--jsc-floor:#7f9b9a;--jsc-chip:rgba(11,31,41,.06);" +
  '--jsc-btn-bg:#1a7a34;--jsc-btn-fg:#ffffff;--jsc-accent:#1a7a34}' +
  '.jsc-root{position:relative;width:100%;display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden;border-radius:22px;' +
  'background:radial-gradient(120% 80% at 50% 35%,var(--jsc-bg1) 0%,var(--jsc-bg2) 55%,var(--jsc-bg3) 100%);color:var(--jsc-fg);' +
  "font-family:'Mulish',system-ui,-apple-system,'Segoe UI',sans-serif;outline:none;user-select:none;-webkit-user-select:none;container-type:inline-size}" +
  '.jsc-root:focus-visible{box-shadow:inset 0 0 0 2px var(--jsc-accent)}' +
  '.jsc-head{position:relative;text-align:center;padding:clamp(16px,2.4cqi,30px) 16px 0;pointer-events:none}' +
  '.jsc-eyebrow{display:inline-flex;align-items:center;gap:.45em;padding:.3em .8em;border-radius:999px;background:var(--jsc-chip);font-size:clamp(11px,1cqi,13px);font-weight:700;letter-spacing:.04em;color:var(--jsc-accent)}' +
  '.jsc-title{margin:.35em 0 0;font-weight:800;font-size:clamp(22px,3cqi,40px)!important;letter-spacing:-.01em;line-height:1.1;color:var(--jsc-fg)!important}' +
  '.jsc-meta{margin-top:.4em;font-size:clamp(12px,1.1cqi,15px);font-weight:600;opacity:.8}' +
  '.jsc-stage{position:relative;margin-top:clamp(6px,1.6cqi,22px);touch-action:pan-y;cursor:grab}' +
  '.jsc-stage[data-drag]{cursor:grabbing}' +
  '.jsc-floor{position:absolute;left:50%;top:50%;width:calc(var(--jsc-w) * 1.55);height:calc(var(--jsc-h) * .62);transform:translate(-50%,calc(var(--jsc-h) * .2));' +
  'background:var(--jsc-floor);opacity:.55;filter:blur(calc(var(--jsc-w) * .03));border-radius:calc(var(--jsc-w) * .04);pointer-events:none}' +
  '.jsc-view{position:absolute;inset:0;perspective:calc(var(--jsc-w) * 2.3);perspective-origin:50% 46%}' +
  '.jsc-scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}' +
  '.jsc-item{position:absolute;left:0;top:0;transform-style:preserve-3d;visibility:hidden}' +
  '.jsc-page{position:absolute;top:calc(var(--jsc-h) * -.5);width:calc(var(--jsc-w) * .5);height:var(--jsc-h);overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;' +
  'background:#efebe3;box-shadow:0 1px 0 rgba(255,255,255,.35) inset}' +
  '.jsc-page[data-side=l]{left:calc(var(--jsc-w) * -.5);transform-origin:100% 50%;border-radius:calc(var(--jsc-w) * .034) 0 0 calc(var(--jsc-w) * .034)}' +
  '.jsc-page[data-side=r]{left:0;transform-origin:0 50%;border-radius:0 calc(var(--jsc-w) * .034) calc(var(--jsc-w) * .034) 0}' +
  '.jsc-sheet{position:absolute;top:0;width:var(--jsc-w);height:var(--jsc-h);pointer-events:none}' +
  '.jsc-page[data-side=l]>.jsc-sheet{left:0}' +
  '.jsc-page[data-side=r]>.jsc-sheet{left:calc(var(--jsc-w) * -.5)}' +
  '.jsc-bg{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;display:block}' +
  '.jsc-gutter{position:absolute;inset:0}' +
  '.jsc-page[data-side=l] .jsc-gutter{background:linear-gradient(90deg,rgba(255,255,255,0) 82%,rgba(20,18,30,.08) 93%,rgba(20,18,30,.26))}' +
  '.jsc-page[data-side=r] .jsc-gutter{background:linear-gradient(270deg,rgba(255,255,255,0) 82%,rgba(20,18,30,.08) 93%,rgba(20,18,30,.26))}' +
  '.jsc-shade{position:absolute;inset:0;background:#06151c;opacity:var(--jsc-s,0)}' +
  '.jsc-print{position:absolute;margin:0;background:#fbfaf6;padding:3.5% 3.5% 0;box-shadow:0 .4em 1em rgba(18,16,30,.28),0 .1em .2em rgba(18,16,30,.2);font-size:calc(var(--jsc-w) * .01)}' +
  '.jsc-print img{display:block;width:100%;height:auto;max-width:none;aspect-ratio:4/5;object-fit:cover}' +
  `.jsc-print figcaption{font-family:${HAND};font-weight:600;color:#2a2c3e;text-align:center;font-size:calc(var(--jsc-w) * .022);line-height:1.05;padding:.32em 0 .4em}` +
  '.jsc-print[data-tape]{padding:0;background:none}' +
  ".jsc-print[data-tape]::before{content:'';position:absolute;left:50%;top:-6%;width:46%;height:11%;transform:translateX(-50%) rotate(-3deg);background:rgba(236,226,196,.78);box-shadow:0 1px 2px rgba(0,0,0,.12)}" +
  '.jsc-print[data-tape] figcaption{position:absolute;left:0;right:0;bottom:-1.1em;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.55)}' +
  `.jsc-note{position:absolute;font-family:${HAND};font-weight:600;line-height:1.05;color:#272a3f}` +
  '.jsc-note[data-style=card]{background:#f6f1e6;padding:.7em .85em .8em;box-shadow:0 .3em .9em rgba(18,16,30,.25);clip-path:polygon(0 3%,7% 0,18% 2%,31% 0,46% 2%,60% 0,74% 2%,88% 0,100% 2%,99% 100%,84% 98%,69% 100%,52% 98%,37% 100%,21% 98%,6% 100%,1% 97%)}' +
  '.jsc-note[data-style=ink]{color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6),0 0 12px rgba(0,0,0,.35)}' +
  '.jsc-note b{display:block;font-weight:700;font-size:calc(var(--jsc-w) * .042);margin-bottom:.12em}' +
  '.jsc-note span{display:block;font-size:calc(var(--jsc-w) * .026)}' +
  '.jsc-bar{display:flex;justify-content:center;align-items:center;gap:clamp(10px,1.4cqi,18px);padding:clamp(12px,1.6cqi,22px) 0 clamp(18px,2.6cqi,34px);position:relative;z-index:2}' +
  '.jsc-btn{display:grid;place-items:center;width:clamp(40px,3.6cqi,50px);height:clamp(40px,3.6cqi,50px);border-radius:50%;border:0;padding:0;cursor:pointer;color:var(--jsc-btn-fg);background:var(--jsc-btn-bg);' +
  'box-shadow:0 4px 14px rgba(0,0,0,.28);transition:transform .2s cubic-bezier(.2,.7,.2,1),opacity .2s}' +
  '.jsc-btn:hover{transform:translateY(-2px)}' +
  '.jsc-btn:active{transform:scale(.94)}' +
  '.jsc-btn:disabled{opacity:.35;cursor:default;transform:none}' +
  '.jsc-btn svg{width:44%;height:44%}' +
  '.jsc-wide{width:auto;padding:0 1.2em;border-radius:999px;font:inherit;font-weight:800;font-size:clamp(13px,1.1cqi,15px);gap:.5em;display:inline-flex}' +
  '.jsc-wide svg{width:1.1em;height:1.1em}' +
  '.jsc-count{min-width:4.5em;text-align:center;font-weight:800;font-size:clamp(12px,1.1cqi,14px);opacity:.85}' +
  '.jsc-btn:focus-visible{outline:2px solid var(--jsc-fg);outline-offset:3px}' +
  '.jsc-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
  // the site's themes colour every element; the journal's paper, ink and captions must keep their own colours
  'html body .jsc-root .jsc-note,html body .jsc-root .jsc-note *{color:#272a3f!important}' +
  'html body .jsc-root .jsc-note[data-style=ink],html body .jsc-root .jsc-note[data-style=ink] *{color:#fff!important}' +
  'html body .jsc-root .jsc-print figcaption{color:#2a2c3e!important}' +
  'html body .jsc-root .jsc-print[data-tape] figcaption{color:#fff!important}' +
  'html body .jsc-root .jsc-note b{font-size:max(13px,calc(var(--jsc-w) * .042))}' +
  'html body .jsc-root .jsc-note span{font-size:max(10.5px,calc(var(--jsc-w) * .026))}' +
  'html body .jsc-root .jsc-print figcaption{font-size:max(10px,calc(var(--jsc-w) * .022))}' +
  // no box behind the journal: the page's own background (the circuit design) shows through
  'html body .jsc-root{background:none!important;border-radius:0;box-shadow:none;overflow:visible}' +
  'html body .jsc-root:focus-visible{box-shadow:none;outline:2px solid var(--jsc-accent);outline-offset:6px;border-radius:16px}' +
  // the book floats: a slow bob, the shadow on the floor shrinks as it rises; pointing at it lifts it a little higher
  '.jsc-float{position:absolute;inset:0;animation:jscFloat 5.5s ease-in-out infinite;transition:transform .5s cubic-bezier(.2,.7,.2,1)}' +
  '.jsc-stage:hover .jsc-float{transform:translateY(-10px)}' +
  '.jsc-floor{background:#000;opacity:.5;animation:jscShadow 5.5s ease-in-out infinite}' +
  "html[data-mode='light'] .jsc-floor{background:#0b1f29;opacity:.22}" +
  '@keyframes jscFloat{0%,100%{translate:0 0}50%{translate:0 -14px}}' +
  '@keyframes jscShadow{0%,100%{scale:1;opacity:.5}50%{scale:.9;opacity:.32}}' +
  '@media (prefers-reduced-motion:reduce){.jsc-float,.jsc-floor{animation:none}.jsc-stage:hover .jsc-float{transform:none}}' +
  '@media (prefers-reduced-motion:reduce){.jsc-btn{transition:none}}';

const ICON = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true };
const Prev = () => <svg {...ICON}><path d="M15 18l-6-6 6-6" /></svg>;
const Next = () => <svg {...ICON}><path d="M9 18l6-6-6-6" /></svg>;
const Grid = () => (
  <svg {...ICON}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>
);

// show: false until the spread is within two pages of the open one, so the page does not download every photo at once
function Sheet({ spread, show = true }) {
  return (
    <div className="jsc-sheet" style={{ background: spread.paper }}>
      {show && spread.image ? (
        <img className="jsc-bg" src={spread.image} alt="" draggable={false} decoding="async" style={{ maxWidth: 'none', objectPosition: spread.imagePosition }} />
      ) : null}
      {show && spread.prints?.map((p, k) => (
        <figure key={k} className="jsc-print" data-tape={p.tape ? '' : undefined}
          style={{ left: p.x + '%', top: p.y + '%', width: p.w + '%', transform: 'rotate(' + (p.rotate ?? 0) + 'deg)' }}>
          <img src={p.src} alt="" draggable={false} decoding="async" style={{ maxWidth: 'none' }} />
          {p.caption ? <figcaption>{p.caption}</figcaption> : null}
        </figure>
      ))}
      {spread.notes?.map((t, k) => (
        <div key={k} className="jsc-note" data-style={t.style ?? 'card'}
          style={{ left: t.x + '%', top: t.y + '%', width: t.w + '%', transform: 'rotate(' + (t.rotate ?? 0) + 'deg)' }}>
          {t.title ? <b>{t.title}</b> : null}
          {t.body ? <span>{t.body}</span> : null}
        </div>
      ))}
    </div>
  );
}

export default function JournalSpreadCarousel({
  spreads,
  eyebrow,
  title = 'Journal',
  meta,
  height = 'min(80svh, 760px)',
  initialIndex = 0,
  autoPlay = 3200,
  onIndexChange,
  onViewAll,
  className,
}) {
  const n = spreads.length;
  const start = clamp(Math.round(initialIndex), 0, Math.max(0, n - 1));
  const [index, setIndex] = React.useState(start);
  // spreads whose photos have been loaded: the open one and two either side, kept once loaded (no blank flash going back)
  const [loaded, setLoaded] = React.useState(() => new Set());
  React.useEffect(() => {
    setLoaded((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (let i = index - 2; i <= index + 2; i++) if (!next.has(i)) { next.add(i); changed = true; }
      return changed ? next : prev;
    });
  }, [index]);
  const [reduced, setReduced] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const rootRef = React.useRef(null);
  const stageRef = React.useRef(null);
  const items = React.useRef([]);
  const pages = React.useRef([]);
  const width = React.useRef(0); // cached on resize; the frame loop never measures
  const pos = React.useRef(start);
  const target = React.useRef(start);
  const tween = React.useRef(null);
  const raf = React.useRef(0);
  const drag = React.useRef(null);
  const touched = React.useRef(false);
  const reducedRef = React.useRef(false);
  const onIndexRef = React.useRef(onIndexChange);
  onIndexRef.current = onIndexChange;

  const paint = React.useCallback(() => {
    const w = width.current;
    if (!w) return;
    for (let i = 0; i < items.current.length; i++) {
      const el = items.current[i];
      if (!el) continue;
      const q = poseFor(i - pos.current, w);
      if (q.hidden) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';
      el.style.opacity = String(q.opacity);
      el.style.transform = 'translate3d(' + q.x.toFixed(2) + 'px,0,' + q.z.toFixed(2) + 'px)';
      const l = pages.current[i * 2];
      const r = pages.current[i * 2 + 1];
      if (l) { l.style.transform = 'rotateY(' + q.left.toFixed(2) + 'deg)'; l.style.setProperty('--jsc-s', q.shadeLeft.toFixed(3)); }
      if (r) { r.style.transform = 'rotateY(' + q.right.toFixed(2) + 'deg)'; r.style.setProperty('--jsc-s', q.shadeRight.toFixed(3)); }
    }
  }, []);

  const frame = React.useCallback((t) => {
    raf.current = 0;
    const tw = tween.current;
    if (tw) {
      const k = tw.dur > 0 ? clamp((t - tw.t0) / tw.dur, 0, 1) : 1;
      pos.current = tw.from + (tw.to - tw.from) * tw.ease(k);
      if (k >= 1) tween.current = null;
    }
    paint();
    if (tween.current) raf.current = requestAnimationFrame(frame);
  }, [paint]);

  const kick = React.useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(frame);
  }, [frame]);

  const go = React.useCallback((to, ease = easeInOut) => {
    const next = clamp(to, 0, Math.max(0, n - 1));
    if (next !== target.current) {
      target.current = next;
      setIndex(next);
      onIndexRef.current?.(next);
    }
    const dur = reducedRef.current ? 0 : durationFor(Math.abs(next - pos.current));
    tween.current = { from: pos.current, to: next, t0: performance.now(), dur, ease };
    kick();
  }, [n, kick]);

  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => { reducedRef.current = mq.matches; setReduced(mq.matches); };
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // measure once per resize and cache it; the per-frame paint reads only the cache
  React.useEffect(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    if (!stage || !root) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width: sw, height: sh } = entry.contentRect;
      const w = spreadWidth(sw, sh);
      width.current = w;
      root.style.setProperty('--jsc-w', w + 'px');
      root.style.setProperty('--jsc-h', Math.round(w / spreadAspect(sw, sh)) + 'px');
      paint();
    });
    ro.observe(stage);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0; };
  }, [paint]);

  React.useEffect(() => {
    if (pos.current > n - 1) go(n - 1);
    else paint();
  }, [n, go, paint]);

  // turns pages on its own until someone touches it; pauses off-screen, in a hidden tab, or under a pop-up
  React.useEffect(() => {
    const root = rootRef.current;
    if (!autoPlay || reduced || n < 2 || !root) return undefined;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(root);
    const id = window.setInterval(() => {
      if (touched.current || !visible || document.hidden || drag.current) return;
      go(target.current >= n - 1 ? 0 : target.current + 1);
    }, autoPlay);
    return () => { window.clearInterval(id); io.disconnect(); };
  }, [autoPlay, reduced, n, go]);

  const stop = () => { touched.current = true; };

  const onPointerDown = (e) => {
    if (e.button !== 0 || n < 1) return;
    stop();
    tween.current = null;
    drag.current = { id: e.pointerId, x: e.clientX, from: pos.current, lastX: e.clientX, lastT: e.timeStamp, v: 0, moved: false };
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    const w = width.current;
    if (!d || d.id !== e.pointerId || !w) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      setDragging(true);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    if (!d.moved) return;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = d.v * 0.6 + (-(e.clientX - d.lastX) / (w * 0.42) / (dt / 1000)) * 0.4;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    pos.current = clamp(d.from - dx / (w * 0.42), -0.3, n - 0.7);
    kick();
  };

  const onPointerUp = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (d.moved) { go(settle(pos.current, d.v, n), easeOut); return; }
    const hit = e.target.closest('[data-i]');
    go(hit ? Number(hit.getAttribute('data-i')) : target.current);
  };

  const onKeyDown = (e) => {
    const map = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };
    if (e.target !== e.currentTarget) return;
    if (e.key in map) go(target.current + map[e.key]);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(n - 1);
    else return;
    e.preventDefault();
    stop();
  };

  // trackpads swipe sideways; a vertical wheel is left to scroll the page
  const wheel = React.useRef({ acc: 0, at: 0 });
  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const onWheel = (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const w = wheel.current;
      w.acc += e.deltaX;
      if (Math.abs(w.acc) < 40 || e.timeStamp - w.at < 320) return;
      touched.current = true;
      w.at = e.timeStamp;
      go(target.current + (w.acc > 0 ? 1 : -1));
      w.acc = 0;
    };
    stage.addEventListener('wheel', onWheel, { passive: true });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [go]);

  const current = spreads[index];

  return (
    <div ref={rootRef} className={'jsc-root' + (className ? ' ' + className : '')} style={{ height }}
      tabIndex={0} role="region" aria-roledescription="carousel" aria-label={title} onKeyDown={onKeyDown}>
      <style>{CSS}</style>
      <div className="jsc-head">
        {eyebrow ? <span className="jsc-eyebrow">{eyebrow}</span> : null}
        <h2 className="jsc-title">{title}</h2>
        {meta ? <div className="jsc-meta">{meta}</div> : null}
      </div>

      <div ref={stageRef} className="jsc-stage" data-drag={dragging ? '' : undefined}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="jsc-floor" aria-hidden="true" />
        <div className="jsc-float">
        <div className="jsc-view">
          <div className="jsc-scene">
            {spreads.map((s, i) => (
              <div key={s.id ?? i} ref={(el) => { items.current[i] = el; }} className="jsc-item" data-i={i}
                role="group" aria-roledescription="spread" aria-label={(s.label ?? 'Spread ' + (i + 1)) + ', ' + (i + 1) + ' of ' + n}
                aria-hidden={i !== index}>
                {s.alt ? <span className="jsc-sr">{s.alt}</span> : null}
                {['l', 'r'].map((side, k) => (
                  <div key={side} ref={(el) => { pages.current[i * 2 + k] = el; }} className="jsc-page" data-side={side}>
                    <Sheet spread={s} show={loaded.has(i)} />
                    <div className="jsc-gutter" />
                    <div className="jsc-shade" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>

      <div className="jsc-bar">
        <button type="button" className="jsc-btn" aria-label="Previous page" disabled={index === 0} onClick={() => { stop(); go(target.current - 1); }}>
          <Prev />
        </button>
        <span className="jsc-count" aria-hidden="true">{index + 1} / {n}</span>
        <button type="button" className="jsc-btn" aria-label="Next page" disabled={index >= n - 1} onClick={() => { stop(); go(target.current + 1); }}>
          <Next />
        </button>
        {onViewAll ? (
          <button type="button" className="jsc-btn jsc-wide" onClick={() => { stop(); onViewAll(); }}>
            <Grid /> View all photos
          </button>
        ) : null}
      </div>

      <p className="jsc-sr" aria-live="polite">
        {current ? (current.label ?? 'Spread ' + (index + 1)) + ', ' + (index + 1) + ' of ' + n : ''}
      </p>
    </div>
  );
}
