import React, { useMemo, useState } from 'react';
import EventCard from '../components/EventCard';
import eventsData from '../../public/Assets/events.json';
import { useContentVersion } from '../utils/contentOverride.js';
import './AllEvents.css';

// Every event on one page: search by name or department, filter by category.
const CATEGORIES = [
  { key: 'central', label: 'Central' },
  { key: 'signature', label: 'Signature' },
  { key: 'frontline', label: 'Frontline' },
  { key: 'onsite', label: 'On-site' },
  { key: 'workshops', label: 'Workshops' },
];

const AllEvents = () => {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const contentVer = useContentVersion();

  const groups = useMemo(() => CATEGORIES.map((c) => ({
    ...c,
    events: (eventsData.events || [])
      .filter((ec) => ec.eventType === c.key)
      // keep each event's department group too: some events only have the department on their group
      .flatMap((ec) => (ec.departments || []).flatMap((d) => (d.events || []).map((ev) => ({ ev, dept: ev.dept || d.dept || '' })))),
  })), [contentVer]);

  const q = query.trim().toLowerCase();
  const matches = (item) => !q || `${item.ev.name} ${item.dept}`.toLowerCase().includes(q);
  const visible = groups
    .filter((g) => cat === 'all' || g.key === cat)
    .map((g) => ({ ...g, shown: g.events.filter(matches) }))
    .filter((g) => g.shown.length > 0);
  const total = groups.reduce((n, g) => n + g.events.length, 0);
  const shownCount = visible.reduce((n, g) => n + g.shown.length, 0);

  if (total === 0) {
    return (
      <div className="all-events">
        <div className="ae-empty"><p>Events will be announced soon. Please check back shortly.</p></div>
      </div>
    );
  }

  return (
    <div className="all-events">
      <div className="ae-toolbar">
        <label className="ae-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events or departments"
            aria-label="Search events"
          />
        </label>
        <div className="ae-chips" role="group" aria-label="Filter by category">
          <button type="button" className={`ae-chip ${cat === 'all' ? 'on' : ''}`} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            All <span>{total}</span>
          </button>
          {groups.filter((g) => g.events.length > 0).map((g) => (
            <button key={g.key} type="button" className={`ae-chip ${cat === g.key ? 'on' : ''}`} aria-pressed={cat === g.key} onClick={() => setCat(g.key)}>
              {g.label} <span>{g.events.length}</span>
            </button>
          ))}
        </div>
        <p className="ae-count" role="status">
          {shownCount === total ? `${total} events` : `${shownCount} of ${total} events`}
        </p>
      </div>

      {visible.length === 0 && (
        <div className="ae-empty">
          <p>No events match “{query}”.</p>
          <button type="button" className="ae-chip" onClick={() => { setQuery(''); setCat('all'); }}>Clear search</button>
        </div>
      )}

      {visible.map((g) => (
        <div className="ae-group" key={g.key}>
          <h2 className="ae-group-title">{g.label} <span>{g.shown.length}</span></h2>
          <div className="event-cards-grid">
            {g.shown.map(({ ev }, i) => (
              <div className="event-card-item" key={`${g.key}-${ev.id}-${i}`}>
                <EventCard event={ev} category={g.key} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AllEvents;
