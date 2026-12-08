import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from './Navbar.jsx';
import './EventRegisterForm.css';
import { PATHS } from '../paths.js';
import { isEventClosed } from '../eventStatus.js';

const REG_PATH = PATHS.register;

// Simple team registration: team name, your email (filled in for you) and the other members' emails.
const EventRegisterForm = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const event = location.state?.event;

    const max = Math.max(1, Number(event?.teamSize) || 1);
    const min = Math.min(max, Math.max(1, Number(event?.minTeamSize) || max));

    const [teamName, setTeamName] = useState('');
    const [leadEmail, setLeadEmail] = useState('');
    const [leadLocked, setLeadLocked] = useState(false);
    const [size, setSize] = useState(max);              // total people, including you
    const [members, setMembers] = useState(Array(Math.max(0, max - 1)).fill(''));
    const [agree, setAgree] = useState(false);
    const [error, setError] = useState('');

    // your own email comes from your sign-in
    useEffect(() => {
        let cancelled = false;
        axios.get('/stepcone/stepcone_backend/userdata.php')
            .then((res) => {
                const mail = res.data?.session?.myemail;
                if (!cancelled && mail) { setLeadEmail(mail); setLeadLocked(true); }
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

    const fee = isEventClosed(event) ? null : event.registrationFee;
    const people = Math.min(max, Math.max(min, size));
    const shownMembers = members.slice(0, people - 1);

    const setMember = (i, v) => setMembers((m) => m.map((x, k) => (k === i ? v : x)));

    const submit = (e) => {
        e.preventDefault();
        setError('');
        const all = [leadEmail.trim().toLowerCase(), ...shownMembers.map((m) => m.trim().toLowerCase())];
        if (new Set(all).size !== all.length) { setError('Each person needs a different email address.'); return; }
        if (!agree) { setError('Please tick the box to continue.'); return; }
        const formDataValue = {
            email: leadEmail.trim(), teamName: teamName.trim(), teamLead: leadEmail.trim(),
            members: shownMembers.map((m) => m.trim()),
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

                    {min < max && (
                        <>
                            <label htmlFor="rf-size">People in your team (including you)</label>
                            <select id="rf-size" value={people} onChange={(e) => setSize(Number(e.target.value))}>
                                {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </>
                    )}

                    {shownMembers.map((m, i) => (
                        <div key={i} className="rf-field">
                            <label htmlFor={`rf-m${i}`}>Member {i + 1} email</label>
                            <input id={`rf-m${i}`} type="email" required value={m} onChange={(e) => setMember(i, e.target.value)} />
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
