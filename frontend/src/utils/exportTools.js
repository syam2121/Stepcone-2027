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

/** Exports multiple named worksheets into one clean .xlsx workbook. */
export async function exportMultiSheetExcel({ sheets, filename = 'report.xlsx' }) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  (sheets || []).forEach(({ sheetName, title, subtitle = '', columns, rows }) => {
    const aoa = [
      ['GMR INSTITUTE OF TECHNOLOGY'],
      ['STEPCONE 2027'],
      [title || sheetName || 'Report'],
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
    XLSX.utils.book_append_sheet(wb, ws, String(sheetName || 'Sheet').slice(0, 31));
  });
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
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
