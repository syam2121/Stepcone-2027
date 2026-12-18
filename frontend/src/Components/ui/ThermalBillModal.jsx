import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ThermalPrinter } from './thermal-printer';
import './ThermalBillModal.css';

const clampText = (v, max = 26) => {
  const s = String(v ?? '').trim();
  if (!s) return '—';
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const fmtCurrency = (amt) => {
  const n = Number(amt);
  if (!Number.isFinite(n)) return 'INR 0';
  return `INR ${n.toLocaleString('en-IN')}`;
};

/**
 * Converts a structured STEPCONE 2027 bill object into ThermalPrinter markup lines.
 */
function buildBillLines(bill) {
  if (!bill) return [];
  const items = Array.isArray(bill.items) ? bill.items : [];
  const lines = [
    '# STEPCONE 2027',
    `^${bill.subtitle || 'GMRIT, Rajam — 19th Edition'}`,
    '=',
  ];

  if (bill.receiptNo) lines.push(`Receipt | ${clampText(bill.receiptNo, 20)}`);
  if (bill.date) lines.push(`Date | ${clampText(bill.date, 20)}`);
  if (bill.category) lines.push(`Type | ${clampText(bill.category, 20)}`);
  if (bill.title) lines.push(`Item | ${clampText(bill.title, 22)}`);
  if (bill.studentName) lines.push(`Name | ${clampText(bill.studentName, 22)}`);
  if (bill.stepconeId) lines.push(`STEPCONE | ${clampText(bill.stepconeId, 20)}`);
  if (bill.teamId) lines.push(`Team ID | ${clampText(bill.teamId, 20)}`);
  if (bill.college) lines.push(`College | ${clampText(bill.college, 22)}`);
  if (bill.email) lines.push(`Mail | ${clampText(bill.email, 26)}`);
  if (bill.mobile) lines.push(`Phone | ${clampText(bill.mobile, 20)}`);
  if (bill.status) lines.push(`Status | ${clampText(bill.status, 18)}`);

  lines.push('-');

  if (items.length) {
    items.forEach((it) => {
      const amtStr = it.amountText ?? fmtCurrency(it.amount);
      lines.push(`${clampText(it.label || 'Fee', 20)} | ${amtStr}`);
    });
  } else {
    lines.push(`${clampText(bill.title || 'Registration Fee', 20)} | ${fmtCurrency(bill.total)}`);
  }

  lines.push('-');
  lines.push(`* TOTAL | ${bill.totalText ?? fmtCurrency(bill.total)}`);
  lines.push('=');

  if (bill.note) {
    lines.push(`^${clampText(bill.note, 34)}`);
  } else {
    lines.push('^Computer generated bill');
  }
  lines.push('# Thank you!');

  return lines;
}

export function ThermalBillModal({ open, onClose, bill, heading = 'STEPCONE 2027 — Bill Receipt' }) {
  const [printKey, setPrintKey] = useState(1);
  const [feedExtra, setFeedExtra] = useState(0);
  const [statusNote, setStatusNote] = useState('Printing receipt…');

  const lines = useMemo(() => buildBillLines(bill), [bill]);

  useEffect(() => {
    if (!open) return;
    setFeedExtra(0);
    setStatusNote('Printing receipt…');
  }, [open, bill]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('tbm-printing-active');
    return () => document.body.classList.remove('tbm-printing-active');
  }, [open]);

  if (!open || !bill) return null;

  // Printer geometry: BW=824, BH=290, STUB=12, ROW=45 at width=440
  const printerWidth = 440;
  const u = printerWidth / 824;
  const lineCount = lines.length + feedExtra;
  const minStageHeight = Math.max(480, Math.round(52 + (290 + 12 + lineCount * 45) * u + 44));

  return createPortal(
    <div
      className="tbm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="tbm-dialog">
        <div className="tbm-head tbm-no-print">
          <div>
            <h3>{heading}</h3>
            <p className="tbm-sub">{statusNote} — Press FEED or TEAR on the printer</p>
          </div>
          <button type="button" className="tbm-close" onClick={onClose} aria-label="Close bill dialog">
            ×
          </button>
        </div>

        <div className="tbm-stage-scroll tbm-no-print">
          <div className="tbm-stage" style={{ minHeight: minStageHeight }}>
            <ThermalPrinter
              key={`${bill.receiptNo || 'bill'}-${printKey}`}
              lines={lines}
              model="STEPCONE"
              caption="BILL PRINTER"
              speed={16}
              autoTear={0}
              reprint={false}
              width={printerWidth}
              background="#0c100f"
              onFeed={() => setFeedExtra((n) => Math.min(n + 1, 20))}
              onPrinted={() => setStatusNote('Printed')}
              onTear={() => setStatusNote('Slip torn — click Reprint to print again')}
              style={{ width: '100%', height: minStageHeight }}
            />
          </div>
        </div>

        <div className="tbm-foot tbm-no-print">
          <button
            type="button"
            className="tbm-btn tbm-btn--ghost"
            onClick={() => {
              setFeedExtra(0);
              setStatusNote('Printing receipt…');
              setPrintKey((k) => k + 1);
            }}
          >
            Reprint
          </button>
          <button
            type="button"
            className="tbm-btn tbm-btn--primary"
            onClick={() => window.print()}
          >
            Print / Save PDF
          </button>
          <button type="button" className="tbm-btn" onClick={onClose}>
            Close
          </button>
        </div>

        {/* Clean printable receipt sheet shown when user prints / saves as PDF */}
        <div className="tbm-print-sheet" aria-hidden="true">
          {lines.map((raw, idx) => {
            const t = raw.trim();
            if (t === '=') return <div key={idx} className="tbm-ps-double" />;
            if (t === '-') return <div key={idx} className="tbm-ps-dash" />;
            if (t === '') return <div key={idx} className="tbm-ps-blank" />;
            if (t.startsWith('#')) return <div key={idx} className="tbm-ps-center tbm-ps-bold">{t.replace(/^#\s*/, '')}</div>;
            if (t.startsWith('^')) return <div key={idx} className="tbm-ps-center">{t.replace(/^\^\s*/, '')}</div>;
            const bold = t.startsWith('*');
            const body = bold ? raw.replace(/^\s*\*\s*/, '') : raw;
            const bar = body.indexOf('|');
            if (bar >= 0) {
              return (
                <div key={idx} className={`tbm-ps-row ${bold ? 'tbm-ps-bold' : ''}`}>
                  <span>{body.slice(0, bar).trim()}</span>
                  <span>{body.slice(bar + 1).trim()}</span>
                </div>
              );
            }
            return <div key={idx} className={`tbm-ps-row ${bold ? 'tbm-ps-bold' : ''}`}><span>{body}</span></div>;
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default ThermalBillModal;
