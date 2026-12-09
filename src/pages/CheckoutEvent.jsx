import { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { posterForName } from '../utils/eventPosters.js';
import './CheckoutEvent.css';

// Last step before payment: check the event, the team and the amount.
const CheckoutEvent = () => {
  const location = useLocation();
  // a refresh drops the page state, so fall back to the copy saved when the form was submitted
  const saved = () => { try { return JSON.parse(sessionStorage.getItem('sc-checkout') || 'null') || undefined; } catch { return undefined; } };
  const data = location.state?.formDataValue || saved();
  const [loading, setLoading] = useState(false);

  if (!data) {
    return (
      <>
        <Navbar />
        <main className="co-page"><div className="co-card">
          <h1>Nothing to pay for yet</h1>
          <p className="co-sub">Choose an event and fill in its registration form first.</p>
          <Link className="co-btn" to="/">Back to home</Link>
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
    window.location.href = `/stepcone/stepcone_backend/paymentgateway.php?formdata=${encodeURIComponent(JSON.stringify(data))}`;
  };

  return (
    <>
      <Navbar />
      <main className="co-page">
        <div className="co-card">
          <p className="co-eyebrow">Checkout</p>
          <h1>{data.eventName}</h1>
          {data.teamName && <p className="co-sub">Team: {data.teamName}</p>}

          {poster && <img className="co-poster" src={poster} alt="" />}

          <h2>Team members</h2>
          <ol className="co-team">
            {team.map((m, i) => (
              <li key={`${m}-${i}`}>
                {m}{i === 0 ? ' (you)' : ''}
                {Array.isArray(data.phones) && data.phones[i] ? <span className="co-phone"> · {data.phones[i]}</span> : null}
              </li>
            ))}
          </ol>
          <p className="co-sync-note">
            Once payment succeeds, this registration and WhatsApp group link will appear in each listed member&apos;s Student Profile.
          </p>

          <div className="co-total"><span>Total to pay</span><b>{total === null ? '—' : `₹${total}`}</b></div>

          <button type="button" className="co-btn" onClick={pay} disabled={loading || total === null}>
            {loading ? 'Opening payment…' : 'Proceed to payment'}
          </button>
          <Link className="co-back" to={-1}>← Go back and edit</Link>
        </div>
      </main>
    </>
  );
};

export default CheckoutEvent;
