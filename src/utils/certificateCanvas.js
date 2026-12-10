// Shared HTML5 Canvas renderer for STEPCONE 2027 Certificates (supports Custom Design Coordinates + Built-in Frame).
const DEFAULT_W = 1600;
const DEFAULT_H = 1131;

function verifyHostPrefix() {
  const baseNoSlash = String(import.meta.env.BASE_URL || '/stepcone/').replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return `${window.location.host}${baseNoSlash}`;
  }
  return `gmrit.edu.in${baseNoSlash || '/stepcone'}`;
}

export const DEFAULT_CERT_FIELDS = {
  recipient_name: { enabled: true, x: 50, y: 48, fontSize: 56, color: '#0f172a', align: 'center', bold: true, uppercase: false, maxWidth: 76 },
  event_name: { enabled: true, x: 50, y: 58, fontSize: 34, color: '#1d6fb8', align: 'center', bold: true, uppercase: false, maxWidth: 74 },
  role_label: { enabled: true, x: 50, y: 37, fontSize: 26, color: '#1a7a34', align: 'center', bold: true, uppercase: true, maxWidth: 60 },
  branch: { enabled: false, x: 50, y: 53, fontSize: 24, color: '#334155', align: 'center', bold: false, uppercase: true, maxWidth: 65 },
  college: { enabled: true, x: 50, y: 64, fontSize: 24, color: '#334155', align: 'center', bold: false, uppercase: false, maxWidth: 74 },
  team_name: { enabled: false, x: 50, y: 69, fontSize: 22, color: '#475569', align: 'center', bold: false, uppercase: false, maxWidth: 65 },
  body_text: { enabled: false, x: 50, y: 61, fontSize: 26, color: '#1e293b', align: 'center', bold: false, uppercase: false, maxWidth: 76 },
  cert_id: { enabled: true, x: 20, y: 89, fontSize: 20, color: '#0f172a', align: 'left', bold: true, uppercase: true, maxWidth: 38 },
  issued_date: { enabled: true, x: 80, y: 89, fontSize: 20, color: '#334155', align: 'right', bold: false, uppercase: false, maxWidth: 35 },
  verify_url: { enabled: true, x: 50, y: 94, fontSize: 16, color: '#475569', align: 'center', bold: false, uppercase: false, maxWidth: 84 },
};

const imageCache = new Map();
function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => { imageCache.delete(src); resolve(null); };
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawFittedSingleLine(ctx, text, xPx, yPx, maxWidthPx, baseSizePx, bold, color, align, fontFamily) {
  if (!text) return;
  let sz = Math.max(10, Number(baseSizePx) || 28);
  const weight = bold ? '700' : '500';
  ctx.font = `${weight} ${sz}px ${fontFamily}`;
  while (ctx.measureText(text).width > maxWidthPx && sz > 12) {
    sz -= 1.5;
    ctx.font = `${weight} ${sz}px ${fontFamily}`;
  }
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#0f172a';
  ctx.fillText(text, xPx, yPx);
}

export async function renderCertificateToCanvas(canvas, template, data, options = {}) {
  if (!canvas) return null;
  const tpl = template || {};
  const layout = tpl.layout || {};
  const mode = layout.mode === 'custom' ? 'custom' : 'builtin';

  const bgImg = tpl.bg_image ? await loadImage(tpl.bg_image) : null;
  let W = DEFAULT_W;
  let H = DEFAULT_H;
  if (mode === 'custom' && bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
    // Keep uploaded certificate design exact aspect ratio (clamp ultra-large images to 2000px width cleanly)
    const scale = bgImg.naturalWidth > 2000 ? 2000 / bgImg.naturalWidth : 1;
    W = Math.round(bgImg.naturalWidth * scale);
    H = Math.round(bgImg.naturalHeight * scale);
  }
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = tpl.accent_color || '#1d6fb8';
  const secondary = tpl.secondary_color || '#1a7a34';

  const recName = String(data?.recipient_name || data?.name || 'Participant Name').trim();
  const evName = String(data?.Eventname || data?.event_name || tpl.event_name || 'STEPCONE 2027 Event').trim();
  const branch = String(data?.branch || data?.Branch || '').trim();
  const college = String(data?.college || data?.College || 'GMR Institute of Technology, Rajam').trim();
  const teamName = String(data?.team_name || data?.Teamname || '').trim();
  const awardLabel = String(data?.award_label || 'PARTICIPATION').trim();
  const certId = String(data?.cert_id || 'SC27-PREVIEW').trim();
  const issuedDate = data?.issued_at ? String(data.issued_at).slice(0, 10) : '29-30 Jan 2027';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, W, H);
  } else {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#f8fbff');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(1, '#f4fbf6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // ---- CUSTOM DESIGN OVERLAY MODE (exact coordinates only, nothing drawn over custom artwork headers/borders) ----
  if (mode === 'custom') {
    const fields = { ...DEFAULT_CERT_FIELDS, ...(layout.fields || {}) };
    const ratio = W / DEFAULT_W;
    const rawBody = String(tpl.body_text || '');
    const bodyFilled = rawBody
      .replace(/\{name\}/gi, recName)
      .replace(/\{event\}/gi, evName)
      .replace(/\{branch\}/gi, branch || 'Student')
      .replace(/\{college\}/gi, college || 'GMRIT')
      .replace(/\{team\}/gi, teamName || '')
      .replace(/\{role\}/gi, awardLabel)
      .replace(/\{cert_id\}/gi, certId);

    const values = {
      recipient_name: recName,
      event_name: evName,
      role_label: awardLabel,
      branch,
      college,
      team_name: teamName ? `Team: ${teamName}` : '',
      body_text: bodyFilled,
      cert_id: `ID: ${certId}`,
      issued_date: issuedDate,
      verify_url: `Verify: ${verifyHostPrefix()}/verify?id=${certId}`,
    };

    Object.entries(DEFAULT_CERT_FIELDS).forEach(([key, defCfg]) => {
      const cfg = { ...defCfg, ...(fields[key] || {}) };
      if (!cfg.enabled) return;
      let val = values[key] || '';
      if (!val) return;
      if (cfg.uppercase) val = val.toUpperCase();
      const xPx = (Number(cfg.x ?? defCfg.x) / 100) * W;
      const yPx = (Number(cfg.y ?? defCfg.y) / 100) * H;
      const maxWidthPx = ((Number(cfg.maxWidth ?? defCfg.maxWidth) || 70) / 100) * W;
      const baseSz = Math.round((Number(cfg.fontSize ?? defCfg.fontSize) || 26) * ratio);
      const fontFamily = key === 'cert_id'
        ? '"JetBrains Mono", Consolas, monospace'
        : key === 'recipient_name'
          ? 'Georgia, "Times New Roman", serif'
          : '"Plus Jakarta Sans", "Mulish", Arial, sans-serif';

      if (key === 'body_text') {
        ctx.textAlign = cfg.align || 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = cfg.color || '#1e293b';
        ctx.font = `${cfg.bold ? '700' : '500'} ${baseSz}px ${fontFamily}`;
        const lines = wrapLines(ctx, val, maxWidthPx);
        const lineH = Math.round(baseSz * 1.38);
        const startY = yPx - ((lines.length - 1) * lineH) / 2;
        lines.slice(0, 5).forEach((ln, idx) => ctx.fillText(ln, xPx, startY + idx * lineH));
      } else {
        drawFittedSingleLine(ctx, val, xPx, yPx, maxWidthPx, baseSz, cfg.bold, cfg.color, cfg.align, fontFamily);
      }

      // Optional Studio crosshair highlight for selected active field in preview only
      if (options.highlightField === key) {
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = Math.max(2, Math.round(2 * ratio));
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(xPx, yPx, Math.round(16 * ratio), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    return canvas.toDataURL('image/png');
  }

  // ---- BUILT-IN STEPCONE STYLED FRAME MODE ----
  if (layout.showBorder !== false) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 54, W - 108, H - 108);

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(36, 36); ctx.lineTo(190, 36); ctx.lineTo(36, 190); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(W - 36, H - 36); ctx.lineTo(W - 190, H - 36); ctx.lineTo(W - 36, H - 190); ctx.closePath();
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = '700 30px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText('GMR INSTITUTE OF TECHNOLOGY (AUTONOMOUS) · RAJAM', W / 2, 132);

  ctx.fillStyle = secondary;
  ctx.font = '800 26px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText('STEPCONE 2027 · GENESIS TO REGENESIS', W / 2, 176);

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 62px Georgia, "Times New Roman", serif';
  ctx.fillText(String(tpl.title || (awardLabel && awardLabel !== 'PARTICIPATION' ? `CERTIFICATE OF ${awardLabel}` : 'CERTIFICATE OF PARTICIPATION')).toUpperCase(), W / 2, 272);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 296);
  ctx.lineTo(W / 2 + 220, 296);
  ctx.stroke();

  const nameY = (Number(layout.nameY || 47) / 100) * H;
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText(String(tpl.subtitle || 'IS PROUDLY PRESENTED TO').toUpperCase(), W / 2, nameY - 76);

  let nameFontSize = 68;
  ctx.font = `800 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  while (ctx.measureText(recName).width > W - 280 && nameFontSize > 36) {
    nameFontSize -= 4;
    ctx.font = `800 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  }
  ctx.fillStyle = accent;
  ctx.fillText(recName, W / 2, nameY);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 360, nameY + 20);
  ctx.lineTo(W / 2 + 360, nameY + 20);
  ctx.stroke();

  const subMeta = [branch, college].filter(Boolean).join(' · ');
  if (subMeta) {
    ctx.fillStyle = '#334155';
    ctx.font = '600 24px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
    ctx.fillText(subMeta, W / 2, nameY + 60);
  }

  const rawBody = String(
    tpl.body_text ||
      'for active participation in {event} at STEPCONE 2027, organized by GMR Institute of Technology, Rajam on 29 & 30 January 2027.'
  );
  const bodyFilled = rawBody
    .replace(/\{name\}/gi, recName)
    .replace(/\{event\}/gi, evName)
    .replace(/\{branch\}/gi, branch || 'Student')
    .replace(/\{college\}/gi, college || 'GMRIT')
    .replace(/\{team\}/gi, teamName || '')
    .replace(/\{role\}/gi, awardLabel)
    .replace(/\{cert_id\}/gi, certId);

  const bodyY = (Number(layout.bodyY || 60) / 100) * H;
  ctx.fillStyle = '#1e293b';
  ctx.font = '500 28px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  const lines = wrapLines(ctx, bodyFilled, W - 320);
  lines.slice(0, 4).forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, bodyY + idx * 42);
  });

  const metaY = (Number(layout.metaY || 72) / 100) * H;
  if (layout.showQrBadge !== false) {
    ctx.fillStyle = 'rgba(29, 111, 184, 0.08)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 290, metaY - 26, 580, 46, 23);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 20px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`Certificate ID: ${certId}  ·  ${issuedDate}`, W / 2, metaY + 4);
  }

  const footerY = (Number(layout.footerY || 84) / 100) * H;
  const sigLeft = String(tpl.signatory_left || 'Dr. B. V. Suresh, Convenor');
  const sigRight = String(tpl.signatory_right || 'Dr. C. L. V. R. S. V. Prasad, Principal');

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, footerY); ctx.lineTo(580, footerY);
  ctx.moveTo(W - 580, footerY); ctx.lineTo(W - 220, footerY);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 23px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText(sigLeft, 400, footerY + 34);
  ctx.fillText(sigRight, W - 400, footerY + 34);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 17px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText(`Verify authenticity online at ${verifyHostPrefix()}/verify?id=${certId}`, W / 2, H - 72);

  return canvas.toDataURL('image/png');
}

export function downloadCanvasPng(canvas, filename = 'STEPCONE2027_Certificate.png') {
  if (!canvas) return;
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
