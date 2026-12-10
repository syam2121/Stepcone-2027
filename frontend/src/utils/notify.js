// In-page message that replaces the browser's alert() popup. notify("text") or notify("text", "error" | "ok" | "info").
let box;
function ensureBox() {
  if (box && document.body.contains(box)) return box;
  const css = document.createElement('style');
  css.textContent = `
    #sc-toasts{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:3000;display:grid;gap:8px;width:min(92vw,420px);pointer-events:none}
    .sc-toast{pointer-events:auto;padding:12px 16px;border-radius:12px;font:500 .92rem/1.4 system-ui,sans-serif;color:#eef3fb;background:#0f1a30;border:1px solid rgba(143,176,255,.4);box-shadow:0 10px 30px rgba(0,0,0,.5);cursor:pointer;animation:sc-toast-in .2s ease}
    .sc-toast--error{border-color:rgba(248,113,113,.7);background:#2a1216}
    .sc-toast--ok{border-color:rgba(52,211,153,.7);background:#0e2a22}
    @keyframes sc-toast-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    @media (prefers-reduced-motion:reduce){.sc-toast{animation:none}}`;
  document.head.appendChild(css);
  box = document.createElement('div');
  box.id = 'sc-toasts';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  document.body.appendChild(box);
  return box;
}

export function notify(message, type) {
  const text = String(message ?? '');
  if (!text) return;
  const kind = type || (/error|fail|could not|unable|invalid|incorrect/i.test(text) ? 'error' : /success|updated|saved|done/i.test(text) ? 'ok' : 'info');
  const el = document.createElement('div');
  el.className = `sc-toast sc-toast--${kind}`;
  el.textContent = text;
  const remove = () => el.remove();
  el.addEventListener('click', remove);
  ensureBox().appendChild(el);
  setTimeout(remove, kind === 'error' ? 7000 : 4500);
}
