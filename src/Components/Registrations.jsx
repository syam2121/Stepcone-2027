import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { mayBeSignedIn, clearSignedInNote } from '../session.js';
import FooterDetails from './FooterDetails.jsx';
import eventsData from '../../public/Assets/events.json';
import './Registrations.css';
import Navbar from './Navbar.jsx';

const encodePath = (path) => btoa(path);
const FORM_PATH = `/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ && --eventRegsitrationForm")}`;
const LOGIN_PATH = `/${encodePath("/stepcone_$_@&&& 530$215 && --login")}`;

const TABS = [
    ['all', 'All'], ['central', 'Central'], ['signature', 'Flagship'],
    ['frontline', 'Technical'], ['onsite', 'Non-Tech'], ['workshops', 'Workshops'],
];

// every event once, with its category
const ALL = (eventsData?.events || []).flatMap((cat) =>
    (cat.departments || []).flatMap((d) => (d.events || []).map((ev) => ({ ...ev, _cat: cat.eventType })))
);

const isClosed = (ev) => String(ev.registrationFee).toLowerCase() === 'closed';

// Registration list: pick an event, press Register. Signed-in visitors go to the form, others to sign in first.
const Registrations = () => {
    const navigate = useNavigate();
    const [signedIn, setSignedIn] = useState(false);
    const [tab, setTab] = useState('all');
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
        return ALL.filter((ev) => (tab === 'all' || ev._cat === tab)
            && (!s || `${ev.name} ${ev.dept || ''}`.toLowerCase().includes(s)));
    }, [tab, q]);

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
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events or departments" aria-label="Search events" />
                    <div className="rg-tabs" role="tablist">
                        {TABS.map(([key, label]) => (
                            <button key={key} type="button" role="tab" aria-selected={tab === key}
                                className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>{label}</button>
                        ))}
                    </div>
                </div>

                {ALL.length === 0 && <p className="rg-empty">Events will be announced soon. Please check back shortly.</p>}
                {ALL.length > 0 && shown.length === 0 && <p className="rg-empty">No events match your search.</p>}

                <ul className="rg-list">
                    {shown.map((ev) => (
                        <li key={`${ev._cat}-${ev.name}`} className="rg-row">
                            <div className="rg-info">
                                <strong>{ev.name}</strong>
                                <span>{ev.dept || 'Central'}</span>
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
