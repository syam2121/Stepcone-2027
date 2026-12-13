// One design, two colour modes. The design is always the dark teal one (<html data-theme="classic">).
// Light mode is that same design with every colour inverted (<html data-mode="light">, see inverted.css).
// Every visit opens in the dark mode; using the toggle changes it for the rest of this visit only (sessionStorage).
// index.html sets both attributes before the page paints, so there is no flash.
import { useSyncExternalStore } from 'react';

const KEY = 'sc-theme';
const listeners = new Set();

function current() {
  return document.documentElement.dataset.mode === 'light' ? 'light' : 'classic';
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = 'classic';
  if (theme === 'light') root.dataset.mode = 'light'; else delete root.dataset.mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f9eae3' : '#06151c');
}

export function setTheme(theme) {
  try { sessionStorage.setItem(KEY, theme); } catch { /* private mode: it lasts until the page reloads */ }
  applyTheme(theme);
  listeners.forEach((fn) => fn());
}

export function useTheme() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    current,
    () => 'classic',
  );
}
