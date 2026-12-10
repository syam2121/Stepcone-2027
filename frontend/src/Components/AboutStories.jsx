import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { galleryPhotos } from './PastGallery.jsx';
import stepconeLogo from '/Assets/STEPCONE[1].webp';
import './AboutStories.css';

// WhatsApp-status / Instagram-stories style intro on the About page: 5 random photos from the latest edition,
// shown once per visit (browser session). Add ?stories=1 to the address to see it again.
// Tap right = next, tap left = back, press and hold = pause, swipe down / ✕ / Esc = close.
const KEY = 'sc-about-stories-seen';
const COUNT = 5;
const DURATION = 4500; // ms per photo

function pickRandom(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

function shouldShow() {
  try {
    if (new URLSearchParams(window.location.search).get('stories') === '1') return true;
    return sessionStorage.getItem(KEY) !== '1';
  } catch {
    return false;
  }
}

const AboutStories = () => {
  const [open, setOpen] = useState(shouldShow);
  const stories = useMemo(() => pickRandom(galleryPhotos(), COUNT), []);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0); // 0..1 of the current photo
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false); // current photo loaded
  const reduceMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const start = useRef(0);
  const elapsed = useRef(0);
  const press = useRef(null);
  const closeBtn = useRef(null);

  const close = useCallback(() => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  }, []);

  const go = useCallback((next) => {
    if (next >= stories.length) { close(); return; }
    setIndex(Math.max(0, next));
    setProgress(0);
    elapsed.current = 0;
    setReady(false);
  }, [stories.length, close]);

  // mark as seen as soon as it opens, so a reload during the stories does not start them again
  useEffect(() => {
    if (!open) return undefined;
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    return () => { document.body.style.overflow = prevOverflow; };
  }, [open]);

  // the timer that fills the bar and moves on
  useEffect(() => {
    if (!open || paused || !ready) return undefined;
    let raf;
    start.current = performance.now() - elapsed.current;
    const tick = (now) => {
      const e = now - start.current;
      elapsed.current = e;
      const p = Math.min(1, e / DURATION);
      setProgress(p);
      if (p >= 1) { go(index + 1); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, paused, ready, index, go]);

  // keyboard
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, go, close]);

  // pause while the tab is hidden
  useEffect(() => {
    if (!open) return undefined;
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [open]);

  // load the next photo in the background
  useEffect(() => {
    const next = stories[index + 1];
    if (next) { const im = new Image(); im.src = next.src; }
  }, [index, stories]);

  if (!open || stories.length === 0) return null;
  const s = stories[index];

  // press and hold pauses; a short tap on the left third goes back, anywhere else goes forward
  const onDown = (e) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    press.current = { t: Date.now(), x: e.clientX, y: e.clientY, w: e.currentTarget.getBoundingClientRect() };
    setPaused(true);
  };
  const onUp = (e) => {
    const p = press.current;
    press.current = null;
    setPaused(false);
    if (!p) return;
    const dy = e.clientY - p.y;
    if (dy > 90) { close(); return; }               // swipe down
    if (Date.now() - p.t > 350) return;             // it was a hold
    const rel = (p.x - p.w.left) / p.w.width;
    go(rel < 0.33 ? index - 1 : index + 1);
  };

  return createPortal(
    <div className="st-backdrop" role="dialog" aria-modal="true" aria-label={`STEPCONE ${s.year} stories`}>
      <div className="st-frame">
        <div className="st-bars" aria-hidden="true">
          {stories.map((_, i) => (
            <span key={i} className="st-bar">
              <i style={{ transform: `scaleX(${i < index ? 1 : i === index ? progress : 0})` }} />
            </span>
          ))}
        </div>

        <header className="st-head">
          <img className="st-avatar" src={stepconeLogo} alt="" />
          <div className="st-who">
            <b>STEPCONE {s.year}</b>
            <span>{s.edition} · {s.cat}</span>
          </div>
          <button type="button" className="st-btn" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'}>
            {paused ? '▶' : '❚❚'}
          </button>
          <button type="button" className="st-btn" ref={closeBtn} onClick={close} aria-label="Close stories">✕</button>
        </header>

        <div
          className="st-stage"
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={() => { press.current = null; setPaused(false); }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <img
            key={s.src}
            className={`st-bg${reduceMotion ? '' : ' st-anim'}`}
            src={s.thumb}
            alt=""
            aria-hidden="true"
          />
          <img
            key={s.src + '-main'}
            className={`st-photo${ready ? ' is-ready' : ''}${reduceMotion ? '' : ' st-anim'}`}
            src={s.src}
            alt={s.alt}
            onLoad={() => setReady(true)}
            onError={() => setReady(true)}
            draggable="false"
          />
          {!ready && <span className="st-spin" aria-hidden="true" />}
        </div>

        <footer className="st-foot">
          <p className="st-caption">{s.alt}</p>
          <p className="st-hint">Tap to skip · hold to pause · swipe down to close</p>
        </footer>
      </div>
    </div>,
    document.body,
  );
};

export default AboutStories;
