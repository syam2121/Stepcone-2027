import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { BASE } from '../../utils/paths.js';
import { exportExcelSheet, exportPrintablePdf } from '../../utils/exportTools.js';

const API = `${BASE}stepcone_backend`;
const YEARS = [['ALL', 'All years'], ['1', '1st year'], ['2', '2nd year'], ['3', '3rd year'], ['4', '4th year']];
const ordinal = (y) => ({ 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' }[y] || y || '-');
const normGender = (g) => {
  const s = String(g || '').trim().toUpperCase();
  if (s === 'M' || s === 'MALE') return 'Male';
  if (s === 'F' || s === 'FEMALE') return 'Female';
  return s || '-';
};

// SPOC dashboard tab: GMRIT students of the SPOC's own department who have not registered for any event yet.
export default function SpocUnregistered({ token, scopeTitle, subDept, onViewRegistered, onPdfBusy }) {
  const [data, setData] = useState(null); // { students, branches, total_in_dept, registered_count }
  const [year, setYear] = useState('ALL');
  const [branch, setBranch] = useState('ALL');
  const [section, setSection] = useState('ALL');
  const [gender, setGender] = useState('ALL');
  const [mobileFilter, setMobileFilter] = useState('ALL'); // ALL | YES | NO
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const load = useCallback(() => {
    if (!token) return;
    axios.get(`${API}/coord_unregistered.php`, { headers: { 'X-Coord-Token': token } })
      .then((res) => {
        if (res.data?.status === 'success') setData(res.data);
        else { notify(res.data?.message || 'Could not load the students list.', 'error'); setData({ students: [], branches: [], total_in_dept: 0, registered_count: 0 }); }
      })
      .catch(() => { notify('Could not load the students list.', 'error'); setData({ students: [], branches: [], total_in_dept: 0, registered_count: 0 }); });
  }, [token]);

  useEffect(() => { load(); }, [load]);

  // a CSE / IT / AI&ML / AI&DS SPOC starts on their own branch
  useEffect(() => {
    if (data?.branches?.length > 1 && subDept && data.branches.includes(subDept)) setBranch(subDept);
  }, [data, subDept]);

  const students = useMemo(() => data?.students || [], [data]);

  const sectionsAvailable = useMemo(() => {
    const s = new Set();
    students.forEach((r) => {
      if (branch !== 'ALL' && r.branch !== branch) return;
      const sec = String(r.section || '').trim();
      if (sec) s.add(sec);
    });
    return [...s].sort();
  }, [students, branch]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return students.filter((r) => {
      if (year !== 'ALL' && r.year !== year) return false;
      if (branch !== 'ALL' && r.branch !== branch) return false;
      if (section !== 'ALL' && String(r.section || '').trim() !== section) return false;
      if (gender !== 'ALL' && normGender(r.gender) !== gender) return false;
      const hasMob = Boolean(String(r.mobile || '').trim());
      if (mobileFilter === 'YES' && !hasMob) return false;
      if (mobileFilter === 'NO' && hasMob) return false;
      if (!s) return true;
      return [r.name, r.jntu, r.email, r.mobile, r.section].some((v) => String(v || '').toLowerCase().includes(s));
    });
  }, [students, year, branch, section, gender, mobileFilter, q]);

  const yearCounts = useMemo(() => {
    const c = { ALL: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    students.forEach((r) => {
      if (branch !== 'ALL' && r.branch !== branch) return;
      c.ALL += 1;
      if (c[r.year] !== undefined) c[r.year] += 1;
    });
    return c;
  }, [students, branch]);

  const hasFilters = Boolean(year !== 'ALL' || section !== 'ALL' || gender !== 'ALL' || mobileFilter !== 'ALL' || q.trim());

  const clearFilters = () => {
    setYear('ALL');
    setSection('ALL');
    setGender('ALL');
    setMobileFilter('ALL');
    setQ('');
    setPage(1);
  };

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);

  const exportLabel = `${branch === 'ALL' ? scopeTitle : branch}${year === 'ALL' ? '' : ` - ${ordinal(year)} year`}`;

  const downloadExcel = () => {
    exportExcelSheet({
      title: `${exportLabel} — Students Not Registered for Any Event`,
      subtitle: `${filtered.length} students (${new Date().toLocaleString()})`,
      columns: ['S.No', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Gender', 'Mobile', 'Email'],
      rows: filtered.map((r, i) => [
        i + 1,
        r.name,
        r.jntu || '-',
        r.branch,
        ordinal(r.year),
        r.section || '-',
        normGender(r.gender),
        r.mobile || '-',
        r.email || '-',
      ]),
      sheetName: 'Not registered',
      filename: `Not_registered_${exportLabel.replace(/[^A-Za-z0-9]+/g, '_')}.xlsx`,
    });
  };

  const downloadPdf = async () => {
    await exportPrintablePdf({
      title: `${exportLabel} — Not Registered Students`,
      subtitle: `${filtered.length} unregistered students`,
      metaLines: [
        `Branch: ${branch} | Year: ${year === 'ALL' ? 'All' : ordinal(year)} | Section: ${section} | Gender: ${gender}`,
      ],
      columns: ['#', 'Name', 'JNTU No', 'Branch', 'Year', 'Section', 'Gender', 'Mobile', 'Email'],
      rows: filtered.map((r, i) => [
        i + 1,
        r.name,
        r.jntu || '-',
        r.branch,
        ordinal(r.year),
        r.section || '-',
        normGender(r.gender),
        r.mobile || '-',
        r.email || '-',
      ]),
      onBusy: onPdfBusy,
    });
  };

  const regCount = data ? (data.registered_count ?? Math.max(0, (data.total_in_dept || 0) - students.length)) : 0;

  return (
    <section>
      <div className="cd-toolbar" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <p className="cd-sub" style={{ margin: 0 }}>
          GMRIT students of your department who have not registered (paid) for any STEPCONE event yet.
          {data && (
            <>
              {' '}<strong>{students.length}</strong> unregistered · <strong>{regCount}</strong> registered · <strong>{data.total_in_dept}</strong> total in dept.
            </>
          )}
        </p>
        {onViewRegistered && (
          <button type="button" className="cd-btn cd-btn--ghost" onClick={onViewRegistered}>
            View / Download Registered Students ({regCount}) →
          </button>
        )}
      </div>

      <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="cd-actions" role="group" aria-label="Year" style={{ gap: 6, flexWrap: 'wrap' }}>
          {YEARS.map(([v, label]) => (
            <button key={v} type="button" className={`cd-btn ${year === v ? '' : 'cd-btn--ghost'}`} aria-pressed={year === v}
              onClick={() => { setYear(v); setPage(1); }}>{label} ({yearCounts[v] ?? 0})</button>
          ))}
        </div>
        {data?.branches?.length > 1 && (
          <select id="spoc-unreg-branch" name="unregBranch" aria-label="Branch" value={branch} style={{ maxWidth: 160 }}
            onChange={(e) => { setBranch(e.target.value); setSection('ALL'); setPage(1); }}>
            <option value="ALL">All branches</option>
            {data.branches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        )}
        {sectionsAvailable.length > 0 && (
          <select id="spoc-unreg-section" name="unregSection" aria-label="Section" value={section} style={{ maxWidth: 150 }}
            onChange={(e) => { setSection(e.target.value); setPage(1); }}>
            <option value="ALL">All sections</option>
            {sectionsAvailable.map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
          </select>
        )}
        <select id="spoc-unreg-gender" name="unregGender" aria-label="Gender" value={gender} style={{ maxWidth: 140 }}
          onChange={(e) => { setGender(e.target.value); setPage(1); }}>
          <option value="ALL">All genders</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
        <select id="spoc-unreg-mobile" name="unregMobile" aria-label="Mobile" value={mobileFilter} style={{ maxWidth: 155 }}
          onChange={(e) => { setMobileFilter(e.target.value); setPage(1); }}>
          <option value="ALL">All mobiles</option>
          <option value="YES">With mobile</option>
          <option value="NO">Missing mobile</option>
        </select>
        <input id="spoc-unreg-search" name="unregSearch" type="search" placeholder="Name, JNTU, mobile, section…" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search students" style={{ maxWidth: 240 }} />
        {hasFilters && (
          <button type="button" className="cd-btn cd-btn--ghost" onClick={clearFilters}>Clear</button>
        )}
        <button type="button" className="cd-btn cd-btn--ghost" onClick={load}>Refresh</button>
        <button type="button" className="cd-btn cd-btn--green" onClick={downloadExcel} disabled={!filtered.length}>Excel ({filtered.length})</button>
        <button type="button" className="cd-btn" onClick={downloadPdf} disabled={!filtered.length}>PDF ({filtered.length})</button>
      </div>

      <div className="cd-table-wrap">
        <table className="cd-table">
          <thead>
            <tr><th>#</th><th>Student</th><th>JNTU No</th><th>Branch</th><th>Year</th><th>Section</th><th>Gender</th><th>Mobile</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan="8" className="cd-empty">{data === null ? 'Loading…' : 'No students match. Everyone here has registered for an event.'}</td></tr>
            ) : shown.map((r, i) => (
              <tr key={r.email || `${r.jntu}-${i}`}>
                <td>{(Math.min(page, pages) - 1) * pageSize + i + 1}</td>
                <td className="cd-wrap"><strong>{r.name}</strong><div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email}</div></td>
                <td>{r.jntu || '-'}</td>
                <td>{r.branch}</td>
                <td>{ordinal(r.year)}</td>
                <td>{r.section || '-'}</td>
                <td>{normGender(r.gender)}</td>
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
