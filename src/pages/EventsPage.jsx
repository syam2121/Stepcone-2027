import React, { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/Navbar';
import './EventsPage.css';

import FooterDetails from '../components/FooterDetails';
import eventsData from '../../public/Assets/events.json';
import SpecificEventPage from './SpecificEventPage';
import { useLocation, useParams } from 'react-router-dom';
import { APP_BASE } from '../utils/paths.js';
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
    onsite: { label: 'On-site', helper: 'On-ground' },
    workshops: { label: 'Workshops', helper: 'Hands-on' }
};

const EventsPage = () => {
    const location = useLocation();
    const { category: categoryParam } = useParams();
    const contentVer = useContentVersion();
    useEffect(() => { refreshContentOverrides(false); }, []);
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

    const availableCategories = ['central', ...departmentalCategories];
    const [selectedCategory, setSelectedCategory] = useState('central');
    const [selectedDepartment, setSelectedDepartment] = useState(null);
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        if (categoryParam && availableCategories.includes(categoryParam)) {
            setSelectedCategory(categoryParam);
        } else {
            setSelectedCategory('central');
        }
    }, [categoryParam]);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const deptParam = params.get('dept');
        setSelectedDepartment(deptParam);
    }, [location.search]);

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

    const activeEvents = useMemo(() => {
        if (selectedCategory === 'central') {
            return eventsByType.central;
        }

        if (!selectedDepartment) {
            return [];
        }

        const cluster = departmentClusters.find(group => group.label === selectedDepartment);
        if (!cluster) {
            return [];
        }

        return (eventsByType[selectedCategory] || []).filter(event =>
            cluster.normalizedKeys.includes(normalizeDept(event.dept))
        );
    }, [selectedCategory, selectedDepartment, eventsByType]);

    const activeHeading = selectedCategory === 'central'
        ? 'Central Events'
        : selectedDepartment
            ? `${selectedDepartment} • ${categoryMeta[selectedCategory].label}`
            : `${categoryMeta[selectedCategory].label} Events`;

    return (
        <>
            <Navbar />
            <div className="events-page">
                <div className="events-page-content">
                    <div className="events-data d-flex flex-column flex-wrap justify-content-center align-items-center">
                        <div className="w-100 d-flex justify-content-start mb-3 px-3">
                            <a href={`${APP_BASE}events`} className="btn btn-outline-light">
                                ← Back to Events
                            </a>
                        </div>
                        <SpecificEventPage
                            eventType={activeHeading}
                            specificEventsProp={activeEvents}
                            activeCategory={selectedCategory}
                            activeDepartment={selectedDepartment}
                        />
                    </div>

                    <div className="pt-5 event-footer-div"></div>
                </div>
            </div>
            <FooterDetails />
        </>
    );
};

export default EventsPage;
