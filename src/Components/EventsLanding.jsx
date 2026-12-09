import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from './Navbar';
import './EventsPage.css';
import FooterDetails from './FooterDetails';
import eventsData from '../../public/Assets/events.json';
import AllEvents from './AllEvents.jsx';
import EventCard from './EventCard.jsx';
import { Modal } from './PopupUI.jsx';
import { EVENT_DEPARTMENT_OPTIONS, matchesDepartmentFilter } from '../departments.js';
import './AllEvents.css';

const normalizeDept = (value = '') => value.replace(/\s+/g, '').toLowerCase();

const departmentClusters = [
    {
        label: 'CSE / IT / AI&ML / AI&DS',
        keys: ['CSE/IT/AI&ML/AI&DS', 'CSE/IT/AIML/AIDS', 'CSE/IT/AIML&DS']
    },
    { label: 'ECE', keys: ['ECE'] },
    { label: 'EEE', keys: ['EEE', '(EEE)'] },
    { label: 'MECH', keys: ['MECH', 'mech'] },
    { label: 'CIVIL', keys: ['CIVIL', 'Civil', 'civil'] }
].map(cluster => ({
    ...cluster,
    normalizedKeys: cluster.keys.map(normalizeDept)
}));

const departmentalCategories = ['signature', 'frontline', 'onsite', 'workshops'];

const categoryMeta = {
    central: { label: 'Central', helper: 'Institute-wide' },
    signature: { label: 'Signature', helper: 'Flagship' },
    frontline: { label: 'Frontline', helper: 'Technical' },
    onsite: { label: 'On-site', helper: 'Non-Technical' },
    workshops: { label: 'Workshops', helper: 'Hands-on' }
};

const EventsLanding = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get('view') === 'all' ? 'all' : 'flow';
    const setView = (v) => setSearchParams(v === 'all' ? { view: 'all' } : {}, { replace: true });

    const [quickSearch, setQuickSearch] = useState('');
    const [quickDept, setQuickDept] = useState('all');
    const [modalCategory, setModalCategory] = useState(null);

    const eventsByType = useMemo(() => {
        const map = { central: [], signature: [], frontline: [], onsite: [], workshops: [] };
        (eventsData?.events || []).forEach((ec) => {
            if (map[ec.eventType]) {
                map[ec.eventType] = (ec.departments || []).flatMap((d) =>
                    (d.events || []).map((ev) => ({ ...ev, dept: ev.dept || d.dept || '' }))
                );
            }
        });
        return map;
    }, []);

    const allEventsFlat = useMemo(
        () => Object.entries(eventsByType).flatMap(([cat, list]) => list.map((ev) => ({ ev, cat }))),
        [eventsByType]
    );

    const isFiltering = quickSearch.trim() !== '' || quickDept !== 'all';
    const filteredEvents = useMemo(() => {
        if (!isFiltering) return [];
        const q = quickSearch.trim().toLowerCase();
        return allEventsFlat.filter(({ ev, cat }) =>
            (!q || `${ev.name} ${ev.dept}`.toLowerCase().includes(q)) &&
            matchesDepartmentFilter(ev.dept, quickDept, cat)
        );
    }, [allEventsFlat, isFiltering, quickSearch, quickDept]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }, []);

    const getDepartmentOptions = (category) => {
        if (!category) return [];
        const eventsForCategory = eventsByType[category] || [];
        return departmentClusters.filter(cluster =>
            eventsForCategory.some(event =>
                cluster.normalizedKeys.includes(normalizeDept(event.dept))
            )
        );
    };

    const handleCentralSelect = () => {
        navigate('/events/central');
    };

    const handleDepartmentSelect = (departmentLabel, category) => {
        setModalCategory(null);
        navigate(`/events/${category}?dept=${encodeURIComponent(departmentLabel)}`);
    };

    const modalDeptOptions = getDepartmentOptions(modalCategory);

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
                        <AllEvents initialQuery={quickSearch} initialDept={quickDept} />
                    ) : (
                        <>
                            <div className="ev-quick-bar" role="search" aria-label="Quick event search and department filter">
                                <label className="ae-search">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
                                    </svg>
                                    <input
                                        type="search"
                                        value={quickSearch}
                                        onChange={(e) => setQuickSearch(e.target.value)}
                                        placeholder="Search events by name or topic..."
                                        aria-label="Search events"
                                    />
                                    {quickSearch && (
                                        <button type="button" className="ae-search-clear" onClick={() => setQuickSearch('')} aria-label="Clear search">
                                            ×
                                        </button>
                                    )}
                                </label>
                                <select
                                    className="ae-dept-select"
                                    value={quickDept}
                                    onChange={(e) => setQuickDept(e.target.value)}
                                    aria-label="Select department"
                                >
                                    {EVENT_DEPARTMENT_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            </div>

                            {isFiltering ? (
                                <div className="all-events">
                                    <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                                        <p className="ae-count m-0" role="status">
                                            {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'} found
                                        </p>
                                        <button
                                            type="button"
                                            className="ae-chip"
                                            onClick={() => { setQuickSearch(''); setQuickDept('all'); }}
                                        >
                                            Reset filters
                                        </button>
                                    </div>
                                    {filteredEvents.length === 0 ? (
                                        <div className="ae-empty">
                                            <p>No events match your current search or department selection.</p>
                                        </div>
                                    ) : (
                                        <div className="event-cards-grid">
                                            {filteredEvents.map(({ ev, cat }, i) => (
                                                <div className="event-card-item" key={`${cat}-${ev.id}-${i}`}>
                                                    <EventCard event={ev} category={cat} />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="events-flow-wrapper">
                                    <div className="flow-root-node">Events</div>
                                    <div className="flow-branches">
                                        <div className="central-branch">
                                            <button
                                                className="flow-node-button central"
                                                onClick={handleCentralSelect}
                                            >
                                                <span>{categoryMeta.central.label}</span>
                                                <small>{categoryMeta.central.helper}</small>
                                            </button>
                                        </div>

                                        <div className="departmental-branch">
                                            <div className="departmental-label flow-node-button muted">
                                                Departmental
                                            </div>
                                            <div className="departmental-chain">
                                                {departmentalCategories.map(category => {
                                                    const count = (eventsByType[category] || []).length;
                                                    return (
                                                        <div key={category} className="department-row d-flex align-items-center gap-2">
                                                            <button
                                                                className={`flow-node-button ${modalCategory === category ? 'active' : ''}`}
                                                                onClick={() => setModalCategory(category)}
                                                            >
                                                                <span>{categoryMeta[category].label}</span>
                                                                <small>{categoryMeta[category].helper} · {count} events</small>
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            <Modal
                open={Boolean(modalCategory)}
                onClose={() => setModalCategory(null)}
                title={modalCategory ? `${categoryMeta[modalCategory].label} — Select Department` : ''}
                subtitle="Choose a department to view its events"
                size="sm"
            >
                {modalDeptOptions.length === 0 ? (
                    <p className="m-0 text-secondary">Events in this category will be announced soon.</p>
                ) : (
                    <div className="department-chip-grid">
                        {modalDeptOptions.map(cluster => (
                            <button
                                key={cluster.label}
                                type="button"
                                className="department-chip"
                                onClick={() => handleDepartmentSelect(cluster.label, modalCategory)}
                            >
                                {cluster.label}
                            </button>
                        ))}
                    </div>
                )}
            </Modal>

            <FooterDetails />
        </>
    );
};

export default EventsLanding;
