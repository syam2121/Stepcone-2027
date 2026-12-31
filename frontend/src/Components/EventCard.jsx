import React from 'react';
import { useNavigate } from 'react-router-dom';
import { posterFor } from '../utils/eventPosters.js';
import { PATHS } from '../utils/paths.js';
import { useContentVersion } from '../utils/contentOverride.js';
import { getEventSlotInfo } from '../utils/eventStatus.js';
import { isPerPerson } from '../utils/eventFee.js';
import './EventCard.css';

const EventCard = ({ event, category = 'central', activeDepartment = null }) => {
  const navigate = useNavigate();
  useContentVersion();
  const slotInfo = getEventSlotInfo(event, category);

  const openDetails = () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    navigate(PATHS.eventDetails, {
      state: {
        event,
        fromCategory: category,
        fromDepartment: activeDepartment,
      },
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDetails();
    }
  };

  const feeRaw = String(event?.registrationFee ?? '').trim();
  const statusTag = (slotInfo.full || slotInfo.closed)
    ? { label: 'Closed', tone: 'closed' }
    : null;
  const awardBadge = event?.specialAward?.badge
    || (/paper\s*presentation/i.test(String(event?.name || '')) ? '45g Silver Medal · 1st Prize' : '');

  return (
    <div className="event-card-parent">
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${event.name} details`}
        className="event-card"
        onClick={openDetails}
        onKeyDown={handleKeyDown}
        style={event?.posterColor ? { borderTop: `3px solid ${event.posterColor}` } : undefined}
      >
        <div className="card-content">
          <div className="img-div">
            <img
              loading="lazy"
              decoding="async"
              src={posterFor(event)}
              alt={event.name}
            />
            {awardBadge && (
              <span className="ec-award-pill" title="PADMASHRI Dr. N. Prabhakar Memorial Award — 45 Grams Silver Medal">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="14" r="6" />
                  <path d="M8.5 8.5 6 3h12l-2.5 5.5" />
                </svg>
                {awardBadge}
              </span>
            )}
            {statusTag && (
              <span className={`ec-status ec-status--${statusTag.tone}`}>{statusTag.label}</span>
            )}
          </div>

          <div className="headings">
            <h2>
              <span className="event-name-text">{event.name}</span>
            </h2>
          </div>

          <div className="ec-meta-row">
            <span className="ec-dept">{event.dept || 'STEPCONE'}</span>
            <span className="ec-right">
              {!slotInfo.closed && !slotInfo.full && feeRaw && (
                <span className="ec-fee">₹{feeRaw}{isPerPerson(event) ? '/person' : ''}</span>
              )}
              <span className="ec-arrow" aria-hidden="true">→</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EventCard;
