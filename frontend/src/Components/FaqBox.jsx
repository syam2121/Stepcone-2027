import React, { useState } from "react";
import "./Faq.css";
import { passPrices } from '../utils/passPrices.js';
import { helpDeskContacts, telHref } from '../utils/helpDesk.js';
import { useContentVersion } from '../utils/contentOverride.js';

const FaqBox = () => {
  const [openItem, setOpenItem] = useState(null);
  useContentVersion(); // help desk numbers can change from the admin

  const handleToggle = (index) => {
    setOpenItem(openItem === index ? null : index);
  };

  return (
    <div className="faq-box custom-scrollbar">
      <div className="accordion" id="accordionExample">
        {/* First Question */}


        {/* Second Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingTwo">
            <button
              className={`accordion-button ${openItem === 2 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(2)}
            >
              How do I sign up?
            </button>
          </h2>
          <div
            id="collapseTwo"
            className={`accordion-collapse collapse ${openItem === 2 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              Press "Sign in" at the top of the page, then "Create an account". Choose GMRIT or another college, fill in your details and verify your email with the code we send.
            </div>
          </div>
        </div>

        {/* Third Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingThree">
            <button
              className={`accordion-button ${openItem === 3 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(3)}
            >
              How do I register for an event?
            </button>
          </h2>
          <div
            id="collapseThree"
            className={`accordion-collapse collapse ${openItem === 3 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              Open the Events page, pick your event, and click "Register Now" on the event card/details. If you’re not logged in you’ll be taken to login first; after login you’ll land on the event registration form.
            </div>
          </div>
        </div>

        {/* Fourth Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingFour">
            <button
              className={`accordion-button ${openItem === 4 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(4)}
            >
              How do I access my profile?
            </button>
          </h2>
          <div
            id="collapseFour"
            className={`accordion-collapse collapse ${openItem === 4 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              After logging in, you can find your profile by navigating through the menu bar.
            </div>
          </div>
        </div>

        {/* Fifth Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingFive">
            <button
              className={`accordion-button ${openItem === 5 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(5)}
            >
              Where can I find general registration details?
            </button>
          </h2>
          <div
            id="collapseFive"
            className={`accordion-collapse collapse ${openItem === 5 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              Sign in and press "Register now" on the home page. Students from other colleges pick the general registration package there: ₹{passPrices().withStay} with stay or ₹{passPrices().passOnly} for the pass only (no stay).
            </div>
          </div>
        </div>

        {/* Sixth Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingSix">
            <button
              className={`accordion-button ${openItem === 6 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(6)}
            >
              What should I do if I forget my password?
            </button>
          </h2>
          <div
            id="collapseSix"
            className={`accordion-collapse collapse ${openItem === 6 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              On the Sign in page press "Forgot password?" and enter your email. We will email you a link to set a new password.
            </div>
          </div>
        </div>

        {/* Seventh Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingSeven">
            <button
              className={`accordion-button ${openItem === 7 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(7)}
            >
              How can I raise a query?
            </button>
          </h2>
          <div
            id="collapseSeven"
            className={`accordion-collapse collapse ${openItem === 7 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              Scroll to the bottom of any page, type your question in "Have a question?" and press "Send message" (sign in first). Our team will reply to your email. {helpDeskContacts().length > 0 && <>You can also call the help desk: {helpDeskContacts().map((c, i, all) => (
                <span key={c.phone}>{i > 0 && (i === all.length - 1 ? ' or ' : ', ')}{c.name}{c.role ? ` (${c.role})` : ''} on <a href={telHref(c.phone)}>{c.phone}</a></span>
              ))}.</>}
            </div>
          </div>
        </div>

        {/* Eighth Question */}
        <div className="accordion-item">
          <h2 className="accordion-header" id="headingEight">
            <button
              className={`accordion-button ${openItem === 8 ? "" : "collapsed"}`}
              type="button"
              onClick={() => handleToggle(8)}
            >
              Where can I find my payment receipt?
            </button>
          </h2>
          <div
            id="collapseEight"
            className={`accordion-collapse collapse ${openItem === 8 ? "show" : ""}`}
          >
            <div className="accordion-body text-warning-emphasis px-3">
              Your payment receipt will be sent to your registered email address. If you haven't received it, please raise a query.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FaqBox;
