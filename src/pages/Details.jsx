import React, { useState, useEffect } from "react";
import "./Details.css";
import FooterDetails from "../components/FooterDetails.jsx";
import NavBar from "../components/Navbar.jsx";
import axios from "axios";

import PastGallery from '../components/PastGallery.jsx';
import AboutSlider from '../components/AboutSlider';
import { notify } from '../utils/notify.js';


const Details = () => {
    const [currentStudData, setCurrentStudData] = useState(null);

    const CurrUserDataFromStorage = () => {
        try {
            const stored = localStorage.getItem("stepconeUser");
            if (stored) {
                const parsed = JSON.parse(stored);
                setCurrentStudData(parsed.user);
            }
        } catch (e) {
            console.error("Failed to load user from storage", e);
        }
    };

    useEffect(() => {
        CurrUserDataFromStorage();
    }, []);
    // ```javascript
    const [lastQueryTime, setLastQueryTime] = useState(null);

    const sendQueryToDb = async (e) => {
        e.preventDefault();
        const currentTime = new Date().getTime();
        if (lastQueryTime && (currentTime - lastQueryTime) / 60000 < 10) {
            notify("You can send only one query in 10 minutes.");
            return;
        }
        const email = currentStudData?.email || "";
        const name = currentStudData?.username || "Guest User";
        const queryRaisedUserData = {
            "query": document.querySelector("#query").value,
            "email": email,
            "mobile": document.querySelector("#mobile").value,
            "name": name
        };
        try {
            if (!queryRaisedUserData.email) {
                notify("Your Login is required to proceed");
                return;
            }
            const response = await axios.post("/stepcone/stepcone_backend/queries.php", queryRaisedUserData)
            // start the 10-minute wait only once a question has actually been sent
            if (response.data?.status === 'success') setLastQueryTime(currentTime);
            notify(response.data?.message || 'Done.');
        }
        catch (err) {
            // the server explains itself (sign in first, wait 10 minutes ...) even when it answers 429
            notify(err?.response?.data?.message || 'Could not send your question. Please try again.', 'error');
        }
    }



    return (
        <>
            <NavBar />
            <div className="details-main p-3 p-sm-5">
                <div className="details-content position-relative">
                    {/* Title Section */}
                    <div className=" mt-5 text-center py-3 details-title">
                        ABOUT STEPCONE
                    </div>
                    <center>
                        <hr className="" width="98%" />
                    </center>

                    {/* Content Section */}
                    <div className="details-gmr ">
                        {/* Image */}
                        {/* Image Slider */}
                        <div className="gmrit-parent" style={{ maxWidth: '600px', margin: '0 auto' }}>
                            <AboutSlider />
                        </div>

                        {/* Description */}
                        <div className="details-text">
                            <p style={{ color: "white", textAlign: "justify" }}>
                                GMRIT's STEPCONE is a major annual national technical festival that drives massive student engagement through competitive and educational events on a truly nationwide scale, attracting participants from colleges across India and giving teams a platform to showcase projects, ideas, and innovations while expanding their network and visibility. The diverse line-up—covering coding, robotics, design, research, and cultural showcases—ensures every participant finds something valuable as competitors test practical skills, collaborate with peers, and get noticed via contests, workshops, demos, and flagship experiences, cementing STEPCONE as one of the biggest national technical and cultural fests for engineering students. High student engagement is baked in, with committees guided by faculty handling peer coordination, budgeting, venue management, and judge assignments so that the entire fest becomes a living lab for leadership, teamwork, and event execution. Its national scale invites engineering students from every corner of India, creating an inter-collegiate arena for competition, networking, and knowledge exchange.
                            </p>
                            <p style={{ color: "white", textAlign: "justify" }}>
                                The history of STEPCONE (Students’ Technical Paper Contest and Exhibition), launched in 2006 at GMR Institute of Technology, Rajam, tells the story of a platform built for young engineers to share ideas that has since evolved into a multi-dimensional celebration of technology, creativity, and innovation. Each edition introduces new opportunities—technical paper presentations, project expos, coding battles, robotics challenges, drone and go-kart races, hackathons, workshops, and cultural showcases—underscoring GMRIT’s commitment to nurturing creativity and engineering excellence, and the current “Genesis to Regenesis” theme celebrates the journey from the birth of an idea to the renewal of our world through technology, while reaffirming STEPCONE’s mission to expose students to cutting-edge technological paradigms.
                            </p>
                        </div>
                    </div>
                    <center>
                        <hr className="my-5 " width="98%" />
                    </center>
                    <PastGallery />

                    <center>
                        <hr className="my-5" width="98%" />
                    </center>

                    <div className="dx-row">
                        <div className="dx-card" role="region" aria-labelledby="dx-questions">
                            <p className="dx-eyebrow">Help desk</p>
                            <h2 className="dx-title" id="dx-questions">Have a question?</h2>
                            <p className="dx-note">Send it here and the team will get back to you. You need to be signed in, and you can send one question every 10 minutes.</p>
                            <form className="dx-form" onSubmit={sendQueryToDb}>
                                <label htmlFor="query">Your question</label>
                                <textarea required name="query" id="query" rows="4" placeholder="Type your question" />
                                <label htmlFor="mobile">Mobile number</label>
                                <input required type="tel" name="mobile" id="mobile" inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" title="A 10-digit mobile number" placeholder="10-digit mobile number" />
                                <button type="submit" className="dx-submit">Send question</button>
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