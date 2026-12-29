import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { notify } from '../../../utils/notify';
import { exportExcelSheet, exportPrintablePdf } from '../../../utils/exportTools';
import { loadEventsCatalog, normalizeBranch } from './eventsCatalog';
import { DEFAULT_CERT_FIELDS, renderCertificateToCanvas, downloadCanvasPng } from '../../../utils/certificateCanvas';

const CERT_API = `${BASE}stepcone_backend/sc_certificates.php`;

const FIELD_META = [
  { key: 'recipient_name', label: 'Participant Name' },
  { key: 'event_name', label: 'Event Name' },
  { key: 'role_label', label: 'Award / Role' },
  { key: 'college', label: 'College' },
  { key: 'branch', label: 'Branch / Dept' },
  { key: 'team_name', label: 'Team Name' },
  { key: 'body_text', label: 'Body Copy' },
  { key: 'cert_id', label: 'Certificate ID' },
  { key: 'issued_date', label: 'Issued Date' },
];

const AWARD_PRESETS = ['PARTICIPATION', 'MERIT', '1ST PRIZE', '2ND PRIZE', '3RD PRIZE', 'WORKSHOP COMPLETION'];

function cloneDefaultFields() {
  return JSON.parse(JSON.stringify(DEFAULT_CERT_FIELDS));
}

const EMPTY_TEMPLATE = {
  event_name: 'DEFAULT',
  title: 'CERTIFICATE OF PARTICIPATION',
  subtitle: 'IS PROUDLY PRESENTED TO',
  body_text:
    'for active participation in {event} at STEPCONE 2027, organized by GMR Institute of Technology, Rajam on 29 & 30 January 2027.',
  accent_color: 'var(--ap-blue)',
  secondary_color: 'var(--ap-accent)',
  bg_image: '',
  signatory_left: 'Dr. B. V. Suresh, Convenor',
  signatory_right: 'Dr. C. L. V. R. S. V. Prasad, Principal',
  layout: {
    mode: 'builtin',
    nameY: 47,
    bodyY: 60,
    metaY: 72,
    footerY: 84,
    showBorder: true,
    showQrBadge: true,
    fields: cloneDefaultFields(),
  },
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
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [affFilter, setAffFilter] = useState('ALL'); // ALL | 1 | 0
  const [attendanceFilter, setAttendanceFilter] = useState('ATTENDED'); // ATTENDED | ALL | ABSENT
  const [certFilter, setCertFilter] = useState('ALL'); // ALL | NOT_ISSUED | ISSUED | EMAILED | REVOKED
  const [search, setSearch] = useState('');

  // Selection & batch processing
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [awardPreset, setAwardPreset] = useState('PARTICIPATION');
  const [customAward, setCustomAward] = useState('');
  const [sendingBatch, setSendingBatch] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testEmail, setTestEmail] = useState('admin@gmrit.edu.in');
  const [dispatchProgress, setDispatchProgress] = useState('');
  const [busyPdf, setBusyPdf] = useState(false);

  // Studio template & coordinate editor state
  const [studioEvent, setStudioEvent] = useState('DEFAULT');
  const [draft, setDraft] = useState(EMPTY_TEMPLATE);
  const [activeField, setActiveField] = useState('recipient_name');
  const [coordsJsonOpen, setCoordsJsonOpen] = useState(false);
  const [coordsJsonText, setCoordsJsonText] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const studioCanvasRef = useRef(null);

  // Modal preview for single recipient
  const [previewRow, setPreviewRow] = useState(null);
  const previewCanvasRef = useRef(null);

  const effectiveAward = (awardPreset === '__CUSTOM__' ? customAward.trim() : awardPreset) || 'PARTICIPATION';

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
    const baseLayout = base.layout || {};
    const mergedFields = {};
    Object.keys(DEFAULT_CERT_FIELDS).forEach((k) => {
      mergedFields[k] = { ...DEFAULT_CERT_FIELDS[k], ...(baseLayout.fields?.[k] || {}) };
    });
    setDraft({
      ...EMPTY_TEMPLATE,
      ...base,
      event_name: studioEvent,
      layout: {
        ...EMPTY_TEMPLATE.layout,
        ...baseLayout,
        fields: mergedFields,
      },
    });
  }, [studioEvent, templates]);

  // Live Studio Canvas Preview (with active-field crosshair marker in custom mode)
  useEffect(() => {
    if (subTab !== 'studio' || !studioCanvasRef.current) return;
    renderCertificateToCanvas(
      studioCanvasRef.current,
      draft,
      {
        recipient_name: 'K. Thanmai Sri',
        Eventname: studioEvent === 'DEFAULT' ? 'WebNova – The AI × Web Innovation Hackathon' : studioEvent,
        branch: 'AIML',
        college: 'GMR Institute of Technology, Rajam',
        team_name: 'Team Genesis',
        award_label: effectiveAward,
        cert_id: 'SC27-DEMO-2027',
      },
      draft.layout?.mode === 'custom' ? { highlightField: activeField } : {}
    );
  }, [subTab, draft, studioEvent, activeField, effectiveAward]);

  // Modal Recipient Preview
  useEffect(() => {
    if (!previewRow || !previewCanvasRef.current) return;
    const tpl = templates[previewRow.Eventname] || templates.DEFAULT || EMPTY_TEMPLATE;
    renderCertificateToCanvas(previewCanvasRef.current, tpl, {
      recipient_name: previewRow.name || previewRow.email,
      Eventname: previewRow.Eventname,
      branch: previewRow.Branch,
      college: previewRow.College,
      team_name: previewRow.Teamname || '',
      award_label: previewRow.award_label || effectiveAward,
      cert_id: previewRow.cert_id || 'SC27-PENDING',
      issued_at: previewRow.issued_at,
    });
  }, [previewRow, templates, effectiveAward]);

  const eventDeptMap = useMemo(() => {
    const m = new Map();
    catalog.forEach((ev) => m.set(ev.name, ev.dept || ''));
    return m;
  }, [catalog]);

  const deptNames = useMemo(() => [...new Set(catalog.map((e) => e.dept).filter(Boolean))], [catalog]);
  const branchOptions = useMemo(() => [...new Set(rows.map((r) => normalizeBranch(r.Branch)).filter((v) => v && v !== 'UNKNOWN'))].sort(), [rows]);
  const certEventOptions = useMemo(() => catalog.filter((e) => deptFilter === 'ALL' || e.dept === deptFilter), [catalog, deptFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (eventFilter !== 'ALL' && r.Eventname !== eventFilter) return false;
      if (deptFilter !== 'ALL' && eventDeptMap.get(r.Eventname) !== deptFilter) return false;
      if (branchFilter !== 'ALL' && normalizeBranch(r.Branch) !== branchFilter) return false;
      if (yearFilter !== 'ALL' && String(r.Term || '').replace(/[^0-9]/g, '') !== yearFilter) return false;
      if (affFilter !== 'ALL' && String(r.Affiliated ?? '1') !== affFilter) return false;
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
      return [r.name, r.email, r.mobile, r.Eventname, r.teamId, r.Teamname, r.cert_id, r.Branch, r.College]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [rows, eventFilter, deptFilter, branchFilter, yearFilter, affFilter, eventDeptMap, attendanceFilter, certFilter, search]);

  const eligibleAttendedFiltered = useMemo(
    () => filtered.filter((r) => Number(r.attended || 0) === 1),
    [filtered]
  );

  const unemailedAttendedFiltered = useMemo(
    () => eligibleAttendedFiltered.filter((r) => !r.emailed_at && r.cert_status !== 'revoked'),
    [eligibleAttendedFiltered]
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

  const selectUnemailedAttended = () => {
    setSelectedIds(new Set(unemailedAttendedFiltered.map((r) => r.id)));
  };

  const sendTestCertificate = async () => {
    if (!studioCanvasRef.current) return;
    setSendingTest(true);
    try {
      const image = studioCanvasRef.current.toDataURL('image/png');
      const res = await axios.post(`${CERT_API}?action=test_send`, {
        recipient_email: testEmail.trim(),
        event_name: studioEvent,
        award_label: effectiveAward,
        recipient_name: 'Admin Preview Participant',
        image,
      });
      if (res.data?.status === 'success') {
        notify(res.data.message || `Test certificate sent to ${testEmail}`, 'ok');
      } else {
        notify(res.data?.message || 'Test email failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Test certificate send failed.', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  // Exact two-phase pipeline: allocate real SC27 IDs first, render high-res PNG with real SC27 ID, then dispatch in chunks.
  const runIssueAndSend = async (targetIds, sendMail = true) => {
    const ids = targetIds.filter(Boolean);
    if (!ids.length) {
      notify('Select at least one attended participant.', 'error');
      return;
    }
    setSendingBatch(true);
    setDispatchProgress('Generating SC27 certificate IDs…');
    try {
      const prepRes = await axios.post(`${CERT_API}?action=prepare_ids`, {
        ids,
        award_label: effectiveAward,
      });
      if (prepRes.data?.status !== 'success' || !Array.isArray(prepRes.data.items)) {
        notify(prepRes.data?.message || 'Could not prepare certificate IDs.', 'error');
        return;
      }
      const preparedItems = prepRes.data.items;

      if (!sendMail) {
        notify(`Generated ${preparedItems.length} unique SC27 certificate ID(s).`, 'ok');
        await loadAll();
        return;
      }

      const offscreen = document.createElement('canvas');
      let totalIssued = 0;
      let totalMailed = 0;
      const allMailErrors = [];
      const CHUNK = 6;

      for (let i = 0; i < preparedItems.length; i += CHUNK) {
        const slice = preparedItems.slice(i, i + CHUNK);
        setDispatchProgress(`Rendering & emailing ${i + 1}–${Math.min(i + slice.length, preparedItems.length)} of ${preparedItems.length}…`);
        const images = {};
        const sliceIds = [];
        for (const item of slice) {
          sliceIds.push(item.id);
          const tpl = templates[item.Eventname] || templates.DEFAULT || EMPTY_TEMPLATE;
          const dataUrl = await renderCertificateToCanvas(offscreen, tpl, {
            recipient_name: item.recipient_name,
            Eventname: item.Eventname,
            branch: item.branch,
            college: item.college,
            team_name: item.team_name,
            award_label: item.award_label || effectiveAward,
            cert_id: item.cert_id,
            issued_at: item.issued_at,
          });
          if (dataUrl) images[String(item.id)] = dataUrl;
        }

        const sendRes = await axios.post(`${CERT_API}?action=issue_send`, {
          ids: sliceIds,
          send_mail: true,
          award_label: effectiveAward,
          images,
        });
        if (sendRes.data?.status === 'success') {
          totalIssued += Number(sendRes.data.issued || 0);
          totalMailed += Number(sendRes.data.emailed || 0);
          if (Array.isArray(sendRes.data.mail_errors)) {
            allMailErrors.push(...sendRes.data.mail_errors);
          }
        }
      }

      const msg = `Issued ${totalIssued} certificate(s), emailed ${totalMailed}.${allMailErrors.length ? ` (${allMailErrors.length} email warning: ${allMailErrors[0]})` : ''}`;
      notify(msg, allMailErrors.length ? 'error' : 'ok');
      await loadAll();
    } catch (e) {
      notify(e?.response?.data?.message || 'Could not process certificates.', 'error');
    } finally {
      setDispatchProgress('');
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

  const updateField = (fieldKey, patch) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        fields: {
          ...(prev.layout?.fields || {}),
          [fieldKey]: {
            ...(DEFAULT_CERT_FIELDS[fieldKey] || {}),
            ...(prev.layout?.fields?.[fieldKey] || {}),
            ...patch,
          },
        },
      },
    }));
  };

  const handleCanvasClickPlace = (e) => {
    if (draft.layout?.mode !== 'custom' || !studioCanvasRef.current) return;
    const rect = studioCanvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    updateField(activeField, {
      enabled: true,
      x: Math.max(0, Math.min(100, xPct)),
      y: Math.max(0, Math.min(100, yPct)),
    });
  };

  const openCoordsJson = () => {
    setCoordsJsonText(JSON.stringify(draft.layout?.fields || DEFAULT_CERT_FIELDS, null, 2));
    setCoordsJsonOpen((o) => !o);
  };

  const applyCoordsJson = () => {
    try {
      const parsed = JSON.parse(coordsJsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid');
      const nextFields = {};
      Object.keys(DEFAULT_CERT_FIELDS).forEach((k) => {
        nextFields[k] = { ...DEFAULT_CERT_FIELDS[k], ...(parsed[k] || {}) };
      });
      setDraft((prev) => ({ ...prev, layout: { ...prev.layout, mode: 'custom', fields: nextFields } }));
      setCoordsJsonOpen(false);
      notify('Applied coordinates JSON. Click Save Template to persist.', 'ok');
    } catch {
      notify('Invalid coordinates JSON format.', 'error');
    }
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      const res = await axios.post(`${CERT_API}?action=save_template`, draft);
      if (res.data?.status === 'success') {
        setTemplates((prev) => ({ ...prev, [draft.event_name]: res.data.template }));
        notify(`Saved template & coordinates for "${draft.event_name}".`, 'ok');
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
        setDraft((prev) => ({
          ...prev,
          bg_image: res.data.bg_image,
          layout: { ...prev.layout, mode: 'custom' },
        }));
        notify('Custom design uploaded & switched to Coordinate Overlay mode. Click canvas to place fields, then Save Template.', 'ok');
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
      columns: ['#', 'Cert ID', 'Award / Role', 'Recipient', 'Email', 'Mobile', 'Event', 'Team', 'Branch', 'College', 'Attended', 'Status', 'Emailed At'],
      rows: filtered.map((r, i) => [
        i + 1,
        r.cert_id || '-',
        r.award_label || 'PARTICIPATION',
        r.name,
        r.email,
        r.mobile || '-',
        r.Eventname,
        r.Teamname || r.teamId || '-',
        normalizeBranch(r.Branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch),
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
      columns: ['#', 'Cert ID', 'Award', 'Name', 'Event', 'Branch', 'Attended', 'Status'],
      rows: filtered.slice(0, 600).map((r, i) => [
        i + 1,
        r.cert_id || '-',
        r.award_label || 'PARTICIPATION',
        r.name,
        r.Eventname,
        normalizeBranch(r.Branch) === 'UNKNOWN' ? '-' : normalizeBranch(r.Branch),
        Number(r.attended || 0) === 1 ? 'Yes' : 'No',
        r.cert_status || 'not_issued',
      ]),
      onBusy: setBusyPdf,
    });
  };

  const activeCfg = { ...DEFAULT_CERT_FIELDS[activeField], ...(draft.layout?.fields?.[activeField] || {}) };
  const isCustomMode = draft.layout?.mode === 'custom';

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
            Upload certificate artwork, set exact X/Y coordinates, generate unique <code>SC27-XXXX-XXXX</code> IDs, and dispatch by email strictly to <strong>Attended ✓</strong> participants.
          </p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={loadAll} disabled={loading}>Refresh</button>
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
          <p className="cd-kpi-sub">Unique certificate IDs</p>
        </div>
        <div className="cd-kpi">
          <p className="cd-kpi-label">Emailed to Participants</p>
          <p className="cd-kpi-val">{metrics.emailed}</p>
          <p className="cd-kpi-sub">Sent with the certificate attached</p>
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
          Design Upload &amp; Coordinate Studio
        </button>
      </div>

      {subTab === 'recipients' && (
        <div className="cd-card">
          <div className="cd-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
            <select aria-label="Filter by department" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setEventFilter('ALL'); }}>
              <option value="ALL">All Departments</option>
              {deptNames.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <select aria-label="Filter by event" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
              <option value="ALL">All Events ({certEventOptions.length})</option>
              {certEventOptions.map((ev) => <option key={ev.name} value={ev.name}>{ev.name}</option>)}
            </select>

            <select aria-label="Filter by student branch" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="ALL">All Branches</option>
              {branchOptions.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>

            <select aria-label="Filter by year" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
              <option value="ALL">All Years</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>

            <select aria-label="Filter by affiliation" value={affFilter} onChange={(e) => setAffFilter(e.target.value)}>
              <option value="ALL">Internal &amp; External</option>
              <option value="1">Internal (GMRIT)</option>
              <option value="0">External</option>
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

            <input type="search" placeholder="Search name, email, mobile, event, SC27 ID…" value={search} onChange={(e) => setSearch(e.target.value)} />

            {(deptFilter !== 'ALL' || eventFilter !== 'ALL' || branchFilter !== 'ALL' || yearFilter !== 'ALL' || affFilter !== 'ALL' || attendanceFilter !== 'ATTENDED' || certFilter !== 'ALL' || search.trim()) && (
              <button
                type="button"
                className="cd-btn cd-btn--ghost"
                onClick={() => {
                  setDeptFilter('ALL'); setEventFilter('ALL'); setBranchFilter('ALL');
                  setYearFilter('ALL'); setAffFilter('ALL'); setAttendanceFilter('ATTENDED');
                  setCertFilter('ALL'); setSearch('');
                }}
              >
                Clear
              </button>
            )}
          </div>

          <div className="cd-actions" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
            <select aria-label="Certificate category / award" value={awardPreset} onChange={(e) => setAwardPreset(e.target.value)} style={{ width: 'auto', minWidth: 185 }}>
              {AWARD_PRESETS.map((a) => <option key={a} value={a}>{a}</option>)}
              <option value="__CUSTOM__">Custom Label…</option>
            </select>
            {awardPreset === '__CUSTOM__' && (
              <input
                type="text"
                placeholder="e.g. BEST INNOVATION"
                value={customAward}
                onChange={(e) => setCustomAward(e.target.value)}
                style={{ width: 190 }}
              />
            )}
            <button type="button" className="cd-btn cd-btn--ghost" onClick={selectAllAttended} disabled={!eligibleAttendedFiltered.length}>
              {selectedIds.size === eligibleAttendedFiltered.length && eligibleAttendedFiltered.length > 0
                ? 'Clear Selection'
                : `Select All Attended (${eligibleAttendedFiltered.length})`}
            </button>
            <button type="button" className="cd-btn cd-btn--ghost" onClick={selectUnemailedAttended} disabled={!unemailedAttendedFiltered.length}>
              Select Un-emailed Attended ({unemailedAttendedFiltered.length})
            </button>
            <button
              type="button"
              className="cd-btn cd-btn--green"
              disabled={sendingBatch || selectedIds.size === 0}
              onClick={() => runIssueAndSend([...selectedIds], true)}
            >
              {sendingBatch ? (dispatchProgress || 'Generating & Sending…') : `Generate & Email Certificates (${selectedIds.size})`}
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
                  <th>Mobile</th>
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
                  <tr><td colSpan={9} className="cd-empty">Loading participant records…</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={9} className="cd-empty">No registrations match your filter. Mark attendance in Registrations or SPOC Dashboard first.</td></tr>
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
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.email}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {r.mobile ? <a className="ap-phone-link" href={`tel:${String(r.mobile).replace(/\s+/g, '')}`}>{r.mobile}</a> : <span style={{ color: 'var(--ap-text-3)' }}>—</span>}
                        </td>
                        <td className="cd-wrap">
                          <strong>{r.Eventname}</strong>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.Teamname || `Team ${r.teamId || '—'}`}</div>
                        </td>
                        <td>
                          <div>{normalizeBranch(r.Branch) === 'UNKNOWN' ? '—' : normalizeBranch(r.Branch)}</div>
                          <div style={{ fontSize: '.76rem', color: 'var(--ap-text-2)' }}>{r.College || '—'}</div>
                        </td>
                        <td>
                          <span className={`cd-badge ${isAtt ? 'cd-badge--approved' : 'cd-badge--pending'}`}>
                            {isAtt ? 'Attended ✓' : 'Pending'}
                          </span>
                        </td>
                        <td>
                          {r.cert_id ? (
                            <div style={{ display: 'grid', gap: 3 }}>
                              <span
                                className={`cd-badge ${revoked ? 'cd-badge--rejected' : 'cd-badge--ok'}`}
                                style={{ width: 'fit-content' }}
                              >
                                {r.cert_id}{revoked ? ' (Revoked)' : ''}
                              </span>
                              {r.award_label && <small style={{ fontSize: '.72rem', color: 'var(--ap-text-2)' }}>{r.award_label}</small>}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--ap-text-3)', fontSize: '.82rem' }}>Not issued</span>
                          )}
                        </td>
                        <td>
                          {r.emailed_at ? (
                            <span className="cd-badge cd-badge--approved">Sent</span>
                          ) : (
                            <span style={{ color: 'var(--ap-text-3)', fontSize: '.8rem' }}>—</span>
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
                <h2>Design &amp; Coordinate Placement</h2>
                <p className="cd-sub" style={{ marginBottom: 0 }}>
                  Upload your event design and click any field then click the preview to snap exact X/Y coordinates.
                </p>
              </div>
              <button type="submit" className="cd-btn" disabled={savingTpl}>{savingTpl ? 'Saving…' : 'Save Template'}</button>
            </div>

            <div className="ap-modal-grid">
              <label className="ap-modal-full">
                Target Event Scope
                <select value={studioEvent} onChange={(e) => setStudioEvent(e.target.value)}>
                  <option value="DEFAULT">DEFAULT (Fallback for all events)</option>
                  {catalog.map((ev) => (
                    <option key={ev.name} value={ev.name}>
                      {ev.name} {templates[ev.name] ? '★ Custom' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="ap-modal-full" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <label className="cd-btn cd-btn--ghost" style={{ cursor: 'pointer', display: 'inline-flex', padding: '7px 14px', margin: 0 }}>
                  {uploadingBg ? 'Uploading Artwork…' : 'Upload Certificate Design (PNG/JPG/WEBP)'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                    onChange={(e) => { uploadBgImage(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                <select
                  aria-label="Template rendering mode"
                  value={isCustomMode ? 'custom' : 'builtin'}
                  onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, mode: e.target.value } })}
                  style={{ width: 'auto' }}
                >
                  <option value="custom">Custom Artwork + Exact Coordinates</option>
                  <option value="builtin">Built-in STEPCONE Frame</option>
                </select>
                {draft.bg_image && (
                  <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setDraft({ ...draft, bg_image: '' })}>
                    Clear Image
                  </button>
                )}
              </div>

              {isCustomMode ? (
                <>
                  <div className="ap-modal-full" style={{ borderTop: '1px solid var(--ap-line)', paddingTop: 10 }}>
                    <div style={{ fontSize: '.78rem', fontWeight: 700, marginBottom: 6, color: 'var(--ap-text)' }}>
                      1. Pick field to place (then click anywhere on preview):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {FIELD_META.map((fm) => {
                        const enabled = draft.layout?.fields?.[fm.key]?.enabled;
                        const active = activeField === fm.key;
                        return (
                          <button
                            key={fm.key}
                            type="button"
                            onClick={() => setActiveField(fm.key)}
                            style={{
                              padding: '5px 10px',
                              borderRadius: 999,
                              border: active ? '2px solid var(--ap-blue)' : '1px solid var(--ap-line-strong)',
                              background: active ? 'var(--ap-blue-soft)' : enabled ? 'var(--ap-card)' : 'var(--ap-raised)',
                              color: enabled ? 'var(--ap-ink)' : 'var(--ap-text-3)',
                              fontWeight: active ? 700 : 600,
                              fontSize: '.78rem',
                              cursor: 'pointer',
                            }}
                          >
                            {enabled ? '✓ ' : ''}{fm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="ap-modal-full" style={{ padding: 12, borderRadius: 12, background: 'var(--ap-raised)', border: '1px solid var(--ap-line)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: '.88rem' }}>{FIELD_META.find((f) => f.key === activeField)?.label} Settings</strong>
                      <label className="cd-check" style={{ margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(activeCfg.enabled)}
                          onChange={(e) => updateField(activeField, { enabled: e.target.checked })}
                        />
                        <span>Show on Certificate</span>
                      </label>
                    </div>

                    <div className="ap-modal-grid">
                      <label>
                        X Position (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={activeCfg.x}
                          onChange={(e) => updateField(activeField, { x: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Y Position (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={activeCfg.y}
                          onChange={(e) => updateField(activeField, { y: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Font Size (px @1600w)
                        <input
                          type="number"
                          min={10}
                          max={120}
                          value={activeCfg.fontSize}
                          onChange={(e) => updateField(activeField, { fontSize: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Max Width (%)
                        <input
                          type="number"
                          min={15}
                          max={96}
                          value={activeCfg.maxWidth}
                          onChange={(e) => updateField(activeField, { maxWidth: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Text Align
                        <select value={activeCfg.align} onChange={(e) => updateField(activeField, { align: e.target.value })}>
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </label>
                      <label>
                        Text Color
                        <input
                          type="color"
                          value={activeCfg.color || '#0f172a'}
                          style={{ height: 38, padding: 2 }}
                          onChange={(e) => updateField(activeField, { color: e.target.value })}
                        />
                      </label>
                      <div className="ap-modal-full" style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                        <label className="cd-check" style={{ margin: 0 }}>
                          <input type="checkbox" checked={Boolean(activeCfg.bold)} onChange={(e) => updateField(activeField, { bold: e.target.checked })} />
                          <span>Bold</span>
                        </label>
                        <label className="cd-check" style={{ margin: 0 }}>
                          <input type="checkbox" checked={Boolean(activeCfg.uppercase)} onChange={(e) => updateField(activeField, { uppercase: e.target.checked })} />
                          <span>UPPERCASE</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {activeField === 'body_text' && (
                    <label className="ap-modal-full">
                      Citation Body Copy (placeholders: {'{name}'}, {'{event}'}, {'{branch}'}, {'{college}'}, {'{team}'}, {'{role}'}, {'{cert_id}'})
                      <textarea rows={3} value={draft.body_text} onChange={(e) => setDraft({ ...draft, body_text: e.target.value })} />
                    </label>
                  )}

                  <div className="ap-modal-full">
                    <button type="button" className="cd-btn cd-btn--ghost" onClick={openCoordsJson}>
                      {coordsJsonOpen ? 'Hide Coordinates JSON' : 'Edit / Paste Coordinates JSON'}
                    </button>
                    {coordsJsonOpen && (
                      <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
                        <textarea rows={7} value={coordsJsonText} onChange={(e) => setCoordsJsonText(e.target.value)} style={{ fontFamily: 'monospace', fontSize: '.78rem' }} />
                        <button type="button" className="cd-btn" onClick={applyCoordsJson}>Apply Coordinates JSON</button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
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

                  <div className="ap-modal-full" style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
                    <label className="cd-check">
                      <input type="checkbox" checked={draft.layout?.showBorder !== false}
                        onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showBorder: e.target.checked } })} />
                      <span>Draw Ornamental Border</span>
                    </label>
                    <label className="cd-check">
                      <input type="checkbox" checked={draft.layout?.showQrBadge !== false}
                        onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showQrBadge: e.target.checked } })} />
                      <span>Show Certificate ID Pill</span>
                    </label>
                  </div>

                  <label>
                    Recipient Name Y ({draft.layout?.nameY ?? 47}%)
                    <input type="range" min={25} max={65} value={draft.layout?.nameY ?? 47}
                      onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, nameY: Number(e.target.value) } })} />
                  </label>
                  <label>
                    Body Copy Y ({draft.layout?.bodyY ?? 60}%)
                    <input type="range" min={45} max={75} value={draft.layout?.bodyY ?? 60}
                      onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, bodyY: Number(e.target.value) } })} />
                  </label>
                  <label>
                    Certificate ID Pill Y ({draft.layout?.metaY ?? 72}%)
                    <input type="range" min={58} max={82} value={draft.layout?.metaY ?? 72}
                      onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, metaY: Number(e.target.value) } })} />
                  </label>
                  <label>
                    Signatories Y ({draft.layout?.footerY ?? 84}%)
                    <input type="range" min={72} max={92} value={draft.layout?.footerY ?? 84}
                      onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, footerY: Number(e.target.value) } })} />
                  </label>
                </>
              )}
            </div>
          </form>

          <div className="cd-card">
            <div className="cd-head">
              <div>
                <h2>Live Interactive Preview</h2>
                <p className="cd-sub" style={{ marginBottom: 0 }}>
                  {isCustomMode
                    ? `Click anywhere on the image to place "${FIELD_META.find((f) => f.key === activeField)?.label}" (red circle shows anchor).`
                    : 'Exact 1600 × 1131 certificate rendered for email attachments.'}
                </p>
              </div>
              <div className="cd-actions" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Test recipient email"
                  aria-label="Test recipient email"
                  style={{ width: 'min(220px, 100%)', padding: '6px 10px' }}
                />
                <button
                  type="button"
                  className="cd-btn cd-btn--green"
                  disabled={sendingTest}
                  onClick={sendTestCertificate}
                >
                  {sendingTest ? 'Sending Test…' : 'Send Test Cert Email'}
                </button>
                <button
                  type="button"
                  className="cd-btn cd-btn--ghost"
                  onClick={() => downloadCanvasPng(studioCanvasRef.current, `STEPCONE2027_${studioEvent.replace(/\s+/g, '_')}_Sample.png`)}
                >
                  Download Sample PNG
                </button>
              </div>
            </div>
            <canvas
              ref={studioCanvasRef}
              onClick={handleCanvasClickPlace}
              style={{
                width: '100%',
                height: 'auto',
                borderRadius: 12,
                border: '1px solid var(--ap-line-strong)',
                display: 'block',
                background: 'var(--ap-card)',
                cursor: isCustomMode ? 'crosshair' : 'default',
              }}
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
                <p style={{ margin: '4px 0 0', fontSize: '.84rem', color: 'var(--ap-text-2)' }}>
                  {previewRow.Eventname} · {previewRow.cert_id || 'Not issued yet'}
                </p>
              </div>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setPreviewRow(null)}>Close ✕</button>
            </div>
            <canvas
              ref={previewCanvasRef}
              style={{ width: '100%', height: 'auto', borderRadius: 12, border: '1px solid var(--ap-line-strong)', display: 'block', background: 'var(--ap-card)' }}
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
