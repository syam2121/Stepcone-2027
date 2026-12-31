import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { exportExcelSheet, exportMultiSheetExcel, exportPrintablePdf, exportZipOfExcelFiles } from '../../../utils/exportTools';
import { notify } from '../../../utils/notify';
import { BRANCH_OPTIONS, loadEventsCatalog, normalizeBranch } from './eventsCatalog';
import { passPrices } from '../../../utils/passPrices.js';
import useLiveRefresh from '../../../utils/useLiveRefresh.js';
import ThermalBillModal from '../../../Components/ui/ThermalBillModal';

const DATASETS = [
  { id: 'allevents', label: 'All Paid Event Registrations', kind: 'event' },
  { id: 'event', label: 'Specific Event', kind: 'event' },
  { id: 'Internal', label: 'Internal Students (GMRIT)', kind: 'student' },
  { id: 'External', label: 'External Students (All)', kind: 'student' },
  { id: 'six', label: 'External — Pass with stay', kind: 'student' },
  { id: 'four', label: 'External — Pass only', kind: 'student' },
  { id: 'bulk_students', label: 'External — Bulk Package', kind: 'student' },
  { id: 'bulk_reg', label: 'Bulk College Referrals', kind: 'bulk' },
  { id: 'non_registered', label: 'Non-Registered Students (GMRIT)', kind: 'nonreg' },
];

const randomPwd = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

const extractPhone = (text) => {
  const m = String(text ?? '').match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
  return m ? m[1] : '';
};

const renderPhone = (val) => {
  const clean = String(val ?? '').trim();
  if (!clean) return <span style={{ color: 'var(--ap-text-3)' }}>—</span>;
  const href = clean.replace(/[^\d+]/g, '');
  if (!href) return <span style={{ color: 'var(--ap-text-3)' }}>—</span>;
  return <a className="ap-phone-link" href={`tel:${href}`}>{clean}</a>;
};

export default function AdminRegistrations({ preset }) {
  const [dataset, setDataset] = useState(preset?.dataset || 'allevents');
  const [selectedEvent, setSelectedEvent] = useState(preset?.eventName || '');
  const [branch, setBranch] = useState(preset?.branch || 'ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [eventFilter, setEventFilter] = useState('ALL');
  const [termFilter, setTermFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [mobileFilter, setMobileFilter] = useState('ALL');
  const [nonRegEvent, setNonRegEvent] = useState('Global');
  const [affiliationFilter, setAffiliationFilter] = useState('ALL'); // ALL | 1 | 0
  const [attendedFilter, setAttendedFilter] = useState('ALL'); // ALL | YES | NO
  const [evCountFilter, setEvCountFilter] = useState('ALL'); // students: ALL | 0 | 1+ | 1 | 2 | 3+ | 5+
  const [search, setSearch] = useState('');
  const [teamView, setTeamView] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [catalog, setCatalog] = useState({ flatEvents: [], deptNames: [] });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);
  const [markingId, setMarkingId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [opBusy, setOpBusy] = useState(false);

  // Styled modals (replaces browser prompt/confirm)
  const [pwdModal, setPwdModal] = useState(null); // { email, name, password, notify, saving, result }
  const [spotModal, setSpotModal] = useState(null);
  const [editRegModal, setEditRegModal] = useState(null);
  const [studentModal, setStudentModal] = useState(null);
  const [verifyPassModal, setVerifyPassModal] = useState(null);
  const [broadcastModal, setBroadcastModal] = useState(null);
  const [deleteRegModal, setDeleteRegModal] = useState(null);
  const [deleteStudentModal, setDeleteStudentModal] = useState(null);
  const [bulkModal, setBulkModal] = useState(null);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkDelModal, setBulkDelModal] = useState(null);
  const [billModal, setBillModal] = useState(null);
  const [packModal, setPackModal] = useState(null); // { dept, search, selected: Set, useFilters }
  const [packBusy, setPackBusy] = useState(false);

  const openBill = (heading, bill) => setBillModal({ heading, bill });

  useEffect(() => {
    if (!preset) return;
    if (preset.dataset) setDataset(preset.dataset);
    if (preset.eventName) setSelectedEvent(preset.eventName);
    if (preset.branch) setBranch(preset.branch);
    setPage(1);
  }, [preset]);

  useEffect(() => {
    loadEventsCatalog().then(setCatalog).catch(() => {});
  }, []);

  const currentKind = useMemo(
    () => DATASETS.find((d) => d.id === dataset)?.kind || 'event',
    [dataset]
  );

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (dataset === 'event' && !selectedEvent) {
      setRows([]);
      return;
    }
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      let data = [];
      if (currentKind === 'event') {
        const target = dataset === 'event' ? selectedEvent : 'allevents';
        const res = await axios.post(`${BASE}stepcone_backend/sc_admin.php`, { event: target });
        if (res.data?.status === 'success') data = res.data.EventData || [];
        else data = [];
      } else if (currentKind === 'student') {
        const res = await axios.post(`${BASE}stepcone_backend/sc_admin_students.php`, {
          participant: dataset,
          branch: branch !== 'ALL' ? branch : '',
        });
        if (res.data?.status === 'success') data = res.data.EventData || [];
        else data = [];
      } else if (currentKind === 'bulk') {
        const res = await axios.get(`${BASE}stepcone_backend/sc_admin_bulk_fetch.php`);
        data = Array.isArray(res.data) ? res.data : [];
      } else if (currentKind === 'nonreg') {
        const res = await axios.post(`${BASE}stepcone_backend/sc_treasurer_non_registered_list.php`, {
          event: nonRegEvent || 'Global',
        });
        if (res.data?.status === 'success') data = res.data.data || [];
        else data = [];
      }
      setRows(data);
      if (silent) {
        const validIds = new Set(data.map((r) => Number(r.id)).filter(Boolean));
        setSelectedIds((prev) => (prev.length ? prev.filter((id) => validIds.has(id)) : prev));
      } else {
        setSelectedIds([]);
        setPage(1);
      }
    } catch {
      if (!silent) {
        setError('Failed to fetch records from backend.');
        setRows([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dataset, selectedEvent, currentKind, branch, nonRegEvent]);

  useEffect(() => { fetchData(); }, [fetchData]);
  const silentRefresh = useCallback(() => fetchData({ silent: true }), [fetchData]);
  useLiveRefresh(silentRefresh);   // new payments show up without wiping selections or page

  const deptEventNames = useMemo(() => {
    if (deptFilter === 'ALL') return null;
    return new Set(catalog.flatEvents.filter((e) => e.dept === deptFilter).map((e) => e.name));
  }, [catalog.flatEvents, deptFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (currentKind === 'event') {
        if (deptEventNames && !deptEventNames.has(r.Eventname)) return false;
        if (dataset === 'allevents' && eventFilter !== 'ALL' && String(r.Eventname || '').trim() !== eventFilter) return false;
        if (branch !== 'ALL' && normalizeBranch(r.Branch || r.branch) !== branch) return false;
        if (termFilter !== 'ALL') {
          const digits = String(r.Term || r.term || '').replace(/[^0-9]/g, '');
          if (digits !== termFilter) return false;
        }
        if (affiliationFilter !== 'ALL' && String(r.Affiliated ?? '') !== affiliationFilter) return false;
        if (attendedFilter === 'YES' && !Number(r.attended || 0)) return false;
        if (attendedFilter === 'NO' && Number(r.attended || 0)) return false;
      } else if (currentKind === 'student') {
        if (branch !== 'ALL' && normalizeBranch(r.branch) !== branch) return false;
        if (termFilter !== 'ALL') {
          const digits = String(r.term || '').replace(/[^0-9]/g, '');
          if (digits !== termFilter) return false;
        }
        if (evCountFilter !== 'ALL') {
          const n = Number(r.event_count || 0);
          if (evCountFilter === '0' && n !== 0) return false;
          if (evCountFilter === '1+' && n < 1) return false;
          if (evCountFilter === '1' && n !== 1) return false;
          if (evCountFilter === '2' && n !== 2) return false;
          if (evCountFilter === '3+' && n < 3) return false;
          if (evCountFilter === '5+' && n < 5) return false;
        }
      } else if (currentKind === 'nonreg') {
        if (branch !== 'ALL' && normalizeBranch(r.branch) !== branch) return false;
        if (termFilter !== 'ALL') {
          const digits = String(r.term || '').replace(/[^0-9]/g, '');
          if (digits !== termFilter) return false;
        }
        if (sectionFilter !== 'ALL' && String(r.section || '').trim() !== sectionFilter) return false;
        if (genderFilter !== 'ALL') {
          const g = String(r.gender || '').trim().toUpperCase();
          const norm = g === 'M' || g === 'MALE' ? 'Male' : (g === 'F' || g === 'FEMALE' ? 'Female' : '');
          if (norm !== genderFilter) return false;
        }
        const hasMob = Boolean(String(r.mobile || '').trim());
        if (mobileFilter === 'YES' && !hasMob) return false;
        if (mobileFilter === 'NO' && hasMob) return false;
      }
      if (!q) return true;
      if (currentKind === 'bulk' && Array.isArray(r.students)) {
        const inStudents = r.students.some((s) => (
          s && [s.username, s.name, s.email, s.mobile, s.branch].some((v) => String(v ?? '').toLowerCase().includes(q))
        ));
        if (inStudents) return true;
      }
      return Object.values(r).some((v) => {
        if (v && typeof v === 'object') return false;
        return String(v ?? '').toLowerCase().includes(q);
      });
    });
  }, [rows, currentKind, deptEventNames, eventFilter, branch, termFilter, sectionFilter, genderFilter, mobileFilter, affiliationFilter, attendedFilter, evCountFilter, search]);

  // Event-wise counts from currently loaded paid event rows (for dropdown & ZIP/multi-sheet pack modal)
  const eventCountMap = useMemo(() => {
    const m = new Map();
    if (currentKind !== 'event') return m;
    rows.forEach((r) => {
      const en = String(r.Eventname || '').trim();
      if (!en) return;
      const cur = m.get(en) || { pax: 0, teams: new Set() };
      cur.pax += 1;
      const tid = String(r.teamId || '').trim();
      cur.teams.add(tid && tid !== '0' ? `t:${tid}` : `r:${r.id}`);
      m.set(en, cur);
    });
    return m;
  }, [rows, currentKind]);

  const deptScopedEventOptions = useMemo(() => {
    const list = deptFilter === 'ALL'
      ? catalog.flatEvents
      : catalog.flatEvents.filter((e) => e.dept === deptFilter);
    return list.map((e) => e.name);
  }, [catalog.flatEvents, deptFilter]);

  const nonRegSections = useMemo(() => {
    if (currentKind !== 'nonreg') return [];
    const s = new Set();
    rows.forEach((r) => {
      if (branch !== 'ALL' && normalizeBranch(r.branch) !== branch) return;
      const sec = String(r.section || '').trim();
      if (sec) s.add(sec);
    });
    return [...s].sort();
  }, [rows, currentKind, branch]);

  const evCountStats = useMemo(() => {
    if (currentKind !== 'student') return null;
    const s = { total: rows.length, none: 0, some: 0, regs: 0 };
    rows.forEach((r) => { const n = Number(r.event_count || 0); if (n) { s.some += 1; s.regs += n; } else s.none += 1; });
    return s;
  }, [rows, currentKind]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedRows = useMemo(() => {
    if (pageSize === 0) return filtered;
    const start = (Math.min(page, totalPages) - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize, totalPages]);

  // Group into teams when teamView is active on event records
  const teamGroups = useMemo(() => {
    if (!teamView || currentKind !== 'event') return [];
    const map = new Map();
    filtered.forEach((r) => {
      const key = r.teamId ? `${r.Eventname}::${r.teamId}` : `solo::${r.id}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          event: r.Eventname,
          teamId: r.teamId || '-',
          teamName: r.Teamname || '(Individual)',
          members: [],
          amount: r.amount,
          transId: r.TransId,
        });
      }
      map.get(key).members.push(r);
    });
    return Array.from(map.values());
  }, [teamView, currentKind, filtered]);

  const toggleAttendance = async (ids, nextState) => {
    if (!ids.length) return;
    setMarkingId(ids.join(','));
    try {
      const res = await axios.post(`${BASE}stepcone_backend/sc_attendance.php`, {
        ids,
        attended: !!nextState,
      });
      if (res.data?.status === 'success') {
        const idSet = new Set(ids);
        setRows((prev) => prev.map((r) => (idSet.has(r.id) ? { ...r, attended: nextState ? 1 : 0 } : r)));
        notify(nextState ? 'Marked present.' : 'Attendance cleared.', 'ok');
      } else {
        notify(res.data?.message || 'Could not update attendance.', 'error');
      }
    } catch {
      notify('Attendance update request failed.', 'error');
    } finally {
      setMarkingId(null);
    }
  };

  const openPwdModal = (email, name) => {
    setPwdModal({
      email,
      name: name || email,
      password: randomPwd(),
      notify: true,
      saving: false,
      result: '',
    });
  };

  const submitPwdReset = async (e) => {
    e.preventDefault();
    if (!pwdModal?.password || pwdModal.password.trim().length < 4) {
      notify('Password must be at least 4 characters.', 'error');
      return;
    }
    setPwdModal((m) => ({ ...m, saving: true, result: '' }));
    try {
      const res = await axios.post(`${BASE}stepcone_backend/sc_reset_password.php`, {
        email: pwdModal.email,
        password: pwdModal.password.trim(),
        notify: !!pwdModal.notify,
      });
      if (res.data?.status === 'success') {
        notify(`Password updated for ${pwdModal.email}`, 'ok');
        setPwdModal((m) => ({
          ...m,
          saving: false,
          result: `Password updated cleanly (${res.data.emailed ? 'email dispatched' : 'no email sent'}).`,
        }));
      } else {
        notify(res.data?.message || 'Reset failed.', 'error');
        setPwdModal((m) => ({ ...m, saving: false }));
      }
    } catch {
      notify('Password reset request failed.', 'error');
      setPwdModal((m) => ({ ...m, saving: false }));
    }
  };

  const OPS_URL = `${BASE}stepcone_backend/sc_admin_ops.php`;

  const toggleSelectRow = (id) => {
    if (!id) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const visibleSelectableIds = useMemo(() => {
    if (currentKind === 'event' && teamView) {
      return teamGroups.flatMap((g) => g.members.map((m) => Number(m.id))).filter(Boolean);
    }
    return pagedRows.map((r) => Number(r.id)).filter(Boolean);
  }, [currentKind, teamView, teamGroups, pagedRows]);

  const allFilteredSelectableIds = useMemo(
    () => filtered.map((r) => Number(r.id)).filter(Boolean),
    [filtered]
  );

  const allVisibleSelected = visibleSelectableIds.length > 0 && visibleSelectableIds.every((id) => selectedIds.includes(id));
  const allFilteredSelected = allFilteredSelectableIds.length > 0 && allFilteredSelectableIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleSelectableIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleSelectableIds])));
    }
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(Array.from(new Set(allFilteredSelectableIds)));
    }
  };

  const toggleSelectIds = (ids) => {
    const clean = ids.map(Number).filter(Boolean);
    if (!clean.length) return;
    const allIn = clean.every((id) => selectedIds.includes(id));
    setSelectedIds((prev) => (allIn ? prev.filter((id) => !clean.includes(id)) : Array.from(new Set([...prev, ...clean]))));
  };

  const resendMails = async (ids) => {
    if (!ids.length) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, { action: 'resend_confirmation', ids });
      if (res.data?.status === 'success') {
        notify(`Sent ${res.data.sent || 0} email(s)${res.data.failed ? ` (${res.data.failed} failed)` : ''}.`, res.data.failed ? 'error' : 'ok');
      } else {
        notify(res.data?.message || 'Resend failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Email request failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitDeleteRegs = async () => {
    if (!deleteRegModal?.ids?.length) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, { action: 'delete_registrations', ids: deleteRegModal.ids });
      if (res.data?.status === 'success') {
        const delSet = new Set(deleteRegModal.ids);
        setRows((prev) => prev.filter((r) => !delSet.has(Number(r.id))));
        setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
        notify(`Deleted ${res.data.deleted ?? deleteRegModal.ids.length} registration row(s).`, 'ok');
        setDeleteRegModal(null);
      } else {
        notify(res.data?.message || 'Delete failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Delete request failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastModal?.ids?.length) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, {
        action: 'broadcast_email',
        ids: broadcastModal.ids,
        subject: broadcastModal.subject,
        message: broadcastModal.message,
        includeWhatsapp: !!broadcastModal.includeWhatsapp,
      });
      if (res.data?.status === 'success') {
        notify(`Notice sent to ${res.data.sent || 0} recipient(s).`, res.data.failed ? 'error' : 'ok');
        setBroadcastModal(null);
      } else {
        notify(res.data?.message || 'Broadcast failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Broadcast request failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitEditReg = async (e) => {
    e.preventDefault();
    if (!editRegModal) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, { action: 'update_registration', ...editRegModal });
      if (res.data?.status === 'success') {
        notify('Registration record updated.', 'ok');
        setEditRegModal(null);
        fetchData();
      } else {
        notify(res.data?.message || 'Update failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Update failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitSpotReg = async (e) => {
    e.preventDefault();
    if (!spotModal?.eventName) {
      notify('Select an event.', 'error');
      return;
    }
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, { action: 'manual_register', ...spotModal });
      if (res.data?.status === 'success') {
        const count = Array.isArray(res.data.rows) ? res.data.rows.length : (res.data.rows || 0);
        notify(`Spot registered ${count} member(s) (${res.data.teamId}).`, 'ok');
        setSpotModal(null);
        if (currentKind === 'event') fetchData();
      } else {
        notify(res.data?.message || 'Spot registration failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Spot registration failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitCreateStudent = async (e) => {
    e.preventDefault();
    if (!studentModal) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, { action: 'create_student', ...studentModal });
      if (res.data?.status === 'success') {
        notify(`Student account saved (${res.data.email}).`, 'ok');
        setStudentModal(null);
        if (currentKind === 'student') fetchData();
      } else {
        notify(res.data?.message || 'Could not create student.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Student creation failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitVerifyPass = async (e) => {
    e.preventDefault();
    if (!verifyPassModal) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, {
        action: 'verify_external_pass',
        email: verifyPassModal.email,
        paid_amount: Number(verifyPassModal.paid_amount),
      });
      if (res.data?.status === 'success') {
        notify(`Verified ₹${verifyPassModal.paid_amount} pass for ${verifyPassModal.email}`, 'ok');
        setVerifyPassModal(null);
        fetchData();
      } else {
        notify(res.data?.message || 'Verification failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Verification failed.', 'error');
    }
    setOpBusy(false);
  };

  const openBulkCreateModal = () => {
    setBulkCsvText('');
    setBulkModal({
      isNew: true,
      id: 0,
      college: '',
      faculty: '',
      package: String(passPrices().bulkPassOnly),
      amount_paid: '',
      status: 'Success',
      txnid: '',
      students: [{ username: '', email: '', mobile: '', branch: 'CSE', term: '3', gender: 'Male' }],
      syncStudents: true,
      sendMail: true,
    });
  };

  const openBulkEditModal = (r) => {
    setBulkCsvText('');
    setBulkModal({
      isNew: false,
      id: Number(r.id),
      college: r.college || '',
      faculty: r.faculty || '',
      package: String(r.package || passPrices().bulkPassOnly),
      amount_paid: String(r.amount_paid ?? ''),
      status: r.status || 'Success',
      txnid: r.txnid || '',
      students: Array.isArray(r.students) && r.students.length
        ? r.students.map((s) => ({
            username: s.username || s.name || '',
            email: s.email || '',
            mobile: s.mobile || '',
            branch: s.branch || 'CSE',
            term: s.term || '3',
            gender: s.gender || 'Male',
          }))
        : [],
      syncStudents: true,
      sendMail: false,
    });
  };

  const importCsvIntoBulkModal = () => {
    const lines = String(bulkCsvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) {
      notify('Paste comma-separated lines first: Name, Email, Mobile, Branch, Year, Gender', 'error');
      return;
    }
    const parsed = [];
    lines.forEach((line) => {
      const parts = line.split(/[,\t]/).map((p) => p.trim());
      const email = parts.find((p) => p.includes('@')) || parts[1] || '';
      if (!email || !email.includes('@')) return;
      parsed.push({
        username: parts[0] && !parts[0].includes('@') ? parts[0] : email.split('@')[0],
        email,
        mobile: parts[2] || '',
        branch: parts[3] || 'CSE',
        term: parts[4] || '3',
        gender: parts[5] || 'Male',
      });
    });
    if (!parsed.length) {
      notify('No valid email rows found in CSV text.', 'error');
      return;
    }
    setBulkModal((prev) => ({
      ...prev,
      students: [...(prev.students || []).filter((s) => s.email.trim() || s.username.trim()), ...parsed],
    }));
    setBulkCsvText('');
    notify(`Added ${parsed.length} student row(s) to roster.`, 'ok');
  };

  const submitBulkModal = async (e) => {
    e.preventDefault();
    if (!bulkModal) return;
    setOpBusy(true);
    try {
      const action = bulkModal.isNew ? 'bulk_create' : 'bulk_save_roster';
      const res = await axios.post(OPS_URL, {
        action,
        id: bulkModal.id,
        college: bulkModal.college,
        faculty: bulkModal.faculty,
        package: bulkModal.package,
        amount_paid: bulkModal.amount_paid,
        status: bulkModal.status,
        txnid: bulkModal.txnid,
        students: bulkModal.students,
        syncStudents: !!bulkModal.syncStudents,
        sendMail: !!bulkModal.sendMail,
      });
      if (res.data?.status === 'success') {
        notify(res.data.message || 'Bulk referral saved.', 'ok');
        setBulkModal(null);
        setDataset('bulk_reg');
        fetchData();
      } else {
        notify(res.data?.message || 'Could not save bulk referral.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Bulk registration request failed.', 'error');
    }
    setOpBusy(false);
  };

  const approvePendingBulk = async (r) => {
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, {
        action: 'bulk_save_roster',
        id: Number(r.id),
        college: r.college,
        faculty: r.faculty,
        package: r.package,
        amount_paid: r.amount_paid,
        status: 'Success',
        students: Array.isArray(r.students) ? r.students : [],
        syncStudents: true,
        sendMail: true,
      });
      if (res.data?.status === 'success') {
        notify(`Approved ${r.college} (${res.data.synced || 0} student accounts activated).`, 'ok');
        fetchData();
      } else {
        notify(res.data?.message || 'Could not approve bulk referral.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Approval failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitBulkDelete = async () => {
    if (!bulkDelModal?.ids?.length) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, {
        action: 'bulk_delete',
        ids: bulkDelModal.ids,
        deleteStudents: !!bulkDelModal.deleteStudents,
      });
      if (res.data?.status === 'success') {
        const delSet = new Set(bulkDelModal.ids);
        setRows((prev) => prev.filter((r) => !delSet.has(Number(r.id))));
        setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
        notify(res.data.message || `Deleted ${res.data.deleted ?? bulkDelModal.ids.length} bulk referral(s).`, 'ok');
        setBulkDelModal(null);
      } else {
        notify(res.data?.message || 'Delete failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Delete request failed.', 'error');
    }
    setOpBusy(false);
  };

  const submitDeleteStudents = async () => {
    if (!deleteStudentModal?.ids?.length) return;
    setOpBusy(true);
    try {
      const res = await axios.post(OPS_URL, {
        action: 'delete_students',
        table: deleteStudentModal.table,
        ids: deleteStudentModal.ids,
        deleteEvents: !!deleteStudentModal.deleteEvents,
      });
      if (res.data?.status === 'success') {
        const delSet = new Set(deleteStudentModal.ids);
        setRows((prev) => prev.filter((r) => !delSet.has(Number(r.id))));
        setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
        notify(res.data.message || `Deleted ${res.data.deleted ?? deleteStudentModal.ids.length} student account(s).`, 'ok');
        setDeleteStudentModal(null);
      } else {
        notify(res.data?.message || 'Delete failed.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Delete request failed.', 'error');
    }
    setOpBusy(false);
  };

  const openSelectedDeleteModal = () => {
    if (!selectedIds.length) return;
    if (currentKind === 'event') {
      setDeleteRegModal({
        ids: selectedIds,
        labels: rows.filter((r) => selectedIds.includes(Number(r.id))).map((r) => `${r.name} (${r.Eventname})`),
      });
    } else if (currentKind === 'student') {
      const table = dataset === 'Internal' ? 'gmrit' : 'non_gmrit';
      setDeleteStudentModal({
        table,
        ids: selectedIds,
        labels: rows.filter((r) => selectedIds.includes(Number(r.id))).map((r) => `${r.username} (${r.email})`),
        deleteEvents: false,
      });
    } else if (currentKind === 'bulk') {
      setBulkDelModal({
        ids: selectedIds,
        labels: rows.filter((r) => selectedIds.includes(Number(r.id))).map((r) => `${r.college} (${r.txnid})`),
        deleteStudents: false,
      });
    }
  };

  const buildExportShape = () => {
    if (currentKind === 'event') {
      const cols = ['#', 'Event', 'Name', 'Email', 'Mobile', 'Branch', 'Year', 'Type', 'Team Name', 'Team ID', 'Amount', 'Trans ID', 'Attended'];
      const out = filtered.map((r, i) => [
        i + 1,
        r.Eventname,
        r.name,
        r.email,
        r.mobile,
        normalizeBranch(r.Branch || r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch || r.branch),
        r.Term || r.term || '-',
        /^FREEWS-/i.test(String(r.TransId || '')) ? 'External - Free Promotion' : String(r.Affiliated) === '1' ? 'Internal' : 'External',
        r.Teamname || '-',
        r.teamId || '-',
        /^FREEWS-/i.test(String(r.TransId || '')) ? '0 (Free - General Pass)' : r.amount ?? 0,
        r.TransId || '-',
        Number(r.attended || 0) ? 'Present' : 'No',
      ]);
      return { cols, out };
    }
    if (currentKind === 'student') {
      const isExt = dataset !== 'Internal';
      const cols = isExt
        ? ['#', 'Name', 'Email', 'Mobile', 'College', 'Branch', 'Year', 'Stepcone ID', 'Paid', 'Status', 'Trans ID', 'Event regs', 'Events']
        : ['#', 'Name', 'JNTU No', 'Email', 'Mobile', 'Branch', 'Year', 'Gender', 'Status', 'Trans ID', 'Event regs', 'Events'];
      const out = filtered.map((r, i) => (
        isExt
          ? [i + 1, r.username, r.email, r.mobile, r.clg_name || '-', normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch), r.term || '-', r.stepcone_id || '-', r.paid_amount ?? 0, r.TransStatus || '-', r.TransId || '-', Number(r.event_count || 0), r.event_names || '-']
          : [i + 1, r.username, r.jntu || r.jntuno || '-', r.email, r.mobile, normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch), r.term || '-', r.gender || '-', r.TransStatus || '-', r.TransId || '-', Number(r.event_count || 0), r.event_names || '-']
      ));
      return { cols, out };
    }
    if (currentKind === 'nonreg') {
      const cols = ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Gender', 'Mobile', 'Email'];
      const out = filtered.map((r, i) => [
        i + 1,
        r.username || '-',
        r.jntuno || '-',
        normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch),
        r.term || '-',
        r.section || '-',
        r.gender || '-',
        r.mobile || '-',
        r.email || '-',
      ]);
      return { cols, out };
    }
    const cols = ['#', 'College', 'Faculty', 'Coordinator Mobile', 'Package', 'Students', 'Amount', 'Status', 'Txn ID', 'Date'];
    const out = filtered.map((r, i) => [
      i + 1, r.college, r.faculty, r.mobile || extractPhone(r.faculty) || '-', r.package, r.count, r.amount_paid, r.status || 'Success', r.txnid, r.date,
    ]);
    return { cols, out };
  };

  const handleExcel = () => {
    const label = dataset === 'event'
      ? selectedEvent
      : (dataset === 'allevents' && eventFilter !== 'ALL' ? eventFilter : (DATASETS.find((d) => d.id === dataset)?.label || dataset));
    const { cols, out } = buildExportShape();
    exportExcelSheet({
      title: `STEPCONE 2027 - ${label}`,
      subtitle: `${filtered.length} filtered rows (${new Date().toLocaleString()})`,
      columns: cols,
      rows: out,
      sheetName: eventFilter !== 'ALL' ? eventFilter.slice(0, 31) : 'Registrations',
      filename: `Stepcone_${(eventFilter !== 'ALL' ? eventFilter : dataset).replace(/[^A-Za-z0-9_-]+/g, '_')}_${branch}.xlsx`,
    });
  };

  const openEventsPackModal = async () => {
    let sourceRows = rows;
    if (dataset !== 'allevents') {
      setPackBusy(true);
      try {
        const res = await axios.post(`${BASE}stepcone_backend/sc_admin.php`, { event: 'allevents' });
        sourceRows = res.data?.status === 'success' && Array.isArray(res.data.EventData) ? res.data.EventData : [];
      } catch {
        notify('Could not load event registrations for export.', 'error');
        setPackBusy(false);
        return;
      }
      setPackBusy(false);
    }
    const counts = new Map();
    sourceRows.forEach((r) => {
      const en = String(r.Eventname || '').trim();
      if (!en) return;
      counts.set(en, (counts.get(en) || 0) + 1);
    });
    const allEvNames = Array.from(new Set([...catalog.flatEvents.map((e) => e.name), ...counts.keys()])).sort((a, b) => a.localeCompare(b));
    const initialSelected = allEvNames.filter((n) => (counts.get(n) || 0) > 0);
    setPackModal({
      dept: deptFilter || 'ALL',
      search: '',
      useFilters: dataset === 'allevents' && (branch !== 'ALL' || termFilter !== 'ALL' || affiliationFilter !== 'ALL' || attendedFilter !== 'ALL' || Boolean(search.trim())),
      sourceRows,
      allEvents: allEvNames,
      selected: initialSelected.length ? initialSelected : allEvNames,
    });
  };

  const runEventsPackExport = async (mode /* 'zip' | 'multi' */) => {
    if (!packModal || !packModal.selected.length) {
      notify('Select at least one event to export.', 'error');
      return;
    }
    setPackBusy(true);
    try {
      const q = search.trim().toLowerCase();
      const baseRows = packModal.useFilters
        ? packModal.sourceRows.filter((r) => {
          if (branch !== 'ALL' && normalizeBranch(r.Branch || r.branch) !== branch) return false;
          if (termFilter !== 'ALL') {
            const digits = String(r.Term || r.term || '').replace(/[^0-9]/g, '');
            if (digits !== termFilter) return false;
          }
          if (affiliationFilter !== 'ALL' && String(r.Affiliated ?? '') !== affiliationFilter) return false;
          if (attendedFilter === 'YES' && !Number(r.attended || 0)) return false;
          if (attendedFilter === 'NO' && Number(r.attended || 0)) return false;
          if (q && !Object.values(r).some((v) => !(v && typeof v === 'object') && String(v ?? '').toLowerCase().includes(q))) return false;
          return true;
        })
        : packModal.sourceRows;

      const byEv = new Map();
      baseRows.forEach((r) => {
        const en = String(r.Eventname || '').trim();
        if (!en) return;
        if (!byEv.has(en)) byEv.set(en, []);
        byEv.get(en).push(r);
      });

      const deptByEv = new Map(catalog.flatEvents.map((e) => [e.name, e.dept]));
      const evCols = ['#', 'Event', 'Name', 'Email', 'Mobile', 'Branch', 'Year', 'Type', 'Team Name', 'Team ID', 'Amount', 'Trans ID', 'Attended'];
      const mapRow = (r, i) => [
        i + 1,
        r.Eventname,
        r.name,
        r.email,
        r.mobile,
        normalizeBranch(r.Branch || r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch || r.branch),
        r.Term || r.term || '-',
        /^FREEWS-/i.test(String(r.TransId || '')) ? 'External - Free Promotion' : String(r.Affiliated) === '1' ? 'Internal' : 'External',
        r.Teamname || '-',
        r.teamId || '-',
        /^FREEWS-/i.test(String(r.TransId || '')) ? '0 (Free - General Pass)' : r.amount ?? 0,
        r.TransId || '-',
        Number(r.attended || 0) ? 'Present' : 'No',
      ];

      const chosen = [...packModal.selected].sort((a, b) => a.localeCompare(b));
      let totalPax = 0;
      const summaryRows = chosen.map((evName, idx) => {
        const list = byEv.get(evName) || [];
        const teams = new Set(list.map((r) => (r.teamId && String(r.teamId) !== '0' ? `t:${r.teamId}` : `r:${r.id}`))).size;
        const intl = list.filter((r) => String(r.Affiliated) === '1').length;
        const ext = list.length - intl;
        const pres = list.filter((r) => Number(r.attended || 0) === 1).length;
        totalPax += list.length;
        return [idx + 1, evName, deptByEv.get(evName) || '-', teams, list.length, intl, ext, pres];
      });
      summaryRows.push(['', 'TOTAL SELECTED', '', '', totalPax, '', '', '']);

      const filterNote = packModal.useFilters
        ? `Filters applied: Branch=${branch}, Year=${termFilter}, Affiliation=${affiliationFilter}, Attendance=${attendedFilter}`
        : 'All paid registrations (no filters applied)';

      const summarySheet = {
        filename: '00_Summary.xlsx',
        sheetName: 'Summary',
        title: 'STEPCONE 2027 - Selected Events Summary',
        subtitle: `${chosen.length} event(s) | ${totalPax} participants | ${filterNote}`,
        columns: ['#', 'Event Name', 'Department', 'Paid Teams', 'Total Pax', 'Internal', 'External', 'Present'],
        rows: summaryRows,
      };

      if (mode === 'zip') {
        const files = [
          summarySheet,
          ...chosen.map((evName) => {
            const list = byEv.get(evName) || [];
            const dSlug = String(deptByEv.get(evName) || 'EVENT').replace(/[^A-Za-z0-9]+/g, '_');
            const eSlug = evName.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 48);
            return {
              filename: `${dSlug}_${eSlug}.xlsx`,
              sheetName: evName,
              title: `${evName} (${deptByEv.get(evName) || 'Event'})`,
              subtitle: `${list.length} participant(s) | ${filterNote}`,
              columns: evCols,
              rows: list.map(mapRow),
            };
          }),
        ];
        await exportZipOfExcelFiles({ files, zipName: 'STEPCONE_2027_Event_Wise_Sheets.zip' });
        notify(`Downloaded ZIP with ${chosen.length} event Excel sheet(s) + Summary.`, 'ok');
      } else {
        const sheets = [
          summarySheet,
          ...chosen.map((evName) => {
            const list = byEv.get(evName) || [];
            return {
              sheetName: evName,
              title: `${evName} (${deptByEv.get(evName) || 'Event'})`,
              subtitle: `${list.length} participant(s) | ${filterNote}`,
              columns: evCols,
              rows: list.map(mapRow),
            };
          }),
        ];
        await exportMultiSheetExcel({ sheets, filename: 'STEPCONE_2027_Event_Wise_MultiSheet.xlsx' });
        notify(`Downloaded 1 Excel file with ${chosen.length} event sheet(s) + Summary.`, 'ok');
      }
      setPackModal(null);
    } catch {
      notify('Could not generate event-wise Excel export.', 'error');
    } finally {
      setPackBusy(false);
    }
  };

  const handlePdf = async () => {
    const label = dataset === 'event'
      ? selectedEvent
      : (dataset === 'allevents' && eventFilter !== 'ALL' ? eventFilter : (DATASETS.find((d) => d.id === dataset)?.label || dataset));
    const { cols, out } = buildExportShape();
    await exportPrintablePdf({
      title: `STEPCONE 2027 - ${label}`,
      subtitle: `Filtered rows: ${filtered.length} | Branch: ${branch}`,
      metaLines: [`Exported: ${new Date().toLocaleString()}`],
      columns: cols,
      rows: out,
      onBusy: setBusyPdf,
    });
  };

  return (
    <div>
      {busyPdf && (
        <div className="sc-pdf-loader-bg" role="status" aria-live="polite">
          <div className="sc-pdf-loader-card">
            <div className="sc-ring-3d" />
            <strong>Generating PDF...</strong>
          </div>
        </div>
      )}

      <div className="ap-page-head">
        <div>
          <h1>Registrations & Attendance</h1>
          <p className="ap-page-sub">Search, filter by branch/department/type, mark attendance, reset passwords, and export Excel or PDF.</p>
        </div>
        <div className="cd-actions">
          <button
            type="button"
            className="cd-btn cd-btn--green"
            onClick={() => setSpotModal({
              eventName: (dataset === 'event' && selectedEvent) ? selectedEvent : (catalog.flatEvents[0]?.name || ''),
              teamName: '',
              gameCategory: '',
              members: [{ email: '', mobile: '', name: '', branch: '', term: '', gender: '', affiliated: '', college: '', jntu: '' }],
              amount: '',
              transStatus: 'success',
              attended: false,
              sendMail: true,
              allowMissing: true,
            })}
          >
            + Spot Registration
          </button>
          <button
            type="button"
            className="cd-btn cd-btn--ghost"
            onClick={openBulkCreateModal}
          >
            + Bulk College Referral
          </button>
          <button
            type="button"
            className="cd-btn cd-btn--ghost"
            onClick={() => setStudentModal({
              affiliated: dataset === 'External' || dataset === 'six' || dataset === 'four' ? '0' : '1',
              username: '',
              email: '',
              mobile: '',
              branch: 'CSE',
              term: '3',
              gender: 'Male',
              password: randomPwd(),
              jntu: '',
              clg_name: '',
              paid_amount: String(passPrices().passOnly),
            })}
          >
            + Student Account
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" onClick={() => fetchData()} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" onClick={handleExcel} disabled={!filtered.length}>
            Excel (.xlsx)
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" onClick={openEventsPackModal} disabled={packBusy}>
            {packBusy ? 'Preparing…' : 'Events ZIP / Sheets'}
          </button>
          <button type="button" className="cd-btn" onClick={handlePdf} disabled={!filtered.length}>
            PDF Report
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="cd-card">
        <div className="cd-grid" style={{ alignItems: 'end' }}>
          <label htmlFor="reg-dataset">
            Dataset
            <select
              id="reg-dataset"
              name="dataset"
              value={dataset}
              onChange={(e) => {
                setDataset(e.target.value);
                setTeamView(false);
                setSelectedIds([]);
                setPage(1);
              }}
            >
              {DATASETS.map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
          </label>

          {dataset === 'event' && (
            <label htmlFor="reg-event">
              Select Event
              <select id="reg-event" name="selectedEvent" value={selectedEvent} onChange={(e) => { setSelectedEvent(e.target.value); setSelectedIds([]); setPage(1); }}>
                <option value="">-- Choose an event --</option>
                {catalog.flatEvents.map((ev) => (
                  <option key={ev.name} value={ev.name}>{ev.name} ({ev.dept})</option>
                ))}
              </select>
            </label>
          )}

          {dataset === 'allevents' && (
            <>
              <label htmlFor="reg-dept">
                Event Department
                <select id="reg-dept" name="deptFilter" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setEventFilter('ALL'); setPage(1); }}>
                  <option value="ALL">All Departments</option>
                  {catalog.deptNames.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="reg-ev-filter">
                Event Name
                <select id="reg-ev-filter" name="eventFilter" value={eventFilter} onChange={(e) => { setEventFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Events ({deptScopedEventOptions.length})</option>
                  {deptScopedEventOptions.map((en) => {
                    const cnt = eventCountMap.get(en)?.pax || 0;
                    return <option key={en} value={en}>{en} ({cnt})</option>;
                  })}
                </select>
              </label>
            </>
          )}

          {currentKind !== 'bulk' && (
            <>
              <label htmlFor="reg-branch">
                Student Branch
                <select id="reg-branch" name="branch" value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1); }}>
                  {BRANCH_OPTIONS.map((b) => (
                    <option key={b} value={b}>{b === 'ALL' ? 'All Branches' : b}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="reg-term">
                Year
                <select id="reg-term" name="termFilter" value={termFilter} onChange={(e) => { setTermFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Years</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </select>
              </label>
            </>
          )}

          {currentKind === 'event' && (
            <>
              <label htmlFor="reg-aff">
                Affiliation
                <select id="reg-aff" name="affiliationFilter" value={affiliationFilter} onChange={(e) => { setAffiliationFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">Internal & External</option>
                  <option value="1">Internal (GMRIT)</option>
                  <option value="0">External Colleges</option>
                </select>
              </label>
              <label htmlFor="reg-att">
                Attendance
                <select id="reg-att" name="attendedFilter" value={attendedFilter} onChange={(e) => { setAttendedFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Statuses</option>
                  <option value="YES">Present Only</option>
                  <option value="NO">Not Yet Marked</option>
                </select>
              </label>
            </>
          )}

          {currentKind === 'student' && (
            <label htmlFor="reg-evcount">
              Event registrations
              <select id="reg-evcount" name="evCountFilter" value={evCountFilter} onChange={(e) => { setEvCountFilter(e.target.value); setPage(1); }}>
                <option value="ALL">All students</option>
                <option value="0">Not registered for any event</option>
                <option value="1+">Registered (1 or more events)</option>
                <option value="1">Exactly 1 event</option>
                <option value="2">Exactly 2 events</option>
                <option value="3+">3 or more events</option>
                <option value="5+">5 or more events</option>
              </select>
            </label>
          )}

          {currentKind === 'nonreg' && (
            <>
              <label htmlFor="reg-nonreg-ev">
                Target Scope
                <select id="reg-nonreg-ev" name="nonRegEvent" value={nonRegEvent} onChange={(e) => { setNonRegEvent(e.target.value); setPage(1); }}>
                  <option value="Global">Global (No paid event at all)</option>
                  {catalog.flatEvents.map((ev) => (
                    <option key={ev.name} value={ev.name}>Not registered in: {ev.name}</option>
                  ))}
                </select>
              </label>
              {nonRegSections.length > 0 && (
                <label htmlFor="reg-section">
                  Section
                  <select id="reg-section" name="sectionFilter" value={sectionFilter} onChange={(e) => { setSectionFilter(e.target.value); setPage(1); }}>
                    <option value="ALL">All Sections</option>
                    {nonRegSections.map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
                  </select>
                </label>
              )}
              <label htmlFor="reg-gender">
                Gender
                <select id="reg-gender" name="genderFilter" value={genderFilter} onChange={(e) => { setGenderFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label htmlFor="reg-mobile">
                Mobile
                <select id="reg-mobile" name="mobileFilter" value={mobileFilter} onChange={(e) => { setMobileFilter(e.target.value); setPage(1); }}>
                  <option value="ALL">All</option>
                  <option value="YES">With Mobile</option>
                  <option value="NO">Missing Mobile</option>
                </select>
              </label>
            </>
          )}

          <label htmlFor="reg-search" style={{ gridColumn: 'span 1' }}>
            Search
            <input
              id="reg-search"
              name="regSearch"
              type="search"
              placeholder="Name, email, mobile, JNTU, team, Txn ID..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </label>
        </div>

        <div className="cd-actions" style={{ marginTop: 12, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="cd-badge cd-badge--ok">{filtered.length} matching records</span>
            {evCountStats && evCountStats.total > 0 && (
              <span style={{ fontSize: '.82rem', color: 'var(--ap-text-2)' }}>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '3px 9px', fontSize: '.8rem' }}
                  onClick={() => { setEvCountFilter('0'); setPage(1); }}>{evCountStats.none} not registered</button>
                {' '}for any event · {evCountStats.some} registered ({evCountStats.regs} event registrations) of {evCountStats.total} students
              </span>
            )}
            {currentKind === 'event' && (
              <label htmlFor="reg-team-view" className="cd-check" style={{ marginTop: 0 }}>
                <input id="reg-team-view" name="teamView" type="checkbox" checked={teamView} onChange={(e) => { setTeamView(e.target.checked); setSelectedIds([]); }} />
                Group by Team ({teamGroups.length || filtered.length})
              </label>
            )}
            {allFilteredSelectableIds.length > 0 && (
              <button
                type="button"
                className={selectedIds.length > 0 ? 'cd-btn cd-btn--danger' : 'cd-btn cd-btn--ghost'}
                style={{ padding: '4px 11px', fontSize: '.8rem' }}
                disabled={selectedIds.length === 0 || opBusy}
                title={selectedIds.length > 0 ? 'Delete selected records' : 'Tick checkboxes in the table to delete multiple records'}
                onClick={openSelectedDeleteModal}
              >
                Delete Selected{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label htmlFor="reg-page-size" style={{ display: 'inline', marginTop: 0, fontSize: '.82rem', color: 'var(--ap-text-2)' }}>Rows per page:</label>
            <select
              id="reg-page-size"
              name="pageSize"
              style={{ width: 90, padding: '5px 8px' }}
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>All</option>
            </select>
          </div>
        </div>
      </div>

      {error && <p className="cd-error" role="alert">{error}</p>}

      {selectedIds.length > 0 && (
        <div className="cd-sublist-box" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <strong>
            {selectedIds.length} {currentKind === 'bulk' ? 'bulk referral(s)' : currentKind === 'student' ? 'student(s)' : 'registration(s)'} selected
          </strong>
          {allFilteredSelectableIds.length > visibleSelectableIds.length && (
            <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 10px', fontSize: '.8rem' }}
              onClick={toggleSelectAllFiltered}>
              {allFilteredSelected ? 'Unselect all' : `Select all ${allFilteredSelectableIds.length} matching`}
            </button>
          )}
          {currentKind === 'event' && (
            <>
              <button type="button" className="cd-btn cd-btn--green" style={{ padding: '5px 11px', fontSize: '.8rem' }}
                disabled={markingId !== null || opBusy}
                onClick={() => toggleAttendance(selectedIds, true)}>
                Mark Present ✓
              </button>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem' }}
                disabled={markingId !== null || opBusy}
                onClick={() => toggleAttendance(selectedIds, false)}>
                Mark Absent
              </button>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem' }}
                disabled={opBusy}
                onClick={() => resendMails(selectedIds)}>
                Resend Mail + WhatsApp
              </button>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 11px', fontSize: '.8rem' }}
                disabled={opBusy}
                onClick={() => setBroadcastModal({
                  ids: selectedIds,
                  subject: 'STEPCONE 2027 — Event Update',
                  message: '',
                  includeWhatsapp: true,
                })}>
                Email Notice
              </button>
            </>
          )}
          <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 11px', fontSize: '.8rem' }}
            disabled={opBusy}
            onClick={openSelectedDeleteModal}>
            Delete Selected ({selectedIds.length})
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '5px 10px', fontSize: '.8rem', marginLeft: 'auto' }}
            onClick={() => setSelectedIds([])}>
            Clear
          </button>
        </div>
      )}

      {/* Team-Grouped View */}
      {teamView && currentKind === 'event' ? (
        <div className="cd-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAllVisible} aria-label="Select all visible teams" />
                </th>
                <th>#</th>
                <th>Event</th>
                <th>Team Name / ID</th>
                <th>Members &amp; Mobile</th>
                <th>Txn ID</th>
                <th className="ap-sticky-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {teamGroups.length === 0 ? (
                <tr><td colSpan={7} className="cd-empty">No teams match your filters.</td></tr>
              ) : (
                teamGroups.map((g, i) => {
                  const ids = g.members.map((m) => Number(m.id)).filter(Boolean);
                  const allPresent = g.members.every((m) => Number(m.attended || 0) === 1);
                  const teamChecked = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
                  return (
                    <tr key={g.key}>
                      <td>
                        <input type="checkbox" checked={teamChecked} onChange={() => toggleSelectIds(ids)} aria-label={`Select team ${g.teamName}`} />
                      </td>
                      <td>{i + 1}</td>
                      <td className="cd-wrap">{g.event}</td>
                      <td>
                        <strong>{g.teamName}</strong>
                        <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>ID: {g.teamId}</div>
                      </td>
                      <td className="cd-wrap">
                        {g.members.map((m) => (
                          <div key={m.id} style={{ fontSize: '.8rem', marginBottom: 2 }}>
                            <strong>{m.name}</strong> ({normalizeBranch(m.Branch || m.branch) === 'UNKNOWN' ? '-' : normalizeBranch(m.Branch || m.branch)})
                            {' · '}{renderPhone(m.mobile)}
                            {m.email ? <span style={{ color: 'var(--ap-text-2)' }}> · {m.email}</span> : null}
                          </div>
                        ))}
                      </td>
                      <td>{g.transId || '-'}</td>
                      <td className="ap-sticky-actions">
                        <div className="cd-row-actions cd-row-actions--nowrap">
                          <button
                            type="button"
                            className={allPresent ? 'cd-yes' : ''}
                            disabled={markingId !== null}
                            onClick={() => toggleAttendance(ids, !allPresent)}
                          >
                            {allPresent ? 'Present ✓' : 'Mark Team'}
                          </button>
                          <button
                            type="button"
                            className="cd-btn--danger"
                            disabled={opBusy}
                            onClick={() => setDeleteRegModal({
                              ids,
                              labels: g.members.map((m) => `${m.name} — ${g.teamName} (${g.event})`),
                            })}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cd-table-wrap">
          {currentKind === 'event' && (
            <table className="cd-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAllVisible} aria-label="Select all visible rows" />
                  </th>
                  <th>#</th>
                  <th>Participant</th>
                  <th>Mobile</th>
                  <th>Event</th>
                  <th>Branch / Yr</th>
                  <th>Type</th>
                  <th>Team</th>
                  <th>Fee / Txn</th>
                  <th>Attended</th>
                  <th className="ap-sticky-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="cd-empty">
                      {loading ? 'Loading registrations...' : (dataset === 'event' && !selectedEvent ? 'Select an event above to inspect registrations.' : 'No registrations match your filters.')}
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const isPresent = Number(r.attended || 0) === 1;
                    const rid = Number(r.id);
                    const checked = rid > 0 && selectedIds.includes(rid);
                    const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
                    return (
                      <tr key={r.id ?? idx}>
                        <td>
                          <input type="checkbox" checked={checked} onChange={() => toggleSelectRow(rid)} aria-label={`Select ${r.name}`} />
                        </td>
                        <td>{rowNum}</td>
                        <td className="cd-wrap">
                          <strong>{r.name}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                            {r.email || '—'}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{renderPhone(r.mobile)}</td>
                        <td className="cd-wrap">{r.Eventname}</td>
                        <td>{normalizeBranch(r.Branch || r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch || r.branch)} / {r.Term || r.term || '-'}</td>
                        <td>
                          <span className={`cd-badge ${String(r.Affiliated) === '1' ? 'cd-badge--ok' : 'cd-badge--pending'}`}>
                            {String(r.Affiliated) === '1' ? 'Internal' : /^FREEWS-/i.test(String(r.TransId || '')) ? 'External · Free promo' : 'External'}
                          </span>
                        </td>
                        <td>{r.Teamname || '-'} {r.teamId ? `(${r.teamId})` : ''}</td>
                        <td>
                          ₹{r.amount ?? 0}
                          <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>{r.TransId || '-'}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="cd-row-actions cd-row-actions--nowrap">
                            <button
                              type="button"
                              className={isPresent ? 'cd-yes' : ''}
                              disabled={markingId !== null}
                              onClick={() => toggleAttendance([r.id], !isPresent)}
                            >
                              {isPresent ? 'Present ✓' : 'Mark'}
                            </button>
                          </div>
                        </td>
                        <td className="ap-sticky-actions">
                          <div className="cd-row-actions cd-row-actions--nowrap">
                            <button type="button" onClick={() => {
                              const normB = normalizeBranch(r.Branch || r.branch);
                              const cleanTerm = String(r.Term || r.term || '').replace(/[^0-9]/g, '');
                              setEditRegModal({
                                id: r.id,
                                name: r.name || '',
                                email: r.email || '',
                                mobile: r.mobile || '',
                                Affiliated: String(r.Affiliated ?? '') === '0' ? '0' : '1',
                                branch: normB === 'UNKNOWN' ? '' : normB,
                                term: ['1', '2', '3', '4'].includes(cleanTerm) ? cleanTerm : '',
                                gender: r.Gender || r.gender || '',
                                jntu: r.Jntu || r.jntuno || r.jntu || '',
                                college: r.College || r.clg_name || '',
                                Teamname: r.Teamname || '',
                                teamId: r.teamId || '',
                                Teamsize: String(r.Teamsize ?? ''),
                                Eventname: r.Eventname || '',
                                category: r.category || '',
                                amount: String(r.amount ?? 0),
                                TransStatus: r.TransStatus || 'success',
                                TransId: r.TransId || '',
                                attended: Number(r.attended || 0) ? '1' : '0',
                              });
                            }}>Edit</button>
                            <button type="button" onClick={() => openBill(`${r.Eventname || 'Event'} — Receipt`, {
                              receiptNo: r.TransId || `REG-${r.id}`,
                              category: 'Event Registration',
                              title: r.Eventname || 'Event',
                              studentName: r.name,
                              teamId: r.teamId || r.Teamname,
                              email: r.email,
                              mobile: r.mobile,
                              status: String(r.TransStatus || 'success').toUpperCase(),
                              items: [{ label: r.Eventname || 'Event Fee', amount: Number(r.amount) || 0 }],
                              total: Number(r.amount) || 0,
                              note: r.Teamname ? `Team: ${r.Teamname}` : 'STEPCONE 2027 Event',
                            })}>Bill</button>
                            <button type="button" disabled={opBusy} onClick={() => resendMails([rid])}>Mail</button>
                            <button type="button" className="cd-btn--danger" disabled={opBusy} onClick={() => setDeleteRegModal({
                              ids: [rid],
                              labels: [`${r.name} (${r.Eventname})`],
                            })}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {currentKind === 'student' && (
            <table className="cd-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAllVisible} aria-label="Select all visible students" />
                  </th>
                  <th>#</th>
                  <th>Student</th>
                  <th>Mobile</th>
                  <th>{dataset === 'Internal' ? 'JNTU No' : 'College / Stepcone ID'}</th>
                  <th>Branch / Yr</th>
                  <th>Payment</th>
                  <th>Events</th>
                  <th className="ap-sticky-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr><td colSpan={9} className="cd-empty">{loading ? 'Loading students...' : 'No students match your filters.'}</td></tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const sid = Number(r.id);
                    const checked = sid > 0 && selectedIds.includes(sid);
                    const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
                    return (
                      <tr key={r.id ?? r.email ?? idx}>
                        <td>
                          <input type="checkbox" checked={checked} disabled={!sid} onChange={() => toggleSelectRow(sid)} aria-label={`Select ${r.username}`} />
                        </td>
                        <td>{rowNum}</td>
                        <td className="cd-wrap">
                          <strong>{r.username}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                            {r.email || '—'}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{renderPhone(r.mobile)}</td>
                        <td className="cd-wrap">
                          {dataset === 'Internal' ? (r.jntu || r.jntuno || '-') : (
                            <>
                              {r.clg_name || '-'}
                              <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>ID: {r.stepcone_id || '-'}</div>
                            </>
                          )}
                        </td>
                        <td>{normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch)} / {r.term || '-'}</td>
                        <td>
                          <span className={`cd-badge ${r.TransStatus === 'success' || r.TransStatus === '1' ? 'cd-badge--ok' : 'cd-badge--pending'}`}>
                            {r.TransStatus === '1' ? 'Paid' : (r.TransStatus || 'unpaid')}
                          </span>
                          {r.paid_amount ? ` · ₹${r.paid_amount}` : ''}
                        </td>
                        <td className="cd-wrap" style={{ maxWidth: 240 }}>
                          {Number(r.event_count || 0) > 0 ? (
                            <>
                              <span className="cd-badge cd-badge--ok">{r.event_count} event{Number(r.event_count) === 1 ? '' : 's'}</span>
                              <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)', marginTop: 3 }}>{r.event_names}</div>
                            </>
                          ) : <span className="cd-badge cd-badge--pending">Not registered</span>}
                        </td>
                        <td className="ap-sticky-actions">
                          <div className="cd-row-actions cd-row-actions--nowrap">
                            <button type="button" onClick={() => openPwdModal(r.email, r.username)}>
                              Reset Password
                            </button>
                            {dataset !== 'Internal' && Number(r.paid_amount) > 0 && (
                              <button type="button" onClick={() => openBill(`Pass Receipt — ${r.username}`, {
                                receiptNo: r.TransId || r.stepcone_id || `PASS-${r.id || ''}`,
                                category: 'External Student Pass',
                                title: 'Central Pass',
                                studentName: r.username,
                                stepconeId: r.stepcone_id,
                                college: r.clg_name,
                                email: r.email,
                                mobile: r.mobile,
                                status: 'PAID',
                                items: [{ label: 'Central Pass Fee', amount: Number(r.paid_amount) || 0 }],
                                total: Number(r.paid_amount) || 0,
                                note: r.stepcone_id ? `ID: ${r.stepcone_id}` : 'STEPCONE 2027 Pass',
                              })}>Bill</button>
                            )}
                            {dataset !== 'Internal' && (
                              <button type="button" className="cd-btn--green" onClick={() => setVerifyPassModal({
                                email: r.email,
                                username: r.username,
                                paid_amount: String(Number(r.paid_amount) > 0 ? Number(r.paid_amount) : passPrices().passOnly),
                              })}>
                                Verify Pass
                              </button>
                            )}
                            {sid > 0 && (
                              <button type="button" className="cd-btn--danger" disabled={opBusy} onClick={() => setDeleteStudentModal({
                                table: dataset === 'Internal' ? 'gmrit' : 'non_gmrit',
                                ids: [sid],
                                labels: [`${r.username} (${r.email})`],
                                deleteEvents: false,
                              })}>
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {currentKind === 'bulk' && (
            <table className="cd-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAllVisible} aria-label="Select all visible bulk referrals" />
                  </th>
                  <th>#</th>
                  <th>College &amp; Coordinator</th>
                  <th>Mobile</th>
                  <th>Package</th>
                  <th>Students</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Txn ID &amp; Date</th>
                  <th className="ap-sticky-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr><td colSpan={10} className="cd-empty">{loading ? 'Loading bulk registrations...' : 'No bulk referrals found.'}</td></tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const bid = Number(r.id);
                    const checked = bid > 0 && selectedIds.includes(bid);
                    const isPaid = String(r.status || '').toLowerCase() === 'success';
                    const studentsList = Array.isArray(r.students) ? r.students : [];
                    const coordMobile = r.mobile || extractPhone(r.faculty);
                    const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
                    return (
                      <tr key={r.id ?? r.txnid ?? idx}>
                        <td>
                          <input type="checkbox" checked={checked} onChange={() => toggleSelectRow(bid)} aria-label={`Select ${r.college}`} />
                        </td>
                        <td>{rowNum}</td>
                        <td className="cd-wrap">
                          <strong>{r.college}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                            {r.faculty || '—'}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{renderPhone(coordMobile)}</td>
                        <td>₹{r.package || '-'}</td>
                        <td>{r.count ?? studentsList.length}</td>
                        <td>₹{r.amount_paid}</td>
                        <td>
                          <span className={`cd-badge ${isPaid ? 'cd-badge--approved' : 'cd-badge--pending'}`}>
                            {r.status || 'Success'}
                          </span>
                        </td>
                        <td>
                          {r.txnid}
                          <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>{r.date}</div>
                        </td>
                        <td className="ap-sticky-actions">
                          <div className="cd-row-actions cd-row-actions--nowrap">
                            <button type="button" onClick={() => openBulkEditModal(r)}>Roster / Edit</button>
                            <button type="button" onClick={() => openBill(`Bulk Referral Bill — ${r.college || ''}`, {
                              receiptNo: r.txnid || `BULK-${bid}`,
                              date: r.date || '',
                              category: 'Bulk College Pass',
                              title: `Pkg INR ${r.package || '-'}`,
                              studentName: r.faculty || r.college,
                              college: r.college,
                              mobile: coordMobile,
                              status: isPaid ? 'PAID' : 'PENDING',
                              items: [{
                                label: `${r.count ?? studentsList.length} Students @ ₹${r.package || 0}`,
                                amount: Number(r.amount_paid) || 0,
                              }],
                              total: Number(r.amount_paid) || 0,
                              note: 'Bulk registration receipt',
                            })}>Bill</button>
                            {!isPaid && (
                              <button type="button" className="cd-btn--green" disabled={opBusy} onClick={() => approvePendingBulk(r)}>
                                Approve
                              </button>
                            )}
                            <button type="button" className="cd-btn--danger" disabled={opBusy} onClick={() => setBulkDelModal({
                              ids: [bid],
                              labels: [`${r.college} (${r.txnid})`],
                              deleteStudents: false,
                            })}>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {currentKind === 'nonreg' && (
            <table className="cd-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Student</th>
                  <th>JNTU No</th>
                  <th>Branch / Yr</th>
                  <th>Section</th>
                  <th>Gender</th>
                  <th>Mobile</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr><td colSpan={7} className="cd-empty">{loading ? 'Loading unregistered students...' : 'No unregistered students match your filters.'}</td></tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const rowNum = pageSize === 0 ? idx + 1 : (page - 1) * pageSize + idx + 1;
                    return (
                      <tr key={`${r.email}-${idx}`}>
                        <td>{rowNum}</td>
                        <td className="cd-wrap">
                          <strong>{r.username}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email || '—'}</div>
                        </td>
                        <td>{r.jntuno || '-'}</td>
                        <td>{normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch)} / {r.term || '-'}</td>
                        <td>{r.section || '-'}</td>
                        <td>{r.gender || '-'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{renderPhone(r.mobile)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!teamView && totalPages > 1 && (
        <div className="ap-pager">
          <span>Page {page} of {totalPages} ({filtered.length} rows)</span>
          <div className="ap-pager-btns">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      )}

      {/* Styled Password Reset Modal */}
      {pwdModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" aria-labelledby="pwd-modal-title">
          <form className="sc-modal" onSubmit={submitPwdReset}>
            <h2 id="pwd-modal-title">Reset Student Password</h2>
            <p className="cd-sub">Target account: <code>{pwdModal.email}</code> ({pwdModal.name})</p>
            <label htmlFor="pwd-new-input">
              New Password
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="pwd-new-input"
                  name="newPassword"
                  type="text"
                  value={pwdModal.password}
                  onChange={(e) => setPwdModal((m) => ({ ...m, password: e.target.value }))}
                  required
                />
                <button
                  type="button"
                  className="cd-btn cd-btn--ghost"
                  onClick={() => setPwdModal((m) => ({ ...m, password: randomPwd() }))}
                >
                  Generate
                </button>
              </div>
            </label>
            <label htmlFor="pwd-notify-chk" className="cd-check">
              <input
                id="pwd-notify-chk"
                name="notifyStudent"
                type="checkbox"
                checked={pwdModal.notify}
                onChange={(e) => setPwdModal((m) => ({ ...m, notify: e.target.checked }))}
              />
              Email new password to student
            </label>
            {pwdModal.result && <p className="cd-ok">{pwdModal.result}</p>}
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPwdModal(null)}>Close</button>
              <button type="submit" className="cd-btn" disabled={pwdModal.saving}>
                {pwdModal.saving ? 'Updating...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Spot Registration Modal */}
      {spotModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setSpotModal(null); }}>
          <form className="sc-modal sc-modal--wide" onSubmit={submitSpotReg}>
            <div className="ap-modal-head">
              <h2>Spot / Manual Event Registration</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setSpotModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <div className="ap-modal-grid">
              <label>
                Event *
                <select required value={spotModal.eventName} onChange={(e) => setSpotModal({ ...spotModal, eventName: e.target.value })}>
                  <option value="">-- Choose an event --</option>
                  {catalog.flatEvents.map((ev) => (
                    <option key={ev.name} value={ev.name}>{ev.name} ({ev.dept})</option>
                  ))}
                </select>
              </label>
              <label>
                Team Name (optional)
                <input value={spotModal.teamName} placeholder="Team Alpha" onChange={(e) => setSpotModal({ ...spotModal, teamName: e.target.value })} />
              </label>
              <label>
                Fee Collected (₹ — blank uses event fee)
                <input type="number" min={0} value={spotModal.amount} placeholder="Auto from event" onChange={(e) => setSpotModal({ ...spotModal, amount: e.target.value })} />
              </label>
              <label>
                Payment Status
                <select value={spotModal.transStatus} onChange={(e) => setSpotModal({ ...spotModal, transStatus: e.target.value })}>
                  <option value="success">Paid / Verified (success)</option>
                  <option value="pending">Pending</option>
                </select>
              </label>
              {/esports/i.test(spotModal.eventName || '') && (
                <label className="ap-modal-full">
                  Esports Game Category *
                  <select required value={spotModal.gameCategory || ''} onChange={(e) => setSpotModal({ ...spotModal, gameCategory: e.target.value })}>
                    <option value="">-- Choose BGMI or Free Fire --</option>
                    <option value="BGMI">BGMI</option>
                    <option value="Free Fire">Free Fire</option>
                  </select>
                </label>
              )}
              <div className="ap-modal-full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: '.86rem' }}>Team Members ({spotModal.members.length}/6)</strong>
                  {spotModal.members.length < 6 && (
                    <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }}
                      onClick={() => setSpotModal({
                        ...spotModal,
                        members: [...spotModal.members, { email: '', mobile: '', name: '', branch: '', term: '', gender: '', affiliated: '', college: '', jntu: '' }],
                      })}>
                      + Add Member
                    </button>
                  )}
                </div>
                <p style={{ margin: '0 0 8px', fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                  Branch, Year, Gender &amp; College/JNTU are auto-filled for existing accounts and saved automatically for walk-ins.
                </p>
                <div className="ap-repeat-list" style={{ gap: 10 }}>
                  {spotModal.members.map((m, idx) => {
                    const updateMem = (patch) => setSpotModal({
                      ...spotModal,
                      members: spotModal.members.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    });
                    const isExt = m.affiliated === '0' || (m.affiliated === '' && m.email && !/@gmrit(du)?\.edu\.in$/i.test(m.email.trim()));
                    return (
                      <div key={idx} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--ap-line)', background: 'var(--ap-panel-2, rgba(255,255,255,0.02))', display: 'grid', gap: 8 }}>
                        <div className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,1.25fr) minmax(0,.9fr) minmax(0,.95fr) minmax(0,.85fr) auto' }}>
                          <input type="email" required placeholder="Student Email *" value={m.email}
                            onChange={(e) => updateMem({ email: e.target.value })} />
                          <input placeholder="Mobile (10 digits)" value={m.mobile}
                            onChange={(e) => updateMem({ mobile: e.target.value })} />
                          <input placeholder="Full Name" value={m.name}
                            onChange={(e) => updateMem({ name: e.target.value })} />
                          <select value={m.affiliated || ''} onChange={(e) => updateMem({ affiliated: e.target.value })} aria-label="Affiliation">
                            <option value="">Type (Auto)</option>
                            <option value="1">Internal (GMRIT)</option>
                            <option value="0">External College</option>
                          </select>
                          {spotModal.members.length > 1 && (
                            <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '6px 10px' }}
                              onClick={() => setSpotModal({ ...spotModal, members: spotModal.members.filter((_, i) => i !== idx) })}>✕</button>
                          )}
                        </div>
                        <div className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,.75fr) minmax(0,.75fr) minmax(0,1.25fr)' }}>
                          <select value={m.branch || ''} onChange={(e) => updateMem({ branch: e.target.value })} aria-label="Branch">
                            <option value="">Branch (Auto)</option>
                            {BRANCH_OPTIONS.filter((b) => b !== 'ALL' && b !== 'IT & CYBER').map((b) => (
                              <option key={b} value={b}>{b}</option>
                            ))}
                            <option value="OTHER">Other</option>
                          </select>
                          <select value={m.term || ''} onChange={(e) => updateMem({ term: e.target.value })} aria-label="Year">
                            <option value="">Year (Auto)</option>
                            <option value="1">1st Year</option>
                            <option value="2">2nd Year</option>
                            <option value="3">3rd Year</option>
                            <option value="4">4th Year</option>
                          </select>
                          <select value={m.gender || ''} onChange={(e) => updateMem({ gender: e.target.value })} aria-label="Gender">
                            <option value="">Gender (Auto)</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                          </select>
                          {isExt ? (
                            <input placeholder="College Name (External)" value={m.college || ''}
                              onChange={(e) => updateMem({ college: e.target.value })} />
                          ) : (
                            <input placeholder="JNTU Roll No (GMRIT)" value={m.jntu || ''}
                              onChange={(e) => updateMem({ jntu: e.target.value.toUpperCase() })} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="ap-modal-full cd-actions" style={{ gap: 16 }}>
                <label className="cd-check"><input type="checkbox" checked={spotModal.attended} onChange={(e) => setSpotModal({ ...spotModal, attended: e.target.checked })} /> Mark Attended Immediately</label>
                <label className="cd-check"><input type="checkbox" checked={spotModal.sendMail} onChange={(e) => setSpotModal({ ...spotModal, sendMail: e.target.checked })} /> Send Confirmation + WhatsApp Email</label>
                <label className="cd-check"><input type="checkbox" checked={spotModal.allowMissing} onChange={(e) => setSpotModal({ ...spotModal, allowMissing: e.target.checked })} /> Allow Walk-in / Unregistered Emails</label>
              </div>
            </div>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setSpotModal(null)} disabled={opBusy}>Cancel</button>
              <button type="submit" className="cd-btn cd-btn--green" disabled={opBusy}>{opBusy ? 'Registering…' : 'Create Spot Registration'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Event Registration Modal */}
      {editRegModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setEditRegModal(null); }}>
          <form className="sc-modal sc-modal--wide" onSubmit={submitEditReg}>
            <div className="ap-modal-head">
              <h2>Edit Registration #{editRegModal.id}</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditRegModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <div className="ap-modal-grid">
              <label>Name * <input required value={editRegModal.name} onChange={(e) => setEditRegModal({ ...editRegModal, name: e.target.value })} /></label>
              <label>Email * <input type="email" required value={editRegModal.email} onChange={(e) => setEditRegModal({ ...editRegModal, email: e.target.value })} /></label>
              <label>Mobile <input value={editRegModal.mobile} onChange={(e) => setEditRegModal({ ...editRegModal, mobile: e.target.value })} /></label>
              <label>
                Affiliation
                <select value={editRegModal.Affiliated ?? '1'} onChange={(e) => setEditRegModal({ ...editRegModal, Affiliated: e.target.value })}>
                  <option value="1">Internal (GMRIT)</option>
                  <option value="0">External College</option>
                </select>
              </label>
              <label>
                Branch
                <select value={editRegModal.branch || ''} onChange={(e) => setEditRegModal({ ...editRegModal, branch: e.target.value })}>
                  <option value="">-- Leave Unchanged / Auto --</option>
                  {editRegModal.branch && !BRANCH_OPTIONS.includes(editRegModal.branch) && editRegModal.branch !== 'OTHER' && (
                    <option value={editRegModal.branch}>{editRegModal.branch}</option>
                  )}
                  {BRANCH_OPTIONS.filter((b) => b !== 'ALL' && b !== 'IT & CYBER').map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value="OTHER">Other</option>
                </select>
              </label>
              <label>
                Year
                <select value={editRegModal.term || ''} onChange={(e) => setEditRegModal({ ...editRegModal, term: e.target.value })}>
                  <option value="">-- Leave Unchanged / Auto --</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </select>
              </label>
              <label>
                Gender
                <select value={editRegModal.gender || ''} onChange={(e) => setEditRegModal({ ...editRegModal, gender: e.target.value })}>
                  <option value="">-- Leave Unchanged / Auto --</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              {editRegModal.Affiliated === '0' ? (
                <label>
                  College Name (External)
                  <input placeholder="e.g. JNTU Vizianagaram" value={editRegModal.college || ''} onChange={(e) => setEditRegModal({ ...editRegModal, college: e.target.value })} />
                </label>
              ) : (
                <label>
                  JNTU Roll No (GMRIT)
                  <input placeholder="e.g. 24341A0501" value={editRegModal.jntu || ''} onChange={(e) => setEditRegModal({ ...editRegModal, jntu: e.target.value.toUpperCase() })} />
                </label>
              )}

              <label className="ap-modal-full">
                Event
                <select value={editRegModal.Eventname} onChange={(e) => setEditRegModal({ ...editRegModal, Eventname: e.target.value })}>
                  {!catalog.flatEvents.some((ev) => ev.name === editRegModal.Eventname) && (
                    <option value={editRegModal.Eventname}>{editRegModal.Eventname}</option>
                  )}
                  {catalog.flatEvents.map((ev) => <option key={ev.name} value={ev.name}>{ev.name}</option>)}
                </select>
              </label>
              {(/esports/i.test(editRegModal.Eventname || '') || Boolean(editRegModal.category)) && (
                <label className="ap-modal-full">
                  Esports Game Category
                  <select value={editRegModal.category || ''} onChange={(e) => setEditRegModal({ ...editRegModal, category: e.target.value })}>
                    <option value="">-- None --</option>
                    <option value="BGMI">BGMI</option>
                    <option value="Free Fire">Free Fire</option>
                  </select>
                </label>
              )}
              <label>Team Name <input value={editRegModal.Teamname} onChange={(e) => setEditRegModal({ ...editRegModal, Teamname: e.target.value })} /></label>
              <label>Team ID <input value={editRegModal.teamId || ''} onChange={(e) => setEditRegModal({ ...editRegModal, teamId: e.target.value })} /></label>
              <label>Team Size <input type="number" min={1} max={20} value={editRegModal.Teamsize || ''} onChange={(e) => setEditRegModal({ ...editRegModal, Teamsize: e.target.value })} /></label>
              <label>Amount (₹) <input type="number" step="any" min={0} value={editRegModal.amount} onChange={(e) => setEditRegModal({ ...editRegModal, amount: e.target.value })} /></label>
              <label>
                Transaction Status
                <select value={editRegModal.TransStatus} onChange={(e) => setEditRegModal({ ...editRegModal, TransStatus: e.target.value })}>
                  <option value="success">success</option>
                  <option value="pending">pending</option>
                  <option value="failed">failed</option>
                </select>
              </label>
              <label>Transaction ID <input value={editRegModal.TransId || ''} onChange={(e) => setEditRegModal({ ...editRegModal, TransId: e.target.value })} /></label>
              <label className="ap-modal-full">
                Attendance
                <select value={editRegModal.attended ?? '0'} onChange={(e) => setEditRegModal({ ...editRegModal, attended: e.target.value })}>
                  <option value="0">Not Attended</option>
                  <option value="1">Present ✓</option>
                </select>
              </label>
            </div>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditRegModal(null)} disabled={opBusy}>Cancel</button>
              <button type="submit" className="cd-btn" disabled={opBusy}>{opBusy ? 'Saving…' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Create Student Account Modal */}
      {studentModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setStudentModal(null); }}>
          <form className="sc-modal" onSubmit={submitCreateStudent}>
            <div className="ap-modal-head">
              <h2>Add Student Account</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setStudentModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <div className="ap-modal-grid">
              <label className="ap-modal-full">
                Student Type
                <select value={studentModal.affiliated} onChange={(e) => setStudentModal({ ...studentModal, affiliated: e.target.value })}>
                  <option value="1">Internal (GMRIT Student)</option>
                  <option value="0">External Student</option>
                </select>
              </label>
              <label>Full Name * <input required value={studentModal.username} onChange={(e) => setStudentModal({ ...studentModal, username: e.target.value })} /></label>
              <label>Email * <input type="email" required value={studentModal.email} onChange={(e) => setStudentModal({ ...studentModal, email: e.target.value })} /></label>
              <label>Mobile <input value={studentModal.mobile} onChange={(e) => setStudentModal({ ...studentModal, mobile: e.target.value })} /></label>
              <label>
                Branch
                <select value={studentModal.branch} onChange={(e) => setStudentModal({ ...studentModal, branch: e.target.value })}>
                  {BRANCH_OPTIONS.filter((b) => b !== 'ALL').map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label>
                Year
                <select value={studentModal.term} onChange={(e) => setStudentModal({ ...studentModal, term: e.target.value })}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </label>
              <label>
                Gender
                <select value={studentModal.gender} onChange={(e) => setStudentModal({ ...studentModal, gender: e.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              {studentModal.affiliated === '1' ? (
                <label className="ap-modal-full">JNTU / Roll Number <input value={studentModal.jntu} onChange={(e) => setStudentModal({ ...studentModal, jntu: e.target.value })} /></label>
              ) : (
                <>
                  <label>College Name <input value={studentModal.clg_name} onChange={(e) => setStudentModal({ ...studentModal, clg_name: e.target.value })} /></label>
                  <label>
                    General Pass Package
                    <select value={studentModal.paid_amount} onChange={(e) => setStudentModal({ ...studentModal, paid_amount: e.target.value })}>
                      <option value="0">Unpaid (₹0)</option>
                      <option value={passPrices().passOnly}>Pass only ₹{passPrices().passOnly} (Verified)</option>
                      <option value={passPrices().withStay}>Pass with stay ₹{passPrices().withStay} (Verified)</option>
                      <option value={passPrices().bulkPassOnly}>Bulk pass only ₹{passPrices().bulkPassOnly} (Verified)</option>
                      <option value={passPrices().bulkWithStay}>Bulk with stay ₹{passPrices().bulkWithStay} (Verified)</option>
                    </select>
                  </label>
                </>
              )}
              <label className="ap-modal-full">
                Initial Password
                <input required value={studentModal.password} onChange={(e) => setStudentModal({ ...studentModal, password: e.target.value })} />
              </label>
            </div>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setStudentModal(null)} disabled={opBusy}>Cancel</button>
              <button type="submit" className="cd-btn cd-btn--green" disabled={opBusy}>{opBusy ? 'Creating…' : 'Create Student'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Verify External Pass Modal */}
      {verifyPassModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setVerifyPassModal(null); }}>
          <form className="sc-modal" onSubmit={submitVerifyPass}>
            <div className="ap-modal-head">
              <h2>Verify External General Pass</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setVerifyPassModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <p className="cd-sub">Account: <code>{verifyPassModal.email}</code> ({verifyPassModal.username})</p>
            <label>
              Approved Pass Tier
              <select value={verifyPassModal.paid_amount} onChange={(e) => setVerifyPassModal({ ...verifyPassModal, paid_amount: e.target.value })}>
                <option value={passPrices().passOnly}>Pass only ₹{passPrices().passOnly}</option>
                <option value={passPrices().withStay}>Pass with stay ₹{passPrices().withStay}</option>
                <option value={passPrices().bulkPassOnly}>Bulk pass only ₹{passPrices().bulkPassOnly}</option>
                <option value={passPrices().bulkWithStay}>Bulk with stay ₹{passPrices().bulkWithStay}</option>
              </select>
            </label>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setVerifyPassModal(null)} disabled={opBusy}>Cancel</button>
              <button type="submit" className="cd-btn cd-btn--green" disabled={opBusy}>{opBusy ? 'Verifying…' : 'Mark Pass Verified'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Broadcast Email Notice Modal */}
      {broadcastModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setBroadcastModal(null); }}>
          <form className="sc-modal" onSubmit={submitBroadcast}>
            <div className="ap-modal-head">
              <h2>Email Notice ({broadcastModal.ids.length} selected)</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBroadcastModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <div style={{ display: 'grid', gap: 10 }}>
              <label>Subject * <input required value={broadcastModal.subject} onChange={(e) => setBroadcastModal({ ...broadcastModal, subject: e.target.value })} /></label>
              <label>Message * <textarea rows={4} required value={broadcastModal.message} placeholder="Write venue/timing announcement..." onChange={(e) => setBroadcastModal({ ...broadcastModal, message: e.target.value })} /></label>
              <label className="cd-check"><input type="checkbox" checked={broadcastModal.includeWhatsapp} onChange={(e) => setBroadcastModal({ ...broadcastModal, includeWhatsapp: e.target.checked })} /> Include event WhatsApp group link (when configured)</label>
            </div>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBroadcastModal(null)} disabled={opBusy}>Cancel</button>
              <button type="submit" className="cd-btn" disabled={opBusy}>{opBusy ? 'Sending…' : 'Send Email Notice'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk College Referral Create / Roster Editor Modal */}
      {bulkModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setBulkModal(null); }}>
          <form className="sc-modal sc-modal--wide" onSubmit={submitBulkModal}>
            <div className="ap-modal-head">
              <div>
                <h2 style={{ margin: 0 }}>{bulkModal.isNew ? 'Add Bulk College Referral' : `Bulk Referral #${bulkModal.id} Roster`}</h2>
                {!bulkModal.isNew && bulkModal.txnid && (
                  <p style={{ margin: '2px 0 0', fontSize: '.78rem', color: 'var(--ap-text-3)' }}>Txn ID: <code>{bulkModal.txnid}</code></p>
                )}
              </div>
              <div className="cd-actions">
                {bulkModal.students.length > 0 && (
                  <button
                    type="button"
                    className="cd-btn cd-btn--ghost"
                    onClick={() => exportExcelSheet({
                      title: `STEPCONE 2027 - Bulk Roster (${bulkModal.college || 'College'})`,
                      subtitle: `Package ₹${bulkModal.package} | Faculty: ${bulkModal.faculty || '-'} | Status: ${bulkModal.status}`,
                      columns: ['#', 'Name', 'Email', 'Mobile', 'Branch', 'Year', 'Gender'],
                      rows: bulkModal.students.map((s, idx) => [idx + 1, s.username, s.email, s.mobile, s.branch, s.term, s.gender]),
                      sheetName: 'BulkRoster',
                      filename: `Bulk_Roster_${(bulkModal.college || 'college').replace(/[^A-Za-z0-9_-]+/g, '_')}.xlsx`,
                    })}
                  >
                    Export Roster (.xlsx)
                  </button>
                )}
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBulkModal(null)} disabled={opBusy}>Close ✕</button>
              </div>
            </div>

            <div className="ap-modal-grid">
              <label>
                College Name *
                <input required value={bulkModal.college} placeholder="e.g. JNTU Vizianagaram"
                  onChange={(e) => setBulkModal({ ...bulkModal, college: e.target.value })} />
              </label>
              <label>
                Faculty Coordinator
                <input value={bulkModal.faculty} placeholder="Dr. / Prof. Name & Mobile"
                  onChange={(e) => setBulkModal({ ...bulkModal, faculty: e.target.value })} />
              </label>
              <label>
                Package Tier
                <select value={bulkModal.package} onChange={(e) => setBulkModal({ ...bulkModal, package: e.target.value })}>
                  <option value={passPrices().bulkPassOnly}>Bulk pass only (₹{passPrices().bulkPassOnly})</option>
                  <option value={passPrices().bulkWithStay}>Bulk with stay (₹{passPrices().bulkWithStay})</option>
                  <option value={passPrices().passOnly}>Standard pass only (₹{passPrices().passOnly})</option>
                  <option value={passPrices().withStay}>Standard pass with stay (₹{passPrices().withStay})</option>
                </select>
              </label>
              <label>
                Status
                <select value={bulkModal.status} onChange={(e) => setBulkModal({ ...bulkModal, status: e.target.value })}>
                  <option value="Success">Success (Paid / Confirmed)</option>
                  <option value="Pending">Pending Verification</option>
                  <option value="Failed">Failed</option>
                </select>
              </label>
              <label>
                Total Amount Paid (₹ — blank auto-calculates)
                <input type="number" min={0} value={bulkModal.amount_paid}
                  placeholder={String(bulkModal.students.filter((s) => s.email.trim()).length * Number(bulkModal.package || passPrices().bulkPassOnly))}
                  onChange={(e) => setBulkModal({ ...bulkModal, amount_paid: e.target.value })} />
              </label>
              {bulkModal.isNew && (
                <label>
                  Transaction Ref (optional)
                  <input value={bulkModal.txnid} placeholder="Auto-generated if blank"
                    onChange={(e) => setBulkModal({ ...bulkModal, txnid: e.target.value })} />
                </label>
              )}

              <div className="ap-modal-full cd-sublist-box">
                <strong style={{ display: 'block', marginBottom: 6, fontSize: '.84rem' }}>Quick CSV / Spreadsheet Paste</strong>
                <div style={{ display: 'flex', gap: 8, alignItems: 'start', flexWrap: 'wrap' }}>
                  <textarea
                    rows={2}
                    style={{ flex: 1, minWidth: 260 }}
                    placeholder="Paste lines: Name, Email, Mobile, Branch, Year, Gender"
                    value={bulkCsvText}
                    onChange={(e) => setBulkCsvText(e.target.value)}
                  />
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={importCsvIntoBulkModal}>
                    + Import Lines
                  </button>
                </div>
              </div>

              <div className="ap-modal-full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: '.86rem' }}>Student Roster ({bulkModal.students.length})</strong>
                  <button
                    type="button"
                    className="cd-btn cd-btn--ghost"
                    style={{ padding: '4px 10px', fontSize: '.78rem' }}
                    onClick={() => setBulkModal({
                      ...bulkModal,
                      students: [...bulkModal.students, { username: '', email: '', mobile: '', branch: 'CSE', term: '3', gender: 'Male' }],
                    })}
                  >
                    + Add Student Row
                  </button>
                </div>
                <div className="ap-repeat-list" style={{ maxHeight: 240, overflowY: 'auto' }}>
                  {bulkModal.students.map((s, i) => (
                    <div key={i} className="ap-repeat-row" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.2fr) minmax(0,.8fr) 72px 58px auto' }}>
                      <input placeholder="Name" value={s.username}
                        onChange={(e) => setBulkModal({
                          ...bulkModal,
                          students: bulkModal.students.map((x, idx) => (idx === i ? { ...x, username: e.target.value } : x)),
                        })} />
                      <input type="email" required placeholder="Email *" value={s.email}
                        onChange={(e) => setBulkModal({
                          ...bulkModal,
                          students: bulkModal.students.map((x, idx) => (idx === i ? { ...x, email: e.target.value } : x)),
                        })} />
                      <input placeholder="Mobile" value={s.mobile}
                        onChange={(e) => setBulkModal({
                          ...bulkModal,
                          students: bulkModal.students.map((x, idx) => (idx === i ? { ...x, mobile: e.target.value } : x)),
                        })} />
                      <input placeholder="Branch" value={s.branch}
                        onChange={(e) => setBulkModal({
                          ...bulkModal,
                          students: bulkModal.students.map((x, idx) => (idx === i ? { ...x, branch: e.target.value } : x)),
                        })} />
                      <input placeholder="Yr" value={s.term}
                        onChange={(e) => setBulkModal({
                          ...bulkModal,
                          students: bulkModal.students.map((x, idx) => (idx === i ? { ...x, term: e.target.value } : x)),
                        })} />
                      <button type="button" className="cd-btn cd-btn--danger" style={{ padding: '5px 9px' }}
                        onClick={() => setBulkModal({ ...bulkModal, students: bulkModal.students.filter((_, idx) => idx !== i) })}>✕</button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ap-modal-full cd-actions" style={{ gap: 16 }}>
                <label className="cd-check">
                  <input type="checkbox" checked={bulkModal.syncStudents}
                    onChange={(e) => setBulkModal({ ...bulkModal, syncStudents: e.target.checked })} />
                  Provision / Update External Student Accounts (<code>non_gmrit</code>)
                </label>
                <label className="cd-check">
                  <input type="checkbox" checked={bulkModal.sendMail}
                    onChange={(e) => setBulkModal({ ...bulkModal, sendMail: e.target.checked })} />
                  Email STEPCONE ID &amp; Credentials when Success
                </label>
              </div>
            </div>

            <div className="cd-actions" style={{ justifyContent: 'space-between', marginTop: 16 }}>
              <div>
                {!bulkModal.isNew && bulkModal.id > 0 && (
                  <button
                    type="button"
                    className="cd-btn cd-btn--danger"
                    disabled={opBusy}
                    onClick={() => {
                      const target = bulkModal;
                      setBulkModal(null);
                      setBulkDelModal({
                        ids: [target.id],
                        labels: [`${target.college} (${target.txnid || `#${target.id}`})`],
                        deleteStudents: false,
                      });
                    }}
                  >
                    Delete Record
                  </button>
                )}
              </div>
              <div className="cd-actions">
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBulkModal(null)} disabled={opBusy}>Cancel</button>
                <button type="submit" className="cd-btn cd-btn--green" disabled={opBusy}>
                  {opBusy ? 'Saving…' : (bulkModal.isNew ? 'Create Bulk Referral' : 'Save Bulk Referral')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Referral Delete Confirmation Modal */}
      {bulkDelModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setBulkDelModal(null); }}>
          <div className="sc-modal">
            <div className="ap-modal-head">
              <h2>Confirm Bulk Referral Deletion</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBulkDelModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <p className="cd-sub">Remove {bulkDelModal.ids.length} bulk college referral record(s) from the ledger?</p>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, maxHeight: 150, overflowY: 'auto', fontSize: '.86rem' }}>
              {bulkDelModal.labels.slice(0, 12).map((lbl, i) => <li key={i}>{lbl}</li>)}
              {bulkDelModal.labels.length > 12 && <li>…and {bulkDelModal.labels.length - 12} more</li>}
            </ul>
            <label className="cd-check" style={{ marginBottom: 16 }}>
              <input
                type="checkbox"
                checked={!!bulkDelModal.deleteStudents}
                onChange={(e) => setBulkDelModal({ ...bulkDelModal, deleteStudents: e.target.checked })}
              />
              <span>Also delete linked student accounts (<code>non_gmrit</code>) without paid events</span>
            </label>
            <div className="cd-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setBulkDelModal(null)} disabled={opBusy}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" onClick={submitBulkDelete} disabled={opBusy}>{opBusy ? 'Deleting…' : 'Delete Bulk Record(s)'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Student Account Delete Confirmation Modal */}
      {deleteStudentModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setDeleteStudentModal(null); }}>
          <div className="sc-modal">
            <div className="ap-modal-head">
              <h2>Confirm Student Account Deletion</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteStudentModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <p className="cd-sub">
              Permanently delete {deleteStudentModal.ids.length} student account(s) from <code>{deleteStudentModal.table}</code>?
            </p>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, maxHeight: 150, overflowY: 'auto', fontSize: '.86rem' }}>
              {deleteStudentModal.labels.slice(0, 12).map((lbl, i) => <li key={i}>{lbl}</li>)}
              {deleteStudentModal.labels.length > 12 && <li>…and {deleteStudentModal.labels.length - 12} more</li>}
            </ul>
            <label className="cd-check" style={{ marginBottom: 16 }}>
              <input
                type="checkbox"
                checked={!!deleteStudentModal.deleteEvents}
                onChange={(e) => setDeleteStudentModal({ ...deleteStudentModal, deleteEvents: e.target.checked })}
              />
              <span>Also delete their event registrations (<code>events</code>)</span>
            </label>
            <div className="cd-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteStudentModal(null)} disabled={opBusy}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" onClick={submitDeleteStudents} disabled={opBusy}>{opBusy ? 'Deleting…' : 'Delete Permanently'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Registration Confirmation Modal */}
      {deleteRegModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !opBusy) setDeleteRegModal(null); }}>
          <div className="sc-modal">
            <div className="ap-modal-head">
              <h2>Confirm Registration Deletion</h2>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteRegModal(null)} disabled={opBusy}>Close ✕</button>
            </div>
            <p className="cd-sub">Permanently delete {deleteRegModal.ids.length} registration record(s) from the database?</p>
            <ul style={{ margin: '0 0 16px', paddingLeft: 18, maxHeight: 150, overflowY: 'auto', fontSize: '.86rem' }}>
              {deleteRegModal.labels.slice(0, 12).map((lbl, i) => <li key={i}>{lbl}</li>)}
              {deleteRegModal.labels.length > 12 && <li>…and {deleteRegModal.labels.length - 12} more</li>}
            </ul>
            <div className="cd-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeleteRegModal(null)} disabled={opBusy}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" onClick={submitDeleteRegs} disabled={opBusy}>{opBusy ? 'Deleting…' : 'Delete Permanently'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Event-Wise Excel Sheets / ZIP Export Modal */}
      {packModal && (() => {
        const deptByEv = new Map(catalog.flatEvents.map((e) => [e.name, e.dept]));
        const countByEv = new Map();
        packModal.sourceRows.forEach((r) => {
          const en = String(r.Eventname || '').trim();
          if (!en) return;
          const cur = countByEv.get(en) || { pax: 0, teams: new Set() };
          cur.pax += 1;
          cur.teams.add(r.teamId && String(r.teamId) !== '0' ? `t:${r.teamId}` : `r:${r.id}`);
          countByEv.set(en, cur);
        });
        const pq = packModal.search.trim().toLowerCase();
        const visible = packModal.allEvents.filter((en) => {
          if (packModal.dept !== 'ALL' && (deptByEv.get(en) || '') !== packModal.dept) return false;
          if (pq && !`${en} ${deptByEv.get(en) || ''}`.toLowerCase().includes(pq)) return false;
          return true;
        });
        const selSet = new Set(packModal.selected);
        const toggleEv = (en) => {
          const next = new Set(selSet);
          if (next.has(en)) next.delete(en); else next.add(en);
          setPackModal({ ...packModal, selected: Array.from(next) });
        };
        return (
          <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget && !packBusy) setPackModal(null); }}>
            <div className="sc-modal" style={{ maxWidth: 680 }}>
              <div className="ap-modal-head">
                <h2>Download Event-Wise Excel Sheets</h2>
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPackModal(null)} disabled={packBusy}>Close ✕</button>
              </div>
              <p className="cd-sub" style={{ marginTop: 0 }}>
                Select specific events (or all) to download either a <strong>ZIP</strong> of separate Excel files or <strong>1 multi-sheet Excel</strong> workbook (includes a Summary sheet).
              </p>
              <div className="cd-grid" style={{ alignItems: 'end', marginBottom: 10 }}>
                <label htmlFor="pack-dept">
                  Department Filter
                  <select id="pack-dept" value={packModal.dept} onChange={(e) => setPackModal({ ...packModal, dept: e.target.value })}>
                    <option value="ALL">All Departments</option>
                    {catalog.deptNames.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
                <label htmlFor="pack-search">
                  Search Event
                  <input id="pack-search" type="search" placeholder="Filter event list..." value={packModal.search} onChange={(e) => setPackModal({ ...packModal, search: e.target.value })} />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }} onClick={() => setPackModal({ ...packModal, selected: Array.from(new Set([...packModal.selected, ...visible])) })}>
                  Select Shown ({visible.length})
                </button>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }} onClick={() => setPackModal({ ...packModal, selected: packModal.allEvents.filter((n) => (countByEv.get(n)?.pax || 0) > 0) })}>
                  Only With Registrations
                </button>
                <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }} onClick={() => setPackModal({ ...packModal, selected: [] })}>
                  Clear All
                </button>
                <span className="cd-badge cd-badge--ok" style={{ marginLeft: 'auto' }}>{packModal.selected.length} selected</span>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: '.85rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={!!packModal.useFilters} onChange={(e) => setPackModal({ ...packModal, useFilters: e.target.checked })} />
                <span>Apply current page filters (Branch: <b>{branch}</b>, Year: <b>{termFilter}</b>, Affiliation: <b>{affiliationFilter}</b>, Attendance: <b>{attendedFilter}</b>)</span>
              </label>
              <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid var(--ap-line)', borderRadius: 10, padding: 8, display: 'grid', gap: 4, marginBottom: 14 }}>
                {visible.length === 0 ? (
                  <p className="cd-sub" style={{ textAlign: 'center', margin: 16 }}>No events match.</p>
                ) : visible.map((en) => {
                  const st = countByEv.get(en);
                  const pax = st?.pax || 0;
                  const tms = st?.teams?.size || 0;
                  return (
                    <label key={en} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: selSet.has(en) ? 'var(--ap-accent-soft)' : 'transparent' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.86rem' }}>
                        <input type="checkbox" checked={selSet.has(en)} onChange={() => toggleEv(en)} />
                        <strong>{en}</strong>
                        <span style={{ color: 'var(--ap-text-3)', fontSize: '.76rem' }}>{deptByEv.get(en) || '-'}</span>
                      </span>
                      <span style={{ fontSize: '.78rem', color: pax > 0 ? 'var(--ap-accent)' : 'var(--ap-text-3)', whiteSpace: 'nowrap' }}>
                        {pax} pax · {tms} teams
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="cd-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPackModal(null)} disabled={packBusy}>Cancel</button>
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => runEventsPackExport('multi')} disabled={packBusy || !packModal.selected.length}>
                  {packBusy ? 'Building…' : '1 Multi-Sheet Excel (.xlsx)'}
                </button>
                <button type="button" className="cd-btn cd-btn--green" onClick={() => runEventsPackExport('zip')} disabled={packBusy || !packModal.selected.length}>
                  {packBusy ? 'Building ZIP…' : 'Download ZIP (Separate .xlsx)'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <ThermalBillModal
        open={!!billModal}
        onClose={() => setBillModal(null)}
        bill={billModal?.bill}
        heading={billModal?.heading}
      />
    </div>
  );
}
