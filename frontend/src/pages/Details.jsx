import React, { useState, useEffect } from "react";
import "./Details.css";
import FooterDetails from "../components/FooterDetails.jsx";
import NavBar from "../components/Navbar.jsx";

import PastGallery from '../components/PastGallery.jsx';
import AboutSlider from '../components/AboutSlider';
import AboutStories from '../components/AboutStories.jsx';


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
    return (
        <>
            <NavBar />
            <AboutStories />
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

                </div>
            </div>
            <FooterDetails />
        </>
    );
};

export default Details;