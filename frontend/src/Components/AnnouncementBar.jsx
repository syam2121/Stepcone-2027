import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useContentVersion } from '../utils/contentOverride.js';
import { getAnnouncementsConfig } from '../utils/announcements.js';
import './AnnouncementBar.css';

// Small jagged red starburst badge matching classic university ticker announcements.
const StarburstBadge = ({ label }) => (
  <span className="sc-ann-badge" aria-hidden="true">
    <svg className="sc-ann-burst" viewBox="0 0 64 34" preserveAspectRatio="none">
      <polygon
        fill="#dc2626"
        points="32,1 37,7 46,3 47,10 58,8 54,15 63,18 55,22 59,29 48,26 45,33 36,28 32,33 27,28 18,33 15,26 4,29 8,22 0,18 9,15 5,8 16,10 17,3 26,7"
      />
    </svg>
    <span className="sc-ann-badge-txt">{label}</span>
  </span>
);

const AnnouncementItem = ({ item, perspective = false }) => {
  const isExternal = /^https?:\/\//i.test(item.url);
  const content = perspective ? (
    <span className="sc-pm-item-inner">
      {item.badge && <span className="sc-pm-badge">{item.badge}</span>}
      <span className="sc-pm-text">{item.text}</span>
      {item.url && <span className="sc-pm-arrow" aria-hidden="true">↗</span>}
    </span>
  ) : (
    <span className="sc-ann-item-inner">
      {item.badge && <StarburstBadge label={item.badge} />}
      <span className="sc-ann-text">{item.text}</span>
      {item.url && <span className="sc-ann-arrow" aria-hidden="true">↗</span>}
    </span>
  );

  if (!item.url) {
    return <span className={perspective ? 'sc-pm-item' : 'sc-ann-item'}>{content}</span>;
  }
  if (isExternal) {
    return (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${perspective ? 'sc-pm-item' : 'sc-ann-item'} is-link`}
      >
        {content}
      </a>
    );
  }
  return (
    <Link to={item.url} className={`${perspective ? 'sc-pm-item' : 'sc-ann-item'} is-link`}>
      {content}
    </Link>
  );
};

// Pure-CSS announcement bar controlled live from Admin > Settings > Home Marquee & Logos.
// Supports both the Classic Ticker Bar ('ticker') and a lightweight 3D Perspective Marquee ('perspective').
// Pass docked="top" on the Home Page to pin cleanly at the very top above the fixed Navbar.
const AnnouncementBar = ({ configOverride = null, docked = '' }) => {
  useContentVersion();
  const barRef = useRef(null);
  const cfg = configOverride || getAnnouncementsConfig();
  const activeItems = (cfg.items || []).filter((it) => it && it.active !== false && String(it.text || '').trim());
  const visible = Boolean(cfg.enabled && activeItems.length > 0);
  const isDockedTop = docked === 'top' && !configOverride;

  useEffect(() => {
    if (!isDockedTop) return undefined;
    const root = document.documentElement;
    if (!visible) {
      root.style.setProperty('--sc-ann-h', '0px');
      return undefined;
    }
    const update = () => {
      const h = barRef.current ? Math.ceil(barRef.current.getBoundingClientRect().height) : 0;
      root.style.setProperty('--sc-ann-h', `${h}px`);
    };
    update();
    let ro;
    if (typeof ResizeObserver !== 'undefined' && barRef.current) {
      ro = new ResizeObserver(update);
      ro.observe(barRef.current);
    }
    window.addEventListener('resize', update);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', update);
      root.style.setProperty('--sc-ann-h', '0px');
    };
  }, [isDockedTop, visible, cfg.style]);

  if (!visible) return null;

  const durationSec = Math.min(80, Math.max(10, Number(cfg.speed) || 32));
  const dockedCls = isDockedTop ? ' is-docked-top' : '';

  if (cfg.style === 'perspective') {
    // Repeat items enough so the tilted ribbon always fills wide screens seamlessly
    const group = activeItems.length >= 3 ? activeItems : [...activeItems, ...activeItems, ...activeItems];
    return (
      <>
        <section ref={barRef} className={`sc-pm-wrap${dockedCls}`} aria-label="Latest announcements">
          <div className="sc-pm-stage">
            <div className="sc-pm-plane">
              <div className="sc-pm-track" style={{ animationDuration: `${durationSec}s` }}>
                <div className="sc-pm-group">
                  {group.map((it, i) => <AnnouncementItem key={`a-${i}`} item={it} perspective />)}
                </div>
                <div className="sc-pm-group" aria-hidden="true">
                  {group.map((it, i) => <AnnouncementItem key={`b-${i}`} item={it} perspective />)}
                </div>
              </div>
            </div>
          </div>
          <div className="sc-pm-fade-x" aria-hidden="true" />
          <div className="sc-pm-fade-y" aria-hidden="true" />
        </section>
        {isDockedTop && <div className="sc-ann-spacer" aria-hidden="true" />}
      </>
    );
  }

  // Classic Ticker Bar (black strip, red jagged NEW badge, crisp white text, yellow hover)
  const tickerGroup = activeItems.length >= 2 ? activeItems : [...activeItems, ...activeItems];
  return (
    <>
      <section ref={barRef} className={`sc-ann-wrap${dockedCls}`} aria-label="Latest announcements">
        <div className="sc-ann-viewport">
          <div className="sc-ann-track" style={{ animationDuration: `${durationSec}s` }}>
            <div className="sc-ann-group">
              {tickerGroup.map((it, i) => <AnnouncementItem key={`ta-${i}`} item={it} />)}
            </div>
            <div className="sc-ann-group" aria-hidden="true">
              {tickerGroup.map((it, i) => <AnnouncementItem key={`tb-${i}`} item={it} />)}
            </div>
          </div>
        </div>
      </section>
      {isDockedTop && <div className="sc-ann-spacer" aria-hidden="true" />}
    </>
  );
};

export default AnnouncementBar;
