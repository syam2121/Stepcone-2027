import { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import Navbar from '../Components/Navbar';
import { posterForName } from '../utils/eventPosters.js';
import { BASE } from '../utils/paths.js';
import ThermalBillModal from '../Components/ui/ThermalBillModal';
import './CheckoutEvent.css';

// Compact checkout confirmation card: poster + team summary side-by-side on desktop, stacked on mobile.
const CheckoutEvent = () => {
  const location = useLocation();
  const saved = () => { try { return JSON.parse(sessionStorage.getItem('sc-checkout') || 'null') || undefined; } catch { return undefined; } };
  const data = location.state?.formDataValue || saved();
  const [loading, setLoading] = useState(false);
  const [billOpen, setBillOpen] = useState(false);

  if (!data) {
    return (
      <>
        <Navbar />
        <main className="co-page"><div className="co-card">
          <p className="co-eyebrow">Checkout</p>
          <h1>Nothing to pay for yet</h1>
          <p className="co-sub">Choose an event and complete its registration form first.</p>
          <Link className="co-btn" to="/events?view=all">Browse events</Link>
        </div></main>
      </>
    );
  }

  const amount = Number(data.amount);
  const total = Number.isFinite(amount) && amount > 0 ? amount : null;
  const poster = data.eventName ? posterForName(data.eventName) : '';
  const team = [data.teamLead, ...(Array.isArray(data.members) ? data.members : [])].filter(Boolean);

  const pay = () => {
    setLoading(true);
    window.location.href = `${BASE}stepcone_backend/paymentgateway.php?formdata=${encodeURIComponent(JSON.stringify(data))}`;
  };

  return (
    <>
      <Navbar />
      <main className="co-page">
        <div className={`co-card ${poster ? 'co-card--split' : ''}`}>
          {poster && (
            <div className="co-media">
              <img className="co-poster" src={poster} alt={data.eventName || 'Event poster'} />
            </div>
          )}

          <div className="co-summary">
            <p className="co-eyebrow">Checkout</p>
            <h1>{data.eventName}</h1>
            {data.game && <p className="co-sub">Game: <strong>{data.game}</strong></p>}
            {data.teamName && <p className="co-sub">Team: <strong>{data.teamName}</strong></p>}

            <h2>Members ({team.length})</h2>
            <ol className="co-team">
              {team.map((m, i) => (
                <li key={`${m}-${i}`}>
                  <span>{m}{i === 0 ? ' (you)' : ''}</span>
                  {Array.isArray(data.phones) && data.phones[i] ? <span className="co-phone"> · {data.phones[i]}</span> : null}
                </li>
              ))}
            </ol>
            <p className="co-sync-note">
              Confirmed registration &amp; WhatsApp link appear on every listed member&apos;s profile.
            </p>

            <div className="co-total"><span>Total to pay</span><b>{total === null ? '—' : `₹${total}`}</b></div>

            <button type="button" className="co-btn" onClick={pay} disabled={loading || total === null}>
              {loading ? 'Opening payment…' : 'Proceed to payment'}
            </button>
            <button type="button" className="co-btn co-btn--bill" onClick={() => setBillOpen(true)} disabled={total === null}>
              Preview Bill Receipt
            </button>
            <Link className="co-back" to={-1}>← Edit details</Link>
          </div>
        </div>
      </main>
      <ThermalBillModal
        open={billOpen}
        onClose={() => setBillOpen(false)}
        heading="Checkout — Bill Preview"
        bill={{
          receiptNo: 'PREVIEW',
          category: 'Event Checkout',
          title: data.eventName || 'Event',
          studentName: data.teamLead,
          teamId: data.teamName || '',
          email: data.email || '',
          status: 'PENDING PAYMENT',
          items: [
            { label: data.eventName || 'Registration Fee', amount: total || 0 },
            ...(data.perPerson ? [{ label: `₹${data.perPerson} per person × ${team.length}`, amountText: `₹${total || 0}` }]
              : team.length > 1 ? [{ label: `Team (${team.length} members)`, amountText: 'Included' }] : []),
          ],
          total: total || 0,
          note: 'Complete payment to confirm slot',
        }}
      />
    </>
  );
};

export default CheckoutEvent;
