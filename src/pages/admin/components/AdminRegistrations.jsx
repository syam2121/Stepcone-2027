import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { exportExcelSheet, exportPrintablePdf } from '../../../utils/exportTools';
import { notify } from '../../../utils/notify';
import { BRANCH_OPTIONS, loadEventsCatalog } from './eventsCatalog';

const DATASETS = [
  { id: 'allevents', label: 'All Paid Event Registrations', kind: 'event' },
  { id: 'event', label: 'Specific Event', kind: 'event' },
  { id: 'Internal', label: 'Internal Students (GMRIT)', kind: 'student' },
  { id: 'External', label: 'External Students (All)', kind: 'student' },
  { id: 'six', label: 'External — ₹700 Package', kind: 'student' },
  { id: 'four', label: 'External — ₹500 Package', kind: 'student' },
  { id: 'bulk_students', label: 'External — Bulk Package', kind: 'student' },
  { id: 'bulk_reg', label: 'Bulk College Referrals', kind: 'bulk' },
];

const randomPwd = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

export default function AdminRegistrations({ preset }) {
  const [dataset, setDataset] = useState(preset?.dataset || 'allevents');
  const [selectedEvent, setSelectedEvent] = useState(preset?.eventName || '');
  const [branch, setBranch] = useState(preset?.branch || 'ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [affiliationFilter, setAffiliationFilter] = useState('ALL'); // ALL | 1 | 0
  const [attendedFilter, setAttendedFilter] = useState('ALL'); // ALL | YES | NO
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

  // Styled password reset modal (replaces browser prompt/confirm)
  const [pwdModal, setPwdModal] = useState(null); // { email, name, password, notify, saving, result }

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

  const fetchData = useCallback(async () => {
    if (dataset === 'event' && !selectedEvent) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError('');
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
      }
      setRows(data);
      setPage(1);
    } catch {
      setError('Failed to fetch records from backend.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [dataset, selectedEvent, currentKind, branch]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const deptEventNames = useMemo(() => {
    if (deptFilter === 'ALL') return null;
    return new Set(catalog.flatEvents.filter((e) => e.dept === deptFilter).map((e) => e.name));
  }, [catalog.flatEvents, deptFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (currentKind === 'event') {
        if (deptEventNames && !deptEventNames.has(r.Eventname)) return false;
        if (branch !== 'ALL' && String(r.Branch || r.branch || '').trim().toUpperCase() !== branch) return false;
        if (affiliationFilter !== 'ALL' && String(r.Affiliated ?? '') !== affiliationFilter) return false;
        if (attendedFilter === 'YES' && !Number(r.attended || 0)) return false;
        if (attendedFilter === 'NO' && Number(r.attended || 0)) return false;
      } else if (currentKind === 'student') {
        if (branch !== 'ALL' && String(r.branch || '').trim().toUpperCase() !== branch) return false;
      }
      if (!q) return true;
      return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
    });
  }, [rows, currentKind, deptEventNames, branch, affiliationFilter, attendedFilter, search]);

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

  const buildExportShape = () => {
    if (currentKind === 'event') {
      const cols = ['#', 'Event', 'Name', 'Email', 'Mobile', 'Branch', 'Year', 'Type', 'Team Name', 'Team ID', 'Amount', 'Trans ID', 'Attended'];
      const out = filtered.map((r, i) => [
        i + 1,
        r.Eventname,
        r.name,
        r.email,
        r.mobile,
        r.Branch || r.branch || '-',
        r.Term || r.term || '-',
        String(r.Affiliated) === '1' ? 'Internal' : 'External',
        r.Teamname || '-',
        r.teamId || '-',
        r.amount ?? 0,
        r.TransId || '-',
        Number(r.attended || 0) ? 'Present' : 'No',
      ]);
      return { cols, out };
    }
    if (currentKind === 'student') {
      const isExt = dataset !== 'Internal';
      const cols = isExt
        ? ['#', 'Name', 'Email', 'Mobile', 'College', 'Branch', 'Year', 'Stepcone ID', 'Paid', 'Status', 'Trans ID']
        : ['#', 'Name', 'JNTU No', 'Email', 'Mobile', 'Branch', 'Year', 'Gender', 'Status', 'Trans ID'];
      const out = filtered.map((r, i) => (
        isExt
          ? [i + 1, r.username, r.email, r.mobile, r.clg_name || '-', r.branch || '-', r.term || '-', r.stepcone_id || '-', r.paid_amount ?? 0, r.TransStatus || '-', r.TransId || '-']
          : [i + 1, r.username, r.jntu || r.jntuno || '-', r.email, r.mobile, r.branch || '-', r.term || '-', r.gender || '-', r.TransStatus || '-', r.TransId || '-']
      ));
      return { cols, out };
    }
    const cols = ['#', 'College', 'Faculty', 'Mobile', 'Package', 'Students', 'Amount', 'Txn ID', 'Date'];
    const out = filtered.map((r, i) => [
      i + 1, r.college, r.faculty, r.mobile, r.package, r.count, r.amount_paid, r.txnid, r.date,
    ]);
    return { cols, out };
  };

  const handleExcel = () => {
    const label = dataset === 'event' ? selectedEvent : (DATASETS.find((d) => d.id === dataset)?.label || dataset);
    const { cols, out } = buildExportShape();
    exportExcelSheet({
      title: `STEPCONE 2027 - ${label}`,
      subtitle: `${filtered.length} filtered rows (${new Date().toLocaleString()})`,
      columns: cols,
      rows: out,
      sheetName: 'Registrations',
      filename: `Stepcone_${dataset}_${branch}.xlsx`,
    });
  };

  const handlePdf = async () => {
    const label = dataset === 'event' ? selectedEvent : (DATASETS.find((d) => d.id === dataset)?.label || dataset);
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
          <p className="cd-eyebrow">Unified Registry</p>
          <h1>Registrations & Attendance</h1>
          <p className="ap-page-sub">Search, filter by branch/department/type, mark attendance, reset passwords, and export Excel or PDF.</p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={fetchData} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button type="button" className="cd-btn cd-btn--ghost" onClick={handleExcel} disabled={!filtered.length}>
            Excel (.xlsx)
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
              <select id="reg-event" name="selectedEvent" value={selectedEvent} onChange={(e) => setSelectedEvent(e.target.value)}>
                <option value="">-- Choose an event --</option>
                {catalog.flatEvents.map((ev) => (
                  <option key={ev.name} value={ev.name}>{ev.name} ({ev.dept})</option>
                ))}
              </select>
            </label>
          )}

          {dataset === 'allevents' && (
            <label htmlFor="reg-dept">
              Event Department
              <select id="reg-dept" name="deptFilter" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}>
                <option value="ALL">All Departments</option>
                {catalog.deptNames.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}

          {currentKind !== 'bulk' && (
            <label htmlFor="reg-branch">
              Student Branch
              <select id="reg-branch" name="branch" value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1); }}>
                {BRANCH_OPTIONS.map((b) => (
                  <option key={b} value={b}>{b === 'ALL' ? 'All Branches' : b}</option>
                ))}
              </select>
            </label>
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
            {currentKind === 'event' && (
              <label htmlFor="reg-team-view" className="cd-check" style={{ marginTop: 0 }}>
                <input id="reg-team-view" name="teamView" type="checkbox" checked={teamView} onChange={(e) => setTeamView(e.target.checked)} />
                Group by Team ({teamGroups.length || filtered.length})
              </label>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label htmlFor="reg-page-size" style={{ display: 'inline', marginTop: 0, fontSize: '.82rem', color: '#475569' }}>Rows per page:</label>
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

      {/* Team-Grouped View */}
      {teamView && currentKind === 'event' ? (
        <div className="cd-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Event</th>
                <th>Team Name / ID</th>
                <th>Members</th>
                <th>Txn ID</th>
                <th>Team Attendance</th>
              </tr>
            </thead>
            <tbody>
              {teamGroups.length === 0 ? (
                <tr><td colSpan={6} className="cd-empty">No teams match your filters.</td></tr>
              ) : (
                teamGroups.map((g, i) => {
                  const ids = g.members.map((m) => m.id);
                  const allPresent = g.members.every((m) => Number(m.attended || 0) === 1);
                  return (
                    <tr key={g.key}>
                      <td>{i + 1}</td>
                      <td className="cd-wrap">{g.event}</td>
                      <td>
                        <strong>{g.teamName}</strong>
                        <div style={{ fontSize: '.76rem', color: '#637089' }}>ID: {g.teamId}</div>
                      </td>
                      <td className="cd-wrap">
                        {g.members.map((m) => (
                          <div key={m.id} style={{ fontSize: '.8rem' }}>
                            {m.name} ({m.Branch || m.branch || '-'}) — {m.mobile}
                          </div>
                        ))}
                      </td>
                      <td>{g.transId || '-'}</td>
                      <td className="cd-row-actions">
                        <button
                          type="button"
                          className={allPresent ? 'cd-yes' : ''}
                          disabled={markingId !== null}
                          onClick={() => toggleAttendance(ids, !allPresent)}
                        >
                          {allPresent ? 'Team Present ✓' : 'Mark Team'}
                        </button>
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
                  <th>#</th>
                  <th>Participant</th>
                  <th>Event</th>
                  <th>Branch / Yr</th>
                  <th>Type</th>
                  <th>Team</th>
                  <th>Fee / Txn</th>
                  <th>Attended</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="cd-empty">
                      {loading ? 'Loading registrations...' : (dataset === 'event' && !selectedEvent ? 'Select an event above to inspect registrations.' : 'No registrations match your filters.')}
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const isPresent = Number(r.attended || 0) === 1;
                    return (
                      <tr key={r.id ?? idx}>
                        <td>{(page - 1) * pageSize + idx + 1}</td>
                        <td className="cd-wrap">
                          <strong>{r.name}</strong>
                          <div style={{ fontSize: '.76rem', color: '#475569' }}>
                            {[r.email, r.mobile].filter(Boolean).join(' · ') || '-'}
                          </div>
                        </td>
                        <td className="cd-wrap">{r.Eventname}</td>
                        <td>{r.Branch || r.branch || '-'} / {r.Term || r.term || '-'}</td>
                        <td>
                          <span className={`cd-badge ${String(r.Affiliated) === '1' ? 'cd-badge--ok' : 'cd-badge--pending'}`}>
                            {String(r.Affiliated) === '1' ? 'Internal' : 'External'}
                          </span>
                        </td>
                        <td>{r.Teamname || '-'} {r.teamId ? `(${r.teamId})` : ''}</td>
                        <td>
                          ₹{r.amount ?? 0}
                          <div style={{ fontSize: '.74rem', color: '#637089' }}>{r.TransId || '-'}</div>
                        </td>
                        <td className="cd-row-actions">
                          <button
                            type="button"
                            className={isPresent ? 'cd-yes' : ''}
                            disabled={markingId !== null}
                            onClick={() => toggleAttendance([r.id], !isPresent)}
                          >
                            {isPresent ? 'Present ✓' : 'Mark'}
                          </button>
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
                  <th>#</th>
                  <th>Student</th>
                  <th>{dataset === 'Internal' ? 'JNTU No' : 'College / Stepcone ID'}</th>
                  <th>Branch / Yr</th>
                  <th>Payment</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr><td colSpan={6} className="cd-empty">{loading ? 'Loading students...' : 'No students match your filters.'}</td></tr>
                ) : (
                  pagedRows.map((r, idx) => (
                    <tr key={r.id ?? r.email ?? idx}>
                      <td>{(page - 1) * pageSize + idx + 1}</td>
                      <td className="cd-wrap">
                        <strong>{r.username}</strong>
                        <div style={{ fontSize: '.76rem', color: '#475569' }}>
                          {[r.email, r.mobile].filter(Boolean).join(' · ') || '-'}
                        </div>
                      </td>
                      <td className="cd-wrap">
                        {dataset === 'Internal' ? (r.jntu || r.jntuno || '-') : (
                          <>
                            {r.clg_name || '-'}
                            <div style={{ fontSize: '.76rem', color: '#475569' }}>ID: {r.stepcone_id || '-'}</div>
                          </>
                        )}
                      </td>
                      <td>{r.branch || '-'} / {r.term || '-'}</td>
                      <td>
                        <span className={`cd-badge ${r.TransStatus === 'success' || r.TransStatus === '1' ? 'cd-badge--ok' : 'cd-badge--pending'}`}>
                          {r.TransStatus || 'unpaid'}
                        </span>
                        {r.paid_amount ? ` · ₹${r.paid_amount}` : ''}
                      </td>
                      <td className="cd-row-actions">
                        <button type="button" onClick={() => openPwdModal(r.email, r.username)}>
                          Reset Password
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {currentKind === 'bulk' && (
            <table className="cd-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>College & Coordinator</th>
                  <th>Package</th>
                  <th>Students</th>
                  <th>Amount</th>
                  <th>Txn ID & Date</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length === 0 ? (
                  <tr><td colSpan={6} className="cd-empty">{loading ? 'Loading bulk registrations...' : 'No bulk referrals found.'}</td></tr>
                ) : (
                  pagedRows.map((r, idx) => (
                    <tr key={r.txnid || idx}>
                      <td>{idx + 1}</td>
                      <td className="cd-wrap">
                        <strong>{r.college}</strong>
                        <div style={{ fontSize: '.76rem', color: '#475569' }}>
                          {[r.faculty, r.mobile].filter(Boolean).join(' · ') || '-'}
                        </div>
                      </td>
                      <td>{r.package || '-'}</td>
                      <td>{r.count}</td>
                      <td>₹{r.amount_paid}</td>
                      <td>
                        {r.txnid}
                        <div style={{ fontSize: '.74rem', color: '#637089' }}>{r.date}</div>
                      </td>
                    </tr>
                  ))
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
    </div>
  );
}
