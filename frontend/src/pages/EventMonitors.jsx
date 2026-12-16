// Event Monitors: the student council and the department SPOCs (faculty SPOC, student SPOC and co-SPOC of every
// branch). The data comes from aboutTeam.json (or the admin People tab).
// A short coloured line on the left of each SPOC card shows its branch; the legend above the cards explains the colours
// and filters them.
import { useEffect, useMemo, useState } from 'react';
import './AboutPage.css';
import './EventMonitors.css';
import aboutTeam from '../../public/Assets/aboutTeam.json';
import Navbar from '../Components/Navbar.jsx';
import FooterDetails from '../Components/FooterDetails.jsx';
import CrewCard from '../Components/CrewCard.jsx';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';
import { BASE } from '../utils/paths.js';

// council referral codes come from the database (backend/referral_codes.php); matched by photo file, then by name
const normName = (s) => String(s || '').toLowerCase().replace(/^(dr|mr|ms|mrs)\.?\s*/, '').replace(/[^a-z]/g, '');
const photoKey = (s) => String(s || '').split('/').pop().toLowerCase();

// CSE and its allied branches come first everywhere on this page, then the other departments
const BRANCHES = ['CSE', 'IT', 'AIML', 'AIDS', 'CIVIL', 'MECH', 'ECE', 'EEE'];
const CSE_ALLIED = ['CSE', 'IT', 'AIML', 'AIDS'];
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

const gridMod = (count, maxCols = 4) => {
  const c = Math.min(count || 0, maxCols);
  return c === 1 ? ' cc-grid--1' : c === 2 ? ' cc-grid--2' : c === 3 ? ' cc-grid--3' : c >= 8 ? ' cc-grid--8' : c >= 4 ? ' cc-grid--4' : '';
};

// Student council: one row per office, two cards in every row, on a laptop and on a phone alike.
const COUNCIL_TIERS = [
  { label: 'Presidents', cols: 2, match: (t) => t.startsWith('president') },
  { label: 'Vice-Presidents', cols: 2, match: (t) => t.startsWith('vice') },
  { label: 'General Secretaries', cols: 2, match: (t) => t.includes('general') },
  { label: 'Joint Secretaries 1', cols: 2, match: (t) => /joint secretary\s*1\b/.test(t) },
  { label: 'Joint Secretaries 2', cols: 2, match: (t) => /joint secretary\s*2\b/.test(t) },
  { label: 'Joint Secretaries 3', cols: 2, match: (t) => /joint secretary\s*3\b/.test(t) },
  { label: 'Joint Secretaries 4', cols: 2, match: (t) => /joint secretary\s*4\b/.test(t) },
];

export default function EventMonitors() {
  const contentVer = useContentVersion();
  const [branch, setBranch] = useState('ALL');
  useEffect(() => { refreshContentOverrides(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);

  const council = byRank(councilRank)(Array.isArray(aboutTeam.studentCouncil) ? aboutTeam.studentCouncil : []);
  const faculty = Array.isArray(aboutTeam.facultyRepresentatives) ? aboutTeam.facultyRepresentatives : [];
  const students = Array.isArray(aboutTeam.studentRepresentatives) ? aboutTeam.studentRepresentatives : [];

  const councilTiers = useMemo(() => COUNCIL_TIERS.map((tier) => ({
    label: tier.label,
    cols: tier.cols,
    items: council.filter((p) => tier.match(String(p.designation || '').toLowerCase())),
  })).filter((tier) => tier.items.length > 0), [contentVer, council.length]);

  // faculty SPOCs: CSE & allied first, each group in rank order; student SPOCs grouped by branch (SPOC first, then co-SPOC)
  const spocs = useMemo(() => [
    ...byRank((p) => (CSE_ALLIED.includes(branchOf(p.dept)) ? 0 : 10) + facultyRank(p))(faculty).filter((p) => branchOf(p.dept)).map((p) => ({ ...p, b: branchOf(p.dept), kind: 'faculty' })),
    ...BRANCHES.flatMap((b) => [
      ...students.filter((p) => branchOf(p.dept) === b && !isCo(p)).map((p) => ({ ...p, b, kind: 'student' })),
      ...students.filter((p) => branchOf(p.dept) === b && isCo(p)).map((p) => ({ ...p, b, kind: 'student' })),
    ]),
  ], [contentVer, faculty, students]);
  const shown = branch === 'ALL' ? spocs : spocs.filter((p) => p.b === branch);
  const shownFaculty = shown.filter((p) => p.kind === 'faculty');
  const shownStudents = shown.filter((p) => p.kind === 'student');

  const [refCodes, setRefCodes] = useState([]);
  useEffect(() => {
    let live = true;
    fetch(`${BASE}stepcone_backend/referral_codes.php`, { cache: 'no-cache' })
      .then((r) => r.json()).then((j) => { if (live && j && Array.isArray(j.codes)) setRefCodes(j.codes); })
      .catch(() => { /* no codes shown if the server cannot be reached */ });
    return () => { live = false; };
  }, []);
  const codeFor = (p) => {
    const byPhoto = refCodes.find((c) => c.photo && p.image && photoKey(c.photo) === photoKey(p.image));
    const byName = refCodes.find((c) => normName(c.name) === normName(p.name));
    return (byPhoto || byName || {}).code || '';
  };

  const card = (p, i, extra = {}) => (
    <CrewCard
      key={`${p.id ?? i}-${p.name}`}
      name={p.name}
      photo={photoFor(p.image)}
      badge={p.designation}
      lines={extra.lines ?? (p.role ? [p.role] : [])}
      email={p.mail}
      linkedin={p.linkedin}
      instagram={p.instagram}
      website={p.website}
      branch={extra.branch}
      uniformSocials={p.kind !== 'faculty'}
      referral={extra.council ? codeFor(p) : ''}
    />
  );

  return (
    <>
      <Navbar />
      <div className="about-page-shell crew-page monitors-page">
        <div className="about-main" style={{ position: 'relative', zIndex: 1 }}>
          <header className="crew-head">
            <p className="crew-eyebrow">STEPCONE 2027</p>
            <h1 className="crew-title">Event Monitors</h1>
            <p className="crew-sub">Student Council leadership and department SPOCs.</p>
          </header>

          {councilTiers.length > 0 && (
            <>
              <div className="w-100 px-4 px-md-5 pb-3">
                <h1 className="about-title text-center fs-2 border-bottom pb-3">Student Council</h1>
              </div>
              <div className="cc-tree">
                {councilTiers.map((tier, tIdx) => (
                  <div key={tier.label} className="cc-tree-node">
                    {tIdx > 0 && <div className="cc-tree-stem" aria-hidden="true" />}
                    <div className="cc-tree-pill">{tier.label}</div>
                    <div className={`cc-grid${gridMod(tier.items.length, tier.cols)}`}>
                      {tier.items.map((p, i) => card(p, i, { lines: [], council: true }))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="w-100 px-4 px-md-5 pb-3 pt-5">
            <h1 className="about-title text-center fs-2 border-bottom pb-3">Department SPOCs</h1>
          </div>
          <div className="mon-legend" role="group" aria-label="Filter SPOCs by branch">
            <button type="button" className={`mon-chip${branch === 'ALL' ? ' is-active' : ''}`} aria-pressed={branch === 'ALL'} onClick={() => setBranch('ALL')}>
              All
            </button>
            {BRANCHES.map((b) => (
              <button key={b} type="button" data-branch={b} className={`mon-chip mon-chip--branch${branch === b ? ' is-active' : ''}`} aria-pressed={branch === b} onClick={() => setBranch(branch === b ? 'ALL' : b)}>
                <span className="mon-swatch" aria-hidden="true" />{b}
              </button>
            ))}
          </div>

          <div className="cc-tree">
            {shownFaculty.length > 0 && (
              <div className="cc-tree-node">
                <h2 className="mon-sub">Faculty SPOCs <span>{shownFaculty.length}</span></h2>
                <div className={`cc-grid${gridMod(shownFaculty.length, 4)}`}>
                  {shownFaculty.map((p, i) => card(p, i, { branch: p.b, lines: [p.role] }))}
                </div>
              </div>
            )}

            {shownFaculty.length > 0 && shownStudents.length > 0 && (
              <div className="cc-tree-stem" aria-hidden="true" />
            )}

            {shownStudents.length > 0 && (
              <div className="cc-tree-node">
                <h2 className="mon-sub">Student SPOCs <span>{shownStudents.length}</span></h2>
                <div className={`cc-grid${gridMod(shownStudents.length, 8)}`}>
                  {shownStudents.map((p, i) => card(p, i, { branch: p.b, lines: [`${p.b} · Student`] }))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <FooterDetails />
    </>
  );
}
