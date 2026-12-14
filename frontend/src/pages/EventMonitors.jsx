// Event Monitors: the student council and the department SPOCs (faculty SPOC, student SPOC and co-SPOC of every
// branch), plus the student POCs of the central events. The data comes from aboutTeam.json (or the admin People tab).
// A short coloured line on the left of each SPOC card shows its branch; the legend above the cards explains the colours
// and filters them.
import { useEffect, useMemo, useState } from 'react';
import './AboutPage.css';
import './EventMonitors.css';
import aboutTeam from '../../public/Assets/aboutTeam.json';
import Navbar from '../components/Navbar.jsx';
import FooterDetails from '../components/FooterDetails.jsx';
import CrewCard from '../components/CrewCard.jsx';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';

const BRANCHES = ['CIVIL', 'MECH', 'ECE', 'EEE', 'CSE', 'IT', 'AIML', 'AIDS'];
const photoFor = (key) => (/[/.]/.test(key || '') ? key : null);
const branchOf = (dept = '') => {
  const first = String(dept).trim().split(/\s|\(/)[0].toUpperCase().replace(/&/g, '');
  return BRANCHES.includes(first) ? first : '';
};
// Hierarchy: faculty by rank (Professor, Associate Professor, Assistant Professor); council by office
// (President, Vice-President, General Secretary, Joint Secretary 1-4). Within one level the saved order is kept.
const facultyRank = (p) => {
  const r = `${p.role || ''} ${p.designation || ''}`.toLowerCase();
  return /associate/.test(r) ? 1 : /assistant/.test(r) ? 2 : /professor/.test(r) ? 0 : 3;
};
const councilRank = (p) => {
  const t = String(p.designation || '').toLowerCase();
  if (t.startsWith('president')) return 1;
  if (t.startsWith('vice')) return 2;
  if (t.includes('general')) return 3;
  const m = t.match(/joint secretary\s*(\d)/);
  return m ? 3 + Number(m[1]) : 20;
};
const byRank = (rank) => (list) => list.map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
const isCo = (p) => /co/i.test(String(p.designation || '').replace(/spoc/i, ''));

export default function EventMonitors() {
  useContentVersion();
  const [branch, setBranch] = useState('ALL');
  useEffect(() => { refreshContentOverrides(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);

  const council = byRank(councilRank)(Array.isArray(aboutTeam.studentCouncil) ? aboutTeam.studentCouncil : []);
  const faculty = Array.isArray(aboutTeam.facultyRepresentatives) ? aboutTeam.facultyRepresentatives : [];
  const students = Array.isArray(aboutTeam.studentRepresentatives) ? aboutTeam.studentRepresentatives : [];
  const central = Array.isArray(aboutTeam.centralSpocs) ? aboutTeam.centralSpocs : [];

  // faculty SPOCs follow the rank hierarchy; student SPOCs are grouped by branch (SPOC first, then co-SPOC)
  const spocs = useMemo(() => [
    ...byRank(facultyRank)(faculty).filter((p) => branchOf(p.dept)).map((p) => ({ ...p, b: branchOf(p.dept), kind: 'faculty' })),
    ...BRANCHES.flatMap((b) => [
      ...students.filter((p) => branchOf(p.dept) === b && !isCo(p)).map((p) => ({ ...p, b, kind: 'student' })),
      ...students.filter((p) => branchOf(p.dept) === b && isCo(p)).map((p) => ({ ...p, b, kind: 'student' })),
    ]),
  ], [faculty, students]);
  const shown = branch === 'ALL' ? spocs : spocs.filter((p) => p.b === branch);
  const shownFaculty = shown.filter((p) => p.kind === 'faculty');
  const shownStudents = shown.filter((p) => p.kind === 'student');

  const card = (p, i, extra = {}) => (
    <CrewCard
      key={`${p.id ?? i}-${p.name}`}
      name={p.name}
      photo={photoFor(p.image)}
      badge={p.designation}
      lines={extra.lines || [p.role]}
      email={p.mail}
      showEmail={p.kind === 'faculty'}
      phone={p.phone}
      linkedin={p.linkedin}
      instagram={p.instagram}
      website={p.website}
      branch={extra.branch}
    />
  );

  return (
    <>
      <Navbar />
      <div className="about-page-shell crew-page monitors-page">
        <div className="about-main" style={{ position: 'relative', zIndex: 1 }}>
          <header className="crew-head">
            <p className="crew-eyebrow">STEPCONE 2027 · Event monitors</p>
            <h1 className="crew-title">The monitors of the fest</h1>
            <p className="crew-sub">The student council and the department SPOCs who keep every event on track.</p>
          </header>

          {council.length > 0 && (
            <>
              <div className="w-100 px-4 px-md-5 pb-4">
                <h1 className="about-title text-center fs-2 border-bottom pb-3">Student Council</h1>
              </div>
              <div className="cc-grid">
                {council.map((p, i) => card(p, i))}
              </div>
            </>
          )}

          <div className="w-100 px-4 px-md-5 pb-4 pt-5">
            <h1 className="about-title text-center fs-2 border-bottom pb-3">Department SPOCs</h1>
          </div>
          <div className="mon-legend" role="group" aria-label="Filter SPOCs by branch">
            <button type="button" className={`mon-chip${branch === 'ALL' ? ' is-active' : ''}`} aria-pressed={branch === 'ALL'} onClick={() => setBranch('ALL')}>
              All branches
            </button>
            {BRANCHES.map((b) => (
              <button key={b} type="button" data-branch={b} className={`mon-chip mon-chip--branch${branch === b ? ' is-active' : ''}`} aria-pressed={branch === b} onClick={() => setBranch(branch === b ? 'ALL' : b)}>
                <span className="mon-swatch" aria-hidden="true" />{b}
              </button>
            ))}
          </div>
          <p className="mon-hint">The coloured line on the left of a card shows the person's branch.</p>
          {shownFaculty.length > 0 && (
            <>
              <h2 className="mon-sub">Faculty SPOCs <span>{shownFaculty.length}</span></h2>
              <div className="cc-grid">
                {shownFaculty.map((p, i) => card(p, i, { branch: p.b, lines: [p.role] }))}
              </div>
            </>
          )}

          {shownStudents.length > 0 && (
            <>
              <h2 className="mon-sub">Student SPOCs <span>{shownStudents.length}</span></h2>
              <div className="cc-grid">
                {shownStudents.map((p, i) => card(p, i, { branch: p.b, lines: [`${p.b} · Student`] }))}
              </div>
            </>
          )}

          {central.length > 0 && (
            <>
              <div className="w-100 px-4 px-md-5 pb-4 pt-5">
                <h1 className="about-title text-center fs-2 border-bottom pb-3">Central Event POCs</h1>
              </div>
              <div className="cc-grid">
                {central.map((p, i) => card({ ...p, kind: 'student' }, i, { branch: branchOf(p.dept), lines: [p.role] }))}
              </div>
            </>
          )}
        </div>
      </div>
      <FooterDetails />
    </>
  );
}
