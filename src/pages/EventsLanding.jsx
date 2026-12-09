import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import FooterDetails from '../components/FooterDetails';
import EventCard from '../components/EventCard';
import eventsData from '../../public/Assets/events.json';
import AllEvents from './AllEvents.jsx';
import './AllEvents.css';
import './EventsPage.css';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';

const normalizeDept = (value = '') => value.replace(/\s+/g, '').toLowerCase();

const departmentClusters = [
  { label: 'CSE / IT / AI&ML / AI&DS', short: 'CSE Allied', keys: ['CSE/IT/AI&ML/AI&DS', 'CSE/IT/AIML/AIDS', 'CSE/IT/AIML&DS'] },
  { label: 'ECE', short: 'ECE', keys: ['ECE'] },
  { label: 'EEE', short: 'EEE', keys: ['EEE', '(EEE)'] },
  { label: 'MECH', short: 'MECH', keys: ['MECH', 'mech'] },
  { label: 'CIVIL', short: 'CIVIL', keys: ['CIVIL', 'Civil', 'civil'] },
].map((cluster) => ({
  ...cluster,
  normalizedKeys: cluster.keys.map(normalizeDept),
}));

const departmentalCategories = ['signature', 'frontline', 'onsite', 'workshops'];

const categoryMeta = {
  central: { label: 'Central', helper: 'Institute-wide', color: '#14b8a6' },
  signature: { label: 'Signature', helper: 'Flagship', color: '#f59e0b' },
  frontline: { label: 'Frontline', helper: 'Technical', color: '#2563eb' },
  onsite: { label: 'On-site', helper: 'Non-Technical', color: '#10b981' },
  workshops: { label: 'Workshops', helper: 'Hands-on', color: '#8b5cf6' },
};

const categoryDescriptions = {
  central: 'Institute-wide flagship programmes and multi-disciplinary challenges open across every branch.',
  signature: 'Flagship STEPCONE competitions featuring high-impact challenges and top institute prizes.',
  frontline: 'Core engineering contests testing domain mastery, debugging, design, and analytical speed.',
  onsite: 'Fast-paced non-technical, creative, and gaming events bringing energy across campus.',
  workshops: 'Hands-on expert sessions with guided toolchains, kits, and practical engineering labs.',
};

const EventsLanding = () => {
  const navigate = useNavigate();
  const contentVer = useContentVersion();
  useEffect(() => { refreshContentOverrides(false); }, []);

  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'all' ? 'all' : 'flow';
  const setView = (v) => setSearchParams(v === 'all' ? { view: 'all' } : {}, { replace: true });

  const [selectedCategory, setSelectedCategory] = useState('signature');
  const [selectedDept, setSelectedDept] = useState('ALL');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const eventsByType = useMemo(() => {
    const pick = (key) => (eventsData.events || [])
      .filter((ec) => ec.eventType === key)
      .flatMap((ec) => (ec.departments || []).flatMap((d) =>
        (d.events || []).map((ev) => ({ ...ev, _dept: ev.dept || d.dept || '' }))
      ));
    return {
      central: pick('central'),
      signature: pick('signature'),
      frontline: pick('frontline'),
      onsite: pick('onsite'),
      workshops: pick('workshops'),
    };
  }, [contentVer]);

  // If Central events exist and selectedCategory hasn't been picked away yet, or if current category is empty, pick first non-empty
  useEffect(() => {
    if ((eventsByType[selectedCategory] || []).length === 0) {
      const firstPopulated = ['central', ...departmentalCategories].find((k) => (eventsByType[k] || []).length > 0);
      if (firstPopulated && firstPopulated !== selectedCategory) {
        setSelectedCategory(firstPopulated);
        setSelectedDept('ALL');
      }
    }
  }, [eventsByType, selectedCategory]);

  const getDeptCount = (category, cluster) => {
    const list = eventsByType[category] || [];
    return list.filter((ev) => cluster.normalizedKeys.includes(normalizeDept(ev._dept || ev.dept))).length;
  };

  const activeList = eventsByType[selectedCategory] || [];
  const activeDeptClusters = useMemo(() => {
    if (selectedCategory === 'central') return [];
    return departmentClusters
      .map((c) => ({ ...c, count: getDeptCount(selectedCategory, c) }))
      .filter((c) => c.count > 0);
  }, [selectedCategory, eventsByType]);

  const filteredSpotlight = useMemo(() => {
    if (selectedDept === 'ALL' || selectedCategory === 'central') return activeList;
    const cluster = departmentClusters.find((c) => c.label === selectedDept);
    if (!cluster) return activeList;
    return activeList.filter((ev) => cluster.normalizedKeys.includes(normalizeDept(ev._dept || ev.dept)));
  }, [activeList, selectedCategory, selectedDept]);

  const selectTrack = (cat, deptLabel = 'ALL') => {
    setSelectedCategory(cat);
    setSelectedDept(deptLabel);
  };

  const openFullCategoryPage = () => {
    if (selectedCategory === 'central') {
      navigate('/events/central');
      return;
    }
    const qs = selectedDept !== 'ALL' ? `?dept=${encodeURIComponent(selectedDept)}` : '';
    navigate(`/events/${selectedCategory}${qs}`);
  };

  return (
    <>
      <Navbar />
      <div className="events-page">
        <div className="events-page-content">
          <div className="ev-view-wrap">
            <div className="ev-view-toggle" role="group" aria-label="How to browse events">
              <button type="button" aria-pressed={view === 'flow'} onClick={() => setView('flow')}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-2h12v2" /></svg>
                By category
              </button>
              <button type="button" aria-pressed={view === 'all'} onClick={() => setView('all')}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
                All events
              </button>
            </div>
          </div>

          {view === 'all' ? (
            <AllEvents />
          ) : (
            <div className="ev-hub">
              {eventsByType.central.length > 0 && (
                <div
                  className={`ev-central-strip ${selectedCategory === 'central' ? 'is-active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectTrack('central', 'ALL')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectTrack('central', 'ALL');
                    }
                  }}
                >
                  <div className="ev-central-info">
                    <span className="ev-track-badge" style={{ '--cat-col': categoryMeta.central.color }}>
                      {categoryMeta.central.helper}
                    </span>
                    <div>
                      <h2>{categoryMeta.central.label} Events</h2>
                      <p>{categoryDescriptions.central}</p>
                    </div>
                  </div>
                  <div className="ev-central-right">
                    <span className="ev-count-pill">{eventsByType.central.length} events</span>
                    <button
                      type="button"
                      className="ev-open-link"
                      onClick={(e) => { e.stopPropagation(); navigate('/events/central'); }}
                    >
                      Open page →
                    </button>
                  </div>
                </div>
              )}

              {/* 4 Departmental Category Cards side-by-side filling container edge-to-edge */}
              <div className="ev-cat-grid">
                {departmentalCategories.map((cat) => {
                  const list = eventsByType[cat] || [];
                  const isActive = selectedCategory === cat;
                  const meta = categoryMeta[cat];
                  const depts = departmentClusters
                    .map((c) => ({ ...c, count: getDeptCount(cat, c) }))
                    .filter((c) => c.count > 0);

                  return (
                    <article
                      key={cat}
                      className={`ev-cat-card ${isActive ? 'is-active' : ''}`}
                      style={{ '--cat-col': meta.color }}
                      onClick={() => selectTrack(cat, 'ALL')}
                    >
                      <div className="ev-cat-head">
                        <div>
                          <span className="ev-track-badge">{meta.helper}</span>
                          <h2>{meta.label}</h2>
                        </div>
                        <span className="ev-count-pill">{list.length}</span>
                      </div>

                      <p className="ev-cat-desc">{categoryDescriptions[cat]}</p>

                      {depts.length > 0 && (
                        <div className="ev-cat-depts" aria-label={`${meta.label} departments`}>
                          {depts.map((cluster) => {
                            const pillActive = isActive && selectedDept === cluster.label;
                            return (
                              <button
                                key={cluster.label}
                                type="button"
                                className={`ev-dept-pill ${pillActive ? 'is-active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectTrack(cat, pillActive ? 'ALL' : cluster.label);
                                }}
                              >
                                <span>{cluster.short}</span>
                                <b>{cluster.count}</b>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {/* Live Category Showcase & Department Sub-Filter immediately below with zero dead space */}
              <section className="ev-spotlight" aria-live="polite">
                <div className="ev-spot-head">
                  <div className="ev-spot-title">
                    <h2>
                      {categoryMeta[selectedCategory]?.label || 'Events'}
                      <span>{filteredSpotlight.length}</span>
                    </h2>
                    {selectedCategory !== 'central' && activeDeptClusters.length > 0 && (
                      <div className="ev-spot-pills" role="group" aria-label="Filter spotlight by department">
                        <button
                          type="button"
                          aria-pressed={selectedDept === 'ALL'}
                          className={`ev-spot-pill ${selectedDept === 'ALL' ? 'is-active' : ''}`}
                          onClick={() => setSelectedDept('ALL')}
                        >
                          All <span>{activeList.length}</span>
                        </button>
                        {activeDeptClusters.map((c) => (
                          <button
                            key={c.label}
                            type="button"
                            aria-pressed={selectedDept === c.label}
                            className={`ev-spot-pill ${selectedDept === c.label ? 'is-active' : ''}`}
                            onClick={() => setSelectedDept(c.label)}
                          >
                            {c.short} <span>{c.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button type="button" className="ev-open-link" onClick={openFullCategoryPage}>
                    Open full {categoryMeta[selectedCategory]?.label} view →
                  </button>
                </div>

                {filteredSpotlight.length > 0 ? (
                  <div className="event-cards-grid">
                    {filteredSpotlight.map((ev, i) => (
                      <div className="event-card-item" key={`${selectedCategory}-${ev.id || ev.name}-${i}`}>
                        <EventCard event={ev} category={selectedCategory} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ae-empty">
                    <p>Events for this track will be announced soon.</p>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
      <FooterDetails />
    </>
  );
};

export default EventsLanding;
