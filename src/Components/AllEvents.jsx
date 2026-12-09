/* eslint-disable react/prop-types */
import { useMemo, useState } from 'react';
import EventCard from './EventCard';
import eventsData from '../../public/Assets/events.json';
import { EVENT_DEPARTMENT_OPTIONS, matchesDepartmentFilter } from '../departments.js';
import './AllEvents.css';

// Every event on one page: search by name or department, filter by category and department dropdown.
const CATEGORIES = [
  { key: 'central', label: 'Central' },
  { key: 'signature', label: 'Signature' },
  { key: 'frontline', label: 'Frontline' },
  { key: 'onsite', label: 'On-site' },
  { key: 'workshops', label: 'Workshops' },
];

const AllEvents = ({ initialQuery = '', initialDept = 'all' }) => {
  const [query, setQuery] = useState(initialQuery);
  const [cat, setCat] = useState('all');
  const [dept, setDept] = useState(initialDept);

  const groups = useMemo(() => CATEGORIES.map((c) => ({
    ...c,
    events: (eventsData.events || [])
      .filter((ec) => ec.eventType === c.key)
      .flatMap((ec) => (ec.departments || []).flatMap((d) => (d.events || []).map((ev) => ({ ev, dept: ev.dept || d.dept || '' })))),
  })), []);

  const q = query.trim().toLowerCase();
  const matches = (item, categoryKey) =>
    (!q || `${item.ev.name} ${item.dept}`.toLowerCase().includes(q)) &&
    matchesDepartmentFilter(item.dept, dept, categoryKey);

  const visible = groups
    .filter((g) => cat === 'all' || g.key === cat)
    .map((g) => ({ ...g, shown: g.events.filter((item) => matches(item, g.key)) }))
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
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events by name or topic..."
            aria-label="Search events"
          />
          {query && (
            <button
              type="button"
              className="ae-search-clear"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </label>

        <select
          className="ae-dept-select"
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          aria-label="Filter by department"
        >
          {EVENT_DEPARTMENT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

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
          <p>No events match your current search or department filter.</p>
          <button type="button" className="ae-chip" onClick={() => { setQuery(''); setCat('all'); setDept('all'); }}>Reset filters</button>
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
