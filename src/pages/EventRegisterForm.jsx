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
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

// Simple, constraint-aware team registration form.
const EventRegisterForm = () => {
    const location = useLocation();
    const navigate = useNavigate();
    useContentVersion();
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

    // Pre-fill signed-in student email & mobile from active session
    useEffect(() => {
        let cancelled = false;
        axios.get('/stepcone/stepcone_backend/userdata.php')
            .then((res) => {
                const mail = res.data?.session?.myemail;
                if (!cancelled && mail) { setLeadEmail(mail); setLeadLocked(true); }
                const mob = cleanPhone(res.data?.user?.mobile || res.data?.session?.mobile);
                if (!cancelled && phoneOk(mob)) setLeadPhone((p) => p || mob);
            })
            .catch(() => { /* field stays editable if not logged in */ });
        return () => { cancelled = true; };
    }, []);

    if (!event) {
        return (
            <>
                <Navbar />
                <main className="rf-page"><div className="rf-card">
                    <p className="rf-eyebrow">Registration</p>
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
                    <p className="rf-eyebrow">Registration</p>
                    <h1>{slotInfo.full ? 'Event slots are full' : 'Registrations closed'}</h1>
                    <p className="rf-sub">
                        {slotInfo.full
                            ? `All ${slotInfo.target} team slots for ${event.name} have been filled.`
                            : `Registrations for ${event.name} are currently closed.`}
                        {recs.length > 0 ? ` Consider these open events in ${event.dept || 'the same department'} with lower registrations:` : ''}
                    </p>
                    {recs.length > 0 && (
                        <div className="rf-recs">
                            {recs.map((rec) => (
                                <div key={rec.event.name} className="rf-rec-item">
                                    <div>
                                        <strong>{rec.event.name}</strong>
                                        <div className="rf-rec-meta">
                                            ₹{rec.event.registrationFee ?? 0} · {rec.slots.filled} team{rec.slots.filled === 1 ? '' : 's'} registered
                                            {rec.slots.target > 0 ? ` (${rec.slots.remaining} left)` : ''}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        className="rf-rec-btn"
                                        onClick={() => navigate(PATHS.eventDetails, { state: { event: rec.event, fromCategory: rec.category, fromDepartment: rec.dept } })}
                                    >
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

    const setMember = (i, v) => {
        if (error) setError('');
        setMembers((m) => m.map((x, k) => (k === i ? v : x)));
    };
    const setPhone = (i, v) => {
        if (error) setError('');
        setPhones((m) => m.map((x, k) => (k === i ? v : x)));
    };

    const submit = (e) => {
        e.preventDefault();
        setError('');

        if (!teamName.trim()) {
            setError(max === 1 ? 'Please enter your name or team name.' : 'Please enter your team name.');
            return;
        }
        if (!emailOk(leadEmail)) {
            setError('Please enter a valid STEPCONE registered email for yourself.');
            return;
        }
        for (let i = 0; i < shownMembers.length; i += 1) {
            if (!emailOk(shownMembers[i])) {
                setError(`Please enter a valid registered email for Member ${i + 1}.`);
                return;
            }
        }
        const all = [leadEmail.trim().toLowerCase(), ...shownMembers.map((m) => m.trim().toLowerCase())];
        if (new Set(all).size !== all.length) {
            setError('Each team member needs a different registered email address.');
            return;
        }
        const allPhones = [leadPhone, ...shownPhones];
        const badAt = allPhones.findIndex((p) => !phoneOk(p));
        if (badAt !== -1) {
            setError(`Please enter a valid 10-digit Indian mobile number for ${badAt === 0 ? 'yourself' : `Member ${badAt}`}.`);
            return;
        }
        if (!agree) {
            setError('Please accept the event rule book and terms to continue.');
            return;
        }

        const formDataValue = {
            email: leadEmail.trim(),
            teamName: teamName.trim(),
            teamLead: leadEmail.trim(),
            members: shownMembers.map((m) => m.trim()),
            phones: allPhones.map(cleanPhone),
            eventName: event.name,
            teamSize: people,
            amount: event.registrationFee,
        };
        try { sessionStorage.setItem('sc-checkout', JSON.stringify(formDataValue)); } catch { /* private mode */ }
        navigate('/checkout', { state: { formDataValue } });
    };

    const teamRuleText = min === max
        ? (max === 1 ? 'Individual (1)' : `Exact team of ${max}`)
        : `${min}–${max} members`;

    return (
        <>
            <Navbar />
            <main className="rf-page">
                <form className="rf-card" onSubmit={submit} noValidate>
                    <div className="rf-head">
                        <p className="rf-eyebrow">Event Registration{event.dept ? ` · ${event.dept}` : ''}</p>
                        <h1>{event.name}</h1>
                    </div>

                    <div className="rf-specs" aria-label="Registration constraints">
                        <div className="rf-spec">
                            <span>Fee</span>
                            <strong>{fee !== null ? `₹${fee}` : 'Closed'}</strong>
                            {event.feeUnit && <small>{event.feeUnit}</small>}
                        </div>
                        <div className="rf-spec">
                            <span>Team Size</span>
                            <strong>{teamRuleText}</strong>
                            <small>{max > 1 ? 'Per team' : 'Solo entry'}</small>
                        </div>
                        <div className="rf-spec">
                            <span>Availability</span>
                            <strong>{slotInfo.target > 0 ? `${slotInfo.remaining}/${slotInfo.target} left` : 'Open'}</strong>
                            <small>{slotInfo.filled} team{slotInfo.filled === 1 ? '' : 's'} joined</small>
                        </div>
                    </div>

                    {max > 1 ? (
                        <div className="rf-callout rf-callout--jntu" role="note">
                            <strong>Team Profile Sync — Use Friends&apos; JNTU Mails</strong>
                            <p>
                                Enter each teammate&apos;s GMRIT JNTU mail (<code>jntu_no@gmrit.edu.in</code>) or their registered STEPCONE account email.
                                Only listed emails will see this registration, payment status, and WhatsApp group link in their Student Profile.
                            </p>
                        </div>
                    ) : (
                        <div className="rf-callout" role="note">
                            <strong>Account Check</strong>
                            <p>
                                Use your registered STEPCONE email (GMRIT JNTU mail for GMRIT students). External students need General Registration (min ₹500).
                            </p>
                        </div>
                    )}

                    <ul className="rf-rules-list" aria-label="Key requirements">
                        <li>Every member must already have an active STEPCONE 2027 account.</li>
                        <li>Duplicate emails are blocked; each member needs a valid 10-digit mobile number.</li>
                        {event.teamSize > 1 && <li>External participants must complete the ₹500+ General Pass before joining a team.</li>}
                    </ul>

                    {!leadLocked && (
                        <p className="rf-signin-hint">
                            Not signed in yet? <Link to={PATHS.login} state={{ redirectTo: PATHS.eventForm, redirectState: { event } }}>Sign in first</Link> to auto-fill your details.
                        </p>
                    )}

                    <label htmlFor="rf-team">{max === 1 ? 'Your name or participant tag' : 'Team name'}</label>
                    <input
                        id="rf-team"
                        required
                        maxLength={60}
                        placeholder={max === 1 ? 'e.g. Karthikeya Rao' : 'e.g. Circuit Breakers'}
                        value={teamName}
                        onChange={(e) => { if (error) setError(''); setTeamName(e.target.value); }}
                        autoComplete="off"
                    />

                    <div className="rf-member rf-member--lead">
                        <div className="rf-member-head">
                            <span>{max > 1 ? 'Team Lead (You)' : 'Participant'}</span>
                            {leadLocked && <span className="rf-badge">Signed-in account</span>}
                        </div>
                        <label htmlFor="rf-lead">Registered STEPCONE / JNTU email</label>
                        <input
                            id="rf-lead"
                            type="email"
                            required
                            value={leadEmail}
                            readOnly={leadLocked}
                            placeholder="e.g. 24341a0501@gmrit.edu.in"
                            onChange={(e) => { if (error) setError(''); setLeadEmail(e.target.value); }}
                        />

                        <label htmlFor="rf-lead-ph">Your 10-digit mobile number</label>
                        <input
                            id="rf-lead-ph"
                            type="tel"
                            inputMode="numeric"
                            autoComplete="tel"
                            required
                            maxLength={16}
                            placeholder="10-digit mobile number"
                            value={leadPhone}
                            onChange={(e) => { if (error) setError(''); setLeadPhone(e.target.value); }}
                        />
                    </div>

                    {min < max && (
                        <>
                            <label htmlFor="rf-size">People in your team (including you)</label>
                            <select id="rf-size" value={people} onChange={(e) => setSize(Number(e.target.value))}>
                                {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                                    <option key={n} value={n}>{n} member{n === 1 ? '' : 's'}</option>
                                ))}
                            </select>
                        </>
                    )}

                    {shownMembers.map((m, i) => (
                        <div key={i} className="rf-member">
                            <div className="rf-member-head">
                                <span>Teammate {i + 2}</span>
                                <span className="rf-member-tip">Reflects on their Profile</span>
                            </div>
                            <label htmlFor={`rf-m${i}`}>Friend&apos;s GMRIT JNTU mail (or registered email)</label>
                            <input
                                id={`rf-m${i}`}
                                type="email"
                                required
                                placeholder="e.g. 24341a0502@gmrit.edu.in"
                                value={m}
                                onChange={(e) => setMember(i, e.target.value)}
                            />
                            <label htmlFor={`rf-p${i}`}>Teammate {i + 2} mobile number</label>
                            <input
                                id={`rf-p${i}`}
                                type="tel"
                                inputMode="numeric"
                                autoComplete="off"
                                required
                                maxLength={16}
                                placeholder="10-digit mobile number"
                                value={shownPhones[i] || ''}
                                onChange={(e) => setPhone(i, e.target.value)}
                            />
                        </div>
                    ))}

                    <label className="rf-check">
                        <input type="checkbox" checked={agree} onChange={(e) => { if (error) setError(''); setAgree(e.target.checked); }} />
                        <span>
                            I have read the{' '}
                            {event.ruleBook ? (
                                <a href={`/stepcone/Assets/events_info${event.ruleBook}`} target="_blank" rel="noopener noreferrer">event rule book</a>
                            ) : (
                                <span>event guidelines</span>
                            )}
                            {' '}and agree to the{' '}
                            <Link to="/termsconditions" target="_blank" rel="noopener noreferrer">terms and conditions</Link>.
                        </span>
                    </label>

                    {error && <p className="rf-error" role="alert">{error}</p>}
                    <button type="submit" className="rf-btn" disabled={fee === null}>
                        {fee !== null ? `Review & pay ₹${fee}` : 'Registration closed'}
                    </button>
                    <Link className="rf-back" to={REG_PATH}>← Back to events</Link>
                </form>
            </main>
        </>
    );
};

export default EventRegisterForm;
