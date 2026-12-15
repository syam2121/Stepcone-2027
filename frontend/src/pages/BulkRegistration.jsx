// College bulk registration: one coordinator registers 10 or more students from another college for the
// General Registration pass at a group discount (15% for 10-19 students, 25% for 20 or more), and pays once.
// The server checks the list again and works out the real price (backend/utils/bulk_reg.php).
import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar.jsx';
import FooterDetails from '../components/FooterDetails.jsx';
import { BASE } from '../utils/paths.js';
import { passPrices, bulkTiers, bulkQuote, rupees, BULK_MAX } from '../utils/passPrices.js';
import { getSiteConfig, useContentVersion } from '../utils/contentOverride.js';
import './BulkRegistration.css';

const BRANCHES = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'OTHERS'];
const blank = () => ({ name: '', email: '', mobile: '', branch: '', year: '', gender: '' });
const filled = (s) => Object.values(s).some((v) => String(v).trim() !== '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function rowProblems(s) {
  const p = [];
  if (!s.name.trim()) p.push('name');
  if (!EMAIL.test(s.email.trim())) p.push('email');
  else if (/@(gmrit\.edu\.in|gmritdu\.edu\.in)$/i.test(s.email.trim())) p.push('GMRIT email');
  if (!/^[6-9]\d{9}$/.test(s.mobile.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))) p.push('mobile');
  if (!s.branch) p.push('branch');
  if (!s.year) p.push('year');
  if (!s.gender) p.push('gender');
  return p;
}

export default function BulkRegistration() {
  useContentVersion();
  const cfg = getSiteConfig() || {};
  const open = cfg?.registrations?.generalOpen !== false && cfg?.registrations?.bulkOpen !== false;
  const prices = passPrices();
  const tiers = bulkTiers();
  const minimum = Math.min(...tiers.map((t) => t.min));

  const [coord, setCoord] = useState({ college: '', city: '', coordinatorName: '', coordinatorRole: 'Faculty', coordinatorEmail: '', coordinatorMobile: '' });
  const [pkg, setPkg] = useState('pass');
  // optional student-council referral code (4 digits): every student in the paid group counts for that member
  const [referral, setReferral] = useState(() => (new URLSearchParams(window.location.search).get('ref') || '').replace(/\D/g, '').slice(0, 4));
  const [refInfo, setRefInfo] = useState({ state: 'idle', name: '' });
  useEffect(() => {
    if (referral.length < 4) { setRefInfo({ state: 'idle', name: '' }); return undefined; }
    setRefInfo({ state: 'checking', name: '' });
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const res = await axios.get(`${BASE}stepcone_backend/referral_check.php`, { params: { code: referral } });
        if (!stale) setRefInfo(res.data && res.data.valid ? { state: 'ok', name: res.data.name } : { state: 'bad', name: '' });
      } catch { if (!stale) setRefInfo({ state: 'idle', name: '' }); }
    }, 400);
    return () => { stale = true; clearTimeout(t); };
  }, [referral]);
  const [rows, setRows] = useState(() => Array.from({ length: minimum }, blank));
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const formRef = useRef(null);
  const dataRef = useRef(null);

  const used = rows.filter(filled);
  const count = used.length;
  const q = bulkQuote(count, pkg === 'stay');
  const nextTier = [...tiers].reverse().find((t) => count < t.min);
  const badRows = useMemo(() => rows.map((s) => (filled(s) ? rowProblems(s) : [])), [rows]);

  const setRow = (i, k, v) => setRows((r) => r.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const addRows = (n) => setRows((r) => [...r, ...Array.from({ length: n }, blank)].slice(0, BULK_MAX));
  const removeRow = (i) => setRows((r) => (r.length > 1 ? r.filter((_, j) => j !== i) : [blank()]));

  const submit = async (e) => {
    e.preventDefault();
    setShowProblems(true);
    const local = [];
    if (coord.college.trim().length < 3) local.push('Enter the college name.');
    if (coord.coordinatorName.trim().length < 2) local.push('Enter the coordinator\'s name.');
    if (!EMAIL.test(coord.coordinatorEmail.trim())) local.push('Enter the coordinator\'s email (the receipt goes there).');
    if (!/^[6-9]\d{9}$/.test(coord.coordinatorMobile.replace(/\D/g, '').slice(-10))) local.push('Enter the coordinator\'s 10-digit mobile number.');
    if (referral && (referral.length !== 4 || refInfo.state === 'bad')) local.push('The referral code is not valid. Check it, or leave it blank.');
    badRows.forEach((p, i) => { if (p.length) local.push(`Student ${i + 1}: check ${p.join(', ')}.`); });
    if (count < minimum) local.push(`Add at least ${minimum} students (you have ${count}).`);
    if (local.length) { setErrors(local); window.scrollTo({ top: document.getElementById('br-errors')?.offsetTop - 90 || 0, behavior: 'smooth' }); return; }

    const payload = { ...coord, referral, package: pkg, students: used.map((s) => ({ ...s, mobile: s.mobile.replace(/\D/g, '').slice(-10) })) };
    setBusy(true); setErrors([]);
    try {
      const { data } = await axios.post(`${BASE}stepcone_backend/bulk_check.php`, payload);
      if (!data?.ok) { setErrors(data?.errors?.length ? data.errors : [data?.error || 'Please check the details.']); setBusy(false); return; }
      if (data.quote && data.quote.total !== q.total) {
        // the server's price wins; this only happens if prices changed while the page was open
        if (!window.confirm(`The total is ${rupees(data.quote.total)} (${data.quote.percent}% off). Continue to payment?`)) { setBusy(false); return; }
      }
      dataRef.current.value = JSON.stringify(payload);
      formRef.current.submit();
    } catch {
      setErrors(['Could not reach the server. Check your connection and try again.']);
      setBusy(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="br-page">
        <header className="br-head">
          <p className="br-eyebrow">STEPCONE 2027 · 29 &amp; 30 January · GMRIT, Rajam</p>
          <h1>College Bulk Registration</h1>
          <p className="br-sub">Register your college's students for the General Registration pass in one go, and save more the bigger your group.</p>
          <div className="br-tiers">
            {[...tiers].reverse().map((t) => (
              <div key={t.min} className="br-tier">
                <span className="br-tier-pct">{t.percent}% off</span>
                <span className="br-tier-min">{t.min}+ students</span>
                <span className="br-tier-prices">
                  Pass only <b>{rupees(Math.round(prices.passOnly * (100 - t.percent) / 100))}</b> <s>{rupees(prices.passOnly)}</s>
                  <br />With stay <b>{rupees(Math.round(prices.withStay * (100 - t.percent) / 100))}</b> <s>{rupees(prices.withStay)}</s>
                </span>
                <span className="br-tier-note">per student</span>
              </div>
            ))}
          </div>
        </header>

        {!open ? (
          <section className="br-card br-closed"><h2>Bulk registration is closed right now</h2><p>Please check back later or contact the help desk.</p></section>
        ) : (
          <form className="br-form" onSubmit={submit} noValidate>
            <section className="br-card">
              <h2><span>1</span> College and coordinator</h2>
              <p className="br-hint">The coordinator pays once for everyone and gets the receipt and the full list by email.</p>
              <div className="br-grid">
                <label>College name<input value={coord.college} onChange={(e) => setCoord({ ...coord, college: e.target.value })} placeholder="Full name of your college" maxLength={200} required /></label>
                <label>City / district<input value={coord.city} onChange={(e) => setCoord({ ...coord, city: e.target.value })} placeholder="Optional" maxLength={80} /></label>
                <label>Coordinator name<input value={coord.coordinatorName} onChange={(e) => setCoord({ ...coord, coordinatorName: e.target.value })} maxLength={120} required /></label>
                <label>Coordinator is a
                  <select value={coord.coordinatorRole} onChange={(e) => setCoord({ ...coord, coordinatorRole: e.target.value })}>
                    <option>Faculty</option><option>Student</option>
                  </select>
                </label>
                <label>Coordinator email<input type="email" value={coord.coordinatorEmail} onChange={(e) => setCoord({ ...coord, coordinatorEmail: e.target.value })} placeholder="Receipt goes here" required /></label>
                <label>Coordinator mobile<input type="tel" inputMode="numeric" value={coord.coordinatorMobile} onChange={(e) => setCoord({ ...coord, coordinatorMobile: e.target.value })} placeholder="10-digit number" required /></label>
                <label>
                  <span>Referral code <span className="br-opt">Optional</span></span>
                  <input inputMode="numeric" maxLength={4} value={referral} onChange={(e) => setReferral(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4-digit code" className={refInfo.state === 'bad' ? 'is-bad' : ''} aria-describedby="br-ref-hint" />
                  <span id="br-ref-hint" className={`br-ref br-ref--${refInfo.state}`} role="status">
                    {refInfo.state === 'ok' ? `Referred by ${refInfo.name}` : refInfo.state === 'bad' ? 'This code is not valid. Check it, or leave it blank.'
                      : refInfo.state === 'checking' ? 'Checking the code…' : 'From a STEPCONE student council member, if you have one.'}
                  </span>
                </label>
              </div>
            </section>

            <section className="br-card">
              <h2><span>2</span> Pass for everyone</h2>
              <div className="br-pkgs" role="radiogroup" aria-label="Pass">
                {[{ id: 'pass', title: 'Pass only', base: prices.passOnly, text: 'Entry to STEPCONE on both days (no stay).' },
                  { id: 'stay', title: 'With stay', base: prices.withStay, text: 'Entry on both days plus on-campus stay and food.' }].map((p) => {
                  const qq = bulkQuote(Math.max(count, minimum), p.id === 'stay');
                  return (
                    <label key={p.id} className={`br-pkg${pkg === p.id ? ' is-on' : ''}`}>
                      <input type="radio" name="pkg" value={p.id} checked={pkg === p.id} onChange={() => setPkg(p.id)} />
                      <span className="br-pkg-title">{p.title}</span>
                      <span className="br-pkg-price"><b>{rupees(qq.perHead)}</b> <s>{rupees(p.base)}</s> <em>per student</em></span>
                      <span className="br-pkg-text">{p.text}</span>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="br-card">
              <div className="br-row-head">
                <h2><span>3</span> Students <small>{count} added</small></h2>
                <div className="br-actions">
                  <button type="button" className="br-btn br-btn--ghost" onClick={() => addRows(5)}>+ 5 rows</button>
                  <button type="button" className="br-btn br-btn--ghost" onClick={() => addRows(1)}>+ Add student</button>
                </div>
              </div>
              <p className="br-hint">Only students from your college (not GMRIT). Each student gets their pass and sign-in details by email. Leave unused rows empty.</p>
              <div className="br-table-wrap">
                <table className="br-table">
                  <thead><tr><th>#</th><th>Full name</th><th>Email</th><th>Mobile</th><th>Branch</th><th>Year</th><th>Gender</th><th aria-label="Remove" /></tr></thead>
                  <tbody>
                    {rows.map((s, i) => {
                      const bad = showProblems ? badRows[i] : [];
                      const cls = (k) => (bad.some((b) => b.toLowerCase().includes(k)) ? 'is-bad' : '');
                      return (
                        <tr key={i}>
                          <td className="br-num">{i + 1}</td>
                          <td><input className={cls('name')} value={s.name} onChange={(e) => setRow(i, 'name', e.target.value)} aria-label={`Student ${i + 1} name`} /></td>
                          <td><input className={cls('email')} type="email" value={s.email} onChange={(e) => setRow(i, 'email', e.target.value.trim())} aria-label={`Student ${i + 1} email`} /></td>
                          <td><input className={cls('mobile')} type="tel" inputMode="numeric" value={s.mobile} onChange={(e) => setRow(i, 'mobile', e.target.value)} aria-label={`Student ${i + 1} mobile`} /></td>
                          <td><select className={cls('branch')} value={s.branch} onChange={(e) => setRow(i, 'branch', e.target.value)} aria-label={`Student ${i + 1} branch`}><option value="">—</option>{BRANCHES.map((b) => <option key={b}>{b}</option>)}</select></td>
                          <td><select className={cls('year')} value={s.year} onChange={(e) => setRow(i, 'year', e.target.value)} aria-label={`Student ${i + 1} year`}><option value="">—</option>{[1, 2, 3, 4].map((y) => <option key={y} value={y}>{y}</option>)}</select></td>
                          <td><select className={cls('gender')} value={s.gender} onChange={(e) => setRow(i, 'gender', e.target.value)} aria-label={`Student ${i + 1} gender`}><option value="">—</option><option value="M">M</option><option value="F">F</option></select></td>
                          <td><button type="button" className="br-x" onClick={() => removeRow(i)} aria-label={`Remove student ${i + 1}`} title="Remove">×</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <div id="br-errors">
              {errors.length > 0 && (
                <div className="br-errors" role="alert">
                  <strong>Please fix these before paying:</strong>
                  <ul>{errors.slice(0, 12).map((x) => <li key={x}>{x}</li>)}</ul>
                  {errors.length > 12 && <p>…and {errors.length - 12} more.</p>}
                </div>
              )}
            </div>

            <section className="br-summary" aria-live="polite">
              <div className="br-sum-nums">
                <div><span>Students</span><b>{count}</b></div>
                <div><span>Discount</span><b>{q.percent ? `${q.percent}%` : '—'}</b></div>
                <div><span>Per student</span><b>{rupees(q.perHead)}</b></div>
                <div className="br-sum-total"><span>Total</span><b>{rupees(q.total)}</b></div>
              </div>
              <p className="br-sum-note">
                {count < minimum
                  ? `Add ${minimum - count} more student${minimum - count === 1 ? '' : 's'} to unlock the ${tiers[tiers.length - 1].percent}% group price.`
                  : nextTier
                    ? `You save ${rupees(q.saved)}. Add ${nextTier.min - count} more for ${nextTier.percent}% off.`
                    : `You save ${rupees(q.saved)} on the full price.`}
              </p>
              <button type="submit" className="br-btn br-pay" disabled={busy || count < minimum}>
                {busy ? 'Checking…' : `Check and pay ${rupees(q.total)}`}
              </button>
            </section>
          </form>
        )}

        <form ref={formRef} method="post" action={`${BASE}stepcone_backend/bulk_reg_gateway.php`} style={{ display: 'none' }}>
          <input ref={dataRef} type="hidden" name="data" />
        </form>
      </main>
      <FooterDetails />
    </>
  );
}
