import React, { useState } from "react";
import axios from "axios";
import "./Auth.css";
import stepConeLogo from "/Assets/STEPCONE[1].webp";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Navbar from "./Navbar.jsx";
import InfinityHero from "./InfinityHero.jsx";
import LoadingAnimation from './LoadingAnimation.jsx';

const encodePath = (path) => btoa(path);

const Login = () => {
    const navigate = useNavigate();
    // Pages that send a visitor here (for example "Register") pass where to go back to after signing in.
    const location = useLocation();
    const [loading, setLoading] = useState(false);
    const [formValue, setFormValue] = useState({ email: "", password: "" });
    const [showPass, setShowPass] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    // forgot password, shown inline instead of a browser prompt
    const [resetOpen, setResetOpen] = useState(false);
    const [resetEmail, setResetEmail] = useState("");
    const [resetNotice, setResetNotice] = useState(null);

    const handleInput = (e) => {
        setFormValue({ ...formValue, [e.target.name]: e.target.value });
        if (errorMessage) setErrorMessage("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setErrorMessage("");

        try {
            const response = await axios.post("/stepcone/stepcone_backend/login.php", {
                email: formValue.email,
                password: formValue.password,
            });
            const responseData = response.data;
            if (responseData.status === "success") {
                localStorage.setItem("stepconeUser", JSON.stringify({ user: { email: formValue.email } }));

                if (location.state && location.state.redirectTo) {
                    navigate(location.state.redirectTo, { state: location.state.redirectState });
                    return;
                }

                if (responseData.affiliated === "1") {
                    window.location.href = "/stepcone/";
                } else if (responseData.nongmruser.accomodation === "0" && responseData.nongmruser.paid_amount == 0) {
                    navigate(`/${encodePath("/stepcone_$_**23209@&***(072462)8''8&#%$@^#@#%$^&*^&%^$%#$@#General-Registration")}`);
                } else {
                    window.location.href = "/stepcone/";
                }
            } else {
                setErrorMessage(responseData.message || "Email or password is incorrect.");
            }
        } catch (error) {
            console.error("Error during login:", error);
            setErrorMessage("Could not reach the server. Check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleGetPassword = async (e) => {
        e.preventDefault();
        if (!resetEmail) return;
        setLoading(true);
        setResetNotice(null);
        try {
            const response = await axios.post("/stepcone/stepcone_backend/get_mail_password.php", { email: resetEmail });
            if (response.data) {
                setResetNotice({ type: "info", text: response.data.message });
            }
        } catch (error) {
            setResetNotice({ type: "error", text: "Could not send the password. Try again in a moment." });
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Navbar />
            <main className="auth-page" id="login-main">
                <LoadingAnimation loading={loading} />
                <div className="auth-card">
                    <aside className="auth-brand">
                        <InfinityHero />
                        <div className="auth-brand-inner">
                            <img src={stepConeLogo} alt="" />
                            <p className="auth-brand-title">STEPCONE 2027</p>
                            <p className="auth-brand-theme"><b className="g">Genesis</b> to <b className="r">Regenesis</b></p>
                            <p className="auth-brand-meta">19th edition · 29th &amp; 30th January</p>
                        </div>
                    </aside>

                    <div className="auth-form-wrap">
                        <h1 className="auth-title">Sign in</h1>
                        <p className="auth-sub">Use the email you registered with</p>

                        {errorMessage && <p className="auth-notice auth-notice--error" role="alert">{errorMessage}</p>}

                        <form onSubmit={handleSubmit} noValidate={false}>
                            <div className="auth-field">
                                <label htmlFor="login-email">Email</label>
                                <input
                                    id="login-email"
                                    type="email"
                                    name="email"
                                    placeholder="you@example.com"
                                    className="auth-input"
                                    autoComplete="email"
                                    value={formValue.email}
                                    onChange={handleInput}
                                    required
                                />
                            </div>
                            <div className="auth-field">
                                <label htmlFor="login-password">Password</label>
                                <div className="auth-pass">
                                    <input
                                        id="login-password"
                                        type={showPass ? "text" : "password"}
                                        name="password"
                                        placeholder="Your password"
                                        className="auth-input"
                                        autoComplete="current-password"
                                        value={formValue.password}
                                        onChange={handleInput}
                                        required
                                    />
                                    <button type="button" className="auth-pass-toggle" onClick={() => setShowPass((s) => !s)} aria-pressed={showPass}>
                                        {showPass ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>

                            <div className="auth-between">
                                <span />
                                <button type="button" className="auth-link" onClick={() => { setResetOpen((o) => !o); setResetEmail(formValue.email); setResetNotice(null); }} aria-expanded={resetOpen}>
                                    Forgot password?
                                </button>
                            </div>

                            {resetOpen && (
                                <div className="auth-reset">
                                    <div className="auth-field">
                                        <label htmlFor="reset-email">Registered email</label>
                                        <input id="reset-email" type="email" className="auth-input" autoComplete="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} placeholder="you@example.com" />
                                    </div>
                                    {resetNotice && <p className={`auth-notice auth-notice--${resetNotice.type}`} role="status">{resetNotice.text}</p>}
                                    <button type="button" className="auth-btn auth-btn--ghost auth-btn--sm" onClick={handleGetPassword} disabled={!resetEmail || loading}>
                                        Email me my password
                                    </button>
                                </div>
                            )}

                            <button type="submit" className="auth-btn" disabled={loading}>
                                {loading ? "Signing in…" : "Sign in"}
                            </button>
                        </form>

                        <p className="auth-foot">
                            New to STEPCONE?{" "}
                            <Link
                                to={`/${encodePath("/stepcone_$_@&&& 530$215 3478rg3 fv348r34 && --signup")}`}
                                className="auth-link"
                            >
                                Create an account
                            </Link>
                        </p>
                    </div>
                </div>
            </main>
        </>
    );
};

export default Login;
