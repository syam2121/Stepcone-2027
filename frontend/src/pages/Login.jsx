import { useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import stepConeLogo from '/Assets/STEPCONE[1].webp';
import { PATHS, APP_BASE, BASE } from '../utils/paths.js';
import './Login.css';

const Icon = ({ children }) => (
    <svg className="lg-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const MailIcon = () => <Icon><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m3.5 7 8.5 6 8.5-6" /></Icon>;
const LockIcon = () => <Icon><rect x="4" y="10.5" width="16" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Icon>;
const EyeIcon = ({ off }) => (
    <Icon>
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.8" />
        {off && <path d="m4 4 16 16" />}
    </Icon>
);

// Sign in. A second view in the same card handles "forgot password" (an emailed reset link).
const Login = () => {
    const navigate = useNavigate();
    // Pages that send a visitor here (for example "Register") pass where to go back to after signing in.
    const location = useLocation();

    const [view, setView] = useState('signin');           // 'signin' | 'reset'
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState({ email: '', password: '' });
    const [showPass, setShowPass] = useState(false);
    const [error, setError] = useState('');
    const [resetEmail, setResetEmail] = useState('');
    const [notice, setNotice] = useState(null);           // { type: 'ok' | 'error', text }

    const onInput = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
        if (error) setError('');
    };

    const signIn = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const { data } = await axios.post(`${BASE}stepcone_backend/login.php`, { email: form.email, password: form.password });
            if (data.status === 'success') {
                localStorage.setItem('stepconeUser', JSON.stringify({ user: { email: form.email } }));

                if (location.state && location.state.redirectTo) {
                    navigate(location.state.redirectTo, { state: location.state.redirectState });
                    return;
                }
                if (data.affiliated === '1') {
                    window.location.href = APP_BASE;
                } else if (data.nongmruser.accomodation === '0' && data.nongmruser.paid_amount == 0) {
                    navigate(PATHS.general);
                } else {
                    window.location.href = APP_BASE;
                }
            } else {
                setError(data.message || 'Email or password is incorrect.');
            }
        } catch (err) {
            console.error('Error during login:', err);
            setError('Could not reach the server. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    const openReset = () => { setResetEmail(form.email); setNotice(null); setView('reset'); };

    const sendLink = async (e) => {
        e.preventDefault();
        if (!resetEmail) return;
        setLoading(true);
        setNotice(null);
        try {
            const { data } = await axios.post(`${BASE}stepcone_backend/get_mail_password.php`, { email: resetEmail });
            setNotice({ type: data?.status === 'success' ? 'ok' : 'error', text: data?.message || 'Done.' });
        } catch {
            setNotice({ type: 'error', text: 'Could not send the reset link. Try again in a moment.' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Navbar />
            <main className="lg-page">
                <div className="lg-card">
                    <div className="lg-mark" aria-hidden="true"><img src={stepConeLogo} alt="" /></div>

                    {view === 'signin' ? (
                        <form onSubmit={signIn}>
                            <h1 className="lg-title">Welcome back</h1>
                            <p className="lg-sub">Sign in to register for events and manage your team.</p>

                            {error && <p className="lg-notice lg-notice--error" role="alert">{error}</p>}

                            <div className="lg-field">
                                <label htmlFor="lg-email">Email</label>
                                <div className="lg-wrap">
                                    <MailIcon />
                                    <input id="lg-email" name="email" type="email" placeholder="you@example.com" autoComplete="email"
                                        value={form.email} onChange={onInput} required />
                                </div>
                            </div>

                            <div className="lg-field">
                                <div className="lg-label-row">
                                    <label htmlFor="lg-pass">Password</label>
                                    <button type="button" className="lg-link" onClick={openReset}>Forgot password?</button>
                                </div>
                                <div className="lg-wrap">
                                    <LockIcon />
                                    <input id="lg-pass" name="password" type={showPass ? 'text' : 'password'} placeholder="Your password" autoComplete="current-password"
                                        value={form.password} onChange={onInput} required />
                                    <button type="button" className="lg-eye" onClick={() => setShowPass((s) => !s)}
                                        aria-label={showPass ? 'Hide password' : 'Show password'} aria-pressed={showPass}>
                                        <EyeIcon off={showPass} />
                                    </button>
                                </div>
                            </div>

                            <button type="submit" className="lg-btn" disabled={loading}>
                                {loading ? <span className="lg-spin" aria-hidden="true" /> : null}
                                {loading ? 'Signing in…' : 'Sign in'}
                            </button>

                            <div className="lg-or"><span>New to STEPCONE?</span></div>
                            <Link className="lg-alt" to={PATHS.signup}>Create an account</Link>
                            <Link className="lg-bulk" to="/bulk-registration">
                                <b>Registering a group from another college?</b>
                                <span>College bulk registration: 15% off for 10+ students, 25% off for 20+.</span>
                            </Link>
                        </form>
                    ) : (
                        <form onSubmit={sendLink}>
                            <h1 className="lg-title">Reset your password</h1>
                            <p className="lg-sub">Enter your registered email. We will send you a link to choose a new password.</p>

                            {notice && <p className={`lg-notice lg-notice--${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}</p>}

                            <div className="lg-field">
                                <label htmlFor="lg-reset">Registered email</label>
                                <div className="lg-wrap">
                                    <MailIcon />
                                    <input id="lg-reset" type="email" placeholder="you@example.com" autoComplete="email"
                                        value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} required />
                                </div>
                            </div>

                            <button type="submit" className="lg-btn" disabled={loading || !resetEmail}>
                                {loading ? <span className="lg-spin" aria-hidden="true" /> : null}
                                {loading ? 'Sending…' : 'Send reset link'}
                            </button>
                            <button type="button" className="lg-alt lg-alt--btn" onClick={() => { setView('signin'); setNotice(null); }}>Back to sign in</button>
                        </form>
                    )}
                </div>
                <p className="lg-foot">STEPCONE 2027 · 29 &amp; 30 January · GMRIT, Rajam</p>
            </main>
        </>
    );
};

export default Login;
