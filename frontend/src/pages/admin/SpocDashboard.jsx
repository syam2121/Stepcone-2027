import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import { exportExcelSheet, exportMultiSheetExcel, exportPrintablePdf, exportZipOfExcelFiles, resolveRuleBookUrl } from '../../utils/exportTools.js';
import { normalizeBranch, matchesBranchFilter } from './components/eventsCatalog.js';
import './Spoc.css';
import './AdminTheme.css';
import ThemeSwitch from '../../Components/ThemeSwitch.jsx';
import useLiveRefresh from '../../utils/useLiveRefresh.js';
import SpocUnregistered from './SpocUnregistered.jsx';
import SpocCoordinatorMail from './SpocCoordinatorMail.jsx';
import SpocCseSections from './SpocCseSections.jsx';

const KEY = 'sc-spoc';
const LEGACY_KEY = 'sc-coord';
const API = `${BASE}stepcone_backend`;

const DEPT_CHOICES = ['CSE/IT/AI&ML/AI&DS', 'CENTRAL', 'CIVIL', 'MECH', 'ECE', 'EEE'];
const CSE_ALLIED_ROLES = ['CSE', 'IT', 'AI&ML', 'AI&DS'];

const readSession = () => {
    try {
        return JSON.parse(sessionStorage.getItem(KEY) || sessionStorage.getItem(LEGACY_KEY) || 'null');
    } catch {
        return null;
    }
};

// Department SPOC Dashboard:
// - Direct SPOC sign-in (and optional Access Request workflow routed to Admin SPOCs queue)
// - View all department events & live registration/attendance counts (4 CSE Allied SPOCs share CSE/IT/AI&ML/AI&DS events)
// - Mark participant or whole-team attendance
// - Download Excel (.xlsx) & printable PDF reports
// - Scoped edits ONLY for their department's events (SOP PDFs, venue, timings, schedule, rounds, guidelines, coordinators)
const SpocDashboard = () => {
    const [session, setSession] = useState(readSession);
    const [authMode, setAuthMode] = useState('login'); // 'login' | 'request'
    const [form, setForm] = useState({ username: '', password: '' });
    const [reqForm, setReqForm] = useState({
        name: '', username: '', password: '', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'CSE', mobile: '', email: '',
    });
    const [reqSuccess, setReqSuccess] = useState('');
    const [busy, setBusy] = useState(false);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [error, setError] = useState('');

    const [tab, setTab] = useState('overview'); // 'overview' | 'registrations' | 'unregistered' | 'coordmail' | 'manage'
    const [coordMailEvent, setCoordMailEvent] = useState('');
    const [deptEvents, setDeptEvents] = useState([]);
    const [rows, setRows] = useState(null);
    const [crossDeptRows, setCrossDeptRows] = useState([]);

    // Overview filters
    const [ovSearch, setOvSearch] = useState('');
    const [ovCat, setOvCat] = useState('ALL');

    // Registrations filters & paging
    const [eventFilter, setEventFilter] = useState('ALL');
    const [viewMode, setViewMode] = useState('participants'); // 'participants' | 'teams'
    const [q, setQ] = useState('');
    const [branchFilter, setBranchFilter] = useState('ALL');
    const [termFilter, setTermFilter] = useState('ALL');
    const [genderFilter, setGenderFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | '1' | '0'
    const [attFilter, setAttFilter] = useState('ALL'); // 'ALL' | '1' | '0'
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [attBusy, setAttBusy] = useState(false);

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
        setCrossDeptRows([]);
    }, []);

    const loadData = useCallback(() => {
        if (!session?.token) return;
        axios.get(`${API}/coord_registrations.php`, { headers: { 'X-Coord-Token': session.token } })
            .then((res) => {
                if (res.data?.status === 'success') {
                    const evs = Array.isArray(res.data.events) ? res.data.events : [];
                    setDeptEvents(evs);
                    setRows(Array.isArray(res.data.rows) ? res.data.rows : []);
                    setCrossDeptRows(Array.isArray(res.data.cross_dept_rows) ? res.data.cross_dept_rows : []);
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
    useLiveRefresh(loadData, { enabled: Boolean(session?.token) });   // new payments show up without pressing Refresh

    const currentEditableMeta = useMemo(
        () => deptEvents.find((e) => e.name === editEventName) || deptEvents[0] || null,
        [deptEvents, editEventName]
    );

    // Load draft whenever selected editable event changes
    useEffect(() => {
        if (!currentEditableMeta) return;
        const ev = currentEditableMeta;
        setDraft({
            name: ev.name,
            ruleBook: ev.ruleBook || '',
            description: ev.description || '',
            date: ev.date || '',
            time: ev.time || '',
            venue: ev.venue || '',
            duration: ev.duration || '',
            overnight: !!ev.overnight,
            rounds: Array.isArray(ev.rounds) ? ev.rounds.map((r) => ({ name: r?.name || '', details: r?.details || '' })) : [],
            requirements: Array.isArray(ev.requirements) ? ev.requirements.map(String) : [],
            eventGuidelines: Array.isArray(ev.eventGuidelines) ? ev.eventGuidelines.map(String) : [],
            facultyCoordinators: Array.isArray(ev.facultyCoordinators) ? ev.facultyCoordinators.map((p) => ({ name: p?.name || '', details: p?.details || '', photo: p?.photo || '' })) : [],
            studentCoordinators: Array.isArray(ev.studentCoordinators) ? ev.studentCoordinators.map((p) => ({ name: p?.name || '', details: p?.details || '' })) : [],
        });
        setSopFile(null);
    }, [currentEditableMeta]);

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

    const submitAccessRequest = async (e) => {
        e.preventDefault();
        setError('');
        setReqSuccess('');
        setBusy(true);
        try {
            const payload = {
                name: reqForm.name,
                username: reqForm.username,
                password: reqForm.password,
                dept: reqForm.dept,
                sub_dept: reqForm.dept === 'CSE/IT/AI&ML/AI&DS' ? reqForm.sub_dept : '',
                mobile: reqForm.mobile,
                email: reqForm.email,
            };
            const res = await axios.post(`${API}/coord_request.php`, payload);
            if (res.data?.status === 'success') {
                setReqSuccess(res.data.message || 'Request submitted. Admin must approve it before sign-in.');
                setReqForm({ name: '', username: '', password: '', dept: 'CSE/IT/AI&ML/AI&DS', sub_dept: 'CSE', mobile: '', email: '' });
            } else {
                setError(res.data?.message || 'Could not submit access request.');
            }
        } catch (err) {
            setError(err?.response?.data?.message || 'Request failed. Verify all fields and try again.');
        }
        setBusy(false);
    };

    const categoriesAvailable = useMemo(() => {
        const s = new Set();
        deptEvents.forEach((e) => { if (e._category) s.add(String(e._category)); });
        return [...s];
    }, [deptEvents]);

    const filteredOverviewEvents = useMemo(() => {
        const needle = ovSearch.trim().toLowerCase();
        return deptEvents.filter((ev) => {
            if (ovCat !== 'ALL' && String(ev._category || '') !== ovCat) return false;
            if (!needle) return true;
            return `${ev.name} ${ev._category || ''} ${ev.venue || ''}`.toLowerCase().includes(needle);
        });
    }, [deptEvents, ovCat, ovSearch]);

    const crossDeptEvents = useMemo(() => {
        const map = new Map();
        crossDeptRows.forEach((r) => {
            const nm = String(r.Eventname || '').trim();
            if (!nm) return;
            if (!map.has(nm)) map.set(nm, { name: nm, dept: r.event_dept || 'OTHER', count: 0 });
            map.get(nm).count += 1;
        });
        return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    }, [crossDeptRows]);

    const otherDeptNamesSet = useMemo(
        () => new Set(crossDeptEvents.map((e) => e.name)),
        [crossDeptEvents]
    );

    const activeSourceRows = useMemo(() => {
        if (eventFilter === 'OTHER_DEPT') return crossDeptRows;
        if (eventFilter === 'ALL_INCL_OTHER') return [...(rows || []), ...crossDeptRows];
        if (otherDeptNamesSet.has(eventFilter)) return crossDeptRows;
        return rows || [];
    }, [eventFilter, rows, crossDeptRows, otherDeptNamesSet]);

    const branchesAvailable = useMemo(() => {
        const s = new Set();
        if (session?.dept === 'CSE/IT/AI&ML/AI&DS') {
            ['CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS'].forEach((b) => s.add(b));
        } else if (session?.dept === 'CENTRAL') {
            ['CSE', 'IT & CYBER', 'IT', 'CYBER', 'AI&ML', 'AI&DS', 'B.Sc DS', 'CIVIL', 'MECH', 'ECE', 'EEE'].forEach((b) => s.add(b));
        }
        [...(rows || []), ...crossDeptRows].forEach((r) => {
            const nb = normalizeBranch(r.Branch);
            if (nb && nb !== 'UNKNOWN') s.add(nb);
        });
        return [...s].sort();
    }, [rows, crossDeptRows, session?.dept]);

    const termsAvailable = useMemo(() => {
        const s = new Set();
        [...(rows || []), ...crossDeptRows].forEach((r) => { if (r.Term) s.add(String(r.Term).trim()); });
        return [...s].sort();
    }, [rows, crossDeptRows]);

    const filteredRows = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return activeSourceRows.filter((r) => {
            if (
                eventFilter !== 'ALL' &&
                eventFilter !== 'OTHER_DEPT' &&
                eventFilter !== 'ALL_INCL_OTHER' &&
                r.Eventname !== eventFilter
            ) return false;
            if (!matchesBranchFilter(r.Branch, branchFilter)) return false;
            if (termFilter !== 'ALL' && String(r.Term || '').trim() !== termFilter) return false;
            if (genderFilter !== 'ALL') {
                const g = String(r.Gender || '').trim().toUpperCase();
                const norm = g === 'M' || g === 'MALE' ? 'Male' : (g === 'F' || g === 'FEMALE' ? 'Female' : '');
                if (norm !== genderFilter) return false;
            }
            if (typeFilter !== 'ALL' && String(r.Affiliated ?? '1') !== typeFilter) return false;
            if (attFilter === '1' && Number(r.attended || 0) !== 1) return false;
            if (attFilter === '0' && Number(r.attended || 0) === 1) return false;
            if (!needle) return true;
            return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(needle));
        });
    }, [activeSourceRows, eventFilter, branchFilter, termFilter, genderFilter, typeFilter, attFilter, q]);

    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const pagedRows = useMemo(() => {
        if (pageSize === 0) return filteredRows;
        const start = (Math.min(page, totalPages) - 1) * pageSize;
        return filteredRows.slice(start, start + pageSize);
    }, [filteredRows, page, pageSize, totalPages]);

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
        const attended = (rows || []).filter((r) => Number(r.attended || 0) === 1).length;
        return { totalParticipants, totalTeams, internal, external, attended };
    }, [rows]);

    const isCseAllied = session?.dept === 'CSE/IT/AI&ML/AI&DS';
    const isCentral = session?.dept === 'CENTRAL';
    const isCseSpoc = String(session?.sub_dept || '').trim().toUpperCase() === 'CSE'
        || (!session?.sub_dept && isCseAllied && /^spoc_cse\b/i.test(String(session?.username || '')));
    const scopeTitle = session?.dept
        ? (isCentral ? 'CENTRAL Events' : (session.sub_dept ? `${session.dept} (${session.sub_dept})` : `${session.dept} Department`))
        : (session?.event || 'SPOC Dashboard');

    // Exports
    const downloadCountsExcel = () => {
        exportExcelSheet({
            title: `${scopeTitle} — Event Counts Summary`,
            columns: ['Category', 'Event Name', 'Fee (₹)', 'Status', 'Target Teams', 'Registered Teams', 'Participants', 'Present', 'Internal', 'External', 'SOP Attached'],
            rows: filteredOverviewEvents.map((e) => [
                String(e._category || '').toUpperCase(),
                e.name,
                e.registrationFee ?? '',
                e.registrationClosed ? 'Closed' : 'Open',
                e.teamTarget ?? '—',
                e._counts?.teams ?? 0,
                e._counts?.participants ?? 0,
                e._counts?.attended ?? 0,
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
            metaLines: [`Events: ${filteredOverviewEvents.length}`, `Total Teams: ${totals.totalTeams}`, `Participants: ${totals.totalParticipants}`, `Attended: ${totals.attended}`],
            columns: ['S.No', 'Category', 'Event Name', 'Fee', 'Target', 'Teams', 'Participants', 'Present', 'Internal', 'External'],
            rows: filteredOverviewEvents.map((e, i) => [
                i + 1, String(e._category || '').toUpperCase(), e.name,
                e.registrationFee ?? '', e.teamTarget ?? '—',
                e._counts?.teams ?? 0, e._counts?.participants ?? 0,
                e._counts?.attended ?? 0,
                e._counts?.internal ?? 0, e._counts?.external ?? 0,
            ]),
            onBusy: setPdfBusy,
        });
    };

    const downloadRegsPack = async (mode /* 'zip' | 'multi' */) => {
        const byEv = new Map();
        filteredRows.forEach((r) => {
            const en = String(r.Eventname || '').trim();
            if (!en) return;
            if (!byEv.has(en)) byEv.set(en, []);
            byEv.get(en).push(r);
        });
        const evNames = Array.from(byEv.keys()).sort((a, b) => a.localeCompare(b));
        if (!evNames.length) return;
        const cols = ['S.No', 'Event Name', 'Event Dept', 'Team ID', 'Team Name', 'Participant Name', 'Email', 'Mobile', 'College / Type', 'Branch', 'Term', 'Amount', 'Attendance'];
        const mapRow = (r, i) => [
            i + 1, r.Eventname, r.is_other_dept ? (r.event_dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : (r.event_dept || 'Other')) : (session?.dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : (session?.dept || 'Own Dept')), r.teamId, r.Teamname, r.name, r.email, r.mobile || '',
            /^FREEWS-/i.test(String(r.TransId || ''))
                ? `${r.College || 'External'} - External Free Promotion`
                : r.College || (String(r.Affiliated) === '0' ? 'External' : 'GMRIT'),
            normalizeBranch(r.Branch) === 'UNKNOWN' ? '—' : normalizeBranch(r.Branch), r.Term || '—',
            /^FREEWS-/i.test(String(r.TransId || '')) ? '0 (Free - General Pass)' : r.amount || '0',
            Number(r.attended) === 1 ? 'Present' : 'Absent',
        ];
        const summarySheet = {
            filename: '00_Summary.xlsx',
            sheetName: 'Summary',
            title: `${scopeTitle} — Event-wise Summary`,
            subtitle: `${evNames.length} events | ${filteredRows.length} participants`,
            columns: ['#', 'Event', 'Teams', 'Total Pax', 'Internal', 'External', 'Present'],
            rows: evNames.map((en, idx) => {
                const list = byEv.get(en) || [];
                const tms = new Set(list.map((r) => `${r.Eventname}__${r.teamId || r.id}`)).size;
                const intl = list.filter((r) => String(r.Affiliated ?? '1') === '1').length;
                const pres = list.filter((r) => Number(r.attended || 0) === 1).length;
                return [idx + 1, en, tms, list.length, intl, list.length - intl, pres];
            }),
        };
        const slug = String(session?.dept || 'Dept').replace(/[^A-Za-z0-9]+/g, '_');
        if (mode === 'zip') {
            const files = [
                summarySheet,
                ...evNames.map((en) => ({
                    filename: `${en.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 50)}.xlsx`,
                    sheetName: en,
                    title: `${en} — Registrations`,
                    subtitle: `${(byEv.get(en) || []).length} participant(s)`,
                    columns: cols,
                    rows: (byEv.get(en) || []).map(mapRow),
                })),
            ];
            await exportZipOfExcelFiles({ files, zipName: `${slug}_Event_Wise_Sheets.zip` });
        } else {
            const sheets = [
                summarySheet,
                ...evNames.map((en) => ({
                    sheetName: en,
                    title: `${en} — Registrations`,
                    subtitle: `${(byEv.get(en) || []).length} participant(s)`,
                    columns: cols,
                    rows: (byEv.get(en) || []).map(mapRow),
                })),
            ];
            await exportMultiSheetExcel({ sheets, filename: `${slug}_Event_Wise_MultiSheet.xlsx` });
        }
    };

    const downloadRegsExcel = () => {
        const cols = ['S.No', 'Event Name', 'Event Dept', 'Team ID', 'Team Name', 'Participant Name', 'Email', 'Mobile', 'College / Type', 'Branch', 'Term', 'Amount', 'Attendance'];
        const data = filteredRows.map((r, i) => [
            i + 1, r.Eventname, r.is_other_dept ? (r.event_dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : (r.event_dept || 'Other')) : (session?.dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : (session?.dept || 'Own Dept')), r.teamId, r.Teamname, r.name, r.email, r.mobile || '',
            /^FREEWS-/i.test(String(r.TransId || ''))
                ? `${r.College || 'External'} - External Free Promotion`
                : r.College || (String(r.Affiliated) === '0' ? 'External' : 'GMRIT'),
            normalizeBranch(r.Branch) === 'UNKNOWN' ? '—' : normalizeBranch(r.Branch), r.Term || '—',
            /^FREEWS-/i.test(String(r.TransId || '')) ? '0 (Free - General Pass)' : r.amount || '0',
            Number(r.attended) === 1 ? 'Present' : 'Absent',
        ]);
        const label = eventFilter === 'ALL'
            ? (session?.dept || 'Department')
            : eventFilter === 'OTHER_DEPT'
                ? `${session?.dept || 'Department'}_Other_Dept_Events`
                : eventFilter === 'ALL_INCL_OTHER'
                    ? `${session?.dept || 'Department'}_All_Incl_Other_Depts`
                    : eventFilter;
        exportExcelSheet({
            title: `${label} — Registrations`,
            columns: cols,
            rows: data,
            sheetName: 'Registrations',
            filename: `${label.replace(/[^A-Za-z0-9]+/g, '_')}_Registrations.xlsx`,
        });
    };

    const downloadRegsPdf = () => {
        const label = eventFilter === 'ALL'
            ? `${scopeTitle} — All Department Event Registrations`
            : eventFilter === 'OTHER_DEPT'
                ? `${scopeTitle} — Our Students in Other Department Events`
                : eventFilter === 'ALL_INCL_OTHER'
                    ? `${scopeTitle} — All Registrations (Dept + Other Dept Events)`
                    : `${eventFilter} — Attendance & Registrations`;
        const cols = ['S.No', 'Event', 'Team ID', 'Team', 'Name', 'Email', 'Mobile', 'College / Branch', 'Attendance'];
        const data = filteredRows.map((r, i) => [
            i + 1, r.Eventname, r.teamId, r.Teamname, r.name, r.email, r.mobile || '—',
            `${r.College || 'GMRIT'} / ${normalizeBranch(r.Branch) === 'UNKNOWN' ? '—' : normalizeBranch(r.Branch)}`,
            Number(r.attended) === 1 ? 'Present ✓' : '________',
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
                    time: draft.time,
                    venue: draft.venue,
                    duration: draft.duration,
                    overnight: draft.overnight,
                    rounds: draft.rounds,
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
        if (!ids.length || attBusy) return;
        setAttBusy(true);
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
        } finally {
            setAttBusy(false);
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
            <main className="cd-page cd-page--center">
                {authMode === 'login' ? (
                    <form className="cd-card cd-login" onSubmit={signIn}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                            <img src={`${BASE}Assets/stepcone_favicon.png`} alt="STEPCONE" width={36} height={36} style={{ borderRadius: 9 }} />
                            <div>
                                <h1 style={{ fontSize: '1.35rem' }}>SPOC Dashboard Login</h1>
                            </div>
                        </div>
                        <p className="cd-sub">
                            Direct login for Department SPOCs (including all 4 shared CSE Allied SPOCs) to manage department events, attendance, exports, and SOP rulebooks.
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
                        <button type="button" className="cd-linkbtn" onClick={() => { setError(''); setAuthMode('request'); }}>
                            Need a SPOC account? Request approval
                        </button>
                        <Link className="cd-linkbtn" to="/">← Return to main website</Link>
                    </form>
                ) : (
                    <form className="cd-card cd-login" onSubmit={submitAccessRequest}>
                        <h1>Request SPOC Access</h1>
                        <p className="cd-sub">
                            Submit your department details. Central Admin reviews and approves requests under <strong>Admin → Department SPOCs</strong>.
                        </p>
                        <label htmlFor="req-name">Full Name<input id="req-name" name="name" value={reqForm.name} onChange={(e) => setReqForm({ ...reqForm, name: e.target.value })} required /></label>
                        <label htmlFor="req-user">Preferred Username<input id="req-user" name="username" value={reqForm.username} onChange={(e) => setReqForm({ ...reqForm, username: e.target.value })} required placeholder="e.g. spoc_cse_lead" /></label>
                        <div className="cd-grid">
                            <label htmlFor="req-dept">
                                Department
                                <select id="req-dept" name="dept" value={reqForm.dept} onChange={(e) => setReqForm({ ...reqForm, dept: e.target.value })}>
                                    {DEPT_CHOICES.map((d) => <option key={d} value={d}>{d}</option>)}
                                </select>
                            </label>
                            {reqForm.dept === 'CSE/IT/AI&ML/AI&DS' && (
                                <label htmlFor="req-subdept">
                                    CSE Allied Branch Slot
                                    <select id="req-subdept" name="sub_dept" value={reqForm.sub_dept} onChange={(e) => setReqForm({ ...reqForm, sub_dept: e.target.value })}>
                                        {CSE_ALLIED_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                                    </select>
                                </label>
                            )}
                        </div>
                        <div className="cd-grid">
                            <label htmlFor="req-mobile">Mobile (10 digits)<input id="req-mobile" name="mobile" value={reqForm.mobile} onChange={(e) => setReqForm({ ...reqForm, mobile: e.target.value })} required /></label>
                            <label htmlFor="req-email">Email (optional)<input id="req-email" name="email" type="email" value={reqForm.email} onChange={(e) => setReqForm({ ...reqForm, email: e.target.value })} /></label>
                        </div>
                        <label htmlFor="req-pass">Password (min 8 chars)<input id="req-pass" name="password" type="password" minLength={8} value={reqForm.password} onChange={(e) => setReqForm({ ...reqForm, password: e.target.value })} required /></label>
                        {error && <p className="cd-error" role="alert">{error}</p>}
                        {reqSuccess && <p className="cd-ok" role="status">{reqSuccess}</p>}
                        <button type="submit" className="cd-btn" style={{ marginTop: 12 }} disabled={busy}>
                            {busy ? 'Submitting…' : 'Submit SPOC Request'}
                        </button>
                        <button type="button" className="cd-linkbtn" onClick={() => { setError(''); setReqSuccess(''); setAuthMode('login'); }}>
                            ← Back to SPOC Login
                        </button>
                    </form>
                )}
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

            <header className="cd-topbar">
                <div className="cd-topbar-left">
                    <img src={`${BASE}Assets/stepcone_favicon.png`} alt="STEPCONE" />
                    <div>
                        <div className="cd-topbar-title">SPOC Portal · {scopeTitle}</div>
                        <div className="cd-topbar-sub">
                            Signed in as {session.name} ({session.username})
                            {isCseAllied ? ' · Shared access to all CSE Allied events' : isCentral ? ' · Central Events SPOC (all branches)' : ''}
                        </div>
                    </div>
                </div>
                <div className="cd-topbar-right">
                    <ThemeSwitch className="ap-ts" />
                    <Link to="/" className="cd-btn cd-btn--ghost">Public Site</Link>
                    <button type="button" className="cd-btn cd-btn--ghost" onClick={loadData}>Refresh</button>
                    <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPwOpen(true)}>Password</button>
                    <button type="button" className="cd-btn cd-btn--danger" onClick={signOut}>Sign out</button>
                </div>
            </header>

            <div className="cd-wide">
                <div className="cd-head" style={{ marginBottom: 14 }}>
                    <div>
                        <h1>{scopeTitle} — Events, Counts &amp; Operations</h1>
                        <p className="cd-sub" style={{ marginBottom: 0 }}>
                            {rows === null
                                ? 'Loading department data…'
                                : `Managing ${deptEvents.length} department event${deptEvents.length === 1 ? '' : 's'} · ${totals.totalTeams} confirmed team${totals.totalTeams === 1 ? '' : 's'} · ${totals.totalParticipants} participant${totals.totalParticipants === 1 ? '' : 's'}`}
                        </p>
                    </div>
                    {isCseAllied && (
                        <span className="cd-badge cd-badge--ok">
                            4 CSE Allied SPOCs · Shared Department Pool
                        </span>
                    )}
                    {isCentral && (
                        <span className="cd-badge cd-badge--ok">
                            Central Events SPOC · All 5 Central Events
                        </span>
                    )}
                </div>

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
                        <p className="cd-kpi-sub">
                            {totals.internal} Internal · {totals.external} External
                            {crossDeptRows.length > 0 && (
                                <>
                                    {' · '}
                                    <button
                                        type="button"
                                        onClick={() => { setEventFilter('OTHER_DEPT'); setPage(1); setTab('registrations'); }}
                                        style={{ background: 'none', border: 0, padding: 0, color: 'var(--ap-accent, #38bdf8)', cursor: 'pointer', font: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
                                    >
                                        +{crossDeptRows.length} in other depts
                                    </button>
                                </>
                            )}
                        </p>
                    </div>
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">Attendance Present</p>
                        <p className="cd-kpi-val">{totals.attended} / {totals.totalParticipants}</p>
                        <p className="cd-kpi-sub">Live check-in count</p>
                    </div>
                    <div className="cd-kpi">
                        <p className="cd-kpi-label">SOP Rulebooks Ready</p>
                        <p className="cd-kpi-val">{deptEvents.filter((e) => !!e.ruleBook).length} / {deptEvents.length}</p>
                        <p className="cd-kpi-sub">Upload inside Update Event tab</p>
                    </div>
                </div>

                <nav className="cd-tabs" aria-label="SPOC sections">
                    <button type="button" className={`cd-tab ${tab === 'overview' ? 'is-active' : ''}`} onClick={() => setTab('overview')}>
                        Events &amp; Counts ({deptEvents.length})
                    </button>
                    <button type="button" className={`cd-tab ${tab === 'registrations' ? 'is-active' : ''}`} onClick={() => setTab('registrations')}>
                        Registrations &amp; Attendance ({totals.totalParticipants})
                    </button>
                    <button type="button" className={`cd-tab ${tab === 'unregistered' ? 'is-active' : ''}`} onClick={() => setTab('unregistered')}>
                        Not Registered Students
                    </button>
                    {isCseSpoc && (
                        <button type="button" className={`cd-tab ${tab === 'cse_sections' ? 'is-active' : ''}`} onClick={() => setTab('cse_sections')}>
                            CSE Section Analytics
                        </button>
                    )}
                    <button type="button" className={`cd-tab ${tab === 'coordmail' ? 'is-active' : ''}`} onClick={() => setTab('coordmail')}>
                        Send to Coordinators
                    </button>
                    <button type="button" className={`cd-tab ${tab === 'manage' ? 'is-active' : ''}`} onClick={() => setTab('manage')}>
                        Update Event Details &amp; SOPs
                    </button>
                </nav>

                {tab === 'overview' && (
                    <section>
                        <div className="cd-toolbar">
                            <input
                                id="spoc-ov-search"
                                name="ovSearch"
                                type="search"
                                placeholder="Filter department events by name, category, or venue…"
                                value={ovSearch}
                                onChange={(e) => setOvSearch(e.target.value)}
                                aria-label="Filter department events"
                            />
                            <select
                                id="spoc-ov-cat"
                                name="ovCategory"
                                value={ovCat}
                                onChange={(e) => setOvCat(e.target.value)}
                                aria-label="Filter by category"
                                style={{ maxWidth: 220 }}
                            >
                                <option value="ALL">All Categories ({deptEvents.length})</option>
                                {categoriesAvailable.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                            </select>
                            <button type="button" className="cd-btn cd-btn--green cd-toolbar-btn" onClick={downloadCountsExcel} disabled={!filteredOverviewEvents.length}>
                                Download Counts Excel
                            </button>
                            <button type="button" className="cd-btn cd-toolbar-btn" onClick={downloadCountsPdf} disabled={!filteredOverviewEvents.length}>
                                Download Counts PDF
                            </button>
                        </div>
                        <div className="cd-table-wrap">
                            <table className="cd-table">
                                <thead>
                                    <tr>
                                        <th>#</th><th>Category</th><th>Event Name</th><th>Fee</th><th>Target</th>
                                        <th>Teams</th><th>Pax</th><th>Present</th><th>Int / Ext</th><th>SOP</th><th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredOverviewEvents.length === 0 ? (
                                        <tr><td colSpan="11" className="cd-empty">{rows === null ? 'Loading…' : 'No events match your filter.'}</td></tr>
                                    ) : filteredOverviewEvents.map((ev, idx) => {
                                        const sopUrl = resolveRuleBookUrl(ev.ruleBook);
                                        const teamsCount = ev._counts?.teams ?? 0;
                                        const target = Number(ev.teamTarget || 0);
                                        const pct = target > 0 ? Math.min(100, Math.round((teamsCount / target) * 100)) : 0;
                                        return (
                                            <tr key={ev.name}>
                                                <td>{idx + 1}</td>
                                                <td><span className="cd-badge">{String(ev._category || '').toUpperCase()}</span></td>
                                                <td className="cd-wrap">
                                                    <strong>{ev.name}</strong>
                                                    {ev.venue && <div style={{ fontSize: '.75rem', color: 'var(--ap-text-2)' }}>Venue: {ev.venue}</div>}
                                                </td>
                                                <td>{ev.registrationClosed ? <span className="cd-badge cd-badge--rejected">Closed</span> : `₹${ev.registrationFee ?? 0}`}</td>
                                                <td>
                                                    {target > 0 ? (
                                                        <div>
                                                            <span>{teamsCount}/{target}</span>
                                                            <div className="spoc-prog-track"><div className="spoc-prog-fill" style={{ width: `${pct}%` }} /></div>
                                                        </div>
                                                    ) : '—'}
                                                </td>
                                                <td><strong>{teamsCount}</strong></td>
                                                <td><strong>{ev._counts?.participants ?? 0}</strong></td>
                                                <td><span className="cd-badge cd-badge--ok">{ev._counts?.attended ?? 0}</span></td>
                                                <td>{ev._counts?.internal ?? 0} / {ev._counts?.external ?? 0}</td>
                                                <td>
                                                    {sopUrl
                                                        ? <a href={sopUrl} target="_blank" rel="noopener noreferrer" className="cd-badge cd-badge--ok" style={{ textDecoration: 'none' }}>View PDF</a>
                                                        : <span className="cd-badge cd-badge--pending">Missing</span>}
                                                </td>
                                                <td className="cd-row-actions">
                                                    <button type="button" onClick={() => { setEventFilter(ev.name); setPage(1); setTab('registrations'); }}>Registrations</button>
                                                    <button type="button" onClick={() => { setCoordMailEvent(ev.name); setTab('coordmail'); }}>Mail Coords</button>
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
                        <div className="cd-card" style={{ marginBottom: 14 }}>
                            <div className="cd-grid" style={{ alignItems: 'end' }}>
                                <label htmlFor="spoc-ev-filter" style={{ marginTop: 0 }}>
                                    Event
                                    <select id="spoc-ev-filter" name="eventFilter" value={eventFilter} onChange={(e) => { setEventFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">All Department Events ({deptEvents.length})</option>
                                        <option value="OTHER_DEPT">Other Dept Events — Our Students ({crossDeptRows.length})</option>
                                        <option value="ALL_INCL_OTHER">All (Dept + Other Depts) ({(rows || []).length + crossDeptRows.length})</option>
                                        <optgroup label="Our Department Events">
                                            {deptEvents.map((e) => <option key={e.name} value={e.name}>{e.name}</option>)}
                                        </optgroup>
                                        {crossDeptEvents.length > 0 && (
                                            <optgroup label="Other Dept Events (Our Students)">
                                                {crossDeptEvents.map((e) => (
                                                    <option key={`other-${e.name}`} value={e.name}>
                                                        {e.name} ({e.dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : e.dept} · {e.count})
                                                    </option>
                                                ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </label>
                                <label htmlFor="spoc-branch-filter" style={{ marginTop: 0 }}>
                                    Branch
                                    <select id="spoc-branch-filter" name="branchFilter" value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">All Branches</option>
                                        {branchesAvailable.map((b) => <option key={b} value={b}>{b}</option>)}
                                    </select>
                                </label>
                                <label htmlFor="spoc-term-filter" style={{ marginTop: 0 }}>
                                    Year / Term
                                    <select id="spoc-term-filter" name="termFilter" value={termFilter} onChange={(e) => { setTermFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">All Years</option>
                                        {termsAvailable.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                </label>
                                <label htmlFor="spoc-gender-filter" style={{ marginTop: 0 }}>
                                    Gender
                                    <select id="spoc-gender-filter" name="genderFilter" value={genderFilter} onChange={(e) => { setGenderFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">All Genders</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                    </select>
                                </label>
                                <label htmlFor="spoc-type-filter" style={{ marginTop: 0 }}>
                                    Affiliation
                                    <select id="spoc-type-filter" name="typeFilter" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">Internal &amp; External</option>
                                        <option value="1">Internal (GMRIT)</option>
                                        <option value="0">External</option>
                                    </select>
                                </label>
                                <label htmlFor="spoc-att-filter" style={{ marginTop: 0 }}>
                                    Attendance
                                    <select id="spoc-att-filter" name="attFilter" value={attFilter} onChange={(e) => { setAttFilter(e.target.value); setPage(1); }}>
                                        <option value="ALL">All Statuses</option>
                                        <option value="1">Present Only</option>
                                        <option value="0">Pending Check-In</option>
                                    </select>
                                </label>
                                <label htmlFor="spoc-view-mode" style={{ marginTop: 0 }}>
                                    View Mode
                                    <select id="spoc-view-mode" name="viewMode" value={viewMode} onChange={(e) => setViewMode(e.target.value)}>
                                        <option value="participants">Participant View ({filteredRows.length})</option>
                                        <option value="teams">Team View ({groupedTeams.length})</option>
                                    </select>
                                </label>
                                <label htmlFor="spoc-reg-search" style={{ marginTop: 0 }}>
                                    Search
                                    <input id="spoc-reg-search" name="regSearch" type="search" placeholder="Name, team, email, mobile…"
                                        value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
                                </label>
                            </div>

                            <div className="cd-actions" style={{ marginTop: 12, justifyContent: 'space-between' }}>
                                <div className="cd-actions">
                                    <span className="cd-badge cd-badge--ok">{filteredRows.length} matching records</span>
                                    <button type="button" className="cd-btn cd-btn--green" onClick={downloadRegsExcel} disabled={!filteredRows.length}>
                                        Download Excel (.xlsx)
                                    </button>
                                    <button type="button" className="cd-btn cd-btn--ghost" onClick={() => downloadRegsPack('multi')} disabled={!filteredRows.length}>
                                        Multi-Sheet Excel
                                    </button>
                                    <button type="button" className="cd-btn cd-btn--ghost" onClick={() => downloadRegsPack('zip')} disabled={!filteredRows.length}>
                                        Events ZIP (.xlsx)
                                    </button>
                                    <button type="button" className="cd-btn" onClick={downloadRegsPdf} disabled={!filteredRows.length}>
                                        Download PDF
                                    </button>
                                    <button type="button" className="cd-btn cd-btn--ghost"
                                        onClick={() => toggleAttendance(filteredRows.filter((r) => !r.is_other_dept).map((r) => r.id), true)}
                                        disabled={!filteredRows.some((r) => !r.is_other_dept) || attBusy}
                                        title="Marks attendance only for your own department's events">
                                        Mark Shown Present
                                    </button>
                                </div>
                                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <span style={{ fontSize: '.82rem', color: 'var(--ap-text-2)' }}>Rows per page:</span>
                                    <select id="spoc-page-size" name="pageSize" style={{ width: 88, padding: '5px 8px' }}
                                        value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
                                        <option value={25}>25</option>
                                        <option value={50}>50</option>
                                        <option value={100}>100</option>
                                        <option value={0}>All</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="cd-table-wrap">
                            {viewMode === 'teams' ? (
                                <table className="cd-table">
                                    <thead><tr><th>Team ID</th><th>Team Name</th><th>Event</th><th>College / Type</th><th>Members</th><th>Present</th><th>Details</th><th>Team Check-In</th></tr></thead>
                                    <tbody>
                                        {groupedTeams.length === 0 ? (
                                            <tr><td colSpan="8" className="cd-empty">{rows === null ? 'Loading…' : 'No matching teams yet.'}</td></tr>
                                        ) : groupedTeams.map((t) => {
                                            const isOther = t.members.some((m) => Boolean(m.is_other_dept));
                                            const hostDept = t.members.find((m) => m.event_dept)?.event_dept || 'OTHER';
                                            const presentCount = t.members.filter((m) => Number(m.attended) === 1).length;
                                            const allPresent = t.members.length > 0 && presentCount === t.members.length;
                                            return (
                                                <tr key={`${t.Eventname}-${t.teamId}-${t.Teamname}`}>
                                                    <td><code>{t.teamId}</code></td>
                                                    <td><strong>{t.Teamname}</strong></td>
                                                    <td className="cd-wrap">
                                                        {t.Eventname}
                                                        {isOther && (
                                                            <div style={{ marginTop: 3 }}>
                                                                <span className="cd-badge cd-badge--pending" style={{ fontSize: '.7rem' }}>
                                                                    Other Dept · {hostDept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : hostDept}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td>{t.College} ({t.Affiliated})</td>
                                                    <td>{t.members.length}</td>
                                                    <td><span className={`cd-badge ${allPresent ? 'cd-badge--ok' : 'cd-badge--pending'}`}>{presentCount}/{t.members.length}</span></td>
                                                    <td className="cd-wrap">
                                                        {t.members.map((m, mi) => (
                                                            <div key={m.id ?? `${m.email}-${mi}`} style={{ fontSize: '.8rem', marginBottom: 2 }}>
                                                                <strong>{m.name}</strong>{m.Branch ? ` (${normalizeBranch(m.Branch)})` : ''}
                                                                {' · '}
                                                                {m.mobile
                                                                    ? <a href={`tel:${String(m.mobile).replace(/\s+/g, '')}`} style={{ whiteSpace: 'nowrap' }}>{m.mobile}</a>
                                                                    : <span style={{ color: 'var(--ap-text-3)' }}>—</span>}
                                                                {m.email ? <span style={{ color: 'var(--ap-text-2)' }}> · {m.email}</span> : null}
                                                            </div>
                                                        ))}
                                                    </td>
                                                    <td className="cd-row-actions">
                                                        {isOther ? (
                                                            <span className="cd-badge" style={{ fontSize: '.72rem' }}>Host Dept Check-In</span>
                                                        ) : (
                                                            <button type="button" className={allPresent ? 'cd-yes' : ''} disabled={attBusy}
                                                                onClick={() => toggleAttendance(t.members.map((m) => m.id), !allPresent)}>
                                                                {allPresent ? 'Present ✓' : 'Mark Team'}
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <table className="cd-table">
                                    <thead><tr><th>#</th><th>Event</th><th>Team</th><th>Participant</th><th>Mobile</th><th>College</th><th>Branch / Yr</th><th>Attendance</th></tr></thead>
                                    <tbody>
                                        {pagedRows.length === 0 ? (
                                            <tr><td colSpan="8" className="cd-empty">{rows === null ? 'Loading…' : 'No matching registrations yet.'}</td></tr>
                                        ) : pagedRows.map((r, i) => {
                                            const isOther = Boolean(r.is_other_dept);
                                            const present = Number(r.attended) === 1;
                                            const rowNum = pageSize === 0 ? i + 1 : (Math.min(page, totalPages) - 1) * pageSize + i + 1;
                                            return (
                                                <tr key={`${isOther ? 'other-' : ''}${r.teamId}-${r.email}-${i}`}>
                                                    <td>{rowNum}</td>
                                                    <td className="cd-wrap">
                                                        {r.Eventname}
                                                        {isOther && (
                                                            <div style={{ marginTop: 3 }}>
                                                                <span className="cd-badge cd-badge--pending" style={{ fontSize: '.7rem' }}>
                                                                    Other Dept · {r.event_dept === 'CSE/IT/AI&ML/AI&DS' ? 'CSE Allied' : (r.event_dept || 'OTHER')}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <strong>{r.Teamname || 'Individual'}</strong>
                                                        {r.teamId && <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>ID: {r.teamId}</div>}
                                                    </td>
                                                    <td className="cd-wrap">
                                                        <strong>{r.name}</strong>
                                                        <div style={{ fontSize: '.75rem', color: 'var(--ap-text-2)' }}>
                                                            {r.email || '—'}
                                                        </div>
                                                    </td>
                                                    <td style={{ whiteSpace: 'nowrap' }}>
                                                        {r.mobile ? <a href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : '—'}
                                                    </td>
                                                    <td>{r.College || (String(r.Affiliated) === '0' ? 'External' : 'GMRIT')}</td>
                                                    <td>{normalizeBranch(r.Branch) === 'UNKNOWN' ? '—' : normalizeBranch(r.Branch)} / {r.Term || '—'}</td>
                                                    <td className="cd-row-actions">
                                                        {isOther ? (
                                                            <span className="cd-badge" style={{ fontSize: '.72rem' }}>Host Dept Check-In</span>
                                                        ) : (
                                                            <button type="button" className={present ? 'cd-yes' : ''} disabled={attBusy}
                                                                onClick={() => toggleAttendance([r.id], !present)}>
                                                                {present ? 'Present ✓' : 'Mark Present'}
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        {viewMode === 'participants' && totalPages > 1 && (
                            <div className="spoc-pager">
                                <span>Page {page} of {totalPages} ({filteredRows.length} rows)</span>
                                <div className="spoc-pager-btns">
                                    <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
                                    <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {tab === 'unregistered' && (
                    <SpocUnregistered
                        token={session.token}
                        scopeTitle={scopeTitle}
                        subDept={session.sub_dept || ''}
                        onViewRegistered={() => setTab('registrations')}
                        onPdfBusy={setPdfBusy}
                    />
                )}

                {isCseSpoc && tab === 'cse_sections' && (
                    <SpocCseSections
                        token={session.token}
                        onPdfBusy={setPdfBusy}
                    />
                )}

                {tab === 'coordmail' && (
                    <SpocCoordinatorMail
                        token={session.token}
                        scopeTitle={scopeTitle}
                        dept={session.dept || ''}
                        deptEvents={deptEvents}
                        initialEvent={coordMailEvent}
                    />
                )}

                {tab === 'manage' && draft && (
                    <section className="cd-card">
                        <div className="cd-head" style={{ marginBottom: 12 }}>
                            <div>
                                <h2>Update Department Event &amp; SOP Rulebook</h2>
                                <p className="cd-sub" style={{ marginBottom: 0 }}>
                                    Scoped editing: update SOP PDFs, venue, schedule, description, rounds, guidelines, requirements, and coordinator contacts for your department.
                                    Fees, prizes, and global registration gates remain Admin-managed.
                                </p>
                            </div>
                        </div>

                        <label htmlFor="spoc-edit-select" style={{ maxWidth: 480 }}>
                            Select Event to Update
                            <select id="spoc-edit-select" name="editEvent" value={editEventName} onChange={(e) => setEditEventName(e.target.value)}>
                                {deptEvents.map((e) => <option key={e.name} value={e.name}>{e.name}</option>)}
                            </select>
                        </label>

                        {currentEditableMeta && (
                            <div className="spoc-spec-bar" aria-label="Admin-managed read-only specs">
                                <span>Category: <strong>{String(currentEditableMeta._category || '—').toUpperCase()}</strong></span>
                                <span>Status: <strong>{currentEditableMeta.registrationClosed ? 'Closed' : 'Open'}</strong></span>
                                <span>Fee: <strong>₹{currentEditableMeta.registrationFee ?? 0}</strong></span>
                                <span>Team Size: <strong>{currentEditableMeta.minTeamSize || 1}–{currentEditableMeta.teamSize || 1}</strong></span>
                                <span>Target Teams: <strong>{currentEditableMeta.teamTarget ?? '—'}</strong></span>
                                {currentEditableMeta.firstPrize && <span>1st Prize: <strong>{currentEditableMeta.firstPrize}</strong></span>}
                            </div>
                        )}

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
                                <label htmlFor="ev-time">
                                    Event Time
                                    <input id="ev-time" name="time" value={draft.time}
                                        onChange={(e) => setDraft({ ...draft, time: e.target.value })} placeholder="e.g. 9:00 AM – 5:00 PM" />
                                </label>
                                <label htmlFor="ev-duration">
                                    Duration Label
                                    <input id="ev-duration" name="duration" value={draft.duration}
                                        onChange={(e) => setDraft({ ...draft, duration: e.target.value })} placeholder="e.g. 2 Days" />
                                </label>
                                <label htmlFor="ev-venue">
                                    Venue / Lab / Hall
                                    <input id="ev-venue" name="venue" value={draft.venue}
                                        onChange={(e) => setDraft({ ...draft, venue: e.target.value })} placeholder="e.g. Civil Seminar Hall" />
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
