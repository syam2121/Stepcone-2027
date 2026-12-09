import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from './PopupUI.jsx';
import siteConfig from '../../public/Assets/siteConfig.json';
import { getOpenRegistrations, isGeneralRegistrationOpen } from '../registrationStatus.js';
import './AvailableRegistrationsPopup.css';

const POPUP_SEEN_KEY = 'sc_avail_reg_popup_v1';
const encodePath = (path) => btoa(path);
const DETAILS_PATH = `/${encodePath('/stepcone_$_**23209@&***)(714)530$2-++ &&77886756event-details')}`;
const GENERAL_REG_PATH = `/${encodePath("/stepcone_$_**23209@&***(072462)8''8&#%$@^#@#%$^&*^&%^$%#$@#General-Registration")}`;
const REG_PATH = `/${encodePath('/stepcone_$_**23209@&***)(714)530$2-++ && --registrations')}`;

const CATEGORY_LABELS = {
  central: 'Central',
  signature: 'Flagship',
  frontline: 'Technical',
  onsite: 'Non-Tech',
  workshops: 'Workshop',
};

const AvailableRegistrationsPopup = () => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const popupCfg = siteConfig?.registrationPopup || {};
  const openEvents = useMemo(() => getOpenRegistrations(), []);
  const generalOpen = isGeneralRegistrationOpen() && popupCfg.showGeneralRegistration !== false;

  useEffect(() => {
    const onManualOpen = () => setOpen(true);
    window.addEventListener('stepcone:open-reg-popup', onManualOpen);
    return () => window.removeEventListener('stepcone:open-reg-popup', onManualOpen);
  }, []);

  useEffect(() => {
    if (popupCfg.enabled === false) return undefined;
    if (openEvents.length === 0 && !generalOpen) return undefined;
    try {
      if (sessionStorage.getItem(POPUP_SEEN_KEY) === '1') return undefined;
    } catch {
      /* ignore */
    }

    let cancelled = false;
    let timer = null;
    const tryOpen = () => {
      if (cancelled) return;
      if (document.body.classList.contains('intro-active')) {
        timer = setTimeout(tryOpen, 450);
        return;
      }
      setOpen(true);
      try {
        sessionStorage.setItem(POPUP_SEEN_KEY, '1');
      } catch {
        /* ignore */
      }
    };

    timer = setTimeout(tryOpen, 900);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [popupCfg.enabled, openEvents.length, generalOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return openEvents;
    return openEvents.filter(({ event, dept, category }) =>
      `${event.name} ${dept} ${CATEGORY_LABELS[category] || category}`.toLowerCase().includes(q)
    );
  }, [openEvents, query]);

  const applyForEvent = (item) => {
    setOpen(false);
    navigate(DETAILS_PATH, {
      state: { event: item.event, fromCategory: item.category, fromDepartment: item.dept },
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={
        <span className="arp-title-wrap">
          <span className="arp-live-badge">Registration Open</span>
          <span>{popupCfg.title || 'Available Registrations'}</span>
        </span>
      }
      subtitle={popupCfg.subtitle || 'STEPCONE 2027 · Choose an open event or pass and apply now'}
      size="lg"
    >
      <div className="arp-shell">
        {generalOpen && (
          <div className="arp-general-banner">
            <div>
              <strong>General Registration Pass (Externals)</strong>
              <p>₹700 (Stay + Food + Events) · ₹500 (Events Only) · Includes free Paper Presentation</p>
            </div>
            <button
              type="button"
              className="arp-apply-btn"
              onClick={() => {
                setOpen(false);
                navigate(GENERAL_REG_PATH);
              }}
            >
              Apply Now
            </button>
          </div>
        )}

        <div className="arp-search-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter open events (e.g. Paper Presentation, ECE, Workshop)..."
            aria-label="Filter open registrations"
          />
          <span className="arp-count">{filtered.length} open</span>
        </div>

        <ul className="arp-list">
          {filtered.slice(0, 12).map((item) => (
            <li key={`${item.category}-${item.event.id}-${item.event.name}`} className="arp-row">
              <div className="arp-info">
                <div className="arp-tags">
                  <span className="arp-cat">{CATEGORY_LABELS[item.category] || item.category}</span>
                  {item.dept && <span className="arp-dept">{item.dept}</span>}
                  {item.featured && <span className="arp-feat">Featured</span>}
                </div>
                <strong>{item.event.name}</strong>
              </div>
              <div className="arp-right">
                <span className="arp-fee">
                  {Number(item.event.registrationFee) === 0 ? 'Free' : `₹${item.event.registrationFee}`}
                </span>
                <button type="button" className="arp-apply-btn" onClick={() => applyForEvent(item)}>
                  Apply Now
                </button>
              </div>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="arp-empty">No matching open events right now.</li>
          )}
        </ul>

        <div className="arp-foot">
          <button
            type="button"
            className="arp-all-btn"
            onClick={() => {
              setOpen(false);
              navigate(REG_PATH);
            }}
          >
            View all {openEvents.length} open registrations →
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default AvailableRegistrationsPopup;
