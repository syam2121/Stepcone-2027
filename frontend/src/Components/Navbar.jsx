import { useEffect, useState } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import axios from "axios";
import StepconeLogoImg from "/Assets/STEPCONE[1].webp";
import "./Navbar.css";
import ThemeSwitch from "./ThemeSwitch.jsx";
import { mayBeSignedIn, clearSignedInNote } from "../utils/session.js";
import { PATHS, BASE } from '../utils/paths.js';
import { isPageHidden, useContentVersion } from "../utils/contentOverride.js";

const ABOUT = PATHS.about;
const GENERAL = PATHS.general;
const PROFILE = PATHS.profile;
const LOGIN = PATHS.login;

const Arrow = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7" /><path d="M8 7h9v9" /></svg>
);

// Top navigation: the logo on the left, a white pill of links in the middle, the sign-in or profile button on the right.
// On phones the links fold into a menu.
const Navbar = () => {
  useContentVersion();
  const [checkLoggedIn, setCheckLoggedIn] = useState("0");
  const [currentStudData, setCurrentStudData] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  // Single session round-trip instead of sequential isloggedin -> userdata calls
  useEffect(() => {
    if (!mayBeSignedIn()) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const userRes = await axios.get(`${BASE}stepcone_backend/userdata.php`);
        if (cancelled) return;
        const d = userRes.data;
        if (d && d.user && d.session?.myemail) {
          setCheckLoggedIn("1");
          setCurrentStudData(d);
        } else {
          clearSignedInNote();
        }
      } catch (error) {
        console.error("Unable to fetch session state", error);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { setIsMenuOpen(false); }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const showGeneral = currentStudData && checkLoggedIn === "1"
    && currentStudData.user.affiliated === "0" && currentStudData.user.accomodation === "0";

  const links = [
    !isPageHidden("home") && { to: "/", label: "Home", match: (p) => p === "/" },
    !isPageHidden("about") && { to: ABOUT, label: "About", match: (p) => p === ABOUT },
    !isPageHidden("events") && { to: "/events", label: "Events", match: (p) => p.startsWith("/events") },
    !isPageHidden("team") && { to: "/aboutTeam", label: "Event Crew", match: (p) => p === "/aboutTeam" },
    !isPageHidden("eventMonitors") && { to: "/event-monitors", label: "Event Monitors", match: (p) => p === "/event-monitors" },
    showGeneral && !isPageHidden("generalReg") && { to: GENERAL, label: "General Reg.", match: (p) => p === GENERAL },
  ].filter(Boolean);
  const rawAccount = checkLoggedIn === "1"
    ? { to: PROFILE, label: "Profile", active: location.pathname === PROFILE, hidden: isPageHidden("profile") }
    : { to: LOGIN, label: "Sign in", active: location.pathname === LOGIN, hidden: isPageHidden("login") };
  const account = rawAccount.hidden ? null : rawAccount;

  return (
    <>
      <a className="skip-link" href="#content" onClick={(e) => { const t = document.getElementById("content"); if (t) { e.preventDefault(); t.focus(); t.scrollIntoView(); } }}>Skip to content</a>
      <header className={`nb nav-main${scrolled ? " is-scrolled" : ""}${isMenuOpen ? " is-open" : ""}`}>
        <div className="nb-in">
          <Link to="/" className="nb-logo" aria-label="STEPCONE home">
            <img src={StepconeLogoImg} alt="" />
          </Link>

          {links.length > 0 && (
            <nav className="nb-pill" aria-label="Main">
              {links.map((l) => {
                const active = l.match(location.pathname);
                return (
                  <Link key={l.label} to={l.to} className={`nb-link${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}>{l.label}</Link>
                );
              })}
            </nav>
          )}

          <div className="nb-right">
            <ThemeSwitch className="nb-ts" />
            {account && (
              <Link to={account.to} className={`nb-account${account.active ? " is-active" : ""}`}>
                {account.label}<span className="nb-account-ico"><Arrow /></span>
              </Link>
            )}
          </div>

          {(links.length > 0 || account) && (
            <button
              type="button"
              className="nb-toggle"
              aria-label="Toggle navigation menu"
              aria-expanded={isMenuOpen}
              aria-controls="primary-navigation"
              onClick={() => setIsMenuOpen((o) => !o)}
            >
              <i /><i /><i />
            </button>
          )}
        </div>

        {(links.length > 0 || account) && (
          <nav id="primary-navigation" className="nb-sheet" aria-label="Menu">
            {links.map((l) => {
              const active = l.match(location.pathname);
              return <Link key={l.label} to={l.to} className={`nb-sheet-link${active ? " is-active" : ""}`}>{l.label}</Link>;
            })}
            {account && <Link to={account.to} className="nb-sheet-cta">{account.label}</Link>}
          </nav>
        )}
      </header>
      <Outlet />
    </>
  );
};

export default Navbar;
