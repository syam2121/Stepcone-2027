import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import './EventsPage.css';
import FooterDetails from '../components/FooterDetails';
import eventsData from '../../public/Assets/events.json';
import AllEvents from './AllEvents.jsx';
import './AllEvents.css';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';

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

    const [selectedCategory, setSelectedCategory] = useState('central');
    // "Departmental" is a dropdown: Signature, Frontline, On-site and Workshops appear when it is opened
    const [deptOpen, setDeptOpen] = useState(false);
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

    const currentDeptCategory = isMobile
        ? (departmentalCategories.includes(selectedCategory) ? selectedCategory : null)
        : (hoveredCategory || (departmentalCategories.includes(selectedCategory) ? selectedCategory : null));

    const getDepartmentOptions = (category) => {
        if (!category) return [];
        const eventsForCategory = eventsByType[category] || [];
        return departmentClusters.filter(cluster =>
            eventsForCategory.some(event =>
                cluster.normalizedKeys.includes(normalizeDept(event.dept))
            )
        );
    };

    const departmentOptions = getDepartmentOptions(currentDeptCategory);

    const handleCentralSelect = () => {
        // Central has no departmental split – go directly to list page
        navigate('/events/central');
    };

    const handleCategoryClick = (category) => {
        // On both desktop and mobile: select category first,
        // actual navigation happens when a department is chosen
        setSelectedCategory(category);
        if (!isMobile) {
            setHoveredCategory(category);
        }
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
        }, 200); // slight delay so cards don't vanish instantly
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

                    {view === 'all' ? <AllEvents /> : (<>
                    <div className="events-flow-wrapper">
                        <div className="flow-root-node">Events</div>
                        <div className="flow-tree-connectors" aria-hidden="true">
                            <svg viewBox="0 0 440 44" preserveAspectRatio="none">
                                <path className="flow-path" d="M220 0 L220 18 Q220 26 210 26 L90 26 Q80 26 80 34 L80 44" />
                                <path className="flow-path flow-path--r" d="M220 0 L220 18 Q220 26 230 26 L350 26 Q360 26 360 34 L360 44" />
                                <path className="flow-pulse" d="M220 0 L220 18 Q220 26 210 26 L90 26 Q80 26 80 34 L80 44" />
                                <path className="flow-pulse flow-pulse--r" d="M220 0 L220 18 Q220 26 230 26 L350 26 Q360 26 360 34 L360 44" />
                            </svg>
                        </div>
                        <div className="flow-branches">
                            <div className="central-branch">
                                <button
                                    className={`flow-node-button central ${selectedCategory === 'central' ? 'active' : ''}`}
                                    onClick={handleCentralSelect}
                                >
                                    <span>{categoryMeta.central.label}</span>
                                    <small>{categoryMeta.central.helper}</small>
                                </button>

                                {isMobile && currentDeptCategory && departmentOptions.length > 0 && (
                                    <div className="department-panel mobile">
                                        <p className="panel-title">
                                            {categoryMeta[currentDeptCategory].label} Events
                                        </p>
                                        <p className="mobile-dept-desc">
                                            {categoryDescriptions[currentDeptCategory]}
                                        </p>
                                        <div className="department-chip-grid">
                                            {departmentOptions.map((cluster, ci) => (
                                                <button
                                                    key={cluster.label}
                                                    className="department-chip"
                                                    style={{ '--ci': ci }}
                                                    onClick={() => handleDepartmentSelect(cluster.label, currentDeptCategory)}
                                                >
                                                    {cluster.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="departmental-branch">
                                <button
                                    type="button"
                                    className={`flow-node-button central dept-toggle ${deptOpen ? 'open' : ''}`}
                                    aria-expanded={deptOpen}
                                    aria-controls="dept-dropdown"
                                    onClick={() => setDeptOpen(o => !o)}
                                >
                                    <span>Departmental</span>
                                    <small>
                                        {deptOpen ? 'Pick a category' : '4 categories'}
                                        <svg className="dept-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                                    </small>
                                </button>
                                {deptOpen && (
                                <div className="departmental-chain dept-dropdown" id="dept-dropdown">
                                    {departmentalCategories.map((category, k) => {
                                        const inlineDeptOptions = !isMobile ? getDepartmentOptions(category) : [];
                                        const isHovered = hoveredCategory === category;
                                        return (
                                            <div
                                                key={category}
                                                className="department-row d-flex align-items-center gap-2"
                                                style={{ '--k': k }}
                                                onMouseLeave={resetHover}
                                            >
                                                <button
                                                    className={`flow-node-button ${selectedCategory === category ? 'active' : ''} ${isHovered ? 'hovered' : ''}`}
                                                    onMouseEnter={() => handleCategoryHover(category)}
                                                    onFocus={() => handleCategoryHover(category)}
                                                    onClick={() => handleCategoryClick(category)}
                                                >
                                                    <span>{categoryMeta[category].label}</span>
                                                    <small>{categoryMeta[category].helper}</small>
                                                </button>
                                                {!isMobile && isHovered && inlineDeptOptions.length > 0 && (
                                                    <>
                                                        <div
                                                            className="hover-dept-box hover-dept-box-left"
                                                            onMouseEnter={() => handleCategoryHover(category)}
                                                        >
                                                            <p className="hover-dept-title">Departments</p>
                                                            <div className="hover-dept-chip-grid">
                                                                {inlineDeptOptions.map((cluster, ci) => (
                                                                    <button
                                                                        key={cluster.label}
                                                                        className="department-chip"
                                                                        style={{ '--ci': ci }}
                                                                        onClick={() => handleDepartmentSelect(cluster.label, category)}
                                                                    >
                                                                        {cluster.label}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        <div
                                                            className="hover-dept-box hover-dept-box-right"
                                                            onMouseEnter={() => handleCategoryHover(category)}
                                                        >
                                                            <p className="hover-dept-desc">
                                                                {categoryDescriptions[category]}
                                                            </p>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                )}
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


