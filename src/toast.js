export const TOAST_EVENT = 'stepcone:toast';

export function showToast(message, type = 'info', duration = 4200) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, {
    detail: {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message: String(message),
      type,
      duration,
    },
  }));
}
