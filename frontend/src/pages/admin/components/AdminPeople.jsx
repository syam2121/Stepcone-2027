import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { BASE } from '../../../utils/paths';
import { notify } from '../../../utils/notify';
import { refreshContentOverrides } from '../../../utils/contentOverride';

const TEAM_GROUPS = [
  { key: 'facultyConvenors', label: 'Faculty Convenors' },
  { key: 'studentCouncil', label: 'Student Council' },
  { key: 'facultyCoordinators', label: 'Faculty Coordinators' },
  { key: 'facultyRepresentatives', label: 'Department Faculty SPOCs' },
  { key: 'studentRepresentatives', label: 'Department Student SPOCs' },
  { key: 'centralSpocs', label: 'Central Event Student POCs' },
  { key: 'culturalCoordinators', label: 'Cultural Coordinators' },
  { key: 'navxTeam', label: 'NAVX Team' },
];

const BUTTONS = [
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'website', label: 'Portfolio (globe)' },
  { key: 'mail', label: 'Email' },
];
const LINK_GROUPS = [
  { key: 'studentCouncil', label: 'Student Council' },
  { key: 'studentRepresentatives', label: 'Department Student SPOCs' },
  { key: 'centralSpocs', label: 'Central Event Student POCs' },
  { key: 'navxTeam', label: 'NAVX Team' },
];

export default function AdminPeople() {
  const [mode, setMode] = useState('aboutTeam'); // aboutTeam | aboutDev | links
  // which of the four buttons the student cards show (saved in siteConfig.crewButtons)
  const [cfgDoc, setCfgDoc] = useState(null);
  const [cfgRev, setCfgRev] = useState('none');
  const [btnCfg, setBtnCfg] = useState({ linkedin: true, instagram: true, website: true, mail: false });
  const [linksDirty, setLinksDirty] = useState(false);
  const [groupKey, setGroupKey] = useState('facultyConvenors');
  const [teamDoc, setTeamDoc] = useState({
    facultyConvenors: [],
    studentCouncil: [],
    facultyCoordinators: [],
    facultyRepresentatives: [],
    studentRepresentatives: [],
    centralSpocs: [],
    culturalCoordinators: [],
    navxTeam: [],
  });
  const [devList, setDevList] = useState([]);
  const [teamRev, setTeamRev] = useState('none');
  const [devRev, setDevRev] = useState('none');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add/Edit Person modal
  const [modal, setModal] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const uploadPersonPhoto = async (file) => {
    if (!file || !modal) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('label', modal.name || 'team');
      fd.append('photo_file', file);
      const res = await axios.post(`${BASE}stepcone_backend/sc_upload_coord_photo.php`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.status === 'success' && res.data.photo) {
        setModal((m) => (m ? { ...m, image: res.data.photo } : m));
        notify('Photo uploaded.', 'ok');
      } else {
        notify(res.data?.message || 'Upload failed.', 'error');
      }
    } catch (e) {
      notify(e?.response?.data?.message || 'Photo upload failed.', 'error');
    }
    setUploadingPhoto(false);
  };

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, dRes] = await Promise.all([
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=content_get&name=aboutTeam`),
        axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=content_get&name=aboutDev`),
      ]);
      if (tRes.data?.ok) {
        setTeamRev(tRes.data.rev || 'none');
        let tData = tRes.data.data;
        if (!tData) {
          tData = await axios.get(`${BASE}Assets/aboutTeam.json`).then((r) => r.data).catch(() => ({}));
        }
        setTeamDoc({
          ...(tData && typeof tData === 'object' ? tData : {}),
          facultyConvenors: Array.isArray(tData?.facultyConvenors) ? tData.facultyConvenors : [],
          studentCouncil: Array.isArray(tData?.studentCouncil) ? tData.studentCouncil : [],
          facultyCoordinators: Array.isArray(tData?.facultyCoordinators) ? tData.facultyCoordinators : [],
          facultyRepresentatives: Array.isArray(tData?.facultyRepresentatives) ? tData.facultyRepresentatives : [],
          studentRepresentatives: Array.isArray(tData?.studentRepresentatives) ? tData.studentRepresentatives : [],
          centralSpocs: Array.isArray(tData?.centralSpocs) ? tData.centralSpocs : [],
          culturalCoordinators: Array.isArray(tData?.culturalCoordinators) ? tData.culturalCoordinators : [],
          navxTeam: Array.isArray(tData?.navxTeam) ? tData.navxTeam : [],
        });
      }
      try {
        const cRes = await axios.get(`${BASE}stepcone_backend/admin_api/index.php?action=content_get&name=siteConfig`);
        if (cRes.data?.ok) {
          let cData = cRes.data.data;
          if (!cData) cData = await axios.get(`${BASE}Assets/siteConfig.json`).then((r) => r.data).catch(() => ({}));
          setCfgRev(cRes.data.rev || 'none');
          setCfgDoc(cData && typeof cData === 'object' ? cData : {});
          setBtnCfg({ linkedin: true, instagram: true, website: true, mail: false, ...((cData && cData.crewButtons) || {}) });
        }
      } catch { /* the buttons panel just stays on its defaults */ }
      if (dRes.data?.ok) {
        setDevRev(dRes.data.rev || 'none');
        let dData = dRes.data.data;
        if (!Array.isArray(dData)) {
          dData = await axios.get(`${BASE}Assets/aboutDev.json`).then((r) => r.data).catch(() => []);
        }
        setDevList(Array.isArray(dData) ? dData : []);
      }
    } catch {
      notify('Could not load Team/Crew JSON content.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadContent(); }, [loadContent]);

  const saveContent = async (name, dataObj) => {
    setSaving(true);
    try {
      const rev = name === 'aboutTeam' ? teamRev : devRev;
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=content_save`, {
        name,
        data: dataObj,
        rev,
      });
      if (res.data?.ok) {
        if (name === 'aboutTeam') setTeamRev(res.data.rev || 'none');
        else setDevRev(res.data.rev || 'none');
        refreshContentOverrides(true);
        notify(`Saved ${name} override cleanly.`, 'ok');
      } else {
        notify(res.data?.error || 'Could not save changes.', 'error');
      }
    } catch (err) {
      notify(err?.response?.data?.error || 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveButtons = async (next) => {
    const prev = btnCfg;
    setBtnCfg(next);
    setSaving(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=content_save`, {
        name: 'siteConfig', data: { ...(cfgDoc || {}), crewButtons: next }, rev: cfgRev,
      });
      if (res.data?.ok) {
        setCfgRev(res.data.rev || 'none');
        setCfgDoc((d) => ({ ...(d || {}), crewButtons: next }));
        refreshContentOverrides(true);
        notify('Buttons updated on the website.', 'ok');
      } else { setBtnCfg(prev); notify(res.data?.error || 'Could not save the buttons.', 'error'); }
    } catch (err) {
      setBtnCfg(prev); notify(err?.response?.data?.error || 'Could not save the buttons.', 'error');
    } finally { setSaving(false); }
  };

  const setLink = (listKey, idx, field, value) => {
    setLinksDirty(true);
    if (listKey === 'dev') setDevList((l) => l.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
    else setTeamDoc((d) => ({ ...d, [listKey]: (d[listKey] || []).map((p, i) => (i === idx ? { ...p, [field]: value } : p)) }));
  };

  const saveLinks = async () => {
    const clean = (p) => ({ ...p, linkedin: (p.linkedin || '').trim(), instagram: (p.instagram || '').trim(), website: (p.website || '').trim() });
    const team = { ...teamDoc };
    LINK_GROUPS.forEach((g) => { team[g.key] = (teamDoc[g.key] || []).map(clean); });
    await saveContent('aboutTeam', team);
    await saveContent('aboutDev', devList.map(clean));
    setTeamDoc(team);
    setLinksDirty(false);
  };

  const resetToDefault = async (name) => {
    setSaving(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/admin_api/index.php?action=content_reset`, { name });
      if (res.data?.ok) {
        refreshContentOverrides(true);
        notify(`Restored ${name} to base JSON.`, 'ok');
        loadContent();
      }
    } catch {
      notify('Reset failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const moveRow = (idx, dir) => {
    if (mode === 'aboutTeam') {
      const list = [...(teamDoc[groupKey] || [])];
      const nextIdx = dir === 'top' ? 0 : idx + dir;
      if (nextIdx < 0 || nextIdx >= list.length) return;
      const [item] = list.splice(idx, 1);
      list.splice(nextIdx, 0, item);
      const updated = { ...teamDoc, [groupKey]: list };
      setTeamDoc(updated);
      saveContent('aboutTeam', updated);
    } else {
      const list = [...devList];
      const nextIdx = dir === 'top' ? 0 : idx + dir;
      if (nextIdx < 0 || nextIdx >= list.length) return;
      const [item] = list.splice(idx, 1);
      list.splice(nextIdx, 0, item);
      setDevList(list);
      saveContent('aboutDev', list);
    }
  };

  const removeRow = (idx) => {
    if (mode === 'aboutTeam') {
      const list = [...(teamDoc[groupKey] || [])];
      list.splice(idx, 1);
      const updated = { ...teamDoc, [groupKey]: list };
      setTeamDoc(updated);
      saveContent('aboutTeam', updated);
    } else {
      const list = [...devList];
      list.splice(idx, 1);
      setDevList(list);
      saveContent('aboutDev', list);
    }
  };

  const openModal = (idx = -1) => {
    if (mode === 'aboutTeam') {
      const existing = idx >= 0 ? teamDoc[groupKey][idx] : {};
      setModal({
        idx,
        kind: 'team',
        id: existing.id || Date.now(),
        name: existing.name || '',
        dept: existing.dept || '',
        designation: existing.designation || '',
        role: existing.role || '',
        mail: existing.mail || '',
        instagram: existing.instagram || '',
        linkedin: existing.linkedin || '',
        website: existing.website || '',
        image: existing.image || '',
        featured: !!existing.featured,
      });
    } else {
      const existing = idx >= 0 ? devList[idx] : {};
      setModal({
        idx,
        kind: 'dev',
        id: existing.id || Date.now(),
        name: existing.name || '',
        Branch: existing.Branch || '',
        year: existing.year || '',
        tech: existing.tech || '',
        email: existing.email || '',
        linkedin: existing.linkedin || '',
        instagram: existing.instagram || '',
        website: existing.website || '',
        image: existing.image || '',
        lead: !!existing.lead,
      });
    }
  };

  const submitModal = (e) => {
    e.preventDefault();
    if (!modal?.name?.trim()) return;
    if (modal.kind === 'team') {
      const list = [...(teamDoc[groupKey] || [])];
      const existing = modal.idx >= 0 ? (list[modal.idx] || {}) : {};
      const entry = {
        ...existing,
        id: modal.id,
        name: modal.name.trim(),
        dept: modal.dept.trim(),
        designation: modal.designation.trim(),
        role: modal.role.trim(),
        mail: modal.mail.trim(),
        instagram: (modal.instagram || '').trim(),
        linkedin: (modal.linkedin || '').trim(),
        website: (modal.website || '').trim(),
        image: modal.image.trim(),
        ...(modal.featured ? { featured: true } : {}),
      };
      if (!modal.featured) delete entry.featured;
      if (modal.idx >= 0) list[modal.idx] = entry;
      else list.push(entry);
      const updated = { ...teamDoc, [groupKey]: list };
      setTeamDoc(updated);
      setModal(null);
      saveContent('aboutTeam', updated);
    } else {
      const entry = {
        id: modal.id,
        name: modal.name.trim(),
        Branch: modal.Branch.trim(),
        year: modal.year.trim(),
        tech: modal.tech.trim(),
        email: modal.email.trim(),
        linkedin: modal.linkedin.trim(),
        instagram: modal.instagram.trim(),
        website: modal.website.trim(),
        image: modal.image.trim(),
        ...(modal.lead ? { lead: true } : {}),
      };
      const list = [...devList];
      if (modal.idx >= 0) list[modal.idx] = entry;
      else list.push(entry);
      setDevList(list);
      setModal(null);
      saveContent('aboutDev', list);
    }
  };

  const rows = mode === 'aboutTeam' ? (teamDoc[groupKey] || []) : devList;

  return (
    <div>
      <div className="ap-page-head">
        <div>
          <h1>Event Monitors, Faculty & Crew</h1>
          <p className="ap-page-sub">Manage Student Council, Department SPOCs, Faculty Convenors, and Tech Crew live on the Event Monitors and Event Crew pages.</p>
        </div>
        <div className="cd-actions">
          <button type="button" className="cd-btn cd-btn--ghost" onClick={loadContent} disabled={loading}>Refresh</button>
          {mode !== 'links' && <button type="button" className="cd-btn cd-btn--ghost" onClick={() => resetToDefault(mode)} disabled={saving}>Reset Override</button>}
          {mode !== 'links' && <button type="button" className="cd-btn" onClick={() => openModal(-1)}>+ Add Person</button>}
        </div>
      </div>

      <div className="cd-tabs">
        <button type="button" className={`cd-tab ${mode === 'aboutTeam' ? 'is-active' : ''}`} onClick={() => setMode('aboutTeam')}>
          Event Crew & Representatives
        </button>
        <button type="button" className={`cd-tab ${mode === 'aboutDev' ? 'is-active' : ''}`} onClick={() => setMode('aboutDev')}>
          Tech Team ({devList.length})
        </button>
        <button type="button" className={`cd-tab ${mode === 'links' ? 'is-active' : ''}`} onClick={() => setMode('links')}>
          Buttons & Links
        </button>
      </div>

      {mode === 'aboutTeam' && (
        <div className="cd-tabs" style={{ marginTop: -8 }}>
          {TEAM_GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              className={`cd-tab ${groupKey === g.key ? 'is-active' : ''}`}
              onClick={() => setGroupKey(g.key)}
            >
              {g.label} ({(teamDoc[g.key] || []).length})
            </button>
          ))}
        </div>
      )}

      {mode === 'links' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="cd-card" style={{ padding: 18 }}>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.05rem' }}>Buttons on every student card</h2>
            <p className="ap-page-sub" style={{ margin: '0 0 12px' }}>
              Student Council, Student SPOCs and the Tech Team all show the same buttons, in the same order. A button whose link is
              not filled in yet shows greyed out. Switch a button off here to remove it from every student card at once.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {BUTTONS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  role="switch"
                  aria-checked={!!btnCfg[b.key]}
                  className={`cd-btn ${btnCfg[b.key] ? '' : 'cd-btn--ghost'}`}
                  disabled={saving}
                  onClick={() => saveButtons({ ...btnCfg, [b.key]: !btnCfg[b.key] })}
                >
                  {btnCfg[b.key] ? '✓ ' : ''}{b.label}: {btnCfg[b.key] ? 'shown' : 'hidden'}
                </button>
              ))}
            </div>
          </div>

          <div className="cd-actions" style={{ justifyContent: 'space-between' }}>
            <p className="ap-page-sub" style={{ margin: 0 }}>Type a full link (https://...) or just the handle. Press Save when you are done.</p>
            <button type="button" className="cd-btn" onClick={saveLinks} disabled={saving || !linksDirty}>{saving ? 'Saving…' : 'Save links'}</button>
          </div>

          {[...LINK_GROUPS.map((g) => ({ ...g, list: teamDoc[g.key] || [], listKey: g.key })), { key: 'dev', label: 'Tech Team', list: devList, listKey: 'dev' }].map((g) => (
            <div className="cd-card" key={g.key}>
              <div className="cd-table-wrap">
                <table className="cd-table">
                  <thead>
                    <tr><th style={{ minWidth: 190 }}>{g.label} ({g.list.length})</th><th>LinkedIn</th><th>Instagram</th><th>Portfolio</th></tr>
                  </thead>
                  <tbody>
                    {g.list.length === 0 && <tr><td colSpan={4} className="cd-empty">{loading ? 'Loading...' : 'No one in this section yet.'}</td></tr>}
                    {g.list.map((p, idx) => (
                      <tr key={p.id ?? idx}>
                        <td className="cd-wrap"><strong>{p.name}</strong></td>
                        {['linkedin', 'instagram', 'website'].map((f) => (
                          <td key={f}>
                            <input
                              style={{ width: '100%', minWidth: 170 }}
                              value={p[f] || ''}
                              onChange={(e) => setLink(g.listKey, idx, f, e.target.value)}
                              placeholder={f === 'website' ? 'https://...' : f === 'instagram' ? '@handle or link' : 'link or handle'}
                              aria-label={`${p.name} ${f}`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {mode !== 'links' && (
      <div className="cd-card">
        <div className="cd-table-wrap">
          <table className="cd-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>{mode === 'aboutTeam' ? 'Dept / Role' : 'Branch / Role'}</th>
                <th>{mode === 'aboutTeam' ? 'Designation' : 'Year'}</th>
                <th>Email</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={6} className="cd-empty">{loading ? 'Loading...' : 'No entries in this section yet.'}</td></tr>
              ) : (
                rows.map((p, idx) => (
                  <tr key={p.id ?? idx}>
                    <td>{idx + 1}</td>
                    <td className="cd-wrap">
                      <strong>{p.name}</strong>
                      {(p.featured || p.lead) && (
                        <span className="cd-badge cd-badge--ok" style={{ marginLeft: 8 }}>Pinned</span>
                      )}
                    </td>
                    <td className="cd-wrap">
                      {mode === 'aboutTeam' ? `${p.dept || '-'} · ${p.role || '-'}` : `${p.Branch || '-'} · ${p.tech || '-'}`}
                    </td>
                    <td>{mode === 'aboutTeam' ? (p.designation || '-') : (p.year || '-')}</td>
                    <td>{mode === 'aboutTeam' ? (p.mail || '-') : (p.email || '-')}</td>
                    <td className="cd-row-actions">
                      {idx > 0 && <button type="button" onClick={() => moveRow(idx, 'top')}>Pin First</button>}
                      <button type="button" onClick={() => openModal(idx)}>Edit</button>
                      <button type="button" className="cd-no" onClick={() => removeRow(idx)}>Remove</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {modal && (
        <div className="sc-modal-bg" role="dialog" aria-modal="true">
          <form className="sc-modal" onSubmit={submitModal}>
            <h2>{modal.idx >= 0 ? 'Edit Person' : 'Add Person'}</h2>
            {modal.kind === 'team' ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <label htmlFor="ppl-t-name">Full Name<input id="ppl-t-name" name="name" value={modal.name} onChange={(e) => setModal((m) => ({ ...m, name: e.target.value }))} required /></label>
                <div className="cd-grid">
                  <label htmlFor="ppl-t-dept">Department<input id="ppl-t-dept" name="dept" value={modal.dept} onChange={(e) => setModal((m) => ({ ...m, dept: e.target.value }))} placeholder="CSE / ECE..." /></label>
                  <label htmlFor="ppl-t-desg">Designation<input id="ppl-t-desg" name="designation" value={modal.designation} onChange={(e) => setModal((m) => ({ ...m, designation: e.target.value }))} placeholder="Convenor / Rep" /></label>
                </div>
                <label htmlFor="ppl-t-role">Role Description<input id="ppl-t-role" name="role" value={modal.role} onChange={(e) => setModal((m) => ({ ...m, role: e.target.value }))} placeholder="Associate Professor - CSE" /></label>
                <label htmlFor="ppl-t-mail">Email<input id="ppl-t-mail" name="mail" type="email" value={modal.mail} onChange={(e) => setModal((m) => ({ ...m, mail: e.target.value }))} /></label>
                <div className="cd-grid">
                  <label htmlFor="ppl-t-insta">Instagram (URL or @handle)<input id="ppl-t-insta" name="instagram" value={modal.instagram || ''} onChange={(e) => setModal((m) => ({ ...m, instagram: e.target.value }))} placeholder="@handle or https://instagram.com/..." /></label>
                  <label htmlFor="ppl-t-li">LinkedIn (URL or handle)<input id="ppl-t-li" name="linkedin" value={modal.linkedin || ''} onChange={(e) => setModal((m) => ({ ...m, linkedin: e.target.value }))} placeholder="https://linkedin.com/in/..." /></label>
                </div>
                <label htmlFor="ppl-t-web">Portfolio / Website (optional)<input id="ppl-t-web" name="website" value={modal.website || ''} onChange={(e) => setModal((m) => ({ ...m, website: e.target.value }))} placeholder="https://..." /></label>
                <label htmlFor="ppl-t-img">
                  Photo URL or Asset Key
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input id="ppl-t-img" name="image" value={modal.image} onChange={(e) => setModal((m) => ({ ...m, image: e.target.value }))} placeholder="/stepcone/Assets/about_info/..." />
                    <label className="cd-btn cd-btn--ghost" style={{ margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}>
                      {uploadingPhoto ? 'Uploading…' : 'Upload'}
                      <input type="file" accept="image/webp,image/png,image/jpeg,image/avif" style={{ display: 'none' }}
                        onChange={(e) => { uploadPersonPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </div>
                </label>
                <label htmlFor="ppl-t-feat" className="cd-check"><input id="ppl-t-feat" name="featured" type="checkbox" checked={modal.featured} onChange={(e) => setModal((m) => ({ ...m, featured: e.target.checked }))} />Mark as Featured / Pinned</label>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                <label htmlFor="ppl-d-name">Full Name<input id="ppl-d-name" name="name" value={modal.name} onChange={(e) => setModal((m) => ({ ...m, name: e.target.value }))} required /></label>
                <div className="cd-grid">
                  <label htmlFor="ppl-d-branch">Branch<input id="ppl-d-branch" name="Branch" value={modal.Branch} onChange={(e) => setModal((m) => ({ ...m, Branch: e.target.value }))} /></label>
                  <label htmlFor="ppl-d-year">Year<input id="ppl-d-year" name="year" value={modal.year} onChange={(e) => setModal((m) => ({ ...m, year: e.target.value }))} placeholder="3rd year" /></label>
                </div>
                <label htmlFor="ppl-d-tech">Role / Title<input id="ppl-d-tech" name="tech" value={modal.tech} onChange={(e) => setModal((m) => ({ ...m, tech: e.target.value }))} placeholder="Full Stack Developer" /></label>
                <label htmlFor="ppl-d-email">Email<input id="ppl-d-email" name="email" type="email" value={modal.email} onChange={(e) => setModal((m) => ({ ...m, email: e.target.value }))} /></label>
                <div className="cd-grid">
                  <label htmlFor="ppl-d-insta">Instagram (URL or @handle)<input id="ppl-d-insta" name="instagram" value={modal.instagram || ''} onChange={(e) => setModal((m) => ({ ...m, instagram: e.target.value }))} /></label>
                  <label htmlFor="ppl-d-li">LinkedIn (URL or handle)<input id="ppl-d-li" name="linkedin" value={modal.linkedin || ''} onChange={(e) => setModal((m) => ({ ...m, linkedin: e.target.value }))} /></label>
                </div>
                <label htmlFor="ppl-d-img">
                  Photo URL or Asset Key
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input id="ppl-d-img" name="image" value={modal.image} onChange={(e) => setModal((m) => ({ ...m, image: e.target.value }))} />
                    <label className="cd-btn cd-btn--ghost" style={{ margin: 0, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}>
                      {uploadingPhoto ? 'Uploading…' : 'Upload'}
                      <input type="file" accept="image/webp,image/png,image/jpeg,image/avif" style={{ display: 'none' }}
                        onChange={(e) => { uploadPersonPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  </div>
                </label>
                <label htmlFor="ppl-d-lead" className="cd-check"><input id="ppl-d-lead" name="lead" type="checkbox" checked={modal.lead} onChange={(e) => setModal((m) => ({ ...m, lead: e.target.checked }))} />Team Lead</label>
              </div>
            )}
            <div className="cd-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="cd-btn cd-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="cd-btn" disabled={saving}>{saving ? 'Saving...' : 'Save Person'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
