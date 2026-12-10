import { useState } from 'react';
import axios from 'axios';
import { notify } from '../utils/notify.js';
import { BASE } from '../utils/paths.js';

const WAIT_KEY = 'sc-last-question';
const WAIT_MS = 10 * 60 * 1000;

// "Have a question?" form in the site footer: sends the question to the help desk (sc_queries).
// Needs a signed-in user; one question per 10 minutes.
const FooterAsk = () => {
  const [query, setQuery] = useState('');
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    const last = Number(localStorage.getItem(WAIT_KEY) || 0);
    if (last && Date.now() - last < WAIT_MS) {
      notify('You can send only one question in 10 minutes.');
      return;
    }
    let user = null;
    try { user = JSON.parse(localStorage.getItem('stepconeUser') || 'null')?.user || null; } catch { user = null; }
    if (!user?.email) {
      notify('Please sign in to send a question.');
      return;
    }
    setBusy(true);
    try {
      const res = await axios.post(`${BASE}stepcone_backend/queries.php`, {
        query: query.trim(), mobile: mobile.trim(), email: user.email, name: user.username || 'Guest User',
      });
      if (res.data?.status === 'success') {
        localStorage.setItem(WAIT_KEY, String(Date.now()));
        setQuery(''); setMobile('');
      }
      notify(res.data?.message || 'Done.');
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not send your question. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sf-ask" aria-labelledby="sf-ask-title">
      <div className="sf-ask-head">
        <h2 id="sf-ask-title">Have a question?</h2>
        <p>Send it to the help desk and the team will get back to you. Sign in first; one question every 10 minutes.</p>
      </div>
      <form className="sf-ask-form" onSubmit={send}>
        <label className="sf-sr" htmlFor="sf-ask-q">Your question</label>
        <textarea id="sf-ask-q" required rows="1" placeholder="Type your question" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="sf-ask-row">
          <label className="sf-sr" htmlFor="sf-ask-m">Mobile number</label>
          <input id="sf-ask-m" required type="tel" inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" title="A 10-digit mobile number"
            placeholder="10-digit mobile number" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} />
          <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
        </div>
      </form>
    </section>
  );
};

export default FooterAsk;
