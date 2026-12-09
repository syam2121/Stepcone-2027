import { useState, useEffect } from "react";
import "./Details.css";
import FooterDetails from "./FooterDetails.jsx";
import NavBar from "./Navbar.jsx";
import axios from "axios";
import { showToast } from "../toast.js";

import PastGallery from './PastGallery.jsx';
import AboutSlider from './AboutSlider';

const QUERY_CATEGORIES = [
    "General Registration",
    "Event Registration / Team",
    "Payment & Receipt",
    "Account / Password",
    "Accommodation & Travel",
    "Other",
];

const Details = () => {
    const [currentStudData, setCurrentStudData] = useState(null);
    const [lastQueryTime, setLastQueryTime] = useState(null);
    const [category, setCategory] = useState("General Registration");
    const [guestName, setGuestName] = useState("");
    const [guestEmail, setGuestEmail] = useState("");
    const [mobile, setMobile] = useState("");
    const [queryText, setQueryText] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        try {
            const stored = localStorage.getItem("stepconeUser");
            if (stored) {
                const parsed = JSON.parse(stored);
                if (parsed?.user) {
                    setCurrentStudData(parsed.user);
                    setGuestName(parsed.user.username || "");
                    setGuestEmail(parsed.user.email || "");
                    setMobile(parsed.user.mobile || "");
                }
            }
        } catch (e) {
            console.error("Failed to load user from storage", e);
        }
    }, []);

    const sendQueryToDb = async (e) => {
        e.preventDefault();
        const currentTime = Date.now();
        if (lastQueryTime && (currentTime - lastQueryTime) / 60000 < 10) {
            showToast("Please wait 10 minutes before submitting another ticket.", "warning");
            return;
        }
        const email = (currentStudData?.email || guestEmail).trim();
        const name = (currentStudData?.username || guestName || "Guest User").trim();
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
            showToast("Please enter a valid email address so our team can reply.", "error");
            return;
        }
        if (!queryText.trim()) {
            showToast("Please enter your question or issue.", "error");
            return;
        }

        setSubmitting(true);
        try {
            const response = await axios.post("/stepcone/stepcone_backend/queries.php", {
                query: `[${category}] ${queryText.trim()}`,
                email,
                mobile: mobile.trim(),
                name,
            });
            if (response.data?.status === "error") {
                showToast(response.data.message || "Could not submit ticket.", "error");
                return;
            }
            setLastQueryTime(currentTime);
            setQueryText("");
            showToast(response.data?.message || "Help desk ticket submitted.", "success");
        } catch {
            showToast("Unable to send ticket right now. Please try again later.", "error");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <NavBar />
            <div className="details-main p-3 p-sm-5">
                <div className="details-content position-relative">
                    <div className="mt-5 text-center py-3 details-title">
                        ABOUT STEPCONE
                    </div>
                    <hr className="dx-divider" />

                    <div className="details-gmr">
                        <div className="gmrit-parent" style={{ maxWidth: '680px', margin: '0 auto' }}>
                            <AboutSlider />
                        </div>

                        <div className="dx-highlights">
                            <div className="dx-hi-card">
                                <span className="dx-hi-kicker">Since 2006 · 19th Edition</span>
                                <strong>National Tech Fest</strong>
                                <p>Students&apos; Technical Paper Contest &amp; Exhibition hosted at GMRIT, Rajam.</p>
                            </div>
                            <div className="dx-hi-card">
                                <span className="dx-hi-kicker">Theme 2027</span>
                                <strong>Genesis to Regenesis</strong>
                                <p>Flagship challenges, technical contests, workshops, project expos, and culturals.</p>
                            </div>
                            <div className="dx-hi-card">
                                <span className="dx-hi-kicker">Dates &amp; Venue</span>
                                <strong>29 &amp; 30 Jan 2027</strong>
                                <p>Two days of innovation, hands-on engineering, and inter-collegiate competition.</p>
                            </div>
                        </div>
                    </div>

                    <hr className="dx-divider my-5" />
                    <PastGallery />
                    <hr className="dx-divider my-5" />

                    <div className="dx-row">
                        <div className="dx-card" role="region" aria-labelledby="dx-packages">
                            <p className="dx-eyebrow">General registration</p>
                            <h2 className="dx-title" id="dx-packages">What each package includes</h2>

                            <h3 className="dx-pack"><span className="dx-price">₹700</span> Event + stay package</h3>
                            <ul className="dx-list">
                                <li>Two days of on-campus accommodation with food.</li>
                                <li>Access to all STEPCONE events under General Registration (individual event registration required).</li>
                                <li>STEPCONE kit with event material, goodies, and souvenir.</li>
                                <li>Entry to cultural programmes, general events, and overnight events.</li>
                                <li>Free registration for Paper Presentation and one workshop of your choice.</li>
                            </ul>

                            <h3 className="dx-pack"><span className="dx-price">₹500</span> Event-only package</h3>
                            <ul className="dx-list">
                                <li>Campus access on both days until night, including overnight events (no accommodation/food).</li>
                                <li>Free registration for Paper Presentation or one workshop of your choice.</li>
                                <li>Updates and resources delivered to your registered email.</li>
                            </ul>
                        </div>

                        <div className="dx-card" role="region" aria-labelledby="dx-questions">
                            <p className="dx-eyebrow">Help desk &amp; support</p>
                            <h2 className="dx-title" id="dx-questions">Raise a support ticket</h2>
                            <p className="dx-note">
                                Need help with registration, payments, or events? Submit a ticket below or email{' '}
                                <a className="dx-mail-link" href="mailto:stepcone@gmrit.edu.in">stepcone@gmrit.edu.in</a>.
                            </p>
                            <form className="dx-form" onSubmit={sendQueryToDb}>
                                {!currentStudData?.email && (
                                    <div className="dx-form-grid">
                                        <div>
                                            <label htmlFor="hd-name">Your name</label>
                                            <input
                                                id="hd-name"
                                                type="text"
                                                required
                                                value={guestName}
                                                onChange={(e) => setGuestName(e.target.value)}
                                                placeholder="Full name"
                                            />
                                        </div>
                                        <div>
                                            <label htmlFor="hd-email">Email address</label>
                                            <input
                                                id="hd-email"
                                                type="email"
                                                required
                                                value={guestEmail}
                                                onChange={(e) => setGuestEmail(e.target.value)}
                                                placeholder="you@example.com"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="dx-form-grid">
                                    <div>
                                        <label htmlFor="hd-cat">Topic</label>
                                        <select id="hd-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                                            {QUERY_CATEGORIES.map((c) => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="mobile">Mobile number</label>
                                        <input
                                            required
                                            type="tel"
                                            name="mobile"
                                            id="mobile"
                                            inputMode="numeric"
                                            maxLength={10}
                                            pattern="[6-9][0-9]{9}"
                                            title="A 10-digit mobile number"
                                            placeholder="10-digit mobile number"
                                            value={mobile}
                                            onChange={(e) => setMobile(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <label htmlFor="query">Describe your question</label>
                                <textarea
                                    required
                                    name="query"
                                    id="query"
                                    rows="4"
                                    placeholder="Share details (event name, email, or transaction ID if applicable)"
                                    value={queryText}
                                    onChange={(e) => setQueryText(e.target.value)}
                                />
                                <button type="submit" className="dx-submit" disabled={submitting}>
                                    {submitting ? "Submitting..." : "Submit ticket"}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
            <FooterDetails />
        </>
    );
};

export default Details;
