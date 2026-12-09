import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import './Spoc.css';

const KEY = 'sc-spoc';
const LEGACY_KEY = 'sc-coord';
const API = '/stepcone/stepcone_backend';
const read = () => {
    try {
        return JSON.parse(sessionStorage.getItem(KEY) || sessionStorage.getItem(LEGACY_KEY) || 'null');
    } catch {
        return null;
    }
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

// Event SPOC page: sign in, then see the paid registrations of your own event only.
const SpocDashboard = () => {
    const [session, setSession] = useState(read);
    const [form, setForm] = useState({ username: '', password: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [rows, setRows] = useState(null);
    const [q, setQ] = useState('');
    const [mode, setMode] = useState('signin');            // 'signin' | 'request'
    const [req, setReq] = useState({ event_name: '', name: '', mobile: '', email: '', username: '', password: '' });
    const [requestDone, setRequestDone] = useState(false);
    const [eventNames, setEventNames] = useState([]);

    const signIn = async (e) => {
        e.preventDefault();
        setError(''); setBusy(true);
        try {
            const res = await axios.post(`${API}/coord_login.php`, form);
            if (res.data?.status === 'success') {
                const s = { token: res.data.token, name: res.data.name, event: res.data.event };
                try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
                setSession(s);
            } else setError(res.data?.message || 'Could not sign in.');
        } catch { setError('Could not reach the server. Try again.'); }
        setBusy(false);
    };

    // event names for the request form
    useEffect(() => {
        if (mode !== 'request' || eventNames.length) return;
        fetch(`${BASE}Assets/events.json`).then((r) => r.json()).then((d) => {
            const names = new Set();
            (function walk(o) {
                if (!o || typeof o !== 'object') return;
                if (Array.isArray(o)) { o.forEach(walk); return; }
                if (o.name && 'registrationFee' in o) names.add(o.name);
                Object.values(o).forEach(walk);
            })(d);
            setEventNames([...names].sort());
        }).catch(() => { /* typing still works */ });
    }, [mode, eventNames.length]);

    const sendRequest = async (e) => {
        e.preventDefault();
        setError(''); setBusy(true);
        try {
            const res = await axios.post(`${API}/coord_request.php`, req);
            if (res.data?.status === 'success') setRequestDone(true);
            else setError(res.data?.message || 'Could not send the request.');
        } catch (err) { setError(err?.response?.data?.message || 'Could not reach the server. Try again.'); }
        setBusy(false);
    };

    const signOut = () => {
        try {
            sessionStorage.removeItem(KEY);
            sessionStorage.removeItem(LEGACY_KEY);
        } catch { /* ignore */ }
        setSession(null);
        setRows(null);
    };

    useEffect(() => {
        if (!session) return;
        let cancelled = false;
        axios.get(`${API}/coord_registrations.php`, { headers: { 'X-Coord-Token': session.token } })
            .then((res) => {
                if (cancelled) return;
                if (res.data?.status === 'success') setRows(Array.isArray(res.data.rows) ? res.data.rows : []);
                else { notify(res.data?.message || 'Could not load the registrations.', 'error'); setRows([]); }
            })
            .catch((err) => {
                if (cancelled) return;
                if (err?.response?.status === 401) { notify('Your session ended. Please sign in again.', 'error'); signOut(); }
                else { notify('Could not load the registrations.', 'error'); setRows([]); }
            });
        return () => { cancelled = true; };
    }, [session]);

    const shown = useMemo(() => {
        const list = (rows || []).slice().sort((a, b) => String(a.teamId).localeCompare(String(b.teamId), undefined, { numeric: true }));
        const needle = q.trim().toLowerCase();
        return needle ? list.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(needle))) : list;
    }, [rows, q]);
    const teams = new Set((rows || []).map((r) => r.teamId).filter(Boolean)).size;

    const download = () => {
        const head = ['Team ID', 'Team name', 'Name', 'Email', 'Mobile', 'College', 'Branch', 'Term'];
        const body = shown.map((r) => [r.teamId, r.Teamname, r.name, r.email, r.mobile, r.College || 'GMRIT', r.Branch, r.Term]);
        const csv = [head, ...body].map((l) => l.map(csvCell).join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = `${(session?.event || 'event').replace(/[^A-Za-z0-9]+/g, '_')}_spoc_registrations.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    if (!session) {
        if (mode === 'request') {
            return (
                <main className="cd-page">
                    <form className="cd-card cd-login" onSubmit={sendRequest}>
                        <h1>Request SPOC access</h1>
                        <p className="cd-sub">An admin checks every request. Your SPOC account works only after it is approved.</p>
                        {requestDone ? (
                            <>
                                <p className="cd-ok" role="status">Request sent. Come back and sign in once an admin has approved it.</p>
                                <button type="button" className="cd-btn" onClick={() => { setMode('signin'); setRequestDone(false); }}>Back to sign in</button>
                            </>
                        ) : (
                            <>
                                <label htmlFor="rq-event">Event you are SPOC for</label>
                                <input id="rq-event" list="rq-events" required value={req.event_name} onChange={(e) => setReq({ ...req, event_name: e.target.value })} placeholder="Choose from the list" autoComplete="off" />
                                <datalist id="rq-events">{eventNames.map((n) => <option key={n} value={n} />)}</datalist>
                                <label htmlFor="rq-name">Full name</label>
                                <input id="rq-name" required maxLength={100} value={req.name} onChange={(e) => setReq({ ...req, name: e.target.value })} autoComplete="name" />
                                <label htmlFor="rq-mobile">Mobile number</label>
                                <input id="rq-mobile" type="tel" required inputMode="numeric" maxLength={10} value={req.mobile} onChange={(e) => setReq({ ...req, mobile: e.target.value.replace(/\D/g, '') })} placeholder="10 digits" autoComplete="tel" />
                                <label htmlFor="rq-email">Email (optional)</label>
                                <input id="rq-email" type="email" value={req.email} onChange={(e) => setReq({ ...req, email: e.target.value })} autoComplete="email" />
                                <label htmlFor="rq-user">Choose a username</label>
                                <input id="rq-user" required minLength={3} maxLength={40} value={req.username} onChange={(e) => setReq({ ...req, username: e.target.value })} autoComplete="username" />
                                <label htmlFor="rq-pass">Choose a password (8 or more characters)</label>
                                <input id="rq-pass" type="password" required minLength={8} value={req.password} onChange={(e) => setReq({ ...req, password: e.target.value })} autoComplete="new-password" />
                                {error && <p className="cd-error" role="alert">{error}</p>}
                                <button type="submit" className="cd-btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
                                <button type="button" className="cd-linkbtn" onClick={() => { setMode('signin'); setError(''); }}>Back to sign in</button>
                            </>
                        )}
                    </form>
                </main>
            );
        }
        return (
            <main className="cd-page">
                <form className="cd-card cd-login" onSubmit={signIn}>
                    <h1>SPOC sign-in</h1>
                    <p className="cd-sub">Sign in to the SPOCs Dashboard to view your event&apos;s registrations.</p>
                    <label htmlFor="cd-user">Username</label>
                    <input id="cd-user" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="username" required />
                    <label htmlFor="cd-pass">Password</label>
                    <input id="cd-pass" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required />
                    {error && <p className="cd-error" role="alert">{error}</p>}
                    <button type="submit" className="cd-btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
                    <button type="button" className="cd-linkbtn" onClick={() => { setMode('request'); setError(''); }}>No account? Request SPOC access</button>
                </form>
            </main>
        );
    }

    return (
        <main className="cd-page">
            <div className="cd-wide">
                <header className="cd-head">
                    <div>
                        <p className="cd-eyebrow">SPOC · {session.name}</p>
                        <h1>{session.event}</h1>
                        <p className="cd-sub">{rows === null ? 'Loading…' : `${teams} team${teams === 1 ? '' : 's'} · ${rows.length} participant${rows.length === 1 ? '' : 's'}`}</p>
                    </div>
                    <div className="cd-actions">
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={download} disabled={!shown.length}>Download CSV</button>
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={signOut}>Sign out</button>
                    </div>
                </header>
                <input className="cd-search" type="search" placeholder="Search name, email, team…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
                <div className="cd-table-wrap">
                    <table className="cd-table">
                        <thead><tr><th>Team ID</th><th>Team</th><th>Name</th><th>Email</th><th>Mobile</th><th>College</th><th>Branch</th><th>Term</th></tr></thead>
                        <tbody>
                            {shown.length === 0 ? (
                                <tr><td colSpan="8" className="cd-empty">{rows === null ? 'Loading…' : 'No registrations yet.'}</td></tr>
                            ) : shown.map((r, i) => (
                                <tr key={`${r.teamId}-${r.email}-${i}`}>
                                    <td>{r.teamId}</td><td>{r.Teamname}</td><td>{r.name}</td><td>{r.email}</td><td>{r.mobile}</td>
                                    <td>{r.College || 'GMRIT'}</td><td>{r.Branch}</td><td>{r.Term}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </main>
    );
};

export default SpocDashboard;
