import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { notify } from '../../../utils/notify';

const CONTENT_FILES = ['siteConfig', 'events', 'aboutTeam', 'aboutDev'];

export default function AdminSystem() {
  const [subTab, setSubTab] = useState('health'); // health | db | snapshots | audit | security
  const [loading, setLoading] = useState(false);

  // Admin password change
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [savingAdminPwd, setSavingAdminPwd] = useState(false);

  // Health & Site Switch
  const [health, setHealth] = useState(null);
  const [siteOn, setSiteOn] = useState(true);
  const [testingSmtp, setTestingSmtp] = useState(false);

  // Audit Log
  const [auditLines, setAuditLines] = useState([]);

  // Snapshots
  const [snapName, setSnapName] = useState('siteConfig');
  const [snapshots, setSnapshots] = useState([]);

  // DB Browser
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState('');
  const [dbData, setDbData] = useState({ columns: [], rows: [], total: 0, page: 1, limit: 25, editable: false, pk: 'id' });
  const [dbSearch, setDbSearch] = useState('');
  const [editRow, setEditRow] = useState(null);

  const loadHealth = useCallback(async (withSmtp = false) => {
    if (withSmtp) setTestingSmtp(true);
    else setLoading(true);
    try {
      const [st, hl] = await Promise.allSettled([
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=status`),
        axios.get(`${BASE}stepcone_backend/health.php${withSmtp ? '?smtp=1' : ''}`),
      ]);
      if (st.status === 'fulfilled' && st.value.data?.ok) {
        setSiteOn(!!st.value.data.site_on);
      }
      if (hl.status === 'fulfilled') {
        setHealth(hl.value.data);
      }
    } catch {
      notify('Could not run health check.', 'error');
    } finally {
      setLoading(false);
      setTestingSmtp(false);
    }
  }, []);

  const toggleSite = async () => {
    const next = !siteOn;
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=site`, { on: next });
      if (res.data?.ok) {
        setSiteOn(!!res.data.site_on);
        notify(`Public website is now ${res.data.site_on ? 'LIVE' : 'OFFLINE (maintenance)'}.`, 'ok');
      }
    } catch {
      notify('Could not toggle site switch.', 'error');
    }
  };

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=audit_log`);
      setAuditLines(res.data?.lines || []);
    } catch {
      notify('Could not load audit log.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSnapshots = useCallback(async (name) => {
    setLoading(true);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=content_history&name=${encodeURIComponent(name)}`);
      setSnapshots(res.data?.versions || res.data?.history || []);
    } catch {
      notify('Could not load content snapshots.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const restoreSnapshot = async (versionId) => {
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=content_restore`, {
        name: snapName,
        file: versionId,
      });
      if (res.data?.ok) {
        notify(`Restored ${snapName} from snapshot ${versionId}.`, 'ok');
        loadSnapshots(snapName);
      } else {
        notify(res.data?.error || 'Restore failed.', 'error');
      }
    } catch {
      notify('Restore failed.', 'error');
    }
  };

  const loadTables = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=tables`);
      const list = res.data?.tables || [];
      setTables(list);
      if (list.length && !selectedTable) setSelectedTable(list[0].name);
    } catch {
      notify('Could not list DB tables.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedTable]);

  const loadRows = useCallback(async (table, page = 1, q = '') => {
    if (!table) return;
    setLoading(true);
    try {
      const url = `${BASE}stepcone_backend/admin_api/index.php?action=rows&table=${encodeURIComponent(table)}&page=${page}&limit=25&q=${encodeURIComponent(q)}`;
      const res = await axios.get(url);
      if (res.data?.ok) {
        setDbData({
          columns: res.data.columns || [],
          rows: res.data.rows || [],
          total: Number(res.data.total || 0),
          page: Number(res.data.page || 1),
          limit: Number(res.data.limit || 25),
          editable: !!res.data.editable,
          pk: res.data.pk || 'id',
        });
      }
    } catch {
      notify('Could not fetch table rows.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'health') loadHealth(false);
    if (subTab === 'audit') loadAudit();
    if (subTab === 'snapshots') loadSnapshots(snapName);
    if (subTab === 'db') loadTables();
  }, [subTab, snapName, loadHealth, loadAudit, loadSnapshots, loadTables]);

  useEffect(() => {
    if (subTab === 'db' && selectedTable) {
      loadRows(selectedTable, 1, dbSearch);
    }
  }, [subTab, selectedTable, dbSearch, loadRows]);

  const saveDbRow = async (e) => {
    e.preventDefault();
    if (!editRow) return;
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=update`, {
        table: selectedTable,
        id: editRow.id,
        fields: editRow.fields,
        expected: editRow.expected,
      });
      if (res.data?.ok) {
        notify('Database row updated.', 'ok');
        setEditRow(null);
        loadRows(selectedTable, dbData.page, dbSearch);
      } else {
        notify(res.data?.error || 'Update rejected.', 'error');
      }
    } catch {
      notify('Update failed.', 'error');
    }
  };

  const changeAdminPassword = async (e) => {
    e.preventDefault();
    if (!pwdForm.current_password || pwdForm.new_password.length < 8) {
      notify('New admin password must be at least 8 characters.', 'error');
      return;
    }
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      notify('New passwords do not match.', 'error');
      return;
    }
    setSavingAdminPwd(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=change_admin_password`, {
        current_password: pwdForm.current_password,
        new_password: pwdForm.new_password,
      });
      if (res.data?.ok && res.data?.token) {
        try { localStorage.setItem('adminToken', res.data.token); } catch { /* ignore */ }
        setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
        notify('Admin portal password updated & session token refreshed.', 'ok');
      } else {
        notify(res.data?.error || 'Could not update password.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.error || 'Password update failed.', 'error');
    } finally {
      setSavingAdminPwd(false);
    }
  };

  return (
    <div>
      <div className="ap-page-head">
        <div>
          <h1>System Health, Snapshots & DB Browser</h1>
          <p className="ap-page-sub">Verify server/SMTP health, toggle site availability, roll back JSON edits, and inspect database tables.</p>
        </div>
        <div className="cd-actions">
          <button
            type="button"
            className={`cd-btn ${siteOn ? 'cd-btn--danger' : 'cd-btn--green'}`}
            onClick={toggleSite}
          >
            {siteOn ? 'Take Site Offline' : 'Bring Site Live'}
          </button>
        </div>
      </div>

      <div className="cd-tabs">
        <button type="button" className={`cd-tab ${subTab === 'health' ? 'is-active' : ''}`} onClick={() => setSubTab('health')}>
          Health & SMTP
        </button>
        <button type="button" className={`cd-tab ${subTab === 'snapshots' ? 'is-active' : ''}`} onClick={() => setSubTab('snapshots')}>
          Config Snapshots
        </button>
        <button type="button" className={`cd-tab ${subTab === 'db' ? 'is-active' : ''}`} onClick={() => setSubTab('db')}>
          DB Table Browser
        </button>
        <button type="button" className={`cd-tab ${subTab === 'audit' ? 'is-active' : ''}`} onClick={() => setSubTab('audit')}>
          Admin Audit Log
        </button>
        <button type="button" className={`cd-tab ${subTab === 'security' ? 'is-active' : ''}`} onClick={() => setSubTab('security')}>
          Portal Security
        </button>
      </div>

      {subTab === 'health' && (
        <div className="cd-card">
          <div className="cd-head">
            <div>
              <h2>Live Backend Diagnostics</h2>
              <p className="cd-sub">Checks database connectivity, storage permissions, disk space, and live PHPMailer SMTP credentials.</p>
            </div>
            <div className="cd-actions">
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => loadHealth(false)} disabled={loading}>Refresh Health</button>
              <button type="button" className="cd-btn" onClick={() => loadHealth(true)} disabled={testingSmtp}>
                {testingSmtp ? 'Testing SMTP...' : 'Run Live SMTP Test'}
              </button>
            </div>
          </div>

          {health && (
            <div>
              <div className="cd-kpis">
                <div className="cd-kpi">
                  <p className="cd-kpi-label">Overall Status</p>
                  <p className="cd-kpi-val">{String(health.status || 'ok').toUpperCase()}</p>
                  <p className="cd-kpi-sub">PHP {health.php}</p>
                </div>
                <div className="cd-kpi">
                  <p className="cd-kpi-label">Mails Sent Today</p>
                  <p className="cd-kpi-val">{health.mail_today ?? 0}</p>
                  <p className="cd-kpi-sub">
                    {health.mail_test
                      ? (typeof health.mail_test === 'string'
                          ? health.mail_test
                          : 'SMTP probes tested below')
                      : 'Click Run Live SMTP Test'}
                  </p>
                </div>
                <div className="cd-kpi">
                  <p className="cd-kpi-label">Last Backup</p>
                  <p className="cd-kpi-val" style={{ fontSize: '1.05rem' }}>{health.last_backup || 'None recorded'}</p>
                  <p className="cd-kpi-sub">{health.time}</p>
                </div>
              </div>

              {health.mail_test && typeof health.mail_test === 'object' && (
                <div className="cd-table-wrap" style={{ marginBottom: 14 }}>
                  <table className="cd-table">
                    <thead>
                      <tr>
                        <th>SMTP Probe</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(health.mail_test.ports || {}).map(([host, res]) => (
                        <tr key={host}>
                          <td><strong>Port {host}</strong></td>
                          <td><span className={`cd-badge ${res === 'reachable' ? 'cd-badge--ok' : 'cd-badge--rejected'}`}>{String(res)}</span></td>
                        </tr>
                      ))}
                      {Object.entries(health.mail_test.accounts || {}).map(([acct, res]) => (
                        <tr key={acct}>
                          <td><strong>Account ({acct})</strong></td>
                          <td className="cd-wrap">{String(res)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {health.checks && (
                <div className="cd-table-wrap">
                  <table className="cd-table">
                    <thead>
                      <tr>
                        <th>Subsystem</th>
                        <th>Status / Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(health.checks).map(([k, v]) => (
                        <tr key={k}>
                          <td><strong>{k}</strong></td>
                          <td className="cd-wrap">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {Array.isArray(health.warnings) && health.warnings.length > 0 && (
                <div className="cd-error" style={{ marginTop: 14 }}>
                  <strong>Warnings:</strong> {health.warnings.join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'snapshots' && (
        <div className="cd-card">
          <div className="cd-toolbar">
            <label htmlFor="sys-snap-name">
              Config Document
              <select id="sys-snap-name" name="snapName" value={snapName} onChange={(e) => setSnapName(e.target.value)}>
                {CONTENT_FILES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
          </div>
          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  <th>Snapshot ID</th>
                  <th>Saved At</th>
                  <th>Size</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.length === 0 ? (
                  <tr><td colSpan={4} className="cd-empty">No backup snapshots recorded for {snapName} yet.</td></tr>
                ) : (
                  snapshots.map((s) => {
                    const ver = typeof s === 'string' ? s : (s.version || s.id || s.file || '');
                    return (
                      <tr key={ver}>
                        <td><code>{ver}</code></td>
                        <td>{s.mtime || s.saved_at || s.time || '-'}</td>
                        <td>{s.bytes || s.size ? `${s.bytes || s.size} B` : '-'}</td>
                        <td className="cd-row-actions">
                          <button type="button" className="cd-yes" onClick={() => restoreSnapshot(ver)}>
                            Restore Version
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'db' && (
        <div className="cd-card">
          <div className="cd-grid" style={{ marginBottom: 14 }}>
            <label htmlFor="sys-db-table">
              Database Table
              <select id="sys-db-table" name="selectedTable" value={selectedTable} onChange={(e) => setSelectedTable(e.target.value)}>
                {tables.map((t) => (
                  <option key={t.name} value={t.name}>{t.name} ({t.rows} rows)</option>
                ))}
              </select>
            </label>
            <label htmlFor="sys-db-search">
              Search Rows
              <input id="sys-db-search" name="dbSearch" type="search" placeholder="Filter table rows..." value={dbSearch} onChange={(e) => setDbSearch(e.target.value)} />
            </label>
          </div>

          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  {dbData.columns.slice(0, 8).map((c) => <th key={c}>{c}</th>)}
                  {dbData.editable && <th>Edit</th>}
                </tr>
              </thead>
              <tbody>
                {dbData.rows.length === 0 ? (
                  <tr><td colSpan={9} className="cd-empty">{loading ? 'Loading...' : 'No rows found.'}</td></tr>
                ) : (
                  dbData.rows.map((r, i) => (
                    <tr key={r[dbData.pk] ?? i}>
                      {dbData.columns.slice(0, 8).map((c) => (
                        <td key={c} className="cd-wrap">{String(r[c] ?? '')}</td>
                      ))}
                      {dbData.editable && (
                        <td className="cd-row-actions">
                          <button
                            type="button"
                            onClick={() => setEditRow({ id: r[dbData.pk], fields: { ...r }, expected: { ...r } })}
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {dbData.total > dbData.limit && (
            <div className="ap-pager">
              <span>Page {dbData.page} · {dbData.total} total rows</span>
              <div className="ap-pager-btns">
                <button type="button" disabled={dbData.page <= 1} onClick={() => loadRows(selectedTable, dbData.page - 1, dbSearch)}>Prev</button>
                <button type="button" disabled={dbData.page * dbData.limit >= dbData.total} onClick={() => loadRows(selectedTable, dbData.page + 1, dbSearch)}>Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'audit' && (
        <div className="cd-card">
          <div className="cd-head">
            <div>
              <h2>Recent Admin Audit Entries ({auditLines.length})</h2>
              <p className="cd-sub">Latest admin logins, status approvals, config saves, and table edits.</p>
            </div>
            <button type="button" className="cd-btn cd-btn--ghost" onClick={loadAudit} disabled={loading}>Refresh</button>
          </div>
          <div className="ap-log-box">
            {auditLines.length ? auditLines.join('\n') : 'No audit entries logged yet.'}
          </div>
        </div>
      )}

      {subTab === 'security' && (
        <div className="cd-card">
          <div className="cd-head">
            <div>
              <h2>Change Admin Portal Password</h2>
              <p className="cd-sub">Updates the bcrypt admin password stored in backend <code>config.php</code> and issues a fresh session token.</p>
            </div>
          </div>
          <form onSubmit={changeAdminPassword} style={{ maxWidth: 440, display: 'grid', gap: 12 }}>
            <label htmlFor="adm-cur-pwd">
              Current Password
              <input id="adm-cur-pwd" type="password" required value={pwdForm.current_password}
                onChange={(e) => setPwdForm((p) => ({ ...p, current_password: e.target.value }))} />
            </label>
            <label htmlFor="adm-new-pwd">
              New Password (min 8 characters)
              <input id="adm-new-pwd" type="password" required minLength={8} value={pwdForm.new_password}
                onChange={(e) => setPwdForm((p) => ({ ...p, new_password: e.target.value }))} />
            </label>
            <label htmlFor="adm-conf-pwd">
              Confirm New Password
              <input id="adm-conf-pwd" type="password" required minLength={8} value={pwdForm.confirm_password}
                onChange={(e) => setPwdForm((p) => ({ ...p, confirm_password: e.target.value }))} />
            </label>
            <div className="cd-actions">
              <button type="submit" className="cd-btn" disabled={savingAdminPwd}>
                {savingAdminPwd ? 'Updating Password…' : 'Update Admin Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editRow && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true">
          <form className="sc-modal" style={{ maxHeight: '88vh', overflowY: 'auto' }} onSubmit={saveDbRow}>
            <h2>Edit Row #{editRow.id} ({selectedTable})</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              {Object.keys(editRow.fields).map((col) => (
                col === dbData.pk ? null : (
                  <label key={col} htmlFor={`db-edit-${col}`}>
                    {col}
                    <input
                      id={`db-edit-${col}`}
                      name={col}
                      value={editRow.fields[col] ?? ''}
                      onChange={(e) => setEditRow((prev) => ({
                        ...prev,
                        fields: { ...prev.fields, [col]: e.target.value },
                      }))}
                    />
                  </label>
                )
              ))}
            </div>
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setEditRow(null)}>Cancel</button>
              <button type="submit" className="cd-btn">Save Row</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
