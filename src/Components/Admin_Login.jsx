import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './Admin_Login.css';
import StepconeLogo from '/Assets/STEPCONE[1].webp';
import { adminLogin, isAdmin } from '../adminAuth.js';

// Sign-in for the admin and treasurer dashboards. The password is checked on the server
// (admin_api); nothing about the account is stored in this page.
const DASH_PATH = "/B90sc86-2025-adm-g19M98R";

const Admin = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.from || DASH_PATH;

  useEffect(() => {
    if (isAdmin()) navigate(next, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await adminLogin(username.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='admin-login-main'>
      <div className='admin-login-container'>
        <div className='admin-login-box'>
          <img src={StepconeLogo} height='44' alt="Stepcone Logo" />
          <h1>Admin sign-in</h1>
          <p>Admin and treasurer dashboards</p>
          <form onSubmit={handleSubmit}>
            <input
              type="text"
              className='form-control admin-login-username mb-3'
              id="adminUsername"
              placeholder='Username'
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
            <input
              type="password"
              name="password"
              className="form-control mb-3"
              id="adminPassword"
              placeholder='Password'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            {error && <p className="text-danger small mb-3" role="alert">{error}</p>}
            <div>
              <button
                type="submit"
                className='px-3 py-2 w-100 bg-primary text-light rounded border-0'
                style={{ cursor: busy ? 'wait' : 'pointer' }}
                disabled={busy}
              >
                {busy ? 'Signing in…' : 'Login'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

export default Admin
