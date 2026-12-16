import { useEffect, useRef } from 'react';
import { isLiteChosen } from '../utils/lite.js';
import { useContentVersion } from '../utils/contentOverride.js';
import { studentBodies, logoUrl, safeLink } from '../utils/studentBodies.js';
import './StudentBodies.css';

// The logos and their links come from Admin > Settings > Student Bodies logos (siteConfig.json -> studentBodies).
const DRIFT = 14;       // pixels per second the rows move on their own (slow)
const SCROLL = 0.35;    // pixels the rows move for every pixel you scroll

const Circle = ({ name, logo, link, hidden }) => {
  const href = safeLink(link);
  const circle = (
    <div className="circle">
      <div className="incircle sb-logo" role={hidden || href ? undefined : 'img'} aria-label={hidden || href ? undefined : name || undefined}
        style={{ backgroundImage: `url("${logoUrl(logo).replace(/"/g, '%22')}")` }} />
    </div>
  );
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" tabIndex={hidden ? -1 : undefined} aria-label={hidden ? undefined : (name || 'Student body')}>{circle}</a>
    : circle;
};

const Row = ({ items, dir }) => (
  <div className="sb-row" data-dir={dir}>
    <div className="sb-track">
      {[0, 1, 2].map((copy) => (
        <div className="sb-set" key={copy} aria-hidden={copy > 0 ? 'true' : undefined}>
          {items.map((it, i) => <Circle key={`${i}-${it.logo}`} {...it} hidden={copy > 0} />)}
        </div>
      ))}
    </div>
  </div>
);

// Two rows of society logos. They drift slowly by themselves and also slide as you scroll:
// the top row to the left and the bottom row to the right when you scroll down, the other way when you scroll up.
const StudentBodies_pg4 = () => {
  const rootRef = useRef(null);
  const contentVer = useContentVersion();
  const list = studentBodies();
  // two rows: the first half on top, the rest below
  const half = Math.ceil(list.length / 2);
  const rowA = list.slice(0, half);
  const rowB = list.slice(half);

  useEffect(() => {
    const root = rootRef.current;
    // only a transform moves here (cheap), so Lite mode and slow-device checks do not stop it; only "reduce motion" does
    if (!root || isLiteChosen() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root && root.classList.add('sb-static');
      return undefined;
    }
    const rows = [...root.querySelectorAll('.sb-row')].map((row) => ({
      track: row.querySelector('.sb-track'),
      dir: Number(row.dataset.dir),
      set: 0,
    }));
    let visible = false, raf = 0, last = 0, t = 0, drift = DRIFT, scroll = SCROLL;

    const measure = () => {
      // phones: the rows move much faster, and faster again as you scroll
      const phone = window.matchMedia('(max-width: 576px)').matches;
      drift = phone ? DRIFT * 2.5 : DRIFT;
      scroll = phone ? SCROLL * 3.5 : SCROLL;
      rows.forEach((r) => { r.set = r.track.firstElementChild.getBoundingClientRect().width; });
    };
    const frame = (now) => {
      raf = 0;
      if (!visible) { last = 0; return; }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      const y = window.scrollY;
      rows.forEach((r) => {
        if (!r.set) return;
        // one set is the loop length: wrap so the rows never run out
        const raw = r.dir * (t * drift + y * scroll);
        const x = ((raw % r.set) - r.set) % r.set;
        r.track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      });
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { measure(); raf = requestAnimationFrame(frame); }
    }, { rootMargin: '120px 0px' });
    io.observe(root);
    window.addEventListener('resize', measure);
    return () => { io.disconnect(); window.removeEventListener('resize', measure); cancelAnimationFrame(raf); };
  }, [contentVer, list.length]);

  if (!list.length) return null;

  return (
    <section className='bodies-main' aria-labelledby='sb-title'>
      <div className='sx-in'>
        <div className='sx-head'>
          <h2 id='sb-title'>Our Professional Student Bodies</h2>
        </div>
      </div>
      <div className='sb-marquee' ref={rootRef}>
        <Row items={rowA} dir={-1} />
        {rowB.length > 0 && <Row items={rowB} dir={1} />}
      </div>
    </section>
  );
};

export default StudentBodies_pg4;
