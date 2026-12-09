import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./StartingPage.css";
import "./Hero.css";
import stepconeImg from '/Assets/STEPCONE[1].webp';
import InfinityHero from './InfinityHero.jsx';
import eventsData from '../../public/Assets/events.json';

const encodePath = (path) => btoa(path);
const REGISTER_PATH = `/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ && --registrations")}`;

const HERO_SEEN_KEY = 'sc_hero_opened_v1';

// Home hero: the message and actions on the left, the Genesis-to-Regenesis loop as the visual on the right.
const StartingPage = () => {
    const [seenBefore] = useState(() => {
        try { return sessionStorage.getItem(HERO_SEEN_KEY) === '1'; } catch { return false; }
    });

    useEffect(() => {
        try { sessionStorage.setItem(HERO_SEEN_KEY, '1'); } catch { /* ignore */ }
    }, []);

    // counted from the live events data, so it stays right when events are added in the content editor
    const eventCount = useMemo(
        () => (eventsData?.events || []).reduce(
            (n, cat) => n + (cat.departments || []).reduce((m, d) => m + (d.events || []).length, 0), 0),
        [],
    );

    return (
        <div className="position">
            <div className={`starting-page-main hero2${seenBefore ? ' hero2--seen' : ''}`}>
                <div className="landing-box hero2-bg">
                    <InfinityHero backdrop={false} />
                    <div className="hero2-shade" aria-hidden="true" />
                </div>

                <div className="hero2-inner">
                    <div className="hero2-copy">
                        <p className="hero2-eyebrow">
                            <img src={stepconeImg} alt="" className="hero2-mark" />
                            <span>National level <span className="hero2-sep">·</span> 19th edition</span>
                        </p>

                        <h1 className="hero2-title">
                            <span className="hero2-word">STEPCONE</span>
                            <span className="hero2-year">2027</span>
                        </h1>

                        <p className="hero2-theme">
                            <b className="g">Genesis</b><span>to</span><b className="r">Regenesis</b>
                        </p>

                        <p className="hero2-desc">
                            Student technical project and paper contest exhibition at GMRIT, Rajam. 29 &amp; 30 January 2027.
                        </p>

                        <div className="hero2-cta">
                            <Link to={REGISTER_PATH} className="hero2-btn hero2-btn--primary">
                                Register now
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
                            </Link>
                            <Link to="/events" className="hero2-btn hero2-btn--ghost">Explore events</Link>
                        </div>

                        <button
                            type="button"
                            className="hero2-reserved"
                            onClick={() => window.dispatchEvent(new CustomEvent('stepcone:open-reg-popup'))}
                            aria-label="Show available open registrations"
                        >
                            <span>Registrations Open · View available events</span>
                        </button>
                    </div>
                </div>

                <ul className="hero2-stats" aria-label="STEPCONE 2027 at a glance">
                    <li><b>19th</b><span>Edition</span></li>
                    <li><b>{eventCount > 0 ? eventCount : 'Soon'}</b><span>{eventCount > 0 ? 'Events' : 'Events announced'}</span></li>
                    <li><b>2 days</b><span>29 – 30 Jan 2027</span></li>
                    <li><b>National</b><span>Level fest</span></li>
                </ul>
            </div>
        </div>
    );
};

export default StartingPage;
