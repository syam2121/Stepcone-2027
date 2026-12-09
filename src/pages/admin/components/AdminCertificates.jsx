import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { notify } from '../../../utils/notify';
import { exportExcelSheet, exportPrintablePdf } from '../../../utils/exportTools';
import { loadEventsCatalog } from './eventsCatalog';
import { renderCertificateToCanvas, downloadCanvasPng } from '../../../utils/certificateCanvas';

const CERT_API = `${BASE}stepcone_backend/sc_certificates.php`;

const EMPTY_TEMPLATE = {
  event_name: 'DEFAULT',
  title: 'CERTIFICATE OF PARTICIPATION',
  subtitle: 'IS PROUDLY PRESENTED TO',
  body_text:
    'for active participation in {event} at STEPCONE 2027, organized by GMR Institute of Technology, Rajam on 29 & 30 January 2027.',
  accent_color: '#1d6fb8',
  secondary_color: '#1a7a34',
  bg_image: '',
  signatory_left: 'Dr. B. V. Suresh, Convenor',
  signatory_right: 'Dr. C. L. V. R. S. V. Prasad, Principal',
  layout: { nameY: 47, bodyY: 60, metaY: 72, footerY: 84, showBorder: true, showQrBadge: true },
};

export default function AdminCertificates() {
  const [subTab, setSubTab] = useState('recipients'); // recipients | studio
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState([]);
  const [templates, setTemplates] = useState({ DEFAULT: EMPTY_TEMPLATE });
  const [rows, setRows] = useState([]);

  // Filters
  const [eventFilter, setEventFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [attendanceFilter, setAttendanceFilter] = useState('ATTENDED'); // ATTENDED | ALL | ABSENT
  const [certFilter, setCertFilter] = useState('ALL'); // ALL | NOT_ISSUED | ISSUED | EMAILED | REVOKED
  const [search, setSearch] = useState('');

  // Selection & batch processing
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [sendingBatch, setSendingBatch] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  // Studio template editor state
  const [studioEvent, setStudioEvent] = useState('DEFAULT');
  const [draft, setDraft] = useState(EMPTY_TEMPLATE);
  const [savingTpl, setSavingTpl] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const studioCanvasRef = useRef(null);

  // Modal preview for single recipient
  const [previewRow, setPreviewRow] = useState(null);
  const previewCanvasRef = useRef(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, certRes] = await Promise.all([
        loadEventsCatalog(),
        axios.get(`${CERT_API}?action=list_data`),
      ]);
      setCatalog(catRes?.flatEvents || []);
      if (certRes.data?.status === 'success') {
        const tpls = certRes.data.templates || { DEFAULT: EMPTY_TEMPLATE };
        setTemplates(tpls);
        setRows(Array.isArray(certRes.data.rows) ? certRes.data.rows : []);
        setSelectedIds(new Set());
      } else {
        notify(certRes.data?.message || 'Could not load certificates data.', 'error');
      }
    } catch {
      notify('Could not load certificates module.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Sync studio draft when selected template event changes
  useEffect(() => {
    const base = templates[studioEvent] || templates.DEFAULT || EMPTY_TEMPLATE;
    setDraft({
      ...EMPTY_TEMPLATE,
      ...base,
      event_name: studioEvent,
      layout: { ...EMPTY_TEMPLATE.layout, ...(base.layout || {}) },
    });
  }, [studioEvent, templates]);

  // Live Studio Canvas Preview
  useEffect(() => {
    if (subTab !== 'studio' || !studioCanvasRef.current) return;
    renderCertificateToCanvas(studioCanvasRef.current, draft, {
      recipient_name: 'K. Thanmai Sri',
      Eventname: studioEvent === 'DEFAULT' ? 'WebNova – The AI × Web Innovation Hackathon' : studioEvent,
      branch: 'CSE',
      college: 'GMR Institute of Technology, Rajam',
      cert_id: 'SC27-DEMO-2027',
    });
  }, [subTab, draft, studioEvent]);

  // Modal Recipient Preview
  useEffect(() => {
    if (!previewRow || !previewCanvasRef.current) return;
    const tpl = templates[previewRow.Eventname] || templates.DEFAULT || EMPTY_TEMPLATE;
    renderCertificateToCanvas(previewCanvasRef.current, tpl, {
      recipient_name: previewRow.name || previewRow.email,
      Eventname: previewRow.Eventname,
      branch: previewRow.Branch,
      college: previewRow.College,
      cert_id: previewRow.cert_id || 'SC27-PENDING',
      issued_at: previewRow.issued_at,
    });
  }, [previewRow, templates]);

  const eventDeptMap = useMemo(() => {
    const m = new Map();
    catalog.forEach((ev) => m.set(ev.name, ev.dept || ''));
    return m;
  }, [catalog]);

  const deptNames = useMemo(() => [...new Set(catalog.map((e) => e.dept).filter(Boolean))], [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (eventFilter !== 'ALL' && r.Eventname !== eventFilter) return false;
      if (deptFilter !== 'ALL' && eventDeptMap.get(r.Eventname) !== deptFilter) return false;
      const isAtt = Number(r.attended || 0) === 1;
      if (attendanceFilter === 'ATTENDED' && !isAtt) return false;
      if (attendanceFilter === 'ABSENT' && isAtt) return false;

      const hasCert = Boolean(r.cert_id);
      const isRevoked = r.cert_status === 'revoked';
      const isEmailed = Boolean(r.emailed_at);
      if (certFilter === 'NOT_ISSUED' && hasCert) return false;
      if (certFilter === 'ISSUED' && (!hasCert || isRevoked)) return false;
      if (certFilter === 'EMAILED' && !isEmailed) return false;
      if (certFilter === 'REVOKED' && !isRevoked) return false;

      if (!q) return true;
      return [r.name, r.email, r.Eventname, r.teamId, r.cert_id, r.Branch, r.College]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [rows, eventFilter, deptFilter, eventDeptMap, attendanceFilter, certFilter, search]);

  const eligibleAttendedFiltered = useMemo(
    () => filtered.filter((r) => Number(r.attended || 0) === 1),
    [filtered]
  );

  const metrics = useMemo(() => {
    const totalPaid = rows.length;
    const totalAttended = rows.filter((r) => Number(r.attended || 0) === 1).length;
    const issued = rows.filter((r) => r.cert_id && r.cert_status === 'issued').length;
    const emailed = rows.filter((r) => r.emailed_at).length;
    return { totalPaid, totalAttended, issued, emailed };
  }, [rows]);

  const toggleRowSelect = (row) => {
    if (Number(row.attended || 0) !== 1) {
      notify('Only participants marked Present (Attended) can receive certificates.', 'error');
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      return next;
    });
  };

  const selectAllAttended = () => {
    if (selectedIds.size === eligibleAttendedFiltered.length && eligibleAttendedFiltered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(eligibleAttendedFiltered.map((r) => r.id)));
    }
  };

  const runIssueAndSend = async (targetIds, sendMail = true) => {
    const ids = targetIds.filter(Boolean);
    if (!ids.length) {
      notify('Select at least one attended participant.', 'error');
      return;
    }
    setSendingBatch(true);
    try {
      // Pre-render high-resolution certificate PNGs for email attachments
      const images = {};
      if (sendMail && ids.length <= 40) {
        const offscreen = document.createElement('canvas');
        for (const id of ids) {
          const row = rows.find((r) => Number(r.id) === Number(id));
          if (!row) continue;
          const tpl = templates[row.Eventname] || templates.DEFAULT || EMPTY_TEMPLATE;
          const dataUrl = await renderCertificateToCanvas(offscreen, tpl, {
            recipient_name: row.name || row.email,
            Eventname: row.Eventname,
            branch: row.Branch,
            college: row.College,
            cert_id: row.cert_id || 'VERIFIED-AT-ISSUE',
          });
          if (dataUrl) images[String(id)] = dataUrl;
        }
      }

      const res = await axios.post(`${CERT_API}?action=issue_send`, {
        ids,
        send_mail: sendMail,
        images,
      });
      if (res.data?.status === 'success') {
        const d = res.data;
        const msg = sendMail
          ? `Issued ${d.issued} certificate(s), emailed ${d.emailed}.${d.mail_errors?.length ? ` (${d.mail_errors.length} email warning: ${d.mail_errors[0]})` : ''}`
          : `Generated ${d.issued} unique certificate ID(s).`;
        notify(msg, d.mail_errors?.length ? 'error' : 'ok');
        await loadAll();
      } else {
        notify(res.data?.message || 'Certificate generation failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Could not process certificates.', 'error');
    } finally {
      setSendingBatch(false);
    }
  };

  const toggleRevoke = async (certId, currentlyRevoked) => {
    try {
      const action = currentlyRevoked ? 'restore' : 'revoke';
      const res = await axios.post(`${CERT_API}?action=${action}`, { cert_id: certId });
      if (res.data?.status === 'success') {
        notify(currentlyRevoked ? `Restored ${certId}.` : `Revoked ${certId}.`, 'ok');
        loadAll();
      } else {
        notify(res.data?.message || 'Action failed.', 'error');
      }
    } catch {
      notify('Request failed.', 'error');
    }
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      const res = await axios.post(`${CERT_API}?action=save_template`, draft);
      if (res.data?.status === 'success') {
        setTemplates((prev) => ({ ...prev, [draft.event_name]: res.data.template }));
        notify(`Saved template for "${draft.event_name}".`, 'ok');
      } else {
        notify(res.data?.message || 'Could not save template.', 'error');
      }
    } catch {
      notify('Save template failed.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const uploadBgImage = async (file) => {
    if (!file) return;
    setUploadingBg(true);
    try {
      const fd = new FormData();
      fd.append('event_name', studioEvent);
      fd.append('bg_file', file);
      const res = await axios.post(`${CERT_API}?action=upload_bg`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.status === 'success') {
        setDraft((prev) => ({ ...prev, bg_image: res.data.bg_image }));
        notify('Background uploaded. Save template to apply.', 'ok');
      } else {
        notify(res.data?.message || 'Upload failed.', 'error');
      }
    } catch {
      notify('Background upload failed.', 'error');
    } finally {
      setUploadingBg(false);
    }
  };

  const exportExcel = () => {
    exportExcelSheet({
      title: 'STEPCONE 2027 - Certificate Distribution Ledger',
      subtitle: `${filtered.length} matching records`,
      columns: ['#', 'Cert ID', 'Recipient', 'Email', 'Event', 'Team ID', 'Branch', 'College', 'Attended', 'Status', 'Emailed At'],
      rows: filtered.map((r, i) => [
        i + 1,
        r.cert_id || '-',
        r.name,
        r.email,
        r.Eventname,
        r.teamId || '-',
        r.Branch || '-',
        r.College || '-',
        Number(r.attended || 0) === 1 ? 'Yes' : 'No',
        r.cert_status || 'not_issued',
        r.emailed_at || '-',
      ]),
      sheetName: 'Certificates',
      filename: 'Stepcone_Certificates_Ledger.xlsx',
    });
  };

  const exportPdf = () => {
    exportPrintablePdf({
      title: 'STEPCONE 2027 - Certificate Distribution Report',
      subtitle: `Issued: ${metrics.issued} | Emailed: ${metrics.emailed}`,
      columns: ['#', 'Cert ID', 'Name', 'Event', 'Branch', 'Attended', 'Status'],
      rows: filtered.slice(0, 600).map((r, i) => [
        i + 1,
        r.cert_id || '-',
        r.name,
        r.Eventname,
        r.Branch || '-',
        Number(r.attended || 0) === 1 ? 'Yes' : 'No',
        r.cert_status || 'not_issued',
      ]),
      onBusy: setBusyPdf,
    });
  };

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
          <h1>Certificate Studio &amp; Distribution</h1>
          <p className="ap-page-sub">
            Generate verifiable certificates (<code>SC27-XXXX-XXXX</code>) and email them strictly to participants marked <strong>Attended ✓</strong>.
          </p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={loadAll} disabled={loading}>Refresh</button>
          <a href={`${BASE}verify`} target="_blank" rel="noopener noreferrer" className="cd-btn cd-btn--ghost">Open Public Verifier ↗</a>
        </div>
      </div>

      <div className="cd-kpis">
        <div className="cd-kpi">
          <p className="cd-kpi-label">Eligible Attended</p>
          <p className="cd-kpi-val">{metrics.totalAttended}</p>
          <p className="cd-kpi-sub">out of {metrics.totalPaid} confirmed entries</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Certificates Issued</p>
          <p className="cd-kpi-val">{metrics.issued}</p>
          <p className="cd-kpi-sub">Active verifiable IDs</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Emailed to Participants</p>
          <p className="cd-kpi-val">{metrics.emailed}</p>
          <p className="cd-kpi-sub">Delivered with verify link</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Pending Certificates</p>
          <p className="cd-kpi-val">{Math.max(0, metrics.totalAttended - metrics.issued)}</p>
          <p className="cd-kpi-sub">Attended but not yet issued</p>
        </div>
      </div>

      <div className="cd-tabs">
        <button type="button" className={`cd-tab ${subTab === 'recipients' ? 'is-active' : ''}`} onClick={() => setSubTab('recipients')}>
          Attended Recipients &amp; Batch Mail ({filtered.length})
        </button>
        <button type="button" className={`cd-tab ${subTab === 'studio' ? 'is-active' : ''}`} onClick={() => setSubTab('studio')}>
          Template &amp; Placement Studio
        </button>
      </div>

      {subTab === 'recipients' && (
        <div className="cd-card">
          <div className="cd-toolbar">
            <select aria-label="Filter by department" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="ALL">All Departments</option>
              {deptNames.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <select aria-label="Filter by event" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
              <option value="ALL">All Events</option>
              {catalog.map((ev) => <option key={ev.name} value={ev.name}>{ev.name}</option>)}
            </select>

            <select aria-label="Filter by attendance" value={attendanceFilter} onChange={(e) => setAttendanceFilter(e.target.value)}>
              <option value="ATTENDED">Attended Only ✓ (Eligible)</option>
              <option value="ALL">All Paid Registrations</option>
              <option value="ABSENT">Unattended Only (Blocked)</option>
            </select>

            <select aria-label="Filter by certificate status" value={certFilter} onChange={(e) => setCertFilter(e.target.value)}>
              <option value="ALL">All Certificate States</option>
              <option value="NOT_ISSUED">Not Issued</option>
              <option value="ISSUED">Issued (Active)</option>
              <option value="EMAILED">Emailed</option>
              <option value="REVOKED">Revoked</option>
            </select>

            <input type="search" placeholder="Search name, email, event, SC27 ID…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="cd-actions" style={{ marginBottom: 14 }}>
            <button type="button" className="cd-btn cd-btn--ghost" onClick={selectAllAttended} disabled={!eligibleAttendedFiltered.length}>
              {selectedIds.size === eligibleAttendedFiltered.length && eligibleAttendedFiltered.length > 0
                ? 'Clear Selection'
                : `Select All Attended (${eligibleAttendedFiltered.length})`}
            </button>
            <button
              type="button"
              className="cd-btn cd-btn--green"
              disabled={sendingBatch || selectedIds.size === 0}
              onClick={() => runIssueAndSend([...selectedIds], true)}
            >
              {sendingBatch ? 'Generating & Sending…' : `Generate & Email Certificates (${selectedIds.size})`}
            </button>
            <button
              type="button"
              className="cd-btn cd-btn--ghost"
              disabled={sendingBatch || selectedIds.size === 0}
              onClick={() => runIssueAndSend([...selectedIds], false)}
            >
              Issue IDs Only ({selectedIds.size})
            </button>
            <button type="button" className="cd-btn cd-btn--ghost" onClick={exportExcel} disabled={!filtered.length}>Export Excel</button>
            <button type="button" className="cd-btn cd-btn--ghost" onClick={exportPdf} disabled={!filtered.length}>Export PDF</button>
          </div>

          <div className="cd-table-wrap">
            <table className="cd-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>Sel</th>
                  <th>Participant</th>
                  <th>Event</th>
                  <th>Branch / College</th>
                  <th>Attendance</th>
                  <th>Certificate ID</th>
                  <th>Email Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="cd-empty">Loading participant records…</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={8} className="cd-empty">No registrations match your filter. Mark attendance in Registrations or SPOC Dashboard first.</td></tr>
                ) : (
                  filtered.map((r) => {
                    const isAtt = Number(r.attended || 0) === 1;
                    const revoked = r.cert_status === 'revoked';
                    return (
                      <tr key={r.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(r.id)}
                            disabled={!isAtt}
                            title={isAtt ? 'Select for certificate' : 'Blocked: participant is not marked Present'}
                            onChange={() => toggleRowSelect(r)}
                          />
                        </td>
                        <td>
                          <strong>{r.name || '—'}</strong>
                          <div style={{ fontSize: '.76rem', color: '#637089' }}>{r.email}</div>
                        </td>
                        <td className="cd-wrap">
                          <strong>{r.Eventname}</strong>
                          <div style={{ fontSize: '.76rem', color: '#637089' }}>Team: {r.teamId || '—'}</div>
                        </td>
                        <td>
                          <div>{r.Branch || '—'}</div>
                          <div style={{ fontSize: '.76rem', color: '#637089' }}>{r.College || '—'}</div>
                        </td>
                        <td>
                          <span className={`cd-badge ${isAtt ? 'cd-badge--approved' : 'cd-badge--pending'}`}>
                            {isAtt ? 'Attended ✓' : 'Pending'}
                          </span>
                        </td>
                        <td>
                          {r.cert_id ? (
                            <span className={`cd-badge ${revoked ? 'cd-badge--rejected' : 'cd-badge--ok'}`}>
                              {r.cert_id}{revoked ? ' (Revoked)' : ''}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '.82rem' }}>Not issued</span>
                          )}
                        </td>
                        <td>
                          {r.emailed_at ? (
                            <span className="cd-badge cd-badge--approved">Sent</span>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '.8rem' }}>—</span>
                          )}
                        </td>
                        <td className="cd-row-actions">
                          <button type="button" onClick={() => setPreviewRow(r)}>Preview</button>
                          {isAtt && (
                            <button type="button" disabled={sendingBatch} onClick={() => runIssueAndSend([r.id], true)}>
                              {r.cert_id ? 'Resend Mail' : 'Issue & Mail'}
                            </button>
                          )}
                          {r.cert_id && (
                            <button type="button" className={revoked ? '' : 'is-danger'} onClick={() => toggleRevoke(r.cert_id, revoked)}>
                              {revoked ? 'Restore' : 'Revoke'}
                            </button>
                          )}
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

      {subTab === 'studio' && (
        <div className="ap-split">
          <form className="cd-card" onSubmit={saveTemplate}>
            <div className="cd-head">
              <div>
                <h2>Design &amp; Text Placement</h2>
                <p className="cd-sub" style={{ marginBottom: 0 }}>Placeholders: <code>{'{name}'}</code>, <code>{'{event}'}</code>, <code>{'{branch}'}</code>, <code>{'{college}'}</code>, <code>{'{cert_id}'}</code></p>
              </div>
              <button type="submit" className="cd-btn" disabled={savingTpl}>{savingTpl ? 'Saving…' : 'Save Template'}</button>
            </div>

            <div className="ap-modal-grid">
              <label className="ap-modal-full">
                Target Scope (Global Default or Specific Event)
                <select value={studioEvent} onChange={(e) => setStudioEvent(e.target.value)}>
                  <option value="DEFAULT">DEFAULT (Used by all events without override)</option>
                  {catalog.map((ev) => (
                    <option key={ev.name} value={ev.name}>
                      {ev.name} {templates[ev.name] ? '★ Custom' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Certificate Title
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
              </label>
              <label>
                Subtitle Line
                <input value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} />
              </label>

              <label className="ap-modal-full">
                Citation Body Copy
                <textarea rows={3} value={draft.body_text} onChange={(e) => setDraft({ ...draft, body_text: e.target.value })} required />
              </label>

              <label>
                Left Signatory
                <input value={draft.signatory_left} onChange={(e) => setDraft({ ...draft, signatory_left: e.target.value })} />
              </label>
              <label>
                Right Signatory
                <input value={draft.signatory_right} onChange={(e) => setDraft({ ...draft, signatory_right: e.target.value })} />
              </label>

              <label>
                Primary Accent Color
                <input type="color" value={draft.accent_color} style={{ height: 38, padding: 2 }}
                  onChange={(e) => setDraft({ ...draft, accent_color: e.target.value })} />
              </label>
              <label>
                Secondary Accent Color
                <input type="color" value={draft.secondary_color} style={{ height: 38, padding: 2 }}
                  onChange={(e) => setDraft({ ...draft, secondary_color: e.target.value })} />
              </label>

              <div className="ap-modal-full" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
                <label className="cd-btn cd-btn--ghost" style={{ cursor: 'pointer', display: 'inline-flex', padding: '7px 14px' }}>
                  {uploadingBg ? 'Uploading Background…' : 'Upload Custom Template Image'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                    onChange={(e) => { uploadBgImage(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {draft.bg_image && (
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDraft({ ...draft, bg_image: '' })}>
                    Use Clean Built-in Frame
                  </button>
                )}
              </div>

              <div className="ap-modal-full" style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
                <label className="cd-check">
                  <input type="checkbox" checked={draft.layout?.showBorder !== false}
                    onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showBorder: e.target.checked } })} />
                  <span>Draw Ornamental Border</span>
                </label>
                <label className="cd-check">
                  <input type="checkbox" checked={draft.layout?.showQrBadge !== false}
                    onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showQrBadge: e.target.checked } })} />
                  <span>Show Certificate Verification Pill</span>
                </label>
              </div>

              <label>
                Recipient Name Position Y ({draft.layout?.nameY ?? 47}%)
                <input type="range" min={25} max={65} value={draft.layout?.nameY ?? 47}
                  onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, nameY: Number(e.target.value) } })} />
              </label>
              <label>
                Body Copy Position Y ({draft.layout?.bodyY ?? 60}%)
                <input type="range" min={45} max={75} value={draft.layout?.bodyY ?? 60}
                  onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, bodyY: Number(e.target.value) } })} />
              </label>
              <label>
                Verification Pill Y ({draft.layout?.metaY ?? 72}%)
                <input type="range" min={58} max={82} value={draft.layout?.metaY ?? 72}
                  onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, metaY: Number(e.target.value) } })} />
              </label>
              <label>
                Signatories Y ({draft.layout?.footerY ?? 84}%)
                <input type="range" min={72} max={92} value={draft.layout?.footerY ?? 84}
                  onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, footerY: Number(e.target.value) } })} />
              </label>
            </div>
          </form>

          <div className="cd-card">
            <div className="cd-head">
              <div>
                <h2>Live Certificate Preview</h2>
                <p className="cd-sub" style={{ marginBottom: 0 }}>Exact 1600 × 1131 image generated for emails &amp; public verification.</p>
              </div>
              <button
                type="button"
                className="cd-btn cd-btn--ghost"
                onClick={() => downloadCanvasPng(studioCanvasRef.current, `STEPCONE2027_${studioEvent.replace(/\s+/g, '_')}_Sample.png`)}
              >
                Download Sample PNG
              </button>
            </div>
            <canvas
              ref={studioCanvasRef}
              style={{ width: '100%', height: 'auto', borderRadius: 12, border: '1px solid #cbd5e1', display: 'block', background: '#fff' }}
            />
          </div>
        </div>
      )}

      {previewRow && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setPreviewRow(null); }}>
          <div className="sc-modal sc-modal--wide">
            <div className="ap-modal-head">
              <div>
                <h2 style={{ margin: 0 }}>{previewRow.name || previewRow.email}</h2>
                <p style={{ margin: '4px 0 0', fontSize: '.84rem', color: '#475569' }}>
                  {previewRow.Eventname} · {previewRow.cert_id || 'Not issued yet'}
                </p>
              </div>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPreviewRow(null)}>Close ✕</button>
            </div>
            <canvas
              ref={previewCanvasRef}
              style={{ width: '100%', height: 'auto', borderRadius: 12, border: '1px solid #cbd5e1', display: 'block', background: '#fff' }}
            />
            <div className="cd-actions" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="cd-btn"
                onClick={() => downloadCanvasPng(previewCanvasRef.current, `STEPCONE2027_${previewRow.cert_id || 'preview'}.png`)}
              >
                Download PNG Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
