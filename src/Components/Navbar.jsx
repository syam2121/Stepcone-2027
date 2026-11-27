import React, { useEffect, useState } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import axios from "axios";
import StepconeLogoImg from "/Assets/STEPCONE[1].webp";
import "./Navbar.css";
import { mayBeSignedIn, clearSignedInNote } from "../session.js";

const encodePath = (path) => btoa(path); // Encode using Base64

const Navbar = () => {
  const [checkLoggedIn, setCheckLoggedIn] = useState("0");
  const [checkAccom, setCheckAccom] = useState("0");
  const [currentStudData, setCurrentStudData] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  // Visitors who have not signed in on this browser never reach the server for this: no PHP session, no database.
  // For people who have, the login check comes first and their details are only fetched if it says "signed in".
  useEffect(() => {
    if (!mayBeSignedIn()) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get("/stepcone/stepcone_backend/isloggedin.php");
        const data = res.data;
        if (cancelled) return;
        if (data && data.isLoggedIn === "1") {
          setCheckLoggedIn(data.isLoggedIn);
          setCheckAccom(data.accomodation);
          const userRes = await axios.get("/stepcone/stepcone_backend/userdata.php");
          if (!cancelled) setCurrentStudData(userRes.data);
        } else if (data && data.isLoggedIn === "0") {
          clearSignedInNote(); // the session has ended, so stop asking on every page
        }
      } catch (error) {
        console.error("Unable to fetch login status", error);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <div className={`nav-main position-fixed ${isScrolled ? "nav-main--scrolled" : ""}`}>

        {/* Animated Background Elements */}
        <div className="nav-bg-elements">
          <div className="nav-orb nav-orb-1"></div>
          <div className="nav-orb nav-orb-2"></div>
          <div className="nav-energy-line nav-line-1"></div>
          <div className="nav-energy-line nav-line-2"></div>
          <div className="nav-energy-line nav-line-3"></div>
        </div>

        {/* Grid Pattern Overlay */}
        <div className="nav-grid-overlay"></div>

        <div className="nav px-4 px-md-5 text-white">

          {/* Logo Section */}
          <Link to="/" className="nav-logo-wrapper">
            <div className="nav-logo-glow"></div>
            <img className="stepcone-text" src={StepconeLogoImg} alt="Logo" />
            <div className="nav-logo-pulse"></div>
          </Link>

          {/* Desktop Menu */}
          <div id="primary-navigation" className={`menu ${isMenuOpen ? "menu--open" : ""}`}>
            <div className="sub-menu">

              <Link className="nav-links" to="/">
                <h4 className="text-white">Home</h4>
                <div className="nav-link-underline"></div>
              </Link>

              <Link
                className="nav-links text-white"
                to={`/${encodePath("/stepcone_$_@*502378r 34374 #$%3$%245 details")}`}
              >
                <h4>About</h4>
                <div className="nav-link-underline"></div>
              </Link>

              <Link className="nav-links text-white" to="/events">
                <h4>Events</h4>
                <div className="nav-link-underline"></div>
              </Link>



              <Link className="nav-links text-white" to="/aboutTeam">
                <h4>Event Crew</h4>
                <div className="nav-link-underline"></div>
              </Link>

              {currentStudData &&
                checkLoggedIn === "1" &&
                currentStudData.user.affiliated === "0" &&
                currentStudData.user.accomodation === "0" && (
                  <Link
                    className="nav-links text-white"
                    to={`/${encodePath("/stepcone_$_**23209@&***(072462)8''8&#%$@^#@#%$^&*^&%^$%#$@#General-Registration")}`}
                  >
                    <h4>General Reg.</h4>
                    <div className="nav-link-underline"></div>
                  </Link>
                )}

              {checkLoggedIn === "1" && (
                <Link
                  className="nav-links text-white"
                  to={`/${encodePath("/stepcone_$_@*502&502##$ -++==002) && --profile")}`}
                >
                  <h4>Profile</h4>
                  <div className="nav-link-underline"></div>
                </Link>
              )}

              {checkLoggedIn === "0" && (
                <Link
                  className="nav-links text-white"
                  to={`/${encodePath("/stepcone_$_@&&& 530$215 && --login")}`}
                >
                  <h4>Sign-in</h4>
                  <div className="nav-link-underline"></div>
                </Link>
              )}
            </div>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="nav-menu-toggle"
            aria-label="Toggle navigation menu"
            aria-expanded={isMenuOpen}
            aria-controls="primary-navigation"
            onClick={() => setIsMenuOpen((prev) => !prev)}
          >
            <span className={isMenuOpen ? "active" : ""} />
            <span className={isMenuOpen ? "active" : ""} />
            <span className={isMenuOpen ? "active" : ""} />
            <div className="nav-toggle-glow"></div>
          </button>
        </div>

        <div className="nav-border-animation"></div>
      </div>

      <Outlet />
    </>
  );
};

export default Navbar;
