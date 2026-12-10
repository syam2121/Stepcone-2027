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

const CATS = ['Ceremony', 'Projects & expo', 'Culturals', 'Closing'];

const EDITIONS = [
  {
    year: 2026,
    edition: '18th edition',
    dates: 'January 2026',
    photos: [
      ['DSC_7998', 1400, 935, 'Ceremony', 'Participants check in at the registration desk'],
      ['DSC_8028', 1400, 935, 'Ceremony', 'Faculty and guests meet before the opening'],
      ['DSC_8042', 1400, 935, 'Ceremony', 'Student hosts open the inaugural ceremony'],
      ['DSC_8051', 1400, 935, 'Ceremony', 'Guests light the lamp to open STEPCONE 2026'],
      ['DSC_8088', 935, 1400, 'Ceremony', 'A student speaker at the inauguration'],
      ['DSC_8105', 1400, 817, 'Ceremony', 'A packed auditorium for the inauguration'],
      ['DSC_8131', 1400, 935, 'Projects & expo', 'A team presents their robotics project'],
      ['DSC_8137', 1400, 935, 'Projects & expo', 'Guests visit the project stalls'],
      ['DSC_8144', 1400, 935, 'Projects & expo', 'A team with their smart-vehicle project'],
      ['DSC_8146', 1400, 935, 'Projects & expo', 'Judges review projects in the expo hall'],
      ['DSC_8151', 1400, 935, 'Projects & expo', 'A team shows their build at the expo'],
      ['DSC_8158', 1400, 935, 'Projects & expo', 'Guests try out a project demo'],
      ['DSC_8159', 1400, 935, 'Projects & expo', 'Faculty and organisers at the project expo'],
      ['DSC_8161', 1400, 935, 'Projects & expo', 'The project expo team together'],
      ['DSC_8170', 1400, 935, 'Projects & expo', 'Guests inspect an outdoor project'],
      ['DSC_8206', 1400, 935, 'Projects & expo', 'The outdoor track laid out for the field events'],
      ['DSC_8211', 1400, 935, 'Projects & expo', 'Teams test their builds on the outdoor track'],
      ['DSC_8226', 1400, 935, 'Projects & expo', 'Drones lined up for the flying event'],
      ['DSC_8229', 1400, 935, 'Culturals', 'The STEPCONE 2026 Culturals stage'],
      ['DSC_8249', 933, 1400, 'Culturals', 'A classical dance duet'],
      ['DSC_8260', 1400, 935, 'Culturals', 'A dance crew on stage'],
      ['DSC_8291', 1400, 935, 'Culturals', 'Guests in the front rows at the cultural night'],
      ['DSC_8303', 935, 1400, 'Culturals', 'A classical dance performance'],
      ['DSC_8314', 1400, 935, 'Culturals', 'A masked dance act'],
      ['DSC_8373', 1400, 935, 'Culturals', 'A group dance under the stage lights'],
      ['DSC_8383', 1400, 935, 'Culturals', 'A solo performer on stage'],
      ['DSC_8447', 1400, 935, 'Culturals', 'Dancers in the spotlight'],
      ['DSC_8502', 1400, 935, 'Culturals', 'Performers together after the show'],
      ['Culturals_night_2026', 1400, 580, 'Culturals', 'A group performance at the cultural night'],
      ['DSC_8522', 1400, 933, 'Closing', 'A speaker addresses the gathering'],
      ['DSC_8587', 1400, 817, 'Closing', 'The organising team at the STEPCONE 2026 closing'],
      ['DSC_8616', 935, 1400, 'Closing', 'A guest speaks at the closing ceremony'],
    ],
  },
];

/** The newest edition's photos (used by the About page stories intro). */
export const galleryPhotos = () => {
  const ed = EDITIONS[0];
  return ed.photos.map(([file, w, h, cat, alt]) => ({ src: url(file), thumb: thumb(file), w, h, cat, alt, year: ed.year, edition: ed.edition }));
};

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
            style={{ aspectRatio: "4 / 3" }}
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
