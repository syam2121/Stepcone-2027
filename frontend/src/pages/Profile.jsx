import { useEffect, useState } from 'react';
import axios from 'axios';
import { clearSignedInNote } from '../utils/session.js';
import Navbar from '../Components/Navbar';
import { APP_BASE, BASE } from '../utils/paths.js';
import { notify } from '../utils/notify.js';
import ThermalBillModal from '../Components/ui/ThermalBillModal';
import './Profile_sc.css';

const STATUS = { success: 'Confirmed', pending: 'Pending', failed: 'Failed' };
// free workshop that comes with the General Pass (see stepcone_backend/free_workshop.php)
const isFreeWs = (ev) => /^FREEWS-/i.test(String(ev?.TransId || ''));

// Your account details and the events you have registered for.
const Profile = () => {
    const [userData, setUserData] = useState(null);
    const [events, setEvents] = useState([]);
    const [eventsError, setEventsError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [busy, setBusy] = useState(false);
    const [billModal, setBillModal] = useState(null);
    const [freeWs, setFreeWs] = useState(null); // { eligible, claimed, workshops }
    const [freePick, setFreePick] = useState('');
    const [freeBusy, setFreeBusy] = useState(false);
    const [eventsReload, setEventsReload] = useState(0);
    const [checkingTxn, setCheckingTxn] = useState('');

    useEffect(() => {
        try {
            const q = new URLSearchParams(window.location.search);
            if (q.get('autobill') !== '1') return;
            const kind = q.get('bill_type');
            const txnid = q.get('txnid') || '';
            const amt = Number(q.get('amount'));
            const hasAmt = Number.isFinite(amt) && amt > 0;
            const name = q.get('name') || '';
            const mail = q.get('email') || '';
            if (kind === 'pass') {
                const sid = q.get('stepconeId') || '';
                setBillModal({
                    heading: 'General Pass — Payment Receipt',
                    bill: {
                        receiptNo: txnid || sid || 'PASS',
                        category: 'General Pass',
                        title: 'STEPCONE 2027 Pass',
                        studentName: name,
                        stepconeId: sid,
                        email: mail,
                        status: 'PAID',
                        items: [{ label: 'Central Pass Fee', ...(hasAmt ? { amount: amt } : { amountText: 'PAID' }) }],
                        ...(hasAmt ? { total: amt } : { totalText: 'PAID' }),
                        note: 'Valid for STEPCONE 2027 entry',
                    },
                });
            } else {
                const evName = q.get('event') || 'Event';
                const tId = q.get('teamId') || '';
                const tName = q.get('teamName') || '';
                setBillModal({
                    heading: `${evName} — Payment Receipt`,
                    bill: {
                        receiptNo: txnid || tId || 'EVENT',
                        category: 'Event Registration',
                        title: evName,
                        studentName: name,
                        teamId: tId,
                        email: mail,
                        status: 'CONFIRMED',
                        items: [{ label: evName, ...(hasAmt ? { amount: amt } : { amountText: 'PAID' }) }],
                        ...(hasAmt ? { total: amt } : { totalText: 'PAID' }),
                        note: tName ? `Team: ${tName}` : 'Payment confirmed',
                    },
                });
            }
            window.history.replaceState({}, '', window.location.pathname);
        } catch { /* ignore */ }
    }, []);

    useEffect(() => {
        let cancelled = false;
        axios.get(`${BASE}stepcone_backend/userdata.php`)
            .then((res) => { if (!cancelled) setUserData(res.data || {}); })
            .catch(() => { if (!cancelled) setLoadError('Could not load your profile. Please refresh the page.'); });
        return () => { cancelled = true; };
    }, [eventsReload]);

    const verifyMyPayment = async (txnid, kind = 'event') => {
        if (!txnid || checkingTxn) return;
        setCheckingTxn(txnid);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/verify_my_payment.php`, { txnid, kind });
            const st = res.data?.status;
            const msg = res.data?.message || 'Checked payment status.';
            notify(msg, st === 'success' ? 'ok' : st === 'failed' ? 'error' : 'info');
            if (st === 'success' || st === 'failed') {
                setEventsReload((n) => n + 1);
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not verify payment right now. Please try again.', 'error');
        } finally {
            setCheckingTxn('');
        }
    };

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
    }, [email, eventsReload]);

    const isExternalPaid = !!userData?.user && String(userData.user.affiliated) === '0'
        && !!userData.user.paid_amount && Number(userData.user.paid_amount) > 0;
    useEffect(() => {
        if (!isExternalPaid) return undefined;
        let cancelled = false;
        axios.get(`${BASE}stepcone_backend/free_workshop.php`)
            .then((res) => { if (!cancelled && res.data?.ok) setFreeWs(res.data); })
            .catch(() => { /* the card simply stays hidden */ });
        return () => { cancelled = true; };
    }, [isExternalPaid, eventsReload]);

    const claimFreeWorkshop = async () => {
        if (!freePick) { notify('Choose a workshop first.', 'error'); return; }
        if (!window.confirm(`Use your free workshop for "${freePick}"? This cannot be changed later.`)) return;
        setFreeBusy(true);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/free_workshop.php`, { eventName: freePick });
            if (res.data?.ok) {
                notify(`You are registered for ${freePick} — free with your pass.`, 'ok');
                setFreePick('');
                setEventsReload((n) => n + 1);
            } else {
                notify(res.data?.error || 'Could not register you. Please try again.', 'error');
            }
        } catch {
            notify('Could not register you. Please try again.', 'error');
        }
        setFreeBusy(false);
    };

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

                {user && freeWs?.eligible && !freeWs.claimed && (
                    <section className="pf-free" role="region" aria-label="Free workshop">
                        <div className="pf-free-text">
                            <strong>Reminder: you have 1 free workshop with your General Pass.</strong>
                            <span>You have not chosen it yet. Pick a workshop below to register for free — no payment needed.</span>
                        </div>
                        <div className="pf-free-pick">
                            <select value={freePick} onChange={(e) => setFreePick(e.target.value)} aria-label="Choose your free workshop">
                                <option value="">Choose a workshop…</option>
                                {(freeWs.workshops || []).map((w) => {
                                    const off = !w.open || w.full || w.registered;
                                    const why = w.registered ? ' (already registered)' : w.full ? ' (full)' : !w.open ? ' (closed)' : '';
                                    return (
                                        <option key={w.name} value={w.name} disabled={off}>
                                            {w.name}{w.dept ? ` — ${w.dept}` : ''}{w.date ? ` — ${w.date}` : ''}{why}
                                        </option>
                                    );
                                })}
                            </select>
                            <button type="button" className="pf-btn pf-free-btn" onClick={claimFreeWorkshop} disabled={freeBusy || !freePick}>
                                {freeBusy ? 'Registering…' : 'Register free'}
                            </button>
                        </div>
                    </section>
                )}
                {user && freeWs?.eligible && freeWs.claimed && (
                    <p className="pf-free-done">
                        Free workshop with your pass: <strong>{freeWs.claimed.eventName}</strong> (Team ID {freeWs.claimed.teamId}) — confirmed.
                    </p>
                )}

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
                            {external && !paid && user.TransId && String(user.TransStatus || '').toLowerCase() === 'pending' && (
                                <button
                                    type="button"
                                    className="pf-btn"
                                    disabled={checkingTxn === user.TransId}
                                    onClick={() => verifyMyPayment(user.TransId, 'pass')}
                                    style={{ marginBottom: 8 }}
                                >
                                    {checkingTxn === user.TransId ? 'Checking payment…' : '↻ Refresh Pass Payment Status'}
                                </button>
                            )}
                            {external && paid && (
                                <button
                                    type="button"
                                    className="pf-btn pf-bill-pass"
                                    onClick={() => setBillModal({
                                        heading: 'General Pass — Bill Receipt',
                                        bill: {
                                            receiptNo: user.TransId || user.stepcone_id || 'PASS',
                                            category: 'General Pass',
                                            title: 'STEPCONE 2027 Pass',
                                            studentName: user.username,
                                            stepconeId: user.stepcone_id,
                                            email: user.email,
                                            status: 'PAID',
                                            items: [{ label: 'Central Pass Fee', amount: Number(user.paid_amount) || 0 }],
                                            total: Number(user.paid_amount) || 0,
                                            note: 'Valid for STEPCONE 2027 entry',
                                        },
                                    })}
                                >
                                    View Pass Bill
                                </button>
                            )}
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
                                            {ev.TransStatus === 'pending' && ev.TransId && (
                                                <button
                                                    type="button"
                                                    className="pf-bill-btn"
                                                    disabled={checkingTxn === ev.TransId}
                                                    onClick={() => verifyMyPayment(ev.TransId, 'event')}
                                                    title="Re-check this payment status directly with Easebuzz"
                                                >
                                                    {checkingTxn === ev.TransId ? 'Checking…' : '↻ Refresh Status'}
                                                </button>
                                            )}
                                            {isFreeWs(ev) && <span className="pf-tag pf-tag--free">Free with pass</span>}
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
                                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true" style={{ marginRight: 6 }}><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z" /></svg>
                                                    Join the WhatsApp group
                                                </a>
                                            )}
                                            {ev.TransStatus === 'success' && ev.certId && (
                                                <span className="pf-cert-link" title="Your certificate is sent to your email">
                                                    Certificate ({ev.certId})
                                                </span>
                                            )}
                                            {ev.TransStatus === 'success' && (
                                                <button
                                                    type="button"
                                                    className="pf-bill-btn"
                                                    onClick={() => {
                                                        const amt = Number(ev.amount);
                                                        const hasAmt = Number.isFinite(amt) && amt > 0;
                                                        const free = isFreeWs(ev);
                                                        setBillModal({
                                                            heading: `${ev.eventName || 'Event'} — Receipt`,
                                                            bill: {
                                                                receiptNo: ev.TransId || ev.teamId || `EV-${i + 1}`,
                                                                category: 'Event Registration',
                                                                title: ev.eventName || 'Event',
                                                                studentName: user?.username,
                                                                stepconeId: user?.stepcone_id,
                                                                teamId: ev.teamId,
                                                                email: user?.email,
                                                                status: 'CONFIRMED',
                                                                items: [{
                                                                    label: ev.eventName || 'Registration Fee',
                                                                    ...(free ? { amountText: 'FREE' } : hasAmt ? { amount: amt } : { amountText: 'PAID' }),
                                                                }],
                                                                ...(free ? { totalText: 'FREE' } : hasAmt ? { total: amt } : { totalText: 'PAID' }),
                                                                note: free ? 'Free workshop with General Pass' : ev.teamName ? `Team: ${ev.teamName}` : 'Confirmed registration',
                                                            },
                                                        });
                                                    }}
                                                >
                                                    Bill
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>
                )}
            </main>
            <ThermalBillModal
                open={!!billModal}
                onClose={() => setBillModal(null)}
                bill={billModal?.bill}
                heading={billModal?.heading}
            />
        </>
    );
};

export default Profile;
