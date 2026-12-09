import React, { useEffect, useRef } from "react";
import { posterFor } from './eventPosters.js';
import { Link } from "react-router-dom";  // Import Link from react-router-dom
import "./EventCard.css";
import AOS from 'aos';
import { useNavigate } from "react-router-dom";


// CENTRAL IMPORTS


// CIVIL IMPORTS


// MECH IMPORTS


//ECE IMPORTS


// EEE IMPORTS  


// CSE IMPORTS


const encodePath = (path) => btoa(path); // Encode using Base64
const decodePath = (encodedPath) => atob(encodedPath); // 

const EventCard = ({ event, category = 'central', activeDepartment = null }) => { // Accept the event object as a prop
    const cardContentRef = useRef(null);
    const imgDivRef = useRef(null);
    const imgRef = useRef(null);
    const headingsRef = useRef(null);
    const buttonRef = useRef(null);

    useEffect(() => {
        AOS.init({
            duration: 1000, // Animation duration
            // once: true, // Whether animation should happen only once - while scrolling down
        });
        AOS.refresh(); // Refresh AOS to apply animations on dynamic content
    }, []);


    const handleMouseMove = (e) => {
        const cardContent = cardContentRef.current;
        const imgDiv = imgDivRef.current;
        const img = imgRef.current;
        const headings = headingsRef.current;
        const button = buttonRef.current;

        const rect = cardContent.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const imageMoveX = (x - centerX) / 10;
        const imageMoveY = (y - centerY) / 10;

        imgDiv.style.transform = `translateZ(50px)`;
        img.style.transform = `translateX(${imageMoveX}px) translateY(${imageMoveY}px) scale(1.05)`;

        const headingMoveX = (x - centerX) / 20;
        const headingMoveY = (y - centerY) / 20;

        headings.style.transform = `translateX(${headingMoveX}px) translateY(${headingMoveY}px)`;
        button.style.transform = `translateX(${headingMoveX}px) translateY(${headingMoveY}px)`;
    };

    const handleMouseLeave = () => {
        const imgDiv = imgDivRef.current;
        const img = imgRef.current;
        const headings = headingsRef.current;
        const button = buttonRef.current;

        imgDiv.style.transform = `translateZ(0px)`;
        img.style.transform = `translateX(0) translateY(0) scale(1)`;
        headings.style.transform = `translateX(0) translateY(0)`;
        button.style.transform = `translateX(0) translateY(0)`;
    };


    const handleEventDetailsClick = () => {
        // Scroll to the top of the page
        window.scrollTo({
            top: 0,
            behavior: "instant", // Adds a smooth scrolling effect
        });
        // Perform other actions like navigation here
        // console.log(`Button clicked for event: ${event.name}`);
    };





    const navigate = useNavigate();

    const handleDetailsClick = (event) => {
        navigate(
            `/${encodePath("/stepcone_$_**23209@&***)(714)530$2-++ &&77886756event-details")}`,
            {
                state: {
                    event,
                    fromCategory: category,
                    fromDepartment: activeDepartment
                }
            }
        );
    };



    const posterTint = event?.posterColor || event?.accentColor || '';

    return (
        <div className="event-card-parent" >
            <div
                id="card"
                className={`event-card p-3${posterTint ? ' event-card--tinted' : ''}`}
                style={posterTint ? { '--poster-color': posterTint } : undefined}
                data-aos="fade-up"
            >
                <div
                    id="card-content"
                    ref={cardContentRef}
                    className="card-content d-flex flex-column justify-content-start align-items-center"
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeave}
                >
                    <div
                        ref={headingsRef}
                        className="headings d-flex flex-column justify-content-around align-items-center"
                    >
                        <h2 className="fs-5 text-center">
                            <span className="event-name-text">{event.name}</span>
                            <span className="event-dept-text"> ({event.dept})</span>
                        </h2> {/* Display event name */}
                    </div>
                    <div
                        ref={imgDivRef}
                        className=" img-div d-flex justify-content-center "
                    >
                        <img
                            ref={imgRef}
                            className="img-fluid"
                            loading="lazy"
                            src={posterFor(event)}
                            alt={event.name}
                        />{/* Display event image */}
                    </div>
                    <div
                        ref={buttonRef}
                        className="navigate-register d-flex justify-content-center"
                    >
                        {/* Use Link for navigation */}
                        <button className=" event-details-btn text-white"
                            onClick={() => handleDetailsClick(event)}
                        >
                            Event Details
                        </button>
                    </div>
                </div>
            </div>
        </div>
        // </div>
    );
};

export default EventCard;
