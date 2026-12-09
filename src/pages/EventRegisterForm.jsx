import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar.jsx';
import './EventRegisterForm.css';
import { isEventClosed, findLiveEvent, getEventSlotInfo, getRecommendedDeptEvents } from '../utils/eventStatus.js';
import eventsData from '../../public/Assets/events.json';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';
import { PATHS } from '../utils/paths.js';

const REG_PATH = '/events?view=all';

// Indian mobile number: 10 digits starting 6-9 (a leading +91 or 0 is dropped)
const cleanPhone = (v) => {
    let d = String(v || '').replace(/\D+/g, '');
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return d;
};
const phoneOk = (v) => /^[6-9]\d{9}$/.test(cleanPhone(v));

// Simple team registration: team name, your email and phone (filled in for you) and every other member's email and phone.
const EventRegisterForm = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const contentVer = useContentVersion();
    const stateEvent = location.state?.event;
    const liveMatch = findLiveEvent(eventsData, stateEvent?.name);
    const event = liveMatch?.event || stateEvent;
    const category = liveMatch?.category || '';

    useEffect(() => { refreshContentOverrides(false); }, []);

    const max = Math.max(1, Number(event?.teamSize) || 1);
    const min = Math.min(max, Math.max(1, Number(event?.minTeamSize) || max));

    const [teamName, setTeamName] = useState('');
    const [leadEmail, setLeadEmail] = useState('');
    const [leadLocked, setLeadLocked] = useState(false);
    const [size, setSize] = useState(max);              // total people, including you
    const [members, setMembers] = useState(Array(Math.max(0, max - 1)).fill(''));
    const [leadPhone, setLeadPhone] = useState('');
    const [phones, setPhones] = useState(Array(Math.max(0, max - 1)).fill(''));
    const [agree, setAgree] = useState(false);
    const [error, setError] = useState('');

    // your own email comes from your sign-in
    useEffect(() => {
        let cancelled = false;
        axios.get('/stepcone/stepcone_backend/userdata.php')
            .then((res) => {
                const mail = res.data?.session?.myemail;
                if (!cancelled && mail) { setLeadEmail(mail); setLeadLocked(true); }
                const mob = cleanPhone(res.data?.user?.mobile || res.data?.session?.mobile);
                if (!cancelled && phoneOk(mob)) setLeadPhone((p) => p || mob);
            })
            .catch(() => { /* the field stays editable */ });
        return () => { cancelled = true; };
    }, []);

    if (!event) {
        return (
            <>
                <Navbar />
                <main className="rf-page"><div className="rf-card">
                    <h1>Pick an event first</h1>
                    <p className="rf-sub">Choose the event you want to join, then press Register.</p>
                    <Link className="rf-btn" to={REG_PATH}>Go to events</Link>
                </div></main>
            </>
        );
    }

    const slotInfo = getEventSlotInfo(event, category);
    if (slotInfo.closed || slotInfo.full) {
        const recs = getRecommendedDeptEvents(eventsData, event, 4);
        return (
            <>
                <Navbar />
                <main className="rf-page"><div className="rf-card">
                    <h1>{slotInfo.full ? 'Event slots are full' : 'Registrations closed'}</h1>
                    <p className="rf-sub">
                        {slotInfo.full
                            ? `All ${slotInfo.target} team slots for ${event.name} have been filled.`
                            : `Registrations for ${event.name} are currently closed.`}
                        {recs.length > 0 ? ` Consider these open events in ${event.dept || 'the same department'} with fewer registrations:` : ''}
                    </p>
                    {recs.length > 0 && (
                        <div style={{ display: 'grid', gap: 10, margin: '14px 0' }}>
                            {recs.map((rec) => (
                                <div key={rec.event.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(15,23,42,.12)' }}>
                                    <div>
                                        <strong>{rec.event.name}</strong>
                                        <div style={{ fontSize: '.84rem', opacity: .8 }}>
                                            ₹{rec.event.registrationFee ?? 0} · {rec.slots.filled} team{rec.slots.filled === 1 ? '' : 's'} registered
                                            {rec.slots.target > 0 ? ` (${rec.slots.remaining} left)` : ''}
                                        </div>
                                    </div>
                                    <button type="button" className="rf-btn" style={{ width: 'auto', padding: '7px 14px', margin: 0 }}
                                        onClick={() => navigate(PATHS.eventDetails, { state: { event: rec.event, fromCategory: rec.category, fromDepartment: rec.dept } })}>
                                        View Event
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                    <Link className="rf-btn" to={REG_PATH}>Browse all events</Link>
                </div></main>
            </>
        );
    }

    const fee = isEventClosed(event, category) ? null : event.registrationFee;
    const people = Math.min(max, Math.max(min, size));
    const shownMembers = members.slice(0, people - 1);
    const shownPhones = phones.slice(0, people - 1);

    const setMember = (i, v) => setMembers((m) => m.map((x, k) => (k === i ? v : x)));
    const setPhone = (i, v) => setPhones((m) => m.map((x, k) => (k === i ? v : x)));

    const submit = (e) => {
        e.preventDefault();
        setError('');
        const all = [leadEmail.trim().toLowerCase(), ...shownMembers.map((m) => m.trim().toLowerCase())];
        if (new Set(all).size !== all.length) { setError('Each person needs a different email address.'); return; }
        const allPhones = [leadPhone, ...shownPhones];
        const badAt = allPhones.findIndex((p) => !phoneOk(p));
        if (badAt !== -1) {
            setError(`Please enter a valid 10-digit mobile number for ${badAt === 0 ? 'yourself' : `member ${badAt}`}.`);
            return;
        }
        if (!agree) { setError('Please tick the box to continue.'); return; }
        const formDataValue = {
            email: leadEmail.trim(), teamName: teamName.trim(), teamLead: leadEmail.trim(),
            members: shownMembers.map((m) => m.trim()),
            phones: allPhones.map(cleanPhone),                    // same order as [teamLead, ...members]
            eventName: event.name, teamSize: event.teamSize, amount: event.registrationFee,
        };
        // kept for this tab, so refreshing the checkout page does not lose the registration
        try { sessionStorage.setItem('sc-checkout', JSON.stringify(formDataValue)); } catch { /* private mode: a refresh will just ask again */ }
        navigate('/checkout', { state: { formDataValue } });
    };

    return (
        <>
            <Navbar />
            <main className="rf-page">
                <form className="rf-card" onSubmit={submit}>
                    <p className="rf-eyebrow">Registration</p>
                    <h1>{event.name}</h1>
                    <p className="rf-sub">
                        {fee !== null ? <>Fee ₹{fee}{event.feeUnit ? ` ${event.feeUnit}` : ''}</> : 'Registration closed'}
                        {' · '}{min === max ? (max === 1 ? 'Individual' : `Team of ${max}`) : `Team of ${min} to ${max}`}
                    </p>

                    <label htmlFor="rf-team">{max === 1 ? 'Your name or team name' : 'Team name'}</label>
                    <input id="rf-team" required maxLength={60} value={teamName} onChange={(e) => setTeamName(e.target.value)} autoComplete="off" />

                    <label htmlFor="rf-lead">Your email</label>
                    <input id="rf-lead" type="email" required value={leadEmail} readOnly={leadLocked}
                        onChange={(e) => setLeadEmail(e.target.value)} />

                    <label htmlFor="rf-lead-ph">Your mobile number</label>
                    <input id="rf-lead-ph" type="tel" inputMode="numeric" autoComplete="tel" required maxLength={16}
                        placeholder="10-digit mobile number" value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} />

                    {min < max && (
                        <>
                            <label htmlFor="rf-size">People in your team (including you)</label>
                            <select id="rf-size" value={people} onChange={(e) => setSize(Number(e.target.value))}>
                                {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </>
                    )}

                    {shownMembers.map((m, i) => (
                        <div key={i} className="rf-field rf-member">
                            <label htmlFor={`rf-m${i}`}>Member {i + 1} email</label>
                            <input id={`rf-m${i}`} type="email" required value={m} onChange={(e) => setMember(i, e.target.value)} />
                            <label htmlFor={`rf-p${i}`}>Member {i + 1} mobile number</label>
                            <input id={`rf-p${i}`} type="tel" inputMode="numeric" autoComplete="off" required maxLength={16}
                                placeholder="10-digit mobile number" value={shownPhones[i] || ''} onChange={(e) => setPhone(i, e.target.value)} />
                        </div>
                    ))}
                    {max > 1 && <p className="rf-note">Every member must already have a STEPCONE account.</p>}

                    <label className="rf-check">
                        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                        <span>
                            I have read the{' '}
                            <a href={`/stepcone/Assets/events_info${event.ruleBook}`} target="_blank" rel="noopener noreferrer">event rule book</a>
                            {' '}and the{' '}
                            <Link to="/termsconditions" target="_blank" rel="noopener noreferrer">terms and conditions</Link>.
                        </span>
                    </label>

                    {error && <p className="rf-error" role="alert">{error}</p>}
                    <button type="submit" className="rf-btn" disabled={fee === null}>Continue to payment</button>
                    <Link className="rf-back" to={REG_PATH}>← Back to events</Link>
                </form>
            </main>
        </>
    );
};

export default EventRegisterForm;
