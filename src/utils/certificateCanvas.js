// Shared HTML5 Canvas renderer for STEPCONE 2027 Certificates (used by Admin Certificate Studio & Public Verifier).
const W = 1600;
const H = 1131;

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

export async function renderCertificateToCanvas(canvas, template, data) {
  if (!canvas) return null;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const tpl = template || {};
  const layout = tpl.layout || {};
  const accent = tpl.accent_color || '#1d6fb8';
  const secondary = tpl.secondary_color || '#1a7a34';

  const recName = String(data?.recipient_name || data?.name || 'Participant Name').trim();
  const evName = String(data?.Eventname || data?.event_name || tpl.event_name || 'STEPCONE 2027 Event').trim();
  const branch = String(data?.branch || data?.Branch || '').trim();
  const college = String(data?.college || data?.College || 'GMR Institute of Technology').trim();
  const certId = String(data?.cert_id || 'SC27-PREVIEW').trim();
  const issuedDate = data?.issued_at ? String(data.issued_at).slice(0, 10) : '29–30 Jan 2027';

  // Background fill or custom uploaded image
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  if (tpl.bg_image) {
    const bgImg = await loadImage(tpl.bg_image);
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, W, H);
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#f8fbff');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(1, '#f4fbf6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // Ornamental border frame when enabled
  if (layout.showBorder !== false) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 54, W - 108, H - 108);

    // Subtle corner ribbons
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(36, 36); ctx.lineTo(190, 36); ctx.lineTo(36, 190); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(W - 36, H - 36); ctx.lineTo(W - 190, H - 36); ctx.lineTo(W - 36, H - 190); ctx.closePath();
    ctx.fill();
  }

  // Top Header
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '700 30px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText('GMR INSTITUTE OF TECHNOLOGY (AUTONOMOUS) · RAJAM', W / 2, 132);

  ctx.fillStyle = secondary;
  ctx.font = '800 26px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText('STEPCONE 2027 · GENESIS TO REGENESIS', W / 2, 176);

  // Main Certificate Title
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 62px Georgia, "Times New Roman", serif';
  ctx.fillText(String(tpl.title || 'CERTIFICATE OF PARTICIPATION').toUpperCase(), W / 2, 272);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 296);
  ctx.lineTo(W / 2 + 220, 296);
  ctx.stroke();

  // Subtitle
  const nameY = (Number(layout.nameY || 47) / 100) * H;
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText(String(tpl.subtitle || 'IS PROUDLY PRESENTED TO').toUpperCase(), W / 2, nameY - 76);

  // Recipient Name (dynamically sized to prevent overflow)
  let nameFontSize = 68;
  ctx.font = `800 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  while (ctx.measureText(recName).width > W - 280 && nameFontSize > 36) {
    nameFontSize -= 4;
    ctx.font = `800 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  }
  ctx.fillStyle = accent;
  ctx.fillText(recName, W / 2, nameY);

  // Underline beneath recipient name
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 360, nameY + 20);
  ctx.lineTo(W / 2 + 360, nameY + 20);
  ctx.stroke();

  // College / Branch subtitle if present
  const subMeta = [branch, college].filter(Boolean).join(' · ');
  if (subMeta) {
    ctx.fillStyle = '#334155';
    ctx.font = '600 24px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
    ctx.fillText(subMeta, W / 2, nameY + 60);
  }

  // Body Text with placeholders
  const rawBody = String(
    tpl.body_text ||
      'for active participation in {event} at STEPCONE 2027, organized by GMR Institute of Technology, Rajam on 29 & 30 January 2027.'
  );
  const bodyFilled = rawBody
    .replace(/\{name\}/gi, recName)
    .replace(/\{event\}/gi, evName)
    .replace(/\{branch\}/gi, branch || 'Student')
    .replace(/\{college\}/gi, college || 'GMRIT')
    .replace(/\{cert_id\}/gi, certId);

  const bodyY = (Number(layout.bodyY || 60) / 100) * H;
  ctx.fillStyle = '#1e293b';
  ctx.font = '500 28px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  const lines = wrapLines(ctx, bodyFilled, W - 320);
  lines.slice(0, 4).forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, bodyY + idx * 42);
  });

  // Verification Badge / ID Pill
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

  // Footer Signatories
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

  // Verification footer line
  ctx.fillStyle = '#64748b';
  ctx.font = '500 17px "Plus Jakarta Sans", "Mulish", Arial, sans-serif';
  ctx.fillText(`Verify authenticity online at gmrit.edu.in/stepcone/verify?id=${certId}`, W / 2, H - 72);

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
