import { setTheme, useTheme } from '../utils/theme.js';
import './ThemeSwitch.css';

// Light / dark toggle with a sun and a moon. Light = the new look, dark = the earlier (classic) site.
const ThemeSwitch = ({ className = '' }) => {
  const theme = useTheme();
  const dark = theme === 'classic';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark theme"
      title={dark ? 'Dark theme is on. Click for the light theme.' : 'Light theme is on. Click for the dark theme.'}
      className={`ts${dark ? ' is-on' : ''} ${className}`}
      onClick={() => setTheme(dark ? 'light' : 'classic')}
    >
      <span className="ts-thumb" aria-hidden="true" />
      <span className="ts-ico" aria-hidden="true">☀️</span>
      <span className="ts-ico" aria-hidden="true">🌙</span>
    </button>
  );
};

export default ThemeSwitch;
