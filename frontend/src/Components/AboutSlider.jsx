
import React, { useState, useEffect } from 'react';
import './AboutSlider.css';

// Import images
import slide1 from '/Assets/about_slider/slide1.webp';
import slide2 from '/Assets/about_slider/slide2.webp';
import slide3 from '/Assets/about_slider/slide3.webp';
import slide4 from '/Assets/about_slider/slide4.webp';
import slide5 from '/Assets/about_slider/slide5.webp';
import slide6 from '/Assets/about_slider/slide6.webp';
import { FontAwesomeIcon, faAnglesRight } from './FaIcon.jsx';

const AboutSlider = () => {
    const images = [slide1, slide2, slide3, slide4, slide5, slide6];
    const [currentIndex, setCurrentIndex] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setCurrentIndex((prevIndex) => (prevIndex + 1) % images.length);
        }, 6000);

        return () => clearInterval(interval);
    }, [images.length]);



    const nextSlide = () => {
        setCurrentIndex((prevIndex) => (prevIndex + 1) % images.length);
    };

    const prevSlide = () => {
        setCurrentIndex((prevIndex) => (prevIndex - 1 + images.length) % images.length);
    };

    // Swipe handling (basic touch events)
    const [touchStart, setTouchStart] = useState(null);
    const [touchEnd, setTouchEnd] = useState(null);
    const minSwipeDistance = 50;

    const onTouchStart = (e) => {
        setTouchEnd(null);
        setTouchStart(e.targetTouches[0].clientX);
    };

    const onTouchMove = (e) => {
        setTouchEnd(e.targetTouches[0].clientX);
    };

    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;
        const distance = touchStart - touchEnd;
        const isLeftSwipe = distance > minSwipeDistance;
        const isRightSwipe = distance < -minSwipeDistance;

        if (isLeftSwipe) {
            nextSlide();
        } else if (isRightSwipe) {
            prevSlide();
        }
    };

    return (
        <div
            className="about-slider-container"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
        >
            <div className="about-slider-wrapper" style={{ transform: `translateX(-${currentIndex * 100}%)` }}>
                {images.map((img, index) => (
                    <div key={index} className="about-slide">
                        <img loading="lazy" decoding="async" src={img} alt={`Slide ${index + 1}`} />
                    </div>
                ))}
            </div>

            {/* Navigation Arrows */}
            <button className="slider-btn prev-btn" onClick={prevSlide}>&#10094;</button>
            <button className="slider-btn next-btn" onClick={nextSlide}>&#10095;</button>


        </div>
    );
};

export default AboutSlider;
