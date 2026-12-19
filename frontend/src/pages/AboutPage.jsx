import { useEffect } from 'react'
import { useLocation } from 'react-router-dom';
import './AboutPage.css'
import aboutTeam from '../../public/Assets/aboutTeam.json';
import aboutDev from '../../public/Assets/aboutDev.json';
import FooterDetails from '../Components/FooterDetails.jsx'
import CrewCard from '../Components/CrewCard.jsx';
import hariTechSupport from '/assets_sc/hari_tech_support.jpg';
import suresh from '/Assets/about_info/suresh.webp';
import syam from '/Assets/about_info/syam.webp';

import Navbar from '../Components/Navbar.jsx';
import AOS from 'aos';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';

// "image" in aboutTeam.json / aboutDev.json is one of these keys, or a path/URL to a photo
// (so someone new can be added from the content editor).
const PHOTOS = {
    suresh,
    syam,
};
const photoFor = (key) => PHOTOS[key] || (/[/.]/.test(key || '') ? key : null);

const AboutPage = () => {
    const location = useLocation();
    useContentVersion();
    useEffect(() => {
        refreshContentOverrides(true);
    }, []);

    useEffect(() => {
        AOS.init({
            duration: 1000,
            delay: 250
        });
        AOS.refresh();
    }, []);

    useEffect(() => {
        if (location.hash === '#tech-crew' || location.hash === '#navx-team') {
            const targetId = location.hash.slice(1);
            const id = setTimeout(() => {
                const el = document.getElementById(targetId);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
            return () => clearTimeout(id);
        }
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
        return undefined;
    }, [location.hash, location.key]);

    return (
        <>
            <Navbar />

            <div className="about-page-shell crew-page">
                <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                    <header className="crew-head">
                        <p className="crew-eyebrow">STEPCONE 2027 · Event crew</p>
                        <h1 className="crew-title">The people behind the fest</h1>
                        <p className="crew-sub">Faculty convenors who lead STEPCONE, and the team that built this website. The student council and department SPOCs are on the Event Monitors page.</p>
                    </header>

                    <div className='w-100 px-4 px-md-5 pb-4' style={{ position: 'relative', zIndex: 1 }}>
                        <h1 className="about-title text-center fs-2 border-bottom pb-3">Faculty Convenors</h1>
                    </div>
                    <div className="cc-grid" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                        {aboutTeam.facultyConvenors.map((person, index) => (
                            <CrewCard
                                key={person.id ?? index}
                                name={person.name}
                                photo={photoFor(person.image)}
                                badge={person.designation}
                                lines={[person.role]}
                                email={person.mail}
                                showEmail
                            />
                        ))}
                    </div>
                </div>

                {Array.isArray(aboutTeam.culturalCoordinators) && aboutTeam.culturalCoordinators.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Cultural Coordinators</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                            {aboutTeam.culturalCoordinators.map((person, index) => (
                                <CrewCard
                                    key={person.id ?? index}
                                    name={person.name}
                                    photo={photoFor(person.image)}
                                    badge={person.designation}
                                    lines={[person.role]}
                                    email={person.mail}
                                    showEmail
                                />
                            ))}
                        </div>
                    </div>
                )}

                <div id="tech-crew" className='about-main crew-tech' style={{ position: 'relative', zIndex: 1, scrollMarginTop: '88px' }}>
                    <div className='p-5'>
                        <h1 className="about-title text-center fs-2 border-bottom pb-3">Tech Team</h1>
                    </div>
                    <div className="cc-grid" data-aos="fade-up">
                        <CrewCard
                            name="Hari Prasad"
                            photo={hariTechSupport}
                            badge="Technical Support"
                            email="hari_b_prasad@gmrit.edu.in"
                            showEmail
                        />
                        {Array.isArray(aboutTeam.facultyCoordinators) && aboutTeam.facultyCoordinators.map((person, index) => (
                            <CrewCard
                                key={person.id ?? index}
                                name={person.name}
                                photo={photoFor(person.image)}
                                badge={person.designation}
                                lines={[person.role]}
                                email={person.mail}
                                showEmail
                            />
                        ))}
                    </div>
                    <div className="cc-grid" data-aos="fade-up">
                        {aboutDev.map((person, index) => (
                            <CrewCard
                                key={person.id ?? index}
                                name={person.name}
                                photo={photoFor(person.image)}
                                badge={person.tech}
                                lines={[[person.Branch, person.year].filter(Boolean).join(' · ')]}
                                email={person.email}
                                uniformSocials
                                linkedin={person.linkedin}
                                instagram={person.instagram}
                                website={person.website}
                                lead={Boolean(person.lead)}
                            />
                        ))}
                    </div>
                </div>

                {Array.isArray(aboutTeam.navxTeam) && aboutTeam.navxTeam.length > 0 && (
                    <div id="navx-team" className='about-main crew-navx' style={{ position: 'relative', zIndex: 1, scrollMarginTop: '88px' }}>
                        <div className='p-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">NAVX Team</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up">
                            {aboutTeam.navxTeam.map((person, index) => (
                                <CrewCard
                                    key={person.id ?? index}
                                    name={person.name}
                                    photo={photoFor(person.image)}
                                    badge={person.designation || 'NAVX Team'}
                                    lines={[person.role || [person.Branch || person.dept, person.year].filter(Boolean).join(' · ')]}
                                    email={person.mail || person.email}
                                    uniformSocials
                                    linkedin={person.linkedin}
                                    instagram={person.instagram}
                                    website={person.website}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <FooterDetails />
        </>
    )
}

export default AboutPage
