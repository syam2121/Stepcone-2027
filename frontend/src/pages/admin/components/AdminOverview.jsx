import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { exportExcelSheet, exportPrintablePdf } from '../../../utils/exportTools';
import { notify } from '../../../utils/notify';
import { loadEventsCatalog, normalizeBranch, groupBranchForStats } from './eventsCatalog';
import { bulkTiers, passPrices } from '../../../utils/passPrices.js';
import useLiveRefresh from '../../../utils/useLiveRefresh.js';

export default function AdminOverview({ onInspectRegistrations, onEditEvent }) {
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('departments');
  const [search, setSearch] = useState('');
  const [ovDept, setOvDept] = useState('ALL');
  const [ovCat, setOvCat] = useState('ALL');
  const [ovEvent, setOvEvent] = useState('ALL');
  const [ovActivity, setOvActivity] = useState('ALL'); // ALL | ACTIVE | ZERO
  const [eventsSummary, setEventsSummary] = useState([]);
  const [deptSummary, setDeptSummary] = useState({ departments: [], by_event: [] });
  const [centralSummary, setCentralSummary] = useState({ central_events: [], general_registration: {} });
  const [pkgStats, setPkgStats] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [busyPdf, setBusyPdf] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, depRes, cenRes, pkgRes, catRes] = await Promise.allSettled([
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=events_summary`),
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=department_summary`),
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=central_summary`),
        axios.get(`${BASE}stepcone_backend/sc_treasurer_package_stats.php`),
        loadEventsCatalog(),
      ]);
      if (evRes.status === 'fulfilled' && evRes.value.data?.ok) {
        setEventsSummary(evRes.value.data.events || []);
      }
      if (depRes.status === 'fulfilled' && depRes.value.data?.ok) {
        setDeptSummary({
          departments: depRes.value.data.departments || [],
          by_event: depRes.value.data.by_event || [],
        });
      }
      if (cenRes.status === 'fulfilled' && cenRes.value.data?.ok) {
        setCentralSummary({
          central_events: cenRes.value.data.central_events || [],
          general_registration: cenRes.value.data.general_registration || {},
        });
      }
      if (pkgRes.status === 'fulfilled' && pkgRes.value.data?.status === 'success') {
        setPkgStats(pkgRes.value.data.data || []);
      }
      if (catRes.status === 'fulfilled') {
        setCatalog(catRes.value.flatEvents || []);
      }
    } catch {
      notify('Could not load overview analytics.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);
  useLiveRefresh(loadAll);   // new payments show up without pressing Refresh

  const metrics = useMemo(() => {
    const totalPaidParticipants = eventsSummary.reduce((s, r) => s + Number(r.paid || 0), 0);
    const totalPaidTeams = eventsSummary.reduce((s, r) => s + Number(r.paid_teams || 0), 0);
    const totalInternal = eventsSummary.reduce((s, r) => s + Number(r.paid_internal || 0), 0);
    const totalExternal = eventsSummary.reduce((s, r) => s + Number(r.paid_external || 0), 0);
    const pkgRevenue = pkgStats.reduce((s, p) => s + Number(p.totalAmt || 0), 0);
    const pkgCount = pkgStats.reduce((s, p) => s + Number(p.count || 0), 0);
    const bulkPkgRevenue = pkgStats
      .filter((p) => p.key === 'bulk_pass' || p.key === 'bulk_stay')
      .reduce((s, p) => s + Number(p.totalAmt || 0), 0);
    const bulkPkgCount = pkgStats
      .filter((p) => p.key === 'bulk_pass' || p.key === 'bulk_stay')
      .reduce((s, p) => s + Number(p.count || 0), 0);
    const activeEvents = eventsSummary.filter((e) => Number(e.participants || 0) > 0).length;
    return {
      totalPaidParticipants,
      totalPaidTeams,
      totalInternal,
      totalExternal,
      pkgRevenue,
      pkgCount,
      bulkPkgRevenue,
      bulkPkgCount,
      activeEvents,
      catalogCount: catalog.length,
    };
  }, [eventsSummary, pkgStats, catalog]);

  const mergedEvents = useMemo(() => {
    const map = new Map();
    catalog.forEach((ev) => {
      map.set(ev.name, {
        name: ev.name,
        dept: ev.dept || '-',
        eventType: ev.eventType || '-',
        fee: ev.registrationFee ?? '-',
        participants: 0,
        teams: 0,
        paid: 0,
        paid_teams: 0,
        paid_internal: 0,
        paid_external: 0,
      });
    });
    eventsSummary.forEach((row) => {
      const prev = map.get(row.name) || {
        name: row.name,
        dept: '-',
        eventType: '-',
        fee: '-',
      };
      map.set(row.name, {
        ...prev,
        participants: Number(row.participants || 0),
        teams: Number(row.teams || 0),
        paid: Number(row.paid || 0),
        paid_teams: Number(row.paid_teams || 0),
        paid_internal: Number(row.paid_internal || 0),
        paid_external: Number(row.paid_external || 0),
      });
    });
    const allList = Array.from(map.values()).sort((a, b) => b.paid - a.paid || a.name.localeCompare(b.name));
    const q = search.trim().toLowerCase();
    return allList.filter((r) => {
      if (ovDept !== 'ALL' && String(r.dept || '-') !== ovDept) return false;
      if (ovCat !== 'ALL' && String(r.eventType || '-').toLowerCase() !== ovCat.toLowerCase()) return false;
      if (ovEvent !== 'ALL' && r.name !== ovEvent) return false;
      if (ovActivity === 'ACTIVE' && r.paid <= 0 && r.paid_teams <= 0) return false;
      if (ovActivity === 'ZERO' && (r.paid > 0 || r.paid_teams > 0)) return false;
      if (q && !`${r.name} ${r.dept} ${r.eventType}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, eventsSummary, search, ovDept, ovCat, ovEvent, ovActivity]);

  const ovDepts = useMemo(() => [...new Set(catalog.map((e) => e.dept).filter(Boolean))].sort(), [catalog]);
  const ovCats = useMemo(() => [...new Set(catalog.map((e) => String(e.eventType || '').toLowerCase()).filter(Boolean))].sort(), [catalog]);
  const ovEventOpts = useMemo(
    () => catalog
      .filter((e) => (ovDept === 'ALL' || e.dept === ovDept) && (ovCat === 'ALL' || String(e.eventType || '').toLowerCase() === ovCat))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b)),
    [catalog, ovDept, ovCat]
  );
  const hasOvFilters = Boolean(search.trim() || ovDept !== 'ALL' || ovCat !== 'ALL' || ovEvent !== 'ALL' || ovActivity !== 'ALL');

  const normalizedDepartments = useMemo(() => {
    const map = new Map();
    (deptSummary.departments || []).forEach((d) => {
      const br = groupBranchForStats(d.branch);
      const cur = map.get(br) || { branch: br, participants: 0, teams: 0, internal: 0, external: 0 };
      cur.participants += Number(d.participants || 0);
      cur.teams += Number(d.teams || 0);
      cur.internal += Number(d.internal || 0);
      cur.external += Number(d.external || 0);
      map.set(br, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.participants - a.participants || a.branch.localeCompare(b.branch));
  }, [deptSummary]);

  const maxDeptCount = useMemo(
    () => Math.max(1, ...normalizedDepartments.map((d) => Number(d.participants || 0))),
    [normalizedDepartments]
  );

  const exportOverviewExcel = () => {
    const rows = mergedEvents.map((e, i) => [
      i + 1, e.name, e.dept, e.eventType, e.paid, e.paid_teams, e.paid_internal, e.paid_external, e.participants,
    ]);
    exportExcelSheet({
      title: 'STEPCONE 2027 - Event Analytics Summary',
      subtitle: `Generated ${new Date().toLocaleString()}`,
      columns: ['#', 'Event', 'Department', 'Category', 'Paid Participants', 'Paid Teams', 'Internal', 'External', 'Total Attempts'],
      rows,
      sheetName: 'Overview',
      filename: 'Stepcone_Admin_Overview.xlsx',
    });
  };

  const exportOverviewPdf = async () => {
    await exportPrintablePdf({
      title: 'STEPCONE 2027 - Event Analytics Summary',
      subtitle: `Paid Participants: ${metrics.totalPaidParticipants} | Paid Teams: ${metrics.totalPaidTeams}`,
      metaLines: [`Internal: ${metrics.totalInternal} | External: ${metrics.totalExternal}`, `Catalog Events: ${metrics.catalogCount}`],
      columns: ['#', 'Event', 'Dept', 'Paid', 'Teams', 'Internal', 'External'],
      rows: mergedEvents.map((e, i) => [i + 1, e.name, e.dept, e.paid, e.paid_teams, e.paid_internal, e.paid_external]),
      onBusy: setBusyPdf,
    });
  };

  const gen = centralSummary.general_registration || {};

  return (
    <div>
      {busyPdf && (
        <div className="sc-pdf-loader-bg" role="status" aria-live="polite">
          <div className="sc-pdf-loader-card">
            <div className="sc-ring-3d" />
            <strong>Generating PDF Report...</strong>
          </div>
        </div>
      )}

      <div className="ap-page-head">
        <div>
          <h1>Overview & Live Analytics</h1>
          <p className="ap-page-sub">Central, department, and event-level participation metrics synced with the live database.</p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={loadAll} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh Stats'}
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" onClick={exportOverviewExcel}>
            Export Excel
          </button>
          <button type="button" className="cd-btn" onClick={exportOverviewPdf}>
            Export PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="cd-kpis">
        <div className="cd-kpi">
          <p className="cd-kpi-label">Paid Event Registrations</p>
          <p className="cd-kpi-val">{metrics.totalPaidParticipants}</p>
          <p className="cd-kpi-sub">{metrics.totalPaidTeams} confirmed teams</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Internal vs External</p>
          <p className="cd-kpi-val">{metrics.totalInternal} / {metrics.totalExternal}</p>
          <p className="cd-kpi-sub">GMRIT / External participants</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">General Pass Collections</p>
          <p className="cd-kpi-val">₹{metrics.pkgRevenue.toLocaleString()}</p>
          <p className="cd-kpi-sub">{metrics.pkgCount || gen.total_paid || 0} paid general passes</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Active Events</p>
          <p className="cd-kpi-val">{metrics.activeEvents} / {metrics.catalogCount}</p>
          <p className="cd-kpi-sub">Events with live entries</p>
        </div>
      </div>

      {/* Breakdown Tabs */}
      <div className="cd-tabs" role="tablist">
        <button type="button" className={`cd-tab ${tab === 'departments' ? 'is-active' : ''}`} onClick={() => setTab('departments')}>
          Department Wise ({normalizedDepartments.length})
        </button>
        <button type="button" className={`cd-tab ${tab === 'events' ? 'is-active' : ''}`} onClick={() => setTab('events')}>
          Event Wise ({mergedEvents.length})
        </button>
        <button type="button" className={`cd-tab ${tab === 'central' ? 'is-active' : ''}`} onClick={() => setTab('central')}>
          Central & General Packages
        </button>
      </div>

      {tab === 'departments' && (
        <div className="ap-split">
          <div className="cd-card">
            <h2>Participation by Branch</h2>
            <div className="ap-bars">
              {normalizedDepartments.length === 0 ? (
                <p className="cd-sub">No paid event registrations recorded yet.</p>
              ) : (
                normalizedDepartments.map((d) => {
                  const pct = Math.round((Number(d.participants || 0) / maxDeptCount) * 100);
                  return (
                    <div key={d.branch} className="ap-bar-row">
                      <div className="ap-bar-top">
                        <span>{d.branch}</span>
                        <span>{d.participants} pax ({d.teams} teams)</span>
                      </div>
                      <div className="ap-bar-track">
                        <div className="ap-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="cd-card">
            <h2>Department Breakdown Table</h2>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th>Participants</th>
                    <th>Teams</th>
                    <th>Internal</th>
                    <th>External</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {normalizedDepartments.length === 0 ? (
                    <tr><td colSpan={6} className="cd-empty">No paid department registrations yet.</td></tr>
                  ) : (
                    normalizedDepartments.map((d) => (
                      <tr key={d.branch}>
                        <td><strong>{d.branch}</strong></td>
                        <td>{d.participants}</td>
                        <td>{d.teams}</td>
                        <td>{d.internal}</td>
                        <td>{d.external}</td>
                        <td className="cd-row-actions">
                          <button type="button" onClick={() => onInspectRegistrations({ dataset: 'allevents', branch: d.branch })}>
                            View Rows
                          </button>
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

      {tab === 'events' && (
        <div className="cd-card">
          <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
            <select aria-label="Filter by department" value={ovDept} onChange={(e) => { setOvDept(e.target.value); setOvEvent('ALL'); }}>
              <option value="ALL">All Departments</option>
              {ovDepts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="Filter by category" value={ovCat} onChange={(e) => { setOvCat(e.target.value); setOvEvent('ALL'); }}>
              <option value="ALL">All Categories</option>
              {ovCats.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>
            <select aria-label="Filter by event" value={ovEvent} onChange={(e) => setOvEvent(e.target.value)}>
              <option value="ALL">All Events ({ovEventOpts.length})</option>
              {ovEventOpts.map((en) => <option key={en} value={en}>{en}</option>)}
            </select>
            <select aria-label="Filter by registration activity" value={ovActivity} onChange={(e) => setOvActivity(e.target.value)}>
              <option value="ALL">All Activity</option>
              <option value="ACTIVE">With Registrations (&gt;0)</option>
              <option value="ZERO">Zero Registrations (0)</option>
            </select>
            <input
              id="ov-event-search"
              name="ovEventSearch"
              type="search"
              aria-label="Filter events"
              placeholder="Filter events by name, department, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {hasOvFilters && (
              <button
                type="button"
                className="cd-btn cd-btn--ghost"
                onClick={() => { setOvDept('ALL'); setOvCat('ALL'); setOvEvent('ALL'); setOvActivity('ALL'); setSearch(''); }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Event Name</th>
                  <th>Dept</th>
                  <th>Category</th>
                  <th>Fee (₹)</th>
                  <th>Paid Pax</th>
                  <th>Paid Teams</th>
                  <th>Int / Ext</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {mergedEvents.length === 0 ? (
                  <tr><td colSpan={9} className="cd-empty">No events match your filter.</td></tr>
                ) : (
                  mergedEvents.map((e, i) => (
                    <tr key={e.name}>
                      <td>{i + 1}</td>
                      <td className="cd-wrap"><strong>{e.name}</strong></td>
                      <td>{e.dept}</td>
                      <td><span className="cd-badge">{e.eventType}</span></td>
                      <td>₹{e.fee}</td>
                      <td><strong>{e.paid}</strong></td>
                      <td>{e.paid_teams}</td>
                      <td>{e.paid_internal} / {e.paid_external}</td>
                      <td className="cd-row-actions" style={{ whiteSpace: 'nowrap' }}>
                        <button type="button" onClick={() => onInspectRegistrations({ dataset: 'event', eventName: e.name })}>
                          Registrations
                        </button>
                        {onEditEvent && (
                          <button type="button" onClick={() => onEditEvent(e.name)}>
                            Edit Event
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'central' && (
        <div className="ap-split">
          <div className="cd-card">
            <h2>General Registration Packages (External)</h2>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Package</th>
                    <th>Students</th>
                    <th>Collected</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>All Paid General Passes</strong></td>
                    <td>{metrics.pkgCount || gen.total_paid || 0}</td>
                    <td><strong>₹{metrics.pkgRevenue.toLocaleString()}</strong></td>
                    <td className="cd-row-actions">
                      <button type="button" onClick={() => onInspectRegistrations({ dataset: 'External' })}>List</button>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Pass with stay (₹{passPrices().withStay})</strong></td>
                    <td>{gen.package_700 ?? 0}</td>
                    <td>₹{(pkgStats.find((p) => p.key === 'stay')?.totalAmt || 0).toLocaleString()}</td>
                    <td className="cd-row-actions">
                      <button type="button" onClick={() => onInspectRegistrations({ dataset: 'six' })}>List</button>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Pass only (₹{passPrices().passOnly})</strong></td>
                    <td>{gen.package_500 ?? 0}</td>
                    <td>₹{(pkgStats.find((p) => p.key === 'pass')?.totalAmt || 0).toLocaleString()}</td>
                    <td className="cd-row-actions">
                      <button type="button" onClick={() => onInspectRegistrations({ dataset: 'four' })}>List</button>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Bulk pass students ({(() => {
                      const pp = passPrices();
                      const tiers = [...bulkTiers()].sort((a, b) => a.min - b.min);
                      const p15 = tiers.map((t) => `₹${Math.round(pp.passOnly * (100 - t.percent) / 100)}`).join('/');
                      const s15 = tiers.map((t) => `₹${Math.round(pp.withStay * (100 - t.percent) / 100)}`).join('/');
                      return `Pass ${p15} · Stay ${s15}`;
                    })()})</strong></td>
                    <td>{metrics.bulkPkgCount || gen.package_bulk || 0}</td>
                    <td>₹{metrics.bulkPkgRevenue.toLocaleString()}</td>
                    <td className="cd-row-actions">
                      <button type="button" onClick={() => onInspectRegistrations({ dataset: 'bulk_students' })}>List</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="cd-card">
            <h2>Central / Flagship Event Totals</h2>
            <div className="cd-table-wrap">
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>Central Event</th>
                    <th>Participants</th>
                    <th>Teams</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(centralSummary.central_events || []).length === 0 ? (
                    <tr><td colSpan={4} className="cd-empty">No central event entries yet.</td></tr>
                  ) : (
                    centralSummary.central_events.map((ce) => (
                      <tr key={ce.name}>
                        <td className="cd-wrap"><strong>{ce.name}</strong></td>
                        <td>{ce.participants}</td>
                        <td>{ce.teams}</td>
                        <td className="cd-row-actions">
                          <button type="button" onClick={() => onInspectRegistrations({ dataset: 'event', eventName: ce.name })}>
                            Inspect
                          </button>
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
    </div>
  );
}
