import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import eventsData from '../../public/Assets/events.json';
import { getSiteConfig, useContentVersion } from '../utils/contentOverride.js';
import { findLiveEvent, getEventSlotInfo, isGeneralRegistrationOpen } from '../utils/eventStatus.js';
import { PATHS } from '../utils/paths.js';

const SKIP_PATHS = ['/admin', '/B90sc86', '/90sc86', '/treasurer', '/spocs', '/spoc', '/coordinator'];
const DISMISS_KEY = 'sc-reg-popup-seen';

export default function RegistrationPopup() {
  const location = useLocation();
  const navigate = useNavigate();
  const contentVer = useContentVersion();
  const [open, setOpen] = useState(false);

  const cfg = getSiteConfig();
  const pop = cfg?.registrationPopup || {};
  const enabled = Boolean(pop.enabled);
  const onAdminOrSpoc = SKIP_PATHS.some((p) => location.pathname.startsWith(p));

  useEffect(() => {
    if (!enabled || onAdminOrSpoc) {
      setOpen(false);
      return undefined;
    }
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') return undefined;
    } catch { /* ignore */ }

    const t = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(t);
  }, [enabled, onAdminOrSpoc]);

  const items = useMemo(() => {
    const out = [];
    const wantedNames = Array.isArray(pop.featuredEvents) ? pop.featuredEvents : [];
    if (wantedNames.length > 0) {
      wantedNames.forEach((n) => {
        const match = findLiveEvent(eventsData, n);
        if (!match) return;
        const slots = getEventSlotInfo(match.event, match.category);
        if (!slots.closed && !slots.full) out.push(match);
      });
    } else {
      for (const cat of eventsData.events || []) {
        for (const dp of cat.departments || []) {
          for (const ev of dp.events || []) {
            const slots = getEventSlotInfo(ev, cat.eventType);
            if (!slots.closed && !slots.full) {
              out.push({ event: ev, category: cat.eventType, dept: ev.dept || dp.dept || '', slots });
            }
          }
        }
      }
      out.sort((a, b) => (a.slots?.filled ?? 0) - (b.slots?.filled ?? 0));
    }
    return out.slice(0, 4);
  }, [pop.featuredEvents, contentVer]);

  const showGeneral = Boolean(pop.showGeneral) && isGeneralRegistrationOpen();
  if (!open || (!showGeneral && items.length === 0)) return null;

  const dismiss = () => {
    setOpen(false);
    try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sc-reg-popup-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2400,
        background: 'rgba(15, 23, 42, .55)',
        backdropFilter: 'blur(3px)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      onClick={dismiss}
    >
      <div
        style={{
          width: 'min(480px, 100%)',
          background: '#ffffff',
          color: '#0f172a',
          borderRadius: 18,
          padding: '22px 24px',
          border: '1px solid #dbe3ef',
          boxShadow: '0 24px 60px rgba(15, 23, 42, .25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <p style={{ margin: '0 0 4px', fontSize: '.72rem', fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#4f5625' }}>
              STEPCONE 2027
            </p>
            <h2 id="sc-reg-popup-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
              {pop.title || 'Registration Open'}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close registration popup"
            style={{
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#0f172a',
              borderRadius: 8,
              padding: '4px 10px',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>

        <p style={{ margin: '8px 0 14px', fontSize: '.9rem', color: '#475569' }}>
          {pop.subtitle || 'STEPCONE 2027 registrations are live. Pick an event or general pass to apply now.'}
        </p>

        <div style={{ display: 'grid', gap: 8 }}>
          {showGeneral && (
            <button
              type="button"
              onClick={() => { dismiss(); navigate(PATHS.general); }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 14px',
                borderRadius: 12,
                border: '1px solid #cbd4a8',
                background: '#eff5e6',
                color: '#3d451c',
                fontWeight: 700,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span>External General Registration Pass (₹500 / ₹700)</span>
              <span>Apply Now →</span>
            </button>
          )}

          {items.map((item) => (
            <button
              key={item.event.name}
              type="button"
              onClick={() => {
                dismiss();
                navigate(PATHS.eventDetails, {
                  state: { event: item.event, fromCategory: item.category, fromDepartment: item.dept },
                });
              }}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#0f172a',
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span>
                {item.event.name}{' '}
                <small style={{ color: '#475569', fontWeight: 500 }}>({item.dept}) · ₹{item.event.registrationFee ?? 0}</small>
              </span>
              <span style={{ color: '#4f5625', fontWeight: 700, whiteSpace: 'nowrap' }}>Apply →</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <button
            type="button"
            onClick={() => { dismiss(); navigate('/events?view=all'); }}
            style={{ background: '#636b2f', color: '#fff', border: 0, borderRadius: 10, padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}
          >
            Browse All Events
          </button>
          <button
            type="button"
            onClick={dismiss}
            style={{ background: 'transparent', border: 0, color: '#64748b', fontWeight: 600, cursor: 'pointer' }}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
