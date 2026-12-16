import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import { exportExcelSheet } from '../../utils/exportTools.js';

const API = `${BASE}stepcone_backend`;
const YEARS = [['ALL', 'All years'], ['1', '1st year'], ['2', '2nd year'], ['3', '3rd year']];
const ordinal = (y) => ({ 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' }[y] || y || '-');

// SPOC dashboard tab: GMRIT students of the SPOC's own department who have not registered for any event yet.
export default function SpocUnregistered({ token, scopeTitle, subDept }) {
  const [data, setData] = useState(null); // { students, branches, total_in_dept }
  const [year, setYear] = useState('ALL');
  const [branch, setBranch] = useState('ALL');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const load = useCallback(() => {
    if (!token) return;
    axios.get(`${API}/coord_unregistered.php`, { headers: { 'X-Coord-Token': token } })
      .then((res) => {
        if (res.data?.status === 'success') setData(res.data);
        else { notify(res.data?.message || 'Could not load the students list.', 'error'); setData({ students: [], branches: [], total_in_dept: 0 }); }
      })
      .catch(() => { notify('Could not load the students list.', 'error'); setData({ students: [], branches: [], total_in_dept: 0 }); });
  }, [token]);

  useEffect(() => { load(); }, [load]);

  // a CSE / IT / AI&ML / AI&DS SPOC starts on their own branch
  useEffect(() => {
    if (data?.branches?.length > 1 && subDept && data.branches.includes(subDept)) setBranch(subDept);
  }, [data, subDept]);

  const students = data?.students || [];
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return students.filter((r) => (year === 'ALL' || r.year === year)
      && (branch === 'ALL' || r.branch === branch)
      && (!s || [r.name, r.jntu, r.email, r.mobile, r.section].some((v) => String(v || '').toLowerCase().includes(s))));
  }, [students, year, branch, q]);

  const yearCounts = useMemo(() => {
    const c = { ALL: 0, 1: 0, 2: 0, 3: 0 };
    students.forEach((r) => { if (branch === 'ALL' || r.branch === branch) { c.ALL += 1; if (c[r.year] !== undefined) c[r.year] += 1; } });
    return c;
  }, [students, branch]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);

  const downloadExcel = () => {
    const label = `${branch === 'ALL' ? scopeTitle : branch}${year === 'ALL' ? '' : ` - ${ordinal(year)} year`}`;
    exportExcelSheet({
      title: `${label} — students not registered for any event`,
      subtitle: `${filtered.length} students (${new Date().toLocaleString()})`,
      columns: ['S.No', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Mobile', 'Email'],
      rows: filtered.map((r, i) => [i + 1, r.name, r.jntu || '-', r.branch, ordinal(r.year), r.section || '-', r.mobile || '-', r.email || '-']),
      sheetName: 'Not registered',
      filename: `Not_registered_${label.replace(/[^A-Za-z0-9]+/g, '_')}.xlsx`,
    });
  };

  return (
    <section>
      <p className="cd-sub" style={{ marginTop: 0 }}>
        GMRIT students of your department who have not registered (paid) for any STEPCONE event yet.
        {data && <> <strong>{students.length}</strong> of {data.total_in_dept} students are not registered.</>}
      </p>
      <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="cd-actions" role="group" aria-label="Year" style={{ gap: 6 }}>
          {YEARS.map(([v, label]) => (
            <button key={v} type="button" className={`cd-btn ${year === v ? '' : 'cd-btn--ghost'}`} aria-pressed={year === v}
              onClick={() => { setYear(v); setPage(1); }}>{label} ({yearCounts[v] ?? 0})</button>
          ))}
        </div>
        {data?.branches?.length > 1 && (
          <select id="spoc-unreg-branch" name="unregBranch" aria-label="Branch" value={branch} style={{ maxWidth: 180 }}
            onChange={(e) => { setBranch(e.target.value); setPage(1); }}>
            <option value="ALL">All branches</option>
            {data.branches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        )}
        <input id="spoc-unreg-search" name="unregSearch" type="search" placeholder="Name, JNTU, mobile, section…" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search students" style={{ maxWidth: 260 }} />
        <button type="button" className="cd-btn cd-btn--ghost" onClick={load}>Refresh</button>
        <button type="button" className="cd-btn" onClick={downloadExcel} disabled={!filtered.length}>Excel ({filtered.length})</button>
      </div>

      <div className="cd-table-wrap">
        <table className="cd-table">
          <thead>
            <tr><th>#</th><th>Student</th><th>JNTU No</th><th>Branch</th><th>Year</th><th>Section</th><th>Mobile</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan="7" className="cd-empty">{data === null ? 'Loading…' : 'No students match. Everyone here has registered for an event.'}</td></tr>
            ) : shown.map((r, i) => (
              <tr key={r.email || `${r.jntu}-${i}`}>
                <td>{(Math.min(page, pages) - 1) * pageSize + i + 1}</td>
                <td className="cd-wrap"><strong>{r.name}</strong><div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email}</div></td>
                <td>{r.jntu || '-'}</td>
                <td>{r.branch}</td>
                <td>{ordinal(r.year)}</td>
                <td>{r.section || '-'}</td>
                <td>{r.mobile ? <a href={`tel:${r.mobile}`}>{r.mobile}</a> : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="cd-actions" style={{ marginTop: 10, justifyContent: 'center' }}>
          <button type="button" className="cd-btn cd-btn--ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={{ alignSelf: 'center' }}>Page {Math.min(page, pages)} of {pages}</span>
          <button type="button" className="cd-btn cd-btn--ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
