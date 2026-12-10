import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { clearSignedInNote } from '../utils/session.js';
import Navbar from '../components/Navbar';
import { APP_BASE, BASE } from '../utils/paths.js';
import { notify } from '../utils/notify.js';
import './Profile_sc.css';

const STATUS = { success: 'Confirmed', pending: 'Pending', failed: 'Failed' };

// Your account details and the events you have registered for.
const Profile = () => {
    const [userData, setUserData] = useState(null);
    const [events, setEvents] = useState([]);
    const [eventsError, setEventsError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        axios.get(`${BASE}stepcone_backend/userdata.php`)
            .then((res) => { if (!cancelled) setUserData(res.data || {}); })
            .catch(() => { if (!cancelled) setLoadError('Could not load your profile. Please refresh the page.'); });
        return () => { cancelled = true; };
    }, []);

    const email = userData?.user?.email;
    useEffect(() => {
        if (!email) return undefined;
        let cancelled = false;
        setEventsError('');
        axios.post(`${BASE}stepcone_backend/checkevents.php`, { myemail: email })
            .then((res) => {
                if (cancelled) return;
                if (Array.isArray(res.data?.events)) {
                    setEvents(res.data.events);
                    setEventsError('');
                } else {
                    setEvents([]);
                    const msg = String(res.data?.message || '');
                    if (msg && msg !== 'No events found for this email') setEventsError(msg);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setEvents([]);
                    setEventsError('Could not load your registered events. Please refresh.');
                }
            });
        return () => { cancelled = true; };
    }, [email]);

    const [pw, setPw] = useState({ current: '', next: '' });
    const [pwBusy, setPwBusy] = useState(false);
    const changePassword = async (e) => {
        e.preventDefault();
        if (pw.next.length < 6) { notify('Choose a new password of at least 6 characters.', 'error'); return; }
        setPwBusy(true);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/change_password.php`, { current: pw.current, password: pw.next });
            if (res.data?.status === 'success') { notify('Password changed.', 'ok'); setPw({ current: '', next: '' }); }
            else notify(res.data?.message || 'Could not change the password.', 'error');
        } catch { notify('Could not change the password. Please try again.', 'error'); }
        setPwBusy(false);
    };

    const logout = async () => {
        setBusy(true);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/logout.php`);
            if (res.data?.status === 'success') {
                clearSignedInNote();
                window.location.href = APP_BASE;
                return;
            }
            setLoadError(res.data?.message || 'Could not sign out.');
        } catch {
            setLoadError('Could not sign out. Please try again.');
        }
        setBusy(false);
    };

    const user = userData?.user;
    const external = user && String(user.affiliated) === '0';
    const initial = (user?.username || '?').trim().charAt(0).toUpperCase();
    const paid = user && user.paid_amount && String(user.paid_amount) !== '0';
    const shown = events.filter((e) => STATUS[e.TransStatus]);

    return (
        <>
            <Navbar />
            <main className="pf-page">
                {loadError && <p className="pf-error" role="alert">{loadError}</p>}
                {!userData && !loadError && <p className="pf-muted">Loading your profile…</p>}

                {user && (
                    <div className="pf-grid">
                        <section className="pf-card pf-who">
                            <div className="pf-avatar" aria-hidden="true">{initial}</div>
                            <h1>{user.username || 'Student'}</h1>
                            <dl>
                                <div><dt>Email</dt><dd>{user.email || '—'}</dd></div>
                                <div><dt>Mobile</dt><dd>{user.mobile || '—'}</dd></div>
                                {external && (
                                    <>
                                        <div><dt>STEPCONE ID</dt><dd>{user.stepcone_id || (paid ? 'In progress' : 'Not registered')}</dd></div>
                                        <div><dt>Paid</dt><dd>{paid ? `₹${user.paid_amount}` : 'Not paid'}</dd></div>
                                    </>
                                )}
                            </dl>
                            <details className="pf-pw">
                                <summary>Change password</summary>
                                <form onSubmit={changePassword}>
                                    <input type="password" placeholder="Current password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                                    <input type="password" placeholder="New password (6+ characters)" autoComplete="new-password" required minLength={6} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                                    <button type="submit" className="pf-btn" disabled={pwBusy}>{pwBusy ? 'Saving…' : 'Save new password'}</button>
                                </form>
                            </details>
                            <button type="button" className="pf-btn" onClick={logout} disabled={busy}>
                                {busy ? 'Signing out…' : 'Sign out'}
                            </button>
                        </section>

                        <section className="pf-card pf-events">
                            <h2>Registered events</h2>
                            {eventsError && <p className="pf-error" role="alert">{eventsError}</p>}
                            {shown.length === 0 ? (
                                !eventsError && <p className="pf-muted">You have not registered for any event yet.</p>
                            ) : (
                                <ul>
                                    {shown.map((ev, i) => (
                                        <li key={`${ev.eventName}-${i}`}>
                                            <span className="pf-ev-name">{ev.eventName || 'Event'}</span>
                                            <span className="pf-ev-team">Team ID: {ev.teamId || '—'}</span>
                                            <span className={`pf-tag pf-tag--${ev.TransStatus}`}>{STATUS[ev.TransStatus]}</span>
                                            {ev.TransStatus === 'success' && Number(ev.attended) === 1 && (
                                                <span className="pf-tag pf-tag--attended">Attended ✓</span>
                                            )}
                                            {ev.TransStatus === 'success' && ev.whatsappLink && (
                                                <a
                                                    href={ev.whatsappLink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="pf-wa-link"
                                                >
                                                    Join WhatsApp
                                                </a>
                                            )}
                                            {ev.TransStatus === 'success' && ev.certId && (
                                                <Link
                                                    to={`/verify?id=${encodeURIComponent(ev.certId)}`}
                                                    className="pf-cert-link"
                                                >
                                                    Certificate ({ev.certId})
                                                </Link>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>
                )}
            </main>
        </>
    );
};

export default Profile;
