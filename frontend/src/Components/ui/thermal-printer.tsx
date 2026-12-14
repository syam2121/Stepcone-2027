"use client";

// Thermal Printer by Louis Studios.
// 260 more hand-made React components at https://studios.lou15.com/?ref=21st-code
import * as React from "react";

/*
  Thermal Printer, Louis Studios.

  A small graphite thermal printer with a status light, a model label and two hardware keys.
  It prints a monospace slip line by line out of a serrated paper slot. FEED advances blank
  paper, TEAR rips the slip off along the cutter so it drops away, and the printer prints the
  next one. The light turns amber while the head is printing.

  Everything is DOM and CSS (crisp text at any DPR), drawn in code with no assets. The paper moves
  on a requestAnimationFrame clock that pauses offscreen and in hidden tabs. Under reduced motion
  the slip simply appears and disappears with no movement.

  Lines use a tiny markup, one string per paper line:
    "# TEXT"         bold, centred (a heading)
    "^ text"         centred
    "left | right"   two columns, the right one flush right
    "* left | right" the same in bold (a total)
    "="              a double rule
    "-"              a dashed rule
    ""               an empty line
    anything else    left aligned, leading spaces kept as an indent
*/

/** Props for {@link ThermalPrinter}. */
export interface ThermalPrinterProps {
  /** The slip, one string per paper line, top to bottom. See the markup in the file header: "# " heading, "^" centred, "a | b" columns, "*" bold, "=" double rule, "-" dashed rule. */
  lines?: string[];
  /** Model name printed in large type on the printer body. */
  model?: string;
  /** Small caption under the model name. */
  caption?: string;
  /** Visible text on the feed key. */
  feedLabel?: string;
  /** Visible text on the tear key. */
  tearLabel?: string;
  /** Print speed in lines per second. */
  speed?: number;
  /** Print the slip as soon as the printer mounts. */
  printOnMount?: boolean;
  /** Seconds after a slip finishes printing before it is torn off on its own. 0 keeps it hanging until someone presses TEAR. */
  autoTear?: number;
  /** Print the slip again after it has been torn off. */
  reprint?: boolean;
  /** Seconds between a tear and the next print when reprint is on. */
  reprintDelay?: number;
  /** Change this value to print the current lines again (controlled printing). */
  printKey?: string | number;
  /** Largest width of the printer body in pixels. It shrinks to fit narrow containers. */
  width?: number;
  /** Backdrop colour behind the printer. Use "transparent" to show the page. */
  background?: string;
  /** Main colour of the printer body. */
  body?: string;
  /** Darker colour used for the lower body, the cutter and the key faces. */
  bodyDark?: string;
  /** Paper colour of the slip. */
  paper?: string;
  /** Ink colour of the printed text and rules. */
  ink?: string;
  /** Colour of the model name and the key labels. */
  color?: string;
  /** Colour of the caption under the model name. */
  muted?: string;
  /** Status light colour while idle. */
  accent?: string;
  /** Status light colour while printing. */
  busy?: string;
  /** Font stack for the model name, caption and key labels. */
  font?: string;
  /** Monospace font stack for the slip. */
  monoFont?: string;
  /** Called when FEED is pressed, after the paper starts to move. */
  onFeed?: () => void;
  /** Called when a slip is torn off, with the lines that were on it. */
  onTear?: (lines: string[]) => void;
  /** Called when the last line of a slip has been printed. */
  onPrinted?: () => void;
  /** Accessible name of the whole printer. */
  ariaLabel?: string;
  /** Class name on the root element. */
  className?: string;
  /** Inline style on the root element. */
  style?: React.CSSProperties;
}

const DEFAULT_LINES = [
  "# LOUIS STUDIOS",
  "^Coffee bar, table 7",
  "=",
  "Ticket | #0318", // ls:keep (an order number, not a colour)
  "Time | 14 Nov 16:45",
  "-",
  "Flat white | 4.20",
  "  oat milk | +0.40",
  "Cinnamon bun | 3.80",
  "-",
  "* TOTAL | EUR 8.40",
  "=",
  "^Paid by tap at the counter",
  "^We will call out your name",
  "^when it is ready",
  "# Enjoy it.",
];

type Row =
  | { k: "text"; left: string; right: string; align: "left" | "center"; bold: boolean; src: string }
  | { k: "rule"; src: string }
  | { k: "dash"; src: string }
  | { k: "blank"; src: string };

function parseLine(src: string): Row {
  const t = src.trim();
  if (t === "=") return { k: "rule", src };
  if (t === "-") return { k: "dash", src };
  if (t === "") return { k: "blank", src };
  if (t.startsWith("#")) return { k: "text", left: t.replace(/^#\s*/, ""), right: "", align: "center", bold: true, src };
  if (t.startsWith("^")) return { k: "text", left: t.replace(/^\^\s*/, ""), right: "", align: "center", bold: false, src };
  let s = src;
  let bold = false;
  if (t.startsWith("*")) {
    bold = true;
    s = src.replace(/^\s*\*\s*/, "");
  }
  const bar = s.indexOf("|");
  if (bar >= 0) return { k: "text", left: s.slice(0, bar).replace(/\s+$/, ""), right: s.slice(bar + 1).trim(), align: "left", bold, src };
  return { k: "text", left: s.replace(/\s+$/, ""), right: "", align: "left", bold, src };
}

/* Geometry, in units of a 824 wide printer body. */
const BW = 824; // body width
const PANEL = 190; // top panel height
const LIP = 242; // cutter bar top
const TEETH = 275; // teeth top
const BH = 290; // body height, teeth tips
const PAPER_W = 626;
const ROW = 45; // paper line pitch
const ZIG = 11; // torn edge depth
const STUB = 12; // paper showing below the teeth when nothing is printed
const SLIP_TOP = 262; // live slip starts hidden behind the cutter
const TOOTH = BW / 44;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(v));
const easeOut = (v: number) => 1 - (1 - clamp01(v)) * (1 - clamp01(v));

type Item = { row: Row | null; start: number; dur: number; id: number };
type Fall = { items: Item[]; len: number; t0: number; id: number };

function emitted(items: Item[], t: number, ease: (v: number) => number) {
  let e = 0;
  for (const it of items) e += it.dur <= 0 ? (t >= it.start ? 1 : 0) : ease((t - it.start) / it.dur);
  return e;
}

/** Torn edge polygon: points down along the bottom (stub) or notched along the top (torn slip). */
function zigPath(widthPx: number, depthPx: number, edge: "bottom" | "both", topDepthPx = 0) {
  const n = Math.round(widthPx / ((16 * widthPx) / PAPER_W));
  const p = widthPx / n;
  const pts: string[] = [];
  if (edge === "bottom") {
    pts.push("0px 0px", `${widthPx}px 0px`, `${widthPx}px calc(100% - ${depthPx}px)`);
    for (let i = n; i > 0; i--) {
      pts.push(`${(i - 0.5) * p}px 100%`, `${(i - 1) * p}px calc(100% - ${depthPx}px)`);
    }
  } else {
    pts.push(`0px 0px`);
    for (let i = 0; i < n; i++) pts.push(`${(i + 0.5) * p}px ${topDepthPx}px`, `${(i + 1) * p}px 0px`);
    pts.push(`${widthPx}px calc(100% - ${depthPx}px)`);
    for (let i = n; i > 0; i--) pts.push(`${(i - 0.5) * p}px 100%`, `${(i - 1) * p}px calc(100% - ${depthPx}px)`);
  }
  return `polygon(${pts.join(",")})`;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

/** A graphite thermal printer that prints a monospace slip line by line, with working FEED and TEAR keys. */
export function ThermalPrinter({
  lines = DEFAULT_LINES,
  model = "LS-58",
  caption = "RECEIPT PRINTER",
  feedLabel = "FEED",
  tearLabel = "TEAR",
  speed = 10,
  printOnMount = true,
  autoTear = 4.33,
  reprint = true,
  reprintDelay = 3.7,
  printKey,
  width = 460,
  background = "#0c100f",
  body = "#45494a",
  bodyDark = "#1b1f20",
  paper = "#eeece0",
  ink = "#1b1712",
  color = "#eef2f0",
  muted = "#b4b8b9",
  accent = "#5cc463",
  busy = "#f0b44c",
  font = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Segoe UI", Roboto, Arial, sans-serif',
  monoFont = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  onFeed,
  onTear,
  onPrinted,
  ariaLabel = "Receipt printer",
  className,
  style,
}: ThermalPrinterProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const cls = `lstp${uid}`;
  const reduced = usePrefersReducedMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const liveRef = React.useRef<HTMLDivElement>(null);
  const fallRef = React.useRef<HTMLDivElement>(null);
  const ledRef = React.useRef<HTMLDivElement>(null);
  const feedRef = React.useRef<HTMLButtonElement>(null);
  const tearRef = React.useRef<HTMLButtonElement>(null);
  const [box, setBox] = React.useState({ w: 0, h: 0 });
  const [, setRev] = React.useState(0);
  const bump = React.useCallback(() => setRev((r) => (r + 1) % 1e9), []);

  const opts = { lines, speed, autoTear, reprint, reprintDelay, onFeed, onTear, onPrinted, reduced };
  const optsRef = React.useRef(opts);
  optsRef.current = opts;

  const S = React.useRef({
    clk: 0,
    items: [] as Item[],
    fall: null as Fall | null,
    printing: null as null | { rows: Row[]; src: string[]; idx: number; due: number },
    printedAt: -1,
    printedFired: true,
    amberUntil: -1,
    tearAt: -1,
    reprintAt: -1,
    nextId: 1,
    lastLen: -1,
    lastFall: "",
    lastAmber: -1 as number,
  });

  const lastEnd = () => {
    const s = S.current;
    const l = s.items[s.items.length - 1];
    return l ? l.start + l.dur : -1e9;
  };

  const startPrint = React.useCallback(() => {
    const s = S.current;
    const o = optsRef.current;
    const src = (o.lines && o.lines.length ? o.lines : DEFAULT_LINES).slice(0, 80);
    const rows = src.map(parseLine);
    s.tearAt = -1;
    s.reprintAt = -1;
    s.printedFired = false;
    s.printing = { rows, src, idx: rows.length - 1, due: s.clk };
    if (s.items.length) {
      const st = Math.max(s.clk, lastEnd());
      const dur = o.reduced ? 0 : 0.7 / Math.max(1, o.speed);
      s.items.push({ row: null, start: st, dur, id: s.nextId++ });
      s.printing.due = st + (o.reduced ? 0 : 1 / Math.max(1, o.speed));
    }
  }, []);

  const pressFx = (el: HTMLButtonElement | null) => {
    if (!el) return;
    el.setAttribute("data-press", "");
    window.setTimeout(() => el.removeAttribute("data-press"), 140);
  };

  const feed = React.useCallback(() => {
    const s = S.current;
    const o = optsRef.current;
    pressFx(feedRef.current);
    if (s.items.length > 120) return;
    const st = Math.max(s.clk, lastEnd());
    const dur = o.reduced ? 0 : 0.16;
    s.items.push({ row: null, start: st, dur, id: s.nextId++ });
    if (s.printing) s.printing.due = Math.max(s.printing.due, st + dur);
    if (s.tearAt >= 0) s.tearAt = Math.max(s.tearAt, st + dur + o.autoTear);
    bump();
    o.onFeed?.();
  }, [bump]);

  const tear = React.useCallback(() => {
    const s = S.current;
    const o = optsRef.current;
    pressFx(tearRef.current);
    const len = emitted(s.items, s.clk, easeInOut);
    s.tearAt = -1;
    if (len < 0.02) return;
    const torn = s.printing
      ? s.printing.src.slice(s.printing.idx + 1)
      : (s.items.filter((i) => i.row).map((i) => i.row!.src).reverse() as string[]);
    s.printing = null;
    s.printedFired = true;
    s.amberUntil = -1;
    s.fall = o.reduced ? null : { items: s.items, len, t0: s.clk, id: s.nextId++ };
    s.items = [];
    s.reprintAt = o.reprint ? s.clk + Math.max(0, o.reprintDelay) : -1;
    bump();
    o.onTear?.(torn);
  }, [bump]);

  // Size: follow the container.
  React.useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = Math.max(200, Math.min(width, (box.w || width + 32) - 32));
  const u = W / BW;

  // Mount print and controlled reprints.
  const firstKey = React.useRef(true);
  React.useEffect(() => {
    if (firstKey.current) {
      firstKey.current = false;
      if (printOnMount) startPrint();
      return;
    }
    startPrint();
  }, [printKey, printOnMount, startPrint]);

  // The clock.
  React.useEffect(() => {
    let raf = 0;
    let last = -1;
    let visible = true;
    let onscreen = true;
    const s = S.current;
    const apply = () => {
      const o = optsRef.current;
      const t = s.clk;
      const ease = o.reduced ? (v: number) => (v >= 0 ? 1 : 0) : easeInOut;
      // Emit print lines.
      let changed = false;
      const p = s.printing;
      if (p) {
        const period = o.reduced ? 0 : 1 / Math.max(1, o.speed);
        while (p.idx >= 0 && (o.reduced || t >= p.due)) {
          const st = o.reduced ? t : Math.max(p.due, lastEnd());
          const dur = o.reduced ? 0 : period * 0.7;
          s.items.push({ row: p.rows[p.idx], start: st, dur, id: s.nextId++ });
          p.idx--;
          p.due = st + period;
          changed = true;
          if (p.idx < 0) {
            s.printing = null;
            s.printedAt = st + dur;
            s.amberUntil = st + dur + (o.reduced ? 0 : 0.08);
            break;
          }
        }
      }
      if (!s.printedFired && !s.printing && t >= s.printedAt) {
        s.printedFired = true;
        if (o.autoTear > 0 && !o.reduced) s.tearAt = s.printedAt + o.autoTear;
        o.onPrinted?.();
      }
      if (s.tearAt >= 0 && t >= s.tearAt) {
        s.tearAt = -1;
        tear();
        return;
      }
      if (s.reprintAt >= 0 && t >= s.reprintAt) {
        s.reprintAt = -1;
        startPrint();
      }
      if (changed) bump();

      // Live slip.
      const len = emitted(s.items, t, ease);
      const live = liveRef.current;
      if (live && Math.abs(len - s.lastLen) > 1e-5) {
        s.lastLen = len;
        live.style.height = `${(BH - SLIP_TOP + STUB + len * ROW) * u}px`;
      }
      // Falling slip.
      const f = s.fall;
      const fe = fallRef.current;
      if (f && fe) {
        const sec = t - f.t0;
        let y: number;
        let rot = 0;
        if (sec < 0.2) y = 28 * easeOut(sec / 0.2);
        else {
          const tau = (sec - 0.2) * 30;
          y = 28 + 6.5 * tau + 2.35 * tau * tau;
          rot = -0.25 * tau - 0.1 * tau * tau;
        }
        const op = 1 - clamp01((y - 700) / 400);
        const key = `${y.toFixed(2)}|${rot.toFixed(3)}`;
        if (key !== s.lastFall) {
          s.lastFall = key;
          fe.style.transform = `translate3d(0, ${y * u}px, 0) rotate(${rot}deg)`;
          fe.style.opacity = String(op);
        }
        if (sec > 1.6) {
          s.fall = null;
          s.lastFall = "";
          bump();
        }
      }
      // Status light.
      const amber = s.printing || t < s.amberUntil ? 1 : 0;
      if (amber !== s.lastAmber && ledRef.current) {
        s.lastAmber = amber;
        ledRef.current.setAttribute("data-busy", amber ? "1" : "0");
      }
    };
    const loop = () => {
      const now = performance.now();
      raf = 0;
      if (last >= 0) s.clk += Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      apply();
      if (visible && onscreen) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && visible && onscreen) {
        last = -1;
        raf = requestAnimationFrame(loop);
      }
    };
    const onVis = () => {
      visible = document.visibilityState !== "hidden";
      kick();
    };
    document.addEventListener("visibilitychange", onVis);
    let io: IntersectionObserver | null = null;
    if (rootRef.current && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((es) => {
        onscreen = es.some((e) => e.isIntersecting);
        kick();
      });
      io.observe(rootRef.current);
    }
    kick();
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      io?.disconnect();
    };
  }, [u, bump, startPrint, tear]);

  // Force the next frame to rewrite sizes after a resize.
  React.useEffect(() => {
    S.current.lastLen = -1;
    S.current.lastFall = "";
    S.current.lastAmber = -1;
  }, [u]);

  const px = (n: number) => `${n * u}px`;
  const st = S.current;
  const capPx = Math.max(11, 19 * u);
  const keyPx = Math.max(11, 21 * u);
  const paperPx = PAPER_W * u;
  const zigBottom = zigPath(paperPx, ZIG * u, "bottom");
  const zigBoth = zigPath(paperPx, ZIG * u, "both", (STUB - 1) * u);
  const topPad = Math.max(16, Math.min(96, (box.h || 400) * 0.1));
  const ruleInk = `color-mix(in srgb, ${ink} 78%, transparent)`;
  const dashInk = `color-mix(in srgb, ${ink} 55%, transparent)`;

  const renderRow = (it: Item) => {
    const r = it.row;
    const base: React.CSSProperties = { height: px(ROW), position: "relative", display: "flex", alignItems: "center", padding: `0 ${px(32)}` };
    if (!r || r.k === "blank") return <div key={it.id} style={base} aria-hidden="true" />;
    if (r.k === "rule")
      return (
        <div key={it.id} style={base} aria-hidden="true">
          <div style={{ width: "100%", height: px(5), borderTop: `${Math.max(1, 1.3 * u)}px solid ${ruleInk}`, borderBottom: `${Math.max(1, 2 * u)}px solid ${ruleInk}` }} />
        </div>
      );
    if (r.k === "dash")
      return (
        <div key={it.id} style={base} aria-hidden="true">
          <div
            style={{
              width: "100%",
              height: Math.max(1, 1.6 * u),
              backgroundImage: `repeating-linear-gradient(90deg, ${dashInk} 0 ${px(4.5)}, transparent ${px(4.5)} ${px(7.2)})`,
            }}
          />
        </div>
      );
    return (
      <div
        key={it.id}
        style={{
          ...base,
          justifyContent: r.align === "center" ? "center" : "space-between",
          fontFamily: monoFont,
          fontSize: px(29),
          lineHeight: 1,
          fontWeight: r.bold ? 800 : 300,
          color: r.bold ? ink : `color-mix(in srgb, ${ink} 86%, ${paper})`,
          whiteSpace: "pre",
          gap: px(17),
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{r.left}</span>
        {r.right ? <span style={{ flex: "none" }}>{r.right}</span> : null}
      </div>
    );
  };

  const paperBg: React.CSSProperties = {
    backgroundColor: paper,
    backgroundImage: `repeating-linear-gradient(90deg, rgba(0,0,0,0.018) 0 1px, transparent 1px ${px(5)}), linear-gradient(90deg, rgba(0,0,0,0.035), transparent 6%, transparent 94%, rgba(0,0,0,0.035))`,
  };

  const slipItems = (items: Item[]) => (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: px(ZIG) }}>{items.slice().reverse().map(renderRow)}</div>
  );

  const teeth: React.ReactNode[] = [];
  for (let i = 0; i < 44; i++) {
    const x = i * TOOTH;
    teeth.push(
      <g key={i}>
        <polygon points={`${x},0 ${x + TOOTH / 2},15 ${x + TOOTH / 2},0`} fill={`url(#${cls}tl)`} />
        <polygon points={`${x + TOOTH / 2},0 ${x + TOOTH / 2},15 ${x + TOOTH},0`} fill="#0b0f10" />
      </g>
    );
  }

  const keyFace = (left: number, label: string, icon: React.ReactNode, ref: React.Ref<HTMLButtonElement>, onClick: () => void) => (
    <button
      ref={ref}
      type="button"
      className={`${cls}k`}
      onClick={onClick}
      style={{
        position: "absolute",
        left: px(left),
        top: px(50),
        width: px(150),
        height: px(88),
        borderRadius: px(17),
        border: "none",
        padding: 0,
        margin: 0,
        cursor: "pointer",
        background: `linear-gradient(180deg, #3e4243 0%, #2c3033 55%, #25282c 100%)`,
        boxShadow: `inset 0 ${px(1.5)} 0 rgba(255,255,255,0.13), inset 0 -${px(1.5)} 0 rgba(0,0,0,0.35), 0 0 0 ${px(2.5)} #121617, 0 ${px(5)} ${px(10)} rgba(0,0,0,0.55)`,
        color,
        fontFamily: font,
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation",
      }}
    >
      <svg viewBox="0 0 26 14" width={px(26)} height={px(14)} style={{ position: "absolute", left: "50%", top: px(22), transform: "translateX(-50%)", overflow: "visible" }} aria-hidden="true">
        {icon}
      </svg>
      <span
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: px(45),
          textAlign: "center",
          fontSize: keyPx,
          lineHeight: 1,
          fontWeight: 700,
          letterSpacing: "0.09em",
          paddingLeft: "0.09em",
          color,
        }}
      >
        {label}
      </span>
    </button>
  );

  const iconInk = muted;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={ariaLabel}
      className={[cls, className].filter(Boolean).join(" ")}
      style={{ position: "relative", width: "100%", height: "100%", minHeight: 360, overflow: "hidden", background, isolation: "isolate", ...style }}
    >
      <style>{`
.${cls}k{transition:transform .08s ease, filter .08s ease;outline:none}
.${cls}k:hover{filter:brightness(1.08)}
.${cls}k:active,.${cls}k[data-press]{transform:translateY(${px(1.5)});filter:brightness(.92)}
.${cls}k:focus-visible{box-shadow:inset 0 ${px(1.5)} 0 rgba(255,255,255,0.13),0 0 0 ${px(2.5)} #121617,0 0 0 ${Math.max(2, 2.5 * u) + 2}px ${accent} !important}
.${cls} [data-led]{background:radial-gradient(circle at 38% 34%, #d9f7d6 0, ${accent} 42%, #2c6a31 100%);box-shadow:0 0 ${px(14)} color-mix(in srgb, ${accent} 50%, transparent), 0 0 ${px(4)} color-mix(in srgb, ${accent} 40%, transparent);transition:background .12s, box-shadow .12s}
.${cls} [data-led][data-busy="1"]{background:radial-gradient(circle at 38% 34%, #ffeec4 0, ${busy} 42%, #8a5512 100%);box-shadow:0 0 ${px(16)} color-mix(in srgb, ${busy} 55%, transparent), 0 0 ${px(4)} color-mix(in srgb, ${busy} 45%, transparent)}
@media (prefers-reduced-motion: reduce){.${cls}k,.${cls} [data-led]{transition:none}}
`}</style>
      <div style={{ position: "absolute", left: "50%", top: topPad, width: W, height: BH * u, transform: "translateX(-50%)" }}>
        {/* Live slip */}
        <div
          ref={liveRef}
          role="document"
          aria-label="Printed slip"
          style={{
            position: "absolute",
            left: px((BW - PAPER_W) / 2),
            top: px(SLIP_TOP),
            width: paperPx,
            height: px(BH - SLIP_TOP + STUB),
            overflow: "hidden",
            clipPath: zigBottom,
            ...paperBg,
            zIndex: 1,
          }}
        >
          {slipItems(st.items)}
          <div style={{ position: "absolute", left: 0, right: 0, top: px(BH - SLIP_TOP - 15), height: px(26), background: "linear-gradient(180deg, rgba(0,0,0,0.16), rgba(0,0,0,0.04) 55%, transparent)" }} />
        </div>
        {/* Torn slip on its way down */}
        {st.fall ? (
          <div
            key={st.fall.id}
            ref={fallRef}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: px((BW - PAPER_W) / 2),
              top: px(BH),
              width: paperPx,
              height: px(STUB + st.fall.len * ROW),
              overflow: "hidden",
              clipPath: zigBoth,
              transformOrigin: "50% 0",
              ...paperBg,
              zIndex: 1,
              willChange: "transform",
            }}
          >
            {slipItems(st.fall.items)}
          </div>
        ) : null}
        {/* Body */}
        <div style={{ position: "absolute", inset: 0, zIndex: 2, pointerEvents: "none", filter: `drop-shadow(0 ${px(8)} ${px(18)} rgba(0,0,0,0.45))` }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "100%",
              height: px(PANEL),
              borderRadius: `${px(40)} ${px(40)} 0 0`,
              background: `linear-gradient(180deg, color-mix(in srgb, ${body} 78%, #ffffff 8%) 0%, ${body} 12%, color-mix(in srgb, ${body} 55%, ${bodyDark}) 30%, color-mix(in srgb, ${body} 18%, ${bodyDark}) 50%, ${bodyDark} 72%, color-mix(in srgb, ${bodyDark} 88%, #000000) 100%)`,
              boxShadow: `inset 0 ${px(2)} ${px(1)} rgba(255,255,255,0.16), inset ${px(1.5)} 0 0 rgba(255,255,255,0.05), inset -${px(1.5)} 0 0 rgba(255,255,255,0.05)`,
            }}
          />
          <div style={{ position: "absolute", left: 0, top: px(PANEL - 1), width: "100%", height: px(2.5), background: "#101415" }} />
          <div style={{ position: "absolute", left: 0, top: px(PANEL + 1.5), width: "100%", height: px(LIP - PANEL - 1.5), background: `linear-gradient(180deg, ${bodyDark}, color-mix(in srgb, ${bodyDark} 85%, #000000))`, boxShadow: `inset ${px(1.5)} 0 0 rgba(255,255,255,0.04), inset -${px(1.5)} 0 0 rgba(255,255,255,0.04)` }} />
          <div
            style={{
              position: "absolute",
              left: 0,
              top: px(LIP),
              width: "100%",
              height: px(TEETH - 8 - LIP),
              background: `linear-gradient(180deg, #6a6e6f 0, #575b5c ${px(2.5)}, #3c4041 ${px(5)}, #313536 50%, #272b2c 100%)`,
              boxShadow: `inset 0 -${px(1)} 0 rgba(0,0,0,0.4)`,
            }}
          >
            <div style={{ position: "absolute", left: 0, right: 0, top: px(5), bottom: 0, backgroundImage: `repeating-linear-gradient(180deg, rgba(255,255,255,0.05) 0 ${px(1.2)}, rgba(0,0,0,0.16) ${px(1.2)} ${px(2.6)}, transparent ${px(2.6)} ${px(4.2)})` }} />
          </div>
          <div style={{ position: "absolute", left: 0, top: px(TEETH - 8), width: "100%", height: px(8.5), background: "#0e1213" }} />
          <svg viewBox={`0 0 ${BW} 15`} preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: px(TEETH), width: "100%", height: px(15) }} aria-hidden="true">
            <defs>
              <linearGradient id={`${cls}tl`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#62676a" />
                <stop offset="1" stopColor="#2a2e30" />
              </linearGradient>
            </defs>
            {teeth}
          </svg>
          {/* Status light */}
          <div style={{ position: "absolute", left: px(81 - 16), top: px(95 - 16), width: px(32), height: px(32), borderRadius: "50%", background: "#161a1b", boxShadow: `inset 0 ${px(1.5)} ${px(2)} rgba(0,0,0,0.6)` }} />
          <div ref={ledRef} data-led="" data-busy="0" style={{ position: "absolute", left: px(81 - 13.5), top: px(95 - 13.5), width: px(27), height: px(27), borderRadius: "50%" }} />
          {/* Labels */}
          <div style={{ position: "absolute", left: px(131), top: px(70.5), fontFamily: font, fontSize: px(34.5), lineHeight: 1, fontWeight: 650, letterSpacing: "0.01em", color, whiteSpace: "nowrap" }}>{model}</div>
          <div style={{ position: "absolute", left: px(132), top: px(113), fontFamily: font, fontSize: capPx, lineHeight: 1, fontWeight: 600, letterSpacing: "0.15em", color: muted, whiteSpace: "nowrap" }}>{caption}</div>
        </div>
        {/* Keys sit above the body layer so they take input. */}
        <div style={{ position: "absolute", inset: 0, zIndex: 3, pointerEvents: "none" }}>
          <div style={{ pointerEvents: "auto" }}>
            {keyFace(
              452,
              feedLabel,
              <g stroke={iconInk} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 1.5 H23" />
                <path d="M13 4.5 V12.5 M9 8.8 L13 12.6 L17 8.8" />
              </g>,
              feedRef,
              feed
            )}
            {keyFace(
              619,
              tearLabel,
              <path d="M1 11 L4.5 5 L8 11 L11.5 5 L15 11 L18.5 5 L22 11 L25 6" stroke={iconInk} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />,
              tearRef,
              tear
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ThermalPrinter;
