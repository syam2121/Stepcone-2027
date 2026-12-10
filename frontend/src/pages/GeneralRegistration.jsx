import { useEffect, useState } from 'react';
import PaymentLoadingAnimation from '../components/PaymentLoadingAnimation.jsx';
import Navbar from '../components/Navbar.jsx';
import './GeneralRegistration.css';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';
import { isGeneralRegistrationOpen } from '../utils/eventStatus.js';
import { BASE } from '../utils/paths.js';
import { passPrices } from '../utils/passPrices.js';

// amounts come from siteConfig.json -> passPrices (editable in the admin)
const PACKAGE_TEXT = [
  {
    priceKey: 'withStay',
    title: 'Stay and attend',
    points: [
      'Two-day on-campus accommodation with food.',
      'Access to all STEPCONE events under General Registration.',
      'STEPCONE kit with event materials, goodies and souvenir.',
      'Cultural programs, general events and overnight events.',
      'Free Paper Presentation registration and one workshop of your choice.',
    ],
    note: 'Individual event registration is still needed to take part in a specific event.',
  },
  {
    priceKey: 'passOnly',
    title: 'Attend only',
    points: [
      'Food is not included.',
      'Campus access on both days until night, including overnight events. No accommodation.',
      'Free registration for the Paper Presentation or one workshop of your choice.',
    ],
    note: 'Individual event registration is still needed to take part in specific competitions.',
  },
];

const CONTACTS = [
  { name: 'R. Jyotish', info: '3rd year, AI&DS', phone: '9963151128' },
  { name: 'D. Aditya', info: '3rd year, IT', phone: '9390885866' },
];

// Package choice for students from other colleges.
const GeneralRegistration = () => {
  const [loading, setLoading] = useState(false);
  useContentVersion();
  const prices = passPrices();
  const PACKAGES = PACKAGE_TEXT.map((p) => ({ ...p, amount: prices[p.priceKey] }));
  const generalOpen = isGeneralRegistrationOpen();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    refreshContentOverrides(false);
  }, []);

  const pay = (amount) => {
    if (!generalOpen) return;
    setLoading(true);
    window.location.href = `${BASE}stepcone_backend/g_reg_gateway.php?amount=${amount}`;
  };

  return (
    <>
      <Navbar />
      <main className="gr-page">
        <PaymentLoadingAnimation loading={loading} />
        <header className="gr-head">
          <p className="gr-eyebrow">General registration</p>
          <h1>{generalOpen ? 'Choose your package' : 'General registration is closed'}</h1>
          <p className="gr-sub">
            {generalOpen
              ? 'For students from other colleges. Pick one package to confirm your STEPCONE entry.'
              : 'General passes are currently closed by the STEPCONE organizing committee.'}
          </p>
        </header>

        <div className="gr-grid">
          {PACKAGES.map((p) => (
            <section className="gr-card" key={p.amount}>
              <h2>{p.title}</h2>
              <p className="gr-price">₹{p.amount}</p>
              <ul>{p.points.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="gr-note">{p.note}</p>
              <button type="button" className="gr-btn" onClick={() => pay(p.amount)} disabled={loading || !generalOpen}>
                {!generalOpen ? 'Closed' : loading ? 'Opening payment…' : `Pay ₹${p.amount}`}
              </button>
            </section>
          ))}
        </div>

        <div className="gr-foot">
          <div className="gr-contact">
            <h3>Need help?</h3>
            {CONTACTS.map((c) => (
              <p key={c.phone}><b>{c.name}</b>, {c.info} · <a href={`tel:${c.phone}`}>{c.phone}</a></p>
            ))}
          </div>
        </div>
      </main>
    </>
  );
};

export default GeneralRegistration;
