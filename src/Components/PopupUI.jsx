/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TOAST_EVENT } from '../toast.js';
import './PopupUI.css';

export const ToastHost = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const onToast = (e) => {
      const item = e.detail;
      if (!item) return;
      setItems((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
      }, item.duration || 4200);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  if (items.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div className="sc-toast-stack" role="region" aria-live="polite" aria-label="Notifications">
      {items.map((t) => (
        <div key={t.id} className={`sc-toast sc-toast--${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
          <span className="sc-toast-dot" aria-hidden="true" />
          <span className="sc-toast-msg">{t.message}</span>
          <button
            type="button"
            className="sc-toast-close"
            onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      ))}
    </div>,
    document.body
  );
};

export const Modal = ({ open, onClose, title, subtitle, children, size = 'md' }) => {
  const lastFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    lastFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (lastFocusRef.current && typeof lastFocusRef.current.focus === 'function') {
        lastFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="sc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Dialog'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className={`sc-modal sc-modal--${size}`}>
        <div className="sc-modal-head">
          <div>
            {title && <h2 className="sc-modal-title">{title}</h2>}
            {subtitle && <p className="sc-modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="sc-modal-close" onClick={onClose} aria-label="Close popup" autoFocus>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="sc-modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
};

export const PdfLoader = ({ active, label = 'Generating PDF...' }) => {
  if (!active || typeof document === 'undefined') return null;
  return createPortal(
    <div className="sc-pdf-loader-backdrop" role="status" aria-live="polite" aria-label={label}>
      <div className="sc-pdf-loader-card">
        <div className="sc-pdf-ring-3d" aria-hidden="true">
          <div className="sc-pdf-ring sc-pdf-ring--outer" />
          <div className="sc-pdf-ring sc-pdf-ring--inner" />
          <span className="sc-pdf-ring-badge">PDF</span>
        </div>
        <p className="sc-pdf-loader-text">{label}</p>
      </div>
    </div>,
    document.body
  );
};
