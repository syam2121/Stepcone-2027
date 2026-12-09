import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './PastGallery.css';

// Photos from past editions. To add a year, put its photos in public/Assets/details_info/ and add an
// entry to EDITIONS (newest first); year buttons appear once there is more than one.
// Width and height keep the layout from jumping while photos load.
const BASE = `${(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')}Assets/details_info/`;
// photos are WebP: a small thumbnail in the grid and a larger copy when one is opened (saves data on slow connections)
const stem = (file) => file.replace(/\.(jpe?g|png)$/i, '');
const url = (file) => BASE + encodeURIComponent(stem(file) + '.webp');
const thumb = (file) => BASE + 'thumb/' + encodeURIComponent(stem(file) + '.webp');

const CATS = ['Ceremony', 'Projects & expo', 'Culturals', 'Prizes'];

const EDITIONS = [
  {
    year: 2025,
    edition: '17th edition',
    dates: '27 & 28 February 2025',
    photos: [
      ['IMG-20241210-WA0004[1].jpg', 1600, 933, 'Ceremony', 'Guests light the lamp to open STEPCONE 2025'],
      ['IMG-20241210-WA0002[1].jpg', 1280, 746, 'Ceremony', 'Faculty and guests at the STEPCONE 2025 opening'],
      ['IMG-20241210-WA0003[1].jpg', 1600, 933, 'Ceremony', 'Lighting the lamp at the inauguration'],
      ['IMG-20241210-WA0013[1].jpg', 1600, 933, 'Ceremony', 'Guests unveil the STEPCONE 2025 posters'],
      ['IMG-20241210-WA0015[1].jpg', 745, 440, 'Ceremony', 'A packed seminar hall during a session'],
      ['IMG-20241210-WA0006[1].jpg', 1097, 822, 'Ceremony', 'The organising faculty together'],
      ['IMG-20241210-WA0009[1].jpg', 1600, 933, 'Ceremony', 'The organising committee planning the fest'],
      ['DSC_4300.jpg', 1655, 1104, 'Projects & expo', 'Judges review a project at the Project Design Contest'],
      ['DSC_4307.jpg', 1912, 1115, 'Projects & expo', 'A student-built quadcopter on display'],
      ['DSC_4301.jpg', 1372, 915, 'Projects & expo', 'Visitors crowd around a project at the expo'],
      ['DSC_4305.jpg', 1332, 889, 'Projects & expo', 'A team walks the judges through their project'],
      ['DSC_4333.jpg', 1486, 992, 'Projects & expo', 'A project team with their exhibit'],
      ['DSC_4334.jpg', 1606, 1071, 'Projects & expo', 'Students presenting at the project expo'],
      ['DSC_4409.jpg', 883, 589, 'Projects & expo', 'Participants with their outdoor build'],
      ['DSC_4343.jpg', 1241, 827, 'Projects & expo', 'Event stalls lined up across the campus ground'],
      ['IMG-20241210-WA0005[1].jpg', 1280, 960, 'Projects & expo', 'Participants at work in a lab event'],
      ['DSC_4429.jpg', 905, 603, 'Culturals', 'The STEPCONE 2025 Culturals stage'],
      ['DSC_4544.jpg', 974, 1460, 'Culturals', 'A classical dance performance'],
      ['DSC_4500.jpg', 1303, 869, 'Culturals', 'A dance crew on stage at the cultural night'],
      ['DSC_4527.jpg', 1356, 905, 'Culturals', 'Dancers on stage through the smoke effects'],
      ['DSC_4567.jpg', 1344, 897, 'Culturals', 'Students and faculty dancing together on stage'],
      ['DSC_4591.jpg', 1294, 864, 'Culturals', 'A group dance under the stage lights'],
      ['DSC_4442.jpg', 1335, 890, 'Culturals', 'Hosts on stage at the cultural night'],
      ['DSC_4634.jpg', 945, 630, 'Culturals', 'A group dance performance'],
      ['DSC_4639.jpg', 1139, 760, 'Culturals', 'Dancers in the spotlight'],
      ['DSC_4610.jpg', 1139, 760, 'Culturals', 'A stage act at the cultural night'],
      ['DSC_4772.jpg', 1421, 948, 'Prizes', 'Winners receive their certificates'],
      ['DSC_4773.jpg', 1267, 845, 'Prizes', 'Prize winners with the faculty'],
    ],
  },
];

function interleave(photos) {
  const groups = CATS.map((c) => photos.filter((p) => p.cat === c));
  const out = [];
  for (let i = 0; out.length < photos.length; i++) groups.forEach((g) => { if (g[i]) out.push(g[i]); });
  return out;
}

const Icon = ({ d, size = 20, stroke = 1.9 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const I = {
  prev: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  close: 'M18 6 6 18M6 6l12 12',
};

const PastGallery = () => {
  const [year, setYear] = useState(EDITIONS[0].year);
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState(-1);
  const gridRef = useRef(null);
  const lastFocus = useRef(null);
  const touch = useRef(null);

  const ed = EDITIONS.find((e) => e.year === year) || EDITIONS[0];

  // one list for the grid and the viewer
  const items = useMemo(() => {
    const photos = ed.photos.map(([file, w, h, c, alt]) => ({ src: url(file), thumb: thumb(file), w, h, cat: c, alt }));
    // "All" deals the categories out in turn so every column of the wall gets a mix
    return cat === 'All' ? interleave(photos) : photos.filter((p) => p.cat === cat);
  }, [ed, cat]);

  const counts = useMemo(() => {
    const c = { All: ed.photos.length };
    for (const p of ed.photos) c[p[3]] = (c[p[3]] || 0) + 1;
    return c;
  }, [ed]);

  // tiles rise in as they scroll into view
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    const tiles = [...grid.querySelectorAll('.pg-tile')];
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      tiles.forEach((t) => t.classList.add('is-in'));
      return undefined;
    }
    let batch = 0;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.style.transitionDelay = `${Math.min(batch++, 8) * 60}ms`;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
      batch = 0;
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    tiles.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [items]);

  const close = useCallback(() => {
    setOpen(-1);
    if (lastFocus.current) lastFocus.current.focus({ preventScroll: true });
  }, []);
  const go = useCallback((step) => setOpen((i) => (i < 0 ? i : (i + step + items.length) % items.length)), [items.length]);

  // viewer: keyboard, scroll lock, preload neighbours
  useEffect(() => {
    if (open < 0) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    [1, -1].forEach((s) => {
      const n = items[(open + s + items.length) % items.length];
      if (n) { const im = new Image(); im.src = n.src; }
    });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, items, close, go]);

  const openAt = (i, e) => { lastFocus.current = e.currentTarget; setOpen(i); };
  const current = open >= 0 ? items[open] : null;

  return (
    <div className="pg" role="region" aria-labelledby="pg-title">
      <header className="pg-head">
        <p className="pg-eyebrow">Past editions gallery</p>
        <h2 className="pg-title" id="pg-title">Moments from STEPCONE {ed.year}</h2>
        <p className="pg-sub">The {ed.edition}, {ed.dates}. Tap any photo to see it full size.</p>

        {EDITIONS.length > 1 && (
          <div className="pg-years" role="tablist" aria-label="Edition">
            {EDITIONS.map((e) => (
              <button key={e.year} type="button" role="tab" aria-selected={e.year === year} className={`pg-year${e.year === year ? ' is-on' : ''}`} onClick={() => { setYear(e.year); setCat('All'); }}>
                {e.year}
              </button>
            ))}
          </div>
        )}

        <div className="pg-filters" role="group" aria-label="Show photos of">
          {['All', ...CATS].filter((c) => counts[c]).map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} className={`pg-chip${cat === c ? ' is-on' : ''}`} onClick={() => setCat(c)}>
              {c}<span className="pg-count">{counts[c]}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="pg-grid" ref={gridRef}>
        {items.map((it, i) => (
          <button
            key={`${year}-${cat}-${it.src}`}
            type="button"
            className="pg-tile"
            style={{ aspectRatio: `${it.w} / ${it.h}` }}
            onClick={(e) => openAt(i, e)}
            aria-label={`Open photo: ${it.alt}`}
          >
            <img src={it.thumb} width={it.w} height={it.h} alt="" loading="lazy" decoding="async" />
            <span className="pg-cap" aria-hidden="true">
              <span className="pg-cap-cat">{it.cat}</span>
              <span className="pg-cap-text">{it.alt}</span>
            </span>
          </button>
        ))}
      </div>

      {current && createPortal(
        <div
          className="pg-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={current.alt}
          onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touch.current == null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            touch.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
        >
          <button type="button" className="pg-v-btn pg-v-close" onClick={close} aria-label="Close" autoFocus>
            <Icon d={I.close} />
          </button>
          <button type="button" className="pg-v-btn pg-v-prev" onClick={() => go(-1)} aria-label="Previous">
            <Icon d={I.prev} size={22} />
          </button>
          <figure className="pg-v-figure" key={current.src}>
            <img src={current.src} alt={current.alt} className="pg-v-media" />
            <figcaption className="pg-v-cap">
              <span>{current.alt}</span>
              <span className="pg-v-count">{open + 1} / {items.length}</span>
            </figcaption>
          </figure>
          <button type="button" className="pg-v-btn pg-v-next" onClick={() => go(1)} aria-label="Next">
            <Icon d={I.next} size={22} />
          </button>
        </div>,
        document.body
      )}
    </div>
  );
};

export default PastGallery;
