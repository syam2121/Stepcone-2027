import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { exportExcelSheet, exportPrintablePdf } from '../../../utils/exportTools';
import { notify } from '../../../utils/notify';
import { loadEventsCatalog } from './eventsCatalog';
import { passPrices } from '../../../utils/passPrices.js';
import useLiveRefresh from '../../../utils/useLiveRefresh.js';

const normEventName = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

export default function AdminFinance({ onEditEvent }) {
  const [subTab, setSubTab] = useState('financials'); // financials | packages | pending | nonreg
  const [loading, setLoading] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  // Financials
  const [catalog, setCatalog] = useState([]);
  const [paidRows, setPaidRows] = useState([]);
  const [searchFin, setSearchFin] = useState('');

  // Packages
  const [pkgStats, setPkgStats] = useState([]);

  // Pending Transactions
  const [pendingRows, setPendingRows] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [includeFailed, setIncludeFailed] = useState(false);
  const [searchPend, setSearchPend] = useState('');
  const [approveModal, setApproveModal] = useState(null);
  const [approveAmount, setApproveAmount] = useState('');
  const [approving, setApproving] = useState(false);

  // Non-Registered
  const [nonRegEvent, setNonRegEvent] = useState('Global');
  const [nonRegStats, setNonRegStats] = useState([]);
  const [nonRegList, setNonRegList] = useState([]);
  const [nonRegBranch, setNonRegBranch] = useState('ALL');
  const [nonRegTerm, setNonRegTerm] = useState('ALL');
  const [nonRegSearch, setNonRegSearch] = useState('');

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
    if (subTab === 'pending') loadPending(includeFailed);
    if (subTab === 'nonreg') loadNonReg(nonRegEvent);
  }, [subTab, nonRegEvent, includeFailed, loadPending, loadNonReg]);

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

  const eventFinRows = useMemo(() => {
    const q = searchFin.trim().toLowerCase();
    return allEventFinRows.filter((r) => !q || `${r.name} ${r.dept}`.toLowerCase().includes(q));
  }, [allEventFinRows, searchFin]);

  // Top KPI totals always reflect ALL events (never distorted by table search filter)
  const finTotals = useMemo(() => {
    const totalEventRev = allEventFinRows.reduce((s, r) => s + r.actualRevenue, 0);
    const totalEstRev = allEventFinRows.reduce((s, r) => s + r.estRevenue, 0);
    const totalPaidTeams = allEventFinRows.reduce((s, r) => s + r.paidTeams, 0);
    const totalPaidPax = allEventFinRows.reduce((s, r) => s + r.paidCount, 0);
    const totalPkgRev = pkgStats.reduce((s, p) => s + Number(p.totalAmt || 0), 0);
    const totalPkgCount = pkgStats.reduce((s, p) => s + Number(p.count || 0), 0);
    return {
      totalEventRev,
      totalEstRev,
      totalPaidTeams,
      totalPaidPax,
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

  const filteredPending = useMemo(() => {
    const q = searchPend.trim().toLowerCase();
    return pendingRows.filter((r) => !q || Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q)));
  }, [pendingRows, searchPend]);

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

  // Non-Registered filters & branch summary
  const nonRegBranches = useMemo(() => {
    const map = new Map();
    nonRegStats.forEach((s) => {
      const b = s.branch || 'OTHER';
      map.set(b, (map.get(b) || 0) + Number(s.count || 0));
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

  const filteredNonReg = useMemo(() => {
    const q = nonRegSearch.trim().toLowerCase();
    return nonRegList.filter((r) => {
      if (nonRegBranch !== 'ALL' && String(r.branch || '').toUpperCase() !== nonRegBranch.toUpperCase()) return false;
      if (nonRegTerm !== 'ALL' && String(r.term || '') !== nonRegTerm) return false;
      if (!q) return true;
      return `${r.username} ${r.jntuno} ${r.email} ${r.mobile} ${r.branch}`.toLowerCase().includes(q);
    });
  }, [nonRegList, nonRegBranch, nonRegTerm, nonRegSearch]);

  const exportCurrentExcel = () => {
    if (subTab === 'financials') {
      exportExcelSheet({
        title: 'STEPCONE 2027 - Financial Revenue Summary',
        subtitle: `Grand Total Collected: ₹${finTotals.grandTotal.toLocaleString()} (Events: ₹${finTotals.totalEventRev.toLocaleString()} | Passes: ₹${finTotals.totalPkgRev.toLocaleString()})`,
        columns: ['#', 'Event', 'Dept', 'Fee (₹)', 'Target Teams', 'Est Revenue', 'Paid Teams', 'Paid Pax', 'Internal', 'External', 'Actual Collected (₹)'],
        rows: eventFinRows.map((r, i) => [i + 1, r.name, r.dept, r.fee, r.targetTeams, r.estRevenue, r.paidTeams, r.paidCount, r.internal, r.external, r.actualRevenue]),
        sheetName: 'Financials',
        filename: 'Stepcone_Financial_Summary.xlsx',
      });
    } else if (subTab === 'pending') {
      exportExcelSheet({
        title: 'STEPCONE 2027 - Pending Transactions',
        subtitle: `${filteredPending.length} pending rows`,
        columns: ['#', 'Type', 'Event', 'Name', 'Email', 'Mobile', 'Txn ID', 'Amount', 'Status', 'Timestamp'],
        rows: filteredPending.map((r, i) => [i + 1, r.Type, r.Eventname, r.username, r.email, r.mobile, r.TransId, r.amount, r.TransStatus, r.live_timestamp || '-']),
        sheetName: 'Pending',
        filename: 'Stepcone_Pending_Payments.xlsx',
      });
    } else if (subTab === 'nonreg') {
      exportExcelSheet({
        title: `STEPCONE 2027 - Non-Registered GMRIT Students (${nonRegEvent})`,
        subtitle: `${filteredNonReg.length} students`,
        columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Mobile', 'Email', 'Gender'],
        rows: filteredNonReg.map((r, i) => [i + 1, r.username, r.jntuno || '-', r.branch, r.term, r.section || '-', r.mobile, r.email, r.gender || '-']),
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
        metaLines: [`Grand Total Collected: ₹${finTotals.grandTotal.toLocaleString()}`],
        columns: ['#', 'Event', 'Dept', 'Fee', 'Teams', 'Pax', 'Actual (₹)'],
        rows: eventFinRows.map((r, i) => [i + 1, r.name, r.dept, r.fee, r.paidTeams, r.paidCount, r.actualRevenue]),
        onBusy: setBusyPdf,
      });
    } else if (subTab === 'nonreg') {
      await exportPrintablePdf({
        title: `Non-Registered GMRIT Students (${nonRegEvent})`,
        subtitle: `${filteredNonReg.length} students matching filters`,
        metaLines: [`Branch: ${nonRegBranch} | Year: ${nonRegTerm}`],
        columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Mobile', 'Email'],
        rows: filteredNonReg.slice(0, 600).map((r, i) => [i + 1, r.username, r.jntuno || '-', r.branch, r.term, r.mobile, r.email]),
        onBusy: setBusyPdf,
      });
    }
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
          <h1>Finance, Packages & Pending Approvals</h1>
          <p className="ap-page-sub">Track actual vs estimated collections, approve pending transactions, and audit unregistered students.</p>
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
            onClick={() => (subTab === 'pending' ? loadPending() : subTab === 'nonreg' ? loadNonReg(nonRegEvent) : loadFinancials())}
            disabled={loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          {(subTab === 'financials' || subTab === 'pending' || subTab === 'nonreg') && (
            <button type="button" className="cd-btn cd-btn--ghost" onClick={exportCurrentExcel}>Excel (.xlsx)</button>
          )}
          {(subTab === 'financials' || subTab === 'nonreg') && (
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
          <p className="cd-kpi-sub">{finTotals.totalPaidTeams} paid teams · {finTotals.totalPaidPax} participants</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">External General Passes</p>
          <p className="cd-kpi-val">₹{finTotals.totalPkgRev.toLocaleString()}</p>
          <p className="cd-kpi-sub">{finTotals.totalPkgCount} paid packages</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Pending Approvals</p>
          <p className="cd-kpi-val">{pendingCount}</p>
          <p className="cd-kpi-sub">Awaiting manual verification</p>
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
          Pending Payments
        </button>
        <button type="button" className={`cd-tab ${subTab === 'nonreg' ? 'is-active' : ''}`} onClick={() => setSubTab('nonreg')}>
          Non-Registered GMRIT
        </button>
      </div>

      {/* 1. Event Financials */}
      {subTab === 'financials' && (
        <div className="cd-card">
          <div className="cd-toolbar">
            <input
              id="fin-search"
              name="finSearch"
              type="search"
              aria-label="Filter event financials"
              placeholder="Filter event or department..."
              value={searchFin}
              onChange={(e) => setSearchFin(e.target.value)}
            />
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
                {eventFinRows.map((r, i) => (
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
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}><strong>{searchFin.trim() ? 'Filtered Total' : 'Total (All Events)'}</strong></td>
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
      )}

      {/* 2. External Packages */}
      {subTab === 'packages' && (
        <div className="cd-card">
          <h2>External General Registration Tiers</h2>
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
                    <tr key={p.name}>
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
      )}

      {/* 3. Pending Payments */}
      {subTab === 'pending' && (
        <div className="cd-card">
          <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 12 }}>
            <input
              id="pend-search"
              name="pendSearch"
              type="search"
              aria-label="Search pending transactions"
              placeholder="Search pending transaction ID, email, event..."
              value={searchPend}
              onChange={(e) => setSearchPend(e.target.value)}
            />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '.85rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeFailed}
                onChange={(e) => setIncludeFailed(e.target.checked)}
              />
              Include failed attempts
            </label>
          </div>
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
                  <tr><td colSpan={9} className="cd-empty">No pending or initiated transactions right now.</td></tr>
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
                      <td className="cd-row-actions">
                        <button type="button" className="cd-yes" onClick={() => openApproveModal(r)}>
                          Verify & Approve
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

      {/* 4. Non-Registered GMRIT */}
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
                          <td>{s.branch} / {s.term}</td>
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
              const pp = passPrices();
              const stdVals = [pp.passOnly, pp.withStay, pp.bulkPassOnly, pp.bulkWithStay].map(String);
              const extraVal = approveAmount && !stdVals.includes(String(approveAmount)) ? String(approveAmount) : '';
              return (
                <label style={{ display: 'grid', gap: 6, marginTop: 12, fontSize: '.88rem', fontWeight: 600 }}>
                  Confirm General Pass Package Paid
                  <select value={approveAmount} onChange={(e) => setApproveAmount(e.target.value)}>
                    {extraVal && <option value={extraVal}>Recorded amount (₹{extraVal})</option>}
                    <option value={String(pp.passOnly)}>Pass only (₹{pp.passOnly})</option>
                    <option value={String(pp.withStay)}>Pass with stay (₹{pp.withStay})</option>
                    <option value={String(pp.bulkPassOnly)}>Bulk pass only (₹{pp.bulkPassOnly})</option>
                    <option value={String(pp.bulkWithStay)}>Bulk with stay (₹{pp.bulkWithStay})</option>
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
    </div>
  );
}
