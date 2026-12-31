import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { APP_BASE, BASE } from '../../utils/paths.js';
import { exportExcelSheet } from '../../utils/exportTools.js';
import { loadEventsCatalog } from './components/eventsCatalog.js';
import './Spoc.css';
import './AdminTheme.css';
import useLiveRefresh from '../../utils/useLiveRefresh.js';

const API = `${BASE}stepcone_backend/sc_coordinators.php`;
const DEPTS = ['CIVIL', 'MECH', 'ECE', 'EEE', 'CSE/IT/AI&ML/AI&DS', 'CENTRAL'];
const CSE_SLOTS = ['CSE', 'IT', 'AI&ML', 'AI&DS'];
const COVERAGE_SLOTS = [
    { key: 'CENTRAL', dept: 'CENTRAL', sub_dept: '', label: 'CENTRAL Events SPOC' },
    { key: 'CIVIL', dept: 'CIVIL', sub_dept: '', label: 'CIVIL SPOC' },
    { key: 'MECH', dept: 'MECH', sub_dept: '', label: 'MECH SPOC' },
    { key: 'ECE', dept: 'ECE', sub_dept: '', label: 'ECE SPOC' },
    { key: 'EEE', dept: 'EEE', sub_dept: '', label: 'EEE SPOC' },
    { key: 'CSE-CSE', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'CSE', label: 'CSE Allied · CSE' },
    { key: 'CSE-IT', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'IT', label: 'CSE Allied · IT' },
    { key: 'CSE-AIML', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'AI&ML', label: 'CSE Allied · AI&ML' },
    { key: 'CSE-AIDS', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'AI&DS', label: 'CSE Allied · AI&DS' },
];
const COORD_BRANCHES = ['CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'CIVIL', 'MECH', 'ECE', 'EEE', 'BSH'];
const EMPTY = { id: 0, dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'CSE', username: '', name: '', email: '', mobile: '', password: '' };

const genPass = () => Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (n) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 56]
).join('');

// Admin SPOCs manager: department-level SPOCs (with 4 SPOCs managing all CSE/IT/AI&ML/AI&DS allied events).
const AdminSpocs = () => {
    const [list, setList] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [search, setSearch] = useState('');
    const [deptFilter, setDeptFilter] = useState('ALL');
    const [credModal, setCredModal] = useState(null);   // { title, username, password, dept, sub_dept }
    const [confirmModal, setConfirmModal] = useState(null); // { title, message, onConfirm, danger? }
    const [pwModal, setPwModal] = useState(null);       // { row, password }

    // Dept count email sender
    const [mailDept, setMailDept] = useState('ALL');
    const [mailBranch, setMailBranch] = useState('ALL');
    const [mailGroup, setMailGroup] = useState('all'); // all | faculty | student | portal | coordinators_all | coordinators_faculty | coordinators_student | convenors | official | custom
    const [mailCustomEmails, setMailCustomEmails] = useState('');
    const [mailNote, setMailNote] = useState('');
    const [mailEvent, setMailEvent] = useState('');
    const [mailDate, setMailDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [mailAttach, setMailAttach] = useState('dept'); // dept | event | both | none
    const [mailGroupMode, setMailGroupMode] = useState(true); // send ONE shared email per event/dept in To:
    const [mailBusy, setMailBusy] = useState(false);
    const [mailPreview, setMailPreview] = useState(null);
    const [mailSelected, setMailSelected] = useState({}); // email -> bool
    const [mailPreviewQuery, setMailPreviewQuery] = useState('');
    const [mailProgress, setMailProgress] = useState(null); // { active, total, done, sent, failed, pct, current, elapsedSec, etaSec, cancelled, errors }
    const mailCancelRef = useRef(false);
    const [eventCatalog, setEventCatalog] = useState([]);

    const load = useCallback(async () => {
        try {
            const res = await axios.post(API, { action: 'list' });
            setList(res.data?.status === 'success' ? res.data.coordinators : []);
            if (res.data?.status !== 'success') notify(res.data?.message || 'Could not load SPOCs.', 'error');
        } catch {
            setList([]);
            notify('Could not load SPOCs.', 'error');
        }
    }, []);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { loadEventsCatalog().then((c) => setEventCatalog(c.flatEvents || [])).catch(() => {}); }, []);
    useLiveRefresh(load, { everyMs: 60000 });

    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const payload = {
                action: 'save',
                ...form,
                sub_dept: form.dept === 'CSE/IT/AI&ML/AI&DS' ? (form.sub_dept || '') : '',
                event_name: form.dept === 'CSE/IT/AI&ML/AI&DS' && form.sub_dept
                    ? `${form.dept} (${form.sub_dept})`
                    : form.dept,
            };
            const res = await axios.post(API, payload);
            if (res.data?.status === 'success') {
                if (res.data.password) {
                    setCredModal({
                        title: form.id ? 'Updated SPOC Password' : 'SPOC Account Ready',
                        username: res.data.username,
                        password: res.data.password,
                        dept: form.dept,
                        sub_dept: payload.sub_dept,
                    });
                } else {
                    notify('SPOC saved.', 'ok');
                }
                setForm(EMPTY);
                load();
            } else {
                notify(res.data?.message || 'Could not save.', 'error');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not save.', 'error');
        }
        setBusy(false);
    };

    const decide = (c, action) => {
        const approve = action === 'approve';
        setConfirmModal({
            title: approve ? 'Approve SPOC request' : 'Reject SPOC request',
            message: approve
                ? `Approve ${c.name} (${c.username}) as SPOC for ${c.dept || c.event_name}?`
                : `Reject the SPOC access request from ${c.name} (${c.username})?`,
            danger: !approve,
            onConfirm: async () => {
                setConfirmModal(null);
                try {
                    const res = await axios.post(API, { action, id: c.id });
                    notify(res.data?.message || 'Done.', res.data?.status === 'success' ? 'ok' : 'error');
                    load();
                } catch { notify('Could not save decision.', 'error'); }
            },
        });
    };

    const remove = (c) => {
        setConfirmModal({
            title: 'Remove SPOC account',
            message: `Remove ${c.username} (${c.dept || c.event_name})? They will no longer be able to sign into the SPOC Dashboard.`,
            danger: true,
            onConfirm: async () => {
                setConfirmModal(null);
                try {
                    await axios.post(API, { action: 'delete', id: c.id });
                    notify('Removed.', 'ok');
                    load();
                } catch { notify('Could not remove SPOC.', 'error'); }
            },
        });
    };

    const submitPwReset = async (e) => {
        e.preventDefault();
        if (!pwModal) return;
        const c = pwModal.row;
        const nextPw = pwModal.password.trim() || genPass();
        if (nextPw.length < 6) {
            notify('Password must be at least 6 characters.', 'error');
            return;
        }
        try {
            const res = await axios.post(API, {
                action: 'save',
                id: c.id,
                username: c.username,
                name: c.name,
                dept: c.dept || 'CSE/IT/AI&ML/AI&DS',
                sub_dept: c.sub_dept || '',
                event_name: c.event_name || c.dept,
                email: c.email || '',
                mobile: c.mobile || '',
                password: nextPw,
            });
            setPwModal(null);
            if (res.data?.status === 'success') {
                setCredModal({
                    title: 'Password Reset',
                    username: c.username,
                    password: nextPw,
                    dept: c.dept || c.event_name,
                    sub_dept: c.sub_dept || '',
                });
            } else {
                notify(res.data?.message || 'Could not change password.', 'error');
            }
        } catch {
            notify('Could not change password.', 'error');
        }
    };

    const pending = useMemo(() => (list || []).filter((c) => c.status === 'pending'), [list]);
    const others = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return (list || []).filter((c) => {
            if (c.status === 'pending') return false;
            const d = c.dept || c.event_name || '';
            if (deptFilter !== 'ALL' && d !== deptFilter) return false;
            if (!needle) return true;
            return [c.name, c.username, c.email, c.mobile, c.dept, c.sub_dept, c.event_name]
                .some((v) => String(v || '').toLowerCase().includes(needle));
        });
    }, [list, search, deptFilter]);

    const approvedList = useMemo(() => (list || []).filter((c) => (c.status || 'approved') === 'approved'), [list]);
    const slotCount = (slot) => approvedList.filter((c) => {
        const d = c.dept || '';
        if (slot.sub_dept) return d === slot.dept && (c.sub_dept || '').toUpperCase() === slot.sub_dept.toUpperCase();
        return d === slot.dept;
    }).length;

    const prefillSlot = (slot) => {
        const slug = (slot.sub_dept || slot.dept).toLowerCase().replace(/[^a-z0-9]+/g, '');
        setForm({
            id: 0,
            dept: slot.dept,
            sub_dept: slot.sub_dept || '',
            username: `spoc_${slug}`,
            name: `${slot.sub_dept || slot.dept} SPOC`,
            email: '',
            mobile: '',
            password: '',
        });
        document.getElementById('spoc-form-name')?.focus();
    };

    const exportSpocs = () => {
        exportExcelSheet({
            title: 'Department SPOCs Directory',
            columns: ['Department', 'Sub-Role', 'Name', 'Username', 'Email', 'Mobile', 'Status'],
            rows: others.map((c) => [c.dept || c.event_name, c.sub_dept || '—', c.name, c.username, c.email || '', c.mobile || '', c.status || 'approved']),
            sheetName: 'SPOCs',
            filename: 'STEPCONE_SPOCs_Directory.xlsx',
        });
    };

    const mailEventOptions = useMemo(() => {
        if (mailDept === 'ALL') return eventCatalog;
        return eventCatalog.filter((e) => String(e.dept || '').toUpperCase() === mailDept.toUpperCase());
    }, [eventCatalog, mailDept]);

    const previewDeptMail = async () => {
        setMailBusy(true);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/sc_spoc_count_mail.php`, {
                dept: mailDept,
                branch_filter: mailBranch,
                recipient_group: mailGroup,
                custom_emails: mailCustomEmails,
                custom_note: mailNote,
                event_name: mailEvent,
                report_date: mailDate,
                attach_mode: mailAttach,
                preview: true,
            });
            if (res.data?.status === 'success') {
                setMailPreview(res.data);
                const sel = {};
                (res.data.departments || []).forEach((d) => {
                    (d.recipients || []).forEach((r) => { sel[String(r.email).toLowerCase()] = true; });
                });
                setMailSelected(sel);
            } else notify(res.data?.message || 'Could not load preview.', 'error');
        } catch {
            notify('Could not preview count email.', 'error');
        } finally {
            setMailBusy(false);
        }
    };

    const fmtSec = (sec) => {
        const s = Math.max(0, Math.round(sec || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
    };

    const sendDeptMail = async (overrideGroup = null, onlySelected = false) => {
        const activeGroup = overrideGroup || mailGroup;
        if (overrideGroup) setMailGroup(overrideGroup);
        const groupLabel = {
            all: 'Faculty + Student SPOCs',
            faculty: 'Faculty SPOCs only',
            student: 'Student SPOCs only',
            portal: 'SPOC Portal login accounts',
            convenors: 'Faculty Convenors & Co-Convenor',
            official: 'Official Mail (stepcone@gmrit.edu.in)',
            custom: 'Custom email(s)',
            coordinators_all: 'All Event Coordinators (Faculty + Student — Event-Wise)',
            coordinators_faculty: 'Faculty Event Coordinators Only (Event-Wise)',
            coordinators_student: 'Student Event Coordinators Only (Event-Wise)',
        }[activeGroup] || 'SPOCs';
        if (activeGroup === 'custom' && !mailCustomEmails.trim()) {
            notify('Please enter at least one email address in Custom / Additional Emails.', 'error');
            return;
        }
        const isCoord = activeGroup.startsWith('coordinators_');
        const targetLabel = mailDept === 'ALL'
            ? (isCoord ? 'all departments (each coordinator receives ONLY their assigned event(s))' : 'all departments (each SPOC gets their own; CSE Allied gets combined allied events)')
            : mailDept;
        const evLabel = mailEvent ? ` for "${mailEvent}"` : '';
        if (!window.confirm(`Send live registration count email${evLabel} to ${groupLabel} of ${targetLabel}?`)) return;

        mailCancelRef.current = false;
        setMailBusy(true);
        try {
            const pRes = await axios.post(`${BASE}stepcone_backend/sc_spoc_count_mail.php`, {
                dept: mailDept,
                branch_filter: mailBranch,
                recipient_group: activeGroup,
                custom_emails: mailCustomEmails,
                custom_note: mailNote,
                event_name: mailEvent,
                report_date: mailDate,
                attach_mode: mailAttach,
                preview: true,
            });
            if (pRes.data?.status !== 'success') {
                notify(pRes.data?.message || 'Could not prepare recipient list.', 'error');
                setMailBusy(false);
                return;
            }
            setMailPreview(pRes.data);
            const rawList = [];
            (pRes.data.departments || []).forEach((d) => {
                if ((d.events || 0) === 0) return;
                (d.recipients || []).forEach((r) => {
                    if (onlySelected && !mailSelected[String(r.email).toLowerCase()]) return;
                    rawList.push({
                        dept: d.dept,
                        label: d.label,
                        name: r.name,
                        email: r.email,
                        role: r.role || '',
                        events: Array.isArray(r.events) ? r.events : [],
                    });
                });
            });
            if (!rawList.length) {
                notify(
                    isCoord
                        ? 'No coordinators with resolved emails found. Add coordinator emails in Settings & Events or use Custom / Additional Emails.'
                        : 'No active SPOC recipients with valid email addresses found.',
                    'error'
                );
                setMailBusy(false);
                return;
            }

            // Group recipients of the same event/dept into ONE shared email (To: contains everyone)
            const queue = [];
            if (mailGroupMode) {
                const buckets = new Map();
                rawList.forEach((item) => {
                    const evKey = item.events?.length ? [...item.events].sort().join('|') : '';
                    const key = `${item.dept}||${evKey}`;
                    if (!buckets.has(key)) buckets.set(key, { dept: item.dept, label: item.label, events: item.events || [], recipients: [] });
                    buckets.get(key).recipients.push({ email: item.email, name: item.name });
                });
                buckets.forEach((b) => {
                    const scopeName = b.events.length === 1 ? b.events[0] : (b.events.length > 1 ? `${b.events.length} Events` : (b.label || b.dept));
                    queue.push({
                        isGroup: true,
                        display: `${scopeName} (${b.recipients.length} recipients)`,
                        dept: b.dept,
                        events: b.events,
                        recipients: b.recipients,
                    });
                });
            } else {
                rawList.forEach((item) => {
                    queue.push({
                        isGroup: false,
                        display: `${item.name} (${item.email})`,
                        ...item,
                    });
                });
            }

            const startedAt = Date.now();
            let sent = 0;
            let failed = 0;
            const errors = [];
            setMailProgress({
                active: true,
                total: queue.length,
                done: 0,
                sent: 0,
                failed: 0,
                pct: 0,
                current: queue[0].display,
                elapsedSec: 0,
                etaSec: queue.length * 2.8,
                cancelled: false,
                errors: [],
            });

            for (let i = 0; i < queue.length; i += 1) {
                if (mailCancelRef.current) {
                    const elapsedSec = (Date.now() - startedAt) / 1000;
                    setMailProgress((prev) => ({ ...prev, active: false, cancelled: true, elapsedSec, etaSec: 0, current: 'Cancelled by admin' }));
                    notify(`Stopped sending: ${sent} recipient(s) sent, ${failed} failed before cancel.`, 'error');
                    setMailBusy(false);
                    return;
                }
                const item = queue[i];
                setMailProgress((prev) => ({ ...prev, current: item.display }));
                try {
                    const payload = item.isGroup
                        ? {
                            dept: mailDept,
                            branch_filter: mailBranch,
                            recipient_group: activeGroup,
                            custom_emails: mailCustomEmails,
                            custom_note: mailNote,
                            event_name: mailEvent,
                            report_date: mailDate,
                            attach_mode: mailAttach,
                            group_mode: true,
                            group_emails: item.recipients,
                            single_dept: item.dept,
                            ...(item.events?.length ? { single_events: item.events } : {}),
                        }
                        : {
                            dept: mailDept,
                            branch_filter: mailBranch,
                            recipient_group: activeGroup,
                            custom_emails: mailCustomEmails,
                            custom_note: mailNote,
                            event_name: mailEvent,
                            report_date: mailDate,
                            attach_mode: mailAttach,
                            single_email: item.email,
                            single_name: item.name,
                            single_dept: item.dept,
                            ...(item.events?.length ? { single_events: item.events } : {}),
                        };
                    const r = await axios.post(`${BASE}stepcone_backend/sc_spoc_count_mail.php`, payload);
                    if (r.data?.status === 'success') sent += Number(r.data?.sent || (item.isGroup ? item.recipients.length : 1));
                    else {
                        failed += item.isGroup ? item.recipients.length : 1;
                        errors.push(`${item.display}: ${r.data?.message || 'Failed'}`);
                    }
                } catch {
                    failed += item.isGroup ? item.recipients.length : 1;
                    errors.push(`${item.display}: Request failed`);
                }
                const done = i + 1;
                const elapsedSec = (Date.now() - startedAt) / 1000;
                const avg = elapsedSec / done;
                const etaSec = Math.max(0, (queue.length - done) * avg);
                const pct = Math.round((done / queue.length) * 100);
                setMailProgress({
                    active: done < queue.length,
                    total: queue.length,
                    done,
                    sent,
                    failed,
                    pct,
                    current: done < queue.length ? queue[done].display : 'Completed!',
                    elapsedSec,
                    etaSec,
                    cancelled: false,
                    errors: errors.slice(0, 8),
                });
            }

            notify(`Finished sending count mail: ${queue.length} ${mailGroupMode ? 'group email(s)' : 'email(s)'} (${sent} recipients)${failed > 0 ? `, ${failed} failed` : ''}.`, sent > 0 ? 'ok' : 'error');
        } catch {
            notify('Could not send count emails.', 'error');
        } finally {
            setMailBusy(false);
        }
    };

    const copyCreds = async () => {
        if (!credModal) return;
        const txt = `STEPCONE 2027 SPOC Login\nURL: ${window.location.origin}${APP_BASE}spocs\nDepartment: ${credModal.dept}${credModal.sub_dept ? ` (${credModal.sub_dept})` : ''}\nUsername: ${credModal.username}\nPassword: ${credModal.password}`;
        try {
            await navigator.clipboard.writeText(txt);
            notify('Credentials copied to clipboard.', 'ok');
        } catch {
            notify('Copy failed — please copy manually.', 'error');
        }
    };

    return (
        <div>
            <div className="ap-page-head">
                <div>
                    <h1>Department SPOCs Directory</h1>
                    <p className="ap-page-sub">
                        One portal at <code>{APP_BASE}spocs</code>. Each SPOC manages all events of their department (including <strong>CENTRAL Events SPOC</strong> for all 5 Central events);
                        <strong> CSE Allied</strong> has 4 SPOCs (<code>CSE</code>, <code>IT</code>, <code>AI&amp;ML</code>, <code>AI&amp;DS</code>) managing all 13 allied events.
                    </p>
                </div>
                <div className="cd-actions">
                    <Link className="cd-btn cd-btn--ghost" to="/B90sc86-2025-adm-g19M98R/settings">Settings &amp; Events</Link>
                </div>
            </div>

                <section className="cd-card" aria-label="Department SPOC coverage">
                    <h2>Department SPOC Coverage (click any card to add)</h2>
                    <div className="cd-cov-grid">
                        {COVERAGE_SLOTS.map((slot) => {
                            const count = slotCount(slot);
                            return (
                                <button key={slot.key} type="button" onClick={() => prefillSlot(slot)}
                                    className={`cd-cov-item ${count > 0 ? 'is-covered' : 'is-missing'}`}>
                                    <strong style={{ fontSize: '.92rem', color: 'var(--ap-ink)' }}>{slot.label}</strong>
                                    <span style={{ fontSize: '.8rem', color: count > 0 ? 'var(--ap-ok)' : 'var(--ap-gold)', fontWeight: 700 }}>
                                        {count > 0 ? `${count} active login${count === 1 ? '' : 's'}` : 'Not assigned yet'}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="cd-card" aria-label="Send department count email to SPOCs and event coordinators">
                    <h2>Send Live Count Email to SPOCs &amp; Event Coordinators</h2>
                    <p className="cd-sub" style={{ marginTop: 0 }}>
                        Emails the latest paid event-wise counts (teams, participants, Internal/External) to active SPOCs or event coordinators.
                        Selecting <strong>CSE/IT/AI&amp;ML/AI&amp;DS</strong> sends the <strong>combined allied events</strong> table to all 4 allied SPOCs.
                        Using <strong>Send to Coordinators</strong> sends each coordinator <strong>only their assigned event(s)</strong> (emails are auto-resolved from <em>Settings &amp; Events</em>, student mobile lookup in DB, and <em>About Team</em>).
                    </p>
                    <div className="cd-grid" style={{ alignItems: 'end' }}>
                        <label htmlFor="spoc-mail-group">
                            Recipient Group
                            <select
                                id="spoc-mail-group"
                                value={mailGroup}
                                onChange={(e) => { setMailGroup(e.target.value); setMailPreview(null); }}
                            >
                                <option value="all">All SPOCs (Faculty + Student)</option>
                                <option value="faculty">Faculty SPOCs Only (8)</option>
                                <option value="student">Student SPOCs Only (16)</option>
                                <option value="portal">SPOC Portal Logins Only</option>
                                <option value="coordinators_all">All Event Coordinators (Faculty + Student — Event-Wise)</option>
                                <option value="coordinators_faculty">Faculty Event Coordinators Only (Event-Wise)</option>
                                <option value="coordinators_student">Student Event Coordinators Only (Event-Wise)</option>
                                <option value="convenors">Faculty Convenors &amp; Co-Convenor</option>
                                <option value="official">Official Mail (stepcone@gmrit.edu.in)</option>
                                <option value="custom">Custom / Other Email(s) Only</option>
                            </select>
                        </label>
                        <label htmlFor="spoc-mail-dept">
                            Event Host Department
                            <select
                                id="spoc-mail-dept"
                                value={mailDept}
                                onChange={(e) => { setMailDept(e.target.value); setMailEvent(''); setMailPreview(null); }}
                            >
                                <option value="ALL">All Departments (Send Each Their Own)</option>
                                {DEPTS.map((d) => (
                                    <option key={d} value={d}>{d === 'CSE/IT/AI&ML/AI&DS' ? 'CSE/IT/AI&ML/AI&DS (Combined Allied Events)' : d}</option>
                                ))}
                            </select>
                        </label>
                        <label htmlFor="spoc-mail-branch">
                            Coordinator / SPOC Branch
                            <select
                                id="spoc-mail-branch"
                                value={mailBranch}
                                onChange={(e) => { setMailBranch(e.target.value); setMailPreview(null); }}
                            >
                                <option value="ALL">All Branches</option>
                                {COORD_BRANCHES.map((b) => (
                                    <option key={b} value={b}>{b}</option>
                                ))}
                            </select>
                        </label>
                        <label htmlFor="spoc-mail-event">
                            Event Filter (Optional)
                            <select
                                id="spoc-mail-event"
                                value={mailEvent}
                                onChange={(e) => { setMailEvent(e.target.value); setMailPreview(null); }}
                            >
                                <option value="">All Events in Selected Dept</option>
                                {mailEventOptions.map((ev) => (
                                    <option key={ev.name} value={ev.name}>{ev.name} ({ev.dept})</option>
                                ))}
                            </select>
                        </label>
                        <label htmlFor="spoc-mail-date">
                            Daily Count Date
                            <input
                                id="spoc-mail-date"
                                type="date"
                                value={mailDate}
                                onChange={(e) => { setMailDate(e.target.value); setMailPreview(null); }}
                            />
                        </label>
                        <label htmlFor="spoc-mail-attach">
                            Attachments (Excel-ready CSV)
                            <select
                                id="spoc-mail-attach"
                                value={mailAttach}
                                onChange={(e) => { setMailAttach(e.target.value); setMailPreview(null); }}
                            >
                                <option value="dept">Dept Summary + Dept Participants Sheet</option>
                                <option value="event">Dept Summary + Per-Event Sheets</option>
                                <option value="both">All (Dept Summary + Dept List + Per-Event)</option>
                                <option value="none">No Attachments (Table Only)</option>
                            </select>
                        </label>
                        <label htmlFor="spoc-mail-custom" style={{ gridColumn: '1 / -1' }}>
                            Custom / Additional Emails (optional — comma-separated; also included with any selected group)
                            <input
                                id="spoc-mail-custom"
                                type="text"
                                placeholder="e.g. stepcone@gmrit.edu.in, suresh.bv@gmritdu.edu.in, hod@gmritdu.edu.in"
                                value={mailCustomEmails}
                                onChange={(e) => { setMailCustomEmails(e.target.value); setMailPreview(null); }}
                            />
                        </label>
                        <label htmlFor="spoc-mail-note" style={{ gridColumn: '1 / -1' }}>
                            Optional Note / Message (included inside the email above the table)
                            <input
                                id="spoc-mail-note"
                                type="text"
                                placeholder="e.g. Please follow up with your event participants and confirm venue readiness by Monday."
                                value={mailNote}
                                onChange={(e) => setMailNote(e.target.value)}
                            />
                        </label>
                        <label className="cd-check" htmlFor="spoc-mail-group-mode" style={{ gridColumn: '1 / -1', margin: '4px 0 0' }}>
                            <input
                                id="spoc-mail-group-mode"
                                type="checkbox"
                                checked={mailGroupMode}
                                onChange={(e) => setMailGroupMode(e.target.checked)}
                            />
                            <span><strong>Send as Group Mail</strong> (puts all recipients of the same event / department together in <code>To:</code> — single thread &amp; much faster)</span>
                        </label>
                    </div>
                    <div className="cd-actions" style={{ marginTop: 12, flexWrap: 'wrap' }}>
                        <button type="button" className="cd-btn cd-btn--ghost" disabled={mailBusy} onClick={previewDeptMail}>
                            {mailBusy ? 'Loading…' : 'Preview Recipients & Counts'}
                        </button>
                        <button type="button" className="cd-btn cd-btn--green" disabled={mailBusy} onClick={() => sendDeptMail()}>
                            {mailBusy && mailProgress?.active && !mailGroup.startsWith('coordinators_') ? `Sending… ${mailProgress.pct}%` : mailBusy ? 'Preparing…' : 'Send Count Mail Now'}
                        </button>
                        <button
                            type="button"
                            className="cd-btn"
                            style={{ background: '#0284c7', borderColor: '#0284c7', color: '#fff' }}
                            disabled={mailBusy}
                            onClick={() => sendDeptMail(mailGroup.startsWith('coordinators_') ? mailGroup : 'coordinators_all')}
                        >
                            {mailBusy && mailProgress?.active && mailGroup.startsWith('coordinators_')
                                ? `Sending to Coordinators… ${mailProgress.pct}%`
                                : 'Send to Coordinators'}
                        </button>
                        {mailPreview && (mailPreview.departments || []).length > 0 && (() => {
                            const selCount = Object.values(mailSelected).filter(Boolean).length;
                            return selCount > 0 ? (
                                <button
                                    type="button"
                                    className="cd-btn"
                                    style={{ background: '#7c3aed', borderColor: '#7c3aed', color: '#fff' }}
                                    disabled={mailBusy}
                                    onClick={() => sendDeptMail(null, true)}
                                >
                                    Send Selected ({selCount})
                                </button>
                            ) : null;
                        })()}
                        {mailBusy && mailProgress?.active && (
                            <button type="button" className="cd-btn cd-btn--danger" onClick={() => { mailCancelRef.current = true; }}>
                                Stop Sending
                            </button>
                        )}
                    </div>
                    {mailProgress && (
                        <div className="ap-mail-prog" role="status" aria-live="polite">
                            <div className="ap-mail-prog-top">
                                <div>
                                    <strong>
                                        {mailProgress.active
                                            ? 'Sending count emails…'
                                            : mailProgress.cancelled
                                                ? 'Sending cancelled'
                                                : 'All emails processed'}
                                    </strong>
                                    <div style={{ fontSize: '.78rem', color: 'var(--ap-text-2)' }}>
                                        {mailProgress.current}
                                    </div>
                                </div>
                                <span className="ap-mail-prog-pct">{mailProgress.pct}%</span>
                            </div>
                            <div className="ap-mail-prog-track">
                                <div
                                    className={`ap-mail-prog-fill${mailProgress.active ? ' is-running' : ''}`}
                                    style={{ width: `${mailProgress.pct}%` }}
                                />
                            </div>
                            <div className="ap-mail-prog-meta">
                                <span>
                                    Progress: <strong>{mailProgress.done} / {mailProgress.total}</strong> ({mailProgress.sent} sent{mailProgress.failed > 0 ? ` · ${mailProgress.failed} failed` : ''})
                                </span>
                                <span>
                                    Elapsed: <strong>{fmtSec(mailProgress.elapsedSec)}</strong>
                                    {mailProgress.active ? <> · ETA: <strong>~{fmtSec(mailProgress.etaSec)}</strong> left</> : null}
                                </span>
                            </div>
                            {mailProgress.errors?.length > 0 && (
                                <div style={{ fontSize: '.76rem', color: 'var(--ap-red)' }}>
                                    {mailProgress.errors.join(' | ')}
                                </div>
                            )}
                        </div>
                    )}
                    {mailPreview && (
                        <div className="cd-table-wrap" style={{ marginTop: 14 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                <input
                                    type="search"
                                    placeholder="Filter preview by event, coordinator name, or email…"
                                    value={mailPreviewQuery}
                                    onChange={(e) => setMailPreviewQuery(e.target.value)}
                                    style={{ maxWidth: 340, flex: '1 1 220px' }}
                                />
                                <div className="cd-actions" style={{ gap: 6 }}>
                                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                                        onClick={() => {
                                            const next = {};
                                            (mailPreview.departments || []).forEach((d) => (d.recipients || []).forEach((r) => { next[String(r.email).toLowerCase()] = true; }));
                                            setMailSelected(next);
                                        }}>Select All</button>
                                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                                        onClick={() => setMailSelected({})}>Clear</button>
                                </div>
                            </div>
                            <table className="cd-table">
                                <thead>
                                    <tr><th style={{ width: 34 }}>Send</th><th>{mailPreview.is_coordinator_mode ? 'Event / Scope' : 'Department'}</th><th>Events</th><th>Today (T/P)</th><th>Total (T/P)</th><th>Attachments</th><th>Recipients (Email)</th></tr>
                                </thead>
                                <tbody>
                                    {(() => {
                                        const pq = mailPreviewQuery.trim().toLowerCase();
                                        const shown = (mailPreview.departments || []).filter((d) => {
                                            if (!pq) return true;
                                            const rTxt = (d.recipients || []).map((r) => `${r.name} ${r.email} ${r.role || ''}`).join(' ');
                                            return `${d.label} ${d.dept} ${rTxt}`.toLowerCase().includes(pq);
                                        });
                                        if (!shown.length) return <tr><td colSpan={7} className="cd-empty">No matching recipients found.</td></tr>;
                                        return shown.map((d, idx) => {
                                            const recEmails = (d.recipients || []).map((r) => String(r.email).toLowerCase());
                                            const allChecked = recEmails.length > 0 && recEmails.every((em) => mailSelected[em]);
                                            return (
                                                <tr key={`${d.dept}-${d.label}-${idx}`}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            checked={allChecked}
                                                            onChange={(e) => {
                                                                const checked = e.target.checked;
                                                                setMailSelected((prev) => {
                                                                    const next = { ...prev };
                                                                    recEmails.forEach((em) => { next[em] = checked; });
                                                                    return next;
                                                                });
                                                            }}
                                                            aria-label={`Select ${d.label}`}
                                                        />
                                                    </td>
                                                    <td><strong>{d.label}</strong></td>
                                                    <td>{d.events}</td>
                                                    <td>{mailPreview.has_timestamp_col ? `${d.today_teams} / ${d.today_participants}` : '—'}</td>
                                                    <td><strong>{d.teams} / {d.participants}</strong></td>
                                                    <td>{(d.attachment_names || []).length} CSV</td>
                                                    <td className="cd-wrap">{d.recipients.map((r) => `${r.name}${r.branch ? ` [${r.branch}]` : ''}${r.role ? ` (${r.role}${r.source ? ` · ${r.source}` : ''})` : ''} <${r.email}>`).join(', ')}</td>
                                                </tr>
                                            );
                                        });
                                    })()}
                                </tbody>
                            </table>
                            {mailPreview.missingEmail > 0 && (
                                <p className="cd-sub" style={{ margin: '8px 0 0' }}>
                                    Note: {mailPreview.missingEmail} recipient(s) have no email address resolved and will be skipped.
                                    {mailPreview.is_coordinator_mode ? ' You can add coordinator emails under Settings & Events → Edit Event.' : ''}
                                </p>
                            )}
                            {Array.isArray(mailPreview.skippedRecipients) && mailPreview.skippedRecipients.length > 0 && (
                                <details style={{ marginTop: 10 }}>
                                    <summary style={{ cursor: 'pointer', fontSize: '.84rem', fontWeight: 600, color: 'var(--ap-gold)' }}>
                                        View skipped coordinators missing email ({mailPreview.skippedRecipients.length})
                                    </summary>
                                    <table className="cd-table" style={{ marginTop: 8, fontSize: '.8rem' }}>
                                        <thead><tr><th>Name</th><th>Role</th><th>Event</th><th>Dept</th><th>Phone</th></tr></thead>
                                        <tbody>
                                            {mailPreview.skippedRecipients.map((s, i) => (
                                                <tr key={`${s.name}-${s.event}-${i}`}>
                                                    <td>{s.name}</td><td>{s.role}</td><td>{s.event}</td><td>{s.dept}</td><td>{s.phone || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </details>
                            )}
                        </div>
                    )}
                </section>

                {pending.length > 0 && (
                    <section className="cd-card cd-pending" aria-label="Requests waiting for approval">
                        <h2>Waiting for your approval ({pending.length})</h2>
                        <p className="cd-sub">Access requests are inactive until approved.</p>
                        <div className="cd-table-wrap">
                            <table className="cd-table">
                                <thead><tr><th>Department</th><th>Sub-Role</th><th>Name</th><th>Username</th><th>Mobile</th><th>Email</th><th>Asked on</th><th>Actions</th></tr></thead>
                                <tbody>
                                    {pending.map((c) => (
                                        <tr key={c.id}>
                                            <td>{c.dept || c.event_name}</td><td>{c.sub_dept || '—'}</td><td>{c.name}</td><td>{c.username}</td><td>{c.mobile}</td><td>{c.email}</td>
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

                <form className="cd-card" onSubmit={save}>
                    <h2>{form.id ? `Edit SPOC · ${form.username}` : 'Create or Update Department SPOC'}</h2>
                    <div className="cd-grid">
                        <label htmlFor="spoc-form-dept">
                            Department
                            <select id="spoc-form-dept" name="dept" value={form.dept}
                                onChange={(e) => setForm({ ...form, dept: e.target.value, sub_dept: e.target.value === 'CSE/IT/AI&ML/AI&DS' ? (form.sub_dept || 'CSE') : '' })}>
                                {DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </label>

                        {form.dept === 'CSE/IT/AI&ML/AI&DS' && (
                            <label htmlFor="spoc-form-subdept">
                                CSE Allied SPOC Role (1 of 4)
                                <select id="spoc-form-subdept" name="sub_dept" value={form.sub_dept}
                                    onChange={(e) => setForm({ ...form, sub_dept: e.target.value })}>
                                    {CSE_SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
                                    <option value="">All Allied (General)</option>
                                </select>
                            </label>
                        )}

                        <label htmlFor="spoc-form-name">
                            SPOC Full Name
                            <input id="spoc-form-name" name="name" required value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Dr. K. Rao / R. Sharma" />
                        </label>
                        <label htmlFor="spoc-form-user">
                            Login Username
                            <input id="spoc-form-user" name="username" required value={form.username}
                                onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" placeholder="e.g. spoc_cse" />
                        </label>
                        <label htmlFor="spoc-form-pass">
                            Password
                            <input id="spoc-form-pass" name="password" value={form.password}
                                onChange={(e) => setForm({ ...form, password: e.target.value })}
                                placeholder={form.id ? 'Leave empty to keep current' : 'Leave empty to auto-generate'} autoComplete="new-password" />
                        </label>
                        <label htmlFor="spoc-form-email">
                            Email (optional)
                            <input id="spoc-form-email" name="email" type="email" value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })} />
                        </label>
                        <label htmlFor="spoc-form-mobile">
                            Mobile (optional)
                            <input id="spoc-form-mobile" name="mobile" value={form.mobile}
                                onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
                        </label>
                    </div>
                    <div className="cd-actions" style={{ marginTop: 14 }}>
                        <button type="submit" className="cd-btn" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Save SPOC'}</button>
                        {form.id ? <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setForm(EMPTY)}>Cancel</button> : null}
                    </div>
                </form>

                <div className="cd-toolbar">
                    <input id="spoc-search" name="search" type="search" placeholder="Search name, username, dept…"
                        value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search SPOCs" />
                    <select id="spoc-dept-filter" name="deptFilter" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Filter by department">
                        <option value="ALL">All departments</option>
                        {DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <button type="button" className="cd-btn cd-btn--green cd-toolbar-btn" onClick={exportSpocs} disabled={!others.length}>
                        Download Excel
                    </button>
                </div>

                <div className="cd-table-wrap">
                    <table className="cd-table">
                        <thead><tr><th>Department</th><th>Sub-Role</th><th>Name</th><th>Username</th><th>Email</th><th>Mobile</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody>
                            {list === null ? <tr><td colSpan="8" className="cd-empty">Loading…</td></tr>
                                : others.length === 0 ? <tr><td colSpan="8" className="cd-empty">No matching SPOCs.</td></tr>
                                : others.map((c) => (
                                    <tr key={c.id}>
                                        <td><strong>{c.dept || c.event_name || '—'}</strong></td>
                                        <td>{c.sub_dept ? <span className="cd-badge">{c.sub_dept}</span> : '—'}</td>
                                        <td>{c.name}</td>
                                        <td><code>{c.username}</code></td>
                                        <td>{c.email || '—'}</td>
                                        <td>{c.mobile || '—'}</td>
                                        <td><span className={`cd-badge cd-badge--${c.status || 'approved'}`}>{c.status === 'rejected' ? 'Rejected' : 'Approved'}</span></td>
                                        <td className="cd-row-actions">
                                            <button type="button" onClick={() => setForm({
                                                id: c.id,
                                                dept: c.dept || 'CSE/IT/AI&ML/AI&DS',
                                                sub_dept: c.sub_dept || '',
                                                username: c.username,
                                                name: c.name,
                                                email: c.email || '',
                                                mobile: c.mobile || '',
                                                password: '',
                                            })}>Edit</button>
                                            <button type="button" onClick={() => setPwModal({ row: c, password: '' })}>Password</button>
                                            <button type="button" className="cd-no" onClick={() => remove(c)}>Remove</button>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>

            {credModal && (
                <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="cred-title">
                    <div className="sc-modal">
                        <h2 id="cred-title">{credModal.title}</h2>
                        <p className="cd-sub">Share these details with the department SPOC so they can sign in directly at <code>{APP_BASE}spocs</code>.</p>
                        <div className="cd-sublist-box" style={{ fontSize: '.9rem', lineHeight: 1.7 }}>
                            <div><strong>Department:</strong> {credModal.dept}{credModal.sub_dept ? ` (${credModal.sub_dept})` : ''}</div>
                            <div><strong>Username:</strong> <code>{credModal.username}</code></div>
                            <div><strong>Password:</strong> <code>{credModal.password}</code></div>
                        </div>
                        <div className="cd-actions" style={{ marginTop: 16 }}>
                            <button type="button" className="cd-btn" onClick={copyCreds}>Copy login details</button>
                            <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setCredModal(null)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {pwModal && (
                <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="pw-title">
                    <form className="sc-modal" onSubmit={submitPwReset}>
                        <h2 id="pw-title">Reset password for {pwModal.row.username}</h2>
                        <p className="cd-sub">Enter a new password (at least 6 characters) or leave blank to auto-generate one.</p>
                        <label htmlFor="modal-new-pw">
                            New Password
                            <input id="modal-new-pw" name="new_password" type="text" value={pwModal.password}
                                onChange={(e) => setPwModal({ ...pwModal, password: e.target.value })}
                                placeholder="Leave empty to auto-generate" autoFocus />
                        </label>
                        <div className="cd-actions" style={{ marginTop: 16 }}>
                            <button type="submit" className="cd-btn">Update Password</button>
                            <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPwModal(null)}>Cancel</button>
                        </div>
                    </form>
                </div>
            )}

            {confirmModal && (
                <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="cfm-title">
                    <div className="sc-modal">
                        <h2 id="cfm-title">{confirmModal.title}</h2>
                        <p className="cd-sub">{confirmModal.message}</p>
                        <div className="cd-actions" style={{ marginTop: 16 }}>
                            <button type="button" className={`cd-btn ${confirmModal.danger ? 'cd-btn--danger' : ''}`} onClick={confirmModal.onConfirm}>Confirm</button>
                            <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setConfirmModal(null)}>Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminSpocs;
