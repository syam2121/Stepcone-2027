import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate, Link } from "react-router-dom";
import Navbar from "../Components/Navbar.jsx";
import StepConeImg from '/Assets/STEPCONE[1].webp';
import { PATHS, BASE } from '../utils/paths.js';
import "./Login.css";
import "./SignUp.css";

const STEPS = ["About you", "Verify email", "Finish"];

// Create an account in three short steps: about you, verify your email, finish.
const SignUp = () => {
    const [clgBelongs, setClgBelongs] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const [step, setStep] = useState(0);
    const [notice, setNotice] = useState(null); // { type: 'error' | 'ok' | 'info', text }
    const [showPass, setShowPass] = useState(false);
    const stepRef = useRef(null);
    const timerRef = useRef(null);

    const [myEmail, setEmail] = useState({ email: "", username: "", affiliated: "" });
    const [formvalue, setFormvalue] = useState({
        username: "", affiliated: "", jntu: "", nongmrit_clg: "", email: "", otp: "",
        mobile: "", year: "", branch: "", gender: "", password: "", profilepic: "",
        referral: (new URLSearchParams(window.location.search).get("ref") || "").replace(/\D/g, "").slice(0, 4)
    });
    // optional student-council referral code: { state: "idle" | "checking" | "ok" | "bad", name }
    const [refInfo, setRefInfo] = useState({ state: "idle", name: "" });

    useEffect(() => () => clearInterval(timerRef.current), []);

    // confirm the referral code as it is typed (a short pause after the last key); blank is fine
    useEffect(() => {
        const code = formvalue.referral;
        if (code.length < 4) { setRefInfo({ state: "idle", name: "" }); return undefined; }
        setRefInfo({ state: "checking", name: "" });
        let stale = false;
        const t = setTimeout(async () => {
            try {
                const res = await axios.get(`${BASE}stepcone_backend/referral_check.php`, { params: { code } });
                if (!stale) setRefInfo(res.data && res.data.valid ? { state: "ok", name: res.data.name } : { state: "bad", name: "" });
            } catch { if (!stale) setRefInfo({ state: "idle", name: "" }); }
        }, 450);
        return () => { stale = true; clearTimeout(t); };
    }, [formvalue.referral]);

    const handleCollegeChange = (e) => {
        setClgBelongs(e.target.value);
        setEmail((prev) => ({ ...prev, affiliated: e.target.value }));
    };
    const handleInput = (e) => {
        setFormvalue({ ...formvalue, [e.target.name]: e.target.value });
        if (notice) setNotice(null);
    };
    const handleOTP = (e) => {
        setEmail({ ...myEmail, [e.target.name]: e.target.value });
        if (notice) setNotice(null);
    };

    // the server keeps the code; it only answers whether what was typed is right
    const checkOtp = async (otpFromForm) => {
        try {
            const res = await axios.post(`${BASE}stepcone_backend/verify_otp.php`, { email: myEmail.email, otp: String(otpFromForm) });
            return Boolean(res.data) && res.data.status === 'success';
        } catch { return false; }
    };

    // ---------- OTP ----------
    const [isHidden, setIsHidden] = useState(false);
    const [message, setMessage] = useState("");
    const handleEmail = async (e) => {
        e.preventDefault();
        if (!myEmail.email || !/^\S+@\S+\.\S+$/.test(myEmail.email)) {
            setNotice({ type: "error", text: "Enter a valid email first." });
            return;
        }
        setLoading(true);
        setNotice(null);
        setIsHidden(true);

        let time = 60;      // the server allows one code per email per minute
        clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
            setMessage(`You can ask for another code in ${time}s`);
            time--;
            if (time < 0) {
                setIsHidden(false);
                setMessage("");
                clearInterval(timerRef.current);
            }
        }, 1000);

        try {
            const response = await axios.post(`${BASE}stepcone_backend/otp.php`, {
                email: myEmail.email,
                username: myEmail.username,
                affiliated: clgBelongs
            });
            const responseData = response.data;
            if (responseData.status === 'error') throw new Error(responseData.message);
            setNotice({ type: "info", text: responseData.message });
        } catch (err) {
            // the server explains itself (wait a minute, already registered, ...) even when it answers 429
            const serverText = err?.response?.data?.message;
            const own = err && err.message && !/status code|Network/.test(err.message) ? err.message : '';
            setNotice({ type: "error", text: serverText || own || "Could not send the code. Try again in a moment." });
            clearInterval(timerRef.current);
            setIsHidden(false);
            setMessage("");
        } finally {
            setLoading(false);
        }
    };

    // ---------- steps ----------
    const stepIsValid = () => {
        const els = stepRef.current ? stepRef.current.querySelectorAll("input, select") : [];
        for (const el of els) {
            if (!el.checkValidity()) { el.reportValidity(); return false; }
        }
        return true;
    };
    const goNext = async () => {
        if (!stepIsValid()) return;
        if (step === 1 && !(await checkOtp(formvalue.otp))) {
            setNotice({ type: "error", text: "That code is not right. Check the email we sent and try again." });
            return;
        }
        setNotice(null);
        setStep((s) => Math.min(s + 1, STEPS.length - 1));
    };
    const goBack = () => { setNotice(null); setStep((s) => Math.max(s - 1, 0)); };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (step < STEPS.length - 1) { goNext(); return; }
        if (!stepIsValid()) return;
        // the email was already verified in step 2; signUp.php checks that again on the server

        setLoading(true);
        const formData = new FormData();
        formData.append('username', myEmail.username);
        formData.append('affiliated', clgBelongs);
        formData.append('jntu', formvalue.jntu);
        formData.append('nongmrit_clg', formvalue.nongmrit_clg);
        formData.append('email', myEmail.email);
        formData.append('otp', parseInt(formvalue.otp, 10));
        formData.append('mobile', formvalue.mobile);
        formData.append('year', formvalue.year);
        formData.append('branch', formvalue.branch);
        formData.append('gender', formvalue.gender);
        formData.append('password', formvalue.password);
        formData.append('referral', formvalue.referral);

        try {
            const response = await axios.post(`${BASE}stepcone_backend/signUp.php`, formData);
            const { status, message: serverMessage } = response.data;

            if (status === 1) {
                setNotice({ type: "ok", text: serverMessage || "Account created. Taking you to sign in…" });
                setTimeout(() => navigate(PATHS.login), 1400);
            } else {
                setNotice({ type: "error", text: serverMessage || "Could not create the account." });
            }
        } catch (error) {
            console.error("Error during sign up:", error);
            setNotice({ type: "error", text: "Something went wrong. Please try again." });
        } finally {
            setLoading(false);
        }
    };

    const emailLabel = clgBelongs === "1" ? "JNTU mail" : clgBelongs === "0" ? "Gmail" : "Email";
    const created = notice && notice.type === "ok";

    return (
        <>
            <Navbar />
            <main className="lg-page">
                <div className="lg-card su-card">
                    <div className="lg-mark" aria-hidden="true"><img src={StepConeImg} alt="" /></div>

                    <h1 className="lg-title">Create your account</h1>
                    {clgBelongs !== "1" && (
                        <Link to="/bulk-registration" className="su-offer" aria-label="Institutional offer: 15% off for 10 or more students, 25% off for 20 or more. Open college bulk registration.">
                            <span className="su-offer-tag">Institutional offer</span>
                            <span className="su-offer-window" aria-hidden="true">
                                <span className="su-offer-track">
                                    {[0, 1].map((k) => (
                                        <span className="su-offer-set" key={k}>
                                            <span><b>15% off</b> for 10+ students from your college</span><i>•</i>
                                            <span><b>25% off</b> for 20+ students</span><i>•</i>
                                            <span>Register your whole group in one go →</span><i>•</i>
                                        </span>
                                    ))}
                                </span>
                            </span>
                        </Link>
                    )}
                    <p className="lg-sub">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>

                    <ol className="su-steps" aria-label="Progress">
                        {STEPS.map((label, i) => (
                            <li key={label} className={i < step ? "is-done" : i === step ? "is-current" : ""} aria-current={i === step ? "step" : undefined}>
                                <span className="su-bar" /><span className="su-name">{label}</span>
                            </li>
                        ))}
                    </ol>

                    {notice && <p className={`lg-notice lg-notice--${notice.type === "info" ? "ok" : notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</p>}

                    <form onSubmit={handleSubmit} noValidate>
                        <div ref={stepRef} key={step}>
                            {step === 0 && (
                                <>
                                    <div className="lg-field">
                                        <span className="su-label" id="aff-label">I study at</span>
                                        <div className="su-seg" role="radiogroup" aria-labelledby="aff-label">
                                            <label>
                                                <input type="radio" name="affiliation" value="1" checked={clgBelongs === "1"} onChange={handleCollegeChange} required />
                                                <span>GMRIT</span>
                                            </label>
                                            <label>
                                                <input type="radio" name="affiliation" value="0" checked={clgBelongs === "0"} onChange={handleCollegeChange} required />
                                                <span>Another college</span>
                                            </label>
                                        </div>
                                    </div>

                                    <div className="lg-field">
                                        <label htmlFor="su-username">Full name</label>
                                        <input id="su-username" type="text" name="username" className="su-input" autoComplete="name"
                                            value={myEmail.username} onChange={handleOTP} required placeholder="As it should appear on your certificate" />
                                    </div>

                                    {clgBelongs === "1" && (
                                        <div className="lg-field" id="gmrit">
                                            <label htmlFor="su-jntu">JNTU number</label>
                                            <input id="su-jntu" type="text" name="jntu" className="su-input" autoComplete="off"
                                                value={formvalue.jntu} onChange={handleInput} required placeholder="e.g. 24341A1234" />
                                        </div>
                                    )}
                                    {clgBelongs === "0" && (
                                        <div className="lg-field" id="nongmrit">
                                            <label htmlFor="su-college">College name</label>
                                            <input id="su-college" type="text" name="nongmrit_clg" className="su-input" autoComplete="organization"
                                                value={formvalue.nongmrit_clg} onChange={handleInput} required placeholder="Your college" />
                                            <Link className="lg-bulk lg-bulk--inline" to="/bulk-registration">
                                                <b>Coming with 10 or more students?</b>
                                                <span>Your college can register everyone at once: 15% off for 10+, 25% off for 20+.</span>
                                            </Link>
                                        </div>
                                    )}

                                    <div className="lg-field">
                                        <label htmlFor="su-mobile">Mobile number</label>
                                        <input id="su-mobile" type="tel" name="mobile" className="su-input" autoComplete="tel" inputMode="numeric"
                                            value={formvalue.mobile} onChange={handleInput} required placeholder="10-digit number" />
                                    </div>
                                </>
                            )}

                            {step === 1 && (
                                <>
                                    <div className="lg-field">
                                        <label htmlFor="su-email">{emailLabel}</label>
                                        <input id="su-email" type="email" name="email" className="su-input" autoComplete="email"
                                            value={myEmail.email} onChange={handleOTP} required placeholder={clgBelongs === "1" ? "your JNTU mail" : "you@gmail.com"} />
                                        <p className="su-hint">We send a one-time code to this address to confirm it is yours.</p>
                                    </div>

                                    <div className="lg-field">
                                        <label htmlFor="su-otp">One-time code</label>
                                        <div className="su-otp">
                                            <input id="su-otp" type="number" name="otp" className="su-input" inputMode="numeric" autoComplete="one-time-code"
                                                value={formvalue.otp} onChange={handleInput} required placeholder="Enter the code" />
                                            {!isHidden && (
                                                <button type="button" className="su-ghost" onClick={handleEmail}>
                                                    {message === "" && notice && notice.type === "info" ? "Resend" : "Send code"}
                                                </button>
                                            )}
                                        </div>
                                        {message && <p className="su-hint" role="status">{message}</p>}
                                    </div>
                                </>
                            )}

                            {step === 2 && (
                                <>
                                    <div className="su-row">
                                        <div className="lg-field">
                                            <label htmlFor="su-year">Year</label>
                                            <select id="su-year" name="year" className="su-input" value={formvalue.year} onChange={handleInput} required>
                                                <option value="">Select</option>
                                                <option value="1">First</option>
                                                <option value="2">Second</option>
                                                <option value="3">Third</option>
                                                <option value="4">Fourth</option>
                                            </select>
                                        </div>
                                        <div className="lg-field">
                                            <label htmlFor="su-branch">Branch</label>
                                            <select id="su-branch" name="branch" className="su-input" value={formvalue.branch} onChange={handleInput} required>
                                                <option value="">Select</option>
                                                {["CSE", "IT", "AIML", "AIDS", "ECE", "MECH", "CIVIL", "EEE", "CHEM", "OTHERS"].map((b) => (
                                                    <option key={b} value={b}>{b}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="lg-field">
                                        <label htmlFor="su-gender">Gender</label>
                                        <select id="su-gender" name="gender" className="su-input" value={formvalue.gender} onChange={handleInput} required>
                                            <option value="">Select</option>
                                            <option value="M">Male</option>
                                            <option value="F">Female</option>
                                        </select>
                                    </div>

                                    <div className="lg-field">
                                        <label htmlFor="su-password">Password</label>
                                        <div className="su-otp">
                                            <input id="su-password" type={showPass ? "text" : "password"} name="password" className="su-input" autoComplete="new-password"
                                                value={formvalue.password} onChange={handleInput} required minLength={6} placeholder="At least 6 characters" />
                                            <button type="button" className="su-ghost" onClick={() => setShowPass((s) => !s)} aria-pressed={showPass}>
                                                {showPass ? "Hide" : "Show"}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="lg-field">
                                        <label htmlFor="su-ref">Referral code <span className="su-opt">Optional</span></label>
                                        <input id="su-ref" type="text" name="referral" className="su-input" autoComplete="off" inputMode="numeric" pattern="\d{4}|" spellCheck={false}
                                            maxLength={4} value={formvalue.referral} onChange={(e) => handleInput({ target: { name: "referral", value: e.target.value.replace(/\D/g, "").slice(0, 4) } })} placeholder="4-digit code" />
                                        {refInfo.state === "ok" && <p className="su-hint su-ref-ok" role="status">Referred by {refInfo.name}</p>}
                                        {refInfo.state === "bad" && <p className="su-hint su-ref-bad" role="status">This code is not valid. Check it, or leave it blank.</p>}
                                        {refInfo.state === "checking" && <p className="su-hint" role="status">Checking the code…</p>}
                                        {refInfo.state === "idle" && <p className="su-hint">Got a 4-digit code from a student council member? Add it here. You can skip this.</p>}
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="su-actions">
                            {step > 0 && <button type="button" className="lg-alt su-back" onClick={goBack} disabled={loading || created}>Back</button>}
                            <button type="submit" className="lg-btn su-next" disabled={loading || (step === STEPS.length - 1 && created)}>
                                {loading ? <span className="lg-spin" aria-hidden="true" /> : null}
                                {step < STEPS.length - 1 ? (loading ? "Checking…" : "Continue") : (loading ? "Creating account…" : "Create account")}
                            </button>
                        </div>
                    </form>

                    <div className="lg-or"><span>Already registered?</span></div>
                    <Link className="lg-alt" to={PATHS.login}>Sign in</Link>
                </div>
                <p className="lg-foot">STEPCONE 2027 · 29 &amp; 30 January · GMRIT, Rajam</p>
            </main>
        </>
    );
};

export default SignUp;
