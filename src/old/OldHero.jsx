import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "./old-hero.css";
import "./old-hero-base.css";
import stepconeImg from '/Assets/STEPCONE[1].webp';
import InfinityHero from './InfinityHero.jsx';
import eventsData from '../../public/Assets/events.json';

import { PATHS } from '../paths.js';
const REGISTER_PATH = PATHS.register;

// Home hero: the message and actions on the left, the Genesis-to-Regenesis loop as the visual on the right.
// The hero plays its entrance once the opening screen (#boot in index.html) has gone, so it is actually seen.
function useAfterIntro() {
    const [go, setGo] = useState(() => !document.getElementById('boot'));
    useEffect(() => {
        if (go) return undefined;
        const check = () => {
            const b = document.getElementById('boot');
            if (!b || b.classList.contains('out')) { setGo(true); return true; }
            return false;
        };
        if (check()) return undefined;
        const mo = new MutationObserver(() => { if (check()) mo.disconnect(); });
        mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        const t = setTimeout(() => { setGo(true); mo.disconnect(); }, 15000);
        return () => { mo.disconnect(); clearTimeout(t); };
    }, [go]);
    return go;
}

const WORD = 'STEPCONE';

const StartingPage = () => {
    const go = useAfterIntro();
    // counted from the live events data, so it stays right when events are added in the content editor
    const eventCount = useMemo(
        () => (eventsData?.events || []).reduce(
            (n, cat) => n + (cat.departments || []).reduce((m, d) => m + (d.events || []).length, 0), 0),
        [],
    );

    return (
        <div className="position">
            <div className={`starting-page-main hero2${go ? ' is-go' : ''}`}>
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
                            <span className="hero2-word" aria-label={WORD}>
                                {WORD.split('').map((c, i) => <i key={i} aria-hidden="true" style={{ '--i': i }}>{c}</i>)}
                            </span>
                            <span className="hero2-year">2027</span>
                        </h1>

                        <p className="hero2-theme">
                            <b className="g">Genesis</b><span>to</span><b className="r">Regenesis</b>
                        </p>

                        <p className="hero2-desc">
                            Student technical project and paper contest exhibition at GMRIT-DU, Rajam. 29 &amp; 30 January 2027.
                        </p>

                        <div className="hero2-cta">
                            <Link to={REGISTER_PATH} className="hero2-btn hero2-btn--primary">
                                Register now
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
                            </Link>
                            <Link to="/events" className="hero2-btn hero2-btn--ghost">Explore events</Link>
                        </div>

                        <div className="hero2-countdown">
                        </div>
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
