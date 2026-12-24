/** Dynamically loads SheetJS and triggers an Excel (.xlsx) download cleanly on demand. */
export async function exportExcelSheet({ title, subtitle = '', columns, rows, sheetName = 'Report', filename = 'report.xlsx' }) {
  const XLSX = await import('xlsx');
  const aoa = [
    ['GMR INSTITUTE OF TECHNOLOGY'],
    ['STEPCONE 2027'],
    [title || 'Report'],
    [subtitle || `Generated on: ${new Date().toLocaleString()}`],
    [],
    columns,
    ...rows.map((r) => columns.map((_, idx) => (r[idx] == null ? '' : r[idx]))),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((col, idx) => {
    let maxLen = String(col).length;
    for (let i = 0; i < Math.min(rows.length, 300); i++) {
      const val = String(rows[i]?.[idx] ?? '');
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(48, Math.max(10, maxLen + 3)) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, String(sheetName).slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

const makeUniqueSheetName = (raw, used) => {
  let clean = String(raw || 'Sheet').replace(/[\\/*?:[\]]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet';
  let candidate = clean.slice(0, 31).trim();
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${n++})`;
    candidate = `${clean.slice(0, Math.max(1, 31 - suffix.length)).trim()}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
};

/** Builds a clean single-sheet .xlsx Uint8Array (with auto-sized columns and autofilter). */
function buildWorksheet(XLSX, { title, subtitle = '', columns, rows }) {
  const aoa = [
    ['GMR INSTITUTE OF TECHNOLOGY'],
    ['STEPCONE 2027'],
    [title || 'Report'],
    [subtitle || `Generated on: ${new Date().toLocaleString()}`],
    [],
    columns,
    ...(rows || []).map((r) => columns.map((_, idx) => (r[idx] == null ? '' : r[idx]))),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((col, idx) => {
    let maxLen = String(col).length;
    for (let i = 0; i < Math.min((rows || []).length, 400); i++) {
      const val = String(rows[i]?.[idx] ?? '');
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(50, Math.max(10, maxLen + 3)) };
  });
  if (columns.length > 0 && (rows || []).length > 0) {
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 5, c: 0 }, e: { r: 5 + rows.length, c: columns.length - 1 } }),
    };
  }
  return ws;
}

/** Exports multiple named worksheets into one clean .xlsx workbook. */
export async function exportMultiSheetExcel({ sheets, filename = 'report.xlsx' }) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const used = new Set();
  (sheets || []).forEach((s) => {
    const ws = buildWorksheet(XLSX, { ...s, title: s.title || s.sheetName });
    const tabName = makeUniqueSheetName(s.sheetName || 'Sheet', used);
    XLSX.utils.book_append_sheet(wb, ws, tabName);
  });
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

// Tiny zero-dependency ZIP (STORE method 0 — .xlsx files are already compressed internally).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** Packs multiple Excel sheets as separate .xlsx files inside one .zip download (zero extra deps). */
export async function exportZipOfExcelFiles({ files, zipName = 'STEPCONE_2027_Reports.zip' }) {
  const XLSX = await import('xlsx');
  const enc = new TextEncoder();
  const entries = (files || []).map((f) => {
    const wb = XLSX.utils.book_new();
    const ws = buildWorksheet(XLSX, f);
    XLSX.utils.book_append_sheet(wb, ws, makeUniqueSheetName(f.sheetName || 'Sheet', new Set()));
    const raw = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const data = new Uint8Array(raw);
    const fname = String(f.filename || 'report.xlsx').replace(/[\\/:*?"<>|]+/g, '_');
    return { nameBytes: enc.encode(fname.endsWith('.xlsx') ? fname : `${fname}.xlsx`), data, crc: crc32(data) };
  });

  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;

  entries.forEach((e) => {
    const lh = new Uint8Array(30 + e.nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true);      // STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, e.crc, true);
    lv.setUint32(18, e.data.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, e.nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(e.nameBytes, 30);
    localParts.push(lh, e.data);

    const ch = new Uint8Array(46 + e.nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); // UTF-8
    cv.setUint16(10, 0, true);     // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, e.crc, true);
    cv.setUint32(20, e.data.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, e.nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(e.nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + e.data.length;
  });

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const blob = new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = zipName.endsWith('.zip') ? zipName : `${zipName}.zip`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const escHtml = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/**
 * Generates an offline-safe printable PDF via hidden iframe (no popup blockers, no external CDN),
 * invoking onBusy(true/false) so callers can display an animated circular progress loader.
 */
export function exportPrintablePdf({ title, subtitle = '', metaLines = [], columns, rows, onBusy }) {
  if (typeof onBusy === 'function') onBusy(true);
  const run = () => {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const headerMeta = metaLines.filter(Boolean).map((m) => `<span>${escHtml(m)}</span>`).join(' &nbsp;·&nbsp; ');
      const thead = `<tr>${columns.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr>`;
      const tbody = rows.length
        ? rows.map((r) => `<tr>${columns.map((_, i) => `<td>${escHtml(r[i] ?? '')}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${columns.length}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`;

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        if (typeof onBusy === 'function') onBusy(false);
        return;
      }
      doc.open();
      doc.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escHtml(title || 'STEPCONE 2027 Report')}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: "Plus Jakarta Sans", "Mulish", system-ui, -apple-system, sans-serif; color: #0f172a; margin: 20px; font-size: 12px; }
    .hdr { text-align: center; border-bottom: 2px solid #636b2f; padding-bottom: 12px; margin-bottom: 14px; }
    .hdr h1 { margin: 0; font-size: 18px; letter-spacing: .04em; color: #0f172a; }
    .hdr h2 { margin: 3px 0 6px; font-size: 14px; color: #4f5625; }
    .meta { font-size: 11px; color: #475569; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; word-break: break-word; }
    th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; letter-spacing: .04em; color: #334155; }
    tr:nth-child(even) td { background: #f8fafc; }
    @page { size: landscape; margin: 12mm; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>GMR INSTITUTE OF TECHNOLOGY · STEPCONE 2027</h1>
    <h2>${escHtml(title || 'Report')}</h2>
    ${subtitle ? `<div class="meta">${escHtml(subtitle)}</div>` : ''}
    ${headerMeta ? `<div class="meta">${headerMeta}</div>` : ''}
    <div class="meta">Generated on ${escHtml(new Date().toLocaleString())}</div>
  </div>
  <table>
    <thead>${thead}</thead>
    <tbody>${tbody}</tbody>
  </table>
</body>
</html>`);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          if (typeof onBusy === 'function') onBusy(false);
          setTimeout(() => iframe.remove(), 1200);
        }
      }, 320);
    } catch {
      if (typeof onBusy === 'function') onBusy(false);
    }
  };

  setTimeout(run, 180);
}

/** Resolves stored ruleBook paths cleanly whether relative to Assets/events_info or an uploaded backend path. */
export function resolveRuleBookUrl(ruleBook) {
  const raw = String(ruleBook || '').trim();
  if (!raw) return '';
  const basePrefix = String(import.meta.env.BASE_URL || '/stepcone/').replace(/\/?$/, '/');
  if (/^https?:\/\//i.test(raw) || raw.startsWith(basePrefix) || raw.startsWith('/stepcone/')) return raw;
  return `${basePrefix}Assets/events_info${raw.startsWith('/') ? raw : `/${raw}`}`;
}
