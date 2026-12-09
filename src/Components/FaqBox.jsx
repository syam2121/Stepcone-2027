/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { showToast } from "../toast.js";
import "./Faq.css";

const encodePath = (path) => btoa(path);
const DETAILS_PATH = `/${encodePath("/stepcone_$_@*502378r 34374 #$%3$%245 details")}`;

const FAQ_ITEMS = [
  {
    q: "How do I create an account?",
    a: "Open Sign-in from the top menu, select \"Create account\", pick GMRIT or Another college, verify your email OTP, and choose your department from the dropdown.",
  },
  {
    q: "How do I register for an event?",
    a: "Open Events, use the search bar or department dropdown to find your event, click Event Details, and press Register now.",
  },
  {
    q: "Where are General Registration packages (₹700 / ₹500)?",
    a: "External participants can choose the ₹700 (with accommodation & food) or ₹500 (event-only) package from General Registration in the menu or the Detailed Info page.",
  },
  {
    q: "How do I raise a support ticket or reset my password?",
    a: "Switch to the \"Raise Ticket\" tab right here in Help Desk or visit the Detailed Info page to send a message directly to the STEPCONE support team.",
  },
  {
    q: "Where can I find my payment receipt & STEPCONE ID?",
    a: "Your receipt is emailed to your registered address after payment. You can also view your STEPCONE ID and registered events inside Profile.",
  },
];

const FaqBox = ({ onClose }) => {
  const [tab, setTab] = useState("faq"); // 'faq' | 'ticket'
  const [openItem, setOpenItem] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("stepconeUser");
      const user = stored ? JSON.parse(stored)?.user : null;
      if (user) {
        setName(user.username || "");
        setEmail(user.email || "");
        setMobile(user.mobile || "");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const submitTicket = async (e) => {
    e.preventDefault();
    if (!email.trim() || !message.trim()) {
      showToast("Please fill in your email and message.", "error");
      return;
    }
    setSending(true);
    try {
      const res = await axios.post("/stepcone/stepcone_backend/queries.php", {
        name: (name || "Guest User").trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        query: `[Help Desk Drawer] ${message.trim()}`,
      });
      if (res.data?.status === "error") {
        showToast(res.data.message || "Could not send ticket.", "error");
        return;
      }
      setMessage("");
      showToast(res.data?.message || "Support ticket sent!", "success");
      setTab("faq");
    } catch {
      showToast("Could not send ticket right now.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="faq-box custom-scrollbar">
      <div className="hd-header">
        <div>
          <p className="hd-eyebrow">STEPCONE 2027</p>
          <h3 className="hd-title">Help Desk</h3>
        </div>
        <button type="button" className="hd-close" onClick={onClose} aria-label="Close Help Desk">
          ×
        </button>
      </div>

      <div className="hd-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "faq"} className={tab === "faq" ? "is-on" : ""} onClick={() => setTab("faq")}>
          FAQs
        </button>
        <button type="button" role="tab" aria-selected={tab === "ticket"} className={tab === "ticket" ? "is-on" : ""} onClick={() => setTab("ticket")}>
          Raise Ticket
        </button>
      </div>

      {tab === "faq" ? (
        <div className="hd-body">
          <div className="hd-faq-list">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openItem === idx;
              return (
                <div className={`hd-faq-item${isOpen ? " is-open" : ""}`} key={item.q}>
                  <button
                    type="button"
                    className="hd-faq-q"
                    aria-expanded={isOpen}
                    onClick={() => setOpenItem(isOpen ? -1 : idx)}
                  >
                    <span>{item.q}</span>
                    <span className="hd-faq-chevron" aria-hidden="true">{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen && <p className="hd-faq-a">{item.a}</p>}
                </div>
              );
            })}
          </div>

          <div className="hd-contact-strip">
            <a href="mailto:stepcone@gmrit.edu.in">stepcone@gmrit.edu.in</a>
            <span>·</span>
            <a href="tel:+919963151128">+91 99631 51128</a>
          </div>
          <Link to={DETAILS_PATH} className="hd-full-link" onClick={onClose}>
            Open full Help Desk &amp; Packages →
          </Link>
        </div>
      ) : (
        <form className="hd-body hd-ticket-form" onSubmit={submitTicket}>
          <label>
            <span>Name</span>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </label>
          <label>
            <span>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          <label>
            <span>Mobile</span>
            <input type="tel" required pattern="[6-9][0-9]{9}" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="10-digit number" />
          </label>
          <label>
            <span>How can we help?</span>
            <textarea required rows="3" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe your question..." />
          </label>
          <button type="submit" className="hd-submit" disabled={sending}>
            {sending ? "Sending..." : "Send Ticket"}
          </button>
        </form>
      )}
    </div>
  );
};

export default FaqBox;
