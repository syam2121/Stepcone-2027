import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { notify } from '../../../utils/notify';
import './AdminReferrals.css';

const API = `${BASE}stepcone_backend/admin_api/index.php`;
const pct = (n, t) => (t > 0 ? Math.min(100, Math.round((n / t) * 100)) : 0);
const when = (s) => (s ? new Date(String(s).replace(' ', 'T')).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const photoSrc = (p) => (p && /[/.]/.test(p) ? p : null);

async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); notify(`${what} copied.`, 'ok'); }
  catch { window.prompt(`Copy ${what}:`, text); }
}

function Bar({ value, target, tone }) {
  const p = pct(value, target);
  return (
    <div className={`rf-bar${tone ? ` rf-bar--${tone}` : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={value} aria-label={`${value} of ${target}`}>
      <span style={{ width: `${p}%` }} />
    </div>
  );
}

export default function AdminReferrals() {
  const [members, setMembers] = useState([]);
  const [totals, setTotals] = useState({ overall_target: 1000, external: 0, gmrit: 0, all_external_signups: 0, member_target_sum: 0 });
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [fMember, setFMember] = useState('');
  const [fType, setFType] = useState('');
  const [fSearch, setFSearch] = useState('');
  const [reveal, setReveal] = useState({});          // member id -> PIN visible
  const [sortBy, setSortBy] = useState('order');     // order | progress
  const [busy, setBusy] = useState(false);
  const [editTotal, setEditTotal] = useState(null);  // null = not editing
  const [selectedIds, setSelectedIds] = useState([]);

  const loadOverview = useCallback(async () => {
    try {
      const r = await axios.get(`${API}?action=referrals_overview`);
      if (r.data?.ok) { setMembers(r.data.members || []); setTotals(r.data.totals || {}); }
      else notify(r.data?.error || 'Could not load referrals.', 'error');
    } catch (e) { notify(e?.response?.data?.error || 'Could not load referrals.', 'error'); }
    finally { setLoading(false); }
  }, []);

  const loadRows = useCallback(async () => {
    setRowsLoading(true);
    try {
      const r = await axios.get(`${API}?action=referrals_list`, { params: { code: fMember, type: fType, q: fSearch.trim() } });
      if (r.data?.ok) setRows(r.data.rows || []);
    } catch { notify('Could not load the referral list.', 'error'); }
    finally { setRowsLoading(false); }
  }, [fMember, fType, fSearch]);

  useEffect(() => { loadOverview(); }, [loadOverview]);
  useEffect(() => { const t = setTimeout(loadRows, 250); return () => clearTimeout(t); }, [loadRows]);

  const refresh = () => { loadOverview(); loadRows(); };

  const post = async (action, payload, okMsg) => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}?action=${action}`, payload);
      if (!r.data?.ok) { notify(r.data?.error || 'That did not work.', 'error'); return null; }
      if (okMsg) notify(okMsg, 'ok');
      await loadOverview();
      return r.data;
    } catch (e) { notify(e?.response?.data?.error || 'That did not work.', 'error'); return null; }
    finally { setBusy(false); }
  };

  const resetPin = async (m) => {
    if (!window.confirm(`Give ${m.name} a new PIN? The old PIN stops working straight away.`)) return;
    const r = await post('referral_pin_reset', { id: m.id }, null);
    if (r?.pin) { setReveal((v) => ({ ...v, [m.id]: true })); notify(`New PIN for ${m.name}: ${r.pin}`, 'ok'); }
  };

  const saveTarget = async (m, value) => {
    const t = Number(value);
    if (!Number.isInteger(t) || t < 0) { notify('Enter a whole number, 0 or more.', 'error'); return; }
    if (t !== m.target) await post('referral_member_save', { id: m.id, target: t }, `${m.name}: target is now ${t}.`);
  };

  const saveOverall = async () => {
    const t = Number(editTotal);
    if (!Number.isInteger(t) || t < 0) { notify('Enter a whole number, 0 or more.', 'error'); return; }
    const r = await post('referral_settings_save', { overall_target: t }, `Overall target is now ${t}.`);
    if (r) setEditTotal(null);
  };

  const deleteReferrals = async (ids, label) => {
    const clean = (ids || []).map((x) => Number(x)).filter((x) => x > 0);
    if (!clean.length) return;
    if (!window.confirm(`Delete ${label || `${clean.length} referral record${clean.length === 1 ? '' : 's'}`}? This cannot be undone.`)) return;
    const r = await post('referral_delete', { ids: clean }, `Deleted ${clean.length} referral record${clean.length === 1 ? '' : 's'}.`);
    if (r) {
      setSelectedIds((prev) => prev.filter((id) => !clean.includes(id)));
      await loadRows();
    }
  };

  const allVisibleSelected = rows.length > 0 && rows.every((r) => selectedIds.includes(Number(r.id)));
  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(rows.map((r) => Number(r.id)));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...rows.map((r) => Number(r.id))]);
      setSelectedIds(Array.from(merged));
    }
  };
  const toggleOne = (id) => {
    const n = Number(id);
    setSelectedIds((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]));
  };

  const memberText = (m) => (
    `STEPCONE 2027 referral\nName: ${m.name}\nReferral code: ${m.code_display}\nPIN: ${m.pin}\nCheck your progress: ${window.location.origin}${BASE}council-referrals\n` +
    `Target: ${m.target} students from other colleges. Share your code; they enter it (optional) when they sign up.`
  );

  const exportCsv = async () => {
    try {
      const r = await axios.get(`${API}?action=referral_export`, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(r.data);
      a.download = 'stepcone_referrals.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch { notify('Could not export.', 'error'); }
  };

  const shown = useMemo(() => {
    const list = [...members];
    if (sortBy === 'progress') list.sort((a, b) => b.external - a.external || a.id - b.id);
    return list;
  }, [members, sortBy]);

  const active = members.filter((m) => m.active);
  const onTrack = active.filter((m) => m.external >= m.target).length;
  const paidTotal = members.reduce((s, m) => s + m.paid, 0);
  const memberName = (code) => members.find((m) => m.code === code)?.name || '';

  return (
    <div className="rf">
      <div className="rf-top">
        <div>
          <h2 className="rf-h">Student council referrals</h2>
          <p className="rf-sub">Each of the {members.length || 14} council members has a 4-digit referral code and a different 4-digit PIN. Students from other colleges enter the code (optional) when they sign up.</p>
        </div>
        <div className="rf-top-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={refresh} disabled={loading || busy}>Refresh</button>
          <button type="button" className="cd-btn" onClick={exportCsv}>Export CSV</button>
        </div>
      </div>

      <section className="rf-total" aria-label="Overall target">
        <div className="rf-total-head">
          <div>
            <div className="rf-eyebrow">Overall target · students from other colleges</div>
            <div className="rf-big"><b>{totals.external}</b><span> / {totals.overall_target}</span><em>{pct(totals.external, totals.overall_target)}%</em></div>
          </div>
          <div className="rf-total-edit">
            {editTotal === null ? (
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditTotal(String(totals.overall_target))}>Change target</button>
            ) : (
              <>
                <input className="rf-num" type="number" min="0" value={editTotal} onChange={(e) => setEditTotal(e.target.value)} aria-label="Overall target" />
                <button type="button" className="cd-btn" onClick={saveOverall} disabled={busy}>Save</button>
                <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditTotal(null)}>Cancel</button>
              </>
            )}
          </div>
        </div>
        <Bar value={totals.external} target={totals.overall_target} tone="big" />
        <div className="rf-kpis">
          <div><b>{totals.overall_target - totals.external > 0 ? totals.overall_target - totals.external : 0}</b><span>still to reach</span></div>
          <div><b>{totals.gmrit}</b><span>GMRIT students referred</span></div>
          <div><b>{paidTotal}</b><span>referred externals who paid</span></div>
          <div><b>{totals.all_external_signups}</b><span>all external sign-ups (any source)</span></div>
          <div><b>{onTrack} / {active.length}</b><span>members at their target</span></div>
          <div><b>{totals.member_target_sum}</b><span>sum of member targets</span></div>
        </div>
      </section>

      <div className="rf-toolbar">
        <span className="rf-eyebrow">Council members</span>
        <div className="rf-seg" role="group" aria-label="Order">
          <button type="button" className={sortBy === 'order' ? 'is-on' : ''} onClick={() => setSortBy('order')}>Council order</button>
          <button type="button" className={sortBy === 'progress' ? 'is-on' : ''} onClick={() => setSortBy('progress')}>Most referrals</button>
        </div>
      </div>

      {loading ? <p className="rf-sub">Loading…</p> : (
        <div className="rf-grid">
          {shown.map((m) => {
            const p = pct(m.external, m.target);
            const src = photoSrc(m.photo);
            return (
              <article key={m.id} className={`rf-card${m.active ? '' : ' is-off'}`}>
                <header className="rf-card-head">
                  <div className="rf-ph">{src ? <img src={src} alt="" loading="lazy" /> : <span>{m.name.slice(0, 1)}</span>}</div>
                  <div className="rf-who">
                    <h3>{m.name}</h3>
                    <p>{m.designation}{m.active ? '' : ' · switched off'}</p>
                  </div>
                  <div className="rf-pct" title="Progress to this member's target">{p}%</div>
                </header>

                <div className="rf-code-row">
                  <button type="button" className="rf-code" onClick={() => copy(m.code_display, 'Referral code')} title="Copy referral code">{m.code_display}</button>
                  <span className="rf-pin">
                    <span className="rf-pin-label">PIN</span>
                    <button type="button" className="rf-pin-val" onClick={() => setReveal((v) => ({ ...v, [m.id]: !v[m.id] }))} title={reveal[m.id] ? 'Hide PIN' : 'Show PIN'}>
                      {reveal[m.id] ? m.pin : '••••'}
                    </button>
                  </span>
                </div>

                <Bar value={m.external} target={m.target} />
                <div className="rf-nums">
                  <span><b>{m.external}</b> / {m.target} from other colleges</span>
                  <span>{m.gmrit} GMRIT · {m.paid} paid</span>
                </div>
                <div className="rf-meta">
                  <span title="When this member last opened the referral page with their PIN">Last PIN use: {when(m.last_seen)}{m.views ? ` · ${m.views}×` : ''}</span>
                  {m.locked ? <span className="rf-lock">PIN locked (5 wrong tries)</span> : null}
                </div>

                <div className="rf-actions">
                  <label className="rf-target">
                    <span>Target</span>
                    <input type="number" min="0" defaultValue={m.target} key={`${m.id}-${m.target}`} onBlur={(e) => saveTarget(m, e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label={`Target for ${m.name}`} />
                  </label>
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => { setFMember(m.code); document.getElementById('rf-list')?.scrollIntoView({ behavior: 'smooth' }); }}>View referrals</button>
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => copy(memberText(m), 'Member details')}>Copy details</button>
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => resetPin(m)} disabled={busy}>New PIN</button>
                  {m.locked ? <button type="button" className="cd-btn cd-btn--ghost" onClick={() => post('referral_member_save', { id: m.id, unlock: true }, 'Unlocked.')} disabled={busy}>Unlock</button> : null}
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => post('referral_member_save', { id: m.id, active: m.active ? 0 : 1 }, m.active ? 'Code switched off.' : 'Code switched on.')} disabled={busy}>
                    {m.active ? 'Switch off' : 'Switch on'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section id="rf-list" className="rf-list" aria-label="All referrals">
        <div className="rf-toolbar">
          <span className="rf-eyebrow">All referrals · {rows.length}{rowsLoading ? ' …' : ''}</span>
          <div className="rf-filters">
            {selectedIds.length > 0 && (
              <button
                type="button"
                className="cd-btn cd-btn--danger"
                disabled={busy}
                onClick={() => deleteReferrals(selectedIds, `${selectedIds.length} selected referral record${selectedIds.length === 1 ? '' : 's'}`)}
              >
                Delete Selected ({selectedIds.length})
              </button>
            )}
            <select value={fMember} onChange={(e) => setFMember(e.target.value)} aria-label="Council member">
              <option value="">All members</option>
              {members.map((m) => <option key={m.id} value={m.code}>{m.name}</option>)}
            </select>
            <select value={fType} onChange={(e) => setFType(e.target.value)} aria-label="Type">
              <option value="">All students</option>
              <option value="external">Other colleges</option>
              <option value="gmrit">GMRIT</option>
            </select>
            <input type="search" value={fSearch} onChange={(e) => setFSearch(e.target.value)} placeholder="Search name, email, mobile, college" aria-label="Search referrals" />
          </div>
        </div>
        <div className="cd-table-wrap rf-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th style={{ width: 34 }}><input type="checkbox" aria-label="Select all visible referrals" checked={allVisibleSelected} onChange={toggleAllVisible} /></th>
                <th>#</th><th>Student</th><th>College</th><th>Email</th><th>Mobile</th><th>Referred by</th><th>Type</th><th>Paid</th><th>Signed up</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={11} className="rf-empty">{rowsLoading ? 'Loading…' : 'No referrals yet.'}</td></tr>}
              {rows.map((r, i) => {
                const rid = Number(r.id);
                return (
                <tr key={rid}>
                  <td><input type="checkbox" aria-label={`Select referral ${r.email}`} checked={selectedIds.includes(rid)} onChange={() => toggleOne(rid)} /></td>
                  <td>{rows.length - i}</td>
                  <td>{r.name || '—'}</td>
                  <td>{r.college || (r.affiliated === '1' ? 'GMRIT' : '—')}</td>
                  <td>{r.email}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.mobile ? <a className="ap-phone-link" href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : '—'}</td>
                  <td>{r.member || memberName(r.code) || r.code}</td>
                  <td>{r.affiliated === '1' ? 'GMRIT' : 'Other college'}</td>
                  <td>{Number(r.paid) ? 'Yes' : 'No'}</td>
                  <td>{when(r.created)}</td>
                  <td className="cd-row-actions">
                    <button type="button" className="cd-no" disabled={busy} onClick={() => deleteReferrals([rid], `referral for ${r.name || r.email}`)}>Delete</button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
