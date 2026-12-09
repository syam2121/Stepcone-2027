import React from 'react';
import { useNavigate } from 'react-router-dom';
import { posterFor } from '../utils/eventPosters.js';
import { PATHS } from '../utils/paths.js';
import { useContentVersion } from '../utils/contentOverride.js';
import { getEventSlotInfo } from '../utils/eventStatus.js';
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
  const statusTag = slotInfo.full
    ? { label: 'Slots Full', tone: 'full' }
    : slotInfo.closed
      ? { label: 'Closed', tone: 'closed' }
      : slotInfo.target > 0
        ? { label: `${slotInfo.remaining}/${slotInfo.target} open`, tone: 'open' }
        : null;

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
                <span className="ec-fee">₹{feeRaw}</span>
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
