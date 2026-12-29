import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { exportExcelSheet, exportMultiSheetExcel, exportPrintablePdf } from '../../../utils/exportTools';
import { notify } from '../../../utils/notify';
import { loadEventsCatalog, normalizeBranch } from './eventsCatalog';
import { bulkTiers, passPrices } from '../../../utils/passPrices.js';
import useLiveRefresh from '../../../utils/useLiveRefresh.js';

const normEventName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const when = (s) => (s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export default function AdminFinance({ onEditEvent }) {
  const [subTab, setSubTab] = useState('financials'); // financials | packages | pending | referrals | nonreg
  const [loading, setLoading] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);
  const [busyCombinedExcel, setBusyCombinedExcel] = useState(false);

  // Financials + filters
  const [catalog, setCatalog] = useState([]);
  const [paidRows, setPaidRows] = useState([]);
  const [searchFin, setSearchFin] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [eventNameFilter, setEventNameFilter] = useState('ALL');
  const [activityFilter, setActivityFilter] = useState('ALL'); // ALL | ACTIVE | ZERO
  const [sortFin, setSortFin] = useState('revenue'); // revenue | teams | pax | name

  // Packages + external registration details
  const [pkgStats, setPkgStats] = useState([]);
  const [extRows, setExtRows] = useState([]);
  const [extLoading, setExtLoading] = useState(false);
  const [extTierFilter, setExtTierFilter] = useState('paid'); // paid | pass | stay | bulk_pass | bulk_stay | unpaid | all
  const [extBranchFilter, setExtBranchFilter] = useState('ALL');
  const [extSearch, setExtSearch] = useState('');

  // Pending Transactions + filters + delete
  const [pendingRows, setPendingRows] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendStatusFilter, setPendStatusFilter] = useState('pending'); // pending | failed | all
  const [pendTypeFilter, setPendTypeFilter] = useState('ALL'); // ALL | Event | Package
  const [pendEventFilter, setPendEventFilter] = useState('ALL');
  const [searchPend, setSearchPend] = useState('');
  const [approveModal, setApproveModal] = useState(null);
  const [approveAmount, setApproveAmount] = useState('');
  const [approving, setApproving] = useState(false);
  const [syncingEb, setSyncingEb] = useState(false);
  const [syncSummary, setSyncSummary] = useState(null);
  const [deletePendModal, setDeletePendModal] = useState(null);
  const [deletingPend, setDeletingPend] = useState(false);

  // Referrals (test data cleanup)
  const [refMembers, setRefMembers] = useState([]);
  const [refRows, setRefRows] = useState([]);
  const [refTotals, setRefTotals] = useState({ total: 0, external: 0, gmrit: 0, paid: 0 });
  const [refLoading, setRefLoading] = useState(false);
  const [refMemberFilter, setRefMemberFilter] = useState('');
  const [refTypeFilter, setRefTypeFilter] = useState('');
  const [refPaidFilter, setRefPaidFilter] = useState('ALL'); // ALL | PAID | UNPAID
  const [refSearch, setRefSearch] = useState('');
  const [refSelectedIds, setRefSelectedIds] = useState([]);
  const [refDeleteModal, setRefDeleteModal] = useState(null); // { ids: number[], label: string }
  const [refDeleting, setRefDeleting] = useState(false);

  // Non-Registered
  const [nonRegEvent, setNonRegEvent] = useState('Global');
  const [nonRegStats, setNonRegStats] = useState([]);
  const [nonRegList, setNonRegList] = useState([]);
  const [nonRegBranch, setNonRegBranch] = useState('ALL');
  const [nonRegTerm, setNonRegTerm] = useState('ALL');
  const [nonRegGender, setNonRegGender] = useState('ALL');
  const [nonRegSearch, setNonRegSearch] = useState('');

  const includeFailed = pendStatusFilter !== 'pending';

  const applyPendingResponse = useCallback((res) => {
    if (res?.data?.status === 'success') {
      const list = Array.isArray(res.data.data) ? res.data.data : [];
      setPendingRows(list);
      if (typeof res.data.pendingCount === 'number') {
        setPendingCount(res.data.pendingCount);
      } else {
        setPendingCount(list.filter((r) => !['failed', '0'].includes(String(r.TransStatus || '').trim().toLowerCase())).length);
      }
    } else {
      setPendingRows([]);
      setPendingCount(0);
    }
  }, []);

  const loadFinancials = useCallback(async (withFailed = includeFailed) => {
    setLoading(true);
    try {
      const pendUrl = `${BASE}stepcone_backend/sc_treasurer_fetch_pending.php${withFailed ? '?include_failed=1' : ''}`;
      const [cat, evRes, pkgRes, pendRes] = await Promise.allSettled([
        loadEventsCatalog(),
        axios.post(`${BASE}stepcone_backend/sc_admin.php`, { event: 'allevents' }),
        axios.get(`${BASE}stepcone_backend/sc_treasurer_package_stats.php`),
        axios.get(pendUrl),
      ]);
      if (cat.status === 'fulfilled') setCatalog(cat.value.flatEvents || []);
      if (evRes.status === 'fulfilled') {
        if (evRes.value.data?.status === 'success') setPaidRows(evRes.value.data.EventData || []);
        else setPaidRows([]);
      }
      if (pkgRes.status === 'fulfilled' && pkgRes.value.data?.status === 'success') {
        setPkgStats(pkgRes.value.data.data || []);
      }
      if (pendRes.status === 'fulfilled') {
        applyPendingResponse(pendRes.value);
      }
    } catch {
      notify('Could not load financial data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [includeFailed, applyPendingResponse]);

  const loadPending = useCallback(async (withFailed = includeFailed) => {
    setLoading(true);
    try {
      const pendUrl = `${BASE}stepcone_backend/sc_treasurer_fetch_pending.php${withFailed ? '?include_failed=1' : ''}`;
      const res = await axios.get(pendUrl);
      applyPendingResponse(res);
    } catch {
      notify('Failed to load pending payments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [includeFailed, applyPendingResponse]);

  const loadReferrals = useCallback(async () => {
    setRefLoading(true);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/sc_treasurer_referrals.php`, {
        params: { code: refMemberFilter, type: refTypeFilter, q: refSearch.trim() },
      });
      if (res.data?.status === 'success') {
        setRefMembers(res.data.members || []);
        setRefRows(res.data.rows || []);
        setRefTotals(res.data.totals || { total: 0, external: 0, gmrit: 0, paid: 0 });
      } else {
        setRefRows([]);
        notify(res.data?.message || 'Failed to load referrals.', 'error');
      }
    } catch {
      notify('Failed to load referrals.', 'error');
    } finally {
      setRefLoading(false);
    }
  }, [refMemberFilter, refTypeFilter, refSearch]);

  const loadExternalList = useCallback(async () => {
    setExtLoading(true);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/sc_treasurer_external_list.php`);
      if (res.data?.status === 'success') setExtRows(Array.isArray(res.data.data) ? res.data.data : []);
      else setExtRows([]);
    } catch {
      notify('Failed to load external registration details.', 'error');
      setExtRows([]);
    } finally {
      setExtLoading(false);
    }
  }, []);

  const loadNonReg = useCallback(async (evName) => {
    setLoading(true);
    try {
      const [st, ls] = await Promise.allSettled([
        axios.post(`${BASE}stepcone_backend/sc_treasurer_non_registered_stats.php`, { event: evName }),
        axios.post(`${BASE}stepcone_backend/sc_treasurer_non_registered_list.php`, { event: evName }),
      ]);
      if (st.status === 'fulfilled' && st.value.data?.status === 'success') setNonRegStats(st.value.data.data || []);
      else setNonRegStats([]);
      if (ls.status === 'fulfilled' && ls.value.data?.status === 'success') setNonRegList(ls.value.data.data || []);
      else setNonRegList([]);
    } catch {
      notify('Failed to load non-registered breakdown.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFinancials(); }, [loadFinancials]);
  useLiveRefresh(() => loadFinancials());   // new payments show up without pressing Refresh

  useEffect(() => {
    if (subTab === 'packages') loadExternalList();
    if (subTab === 'pending') loadPending(includeFailed);
    if (subTab === 'nonreg') loadNonReg(nonRegEvent);
  }, [subTab, nonRegEvent, includeFailed, loadExternalList, loadPending, loadNonReg]);

  useEffect(() => {
    if (subTab !== 'referrals') return undefined;
    const t = setTimeout(loadReferrals, 200);
    return () => clearTimeout(t);
  }, [subTab, loadReferrals]);

  // Financials aggregation (unfiltered) — deduplicate payment per team/TransId so multi-member teams are counted ONCE
  const allEventFinRows = useMemo(() => {
    const byEvent = new Map();
    const seenRowIds = new Set();

    paidRows.forEach((r, idx) => {
      if (r.id != null) {
        const rid = String(r.id);
        if (seenRowIds.has(rid)) return;
        seenRowIds.add(rid);
      }
      const rawName = String(r.Eventname || 'Unknown').trim() || 'Unknown';
      const key = normEventName(rawName);
      const cur = byEvent.get(key) || {
        rawName,
        count: 0,
        internal: 0,
        external: 0,
        teams: new Set(),
        paymentByKey: new Map(),
      };
      cur.count += 1;
      if (String(r.Affiliated) === '1') cur.internal += 1;
      else cur.external += 1;

      const tid = String(r.teamId ?? '').trim();
      const tx = String(r.TransId ?? '').trim();
      const hasTeamId = tid !== '' && tid !== '0';
      const hasTx = tx !== '' && tx !== '0';
      const payKey = hasTeamId ? `team:${tid}` : (hasTx ? `tx:${tx}` : `row:${r.id ?? idx}`);
      cur.teams.add(payKey);

      // Every team member row stores the full team payment amount; count each team/transaction ONCE.
      const amt = Number(r.amount || 0);
      const safeAmt = Number.isFinite(amt) ? amt : 0;
      const prevAmt = cur.paymentByKey.get(payKey) ?? 0;
      cur.paymentByKey.set(payKey, Math.max(prevAmt, safeAmt));

      byEvent.set(key, cur);
    });

    const sumPayments = (stats) => {
      let total = 0;
      stats.paymentByKey.forEach((v) => { total += v; });
      return total;
    };

    const matchedKeys = new Set();
    const out = catalog.map((ev) => {
      const key = normEventName(ev.name);
      matchedKeys.add(key);
      const stats = byEvent.get(key) || { count: 0, internal: 0, external: 0, teams: new Set(), paymentByKey: new Map() };
      const fee = Number(ev.registrationFee || 0);
      const targetTeams = Number(ev.teamTarget || 0) || (Number(ev.internalTeamsTarget || 0) + Number(ev.externalTeamsTarget || 0));
      const estRevenue = targetTeams * fee;
      return {
        name: ev.name,
        dept: ev.dept || '-',
        fee,
        targetTeams,
        estRevenue,
        paidCount: stats.count,
        paidTeams: stats.teams.size,
        internal: stats.internal,
        external: stats.external,
        actualRevenue: sumPayments(stats),
        unlisted: false,
      };
    });

    // Include any paid events in DB whose name doesn't match events.json so revenue is never silently dropped
    byEvent.forEach((stats, key) => {
      if (matchedKeys.has(key)) return;
      out.push({
        name: stats.rawName,
        dept: 'Unlisted / Renamed',
        fee: 0,
        targetTeams: 0,
        estRevenue: 0,
        paidCount: stats.count,
        paidTeams: stats.teams.size,
        internal: stats.internal,
        external: stats.external,
        actualRevenue: sumPayments(stats),
        unlisted: true,
      });
    });

    return out.sort((a, b) => b.actualRevenue - a.actualRevenue || b.paidTeams - a.paidTeams || b.estRevenue - a.estRevenue);
  }, [catalog, paidRows]);

  // Department-wise registration & revenue summary
  const deptSummaryRows = useMemo(() => {
    const map = new Map();
    allEventFinRows.forEach((r) => {
      const dept = String(r.dept || '-').trim() || '-';
      const cur = map.get(dept) || {
        dept,
        events: 0,
        paidTeams: 0,
        paidCount: 0,
        internal: 0,
        external: 0,
        actualRevenue: 0,
      };
      cur.events += 1;
      cur.paidTeams += r.paidTeams;
      cur.paidCount += r.paidCount;
      cur.internal += r.internal;
      cur.external += r.external;
      cur.actualRevenue += r.actualRevenue;
      map.set(dept, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.paidCount - a.paidCount || b.actualRevenue - a.actualRevenue || a.dept.localeCompare(b.dept));
  }, [allEventFinRows]);

  const maxDeptPax = useMemo(() => Math.max(1, ...deptSummaryRows.map((d) => d.paidCount)), [deptSummaryRows]);

  // Branch-wise breakdown by the student's OWN branch (Internal vs External, unique students & total pax)
  const branchSummaryRows = useMemo(() => {
    const map = new Map();
    paidRows.forEach((r) => {
      const branch = normalizeBranch(r.Branch);
      const cur = map.get(branch) || {
        branch,
        uniqueEmails: new Set(),
        intEmails: new Set(),
        extEmails: new Set(),
        teams: new Set(),
        pax: 0,
        internal: 0,
        external: 0,
      };
      const email = String(r.email || '').trim().toLowerCase();
      const tid = String(r.teamId || '').trim();
      const tKey = tid && tid !== '0' ? `${normEventName(r.Eventname)}::${tid}` : `row-${r.id}`;
      const isInt = String(r.Affiliated ?? '1') === '1';
      cur.pax += 1;
      cur.teams.add(tKey);
      if (email) cur.uniqueEmails.add(email);
      if (isInt) {
        cur.internal += 1;
        if (email) cur.intEmails.add(email);
      } else {
        cur.external += 1;
        if (email) cur.extEmails.add(email);
      }
      map.set(branch, cur);
    });
    return Array.from(map.values())
      .map((b) => ({
        branch: b.branch,
        uniqueStudents: b.uniqueEmails.size,
        uniqueInt: b.intEmails.size,
        uniqueExt: b.extEmails.size,
        teams: b.teams.size,
        pax: b.pax,
        internal: b.internal,
        external: b.external,
      }))
      .sort((a, b) => b.pax - a.pax || b.uniqueStudents - a.uniqueStudents || a.branch.localeCompare(b.branch));
  }, [paidRows]);

  const branchTotals = useMemo(() => {
    const allU = new Set();
    const intU = new Set();
    const extU = new Set();
    paidRows.forEach((r) => {
      const em = String(r.email || '').trim().toLowerCase();
      if (!em) return;
      allU.add(em);
      if (String(r.Affiliated ?? '1') === '1') intU.add(em);
      else extU.add(em);
    });
    return {
      uniqueStudents: allU.size,
      uniqueInt: intU.size,
      uniqueExt: extU.size,
      pax: paidRows.length,
      internal: paidRows.filter((r) => String(r.Affiliated ?? '1') === '1').length,
      external: paidRows.filter((r) => String(r.Affiliated ?? '1') !== '1').length,
    };
  }, [paidRows]);

  const hasFinFilters = Boolean(searchFin.trim() || deptFilter !== 'ALL' || eventNameFilter !== 'ALL' || activityFilter !== 'ALL');

  const finEventOptions = useMemo(() => {
    const list = deptFilter === 'ALL' ? allEventFinRows : allEventFinRows.filter((r) => String(r.dept || '-') === deptFilter);
    return list.map((r) => r.name).sort((a, b) => a.localeCompare(b));
  }, [allEventFinRows, deptFilter]);

  const eventFinRows = useMemo(() => {
    const q = searchFin.trim().toLowerCase();
    const list = allEventFinRows.filter((r) => {
      if (deptFilter !== 'ALL' && String(r.dept || '-') !== deptFilter) return false;
      if (eventNameFilter !== 'ALL' && r.name !== eventNameFilter) return false;
      if (activityFilter === 'ACTIVE' && r.paidTeams <= 0 && r.paidCount <= 0) return false;
      if (activityFilter === 'ZERO' && (r.paidTeams > 0 || r.paidCount > 0)) return false;
      if (q && !`${r.name} ${r.dept}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortFin === 'teams') return b.paidTeams - a.paidTeams || b.actualRevenue - a.actualRevenue;
      if (sortFin === 'pax') return b.paidCount - a.paidCount || b.paidTeams - a.paidTeams;
      if (sortFin === 'name') return a.name.localeCompare(b.name);
      return b.actualRevenue - a.actualRevenue || b.paidTeams - a.paidTeams || b.estRevenue - a.estRevenue;
    });
  }, [allEventFinRows, searchFin, deptFilter, eventNameFilter, activityFilter, sortFin]);

  // Top KPI totals always reflect ALL events (never distorted by table search filter)
  const finTotals = useMemo(() => {
    const totalEventRev = allEventFinRows.reduce((s, r) => s + r.actualRevenue, 0);
    const totalEstRev = allEventFinRows.reduce((s, r) => s + r.estRevenue, 0);
    const totalPaidTeams = allEventFinRows.reduce((s, r) => s + r.paidTeams, 0);
    const totalPaidPax = allEventFinRows.reduce((s, r) => s + r.paidCount, 0);
    const totalInternal = allEventFinRows.reduce((s, r) => s + r.internal, 0);
    const totalExternal = allEventFinRows.reduce((s, r) => s + r.external, 0);
    const totalPkgRev = pkgStats.reduce((s, p) => s + Number(p.totalAmt || 0), 0);
    const totalPkgCount = pkgStats.reduce((s, p) => s + Number(p.count || 0), 0);
    return {
      totalEventRev,
      totalEstRev,
      totalPaidTeams,
      totalPaidPax,
      totalInternal,
      totalExternal,
      totalPkgRev,
      totalPkgCount,
      grandTotal: totalEventRev + totalPkgRev,
    };
  }, [allEventFinRows, pkgStats]);

  const filteredFinTotals = useMemo(() => ({
    targetTeams: eventFinRows.reduce((s, r) => s + r.targetTeams, 0),
    estRevenue: eventFinRows.reduce((s, r) => s + r.estRevenue, 0),
    paidTeams: eventFinRows.reduce((s, r) => s + r.paidTeams, 0),
    paidCount: eventFinRows.reduce((s, r) => s + r.paidCount, 0),
    internal: eventFinRows.reduce((s, r) => s + r.internal, 0),
    external: eventFinRows.reduce((s, r) => s + r.external, 0),
    actualRevenue: eventFinRows.reduce((s, r) => s + r.actualRevenue, 0),
  }), [eventFinRows]);

  const pendEventOptions = useMemo(() => {
    const s = new Set();
    pendingRows.forEach((r) => {
      const n = String(r.Eventname || '').trim();
      if (n) s.add(n);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [pendingRows]);

  const filteredPending = useMemo(() => {
    const q = searchPend.trim().toLowerCase();
    return pendingRows.filter((r) => {
      const st = String(r.TransStatus || '').trim().toLowerCase();
      const isFailed = st === 'failed' || st === '0';
      if (pendStatusFilter === 'pending' && isFailed) return false;
      if (pendStatusFilter === 'failed' && !isFailed) return false;
      if (pendTypeFilter !== 'ALL' && String(r.Type || '') !== pendTypeFilter) return false;
      if (pendEventFilter !== 'ALL' && String(r.Eventname || '').trim() !== pendEventFilter) return false;
      if (!q) return true;
      return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
    });
  }, [pendingRows, searchPend, pendStatusFilter, pendTypeFilter, pendEventFilter]);

  // Bulk tier options (dynamic from siteConfig passPrices + bulkDiscounts)
  const bulkOptionList = useMemo(() => {
    const pp = passPrices();
    const tiers = [...bulkTiers()].sort((a, b) => a.min - b.min);
    const opts = [
      { value: String(pp.passOnly), label: `Pass only (₹${pp.passOnly})` },
      { value: String(pp.withStay), label: `Pass with stay (₹${pp.withStay})` },
    ];
    tiers.forEach((t) => {
      const passAmt = Math.round((pp.passOnly * (100 - t.percent)) / 100);
      const stayAmt = Math.round((pp.withStay * (100 - t.percent)) / 100);
      opts.push({ value: String(passAmt), label: `Bulk pass only — ${t.percent}% off (${t.min}+): ₹${passAmt}` });
      opts.push({ value: String(stayAmt), label: `Bulk with stay — ${t.percent}% off (${t.min}+): ₹${stayAmt}` });
    });
    const seen = new Set();
    return opts.filter((o) => {
      if (seen.has(o.value)) return false;
      seen.add(o.value);
      return true;
    });
  }, []);

  const syncWithEasebuzz = async (singleTxnid = '') => {
    setSyncingEb(true);
    try {
      const payload = singleTxnid ? { txnid: singleTxnid } : { limit: 40 };
      const res = await axios.post(`${BASE}stepcone_backend/sc_treasurer_sync_easebuzz.php`, payload);
      if (res.data?.status === 'success') {
        setSyncSummary(res.data);
        notify(res.data.message || 'Synced with Easebuzz.', res.data.approved > 0 ? 'ok' : 'info');
        await Promise.all([loadPending(includeFailed), loadFinancials(includeFailed)]);
      } else {
        notify(res.data?.message || 'Could not sync with Easebuzz.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Easebuzz sync failed. Check server upload.', 'error');
    } finally {
      setSyncingEb(false);
    }
  };

  const openApproveModal = (row) => {
    setApproveModal(row);
    const num = Number(row.amount || 0);
    if (row.Type === 'Package' && String(row.Affiliated) === '0') {
      const pp = passPrices();
      setApproveAmount(String(num > 0 ? Math.round(num) : pp.passOnly));
    } else {
      setApproveAmount(String(num || ''));
    }
  };

  const confirmApprovePending = async () => {
    if (!approveModal?.TransId) return;
    setApproving(true);
    try {
      const payload = { TransId: approveModal.TransId };
      if (approveModal.Type === 'Package' && String(approveModal.Affiliated) === '0' && Number(approveAmount) > 0) {
        payload.amount = Number(approveAmount);
      }
      const res = await axios.post(`${BASE}stepcone_backend/sc_treasurer_update_status.php`, payload);
      if (res.data?.status === 'success') {
        const ms = res.data?.mailSummary;
        const suffix = ms && ms.sent > 0 ? ` (${ms.sent} confirmation mail${ms.sent > 1 ? 's' : ''} sent)` : '';
        notify(`Approved transaction ${approveModal.TransId}${suffix}`, 'ok');
        setApproveModal(null);
        await loadFinancials(includeFailed);
      } else {
        notify(res.data?.message || 'Approval failed.', 'error');
      }
    } catch {
      notify('Request failed while updating payment status.', 'error');
    } finally {
      setApproving(false);
    }
  };

  const confirmDeletePending = async () => {
    if (!deletePendModal?.TransId) return;
    setDeletingPend(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/sc_treasurer_delete_pending.php`, {
        TransId: deletePendModal.TransId,
        Type: deletePendModal.Type || '',
      });
      if (res.data?.status === 'success') {
        notify(res.data.message || `Deleted pending transaction ${deletePendModal.TransId}.`, 'ok');
        setDeletePendModal(null);
        await loadFinancials(includeFailed);
      } else {
        notify(res.data?.message || 'Could not delete pending transaction.', 'error');
      }
    } catch {
      notify('Request failed while deleting pending payment.', 'error');
    } finally {
      setDeletingPend(false);
    }
  };

  // Referral multi-select & delete
  const allRefVisibleSelected = refRows.length > 0 && refRows.every((r) => refSelectedIds.includes(Number(r.id)));
  const toggleAllRefVisible = () => {
    if (allRefVisibleSelected) {
      const vis = new Set(refRows.map((r) => Number(r.id)));
      setRefSelectedIds((prev) => prev.filter((id) => !vis.has(id)));
    } else {
      setRefSelectedIds(Array.from(new Set([...refSelectedIds, ...refRows.map((r) => Number(r.id))])));
    }
  };
  const toggleOneRef = (id) => {
    const n = Number(id);
    setRefSelectedIds((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]));
  };
  const confirmDeleteReferrals = async () => {
    if (!refDeleteModal?.ids?.length) return;
    setRefDeleting(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/sc_treasurer_referrals.php`, { ids: refDeleteModal.ids });
      if (res.data?.status === 'success') {
        notify(res.data.message || `Deleted ${res.data.deleted} referral(s).`, 'ok');
        const removed = new Set(refDeleteModal.ids);
        setRefSelectedIds((prev) => prev.filter((id) => !removed.has(id)));
        setRefDeleteModal(null);
        await loadReferrals();
      } else {
        notify(res.data?.message || 'Could not delete referrals.', 'error');
      }
    } catch {
      notify('Request failed while deleting referrals.', 'error');
    } finally {
      setRefDeleting(false);
    }
  };

  // Non-Registered filters & branch summary
  const nonRegBranches = useMemo(() => {
    const map = new Map();
    nonRegStats.forEach((s) => {
      const b = normalizeBranch(s.branch);
      const key = b === 'UNKNOWN' ? 'OTHER' : b;
      map.set(key, (map.get(key) || 0) + Number(s.count || 0));
    });
    return Array.from(map.entries()).map(([branch, count]) => ({ branch, count })).sort((a, b) => b.count - a.count);
  }, [nonRegStats]);

  const maxNonRegBranch = useMemo(
    () => Math.max(1, ...nonRegBranches.map((b) => b.count)),
    [nonRegBranches]
  );

  const nonRegTerms = useMemo(
    () => Array.from(new Set(nonRegList.map((r) => r.term).filter(Boolean))).sort(),
    [nonRegList]
  );

  const filteredRefRows = useMemo(() => refRows.filter((r) => {
    if (refPaidFilter === 'PAID' && !Number(r.paid)) return false;
    if (refPaidFilter === 'UNPAID' && Number(r.paid)) return false;
    return true;
  }), [refRows, refPaidFilter]);

  const filteredNonReg = useMemo(() => {
    const q = nonRegSearch.trim().toLowerCase();
    return nonRegList.filter((r) => {
      if (nonRegBranch !== 'ALL' && normalizeBranch(r.branch) !== nonRegBranch) return false;
      if (nonRegTerm !== 'ALL' && String(r.term || '') !== nonRegTerm) return false;
      if (nonRegGender !== 'ALL') {
        const g = String(r.gender || '').trim().toUpperCase();
        const norm = g === 'M' || g === 'MALE' ? 'Male' : (g === 'F' || g === 'FEMALE' ? 'Female' : '');
        if (norm !== nonRegGender) return false;
      }
      if (!q) return true;
      return `${r.username} ${r.jntuno} ${r.email} ${r.mobile} ${r.branch}`.toLowerCase().includes(q);
    });
  }, [nonRegList, nonRegBranch, nonRegTerm, nonRegGender, nonRegSearch]);

  const extBranches = useMemo(() => {
    const s = new Set();
    extRows.forEach((r) => {
      const b = normalizeBranch(r.branch);
      if (b && b !== 'UNKNOWN') s.add(b);
    });
    return Array.from(s).sort();
  }, [extRows]);

  const filteredExtRows = useMemo(() => {
    const q = extSearch.trim().toLowerCase();
    return extRows.filter((r) => {
      if (extTierFilter === 'paid' && !r.is_paid) return false;
      if (['pass', 'stay', 'bulk_pass', 'bulk_stay', 'unpaid'].includes(extTierFilter) && r.package_type !== extTierFilter) return false;
      if (extBranchFilter !== 'ALL' && normalizeBranch(r.branch) !== extBranchFilter) return false;
      if (!q) return true;
      return `${r.username} ${r.email} ${r.mobile} ${r.college} ${r.branch} ${r.stepcone_id} ${r.TransId} ${r.package_label} ${r.event_names}`.toLowerCase().includes(q);
    });
  }, [extRows, extTierFilter, extBranchFilter, extSearch]);

  const filteredExtTotalAmt = useMemo(
    () => filteredExtRows.reduce((s, r) => s + (r.is_paid ? Number(r.paid_amount || 0) : 0), 0),
    [filteredExtRows]
  );

  const exportRegVsNonRegExcel = async () => {
    setBusyCombinedExcel(true);
    try {
      const [evRes, nrRes] = await Promise.all([
        paidRows.length ? Promise.resolve({ data: { status: 'success', EventData: paidRows } }) : axios.post(`${BASE}stepcone_backend/sc_admin.php`, { event: 'allevents' }),
        axios.get(`${BASE}stepcone_backend/sc_treasurer_non_registered_list.php?event=Global`),
      ]);
      const allPaid = evRes?.data?.status === 'success' && Array.isArray(evRes.data.EventData) ? evRes.data.EventData : [];
      const notReg = nrRes?.data?.status === 'success' && Array.isArray(nrRes.data.data) ? nrRes.data.data : [];

      // Deduplicate registered students by email
      const stuMap = new Map();
      allPaid.forEach((r) => {
        const em = String(r.email || '').trim().toLowerCase();
        const key = em || `row-${r.id}`;
        const cur = stuMap.get(key) || {
          name: r.name || '-',
          email: r.email || '-',
          mobile: r.mobile || '-',
          branch: normalizeBranch(r.Branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch),
          term: r.Term || '-',
          gender: r.Gender || '-',
          type: String(r.Affiliated ?? '1') === '1' ? 'Internal (GMRIT)' : 'External',
          events: new Set(),
        };
        if (r.Eventname) cur.events.add(String(r.Eventname).trim());
        stuMap.set(key, cur);
      });
      const regStudents = Array.from(stuMap.values()).sort((a, b) => a.type.localeCompare(b.type) || a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name));
      const intRegCount = regStudents.filter((s) => s.type === 'Internal (GMRIT)').length;
      const extRegCount = regStudents.length - intRegCount;

      await exportMultiSheetExcel({
        filename: 'STEPCONE_2027_Registered_vs_NotRegistered.xlsx',
        sheets: [
          {
            sheetName: 'Summary',
            title: 'STEPCONE 2027 - Registered vs Not Registered Summary',
            columns: ['Metric', 'Count / Value'],
            rows: [
              ['Total Registered Unique Students (Paid)', regStudents.length],
              ['Internal (GMRIT) Unique Registered Students', intRegCount],
              ['External Unique Registered Students', extRegCount],
              ['Not Registered GMRIT Students', notReg.length],
              ['Total GMRIT Students (Registered + Not Registered)', intRegCount + notReg.length],
              ['Total Event Registrations (Seats/Pax)', allPaid.length],
              ['Total Event Revenue Collected (INR)', finTotals.totalEventRev],
              ['Total General Passes Collected (INR)', finTotals.totalPkgRev],
              ['Grand Total Collected (INR)', finTotals.grandTotal],
            ],
          },
          {
            sheetName: 'Registered Students',
            title: 'Registered Students (Unique, Paid Events)',
            subtitle: `${regStudents.length} unique students (${intRegCount} Internal, ${extRegCount} External)`,
            columns: ['#', 'Name', 'Email', 'Mobile', 'Branch', 'Year', 'Gender', 'Type', 'Events Count', 'Events Registered'],
            rows: regStudents.map((s, i) => [
              i + 1, s.name, s.email, s.mobile, s.branch, s.term, s.gender, s.type, s.events.size, Array.from(s.events).join(', '),
            ]),
          },
          {
            sheetName: 'Not Registered Students',
            title: 'Not Registered GMRIT Students',
            subtitle: `${notReg.length} GMRIT students without any paid event registration`,
            columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Mobile', 'Email', 'Gender'],
            rows: notReg.map((r, i) => [
              i + 1, r.username || '-', r.jntuno || '-', normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch), r.term || '-', r.section || '-', r.mobile || '-', r.email || '-', r.gender || '-',
            ]),
          },
        ],
      });
      notify(`Exported ${regStudents.length} registered & ${notReg.length} not-registered students.`, 'ok');
    } catch {
      notify('Could not export Registered vs Not Registered Excel.', 'error');
    } finally {
      setBusyCombinedExcel(false);
    }
  };

  const exportCurrentExcel = () => {
    if (subTab === 'financials') {
      exportMultiSheetExcel({
        filename: 'STEPCONE_2027_Finance_And_Branch_Report.xlsx',
        sheets: [
          {
            sheetName: 'Department Wise',
            title: 'Department-wise Registration & Amount Collected',
            subtitle: `Grand Total Collected: ₹${finTotals.grandTotal.toLocaleString()} (Events: ₹${finTotals.totalEventRev.toLocaleString()} | Passes: ₹${finTotals.totalPkgRev.toLocaleString()})`,
            columns: ['#', 'Department', 'Events', 'Paid Teams', 'Paid Pax', 'Internal', 'External', 'Amount Collected (INR)'],
            rows: [
              ...deptSummaryRows.map((d, i) => [i + 1, d.dept, d.events, d.paidTeams, d.paidCount, d.internal, d.external, d.actualRevenue]),
              ['', 'GRAND TOTAL (Events)', allEventFinRows.length, finTotals.totalPaidTeams, finTotals.totalPaidPax, finTotals.totalInternal, finTotals.totalExternal, finTotals.totalEventRev],
              ['', 'External General Passes', '', finTotals.totalPkgCount, '', '', '', finTotals.totalPkgRev],
              ['', 'GRAND TOTAL (Events + Passes)', '', '', '', '', '', finTotals.grandTotal],
            ],
          },
          {
            sheetName: 'Event Wise',
            title: 'Event-wise Registration & Amount Collected',
            subtitle: `Filter Dept: ${deptFilter} | Total Event Collected: ₹${finTotals.totalEventRev.toLocaleString()}`,
            columns: ['#', 'Event', 'Department', 'Fee (INR)', 'Target Teams', 'Est Revenue (INR)', 'Paid Teams', 'Paid Pax', 'Internal', 'External', 'Amount Collected (INR)'],
            rows: [
              ...eventFinRows.map((r, i) => [i + 1, r.name, r.dept, r.fee, r.targetTeams, r.estRevenue, r.paidTeams, r.paidCount, r.internal, r.external, r.actualRevenue]),
              ['', 'TOTAL (Shown Rows)', '', '', '', '', eventFinRows.reduce((s, r) => s + r.paidTeams, 0), eventFinRows.reduce((s, r) => s + r.paidCount, 0), eventFinRows.reduce((s, r) => s + r.internal, 0), eventFinRows.reduce((s, r) => s + r.external, 0), eventFinRows.reduce((s, r) => s + r.actualRevenue, 0)],
            ],
          },
          {
            sheetName: 'Branch Wise',
            title: 'Branch-wise Students Registered (Internal vs External)',
            subtitle: `Unique Students: ${branchTotals.uniqueStudents} (${branchTotals.uniqueInt} Internal / ${branchTotals.uniqueExt} External) | Total Registrations (Pax): ${branchTotals.pax}`,
            columns: ['#', 'Branch', 'Unique Students', 'Total Registrations (Pax)', 'Teams', 'Internal (Unique)', 'External (Unique)', 'Internal (Pax)', 'External (Pax)'],
            rows: [
              ...branchSummaryRows.map((b, i) => [i + 1, b.branch, b.uniqueStudents, b.pax, b.teams, b.uniqueInt, b.uniqueExt, b.internal, b.external]),
              ['', 'ALL BRANCHES TOTAL', branchTotals.uniqueStudents, branchTotals.pax, '', branchTotals.uniqueInt, branchTotals.uniqueExt, branchTotals.internal, branchTotals.external],
            ],
          },
        ],
      });
    } else if (subTab === 'packages') {
      exportExcelSheet({
        title: 'STEPCONE 2027 - External Registration Details',
        subtitle: `${filteredExtRows.length} rows | Paid Revenue in View: ₹${filteredExtTotalAmt.toLocaleString()}`,
        columns: ['#', 'Name', 'Email', 'Mobile', 'College', 'Branch', 'Year', 'Gender', 'Package', 'Stepcone ID', 'Amount (₹)', 'Status', 'Txn ID', 'Events'],
        rows: filteredExtRows.map((r, i) => [
          i + 1, r.username || '-', r.email || '-', r.mobile || '-', r.college || '-', normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch),
          r.term || '-', r.gender || '-', r.package_label, r.stepcone_id || '-', r.is_paid ? r.paid_amount : 0,
          r.is_paid ? 'Paid' : (r.TransStatus || 'unpaid'), r.TransId || '-', r.event_names || '-',
        ]),
        sheetName: 'ExternalRegistrations',
        filename: 'Stepcone_External_Registrations.xlsx',
      });
    } else if (subTab === 'pending') {
      exportExcelSheet({
        title: 'STEPCONE 2027 - Pending Transactions',
        subtitle: `${filteredPending.length} pending/failed rows`,
        columns: ['#', 'Type', 'Event', 'Name', 'Email', 'Mobile', 'Txn ID', 'Amount', 'Status', 'Timestamp'],
        rows: filteredPending.map((r, i) => [i + 1, r.Type, r.Eventname, r.username, r.email, r.mobile, r.TransId, r.amount, r.TransStatus, r.live_timestamp || '-']),
        sheetName: 'Pending',
        filename: 'Stepcone_Pending_Payments.xlsx',
      });
    } else if (subTab === 'referrals') {
      exportExcelSheet({
        title: 'STEPCONE 2027 - Referrals List',
        subtitle: `${filteredRefRows.length} referral records`,
        columns: ['#', 'Student', 'College', 'Email', 'Mobile', 'Referred By', 'Code', 'Type', 'Paid', 'Signed Up'],
        rows: filteredRefRows.map((r, i) => [i + 1, r.name || '-', r.college || (r.affiliated === '1' ? 'GMRIT' : '-'), r.email, r.mobile || '-', r.member || r.code, r.code, r.affiliated === '1' ? 'GMRIT' : 'Other college', Number(r.paid) ? 'Yes' : 'No', r.created || '-']),
        sheetName: 'Referrals',
        filename: 'Stepcone_Referrals.xlsx',
      });
    } else if (subTab === 'nonreg') {
      exportExcelSheet({
        title: `STEPCONE 2027 - Non-Registered GMRIT Students (${nonRegEvent})`,
        subtitle: `${filteredNonReg.length} students`,
        columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Mobile', 'Email', 'Gender'],
        rows: filteredNonReg.map((r, i) => [i + 1, r.username, r.jntuno || '-', normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch), r.term, r.section || '-', r.mobile, r.email, r.gender || '-']),
        sheetName: 'NonRegistered',
        filename: `Stepcone_NonReg_${nonRegEvent}.xlsx`,
      });
    }
  };

  const exportCurrentPdf = async () => {
    if (subTab === 'financials') {
      await exportPrintablePdf({
        title: 'STEPCONE 2027 - Financial Summary',
        subtitle: `Event Revenue: ₹${finTotals.totalEventRev.toLocaleString()} (${finTotals.totalPaidTeams} teams / ${finTotals.totalPaidPax} pax) | General Passes: ₹${finTotals.totalPkgRev.toLocaleString()}`,
        metaLines: [`Grand Total Collected: ₹${finTotals.grandTotal.toLocaleString()} | Dept Filter: ${deptFilter}`],
        columns: ['#', 'Event', 'Dept', 'Fee', 'Teams', 'Pax', 'Int/Ext', 'Actual (₹)'],
        rows: eventFinRows.map((r, i) => [i + 1, r.name, r.dept, r.fee, r.paidTeams, r.paidCount, `${r.internal}/${r.external}`, r.actualRevenue]),
        onBusy: setBusyPdf,
      });
    } else if (subTab === 'packages') {
      await exportPrintablePdf({
        title: 'STEPCONE 2027 - External Registration Details',
        subtitle: `${filteredExtRows.length} external students | Paid total: ₹${filteredExtTotalAmt.toLocaleString()}`,
        metaLines: [`Filter: ${extTierFilter} | Branch: ${extBranchFilter}`],
        columns: ['#', 'Name', 'College', 'Mobile', 'Package', 'Stepcone ID', 'Amount', 'Status', 'Events'],
        rows: filteredExtRows.slice(0, 600).map((r, i) => [
          i + 1, r.username || '-', r.college || '-', r.mobile || '-', r.package_label,
          r.stepcone_id || '-', r.is_paid ? `₹${r.paid_amount}` : '₹0', r.is_paid ? 'Paid' : 'Unpaid', r.event_names || '-',
        ]),
        onBusy: setBusyPdf,
      });
    } else if (subTab === 'packages') {
      await exportPrintablePdf({
        title: 'STEPCONE 2027 - External Registration Details',
        subtitle: `${filteredExtRows.length} external students | Paid total: ₹${filteredExtTotalAmt.toLocaleString()}`,
        metaLines: [`Filter: ${extTierFilter} | Branch: ${extBranchFilter}`],
        columns: ['#', 'Name', 'College', 'Mobile', 'Package', 'Stepcone ID', 'Amount', 'Status', 'Events'],
        rows: filteredExtRows.slice(0, 600).map((r, i) => [
          i + 1, r.username || '-', r.college || '-', r.mobile || '-', r.package_label,
          r.stepcone_id || '-', r.is_paid ? `₹${r.paid_amount}` : '₹0', r.is_paid ? 'Paid' : 'Unpaid', r.event_names || '-',
        ]),
        onBusy: setBusyPdf,
      });
    } else if (subTab === 'nonreg') {
      await exportPrintablePdf({
        title: `Non-Registered GMRIT Students (${nonRegEvent})`,
        subtitle: `${filteredNonReg.length} students matching filters`,
        metaLines: [`Branch: ${nonRegBranch} | Year: ${nonRegTerm}`],
        columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Mobile', 'Email'],
        rows: filteredNonReg.slice(0, 600).map((r, i) => [i + 1, r.username, r.jntuno || '-', normalizeBranch(r.branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.branch), r.term, r.mobile, r.email]),
        onBusy: setBusyPdf,
      });
    }
  };

  const bulkSummaryLine = (() => {
    const pp = passPrices();
    const tiers = [...bulkTiers()].sort((a, b) => a.min - b.min);
    const passParts = tiers.map((t) => `${t.percent}% off (${t.min}+): ₹${Math.round((pp.passOnly * (100 - t.percent)) / 100)}`).join(' · ');
    const stayParts = tiers.map((t) => `${t.percent}% off (${t.min}+): ₹${Math.round((pp.withStay * (100 - t.percent)) / 100)}`).join(' · ');
    return { passParts, stayParts };
  })();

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
          <h1>Finance, Packages &amp; Pending Approvals</h1>
          <p className="ap-page-sub">Track actual vs estimated collections, department-wise registration counts, pending transactions, and clean up test data.</p>
        </div>
        <div className="cd-actions">
          {onEditEvent && (
            <button type="button" className="cd-btn cd-btn--ghost" onClick={() => onEditEvent('')}>
              Manage Events &amp; Fees →
            </button>
          )}
          <button
            type="button"
            className="cd-btn cd-btn--ghost"
            onClick={() => (
              subTab === 'packages' ? (loadFinancials(), loadExternalList())
                : subTab === 'pending' ? loadPending()
                  : subTab === 'referrals' ? loadReferrals()
                    : subTab === 'nonreg' ? loadNonReg(nonRegEvent)
                      : loadFinancials()
            )}
            disabled={loading || refLoading || extLoading}
          >
            {(loading || refLoading || extLoading) ? 'Loading...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="cd-btn cd-btn--green"
            disabled={busyCombinedExcel}
            onClick={exportRegVsNonRegExcel}
            title="Downloads 1 Excel file with separate Summary, Registered Students, and Not Registered Students sheets"
          >
            {busyCombinedExcel ? 'Exporting...' : 'Reg vs Not-Reg Excel'}
          </button>
          {(subTab === 'financials' || subTab === 'packages' || subTab === 'pending' || subTab === 'referrals' || subTab === 'nonreg') && (
            <button type="button" className="cd-btn cd-btn--ghost" onClick={exportCurrentExcel}>Excel (.xlsx)</button>
          )}
          {(subTab === 'financials' || subTab === 'packages' || subTab === 'nonreg') && (
            <button type="button" className="cd-btn" onClick={exportCurrentPdf}>PDF Report</button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="cd-kpis">
        <div className="cd-kpi">
          <p className="cd-kpi-label">Grand Total Collected</p>
          <p className="cd-kpi-val">₹{finTotals.grandTotal.toLocaleString()}</p>
          <p className="cd-kpi-sub">Events + General Packages</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Event Registrations</p>
          <p className="cd-kpi-val">₹{finTotals.totalEventRev.toLocaleString()}</p>
          <p className="cd-kpi-sub">{finTotals.totalPaidTeams} paid teams · {finTotals.totalPaidPax} pax ({finTotals.totalInternal} Int / {finTotals.totalExternal} Ext)</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">External General Passes</p>
          <p className="cd-kpi-val">₹{finTotals.totalPkgRev.toLocaleString()}</p>
          <p className="cd-kpi-sub">{finTotals.totalPkgCount} paid packages</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Pending Approvals</p>
          <p className="cd-kpi-val">{pendingCount}</p>
          <p className="cd-kpi-sub">Awaiting verification or cleanup</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="cd-tabs" role="tablist">
        <button type="button" className={`cd-tab ${subTab === 'financials' ? 'is-active' : ''}`} onClick={() => setSubTab('financials')}>
          Event Financials
        </button>
        <button type="button" className={`cd-tab ${subTab === 'packages' ? 'is-active' : ''}`} onClick={() => setSubTab('packages')}>
          External Packages
        </button>
        <button type="button" className={`cd-tab ${subTab === 'pending' ? 'is-active' : ''}`} onClick={() => setSubTab('pending')}>
          Pending Payments{pendingCount > 0 ? ` (${pendingCount})` : ''}
        </button>
        <button type="button" className={`cd-tab ${subTab === 'referrals' ? 'is-active' : ''}`} onClick={() => setSubTab('referrals')}>
          Referrals
        </button>
        <button type="button" className={`cd-tab ${subTab === 'nonreg' ? 'is-active' : ''}`} onClick={() => setSubTab('nonreg')}>
          Non-Registered GMRIT
        </button>
      </div>

      {/* 1. Event Financials + Department-wise Counts */}
      {subTab === 'financials' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="ap-split">
            <div className="cd-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ marginBottom: 4 }}>Department-wise Registration Counts</h2>
                {deptFilter !== 'ALL' && (
                  <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 10px', fontSize: '.78rem' }} onClick={() => setDeptFilter('ALL')}>
                    Show All Depts
                  </button>
                )}
              </div>
              <p className="cd-sub" style={{ marginTop: 0 }}>Click any department to filter the events table below.</p>
              <div className="cd-table-wrap">
                <table className="cd-table">
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Events</th>
                      <th>Paid Teams</th>
                      <th>Paid Pax</th>
                      <th>Int / Ext</th>
                      <th>Collected (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deptSummaryRows.length === 0 ? (
                      <tr><td colSpan={6} className="cd-empty">No event data loaded.</td></tr>
                    ) : (
                      deptSummaryRows.map((d) => {
                        const isActive = deptFilter === d.dept;
                        return (
                          <tr
                            key={d.dept}
                            onClick={() => setDeptFilter(isActive ? 'ALL' : d.dept)}
                            style={{ cursor: 'pointer', background: isActive ? 'var(--ap-accent-soft)' : undefined }}
                            title="Click to filter events by this department"
                          >
                            <td><strong>{d.dept}</strong></td>
                            <td>{d.events}</td>
                            <td><strong>{d.paidTeams}</strong></td>
                            <td>{d.paidCount}</td>
                            <td>{d.internal} / {d.external}</td>
                            <td><strong>₹{d.actualRevenue.toLocaleString()}</strong></td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {deptSummaryRows.length > 0 && (
                    <tfoot>
                      <tr>
                        <td><strong>All Departments</strong></td>
                        <td><strong>{allEventFinRows.length}</strong></td>
                        <td><strong>{finTotals.totalPaidTeams}</strong></td>
                        <td><strong>{finTotals.totalPaidPax}</strong></td>
                        <td><strong>{finTotals.totalInternal} / {finTotals.totalExternal}</strong></td>
                        <td><strong>₹{finTotals.totalEventRev.toLocaleString()}</strong></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            <div className="cd-card">
              <h2>Participants by Department</h2>
              <div className="ap-bars">
                {deptSummaryRows.map((d) => (
                  <div
                    key={d.dept}
                    className="ap-bar-row"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setDeptFilter(deptFilter === d.dept ? 'ALL' : d.dept)}
                  >
                    <div className="ap-bar-top">
                      <span><strong>{d.dept}</strong></span>
                      <span>{d.paidTeams} teams · {d.paidCount} pax</span>
                    </div>
                    <div className="ap-bar-track">
                      <div className="ap-bar-fill" style={{ width: `${d.paidCount > 0 ? Math.max(3, Math.round((d.paidCount / maxDeptPax) * 100)) : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Branch-wise Student Breakdown (Student's OWN Branch: Internal vs External) */}
          <div className="cd-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <div>
                <h2 style={{ marginBottom: 2 }}>Branch-wise Registered Students (Internal vs External)</h2>
                <p className="cd-sub" style={{ marginTop: 0 }}>
                  Grouped by the <strong>student&apos;s own branch</strong> — {branchTotals.uniqueStudents} unique students ({branchTotals.uniqueInt} Internal · {branchTotals.uniqueExt} External), {branchTotals.pax} total event registrations.
                </p>
              </div>
              <button
                type="button"
                className="cd-btn cd-btn--ghost"
                onClick={() => exportExcelSheet({
                  title: 'STEPCONE 2027 - Branch-wise Registered Students (Internal vs External)',
                  subtitle: `Unique: ${branchTotals.uniqueStudents} (${branchTotals.uniqueInt} Internal / ${branchTotals.uniqueExt} External) | Total Pax: ${branchTotals.pax}`,
                  columns: ['#', 'Branch', 'Unique Students', 'Total Pax', 'Teams', 'Internal (Unique)', 'External (Unique)', 'Internal (Pax)', 'External (Pax)'],
                  rows: [
                    ...branchSummaryRows.map((b, i) => [i + 1, b.branch, b.uniqueStudents, b.pax, b.teams, b.uniqueInt, b.uniqueExt, b.internal, b.external]),
                    ['', 'TOTAL', branchTotals.uniqueStudents, branchTotals.pax, '', branchTotals.uniqueInt, branchTotals.uniqueExt, branchTotals.internal, branchTotals.external],
                  ],
                  sheetName: 'Branch Wise',
                  filename: 'STEPCONE_2027_Branch_Wise_Students.xlsx',
                })}
              >
                Export Branch Excel
              </button>
            </div>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th>Unique Students</th>
                    <th>Total Pax</th>
                    <th>Teams</th>
                    <th>Internal (Students / Pax)</th>
                    <th>External (Students / Pax)</th>
                  </tr>
                </thead>
                <tbody>
                  {branchSummaryRows.length === 0 ? (
                    <tr><td colSpan={6} className="cd-empty">No paid registrations yet.</td></tr>
                  ) : (
                    branchSummaryRows.map((b) => (
                      <tr key={b.branch}>
                        <td><strong>{b.branch}</strong></td>
                        <td><strong>{b.uniqueStudents}</strong></td>
                        <td>{b.pax}</td>
                        <td>{b.teams}</td>
                        <td>{b.uniqueInt} / {b.internal}</td>
                        <td>{b.uniqueExt} / {b.external}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {branchSummaryRows.length > 0 && (
                  <tfoot>
                    <tr>
                      <td><strong>All Branches</strong></td>
                      <td><strong>{branchTotals.uniqueStudents}</strong></td>
                      <td><strong>{branchTotals.pax}</strong></td>
                      <td><strong>—</strong></td>
                      <td><strong>{branchTotals.uniqueInt} / {branchTotals.internal}</strong></td>
                      <td><strong>{branchTotals.uniqueExt} / {branchTotals.external}</strong></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <div className="cd-card">
            <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
              <input
                id="fin-search"
                name="finSearch"
                type="search"
                aria-label="Filter event financials"
                placeholder="Search event or department..."
                value={searchFin}
                onChange={(e) => setSearchFin(e.target.value)}
              />
              <select aria-label="Filter by department" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setEventNameFilter('ALL'); }}>
                <option value="ALL">All Departments ({allEventFinRows.length})</option>
                {deptSummaryRows.map((d) => (
                  <option key={d.dept} value={d.dept}>{d.dept} ({d.paidCount} pax)</option>
                ))}
              </select>
              <select aria-label="Filter by event" value={eventNameFilter} onChange={(e) => setEventNameFilter(e.target.value)}>
                <option value="ALL">All Events ({finEventOptions.length})</option>
                {finEventOptions.map((en) => (
                  <option key={en} value={en}>{en}</option>
                ))}
              </select>
              <select aria-label="Filter by registration activity" value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)}>
                <option value="ALL">All Events</option>
                <option value="ACTIVE">With Registrations</option>
                <option value="ZERO">Zero Registrations</option>
              </select>
              <select aria-label="Sort events" value={sortFin} onChange={(e) => setSortFin(e.target.value)}>
                <option value="revenue">Sort: Revenue (High → Low)</option>
                <option value="teams">Sort: Paid Teams (High → Low)</option>
                <option value="pax">Sort: Paid Pax (High → Low)</option>
                <option value="name">Sort: Event Name (A → Z)</option>
              </select>
              {hasFinFilters && (
                <button
                  type="button"
                  className="cd-btn cd-btn--ghost"
                  onClick={() => { setSearchFin(''); setDeptFilter('ALL'); setEventNameFilter('ALL'); setActivityFilter('ALL'); }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Event</th>
                    <th>Dept</th>
                    <th>Fee</th>
                    <th>Target Teams</th>
                    <th>Est Revenue</th>
                    <th>Paid Teams</th>
                    <th>Paid Pax</th>
                    <th>Int / Ext</th>
                    <th>Collected (₹)</th>
                    {onEditEvent && <th>Manage</th>}
                  </tr>
                </thead>
                <tbody>
                  {eventFinRows.length === 0 ? (
                    <tr><td colSpan={onEditEvent ? 11 : 10} className="cd-empty">No events match the current filters.</td></tr>
                  ) : (
                    eventFinRows.map((r, i) => (
                      <tr key={`${r.name}-${i}`}>
                        <td>{i + 1}</td>
                        <td className="cd-wrap"><strong>{r.name}</strong></td>
                        <td>{r.dept}</td>
                        <td>{r.fee > 0 ? `₹${r.fee}` : '—'}</td>
                        <td>{r.targetTeams}</td>
                        <td>₹{r.estRevenue.toLocaleString()}</td>
                        <td><strong>{r.paidTeams}</strong></td>
                        <td>{r.paidCount}</td>
                        <td>{r.internal} / {r.external}</td>
                        <td><strong>₹{r.actualRevenue.toLocaleString()}</strong></td>
                        {onEditEvent && (
                          <td className="cd-row-actions">
                            {!r.unlisted && <button type="button" onClick={() => onEditEvent(r.name)}>Edit Event</button>}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4}><strong>{hasFinFilters ? `Filtered Total (${eventFinRows.length} events)` : `Total (All ${eventFinRows.length} Events)`}</strong></td>
                    <td><strong>{filteredFinTotals.targetTeams}</strong></td>
                    <td><strong>₹{filteredFinTotals.estRevenue.toLocaleString()}</strong></td>
                    <td><strong>{filteredFinTotals.paidTeams}</strong></td>
                    <td><strong>{filteredFinTotals.paidCount}</strong></td>
                    <td><strong>{filteredFinTotals.internal} / {filteredFinTotals.external}</strong></td>
                    <td><strong>₹{filteredFinTotals.actualRevenue.toLocaleString()}</strong></td>
                    {onEditEvent && <td />}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. External Packages */}
      {subTab === 'packages' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="cd-card">
            <h2>External General Registration Tiers</h2>
            <p className="cd-sub" style={{ marginTop: 0 }}>
              Bulk discounts apply dynamically on standard passes — <strong>Pass only:</strong> {bulkSummaryLine.passParts} |{' '}
              <strong>With stay:</strong> {bulkSummaryLine.stayParts}. (Earlier ₹375 / ₹525 labels were 25% off the old ₹500 / ₹700 prices.)
            </p>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Package Tier</th>
                    <th>Paid Count</th>
                    <th>Total Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {pkgStats.length === 0 ? (
                    <tr><td colSpan={3} className="cd-empty">No external package payments recorded yet.</td></tr>
                  ) : (
                    pkgStats.map((p) => (
                      <tr
                        key={p.key || p.name}
                        style={{ cursor: 'pointer', background: extTierFilter === p.key ? 'var(--ap-accent-soft)' : undefined }}
                        onClick={() => setExtTierFilter(extTierFilter === p.key ? 'paid' : (p.key || 'paid'))}
                        title="Click to filter the details table below"
                      >
                        <td><strong>{p.name}</strong></td>
                        <td>{p.count}</td>
                        <td><strong>₹{Number(p.totalAmt || 0).toLocaleString()}</strong></td>
                      </tr>
                    ))
                  )}
                </tbody>
                {pkgStats.length > 0 && (
                  <tfoot>
                    <tr>
                      <td><strong>Total External General Passes</strong></td>
                      <td><strong>{finTotals.totalPkgCount}</strong></td>
                      <td><strong>₹{finTotals.totalPkgRev.toLocaleString()}</strong></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <div className="cd-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ marginBottom: 4 }}>External Registration Details ({filteredExtRows.length})</h2>
              <span className="cd-badge cd-badge--ok">
                Paid in view: ₹{filteredExtTotalAmt.toLocaleString()}
              </span>
            </div>
            <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
              <input
                type="search"
                aria-label="Search external registrations"
                placeholder="Search name, email, mobile, college, ID, Txn ID..."
                value={extSearch}
                onChange={(e) => setExtSearch(e.target.value)}
              />
              <select aria-label="Filter external by tier" value={extTierFilter} onChange={(e) => setExtTierFilter(e.target.value)}>
                <option value="paid">Paid Passes Only ({extRows.filter((r) => r.is_paid).length})</option>
                <option value="pass">Pass only</option>
                <option value="stay">Pass with stay</option>
                <option value="bulk_pass">Bulk pass only</option>
                <option value="bulk_stay">Bulk with stay</option>
                <option value="unpaid">Unpaid / No Pass ({extRows.filter((r) => !r.is_paid).length})</option>
                <option value="all">All External Sign-ups ({extRows.length})</option>
              </select>
              <select aria-label="Filter external by branch" value={extBranchFilter} onChange={(e) => setExtBranchFilter(e.target.value)}>
                <option value="ALL">All Branches</option>
                {extBranches.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              {(extSearch.trim() || extTierFilter !== 'paid' || extBranchFilter !== 'ALL') && (
                <button
                  type="button"
                  className="cd-btn cd-btn--ghost"
                  onClick={() => { setExtSearch(''); setExtTierFilter('paid'); setExtBranchFilter('ALL'); }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Student</th>
                    <th>College / Branch</th>
                    <th>Mobile</th>
                    <th>Package</th>
                    <th>Stepcone ID</th>
                    <th>Amount / Status</th>
                    <th>Txn ID</th>
                    <th>Events</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExtRows.length === 0 ? (
                    <tr><td colSpan={9} className="cd-empty">{extLoading ? 'Loading external registrations…' : 'No external registrations match your filters.'}</td></tr>
                  ) : (
                    filteredExtRows.map((r, i) => (
                      <tr key={r.id || `${r.email}-${i}`}>
                        <td>{i + 1}</td>
                        <td className="cd-wrap">
                          <strong>{r.username || '—'}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email || '—'}</div>
                        </td>
                        <td className="cd-wrap">
                          <div>{r.college || '—'}</div>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                            {[normalizeBranch(r.branch) === 'UNKNOWN' ? '' : normalizeBranch(r.branch), r.term ? `Yr ${r.term}` : '', r.gender].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {r.mobile ? <a className="ap-phone-link" href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : '—'}
                        </td>
                        <td>
                          <span className={`cd-badge ${r.is_paid ? 'cd-badge--ok' : 'cd-badge--pending'}`}>
                            {r.package_label}
                          </span>
                        </td>
                        <td><code>{r.stepcone_id || '—'}</code></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <strong>₹{r.is_paid ? Number(r.paid_amount || 0).toLocaleString() : '0'}</strong>
                          <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>
                            {r.is_paid ? 'Paid' : (r.TransStatus || 'unpaid')}
                          </div>
                        </td>
                        <td><code>{r.TransId || '—'}</code></td>
                        <td className="cd-wrap" style={{ maxWidth: 220 }}>
                          {Number(r.event_count || 0) > 0 ? (
                            <>
                              <strong>{r.event_count} event{Number(r.event_count) === 1 ? '' : 's'}</strong>
                              <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>{r.event_names}</div>
                            </>
                          ) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Pending Payments */}
      {subTab === 'pending' && (
        <div className="cd-card">
          <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
            <input
              id="pend-search"
              name="pendSearch"
              type="search"
              aria-label="Search pending transactions"
              placeholder="Search pending transaction ID, email, event..."
              value={searchPend}
              onChange={(e) => setSearchPend(e.target.value)}
            />
            <select aria-label="Filter pending by type" value={pendTypeFilter} onChange={(e) => setPendTypeFilter(e.target.value)}>
              <option value="ALL">All Types</option>
              <option value="Event">Event Registrations</option>
              <option value="Package">General Passes</option>
            </select>
            <select aria-label="Filter pending by event" value={pendEventFilter} onChange={(e) => setPendEventFilter(e.target.value)}>
              <option value="ALL">All Events / Passes</option>
              {pendEventOptions.map((en) => (
                <option key={en} value={en}>{en}</option>
              ))}
            </select>
            <select aria-label="Filter pending by status" value={pendStatusFilter} onChange={(e) => setPendStatusFilter(e.target.value)}>
              <option value="pending">Pending Only</option>
              <option value="failed">Failed Attempts Only</option>
              <option value="all">All (Pending + Failed)</option>
            </select>
            <button
              type="button"
              className="cd-btn cd-btn--green"
              disabled={syncingEb}
              onClick={() => syncWithEasebuzz('')}
              title="Checks every pending transaction directly with Easebuzz API and auto-approves confirmed paid ones"
            >
              {syncingEb ? 'Checking Easebuzz…' : 'Sync All with Easebuzz'}
            </button>
          </div>
          {syncSummary && (
            <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--ap-line)', background: 'var(--ap-accent-soft)', fontSize: '.86rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span>
                <strong>Easebuzz Sync:</strong> Checked <b>{syncSummary.checked}</b> · Approved <b>{syncSummary.approved}</b> · Failed <b>{syncSummary.failed}</b> · Still pending <b>{syncSummary.stillPending}</b>
                {syncSummary.errors > 0 ? ` · Lookup issues: ${syncSummary.errors}` : ''}
              </span>
              <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '3px 10px', fontSize: '.76rem' }} onClick={() => setSyncSummary(null)}>Dismiss</button>
            </div>
          )}
          <p className="cd-sub" style={{ marginTop: 0 }}>
            Showing <strong>{filteredPending.length}</strong> transaction{filteredPending.length === 1 ? '' : 's'}. Deleting a pending event removes the unpaid row; deleting a pending pass only clears its transaction fields and keeps the student account intact.
          </p>
          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Type</th>
                  <th>Event</th>
                  <th>User</th>
                  <th>Mobile</th>
                  <th>Txn ID</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPending.length === 0 ? (
                  <tr><td colSpan={9} className="cd-empty">No transactions match your filters right now.</td></tr>
                ) : (
                  filteredPending.map((r, i) => (
                    <tr key={`${r.TransId}-${i}`}>
                      <td>{i + 1}</td>
                      <td>{r.Type}</td>
                      <td className="cd-wrap">
                        <strong>{r.Eventname}</strong>
                        {(r.Teamname || Number(r.member_count || 0) > 1) && (
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                            {[r.Teamname, Number(r.member_count || 0) > 1 ? `${r.member_count} members` : ''].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="cd-wrap">
                        <strong>{r.username}</strong>
                        <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>
                          {r.email || '-'}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.mobile ? <a className="ap-phone-link" href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : '—'}
                      </td>
                      <td><code>{r.TransId}</code></td>
                      <td>₹{Number(r.amount || 0).toLocaleString()}</td>
                      <td><span className="cd-badge cd-badge--pending">{r.TransStatus}</span></td>
                      <td className="cd-row-actions" style={{ whiteSpace: 'nowrap' }}>
                        <button type="button" className="cd-btn cd-btn--ghost" style={{ padding: '4px 9px', fontSize: '.76rem' }} disabled={syncingEb} onClick={() => syncWithEasebuzz(r.TransId)} title="Check this transaction ID directly with Easebuzz">
                          Check
                        </button>
                        <button type="button" className="cd-yes" onClick={() => openApproveModal(r)}>
                          Verify &amp; Approve
                        </button>
                        <button type="button" className="cd-no" onClick={() => setDeletePendModal(r)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Referrals (Test Data Cleanup) */}
      {subTab === 'referrals' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="cd-kpis">
            <div className="cd-kpi">
              <p className="cd-kpi-label">Total Referrals</p>
              <p className="cd-kpi-val">{refTotals.total}</p>
              <p className="cd-kpi-sub">All recorded referral rows</p>
            </div>
            <div className="cd-kpi">
              <p className="cd-kpi-label">Other Colleges</p>
              <p className="cd-kpi-val">{refTotals.external}</p>
              <p className="cd-kpi-sub">External referred sign-ups</p>
            </div>
            <div className="cd-kpi">
              <p className="cd-kpi-label">GMRIT Students</p>
              <p className="cd-kpi-val">{refTotals.gmrit}</p>
              <p className="cd-kpi-sub">Internal referred sign-ups</p>
            </div>
            <div className="cd-kpi">
              <p className="cd-kpi-label">Paid Externals</p>
              <p className="cd-kpi-val">{refTotals.paid}</p>
              <p className="cd-kpi-sub">Referred externals with paid event</p>
            </div>
          </div>

          <div className="cd-card">
            <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
              <input
                type="search"
                aria-label="Search referrals"
                placeholder="Search name, email, mobile, college..."
                value={refSearch}
                onChange={(e) => setRefSearch(e.target.value)}
              />
              <select aria-label="Filter by council member" value={refMemberFilter} onChange={(e) => setRefMemberFilter(e.target.value)}>
                <option value="">All Council Members</option>
                {refMembers.map((m) => (
                  <option key={m.id} value={m.code}>{m.name} ({m.code})</option>
                ))}
              </select>
              <select aria-label="Filter by referral type" value={refTypeFilter} onChange={(e) => setRefTypeFilter(e.target.value)}>
                <option value="">All Students</option>
                <option value="external">Other Colleges</option>
                <option value="gmrit">GMRIT</option>
              </select>
              <select aria-label="Filter by payment status" value={refPaidFilter} onChange={(e) => setRefPaidFilter(e.target.value)}>
                <option value="ALL">All Payment States</option>
                <option value="PAID">Paid Only</option>
                <option value="UNPAID">Unpaid Only</option>
              </select>
              {(refMemberFilter || refTypeFilter || refPaidFilter !== 'ALL' || refSearch.trim()) && (
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => { setRefMemberFilter(''); setRefTypeFilter(''); setRefPaidFilter('ALL'); setRefSearch(''); }}>
                  Clear
                </button>
              )}
              {refSelectedIds.length > 0 && (
                <button
                  type="button"
                  className="cd-btn cd-btn--danger"
                  onClick={() => setRefDeleteModal({
                    ids: refSelectedIds,
                    label: `${refSelectedIds.length} selected referral record${refSelectedIds.length === 1 ? '' : 's'}`,
                  })}
                >
                  Delete Selected ({refSelectedIds.length})
                </button>
              )}
            </div>
            <p className="cd-sub" style={{ marginTop: 0 }}>
              Showing <strong>{filteredRefRows.length}</strong> referral record{filteredRefRows.length === 1 ? '' : 's'}. Select test entries and delete them cleanly — this only removes the referral row and never deletes any student login account.
            </p>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>
                      <input type="checkbox" aria-label="Select all visible referrals" checked={allRefVisibleSelected} onChange={toggleAllRefVisible} />
                    </th>
                    <th>#</th>
                    <th>Student</th>
                    <th>College</th>
                    <th>Email</th>
                    <th>Mobile</th>
                    <th>Referred By</th>
                    <th>Type</th>
                    <th>Paid</th>
                    <th>Signed Up</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRefRows.length === 0 ? (
                    <tr><td colSpan={11} className="cd-empty">{refLoading ? 'Loading referrals…' : 'No referrals found.'}</td></tr>
                  ) : (
                    filteredRefRows.map((r, i) => {
                      const rid = Number(r.id);
                      return (
                        <tr key={rid}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select referral ${r.email}`}
                              checked={refSelectedIds.includes(rid)}
                              onChange={() => toggleOneRef(rid)}
                            />
                          </td>
                          <td>{filteredRefRows.length - i}</td>
                          <td>{r.name || '—'}</td>
                          <td>{r.college || (r.affiliated === '1' ? 'GMRIT' : '—')}</td>
                          <td>{r.email}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {r.mobile ? <a className="ap-phone-link" href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : '—'}
                          </td>
                          <td>{r.member || r.code}</td>
                          <td>{r.affiliated === '1' ? 'GMRIT' : 'Other college'}</td>
                          <td>{Number(r.paid) ? 'Yes' : 'No'}</td>
                          <td>{when(r.created)}</td>
                          <td className="cd-row-actions">
                            <button
                              type="button"
                              className="cd-no"
                              onClick={() => setRefDeleteModal({ ids: [rid], label: `referral for ${r.name || r.email}` })}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. Non-Registered GMRIT */}
      {subTab === 'nonreg' && (
        <div>
          <div className="cd-card">
            <div className="cd-grid" style={{ alignItems: 'end' }}>
              <label htmlFor="nonreg-event">
                Target Scope
                <select id="nonreg-event" name="nonRegEvent" value={nonRegEvent} onChange={(e) => setNonRegEvent(e.target.value)}>
                  <option value="Global">Global (No paid event at all)</option>
                  {catalog.map((ev) => (
                    <option key={ev.name} value={ev.name}>Not registered in: {ev.name}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="nonreg-branch">
                Branch Filter
                <select id="nonreg-branch" name="nonRegBranch" value={nonRegBranch} onChange={(e) => setNonRegBranch(e.target.value)}>
                  <option value="ALL">All Branches</option>
                  {nonRegBranches.map((b) => (
                    <option key={b.branch} value={b.branch}>{b.branch} ({b.count})</option>
                  ))}
                </select>
              </label>
              <label htmlFor="nonreg-term">
                Year / Term
                <select id="nonreg-term" name="nonRegTerm" value={nonRegTerm} onChange={(e) => setNonRegTerm(e.target.value)}>
                  <option value="ALL">All Years</option>
                  {nonRegTerms.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="nonreg-gender">
                Gender
                <select id="nonreg-gender" name="nonRegGender" value={nonRegGender} onChange={(e) => setNonRegGender(e.target.value)}>
                  <option value="ALL">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label htmlFor="nonreg-search">
                Search Student
                <input
                  id="nonreg-search"
                  name="nonRegSearch"
                  type="search"
                  placeholder="Name, JNTU, mobile..."
                  value={nonRegSearch}
                  onChange={(e) => setNonRegSearch(e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="ap-split">
            <div className="cd-card">
              <h2>Unregistered Count by Branch</h2>
              <div className="ap-bars">
                {nonRegBranches.map((b) => (
                  <div key={b.branch} className="ap-bar-row">
                    <div className="ap-bar-top">
                      <span>{b.branch}</span>
                      <span>{b.count} students</span>
                    </div>
                    <div className="ap-bar-track">
                      <div className="ap-bar-fill ap-bar-fill--amber" style={{ width: `${Math.round((b.count / maxNonRegBranch) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="cd-card">
              <h2>Unregistered Students ({filteredNonReg.length})</h2>
              <p className="cd-sub">Showing up to first 150 rows in table; use Excel export for the full list.</p>
              <div className="cd-table-wrap" style={{ maxHeight: 380 }}>
                <table className="cd-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>JNTU</th>
                      <th>Branch / Yr</th>
                      <th>Mobile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNonReg.length === 0 ? (
                      <tr><td colSpan={4} className="cd-empty">No unregistered students match your filters.</td></tr>
                    ) : (
                      filteredNonReg.slice(0, 150).map((s, idx) => (
                        <tr key={`${s.email}-${idx}`}>
                          <td className="cd-wrap">
                            <strong>{s.username}</strong>
                            <div style={{ fontSize: '.74rem', color: 'var(--ap-text-2)' }}>{s.email}</div>
                          </td>
                          <td>{s.jntuno || '-'}</td>
                          <td>{normalizeBranch(s.branch) === 'UNKNOWN' ? '-' : normalizeBranch(s.branch)} / {s.term}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{s.mobile ? <a className="ap-phone-link" href={`tel:${String(s.mobile).replace(/\s+/g, '')}`}>{s.mobile}</a> : '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Styled Transaction Approval Modal */}
      {approveModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true">
          <div className="sc-modal">
            <h2>Confirm Payment Approval</h2>
            <p className="cd-sub">
              Mark transaction <code>{approveModal.TransId}</code> ({approveModal.Type} · ₹{Number(approveAmount || approveModal.amount || 0).toLocaleString()}) for{' '}
              <strong>{approveModal.username}</strong> as <strong>success</strong>?
            </p>
            {approveModal.Type === 'Package' && String(approveModal.Affiliated) === '0' && (() => {
              const stdVals = bulkOptionList.map((o) => o.value);
              const extraVal = approveAmount && !stdVals.includes(String(approveAmount)) ? String(approveAmount) : '';
              return (
                <label style={{ display: 'grid', gap: 6, marginTop: 12, fontSize: '.88rem', fontWeight: 600 }}>
                  Confirm General Pass Package Paid
                  <select value={approveAmount} onChange={(e) => setApproveAmount(e.target.value)}>
                    {extraVal && <option value={extraVal}>Recorded amount (₹{extraVal})</option>}
                    {bulkOptionList.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </label>
              );
            })()}
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setApproveModal(null)}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--green" disabled={approving} onClick={confirmApprovePending}>
                {approving ? 'Approving...' : 'Mark as Success'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Pending Payment Modal */}
      {deletePendModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true">
          <div className="sc-modal">
            <h2>Delete Pending Transaction?</h2>
            <p className="cd-sub">
              Remove unpaid transaction <code>{deletePendModal.TransId}</code> ({deletePendModal.Type} · ₹{Number(deletePendModal.amount || 0).toLocaleString()}) for{' '}
              <strong>{deletePendModal.username}</strong>?
            </p>
            <p className="cd-sub" style={{ fontSize: '.82rem' }}>
              {deletePendModal.Type === 'Package'
                ? 'For General Passes, this clears the pending payment attempt only — the student login account stays safe.'
                : 'Only unpaid / failed rows in events are deleted. Confirmed paid registrations are never touched.'}
            </p>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDeletePendModal(null)}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" disabled={deletingPend} onClick={confirmDeletePending}>
                {deletingPend ? 'Deleting...' : 'Delete Pending'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Referral Test Data Modal */}
      {refDeleteModal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true">
          <div className="sc-modal">
            <h2>Delete Referral Data?</h2>
            <p className="cd-sub">
              Permanently remove <strong>{refDeleteModal.label}</strong> from the referrals table? This cannot be undone (student accounts are never deleted).
            </p>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setRefDeleteModal(null)}>Cancel</button>
              <button type="button" className="cd-btn cd-btn--danger" disabled={refDeleting} onClick={confirmDeleteReferrals}>
                {refDeleting ? 'Deleting...' : 'Delete Referral(s)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
