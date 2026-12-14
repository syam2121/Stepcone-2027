// Council members check their referral progress here with their referral code and 4-digit PIN.
import { useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar.jsx';
import FooterDetails from '../components/FooterDetails.jsx';
import { BASE } from '../utils/paths.js';
import './Login.css';
import './CouncilReferrals.css';

const pct = (n, t) => (t > 0 ? Math.min(100, Math.round((n / t) * 100)) : 0);
const when = (s) => (s ? new Date(String(s).replace(' ', 'T')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

export default function CouncilReferrals() {
    const [code, setCode] = useState('');
    const [pin, setPin] = useState('');
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const load = async (e) => {
        if (e) e.preventDefault();
        setLoading(true); setError('');
        try {
            const res = await axios.post(`${BASE}stepcone_backend/referral_status.php`, { code, pin });
            if (res.data && res.data.ok) setData(res.data);
            else setError((res.data && res.data.error) || 'Could not open your page.');
        } catch (err) {
            setError(err?.response?.data?.error || 'Could not reach the server. Try again in a moment.');
        } finally { setLoading(false); }
    };
    const leave = () => { setData(null); setPin(''); };

    const link = data ? `${window.location.origin}${BASE}signup?ref=${data.member.code}` : '';
    const copyLink = async () => { try { await navigator.clipboard.writeText(link); } catch { window.prompt('Copy your link:', link); } };

    return (
        <>
            <Navbar />
            <main className="lg-page cr-page">
                {!data ? (
                    <form className="lg-card" onSubmit={load}>
                        <h1 className="lg-title">Council referral page</h1>
                        <p className="lg-sub">Enter the referral code and the 4-digit PIN you were given to see your progress.</p>
                        {error && <p className="lg-notice lg-notice--error" role="alert">{error}</p>}
                        <div className="lg-field">
                            <label htmlFor="cr-code">Referral code</label>
                            <input id="cr-code" className="su-input" type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
                                maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="4-digit code" required />
                        </div>
                        <div className="lg-field">
                            <label htmlFor="cr-pin">PIN</label>
                            <input id="cr-pin" className="su-input cr-pin" type="password" inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4}
                                value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="4 digits" required />
                        </div>
                        <button type="submit" className="lg-btn" disabled={loading || pin.length !== 4 || code.length !== 4}>
                            {loading ? 'Checking…' : 'Show my progress'}
                        </button>
                    </form>
                ) : (
                    <section className="cr-wrap">
                        <header className="cr-head">
                            {data.member.photo ? <img className="cr-photo" src={data.member.photo} alt="" /> : null}
                            <div>
                                <p className="cr-eyebrow">STEPCONE 2027 · Student council</p>
                                <h1>{data.member.name}</h1>
                                <p className="cr-role">{data.member.designation}</p>
                            </div>
                            <div className="cr-codebox"><span>Your code</span><b>{data.member.code}</b></div>
                        </header>

                        <div className="cr-card">
                            <div className="cr-big"><b>{data.external}</b><span> / {data.member.target}</span><em>{pct(data.external, data.member.target)}%</em></div>
                            <p className="cr-label">students from other colleges referred by you</p>
                            <div className="cr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={data.member.target} aria-valuenow={data.external}><span style={{ width: `${pct(data.external, data.member.target)}%` }} /></div>
                            <div className="cr-stats">
                                <div><b>{Math.max(0, data.member.target - data.external)}</b><span>to go</span></div>
                                <div><b>#{data.rank}</b><span>your rank</span></div>
                                <div><b>{data.gmrit}</b><span>GMRIT students</span></div>
                                <div><b>{data.overall.external} / {data.overall.target}</b><span>whole council</span></div>
                            </div>
                            <div className="cr-share">
                                <p>Share this sign-up link. Your code is filled in for them:</p>
                                <div className="cr-link"><code>{link}</code><button type="button" className="lg-btn" onClick={copyLink}>Copy</button></div>
                            </div>
                        </div>

                        <div className="cr-card">
                            <h2>People you referred ({data.referrals.length})</h2>
                            {data.referrals.length === 0 ? <p className="cr-label">No one yet. Share your code or link.</p> : (
                                <ul className="cr-list">
                                    {data.referrals.map((r, i) => (
                                        <li key={`${r.name}-${i}`}><span><b>{r.name || 'Student'}</b><em>{r.affiliated === '1' ? 'GMRIT' : r.college}</em></span><time>{when(r.created)}</time></li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <div className="cr-actions">
                            <button type="button" className="lg-alt" onClick={() => load()} disabled={loading}>Refresh</button>
                            <button type="button" className="lg-alt" onClick={leave}>Close</button>
                        </div>
                    </section>
                )}
            </main>
            <FooterDetails />
        </>
    );
}
