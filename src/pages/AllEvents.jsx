import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import EventCard from '../components/EventCard';
import eventsData from '../../public/Assets/events.json';
import { useContentVersion } from '../utils/contentOverride.js';
import './AllEvents.css';

// Every event on one page: compact single-row bar with Search + Department picker + Category sub-filters.
const CATEGORIES = [
  { key: 'central', label: 'Central', short: 'Cen', color: '#14b8a6' },
  { key: 'signature', label: 'Signature', short: 'Sig', color: '#f59e0b' },
  { key: 'frontline', label: 'Frontline', short: 'Front', color: '#2563eb' },
  { key: 'onsite', label: 'On-site', short: 'On-site', color: '#10b981' },
  { key: 'workshops', label: 'Workshops', short: 'WS', color: '#8b5cf6' },
];

const DEPT_DEFS = [
  { key: 'ALL', label: 'All Departments', shortLabel: 'All Depts', color: '#2563eb' },
  { key: 'CSE_ALLIED', label: 'CSE / IT / AI&ML / AI&DS', shortLabel: 'CSE Allied', color: '#6366f1' },
  { key: 'ECE', label: 'ECE', shortLabel: 'ECE', color: '#0ea5e9' },
  { key: 'EEE', label: 'EEE', shortLabel: 'EEE', color: '#f59e0b' },
  { key: 'MECH', label: 'MECH', shortLabel: 'MECH', color: '#ef4444' },
  { key: 'CIVIL', label: 'CIVIL', shortLabel: 'CIVIL', color: '#10b981' },
  { key: 'CENTRAL', label: 'Central', shortLabel: 'Central', color: '#14b8a6' },
];

function resolveDeptKey(rawDept = '', catKey = '') {
  const compact = String(rawDept || '').toUpperCase().replace(/[\s_()]+/g, '');
  if (!compact && catKey === 'central') return 'CENTRAL';
  if (compact.includes('CENTRAL')) return 'CENTRAL';
  if (
    compact.includes('CSE') ||
    compact.includes('AIML') ||
    compact.includes('AI&ML') ||
    compact.includes('AIDS') ||
    compact.includes('AI&DS') ||
    compact === 'IT'
  ) {
    return 'CSE_ALLIED';
  }
  if (compact.includes('ECE')) return 'ECE';
  if (compact.includes('EEE')) return 'EEE';
  if (compact.includes('MECH')) return 'MECH';
  if (compact.includes('CIVIL')) return 'CIVIL';
  return compact || 'OTHER';
}

const AllEvents = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [dept, setDept] = useState(() => {
    const qd = (searchParams.get('dept') || 'ALL').toUpperCase();
    return DEPT_DEFS.some((d) => d.key === qd) ? qd : 'ALL';
  });
  const [cat, setCat] = useState(() => {
    const qc = (searchParams.get('cat') || 'all').toLowerCase();
    return qc === 'all' || CATEGORIES.some((c) => c.key === qc) ? qc : 'all';
  });
  const [deptMenuOpen, setDeptMenuOpen] = useState(false);
  const deptWrapRef = useRef(null);
  const contentVer = useContentVersion();

  // Keep department / category filters synced with URL query params when ?view=all is active
  useEffect(() => {
    if (searchParams.get('view') !== 'all') return;
    const next = { view: 'all' };
    if (dept !== 'ALL') next.dept = dept;
    if (cat !== 'all') next.cat = cat;
    const curDept = (searchParams.get('dept') || 'ALL').toUpperCase();
    const curCat = (searchParams.get('cat') || 'all').toLowerCase();
    if (curDept !== dept || curCat !== cat) {
      setSearchParams(next, { replace: true });
    }
  }, [dept, cat, searchParams, setSearchParams]);

  useEffect(() => {
    if (!deptMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (deptWrapRef.current && !deptWrapRef.current.contains(e.target)) {
        setDeptMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setDeptMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [deptMenuOpen]);

  const groups = useMemo(() => CATEGORIES.map((c) => ({
    ...c,
    events: (eventsData.events || [])
      .filter((ec) => ec.eventType === c.key)
      .flatMap((ec) =>
        (ec.departments || []).flatMap((d) =>
          (d.events || []).map((ev) => {
            const evDept = ev.dept || d.dept || '';
            return { ev, dept: evDept, deptKey: resolveDeptKey(evDept, c.key) };
          })
        )
      ),
  })), [contentVer]);

  const total = useMemo(() => groups.reduce((n, g) => n + g.events.length, 0), [groups]);

  const deptOptions = useMemo(() => {
    return DEPT_DEFS.map((d) => {
      const countsByCat = CATEGORIES
        .map((c) => {
          const g = groups.find((x) => x.key === c.key);
          const cnt = (g?.events || []).filter((it) => d.key === 'ALL' || it.deptKey === d.key).length;
          return { short: c.short, cnt };
        })
        .filter((x) => x.cnt > 0);
      const count = countsByCat.reduce((sum, x) => sum + x.cnt, 0);
      return {
        ...d,
        count,
        tracksSummary: countsByCat.map((x) => `${x.cnt} ${x.short}`).join(' · '),
      };
    }).filter((d) => d.key === 'ALL' || d.count > 0);
  }, [groups]);

  const activeDeptMeta = useMemo(
    () => deptOptions.find((d) => d.key === dept) || deptOptions[0] || { key: 'ALL', label: 'All Departments', shortLabel: 'All Depts', count: total, color: '#2563eb' },
    [deptOptions, dept, total]
  );

  // Category sub-filters dynamically counted inside the active Department
  const subCategoryOptions = useMemo(() => {
    return groups
      .map((g) => ({
        ...g,
        count: g.events.filter((it) => dept === 'ALL' || it.deptKey === dept).length,
      }))
      .filter((g) => g.count > 0);
  }, [groups, dept]);

  const deptTotal = activeDeptMeta.count;

  // Reset sub-filter cleanly if the selected department has 0 events in that category
  useEffect(() => {
    if (cat !== 'all' && !subCategoryOptions.some((g) => g.key === cat)) {
      setCat('all');
    }
  }, [cat, subCategoryOptions]);

  const q = query.trim().toLowerCase();
  const matches = (item) => {
    if (dept !== 'ALL' && item.deptKey !== dept) return false;
    if (!q) return true;
    return `${item.ev.name} ${item.dept} ${item.ev.venue || ''}`.toLowerCase().includes(q);
  };

  const visible = groups
    .filter((g) => cat === 'all' || g.key === cat)
    .map((g) => ({ ...g, shown: g.events.filter(matches) }))
    .filter((g) => g.shown.length > 0);

  const shownCount = visible.reduce((n, g) => n + g.shown.length, 0);
  const hasFilters = dept !== 'ALL' || cat !== 'all' || q !== '';

  const selectDept = (nextDept) => {
    setDept(nextDept);
    setDeptMenuOpen(false);
  };

  const clearAll = () => {
    setQuery('');
    setDept('ALL');
    setCat('all');
    setDeptMenuOpen(false);
  };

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
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events or departments"
            aria-label="Search events"
          />
          {query && (
            <button
              type="button"
              className="ae-clear-q"
              aria-label="Clear search text"
              onClick={() => setQuery('')}
            >
              ✕
            </button>
          )}
        </label>

        <div className="ae-filter-capsule">
          <div className="ae-dept-wrap" ref={deptWrapRef}>
            <button
              type="button"
              className={`ae-dept-btn ${dept !== 'ALL' ? 'has-dept' : ''} ${deptMenuOpen ? 'is-open' : ''}`}
              aria-expanded={deptMenuOpen}
              aria-haspopup="listbox"
              onClick={() => setDeptMenuOpen((v) => !v)}
            >
              <span className="ae-dot" style={{ background: activeDeptMeta.color }} aria-hidden="true" />
              <span className="ae-dept-lbl">{activeDeptMeta.shortLabel}</span>
              <span className="ae-dept-num">{activeDeptMeta.count}</span>
              <svg className="ae-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>

            {deptMenuOpen && (
              <div className="ae-dept-pop" role="listbox" aria-label="Filter by department">
                {deptOptions.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    role="option"
                    aria-selected={dept === d.key}
                    className={`ae-dept-opt ${dept === d.key ? 'is-active' : ''}`}
                    onClick={() => selectDept(d.key)}
                  >
                    <span className="ae-dot" style={{ background: d.color }} aria-hidden="true" />
                    <span className="ae-dept-opt-text">
                      <strong>{d.label}</strong>
                      <small>{d.tracksSummary}</small>
                    </span>
                    <span className="ae-dept-opt-count">{d.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="ae-cap-div" aria-hidden="true" />

          <div className="ae-subchips" role="group" aria-label="Filter by category inside department">
            <button
              type="button"
              className={`ae-subchip ${cat === 'all' ? 'on' : ''}`}
              aria-pressed={cat === 'all'}
              onClick={() => setCat('all')}
            >
              All <span>{deptTotal}</span>
            </button>
            {subCategoryOptions.map((g) => (
              <button
                key={g.key}
                type="button"
                className={`ae-subchip ${cat === g.key ? 'on' : ''}`}
                aria-pressed={cat === g.key}
                onClick={() => setCat(g.key)}
              >
                <i className="ae-cat-dot" style={{ background: g.color }} aria-hidden="true" />
                {g.label} <span>{g.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="ae-meta">
          <p className="ae-count" role="status">
            {shownCount === total ? `${total} events` : `${shownCount} of ${total}`}
          </p>
          {hasFilters && (
            <button type="button" className="ae-reset-mini" onClick={clearAll} title="Reset filters">
              Reset
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 && (
        <div className="ae-empty">
          <p>
            No events match
            {query ? ` “${query}”` : ''}
            {dept !== 'ALL' ? ` in ${activeDeptMeta.shortLabel}` : ''}.
          </p>
          <button type="button" className="ae-chip" onClick={clearAll}>Clear filters</button>
        </div>
      )}

      {visible.map((g) => (
        <div className="ae-group" key={`${dept}-${g.key}`}>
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
