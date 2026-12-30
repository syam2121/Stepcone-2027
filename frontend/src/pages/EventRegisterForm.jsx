import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../Components/Navbar.jsx';
import './EventRegisterForm.css';
import { isEventClosed, findLiveEvent, getEventSlotInfo, getRecommendedDeptEvents } from '../utils/eventStatus.js';
import eventsData from '../../public/Assets/events.json';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';
import { PATHS, BASE } from '../utils/paths.js';
import { isPerPerson, teamFee } from '../utils/eventFee.js';
import { passPrices } from '../utils/passPrices.js';

const REG_PATH = '/events?view=all';

const cleanPhone = (v) => {
    let d = String(v || '').replace(/\D+/g, '');
    if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return d;
};
const phoneOk = (v) => /^[6-9]\d{9}$/.test(cleanPhone(v));
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

// Clean, compact event registration form for mobile, tablet, and desktop.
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

    const isEsports = /\besports\s+arena\b/i.test(event?.name || '');
    const [teamName, setTeamName] = useState('');
    const [esportsGame, setEsportsGame] = useState('');
    const [leadEmail, setLeadEmail] = useState('');
    const [leadLocked, setLeadLocked] = useState(false);
    const [userAff, setUserAff] = useState(''); // '0' = external, '1' = GMRIT internal
    const [size, setSize] = useState(max);
    const [members, setMembers] = useState(Array(Math.max(0, max - 1)).fill(''));
    const [leadPhone, setLeadPhone] = useState('');
    const [phones, setPhones] = useState(Array(Math.max(0, max - 1)).fill(''));
    const [agree, setAgree] = useState(false);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setSize(max);
        setMembers(Array(Math.max(0, max - 1)).fill(''));
        setPhones(Array(Math.max(0, max - 1)).fill(''));
        setEsportsGame('');
        setError('');
    }, [event?.name, max, min]);

    useEffect(() => {
        let cancelled = false;
        axios.get(`${BASE}stepcone_backend/userdata.php`)
            .then((res) => {
                const mail = res.data?.session?.myemail;
                if (!cancelled && mail) { setLeadEmail(mail); setLeadLocked(true); }
                const aff = String(res.data?.user?.affiliated ?? res.data?.session?.aff ?? '');
                if (!cancelled && (aff === '0' || aff === '1')) setUserAff(aff);
                const mob = cleanPhone(res.data?.user?.mobile || res.data?.session?.mobile);
                if (!cancelled && phoneOk(mob)) setLeadPhone((p) => p || mob);
            })
            .catch(() => { /* keep editable if not logged in */ });
        return () => { cancelled = true; };
    }, []);

    if (!event) {
        return (
            <>
                <Navbar />
                <main className="rf-page"><div className="rf-card rf-card--sm">
                    <p className="rf-eyebrow">Registration</p>
                    <h1>Pick an event first</h1>
                    <p className="rf-sub">Choose an event you want to join, then tap Register.</p>
                    <Link className="rf-btn" to={REG_PATH}>Browse events</Link>
                </div></main>
            </>
        );
    }

    const slotInfo = getEventSlotInfo(event, category);
    const isWorkshop = String(category || '').toLowerCase() === 'workshops';
    const externalWorkshopOpen = isWorkshop && slotInfo.full && !slotInfo.closed && userAff !== '1';
    if (slotInfo.closed || (slotInfo.full && !externalWorkshopOpen)) {
        const recs = getRecommendedDeptEvents(eventsData, event, 4);
        return (
            <>
                <Navbar />
                <main className="rf-page"><div className="rf-card rf-card--sm">
                    <p className="rf-eyebrow">Registration</p>
                    <h1>Registrations closed</h1>
                    <p className="rf-sub">
                        Registrations for {event.name} are closed.
                        {recs.length > 0 ? ` Open ${event.dept || 'department'} events you can join:` : ''}
                    </p>
                    {recs.length > 0 && (
                        <div className="rf-recs">
                            {recs.map((rec) => (
                                <div key={rec.event.name} className="rf-rec-item">
                                    <div>
                                        <strong>{rec.event.name}</strong>
                                        <div className="rf-rec-meta">
                                            Fee ₹{rec.event.registrationFee ?? 0}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        className="rf-rec-btn"
                                        onClick={() => navigate(PATHS.eventDetails, { state: { event: rec.event, fromCategory: rec.category, fromDepartment: rec.dept } })}
                                    >
                                        View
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
    const shownMembers = Array.from({ length: Math.max(0, people - 1) }, (_, idx) => members[idx] || '');
    const shownPhones = Array.from({ length: Math.max(0, people - 1) }, (_, idx) => phones[idx] || '');

    const setMember = (i, v) => {
        if (error) setError('');
        setMembers((prev) => {
            const next = Array.from({ length: Math.max(prev.length, people - 1) }, (_, idx) => prev[idx] || '');
            next[i] = v;
            return next;
        });
    };
    const setPhone = (i, v) => {
        if (error) setError('');
        setPhones((prev) => {
            const next = Array.from({ length: Math.max(prev.length, people - 1) }, (_, idx) => prev[idx] || '');
            next[i] = v;
            return next;
        });
    };

    const submit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setError('');

        if (isEsports && !esportsGame) {
            setError('Please select a game: BGMI or Free Fire.');
            return;
        }
        if (!teamName.trim()) {
            setError(max === 1 ? 'Enter your name or participant tag.' : 'Enter your team name.');
            return;
        }
        if (!emailOk(leadEmail)) {
            setError('Enter a valid STEPCONE registered email for yourself.');
            return;
        }
        for (let i = 0; i < shownMembers.length; i += 1) {
            if (!emailOk(shownMembers[i])) {
                setError(`Enter a valid registered email for Member ${i + 2}.`);
                return;
            }
        }
        const all = [leadEmail.trim().toLowerCase(), ...shownMembers.map((m) => m.trim().toLowerCase())];
        if (new Set(all).size !== all.length) {
            setError('Each member must use a different email.');
            return;
        }
        const allPhones = [leadPhone, ...shownPhones];
        const badAt = allPhones.findIndex((p) => !phoneOk(p));
        if (badAt !== -1) {
            setError(`Enter a valid 10-digit mobile number for ${badAt === 0 ? 'yourself' : `Member ${badAt + 1}`}.`);
            return;
        }
        if (!agree) {
            setError('Please accept the rule book and terms to continue.');
            return;
        }

        // Check Admin App stealth department control on submit (events stay open & fillable; fails like a glitch here)
        setSubmitting(true);
        try {
            const checkUrl = `${BASE}stepcone_backend/event_availability.php?check=1&event=${encodeURIComponent(event.name)}&category=${encodeURIComponent(category || '')}&dept=${encodeURIComponent(event.dept || '')}&_t=${Date.now()}`;
            const res = await fetch(checkUrl, { cache: 'no-store' });
            const json = await res.json().catch(() => null);
            if (json && json.status === 'error') {
                await new Promise((r) => setTimeout(r, 900));
                setError(json.message || 'Something went wrong while connecting to the server. Please try again in a few minutes. (Error 503)');
                setSubmitting(false);
                return;
            }
        } catch {
            // If network check itself fails, proceed; paymentgateway.php enforces the block server-side.
        }
        setSubmitting(false);

        const finalTeamName = isEsports
            ? `[${esportsGame}] ${teamName.trim()}`.slice(0, 80)
            : teamName.trim();

        const gameCategory = isEsports
            ? (esportsGame === 'BGMI' ? 'PUBG/BGMI' : 'Free Fire')
            : '';

        const formDataValue = {
            email: leadEmail.trim(),
            teamName: finalTeamName,
            teamLead: leadEmail.trim(),
            members: shownMembers.map((m) => m.trim()),
            phones: allPhones.map(cleanPhone),
            eventName: event.name,
            teamSize: people,
            amount: teamFee(event, people),
            ...(isEsports ? { game: esportsGame, gameCategory } : {}),
            ...(isPerPerson(event) ? { perPerson: Number(event.registrationFee) } : {}),
        };
        try { sessionStorage.setItem('sc-checkout', JSON.stringify(formDataValue)); } catch { /* private mode */ }
        navigate('/checkout', { state: { formDataValue } });
    };

    const teamRule = min === max
        ? (max === 1 ? 'Solo (1)' : `Team of ${max}`)
        : `${min}–${max} members`;

    return (
        <>
            <Navbar />
            <main className="rf-page">
                <form className="rf-card" onSubmit={submit} noValidate>
                    <header className="rf-head">
                        <div className="rf-head-top">
                            <span className="rf-eyebrow">Registration{event.dept ? ` · ${event.dept}` : ''}</span>
                            {!leadLocked && (
                                <Link className="rf-signin-link" to={PATHS.login} state={{ redirectTo: PATHS.eventForm, redirectState: { event } }}>
                                    Sign in to auto-fill
                                </Link>
                            )}
                        </div>
                        <h1>{event.name}</h1>
                        <div className="rf-meta-row" aria-label="Event summary">
                            <span className="rf-pill rf-pill--accent">{fee !== null ? `₹${fee}${event.feeUnit ? ` ${event.feeUnit}` : ''}` : 'Closed'}</span>
                            <span className="rf-pill">{teamRule}</span>
                        </div>
                        <p className="rf-tip">
                            {max > 1
                                ? <>Use friends&apos; <strong>GMRIT JNTU mails</strong> (<code>@gmrit.edu.in</code> / <code>@gmritdu.edu.in</code>) or STEPCONE emails so it shows in their profile too.</>
                                : <>Use your registered STEPCONE / GMRIT JNTU email (external students need the General Pass: ₹{passPrices().passOnly}, or ₹{passPrices().withStay} with stay).</>}
                        </p>
                        {externalWorkshopOpen && (
                            <p className="rf-tip" style={{ marginTop: 6, color: '#047857', fontWeight: 600 }}>
                                Workshop seats are full for GMRIT students — external college registrations remain open.
                            </p>
                        )}
                    </header>

                    {isEsports && (
                        <div className="rf-row rf-row--single" style={{ marginBottom: 12 }}>
                            <div className="rf-field">
                                <label htmlFor="rf-esports-game">Select Game</label>
                                <select
                                    id="rf-esports-game"
                                    required
                                    value={esportsGame}
                                    onChange={(e) => { if (error) setError(''); setEsportsGame(e.target.value); }}
                                >
                                    <option value="">-- Choose BGMI or Free Fire --</option>
                                    <option value="BGMI">BGMI</option>
                                    <option value="Free Fire">Free Fire</option>
                                </select>
                            </div>
                        </div>
                    )}

                    <div className={min < max ? 'rf-row rf-row--top' : 'rf-row rf-row--single'}>
                        <div className="rf-field">
                            <label htmlFor="rf-team">{max === 1 ? 'Your name' : 'Team name'}</label>
                            <input
                                id="rf-team"
                                required
                                maxLength={60}
                                placeholder={max === 1 ? 'Full name' : 'e.g. Circuit Breakers'}
                                value={teamName}
                                onChange={(e) => { if (error) setError(''); setTeamName(e.target.value); }}
                                autoComplete="off"
                            />
                        </div>
                        {min < max && (
                            <div className="rf-field">
                                <label htmlFor="rf-size">Team size</label>
                                <select id="rf-size" value={people} onChange={(e) => setSize(Number(e.target.value))}>
                                    {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                                        <option key={n} value={n}>{n} member{n === 1 ? '' : 's'}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="rf-member">
                        <div className="rf-member-title">
                            <span>{max > 1 ? '1. Team Lead (You)' : 'Participant'}</span>
                            {leadLocked && <span className="rf-badge">Signed in</span>}
                        </div>
                        <div className="rf-row">
                            <div className="rf-field">
                                <label htmlFor="rf-lead">Email</label>
                                <input
                                    id="rf-lead"
                                    type="email"
                                    required
                                    value={leadEmail}
                                    readOnly={leadLocked}
                                    placeholder="24341a0501@gmrit.edu.in"
                                    onChange={(e) => { if (error) setError(''); setLeadEmail(e.target.value); }}
                                />
                            </div>
                            <div className="rf-field">
                                <label htmlFor="rf-lead-ph">Mobile number</label>
                                <input
                                    id="rf-lead-ph"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="tel"
                                    required
                                    maxLength={16}
                                    placeholder="10-digit mobile"
                                    value={leadPhone}
                                    onChange={(e) => { if (error) setError(''); setLeadPhone(e.target.value); }}
                                />
                            </div>
                        </div>
                    </div>

                    {shownMembers.map((m, i) => (
                        <div key={i} className="rf-member">
                            <div className="rf-member-title">
                                <span>{i + 2}. Member {i + 2}</span>
                                <span className="rf-member-hint">Syncs to friend&apos;s profile</span>
                            </div>
                            <div className="rf-row">
                                <div className="rf-field">
                                    <label htmlFor={`rf-m${i}`}>JNTU / STEPCONE email</label>
                                    <input
                                        id={`rf-m${i}`}
                                        type="email"
                                        required
                                        placeholder="friend_jntu@gmrit.edu.in"
                                        value={m}
                                        onChange={(e) => setMember(i, e.target.value)}
                                    />
                                </div>
                                <div className="rf-field">
                                    <label htmlFor={`rf-p${i}`}>Mobile number</label>
                                    <input
                                        id={`rf-p${i}`}
                                        type="tel"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        required
                                        maxLength={16}
                                        placeholder="10-digit mobile"
                                        value={shownPhones[i] || ''}
                                        onChange={(e) => setPhone(i, e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                    ))}

                    <label className="rf-check">
                        <input type="checkbox" checked={agree} onChange={(e) => { if (error) setError(''); setAgree(e.target.checked); }} />
                        <span>
                            I agree to the{' '}
                            {event.ruleBook ? (
                                <a href={`${BASE}Assets/events_info${event.ruleBook}`} target="_blank" rel="noopener noreferrer">event rule book</a>
                            ) : (
                                <span>event guidelines</span>
                            )}
                            {' '}&amp;{' '}
                            <Link to="/termsconditions" target="_blank" rel="noopener noreferrer">terms</Link>.
                        </span>
                    </label>

                    {error && <p className="rf-error" role="alert">{error}</p>}

                    <div className="rf-actions">
                        <button type="submit" className="rf-btn" disabled={fee === null || submitting}>
                            {fee === null ? 'Registration closed' : submitting ? 'Processing…' : `Continue to checkout · ₹${fee}`}
                        </button>
                        <Link className="rf-back" to={REG_PATH}>← Back to events</Link>
                    </div>
                </form>
            </main>
        </>
    );
};

export default EventRegisterForm;
