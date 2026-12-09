import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import './EventsPage.css';
import FooterDetails from '../components/FooterDetails';
import eventsData from '../../public/Assets/events.json';
import AllEvents from './AllEvents.jsx';
import './AllEvents.css';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';
import { PATHS } from '../utils/paths.js';

const normalizeDept = (value = '') => value.replace(/\s+/g, '').toLowerCase();

const departmentClusters = [
    {
        label: 'CSE / IT / AI&ML / AI&DS',
        keys: ['CSE/IT/AI&ML/AI&DS', 'CSE/IT/AIML/AIDS', 'CSE/IT/AIML&DS']
    },
    {
        label: 'ECE',
        keys: ['ECE']
    },
    {
        label: 'EEE',
        keys: ['EEE', '(EEE)']
    },
    {
        label: 'MECH',
        keys: ['MECH', 'mech']
    },
    {
        label: 'CIVIL',
        keys: ['CIVIL', 'Civil', 'civil']
    }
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

const categoryDescriptions = {
    signature: 'Signature events are the flagship attractions of STEPCONE, showcasing the fest’s most prestigious and high-impact competitions.',
    frontline: 'Frontline events are core technical competitions designed to test participants’ engineering skills, problem-solving abilities, and technical knowledge.',
    onsite: 'On-site events are non-technical activities that bring fun, creativity, and engagement to the fest.',
    workshops: 'Workshops consist of explainer sessions and hands-on learning tools guided by experts.'
};

const EventsLanding = () => {
    const navigate = useNavigate();
    const contentVer = useContentVersion();
    useEffect(() => { refreshContentOverrides(false); }, []);
    // ?view=all shows every event at once instead of the category flow
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get('view') === 'all' ? 'all' : 'flow';
    const setView = (v) => setSearchParams(v === 'all' ? { view: 'all' } : {}, { replace: true });

    const centralEvents = eventsData.events
        .filter(eventCategory => eventCategory.eventType === "central")
        .flatMap(eventCategory =>
            eventCategory.departments.flatMap(department => department.events)
        );
    const signatureEvents = eventsData.events
        .filter(eventCategory => eventCategory.eventType === "signature")
        .flatMap(eventCategory =>
            eventCategory.departments.flatMap(department => department.events)
        );
    const frontlineEvents = eventsData.events
        .filter(eventCategory => eventCategory.eventType === "frontline")
        .flatMap(eventCategory =>
            eventCategory.departments.flatMap(department => department.events)
        );
    const workshops = eventsData.events
        .filter(eventCategory => eventCategory.eventType === "workshops")
        .flatMap(eventCategory =>
            eventCategory.departments.flatMap(department => department.events)
        );
    const onsiteEvents = eventsData.events
        .filter(eventCategory => eventCategory.eventType === "onsite")
        .flatMap(eventCategory =>
            eventCategory.departments.flatMap(department => department.events)
        );

    const eventsByType = useMemo(() => ({
        central: centralEvents,
        signature: signatureEvents,
        frontline: frontlineEvents,
        onsite: onsiteEvents,
        workshops
    }), [centralEvents, signatureEvents, frontlineEvents, onsiteEvents, workshops, contentVer]);

    const [selectedCategory, setSelectedCategory] = useState('signature');
    const [hoveredCategory, setHoveredCategory] = useState(null);
    const [isMobile, setIsMobile] = useState(false);
    const hoverTimeoutRef = useRef(null);

    useEffect(() => {
        window.scrollTo({
            top: 0,
            behavior: 'instant'
        });
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(max-width: 768px)');
        const handleChange = event => setIsMobile(event.matches);
        setIsMobile(mq.matches);
        mq.addEventListener('change', handleChange);
        return () => mq.removeEventListener('change', handleChange);
    }, []);

    useEffect(() => {
        if (!isMobile && departmentalCategories.includes(selectedCategory)) {
            setHoveredCategory(selectedCategory);
        } else if (!isMobile) {
            setHoveredCategory(null);
        }
    }, [selectedCategory, isMobile]);

    const currentDeptCategory = useMemo(() => {
        if (!isMobile && hoveredCategory && departmentalCategories.includes(hoveredCategory)) {
            return hoveredCategory;
        }
        return departmentalCategories.includes(selectedCategory) ? selectedCategory : 'signature';
    }, [isMobile, hoveredCategory, selectedCategory]);

    const getDepartmentOptions = (category) => {
        if (!category) return [];
        const eventsForCategory = eventsByType[category] || [];
        return departmentClusters
            .map(cluster => ({
                ...cluster,
                count: eventsForCategory.filter(event =>
                    cluster.normalizedKeys.includes(normalizeDept(event.dept))
                ).length,
            }))
            .filter(cluster => cluster.count > 0);
    };

    const departmentOptions = getDepartmentOptions(currentDeptCategory);

    const handleCentralSelect = () => {
        navigate('/events/central');
    };

    const handleCentralEventOpen = (ev) => {
        navigate(PATHS.eventDetails, {
            state: { event: ev, fromCategory: 'central', fromDepartment: ev.dept || 'Central' },
        });
    };

    const handleCategoryClick = (category) => {
        setSelectedCategory(category);
        if (!isMobile) setHoveredCategory(category);
    };

    const handleDepartmentSelect = (departmentLabel, category) => {
        navigate(`/events/${category}?dept=${encodeURIComponent(departmentLabel)}`);
    };

    const handleCategoryHover = (category) => {
        if (isMobile) return;
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
            hoverTimeoutRef.current = null;
        }
        setHoveredCategory(category);
    };

    const resetHover = () => {
        if (isMobile) return;
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
        }
        hoverTimeoutRef.current = setTimeout(() => {
            setHoveredCategory(null);
            hoverTimeoutRef.current = null;
        }, 160);
    };

    const activeColIndex = Math.max(0, departmentalCategories.indexOf(currentDeptCategory));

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

                    {view === 'all' ? <AllEvents /> : (<>
                    <div className="events-flow-wrapper">
                        <div className="flow-root-node">Events</div>
                        <div className="flow-tree-connectors" aria-hidden="true">
                            <svg viewBox="0 0 1000 44" preserveAspectRatio="none">
                                <path className="flow-path" d="M500 0 L500 18 Q500 26 488 26 L147 26 Q135 26 135 34 L135 44" />
                                <path className="flow-path flow-path--r" d="M500 0 L500 18 Q500 26 512 26 L628 26 Q640 26 640 34 L640 44" />
                                <path className="flow-pulse" d="M500 0 L500 18 Q500 26 488 26 L147 26 Q135 26 135 34 L135 44" />
                                <path className="flow-pulse flow-pulse--r" d="M500 0 L500 18 Q500 26 512 26 L628 26 Q640 26 640 34 L640 44" />
                            </svg>
                        </div>
                        <div className="flow-branches flow-branches--split">
                            <div className="central-branch">
                                <button
                                    type="button"
                                    className="flow-node-button central"
                                    onClick={handleCentralSelect}
                                >
                                    <span>{categoryMeta.central.label}</span>
                                    <small>{categoryMeta.central.helper} · {centralEvents.length} events</small>
                                </button>

                                <div className="central-stem" aria-hidden="true" />

                                <div className="central-flow-list">
                                    <p className="hover-dept-title">Central Events</p>
                                    {centralEvents.length > 0 ? (
                                        <div className="central-leaf-list">
                                            {centralEvents.map((ev, ci) => (
                                                <button
                                                    key={ev.id || ev.name}
                                                    type="button"
                                                    className="dept-leaf-node central-leaf-node"
                                                    style={{ '--ci': ci }}
                                                    onClick={() => handleCentralEventOpen(ev)}
                                                >
                                                    <span className="dept-leaf-name">{ev.name}</span>
                                                    <span className="dept-leaf-count">
                                                        {ev.registrationClosed || String(ev.registrationFee || '').toLowerCase() === 'closed'
                                                            ? 'Closed'
                                                            : ev.registrationFee ? `₹${ev.registrationFee}` : 'Open'}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="central-empty-note">Institute-wide events will appear here when scheduled.</p>
                                    )}
                                    <button type="button" className="dept-all-cat-btn central-open-all" onClick={handleCentralSelect}>
                                        View Central page →
                                    </button>
                                </div>
                            </div>

                            <div className="departmental-branch" onMouseLeave={resetHover}>
                                <div className="flow-node-button central dept-branch-head" aria-label="Departmental events flowchart">
                                    <span>Departmental</span>
                                    <small>4 categories · Browse by track &amp; branch</small>
                                </div>

                                <div className="dept-flowchart" id="dept-dropdown">
                                    {/* Level 2 SVG Flowchart Fork: Departmental -> 4 categories */}
                                    <div className="dept-fork-lines" aria-hidden="true">
                                        <svg viewBox="0 0 800 44" preserveAspectRatio="none">
                                            <path className="df-path" d="M400 0 L400 14 Q400 22 390 22 L110 22 Q100 22 100 32 L100 44" />
                                            <path className="df-path" d="M400 0 L400 14 Q400 22 390 22 L310 22 Q300 22 300 32 L300 44" />
                                            <path className="df-path" d="M400 0 L400 14 Q400 22 410 22 L490 22 Q500 22 500 32 L500 44" />
                                            <path className="df-path" d="M400 0 L400 14 Q400 22 410 22 L690 22 Q700 22 700 32 L700 44" />
                                            <path className="df-pulse" d="M400 0 L400 14 Q400 22 390 22 L110 22 Q100 22 100 32 L100 44" />
                                            <path className="df-pulse df-pulse--d1" d="M400 0 L400 14 Q400 22 390 22 L310 22 Q300 22 300 32 L300 44" />
                                            <path className="df-pulse df-pulse--d2" d="M400 0 L400 14 Q400 22 410 22 L490 22 Q500 22 500 32 L500 44" />
                                            <path className="df-pulse df-pulse--d3" d="M400 0 L400 14 Q400 22 410 22 L690 22 Q700 22 700 32 L700 44" />
                                        </svg>
                                    </div>

                                    <div className="dept-cat-nodes">
                                        {departmentalCategories.map((category, k) => {
                                            const isActive = currentDeptCategory === category;
                                            const count = (eventsByType[category] || []).length;
                                            return (
                                                <button
                                                    key={category}
                                                    type="button"
                                                    style={{ '--k': k }}
                                                    className={`flow-node-button dept-cat-node ${isActive ? 'active hovered' : ''}`}
                                                    onMouseEnter={() => handleCategoryHover(category)}
                                                    onFocus={() => handleCategoryHover(category)}
                                                    onClick={() => handleCategoryClick(category)}
                                                >
                                                    <div className="dept-node-top">
                                                        <span>{categoryMeta[category].label}</span>
                                                        <em className="dept-node-count">{count}</em>
                                                    </div>
                                                    <small>{categoryMeta[category].helper}</small>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Level 2 -> Level 3 animated drop connector aligned to the active Category column */}
                                    <div className="dept-leaf-bridge" style={{ '--active-col': activeColIndex }} aria-hidden="true">
                                        <span className="dept-bridge-stem" />
                                        <span className="dept-bridge-bus" />
                                    </div>

                                    {/* Level 3 Flowchart Leaf Nodes: Departments inside the selected Category */}
                                    {departmentOptions.length > 0 && (
                                        <div className="dept-leaf-stage" key={currentDeptCategory}>
                                            <div className="dept-leaf-head">
                                                <div>
                                                    <p className="hover-dept-title">{categoryMeta[currentDeptCategory].label} → Departments</p>
                                                    <p className="dept-leaf-desc">{categoryDescriptions[currentDeptCategory]}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="dept-all-cat-btn"
                                                    onClick={() => navigate(`/events/${currentDeptCategory}`)}
                                                >
                                                    View all {categoryMeta[currentDeptCategory].label} →
                                                </button>
                                            </div>
                                            <div className="dept-leaf-grid">
                                                {departmentOptions.map((cluster, ci) => (
                                                    <button
                                                        key={cluster.label}
                                                        type="button"
                                                        className="dept-leaf-node"
                                                        style={{ '--ci': ci }}
                                                        onClick={() => handleDepartmentSelect(cluster.label, currentDeptCategory)}
                                                    >
                                                        <span className="dept-leaf-name">{cluster.label}</span>
                                                        <span className="dept-leaf-count">{cluster.count}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                   

                    </>)}

                    <div className="pt-5 event-footer-div"></div>
                </div>
            </div>
            <FooterDetails />
        </>
    );
};

export default EventsLanding;


