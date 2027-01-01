import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import { exportExcelSheet, exportMultiSheetExcel, exportPrintablePdf } from '../../utils/exportTools.js';

const API = `${BASE}stepcone_backend`;
const YEAR_LABELS = { '1': '1st Year', '2': '2nd Year', '3': '3rd Year', '4': '4th Year', Other: 'Other' };
const ordYear = (y) => YEAR_LABELS[String(y)] || `Year ${y}`;

const barColor = (pct) => {
  if (pct >= 75) return '#10b981';
  if (pct >= 40) return '#f59e0b';
  return '#ef4444';
};

// CSE SPOC-only tab: live section-wise participation analytics for CSE students (1st-4th Year x Sections A-D).
export default function SpocCseSections({ token, onPdfBusy }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Filters
  const [yearFilter, setYearFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ZERO | ONE | UNDER2 | TWOPLUS
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true);
    axios.get(`${API}/coord_cse_sections.php`, { headers: { 'X-Coord-Token': token } })
      .then((res) => {
        if (res.data?.status === 'success') {
          setData(res.data);
        } else {
          notify(res.data?.message || 'Could not load CSE section analytics.', 'error');
          setData({ totals: null, year_summary: [], sections: [], students: [] });
        }
      })
      .catch((err) => {
        notify(err?.response?.data?.message || 'Could not load CSE section analytics.', 'error');
        setData({ totals: null, year_summary: [], sections: [], students: [] });
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const sections = useMemo(() => data?.sections || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);
  const yearSummary = useMemo(() => data?.year_summary || [], [data]);
  const totals = data?.totals || { total: 0, registered: 0, two_plus: 0, one_event: 0, zero_events: 0, total_entries: 0, pct_registered: 0, pct_two_plus: 0 };

  const shownSections = useMemo(() => (
    yearFilter === 'ALL' ? sections : sections.filter((s) => String(s.year) === yearFilter)
  ), [sections, yearFilter]);

  const sectionNamesAvailable = useMemo(() => {
    const s = new Set();
    shownSections.forEach((sec) => s.add(sec.section));
    return [...s].sort((a, b) => (a === 'Unassigned' ? 1 : b === 'Unassigned' ? -1 : a.localeCompare(b)));
  }, [shownSections]);

  const filteredStudents = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return students.filter((st) => {
      if (yearFilter !== 'ALL' && String(st.year) !== yearFilter) return false;
      if (sectionFilter !== 'ALL' && st.section !== sectionFilter) return false;
      if (statusFilter === 'ZERO' && st.event_count !== 0) return false;
      if (statusFilter === 'ONE' && st.event_count !== 1) return false;
      if (statusFilter === 'UNDER2' && st.event_count >= 2) return false;
      if (statusFilter === 'TWOPLUS' && st.event_count < 2) return false;
      if (!needle) return true;
      return [st.name, st.jntu, st.email, st.mobile, st.section, (st.events || []).join(' ')]
        .some((v) => String(v || '').toLowerCase().includes(needle));
    });
  }, [students, yearFilter, sectionFilter, statusFilter, q]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => filteredStudents.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredStudents, safePage],
  );

  const selectSectionRow = (yr, sec) => {
    if (yearFilter === String(yr) && sectionFilter === sec) {
      setSectionFilter('ALL');
    } else {
      setYearFilter(String(yr));
      setSectionFilter(sec);
    }
    setPage(1);
  };

  const downloadFullExcel = () => {
    const secCols = ['Year', 'Section', 'Group Mail', 'Total CSE', 'Registered (>=1)', '2+ Events', '1 Event Only', '0 Events', 'Total Entries', 'Reg %', '2+ Target %'];
    const secRows = shownSections.map((s) => [
      ordYear(s.year),
      s.section === 'Unassigned' ? 'Unassigned' : `CSE-${s.section}`,
      s.group_email || '-',
      s.total,
      s.registered,
      s.two_plus,
      s.one_event,
      s.zero_events,
      s.total_entries,
      `${s.pct_registered}%`,
      `${s.pct_two_plus}%`,
    ]);
    const stCols = ['#', 'JNTU No', 'Name', 'Year', 'Section', 'Mobile', 'Email', 'Events Count', 'Registered Events'];
    const stRows = filteredStudents.map((st, i) => [
      i + 1,
      st.jntu || '-',
      st.name || '-',
      ordYear(st.year),
      st.section === 'Unassigned' ? 'Unassigned' : `CSE-${st.section}`,
      st.mobile || '-',
      st.email || '-',
      st.event_count,
      (st.events || []).join(', ') || 'Not Registered',
    ]);
    const tag = `${yearFilter === 'ALL' ? 'AllYears' : `Y${yearFilter}`}_${sectionFilter === 'ALL' ? 'AllSec' : `Sec${sectionFilter}`}`;
    exportMultiSheetExcel({
      filename: `STEPCONE2027_CSE_Section_Analysis_${tag}.xlsx`,
      sheets: [
        {
          name: 'Section Summary',
          title: 'STEPCONE 2027 — CSE Section-Wise Analysis',
          subtitle: `Total CSE: ${totals.total} | Registered: ${totals.registered} (${totals.pct_registered}%) | 2+ Events: ${totals.two_plus} (${totals.pct_two_plus}%)`,
          columns: secCols,
          rows: secRows,
        },
        {
          name: 'CSE Students',
          title: 'STEPCONE 2027 — CSE Students Breakdown',
          subtitle: `Filter: ${yearFilter === 'ALL' ? 'All Years' : ordYear(yearFilter)} · ${sectionFilter === 'ALL' ? 'All Sections' : `CSE-${sectionFilter}`} · ${filteredStudents.length} students`,
          columns: stCols,
          rows: stRows,
        },
      ],
    });
  };

  const downloadStudentsOnlyExcel = () => {
    const cols = ['#', 'JNTU No', 'Name', 'Year', 'Section', 'Mobile', 'Email', 'Events Count', 'Registered Events'];
    const rows = filteredStudents.map((st, i) => [
      i + 1,
      st.jntu || '-',
      st.name || '-',
      ordYear(st.year),
      st.section === 'Unassigned' ? 'Unassigned' : `CSE-${st.section}`,
      st.mobile || '-',
      st.email || '-',
      st.event_count,
      (st.events || []).join(', ') || 'Not Registered',
    ]);
    const tag = `${yearFilter === 'ALL' ? 'AllYears' : `Y${yearFilter}`}_${sectionFilter === 'ALL' ? 'AllSec' : `Sec${sectionFilter}`}_${statusFilter}`;
    exportExcelSheet({
      title: `STEPCONE 2027 — CSE Students (${tag})`,
      subtitle: `${filteredStudents.length} students`,
      columns: cols,
      rows,
      sheetName: 'CSE_Students',
      filename: `STEPCONE2027_CSE_${tag}.xlsx`,
    });
  };

  const downloadSectionPdf = () => {
    const cols = ['Year', 'Section', 'Total', 'Reg (>=1)', '2+ Events', '1 Event', '0 Events', 'Entries', 'Reg %'];
    const rows = shownSections.map((s) => [
      ordYear(s.year),
      s.section === 'Unassigned' ? 'Unassigned' : `CSE-${s.section}`,
      s.total,
      s.registered,
      s.two_plus,
      s.one_event,
      s.zero_events,
      s.total_entries,
      `${s.pct_registered}%`,
    ]);
    exportPrintablePdf({
      title: `STEPCONE 2027 — CSE Section-Wise Analysis (${yearFilter === 'ALL' ? 'All Years' : ordYear(yearFilter)})`,
      metaLines: [
        `Total CSE: ${totals.total} · Registered: ${totals.registered} (${totals.pct_registered}%) · 2+ Events: ${totals.two_plus} (${totals.pct_two_plus}%) · 0 Events: ${totals.zero_events}`,
      ],
      columns: cols,
      rows,
      onBusy: onPdfBusy,
    });
  };

  const copyFilteredEmails = async () => {
    const list = filteredStudents.map((s) => s.email).filter(Boolean);
    if (!list.length) {
      notify('No emails in current filter.', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(list.join('; '));
      notify(`Copied ${list.length} CSE student email(s).`, 'ok');
    } catch {
      notify('Could not copy to clipboard.', 'error');
    }
  };

  if (data === null) {
    return <p className="cd-sub">Loading live CSE section-wise analytics…</p>;
  }

  return (
    <section>
      <div className="cd-head" style={{ marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>CSE Section-Wise Registration Analysis</h2>
          <p className="cd-sub" style={{ margin: '4px 0 0' }}>
            Strictly scoped to <strong>CSE students only</strong> (counts paid registrations across all STEPCONE 2027 events — CSE, Central &amp; Other Depts). Click any section row to inspect its students below.
          </p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={load} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh Live'}
          </button>
          <button type="button" className="cd-btn cd-btn--green" onClick={downloadFullExcel} disabled={!sections.length}>
            Export Summary + Students (.xlsx)
          </button>
          <button type="button" className="cd-btn" onClick={downloadSectionPdf} disabled={!shownSections.length}>
            Print / PDF
          </button>
        </div>
      </div>

      {/* CSE KPI Strip */}
      <div className="cd-kpis" style={{ marginBottom: 14 }}>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Total CSE Students</p>
          <p className="cd-kpi-val">{totals.total}</p>
          <p className="cd-kpi-sub">{sections.length} section bucket{sections.length === 1 ? '' : 's'}</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Registered (≥1 Event)</p>
          <p className="cd-kpi-val">{totals.registered}</p>
          <p className="cd-kpi-sub">{totals.pct_registered}% participation</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Target Met (2+ Events)</p>
          <p className="cd-kpi-val" style={{ color: '#10b981' }}>{totals.two_plus}</p>
          <p className="cd-kpi-sub">{totals.pct_two_plus}% of CSE</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">1 Event Only</p>
          <p className="cd-kpi-val" style={{ color: '#f59e0b' }}>{totals.one_event}</p>
          <p className="cd-kpi-sub">Needs 1 more event</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">0 Events (Unregistered)</p>
          <p className="cd-kpi-val" style={{ color: '#ef4444' }}>{totals.zero_events}</p>
          <p className="cd-kpi-sub">{totals.total_entries} total CSE entries</p>
        </div>
      </div>

      {/* Year Filter Chips */}
      <div className="cd-actions" style={{ marginBottom: 12, gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`cd-tab ${yearFilter === 'ALL' ? 'is-active' : ''}`}
          onClick={() => { setYearFilter('ALL'); setSectionFilter('ALL'); setPage(1); }}
        >
          All Years ({totals.total})
        </button>
        {yearSummary.map((ys) => (
          <button
            key={ys.year}
            type="button"
            className={`cd-tab ${yearFilter === String(ys.year) ? 'is-active' : ''}`}
            onClick={() => { setYearFilter(String(ys.year)); setSectionFilter('ALL'); setPage(1); }}
          >
            {ordYear(ys.year)} · {ys.registered}/{ys.total} ({ys.pct_registered}%)
          </button>
        ))}
      </div>

      {/* Section-Wise Breakdown Table */}
      <div className="cd-table-wrap" style={{ marginBottom: 22 }}>
        <table className="cd-table">
          <thead>
            <tr>
              <th>Year &amp; Section</th>
              <th>Class Group Mail</th>
              <th style={{ textAlign: 'right' }}>Total</th>
              <th style={{ textAlign: 'right' }}>Reg (≥1)</th>
              <th style={{ textAlign: 'right' }}>2+ Events</th>
              <th style={{ textAlign: 'right' }}>1 Event</th>
              <th style={{ textAlign: 'right' }}>0 Events</th>
              <th style={{ textAlign: 'right' }}>Entries</th>
              <th style={{ minWidth: 150 }}>Participation %</th>
            </tr>
          </thead>
          <tbody>
            {shownSections.map((s) => {
              const isSelected = yearFilter === String(s.year) && sectionFilter === s.section;
              const color = barColor(s.pct_registered);
              return (
                <tr
                  key={s.key}
                  onClick={() => selectSectionRow(s.year, s.section)}
                  style={{
                    cursor: 'pointer',
                    background: isSelected ? 'rgba(56, 189, 248, 0.14)' : undefined,
                  }}
                  title="Click to filter students in this section"
                >
                  <td>
                    <strong>{ordYear(s.year)} · {s.section === 'Unassigned' ? 'Unassigned' : `CSE-${s.section}`}</strong>
                    {isSelected && <span className="cd-badge cd-badge--ok" style={{ marginLeft: 8, fontSize: '.7rem' }}>Selected</span>}
                  </td>
                  <td style={{ fontSize: '.82rem', opacity: 0.85 }}>{s.group_email || '—'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{s.total}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{s.registered}</td>
                  <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{s.two_plus}</td>
                  <td style={{ textAlign: 'right', color: '#f59e0b', fontWeight: 700 }}>{s.one_event}</td>
                  <td style={{ textAlign: 'right', color: s.zero_events > 0 ? '#ef4444' : undefined, fontWeight: 700 }}>{s.zero_events}</td>
                  <td style={{ textAlign: 'right' }}>{s.total_entries}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flex: 1, height: 8, borderRadius: 999, background: 'rgba(148,163,184,0.22)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, s.pct_registered)}%`, height: '100%', background: color, borderRadius: 999 }} />
                      </div>
                      <span style={{ fontSize: '.8rem', fontWeight: 700, minWidth: 42, textAlign: 'right' }}>{s.pct_registered}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!shownSections.length && (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 18 }}>No CSE section records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Student Drill-Down */}
      <div className="cd-head" style={{ marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
            CSE Student List — {yearFilter === 'ALL' ? 'All Years' : ordYear(yearFilter)}
            {sectionFilter !== 'ALL' ? ` · ${sectionFilter === 'Unassigned' ? 'Unassigned' : `CSE-${sectionFilter}`}` : ' · All Sections'}
            {' '}({filteredStudents.length})
          </h3>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={copyFilteredEmails} disabled={!filteredStudents.length}>
            Copy Emails ({filteredStudents.length})
          </button>
          <button type="button" className="cd-btn cd-btn--green" onClick={downloadStudentsOnlyExcel} disabled={!filteredStudents.length}>
            Export Filtered (.xlsx)
          </button>
        </div>
      </div>

      <div className="cd-toolbar">
        <input
          type="search"
          placeholder="Search by Name, JNTU No, Mobile, Email, or Event…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          aria-label="Search CSE students"
        />
        <select
          value={sectionFilter}
          onChange={(e) => { setSectionFilter(e.target.value); setPage(1); }}
          aria-label="Filter by CSE section"
          style={{ maxWidth: 180 }}
        >
          <option value="ALL">All Sections</option>
          {sectionNamesAvailable.map((sec) => (
            <option key={sec} value={sec}>{sec === 'Unassigned' ? 'Unassigned' : `CSE-${sec}`}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          aria-label="Filter by event registration count"
          style={{ maxWidth: 230 }}
        >
          <option value="ALL">All Students</option>
          <option value="ZERO">0 Events (Not Registered)</option>
          <option value="ONE">1 Event Only (Needs 1 More)</option>
          <option value="UNDER2">Under Target (&lt;2 Events)</option>
          <option value="TWOPLUS">Target Met (2+ Events)</option>
        </select>
        {(yearFilter !== 'ALL' || sectionFilter !== 'ALL' || statusFilter !== 'ALL' || q.trim()) && (
          <button
            type="button"
            className="cd-btn cd-btn--ghost cd-toolbar-btn"
            onClick={() => { setYearFilter('ALL'); setSectionFilter('ALL'); setStatusFilter('ALL'); setQ(''); setPage(1); }}
          >
            Reset Filters
          </button>
        )}
      </div>

      <div className="cd-table-wrap">
        <table className="cd-table">
          <thead>
            <tr>
              <th>#</th>
              <th>JNTU No</th>
              <th>Student Name</th>
              <th>Year &amp; Sec</th>
              <th>Mobile</th>
              <th>Email</th>
              <th style={{ textAlign: 'center' }}>Events</th>
              <th>Registered Events</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((st, idx) => {
              const rowNum = (safePage - 1) * pageSize + idx + 1;
              const badgeStyle = st.event_count >= 2
                ? { background: 'rgba(16,185,129,0.16)', color: '#10b981', border: '1px solid rgba(16,185,129,0.35)' }
                : st.event_count === 1
                  ? { background: 'rgba(245,158,11,0.16)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.35)' }
                  : { background: 'rgba(239,68,68,0.14)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)' };
              return (
                <tr key={`${st.email || st.jntu}-${rowNum}`}>
                  <td>{rowNum}</td>
                  <td><code>{st.jntu || '—'}</code></td>
                  <td><strong>{st.name || '—'}</strong></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{ordYear(st.year)} · {st.section === 'Unassigned' ? 'Unassigned' : `CSE-${st.section}`}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{st.mobile || '—'}</td>
                  <td style={{ fontSize: '.84rem' }}>{st.email || '—'}</td>
                  <td style={{ textAlign: 'center' }}>
                    <span style={{ ...badgeStyle, display: 'inline-block', padding: '2px 9px', borderRadius: 999, fontWeight: 700, fontSize: '.78rem' }}>
                      {st.event_count}
                    </span>
                  </td>
                  <td style={{ fontSize: '.84rem' }}>
                    {st.events?.length ? st.events.join(', ') : <span style={{ opacity: 0.65 }}>Not registered yet</span>}
                  </td>
                </tr>
              );
            })}
            {!pageRows.length && (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 18 }}>No CSE students match the selected filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="cd-actions" style={{ justifyContent: 'space-between', marginTop: 12 }}>
          <span className="cd-sub" style={{ margin: 0 }}>
            Page {safePage} of {totalPages} · Showing {pageRows.length} of {filteredStudents.length} students
          </span>
          <div className="cd-actions" style={{ gap: 6 }}>
            <button type="button" className="cd-btn cd-btn--ghost" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Prev</button>
            <button type="button" className="cd-btn cd-btn--ghost" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</button>
          </div>
        </div>
      )}
    </section>
  );
}
