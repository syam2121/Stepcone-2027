import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { exportExcelSheet, exportPrintablePdf, resolveRuleBookUrl } from '../../utils/exportTools.js';
import './Spoc.css';

const KEY = 'sc-spoc';
const LEGACY_KEY = 'sc-coord';
const API = '/stepcone/stepcone_backend';
const readSession = () => {
    try {
        return JSON.parse(sessionStorage.getItem(KEY) || sessionStorage.getItem(LEGACY_KEY) || 'null');
    } catch {
        return null;
    }
};

// Department SPOC Dashboard: direct sign-in -> view all events & counts of their department
// (4 CSE Allied SPOCs share all CSE/IT/AI&ML/AI&DS events), download Excel & PDF reports,
// and update only SOP PDFs & allowed event details within their own department.
const SpocDashboard = () => {
    const [session, setSession] = useState(readSession);
    const [form, setForm] = useState({ username: '', password: '' });
    const [busy, setBusy] = useState(false);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [error, setError] = useState('');

    const [tab, setTab] = useState('overview');          // 'overview' | 'registrations' | 'manage'
    const [deptEvents, setDeptEvents] = useState([]);
    const [rows, setRows] = useState(null);

    // Registrations filters
    const [eventFilter, setEventFilter] = useState('ALL');
    const [viewMode, setViewMode] = useState('participants'); // 'participants' | 'teams'
    const [q, setQ] = useState('');
    const [branchFilter, setBranchFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | '1' | '0'

    // Scoped event & SOP update state
    const [editEventName, setEditEventName] = useState('');
    const [draft, setDraft] = useState(null);
    const [savingEvent, setSavingEvent] = useState(false);
    const [sopFile, setSopFile] = useState(null);
    const [uploadingSop, setUploadingSop] = useState(false);

    // Self-service password modal
    const [pwOpen, setPwOpen] = useState(false);
    const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm: '' });

    const signOut = useCallback(() => {
        try {
            sessionStorage.removeItem(KEY);
            sessionStorage.removeItem(LEGACY_KEY);
        } catch { /* ignore */ }
        setSession(null);
        setDeptEvents([]);
        setRows(null);
    }, []);

    const loadData = useCallback(() => {
        if (!session?.token) return;
        axios.get(`${API}/coord_registrations.php`, { headers: { 'X-Coord-Token': session.token } })
            .then((res) => {
                if (res.data?.status === 'success') {
                    const evs = Array.isArray(res.data.events) ? res.data.events : [];
                    setDeptEvents(evs);
                    setRows(Array.isArray(res.data.rows) ? res.data.rows : []);
                    if (evs.length && !editEventName) {
                        setEditEventName(evs[0].name);
                    }
                } else {
                    notify(res.data?.message || 'Could not load department data.', 'error');
                    setRows([]);
                }
            })
            .catch((err) => {
                if (err?.response?.status === 401) {
                    notify('Your session ended. Please sign in again.', 'error');
                    signOut();
                } else {
                    notify('Could not load department data.', 'error');
                    setRows([]);
                }
            });
    }, [session, editEventName, signOut]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Load draft whenever selected editable event changes
    useEffect(() => {
        if (!editEventName || !deptEvents.length) return;
        const ev = deptEvents.find((e) => e.name === editEventName) || deptEvents[0];
        if (!ev) return;
        setDraft({
            name: ev.name,
            ruleBook: ev.ruleBook || '',
            description: ev.description || '',
            date: ev.date || '',
            duration: ev.duration || '',
            overnight: !!ev.overnight,
            rounds: Array.isArray(ev.rounds) ? ev.rounds.map((r) => ({ name: r?.name || '', details: r?.details || '' })) : [],
            requirements: Array.isArray(ev.requirements) ? ev.requirements.map(String) : [],
            facultyCoordinators: Array.isArray(ev.facultyCoordinators) ? ev.facultyCoordinators.map((p) => ({ name: p?.name || '', details: p?.details || '', photo: p?.photo || '' })) : [],
            studentCoordinators: Array.isArray(ev.studentCoordinators) ? ev.studentCoordinators.map((p) => ({ name: p?.name || '', details: p?.details || '' })) : [],
        });
        setSopFile(null);
    }, [editEventName, deptEvents]);

    const signIn = async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            const res = await axios.post(`${API}/coord_login.php`, form);
            if (res.data?.status === 'success') {
                const s = {
                    token: res.data.token,
                    username: res.data.username || form.username,
                    name: res.data.name,
                    dept: res.data.dept || '',
                    sub_dept: res.data.sub_dept || '',
                    event: res.data.event || '',
                };
                try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
                setSession(s);
            } else {
                setError(res.data?.message || 'Could not sign in.');
            }
        } catch {
            setError('Could not reach the server. Try again.');
        }
        setBusy(false);
    };

    const branchesAvailable = useMemo(() => {
        const s = new Set();
        (rows || []).forEach((r) => { if (r.Branch) s.add(String(r.Branch).trim()); });
        return [...s].sort();
    }, [rows]);

    const filteredRows = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return (rows || []).filter((r) => {
            if (eventFilter !== 'ALL' && r.Eventname !== eventFilter) return false;
            if (branchFilter !== 'ALL' && String(r.Branch || '').trim() !== branchFilter) return false;
            if (typeFilter !== 'ALL' && String(r.Affiliated ?? '1') !== typeFilter) return false;
            if (!needle) return true;
            return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(needle));
        });
    }, [rows, eventFilter, branchFilter, typeFilter, q]);

    const groupedTeams = useMemo(() => {
        const map = new Map();
        filteredRows.forEach((r) => {
            const key = `${r.Eventname || ''}__${r.teamId || r.email || Math.random()}`;
            if (!map.has(key)) {
                map.set(key, {
                    teamId: r.teamId || '—',
                    Teamname: r.Teamname || 'Individual',
                    Eventname: r.Eventname || '',
                    College: r.College || (String(r.Affiliated) === '0' ? 'External' : 'GMRIT'),
                    Affiliated: String(r.Affiliated ?? '1') === '1' ? 'Internal' : 'External',
                    amount: r.amount || '0',
                    members: [],
                });
            }
            map.get(key).members.push(r);
        });
        return [...map.values()];
    }, [filteredRows]);

    const totals = useMemo(() => {
        const totalParticipants = (rows || []).length;
        const totalTeams = new Set((rows || []).map((r) => `${r.Eventname}__${r.teamId}`).filter(Boolean)).size;
        const internal = (rows || []).filter((r) => String(r.Affiliated ?? '1') === '1').length;
        const external = totalParticipants - internal;
        return { totalParticipants, totalTeams, internal, external };
    }, [rows]);

    const scopeTitle = session?.dept
        ? (session.sub_dept ? `${session.dept} · ${session.sub_dept} SPOC` : `${session.dept} Department SPOC`)
        : (session?.event || 'SPOC Dashboard');

    // Exports
    const downloadCountsExcel = () => {
        exportExcelSheet({
            title: `${scopeTitle} — Event Counts Summary`,
            columns: ['Category', 'Event Name', 'Fee (₹)', 'Target Teams', 'Registered Teams', 'Participants', 'Internal', 'External', 'SOP Attached'],
            rows: deptEvents.map((e) => [
                String(e._category || '').toUpperCase(),
                e.name,
                e.registrationFee ?? '',
                e.teamTarget ?? '—',
                e._counts?.teams ?? 0,
                e._counts?.participants ?? 0,
                e._counts?.internal ?? 0,
                e._counts?.external ?? 0,
                e.ruleBook ? 'Yes' : 'No',
            ]),
            sheetName: 'Event Counts',
            filename: `${(session?.dept || 'Dept').replace(/[^A-Za-z0-9]+/g, '_')}_Event_Counts.xlsx`,
        });
    };

    const downloadCountsPdf = () => {
        exportPrintablePdf({
            title: `${scopeTitle} — Event Counts Summary`,
            metaLines: [`Events: ${deptEvents.length}`, `Total Teams: ${totals.totalTeams}`, `Participants: ${totals.totalParticipants}`],
            columns: ['S.No', 'Category', 'Event Name', 'Fee', 'Target', 'Teams', 'Participants', 'Internal', 'External'],
            rows: deptEvents.map((e, i) => [
                i + 1, String(e._category || '').toUpperCase(), e.name,
                e.registrationFee ?? '', e.teamTarget ?? '—',
                e._counts?.teams ?? 0, e._counts?.participants ?? 0,
                e._counts?.internal ?? 0, e._counts?.external ?? 0,
            ]),
            onBusy: setPdfBusy,
        });
    };

    const downloadRegsExcel = () => {
        const cols = ['S.No', 'Event Name', 'Team ID', 'Team Name', 'Participant Name', 'Email', 'Mobile', 'College / Type', 'Branch', 'Term', 'Amount', 'Attendance'];
        const data = filteredRows.map((r, i) => [
            i + 1, r.Eventname, r.teamId, r.Teamname, r.name, r.email, r.mobile,
            r.College || (String(r.Affiliated) === '0' ? 'External' : 'GMRIT'),
            r.Branch || '—', r.Term || '—', r.amount || '0',
            Number(r.attended) === 1 ? 'Present' : 'Absent',
        ]);
        const label = eventFilter === 'ALL' ? (session?.dept || 'Department') : eventFilter;
        exportExcelSheet({
            title: `${label} — Registrations`,
            columns: cols,
            rows: data,
            sheetName: 'Registrations',
            filename: `${label.replace(/[^A-Za-z0-9]+/g, '_')}_Registrations.xlsx`,
        });
    };

    const downloadRegsPdf = () => {
        const label = eventFilter === 'ALL' ? `${scopeTitle} — All Registrations` : `${eventFilter} — Attendance & Registrations`;
        const cols = ['S.No', 'Event', 'Team ID', 'Team', 'Name', 'Email', 'Mobile', 'College / Branch', 'Sign'];
        const data = filteredRows.map((r, i) => [
            i + 1, r.Eventname, r.teamId, r.Teamname, r.name, r.email, r.mobile,
            `${r.College || 'GMRIT'} / ${r.Branch || '—'}`, '',
        ]);
        exportPrintablePdf({
            title: label,
            metaLines: [`Showing ${filteredRows.length} participant(s)`],
            columns: cols,
            rows: data,
            onBusy: setPdfBusy,
        });
    };

    // Scoped saves (SOP + safe event details)
    const uploadSop = async (e) => {
        e.preventDefault();
        if (!sopFile || !draft?.name) { notify('Choose a PDF file first.', 'error'); return; }
        setUploadingSop(true);
        try {
            const fd = new FormData();
            fd.append('event_name', draft.name);
            fd.append('sop_file', sopFile);
            const res = await axios.post(`${API}/coord_upload_sop.php`, fd, {
                headers: { 'X-Coord-Token': session.token, 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.status === 'success') {
                notify('SOP PDF updated live.', 'ok');
                setSopFile(null);
                loadData();
            } else {
                notify(res.data?.message || 'Could not upload SOP.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'SOP upload failed.', 'error');
        }
        setUploadingSop(false);
    };

    const saveEventDetails = async (e) => {
        e.preventDefault();
        if (!draft?.name) return;
        setSavingEvent(true);
        try {
            const res = await axios.post(`${API}/coord_event_update.php`, {
                event_name: draft.name,
                fields: {
                    description: draft.description,
                    date: draft.date,
                    duration: draft.duration,
                    overnight: draft.overnight,
                    rounds: draft.rounds,
                    requirements: draft.requirements,
                    facultyCoordinators: draft.facultyCoordinators,
                    studentCoordinators: draft.studentCoordinators,
                },
            }, { headers: { 'X-Coord-Token': session.token } });
            if (res.data?.status === 'success') {
                notify('Event details updated live.', 'ok');
                loadData();
            } else {
                notify(res.data?.message || 'Could not save event details.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not save event details.', 'error');
        }
        setSavingEvent(false);
    };

    const toggleAttendance = async (ids, nextPresent) => {
        if (!ids.length) return;
        try {
            const res = await axios.post(`${API}/coord_attendance.php`, { ids, attended: nextPresent }, {
                headers: { 'X-Coord-Token': session.token },
            });
            if (res.data?.status === 'success') {
                const idSet = new Set(ids.map(Number));
                setRows((prev) => (prev || []).map((r) => (idSet.has(Number(r.id)) ? { ...r, attended: nextPresent ? 1 : 0 } : r)));
                notify(nextPresent ? 'Marked Present.' : 'Marked Pending.', 'ok');
            } else {
                notify(res.data?.message || 'Could not update attendance.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not update attendance.', 'error');
        }
    };

    const submitPasswordChange = async (e) => {
        e.preventDefault();
        if (pwForm.new_password !== pwForm.confirm) {
            notify('New passwords do not match.', 'error');
            return;
        }
        try {
            const res = await axios.post(`${API}/coord_change_password.php`, {
                current_password: pwForm.current_password,
                new_password: pwForm.new_password,
            }, { headers: { 'X-Coord-Token': session.token } });
            if (res.data?.status === 'success') {
                notify('Password updated.', 'ok');
                setPwOpen(false);
                setPwForm({ current_password: '', new_password: '', confirm: '' });
            } else {
                notify(res.data?.message || 'Could not update password.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not update password.', 'error');
        }
    };

    if (!session) {
        return (
            <main className="cd-page">
                <form className="cd-card cd-login" onSubmit={signIn}>
                    <p className="cd-eyebrow">STEPCONE 2027</p>
                    <h1>SPOC Dashboard Login</h1>
                    <p className="cd-sub">
                        Direct sign-in for Department SPOCs (including the 4 CSE Allied SPOCs) to view event counts, downloads, and SOP updates.
                    </p>
                    <label htmlFor="spoc-login-user">
                        Username
                        <input id="spoc-login-user" name="username" value={form.username}
                            onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="username" required />
                    </label>
                    <label htmlFor="spoc-login-pass">
                        Password
                        <input id="spoc-login-pass" name="password" type="password" value={form.password}
                            onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" required />
                    </label>
                    {error && <p className="cd-error" role="alert">{error}</p>}
                    <button type="submit" className="cd-btn" style={{ marginTop: 12 }} disabled={busy}>
                        {busy ? 'Signing in…' : 'Sign in to SPOC Dashboard'}
                    </button>
                    <Link className="cd-linkbtn" to="/">← Return to main website</Link>
                </form>
            </main>
        );
    }

    return (
        <main className="cd-page">
            {pdfBusy && (
                <div className="sc-pdf-loader-bg" role="status" aria-live="polite">
                    <div className="sc-pdf-loader-card">
                        <div className="sc-ring-3d" />
                        <strong>Generating PDF report…</strong>
                    </div>
                </div>
            )}

            <div className="cd-wide">
                <header className="cd-head">
                    <div>
                        <p className="cd-eyebrow">{scopeTitle} · {session.name}</p>
                        <h1>SPOC Management Console</h1>
                        <p className="cd-sub">
                            {rows === null
                                ? 'Loading department data…'
                                : `Managing ${deptEvents.length} department event${deptEvents.length === 1 ? '' : 's'} · ${totals.totalTeams} team${totals.totalTeams === 1 ? '' : 's'} · ${totals.totalParticipants} participant${totals.totalParticipants === 1 ? '' : 's'}`}
                        </p>
                    </div>
                    <div className="cd-actions">
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={loadData}>Refresh</button>
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPwOpen(true)}>Change password</button>
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={signOut}>Sign out</button>
                    </div>
                </header>

                <div className="cd-kpis">
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">Department Events</p>
                        <p className="cd-kpi-val">{deptEvents.length}</p>
                        <p className="cd-kpi-sub">{session.dept || 'Event scope'}</p>
                    </div>
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">Registered Teams</p>
                        <p className="cd-kpi-val">{totals.totalTeams}</p>
                        <p className="cd-kpi-sub">Paid entries only</p>
                    </div>
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">Total Participants</p>
                        <p className="cd-kpi-val">{totals.totalParticipants}</p>
                        <p className="cd-kpi-sub">{totals.internal} Internal · {totals.external} External</p>
                    </div>
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">SOP Rulebooks Ready</p>
                        <p className="cd-kpi-val">{deptEvents.filter((e) => !!e.ruleBook).length}/{deptEvents.length}</p>
                        <p className="cd-kpi-sub">Click &quot;Update Event &amp; SOP&quot; to upload</p>
                    </div>
                </div>

                <nav className="cd-tabs" aria-label="SPOC sections">
                    <button type="button" className={`cd-tab ${tab === 'overview' ? 'is-active' : ''}`} onClick={() => setTab('overview')}>
                        Events &amp; Counts ({deptEvents.length})
                    </button>
                    <button type="button" className={`cd-tab ${tab === 'registrations' ? 'is-active' : ''}`} onClick={() => setTab('registrations')}>
                        Registrations &amp; Exports ({totals.totalParticipants})
                    </button>
                    <button type="button" className={`cd-tab ${tab === 'manage' ? 'is-active' : ''}`} onClick={() => setTab('manage')}>
                        Update Event Details &amp; SOPs
                    </button>
                </nav>

                {tab === 'overview' && (
                    <section>
                        <div className="cd-toolbar">
                            <button type="button" className="cd-btn cd-btn--green cd-toolbar-btn" onClick={downloadCountsExcel} disabled={!deptEvents.length}>
                                Download Counts Excel
                            </button>
                            <button type="button" className="cd-btn cd-toolbar-btn" onClick={downloadCountsPdf} disabled={!deptEvents.length}>
                                Download Counts PDF
                            </button>
                        </div>
                        <div className="cd-table-wrap">
                            <table className="cd-table">
                                <thead>
                                    <tr>
                                        <th>S.No</th><th>Category</th><th>Event Name</th><th>Fee</th><th>Target</th>
                                        <th>Teams</th><th>Participants</th><th>Internal</th><th>External</th><th>SOP</th><th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deptEvents.length === 0 ? (
                                        <tr><td colSpan="11" className="cd-empty">{rows === null ? 'Loading…' : 'No events mapped to this department.'}</td></tr>
                                    ) : deptEvents.map((ev, idx) => {
                                        const sopUrl = resolveRuleBookUrl(ev.ruleBook);
                                        return (
                                            <tr key={ev.name}>
                                                <td>{idx + 1}</td>
                                                <td><span className="cd-badge">{String(ev._category || '').toUpperCase()}</span></td>
                                                <td className="cd-wrap"><strong>{ev.name}</strong></td>
                                                <td>{ev.registrationClosed ? 'Closed' : `₹${ev.registrationFee ?? 0}`}</td>
                                                <td>{ev.teamTarget ?? '—'}</td>
                                                <td><strong>{ev._counts?.teams ?? 0}</strong></td>
                                                <td><strong>{ev._counts?.participants ?? 0}</strong></td>
                                                <td>{ev._counts?.internal ?? 0}</td>
                                                <td>{ev._counts?.external ?? 0}</td>
                                                <td>
                                                    {sopUrl
                                                        ? <a href={sopUrl} target="_blank" rel="noopener noreferrer" className="cd-badge cd-badge--ok" style={{ textDecoration: 'none' }}>View PDF</a>
                                                        : <span className="cd-badge cd-badge--pending">Missing</span>}
                                                </td>
                                                <td className="cd-row-actions">
                                                    <button type="button" onClick={() => { setEventFilter(ev.name); setTab('registrations'); }}>Registrations</button>
                                                    <button type="button" onClick={() => { setEditEventName(ev.name); setTab('manage'); }}>Edit / SOP</button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {tab === 'registrations' && (
                    <section>
                        <div className="cd-toolbar">
                            <select id="spoc-ev-filter" name="eventFilter" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} aria-label="Filter by event">
                                <option value="ALL">All Department Events ({deptEvents.length})</option>
                                {deptEvents.map((e) => <option key={e.name} value={e.name}>{e.name}</option>)}
                            </select>
                            <input id="spoc-reg-search" name="regSearch" type="search" placeholder="Search name, team, email, mobile…"
                                value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search registrations" />
                            <select id="spoc-branch-filter" name="branchFilter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} aria-label="Filter by branch">
                                <option value="ALL">All branches</option>
                                {branchesAvailable.map((b) => <option key={b} value={b}>{b}</option>)}
                            </select>
                            <select id="spoc-type-filter" name="typeFilter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by participant type">
                                <option value="ALL">Internal &amp; External</option>
                                <option value="1">Internal (GMRIT)</option>
                                <option value="0">External</option>
                            </select>
                            <select id="spoc-view-mode" name="viewMode" value={viewMode} onChange={(e) => setViewMode(e.target.value)} aria-label="View mode">
                                <option value="participants">Participant View ({filteredRows.length})</option>
                                <option value="teams">Team View ({groupedTeams.length})</option>
                            </select>
                            <button type="button" className="cd-btn cd-btn--green cd-toolbar-btn" onClick={downloadRegsExcel} disabled={!filteredRows.length}>
                                Download Excel
                            </button>
                            <button type="button" className="cd-btn cd-toolbar-btn" onClick={downloadRegsPdf} disabled={!filteredRows.length}>
                                Download PDF
                            </button>
                            <button type="button" className="cd-btn cd-btn--ghost cd-toolbar-btn"
                                onClick={() => toggleAttendance(filteredRows.map((r) => r.id), true)} disabled={!filteredRows.length}>
                                Mark Shown Present
                            </button>
                        </div>

                        <div className="cd-table-wrap">
                            {viewMode === 'teams' ? (
                                <table className="cd-table">
                                    <thead><tr><th>Team ID</th><th>Team Name</th><th>Event</th><th>College / Type</th><th>Members</th><th>Details</th><th>Team Check-In</th></tr></thead>
                                    <tbody>
                                        {groupedTeams.length === 0 ? (
                                            <tr><td colSpan="7" className="cd-empty">{rows === null ? 'Loading…' : 'No matching teams yet.'}</td></tr>
                                        ) : groupedTeams.map((t) => {
                                            const allPresent = t.members.length > 0 && t.members.every((m) => Number(m.attended) === 1);
                                            return (
                                                <tr key={`${t.Eventname}-${t.teamId}-${t.Teamname}`}>
                                                    <td><code>{t.teamId}</code></td>
                                                    <td><strong>{t.Teamname}</strong></td>
                                                    <td className="cd-wrap">{t.Eventname}</td>
                                                    <td>{t.College} ({t.Affiliated})</td>
                                                    <td>{t.members.length}</td>
                                                    <td className="cd-wrap">{t.members.map((m) => `${m.name} (${m.Branch || '—'}, ${m.mobile || '—'})`).join(' · ')}</td>
                                                    <td className="cd-row-actions">
                                                        <button type="button" className={allPresent ? 'cd-yes' : ''}
                                                            onClick={() => toggleAttendance(t.members.map((m) => m.id), !allPresent)}>
                                                            {allPresent ? 'Present ✓' : 'Mark Team'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <table className="cd-table">
                                    <thead><tr><th>S.No</th><th>Event</th><th>Team ID</th><th>Team</th><th>Name</th><th>Email</th><th>Mobile</th><th>College</th><th>Branch</th><th>Term</th><th>Attendance</th></tr></thead>
                                    <tbody>
                                        {filteredRows.length === 0 ? (
                                            <tr><td colSpan="11" className="cd-empty">{rows === null ? 'Loading…' : 'No matching registrations yet.'}</td></tr>
                                        ) : filteredRows.map((r, i) => {
                                            const present = Number(r.attended) === 1;
                                            return (
                                                <tr key={`${r.teamId}-${r.email}-${i}`}>
                                                    <td>{i + 1}</td>
                                                    <td className="cd-wrap">{r.Eventname}</td>
                                                    <td><code>{r.teamId}</code></td>
                                                    <td>{r.Teamname}</td>
                                                    <td>{r.name}</td>
                                                    <td>{r.email}</td>
                                                    <td>{r.mobile}</td>
                                                    <td>{r.College || 'GMRIT'}</td>
                                                    <td>{r.Branch || '—'}</td>
                                                    <td>{r.Term || '—'}</td>
                                                    <td className="cd-row-actions">
                                                        <button type="button" className={present ? 'cd-yes' : ''}
                                                            onClick={() => toggleAttendance([r.id], !present)}>
                                                            {present ? 'Present ✓' : 'Mark Present'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </section>
                )}

                {tab === 'manage' && draft && (
                    <section className="cd-card">
                        <div className="cd-head" style={{ marginBottom: 12 }}>
                            <div>
                                <h2>Update Department Event &amp; SOP Rulebook</h2>
                                <p className="cd-sub" style={{ marginBottom: 0 }}>
                                    Scoped editing: update SOP PDFs, descriptions, schedule, rounds, requirements, and coordinator contacts for your department.
                                    Fees, prizes, and global controls remain Admin-managed.
                                </p>
                            </div>
                        </div>

                        <label htmlFor="spoc-edit-select" style={{ maxWidth: 480 }}>
                            Select Event to Update
                            <select id="spoc-edit-select" name="editEvent" value={editEventName} onChange={(e) => setEditEventName(e.target.value)}>
                                {deptEvents.map((e) => <option key={e.name} value={e.name}>{e.name}</option>)}
                            </select>
                        </label>

                        {/* SOP Upload Box */}
                        <form className="cd-sublist-box" onSubmit={uploadSop}>
                            <h2 style={{ fontSize: '.98rem', marginBottom: 6 }}>Rulebook / SOP PDF</h2>
                            <p className="cd-sub" style={{ margin: '0 0 10px' }}>
                                Current SOP:{' '}
                                {draft.ruleBook
                                    ? <a href={resolveRuleBookUrl(draft.ruleBook)} target="_blank" rel="noopener noreferrer">{draft.ruleBook}</a>
                                    : <span>None uploaded yet</span>}
                            </p>
                            <div className="cd-actions">
                                <input id="spoc-sop-file" name="sop_file" type="file" accept="application/pdf,.pdf"
                                    onChange={(e) => setSopFile(e.target.files?.[0] || null)} style={{ maxWidth: 340 }} />
                                <button type="submit" className="cd-btn" disabled={uploadingSop || !sopFile}>
                                    {uploadingSop ? 'Uploading PDF…' : 'Upload & Replace SOP PDF'}
                                </button>
                            </div>
                        </form>

                        {/* Allowed Event Details Form */}
                        <form onSubmit={saveEventDetails} style={{ marginTop: 16 }}>
                            <div className="cd-grid">
                                <label htmlFor="ev-date">
                                    Event Date / Slot
                                    <input id="ev-date" name="date" value={draft.date}
                                        onChange={(e) => setDraft({ ...draft, date: e.target.value })} placeholder="e.g. 29 Jan 2027" />
                                </label>
                                <label htmlFor="ev-duration">
                                    Duration / Timings
                                    <input id="ev-duration" name="duration" value={draft.duration}
                                        onChange={(e) => setDraft({ ...draft, duration: e.target.value })} placeholder="e.g. 10:00 AM – 4:00 PM" />
                                </label>
                            </div>

                            <label className="cd-check" htmlFor="ev-overnight">
                                <input id="ev-overnight" name="overnight" type="checkbox" checked={draft.overnight}
                                    onChange={(e) => setDraft({ ...draft, overnight: e.target.checked })} />
                                Overnight event
                            </label>

                            <label htmlFor="ev-desc">
                                Event Description
                                <textarea id="ev-desc" name="description" rows="4" value={draft.description}
                                    onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                            </label>

                            <div className="cd-sublist-box">
                                <div className="cd-head" style={{ marginBottom: 8 }}>
                                    <strong style={{ fontSize: '.92rem' }}>Rounds ({draft.rounds.length})</strong>
                                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 12px' }}
                                        onClick={() => setDraft({ ...draft, rounds: [...draft.rounds, { name: '', details: '' }] })}>+ Add Round</button>
                                </div>
                                {draft.rounds.map((r, i) => (
                                    <div key={i} className="cd-grid" style={{ marginBottom: 8, alignItems: 'end' }}>
                                        <label htmlFor={`round-n-${i}`}>
                                            Round Title
                                            <input id={`round-n-${i}`} name={`round_name_${i}`} value={r.name}
                                                onChange={(e) => setDraft({ ...draft, rounds: draft.rounds.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x) })} />
                                        </label>
                                        <label htmlFor={`round-d-${i}`}>
                                            Details
                                            <input id={`round-d-${i}`} name={`round_details_${i}`} value={r.details}
                                                onChange={(e) => setDraft({ ...draft, rounds: draft.rounds.map((x, idx) => idx === i ? { ...x, details: e.target.value } : x) })} />
                                        </label>
                                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '8px 12px', justifySelf: 'start' }}
                                            onClick={() => setDraft({ ...draft, rounds: draft.rounds.filter((_, idx) => idx !== i) })}>Remove</button>
                                    </div>
                                ))}
                            </div>

                            <label htmlFor="ev-reqs">
                                Requirements / Rules (one per line)
                                <textarea id="ev-reqs" name="requirements" rows="3" value={draft.requirements.join('\n')}
                                    onChange={(e) => setDraft({ ...draft, requirements: e.target.value.split(/\r?\n/) })} />
                            </label>

                            <div className="cd-sublist-box">
                                <div className="cd-head" style={{ marginBottom: 8 }}>
                                    <strong style={{ fontSize: '.92rem' }}>Student Coordinators ({draft.studentCoordinators.length})</strong>
                                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 12px' }}
                                        onClick={() => setDraft({ ...draft, studentCoordinators: [...draft.studentCoordinators, { name: '', details: '' }] })}>+ Add Student Coord</button>
                                </div>
                                {draft.studentCoordinators.map((p, i) => (
                                    <div key={i} className="cd-grid" style={{ marginBottom: 8, alignItems: 'end' }}>
                                        <label htmlFor={`sc-n-${i}`}>
                                            Name
                                            <input id={`sc-n-${i}`} name={`sc_name_${i}`} value={p.name}
                                                onChange={(e) => setDraft({ ...draft, studentCoordinators: draft.studentCoordinators.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x) })} />
                                        </label>
                                        <label htmlFor={`sc-d-${i}`}>
                                            Branch &amp; Phone
                                            <input id={`sc-d-${i}`} name={`sc_det_${i}`} value={p.details} placeholder="e.g. CSE · 9876543210"
                                                onChange={(e) => setDraft({ ...draft, studentCoordinators: draft.studentCoordinators.map((x, idx) => idx === i ? { ...x, details: e.target.value } : x) })} />
                                        </label>
                                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '8px 12px', justifySelf: 'start' }}
                                            onClick={() => setDraft({ ...draft, studentCoordinators: draft.studentCoordinators.filter((_, idx) => idx !== i) })}>Remove</button>
                                    </div>
                                ))}
                            </div>

                            <div className="cd-sublist-box">
                                <div className="cd-head" style={{ marginBottom: 8 }}>
                                    <strong style={{ fontSize: '.92rem' }}>Faculty Coordinators ({draft.facultyCoordinators.length})</strong>
                                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 12px' }}
                                        onClick={() => setDraft({ ...draft, facultyCoordinators: [...draft.facultyCoordinators, { name: '', details: '', photo: '' }] })}>+ Add Faculty Coord</button>
                                </div>
                                {draft.facultyCoordinators.map((p, i) => (
                                    <div key={i} className="cd-grid" style={{ marginBottom: 8, alignItems: 'end' }}>
                                        <label htmlFor={`fc-n-${i}`}>
                                            Name
                                            <input id={`fc-n-${i}`} name={`fc_name_${i}`} value={p.name}
                                                onChange={(e) => setDraft({ ...draft, facultyCoordinators: draft.facultyCoordinators.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x) })} />
                                        </label>
                                        <label htmlFor={`fc-d-${i}`}>
                                            Designation / Dept / Phone
                                            <input id={`fc-d-${i}`} name={`fc_det_${i}`} value={p.details}
                                                onChange={(e) => setDraft({ ...draft, facultyCoordinators: draft.facultyCoordinators.map((x, idx) => idx === i ? { ...x, details: e.target.value } : x) })} />
                                        </label>
                                        <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '8px 12px', justifySelf: 'start' }}
                                            onClick={() => setDraft({ ...draft, facultyCoordinators: draft.facultyCoordinators.filter((_, idx) => idx !== i) })}>Remove</button>
                                    </div>
                                ))}
                            </div>

                            <div className="cd-actions" style={{ marginTop: 16 }}>
                                <button type="submit" className="cd-btn" disabled={savingEvent}>
                                    {savingEvent ? 'Saving changes…' : 'Save Event Details'}
                                </button>
                            </div>
                        </form>
                    </section>
                )}
            </div>

            {pwOpen && (
                <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="spoc-pw-title">
                    <form className="sc-modal" onSubmit={submitPasswordChange}>
                        <h2 id="spoc-pw-title">Change SPOC Password</h2>
                        <label htmlFor="spoc-cur-pw">
                            Current Password
                            <input id="spoc-cur-pw" name="current_password" type="password" required
                                value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} />
                        </label>
                        <label htmlFor="spoc-new-pw">
                            New Password (min 8 chars)
                            <input id="spoc-new-pw" name="new_password" type="password" required minLength={8}
                                value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} />
                        </label>
                        <label htmlFor="spoc-cfm-pw">
                            Confirm New Password
                            <input id="spoc-cfm-pw" name="confirm" type="password" required minLength={8}
                                value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                        </label>
                        <div className="cd-actions" style={{ marginTop: 16 }}>
                            <button type="submit" className="cd-btn">Update Password</button>
                            <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPwOpen(false)}>Cancel</button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
};

export default SpocDashboard;
