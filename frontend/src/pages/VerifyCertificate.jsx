import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import FooterDetails from '../components/FooterDetails';
import { BASE } from '../utils/paths';
import { renderCertificateToCanvas, downloadCanvasPng } from '../utils/certificateCanvas';

export default function VerifyCertificate() {
  const [params, setParams] = useSearchParams();
  const initialId = (params.get('id') || '').trim().toUpperCase();
  const [inputId, setInputId] = useState(initialId);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const canvasRef = useRef(null);

  const runVerify = useCallback(async (idToCheck) => {
    const clean = String(idToCheck || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await axios.get(`${BASE}stepcone_backend/verify_certificate.php?id=${encodeURIComponent(clean)}`);
      if (res.data?.status === 'success') {
        setResult(res.data);
      } else {
        setError(res.data?.message || 'Verification failed.');
      }
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not reach verification server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialId) {
      runVerify(initialId);
    }
  }, [initialId, runVerify]);

  useEffect(() => {
    if (!result?.valid || !result?.certificate || !canvasRef.current) return;
    renderCertificateToCanvas(canvasRef.current, result.template, result.certificate);
  }, [result]);

  const onSubmit = (e) => {
    e.preventDefault();
    const clean = inputId.trim().toUpperCase();
    if (!clean) return;
    setParams({ id: clean });
    runVerify(clean);
  };

  const cert = result?.certificate;

  return (
    <>
      <Navbar />
      <main style={{ minHeight: '78vh', padding: '112px 16px 64px', maxWidth: 940, margin: '0 auto' }}>
        <div
          style={{
            borderRadius: 20,
            padding: '28px 24px',
            border: '1px solid var(--t-line, rgba(15,23,42,.12))',
            background: 'var(--t-surface, rgba(255,255,255,.94))',
            boxShadow: 'var(--t-shadow, 0 14px 36px rgba(15,23,42,.08))',
            color: 'var(--t-ink, #0f172a)',
          }}
        >
          <p style={{ margin: '0 0 6px', fontSize: '.78rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--t-olive, #1a7a34)' }}>
            STEPCONE 2027 · Certificate Authenticity
          </p>
          <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(1.5rem, 3vw, 2rem)' }}>Verify Certificate ID</h1>
          <p style={{ margin: '0 0 18px', color: 'var(--t-text-2, #475569)', fontSize: '.95rem' }}>
            Enter the Unique Certificate ID printed on the participant&apos;s STEPCONE 2027 certificate (for example, <code>SC27-XXXX-XXXX</code>).
          </p>

          <form onSubmit={onSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              type="text"
              placeholder="Enter Certificate ID (e.g. SC27-ABCD-1234)"
              value={inputId}
              onChange={(e) => setInputId(e.target.value.toUpperCase())}
              style={{
                flex: '1 1 260px',
                height: 44,
                padding: '0 14px',
                borderRadius: 11,
                border: '1px solid var(--t-line, rgba(15,23,42,.2))',
                background: 'var(--t-raised, #ffffff)',
                color: 'var(--t-ink, #0f172a)',
                fontSize: '.96rem',
                fontWeight: 600,
              }}
              required
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                height: 44,
                padding: '0 22px',
                borderRadius: 11,
                border: 0,
                background: 'var(--t-olive, #1a7a34)',
                color: 'var(--t-on-green, #ffffff)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {loading ? 'Checking…' : 'Verify Certificate'}
            </button>
          </form>

          {error && (
            <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontWeight: 600 }}>
              {error}
            </div>
          )}

          {result && !result.valid && (
            <div style={{ marginTop: 18, padding: '16px 18px', borderRadius: 12, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b' }}>
              <strong style={{ display: 'block', fontSize: '1.05rem', marginBottom: 4 }}>
                {result.cert_status === 'revoked' ? 'Certificate Revoked' : 'Certificate Not Verified'}
              </strong>
              <span>{result.message || `Certificate ID ${cert?.cert_id || inputId} is not valid.`}</span>
            </div>
          )}

          {result?.valid && cert && (
            <div style={{ marginTop: 22 }}>
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: 14,
                  background: 'rgba(22, 163, 74, .1)',
                  border: '1px solid rgba(22, 163, 74, .35)',
                  marginBottom: 18,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.06rem', color: '#15803d' }}>✓ Authentic STEPCONE 2027 Certificate</div>
                  <div style={{ fontSize: '.9rem', marginTop: 3 }}>
                    <strong>{cert.recipient_name}</strong> · {cert.Eventname} · {cert.award_label || 'PARTICIPATION'} · Verified Attended
                  </div>
                </div>
                {cert.image_path ? (
                  <a
                    href={cert.image_path}
                    download={`STEPCONE2027_${cert.cert_id}.png`}
                    style={{
                      padding: '9px 16px',
                      borderRadius: 10,
                      border: 0,
                      background: '#15803d',
                      color: '#fff',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Download Verified Certificate PNG
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => downloadCanvasPng(canvasRef.current, `STEPCONE2027_${cert.cert_id}.png`)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: 10,
                      border: 0,
                      background: '#15803d',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Download Verified Certificate PNG
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 18 }}>
                {[
                  ['Certificate ID', cert.cert_id],
                  ['Recipient', cert.recipient_name],
                  ['Event', cert.Eventname],
                  ['Category / Award', cert.award_label || 'PARTICIPATION'],
                  ['College', cert.college || 'GMRIT'],
                  ['Branch / Dept', cert.branch || '—'],
                  ['Team', cert.team_name || cert.teamId || '—'],
                  ['Attendance', Number(cert.attended) === 1 ? 'Present ✓' : '—'],
                  ['Issued Date', String(cert.issued_at || '').slice(0, 10)],
                ].map(([k, v]) => (
                  <div key={k} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--t-line, rgba(15,23,42,.1))', background: 'var(--t-raised, #f8fafc)' }}>
                    <div style={{ fontSize: '.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--t-text-2, #64748b)' }}>{k}</div>
                    <div style={{ fontWeight: 700, marginTop: 2, wordBreak: 'break-word' }}>{v}</div>
                  </div>
                ))}
              </div>

              {cert.image_path ? (
                <img
                  src={cert.image_path}
                  alt={`Verified certificate ${cert.cert_id}`}
                  style={{ width: '100%', height: 'auto', borderRadius: 14, border: '1px solid var(--t-line, rgba(15,23,42,.15))', display: 'block', background: '#fff' }}
                />
              ) : (
                <canvas
                  ref={canvasRef}
                  style={{ width: '100%', height: 'auto', borderRadius: 14, border: '1px solid var(--t-line, rgba(15,23,42,.15))', display: 'block', background: '#fff' }}
                />
              )}
            </div>
          )}

          <div style={{ marginTop: 22, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, fontSize: '.86rem' }}>
            <Link to="/" style={{ color: 'var(--t-olive, #1d6fb8)', fontWeight: 600, textDecoration: 'none' }}>← Back to STEPCONE 2027</Link>
            <Link to="/profile" style={{ color: 'var(--t-olive, #1d6fb8)', fontWeight: 600, textDecoration: 'none' }}>Student Profile →</Link>
          </div>
        </div>
      </main>
      <FooterDetails />
    </>
  );
}
