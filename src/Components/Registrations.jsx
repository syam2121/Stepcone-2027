import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { mayBeSignedIn, clearSignedInNote } from '../session.js';
import { EVENT_DEPARTMENT_OPTIONS, matchesDepartmentFilter } from '../departments.js';
import FooterDetails from './FooterDetails.jsx';
import eventsData from '../../public/Assets/events.json';
import './Registrations.css';
import Navbar from './Navbar.jsx';
import { isEventRegistrationOpen } from '../registrationStatus.js';

const encodePath = (path) => btoa(path);
const FORM_PATH = `/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ && --eventRegsitrationForm")}`;
const LOGIN_PATH = `/${encodePath("/stepcone_$_@&&& 530$215 && --login")}`;

const TABS = [
    ['all', 'All'], ['central', 'Central'], ['signature', 'Flagship'],
    ['frontline', 'Technical'], ['onsite', 'Non-Tech'], ['workshops', 'Workshops'],
];

// every event once, with its category
const ALL = (eventsData?.events || []).flatMap((cat) =>
    (cat.departments || []).flatMap((d) => (d.events || []).map((ev) => ({ ...ev, _cat: cat.eventType, _dept: ev.dept || d.dept || '' })))
);

const isClosed = (ev) => !isEventRegistrationOpen(ev, ev._cat);

// Registration list: pick an event, press Register. Signed-in visitors go to the form, others to sign in first.
const Registrations = () => {
    const navigate = useNavigate();
    const [signedIn, setSignedIn] = useState(false);
    const [tab, setTab] = useState('all');
    const [dept, setDept] = useState('all');
    const [q, setQ] = useState('');

    useEffect(() => {
        window.scrollTo({ top: 0 });
        if (!mayBeSignedIn()) return undefined;
        let cancelled = false;
        axios.get('/stepcone/stepcone_backend/isloggedin.php')
            .then((res) => {
                if (cancelled || !res.data) return;
                setSignedIn(res.data.isLoggedIn === '1');
                if (res.data.isLoggedIn === '0') clearSignedInNote();
            })
            .catch(() => { /* stay signed out in the page */ });
        return () => { cancelled = true; };
    }, []);

    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        return ALL.filter((ev) =>
            (tab === 'all' || ev._cat === tab) &&
            matchesDepartmentFilter(ev._dept, dept, ev._cat) &&
            (!s || `${ev.name} ${ev._dept}`.toLowerCase().includes(s))
        );
    }, [tab, dept, q]);

    const register = (ev) => {
        if (signedIn) {
            navigate(FORM_PATH, { state: { event: ev } });
        } else {
            navigate(LOGIN_PATH, { state: { event: ev, redirectTo: FORM_PATH, redirectState: { event: ev } } });
        }
    };

    return (
        <>
            <Navbar />
            <main className="rg-page">
                <h1>Register for an event</h1>
                <p className="rg-hint">
                    {signedIn ? 'Choose an event and press Register.' : 'Choose an event and press Register. You will be asked to sign in first.'}
                </p>

                <div className="rg-tools">
                    <div className="rg-filter-row">
                        <label className="rg-search-box">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
                            </svg>
                            <input
                                type="search"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="Search events..."
                                aria-label="Search events"
                            />
                            {q && (
                                <button type="button" className="rg-clear-btn" onClick={() => setQ('')} aria-label="Clear search">
                                    ×
                                </button>
                            )}
                        </label>
                        <select
                            className="rg-dept-select"
                            value={dept}
                            onChange={(e) => setDept(e.target.value)}
                            aria-label="Filter by department"
                        >
                            {EVENT_DEPARTMENT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>
                    </div>
                    <div className="rg-tabs" role="tablist">
                        {TABS.map(([key, label]) => (
                            <button key={key} type="button" role="tab" aria-selected={tab === key}
                                className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>{label}</button>
                        ))}
                    </div>
                </div>

                {ALL.length === 0 && <p className="rg-empty">Events will be announced soon. Please check back shortly.</p>}
                {ALL.length > 0 && shown.length === 0 && <p className="rg-empty">No events match your search or department filter.</p>}

                <ul className="rg-list">
                    {shown.map((ev) => (
                        <li key={`${ev._cat}-${ev.name}`} className="rg-row">
                            <div className="rg-info">
                                <strong>{ev.name}</strong>
                                <span>{ev._dept || 'Central'}</span>
                            </div>
                            <div className="rg-fee">
                                {isClosed(ev) ? <em>Closed</em> : <>₹{ev.registrationFee}{ev.feeUnit ? <small> {ev.feeUnit}</small> : null}</>}
                            </div>
                            {isClosed(ev)
                                ? <button type="button" className="rg-btn" disabled>Closed</button>
                                : <button type="button" className="rg-btn" onClick={() => register(ev)}>Register</button>}
                        </li>
                    ))}
                </ul>
            </main>
            <FooterDetails />
        </>
    );
};

export default Registrations;
