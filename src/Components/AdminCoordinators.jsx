import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../notify.js';
import { BASE, APP_BASE } from '../paths.js';
import './Coordinator.css';

const API = '/stepcone/stepcone_backend/sc_coordinators.php';
const EMPTY = { id: 0, username: '', name: '', event_name: '', email: '', mobile: '', password: '' };

// Admin page: create one login per event, so each coordinator sees only their own event's registrations.
const AdminCoordinators = () => {
    const [list, setList] = useState(null);
    const [events, setEvents] = useState([]);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await axios.post(API, { action: 'list' });
            setList(res.data?.status === 'success' ? res.data.coordinators : []);
            if (res.data?.status !== 'success') notify(res.data?.message || 'Could not load coordinators.', 'error');
        } catch { setList([]); notify('Could not load coordinators.', 'error'); }
    }, []);

    useEffect(() => { load(); }, [load]);

    // event names for the drop-down suggestions
    useEffect(() => {
        let cancelled = false;
        fetch(`${BASE}Assets/events.json`).then((r) => r.json()).then((d) => {
            const names = new Set();
            (function walk(o) {
                if (!o || typeof o !== 'object') return;
                if (Array.isArray(o)) { o.forEach(walk); return; }
                if (o.name && ('registrationFee' in o || 'teamSize' in o)) names.add(o.name);
                Object.values(o).forEach(walk);
            })(d);
            if (!cancelled) setEvents([...names].sort());
        }).catch(() => { /* free typing still works */ });
        return () => { cancelled = true; };
    }, []);

    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const res = await axios.post(API, { action: 'save', ...form });
            if (res.data?.status === 'success') {
                if (res.data.password) window.prompt(`Saved. Sign-in details for ${res.data.username}:\n\nUsername: ${res.data.username}\nPassword (copy it now, it cannot be shown again):`, res.data.password);
                else notify('Saved.', 'ok');
                setForm(EMPTY);
                load();
            } else notify(res.data?.message || 'Could not save.', 'error');
        } catch (err) { notify(err?.response?.data?.message || 'Could not save.', 'error'); }
        setBusy(false);
    };

    // a student asked for a coordinator account: the admin decides
    const decide = async (c, action) => {
        const ok = action === 'approve'
            ? window.confirm(`Approve ${c.name} (${c.username}) as coordinator of "${c.event_name}"? They will be able to see that event's registrations.`)
            : window.confirm(`Reject the request from ${c.name} (${c.username})?`);
        if (!ok) return;
        try {
            const res = await axios.post(API, { action, id: c.id });
            notify(res.data?.message || 'Done.', res.data?.status === 'success' ? 'ok' : 'error');
            load();
        } catch { notify('Could not save the decision.', 'error'); }
    };

    const remove = async (c) => {
        if (!window.confirm(`Remove the coordinator ${c.username} (${c.event_name})? They will no longer be able to sign in.`)) return;
        try { await axios.post(API, { action: 'delete', id: c.id }); notify('Removed.', 'ok'); load(); }
        catch { notify('Could not remove.', 'error'); }
    };

    const newPassword = (c) => {
        const typed = window.prompt(`New password for ${c.username}. Leave empty to generate one (at least 6 characters if you type it).`, '');
        if (typed === null) return;
        const password = typed.trim() || Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 56]).join('');
        axios.post(API, { action: 'save', ...c, password }).then((res) => {
            if (res.data?.status === 'success') window.prompt(`New password for ${c.username} (copy it now):`, password);
            else notify(res.data?.message || 'Could not change the password.', 'error');
        }).catch(() => notify('Could not change the password.', 'error'));
    };

    const pending = (list || []).filter((c) => c.status === 'pending');
    const others = (list || []).filter((c) => c.status !== 'pending');

    return (
        <main className="cd-page">
            <div className="cd-wide">
                <header className="cd-head">
                    <div>
                        <p className="cd-eyebrow">Admin</p>
                        <h1>Event coordinators</h1>
                        <p className="cd-sub">One login per event. A coordinator sees only their own event's registrations, at <code>{APP_BASE}coordinator</code>.</p>
                    </div>
                    <Link className="cd-btn cd-btn--ghost" to="/B90sc86-2025-adm-g19M98R">← Back to dashboard</Link>
                </header>

                {pending.length > 0 && (
                    <section className="cd-card cd-pending" aria-label="Requests waiting for approval">
                        <h2>Waiting for your approval ({pending.length})</h2>
                        <p className="cd-sub">Students asked for these coordinator accounts. Nothing is active until you approve it.</p>
                        <div className="cd-table-wrap">
                            <table className="cd-table">
                                <thead><tr><th>Event</th><th>Name</th><th>Username</th><th>Mobile</th><th>Email</th><th>Asked on</th><th></th></tr></thead>
                                <tbody>
                                    {pending.map((c) => (
                                        <tr key={c.id}>
                                            <td>{c.event_name}</td><td>{c.name}</td><td>{c.username}</td><td>{c.mobile}</td><td>{c.email}</td>
                                            <td>{c.requested_at ? String(c.requested_at).slice(0, 16) : ''}</td>
                                            <td className="cd-row-actions">
                                                <button type="button" className="cd-yes" onClick={() => decide(c, 'approve')}>Approve</button>
                                                <button type="button" className="cd-no" onClick={() => decide(c, 'reject')}>Reject</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                <form className="cd-card cd-form" onSubmit={save}>
                    <h2>{form.id ? `Edit ${form.username}` : 'Add a coordinator'}</h2>
                    <div className="cd-grid">
                        <label>Event<input list="cd-events" required value={form.event_name} onChange={(e) => setForm({ ...form, event_name: e.target.value })} placeholder="Choose or type the exact event name" /></label>
                        <label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                        <label>Username<input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" /></label>
                        <label>Password<input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={form.id ? 'Leave empty to keep it' : 'Leave empty to generate one'} autoComplete="new-password" /></label>
                        <label>Email (optional)<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                        <label>Mobile (optional)<input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></label>
                    </div>
                    <datalist id="cd-events">{events.map((n) => <option key={n} value={n} />)}</datalist>
                    <div className="cd-actions">
                        <button type="submit" className="cd-btn" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add coordinator'}</button>
                        {form.id ? <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setForm(EMPTY)}>Cancel</button> : null}
                    </div>
                </form>

                <div className="cd-table-wrap">
                    <table className="cd-table">
                        <thead><tr><th>Event</th><th>Name</th><th>Username</th><th>Email</th><th>Mobile</th><th>Status</th><th></th></tr></thead>
                        <tbody>
                            {list === null ? <tr><td colSpan="7" className="cd-empty">Loading…</td></tr>
                                : others.length === 0 ? <tr><td colSpan="7" className="cd-empty">No coordinators yet.</td></tr>
                                : others.map((c) => (
                                    <tr key={c.id}>
                                        <td>{c.event_name}</td><td>{c.name}</td><td>{c.username}</td><td>{c.email}</td><td>{c.mobile}</td>
                                        <td><span className={`cd-badge cd-badge--${c.status || 'approved'}`}>{c.status === 'rejected' ? 'Rejected' : 'Approved'}</span></td>
                                        <td className="cd-row-actions">
                                            <button type="button" onClick={() => setForm({ ...EMPTY, ...c, email: c.email || '', mobile: c.mobile || '' })}>Edit</button>
                                            <button type="button" onClick={() => newPassword(c)}>Password</button>
                                            <button type="button" onClick={() => remove(c)}>Remove</button>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </main>
    );
};

export default AdminCoordinators;
