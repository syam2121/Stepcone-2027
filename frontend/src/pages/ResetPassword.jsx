import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar.jsx';
import { PATHS, BASE } from '../utils/paths.js';
import './EventRegisterForm.css';

// Opened from the link in the "forgot password" email: choose a new password.
const ResetPassword = () => {
    const [params] = useSearchParams();
    const token = params.get('token') || '';
    const [password, setPassword] = useState('');
    const [again, setAgain] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setError('');
        if (password.length < 6) { setError('Choose a password of at least 6 characters.'); return; }
        if (password !== again) { setError('The two passwords do not match.'); return; }
        setBusy(true);
        try {
            const res = await axios.post(`${BASE}stepcone_backend/reset_password.php`, { token, password });
            if (res.data?.status === 'success') setDone(true);
            else setError(res.data?.message || 'Could not change the password.');
        } catch {
            setError('Could not reach the server. Check your connection and try again.');
        }
        setBusy(false);
    };

    return (
        <>
            <Navbar />
            <main className="rf-page">
                <form className="rf-card" onSubmit={submit}>
                    <p className="rf-eyebrow">Account</p>
                    <h1>Choose a new password</h1>
                    {done ? (
                        <>
                            <p className="rf-sub">Your password has been changed.</p>
                            <Link className="rf-btn" to={PATHS.login}>Sign in</Link>
                        </>
                    ) : !token ? (
                        <>
                            <p className="rf-sub">This reset link is not valid. Ask for a new one from the sign-in page.</p>
                            <Link className="rf-btn" to={PATHS.login}>Go to sign in</Link>
                        </>
                    ) : (
                        <>
                            <label htmlFor="rp-new">New password</label>
                            <input id="rp-new" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                            <label htmlFor="rp-again">Type it again</label>
                            <input id="rp-again" type="password" autoComplete="new-password" required minLength={6} value={again} onChange={(e) => setAgain(e.target.value)} />
                            {error && <p className="rf-error" role="alert">{error}</p>}
                            <button type="submit" className="rf-btn" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
                        </>
                    )}
                </form>
            </main>
        </>
    );
};

export default ResetPassword;
