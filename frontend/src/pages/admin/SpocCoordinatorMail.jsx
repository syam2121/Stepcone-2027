import { useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';

const API = `${BASE}stepcone_backend/api/coord_mail.php`;

const fmtSec = (sec) => {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
};

const GROUP_LABELS = {
    coordinators_student: 'Student Event Coordinators Only',
    coordinators_faculty: 'Faculty Event Coordinators Only',
    coordinators_all: 'All Event Coordinators (Faculty + Student)',
};

const ALL_COORD_BRANCHES = ['CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'CIVIL', 'MECH', 'ECE', 'EEE', 'BSH'];
const SOAC_COORD_BRANCHES = ['CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS'];

// SPOC dashboard tab: send live event-wise registration counts + CSV participant sheets
// strictly to coordinators of their assigned events within this SPOC's department.
export default function SpocCoordinatorMail({ token, scopeTitle, dept = '', deptEvents = [], initialEvent = '' }) {
    const [group, setGroup] = useState('coordinators_all');
    const [eventFilter, setEventFilter] = useState(initialEvent || '');
    const [branchFilter, setBranchFilter] = useState('ALL');
    const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [attachMode, setAttachMode] = useState('event'); // event | dept | both | none
    const [note, setNote] = useState('');
    const [sendAsGroup, setSendAsGroup] = useState(true);
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState(null);
    const [selected, setSelected] = useState({});
    const [search, setSearch] = useState('');
    const [progress, setProgress] = useState(null);
    const cancelRef = useRef(false);

    // Sync event shortcut when user clicks "Mail Coords" from Events & Counts tab
    const [lastInitial, setLastInitial] = useState(initialEvent || '');
    if ((initialEvent || '') !== lastInitial) {
        setLastInitial(initialEvent || '');
        setEventFilter(initialEvent || '');
        setPreview(null);
    }

    const authHeaders = useMemo(() => ({ 'X-Coord-Token': token }), [token]);
    const branchOptions = useMemo(
        () => (dept === 'CSE/IT/AI&ML/AI&DS' ? SOAC_COORD_BRANCHES : ALL_COORD_BRANCHES),
        [dept]
    );

    const previewRecipients = async () => {
        setBusy(true);
        try {
            const res = await axios.post(
                API,
                {
                    recipient_group: group,
                    event_name: eventFilter,
                    branch_filter: branchFilter,
                    report_date: reportDate,
                    attach_mode: attachMode,
                    custom_note: note,
                    preview: true,
                },
                { headers: authHeaders }
            );
            if (res.data?.status === 'success') {
                setPreview(res.data);
                const nextSel = {};
                (res.data.departments || []).forEach((d) => {
                    (d.recipients || []).forEach((r) => {
                        nextSel[String(r.email).toLowerCase()] = true;
                    });
                });
                setSelected(nextSel);
            } else {
                notify(res.data?.message || 'Could not load coordinator preview.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not preview coordinator emails.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const sendMails = async (onlySelected = false) => {
        const label = GROUP_LABELS[group] || 'Event Coordinators';
        const evTxt = eventFilter ? ` for "${eventFilter}"` : ` across all ${scopeTitle} events`;
        const confirmTxt = onlySelected
            ? `Send live event registration data to the selected coordinator(s)${evTxt}?`
            : `Send live event registration data${evTxt} to ${label}? Each coordinator will receive ONLY their assigned event(s).`;
        if (!window.confirm(confirmTxt)) return;

        cancelRef.current = false;
        setBusy(true);
        try {
            const pRes = await axios.post(
                API,
                {
                    recipient_group: group,
                    event_name: eventFilter,
                    branch_filter: branchFilter,
                    report_date: reportDate,
                    attach_mode: attachMode,
                    custom_note: note,
                    preview: true,
                },
                { headers: authHeaders }
            );
            if (pRes.data?.status !== 'success') {
                notify(pRes.data?.message || 'Could not prepare recipient list.', 'error');
                setBusy(false);
                return;
            }
            setPreview(pRes.data);
            const rawList = [];
            (pRes.data.departments || []).forEach((d) => {
                if ((d.events || 0) === 0) return;
                (d.recipients || []).forEach((r) => {
                    if (onlySelected && !selected[String(r.email).toLowerCase()]) return;
                    rawList.push({
                        name: r.name,
                        email: r.email,
                        role: r.role || '',
                        events: Array.isArray(r.events) ? r.events : [],
                    });
                });
            });

            if (!rawList.length) {
                notify('No matching event coordinators with valid emails found.', 'error');
                setBusy(false);
                return;
            }

            // Group coordinators of the same event set into ONE shared To: email thread
            const queue = [];
            if (sendAsGroup) {
                const buckets = new Map();
                rawList.forEach((item) => {
                    const key = [...item.events].sort().join('|') || '__all__';
                    if (!buckets.has(key)) buckets.set(key, { events: item.events, recipients: [] });
                    buckets.get(key).recipients.push({ email: item.email, name: item.name });
                });
                buckets.forEach((b) => {
                    const evLabel = b.events.length === 1 ? b.events[0] : (b.events.length > 1 ? `${b.events.length} Events` : scopeTitle);
                    queue.push({
                        isGroup: true,
                        label: `${evLabel} (${b.recipients.length} recipients)`,
                        events: b.events,
                        recipients: b.recipients,
                    });
                });
            } else {
                rawList.forEach((item) => {
                    queue.push({
                        isGroup: false,
                        label: `${item.name} (${item.email})`,
                        ...item,
                    });
                });
            }

            const startedAt = Date.now();
            let sent = 0;
            let failed = 0;
            const errors = [];
            setProgress({
                active: true,
                total: queue.length,
                done: 0,
                sent: 0,
                failed: 0,
                pct: 0,
                current: queue[0].label,
                elapsedSec: 0,
                etaSec: queue.length * 2.8,
                cancelled: false,
                errors: [],
            });

            for (let i = 0; i < queue.length; i += 1) {
                if (cancelRef.current) {
                    const elapsedSec = (Date.now() - startedAt) / 1000;
                    setProgress((prev) => ({ ...prev, active: false, cancelled: true, elapsedSec, etaSec: 0, current: 'Stopped by SPOC' }));
                    notify(`Stopped sending: ${sent} recipient(s) sent, ${failed} failed before cancel.`, 'error');
                    setBusy(false);
                    return;
                }
                const item = queue[i];
                setProgress((prev) => ({ ...prev, current: item.label }));
                try {
                    const payload = item.isGroup
                        ? {
                            recipient_group: group,
                            event_name: eventFilter,
                            branch_filter: branchFilter,
                            report_date: reportDate,
                            attach_mode: attachMode,
                            custom_note: note,
                            group_mode: true,
                            group_emails: item.recipients,
                            ...(item.events?.length ? { single_events: item.events } : {}),
                        }
                        : {
                            recipient_group: group,
                            event_name: eventFilter,
                            branch_filter: branchFilter,
                            report_date: reportDate,
                            attach_mode: attachMode,
                            custom_note: note,
                            single_email: item.email,
                            single_name: item.name,
                        };
                    const r = await axios.post(API, payload, { headers: authHeaders });
                    if (r.data?.status === 'success') sent += Number(r.data?.sent || (item.isGroup ? item.recipients.length : 1));
                    else {
                        failed += item.isGroup ? item.recipients.length : 1;
                        errors.push(`${item.label}: ${r.data?.message || 'Failed'}`);
                    }
                } catch (err) {
                    failed += item.isGroup ? item.recipients.length : 1;
                    errors.push(`${item.label}: ${err?.response?.data?.message || 'Request failed'}`);
                }
                const done = i + 1;
                const elapsedSec = (Date.now() - startedAt) / 1000;
                const avg = elapsedSec / done;
                const etaSec = Math.max(0, (queue.length - done) * avg);
                const pct = Math.round((done / queue.length) * 100);
                setProgress({
                    active: done < queue.length,
                    total: queue.length,
                    done,
                    sent,
                    failed,
                    pct,
                    current: done < queue.length ? queue[done].label : 'Completed!',
                    elapsedSec,
                    etaSec,
                    cancelled: false,
                    errors: errors.slice(0, 8),
                });
            }

            notify(
                `Finished sending coordinator mail: ${queue.length} ${sendAsGroup ? 'group email(s)' : 'email(s)'} (${sent} recipients)${failed > 0 ? `, ${failed} failed` : ''}.`,
                sent > 0 ? 'ok' : 'error'
            );
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not send coordinator emails.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const previewRows = useMemo(() => {
        if (!preview?.departments) return [];
        const needle = search.trim().toLowerCase();
        const flat = [];
        preview.departments.forEach((d) => {
            (d.recipients || []).forEach((r) => {
                const evList = Array.isArray(r.events) && r.events.length ? r.events : (d.event_names || [d.label]);
                const row = {
                    email: r.email,
                    emailKey: String(r.email).toLowerCase(),
                    name: r.name,
                    role: r.role || '',
                    branch: r.branch || '',
                    source: r.source || '',
                    events: evList,
                    todayTeams: d.today_teams ?? 0,
                    todayPax: d.today_participants ?? 0,
                    teams: d.teams ?? 0,
                    pax: d.participants ?? 0,
                    attachments: d.attachment_names || [],
                };
                if (!needle) flat.push(row);
                else {
                    const hay = `${row.name} ${row.email} ${row.role} ${row.branch} ${row.events.join(' ')}`.toLowerCase();
                    if (hay.includes(needle)) flat.push(row);
                }
            });
        });
        return flat;
    }, [preview, search]);

    const selectedCount = useMemo(
        () => previewRows.filter((r) => Boolean(selected[r.emailKey])).length,
        [previewRows, selected]
    );

    const allTotalCount = useMemo(
        () => Object.values(selected).filter(Boolean).length,
        [selected]
    );

    return (
        <section className="cd-card" aria-label="Send event data to department coordinators">
            <h2>Send Event Data to Event Coordinators</h2>
            <p className="cd-sub" style={{ marginTop: 0 }}>
                Send live paid registration counts (today + total till now) and Excel-ready CSV participant sheets
                strictly to coordinators of <strong>{scopeTitle}</strong>. Each coordinator receives <strong>only their assigned event(s)</strong>.
            </p>

            <div className="cd-grid" style={{ alignItems: 'end' }}>
                <label htmlFor="spoc-cm-group">
                    Send To
                    <select
                        id="spoc-cm-group"
                        value={group}
                        onChange={(e) => { setGroup(e.target.value); setPreview(null); }}
                    >
                        <option value="coordinators_student">Student Event Coordinators Only</option>
                        <option value="coordinators_faculty">Faculty Event Coordinators Only</option>
                        <option value="coordinators_all">All Event Coordinators (Faculty + Student)</option>
                    </select>
                </label>

                <label htmlFor="spoc-cm-event">
                    Event Filter
                    <select
                        id="spoc-cm-event"
                        value={eventFilter}
                        onChange={(e) => { setEventFilter(e.target.value); setPreview(null); }}
                    >
                        <option value="">All Department Events ({deptEvents.length})</option>
                        {deptEvents.map((ev) => (
                            <option key={ev.name} value={ev.name}>{ev.name}</option>
                        ))}
                    </select>
                </label>

                <label htmlFor="spoc-cm-branch">
                    Coordinator Branch
                    <select
                        id="spoc-cm-branch"
                        value={branchFilter}
                        onChange={(e) => { setBranchFilter(e.target.value); setPreview(null); }}
                    >
                        <option value="ALL">All Branches</option>
                        {branchOptions.map((b) => (
                            <option key={b} value={b}>{b}</option>
                        ))}
                    </select>
                </label>

                <label htmlFor="spoc-cm-date">
                    Daily Count Date
                    <input
                        id="spoc-cm-date"
                        type="date"
                        value={reportDate}
                        onChange={(e) => { setReportDate(e.target.value); setPreview(null); }}
                    />
                </label>

                <label htmlFor="spoc-cm-attach">
                    Attachments (Excel-ready CSV)
                    <select
                        id="spoc-cm-attach"
                        value={attachMode}
                        onChange={(e) => { setAttachMode(e.target.value); setPreview(null); }}
                    >
                        <option value="event">Event Summary + Per-Event Participant Sheet</option>
                        <option value="dept">Event Summary + Combined Participant Sheet</option>
                        <option value="both">All (Summary + Combined + Per-Event)</option>
                        <option value="none">No Attachments (Count Table Only)</option>
                    </select>
                </label>

                <label className="cd-check" htmlFor="spoc-cm-group-mode" style={{ gridColumn: '1 / -1', margin: '4px 0 0' }}>
                    <input
                        id="spoc-cm-group-mode"
                        type="checkbox"
                        checked={sendAsGroup}
                        onChange={(e) => setSendAsGroup(e.target.checked)}
                    />
                    <span><strong>Send as Group Mail</strong> (puts all coordinators of the same event together in <code>To:</code> — single thread &amp; much faster)</span>
                </label>

                <label htmlFor="spoc-cm-note" style={{ gridColumn: '1 / -1' }}>
                    Optional Note / Message (shown inside the email above the table)
                    <input
                        id="spoc-cm-note"
                        type="text"
                        placeholder="e.g. Please contact registered teams and confirm readiness before the event."
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                    />
                </label>
            </div>

            <div className="cd-actions" style={{ marginTop: 14, flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="cd-btn cd-btn--ghost" disabled={busy} onClick={previewRecipients}>
                    {busy && !progress?.active ? 'Loading…' : 'Preview Recipients & Counts'}
                </button>
                <button type="button" className="cd-btn cd-btn--green" disabled={busy} onClick={() => sendMails(false)}>
                    {busy && progress?.active ? `Sending… ${progress.pct}%` : busy ? 'Preparing…' : 'Send to All Shown Coordinators'}
                </button>
                {preview && allTotalCount > 0 && (
                    <button
                        type="button"
                        className="cd-btn"
                        style={{ background: '#0284c7', borderColor: '#0284c7', color: '#fff' }}
                        disabled={busy}
                        onClick={() => sendMails(true)}
                    >
                        Send Selected ({allTotalCount})
                    </button>
                )}
                {busy && progress?.active && (
                    <button type="button" className="cd-btn cd-btn--danger" onClick={() => { cancelRef.current = true; }}>
                        Stop Sending
                    </button>
                )}
            </div>

            {progress && (
                <div
                    role="status"
                    aria-live="polite"
                    style={{
                        marginTop: 14,
                        padding: '12px 14px',
                        borderRadius: 10,
                        border: '1px solid var(--ap-line, rgba(148,163,184,0.28))',
                        background: 'var(--ap-panel, rgba(15,23,42,0.45))',
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        <div>
                            <strong style={{ fontSize: '.9rem' }}>
                                {progress.active ? 'Sending coordinator emails…' : progress.cancelled ? 'Sending stopped' : 'All emails processed'}
                            </strong>
                            <div style={{ fontSize: '.78rem', color: 'var(--ap-text-2)' }}>{progress.current}</div>
                        </div>
                        <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--ap-ok, #22c55e)' }}>{progress.pct}%</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: 'rgba(148,163,184,0.22)', overflow: 'hidden' }}>
                        <div
                            style={{
                                height: '100%',
                                width: `${progress.pct}%`,
                                background: progress.failed > 0 && !progress.active ? '#f59e0b' : 'linear-gradient(90deg, #22c55e, #0ea5e9)',
                                transition: 'width .25s ease',
                            }}
                        />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 8, fontSize: '.78rem', color: 'var(--ap-text-2)' }}>
                        <span>
                            Progress: <strong>{progress.done} / {progress.total}</strong> ({progress.sent} sent{progress.failed > 0 ? ` · ${progress.failed} failed` : ''})
                        </span>
                        <span>
                            Elapsed: <strong>{fmtSec(progress.elapsedSec)}</strong>
                            {progress.active ? <> · ETA: <strong>~{fmtSec(progress.etaSec)}</strong> left</> : null}
                        </span>
                    </div>
                    {progress.errors?.length > 0 && (
                        <div style={{ marginTop: 6, fontSize: '.76rem', color: 'var(--ap-red, #ef4444)' }}>
                            {progress.errors.join(' | ')}
                        </div>
                    )}
                </div>
            )}

            {preview && (
                <div style={{ marginTop: 16 }}>
                    {preview.missingEmail > 0 && (
                        <div
                            role="alert"
                            style={{
                                marginBottom: 12,
                                padding: '10px 12px',
                                borderRadius: 8,
                                border: '1px solid rgba(245,158,11,0.45)',
                                background: 'rgba(245,158,11,0.1)',
                                fontSize: '.84rem',
                            }}
                        >
                            <strong>{preview.missingEmail} coordinator(s) skipped (no email resolved):</strong>{' '}
                            {(preview.skippedRecipients || []).map((s) => `${s.name} (${s.event}${s.phone ? ` · ${s.phone}` : ''})`).join(', ')}
                        </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                        <input
                            type="search"
                            placeholder="Filter preview by event, coordinator name, or email…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            style={{ maxWidth: 340, flex: '1 1 220px' }}
                        />
                        <div className="cd-actions" style={{ gap: 6 }}>
                            <span className="cd-badge cd-badge--ok">{previewRows.length} recipient(s) · {selectedCount} shown selected</span>
                            <button
                                type="button"
                                className="cd-btn cd-btn--ghost"
                                style={{ padding: '4px 10px', fontSize: '.78rem' }}
                                onClick={() => {
                                    const next = { ...selected };
                                    previewRows.forEach((r) => { next[r.emailKey] = true; });
                                    setSelected(next);
                                }}
                            >
                                Select Shown
                            </button>
                            <button
                                type="button"
                                className="cd-btn cd-btn--ghost"
                                style={{ padding: '4px 10px', fontSize: '.78rem' }}
                                onClick={() => {
                                    const next = { ...selected };
                                    previewRows.forEach((r) => { delete next[r.emailKey]; });
                                    setSelected(next);
                                }}
                            >
                                Clear Shown
                            </button>
                        </div>
                    </div>

                    <div className="cd-table-wrap">
                        <table className="cd-table">
                            <thead>
                                <tr>
                                    <th style={{ width: 38 }}>Send</th>
                                    <th>Coordinator</th>
                                    <th>Assigned Event(s)</th>
                                    <th>Today (T / P)</th>
                                    <th>Total (T / P)</th>
                                    <th>Attachments</th>
                                </tr>
                            </thead>
                            <tbody>
                                {previewRows.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="cd-empty">
                                            No coordinators match this filter.
                                        </td>
                                    </tr>
                                ) : previewRows.map((r) => (
                                    <tr key={r.emailKey}>
                                        <td style={{ textAlign: 'center' }}>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(selected[r.emailKey])}
                                                aria-label={`Select ${r.name}`}
                                                onChange={(e) => setSelected((prev) => ({ ...prev, [r.emailKey]: e.target.checked }))}
                                            />
                                        </td>
                                        <td className="cd-wrap">
                                            <strong>{r.name}</strong>{r.branch ? <> <span className="cd-badge" style={{ fontSize: '.7rem', padding: '1px 6px' }}>{r.branch}</span></> : null}
                                            <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email}</div>
                                            <div style={{ fontSize: '.72rem', color: 'var(--ap-text-2)' }}>
                                                {r.role}{r.source ? ` · via ${r.source}` : ''}
                                            </div>
                                        </td>
                                        <td className="cd-wrap">
                                            {r.events.map((ev) => (
                                                <div key={ev} style={{ fontSize: '.82rem', marginBottom: 2 }}>• {ev}</div>
                                            ))}
                                        </td>
                                        <td style={{ whiteSpace: 'nowrap' }}>{r.todayTeams} / {r.todayPax}</td>
                                        <td style={{ whiteSpace: 'nowrap' }}><strong>{r.teams} / {r.pax}</strong></td>
                                        <td className="cd-wrap" style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>
                                            {r.attachments.length ? `${r.attachments.length} CSV file(s)` : 'None'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </section>
    );
}
