import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import StepconeLogo from '/Assets/STEPCONE[1].webp';
import { adminLogin, isAdmin } from '../../utils/adminAuth.js';
import './Admin_Login.css';
import './AdminTheme.css';

// Sign-in for the admin and treasurer dashboards. The password is checked on the server.
const DASH_PATH = '/B90sc86-2025-adm-g19M98R';

const Admin = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.from || DASH_PATH;

  useEffect(() => {
    if (isAdmin()) navigate(next, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await adminLogin(username.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="al-page">
      <form className="al-card" onSubmit={submit}>
        <img src={StepconeLogo} height="40" alt="STEPCONE" />
        <h1>Admin sign-in</h1>
        <p className="al-sub">Admin and treasurer dashboards</p>
        <label htmlFor="al-user">Username</label>
        <input id="al-user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        <label htmlFor="al-pass">Password</label>
        <input id="al-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        {error && <p className="al-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
};

export default Admin;
