import { useEffect } from 'react'
import './AboutPage.css'
import aboutTeam from '../../public/Assets/aboutTeam.json';
import aboutDev from '../../public/Assets/aboutDev.json';
import FooterDetails from '../components/FooterDetails.jsx'
import CrewCard from '../components/CrewCard.jsx';
import hariTechSupport from '/assets_sc/hari_tech_support.jpg';
import suresh from '/Assets/about_info/suresh.webp';
import syam from '/Assets/about_info/scam.jpeg';

import Navbar from '../components/Navbar.jsx';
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
    useContentVersion();
    useEffect(() => {
        refreshContentOverrides(false);
    }, []);

    useEffect(() => {
        AOS.init({
            duration: 1000,
            delay: 250
        });
        AOS.refresh();
    }, []);

    useEffect(() => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    }, []);

    return (
        <>
            <Navbar />

            <div className="about-page-shell crew-page">
                <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                    <header className="crew-head">
                        <p className="crew-eyebrow">STEPCONE 2027 · Event crew</p>
                        <h1 className="crew-title">The people behind the fest</h1>
                        <p className="crew-sub">Faculty convenors who lead STEPCONE, and the team that built this website.</p>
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

                {Array.isArray(aboutTeam.facultyRepresentatives) && aboutTeam.facultyRepresentatives.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Faculty Representatives</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                            {aboutTeam.facultyRepresentatives.map((person, index) => (
                                <CrewCard
                                    key={person.id ?? index}
                                    name={person.name}
                                    photo={photoFor(person.image)}
                                    badge={person.designation || person.dept}
                                    lines={[person.role, person.dept].filter(Boolean)}
                                    email={person.mail}
                                    lead={Boolean(person.featured)}
                                    showEmail
                                />
                            ))}
                        </div>
                    </div>
                )}

                {Array.isArray(aboutTeam.studentRepresentatives) && aboutTeam.studentRepresentatives.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Student Representatives</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                            {aboutTeam.studentRepresentatives.map((person, index) => (
                                <CrewCard
                                    key={person.id ?? index}
                                    name={person.name}
                                    photo={photoFor(person.image)}
                                    badge={person.designation || person.dept}
                                    lines={[person.role, person.dept].filter(Boolean)}
                                    email={person.mail}
                                    lead={Boolean(person.featured)}
                                    showEmail
                                />
                            ))}
                        </div>
                    </div>
                )}

                {Array.isArray(aboutTeam.facultyCoordinators) && aboutTeam.facultyCoordinators.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Faculty Coordinators</h1>
                        </div>
                        <div className="cc-grid cc-grid--pair" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                            {aboutTeam.facultyCoordinators.map((person, index) => (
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

                <div className='about-main crew-tech' style={{ position: 'relative', zIndex: 1 }}>
                    <div className='p-5'>
                        <h1 className="about-title text-center fs-2 border-bottom pb-3">Tech Team</h1>
                    </div>
                    {(() => {
                        const isSenior = (p) => /senior/i.test(p?.tech || '') || Boolean(p?.lead);
                        const seniorDevs = aboutDev.filter(isSenior);
                        const otherDevs = aboutDev.filter((p) => !isSenior(p));
                        const renderDevCard = (person, index) => (
                            <CrewCard
                                key={person.id ?? index}
                                name={person.name}
                                photo={photoFor(person.image)}
                                badge={person.tech}
                                lines={[[person.Branch, person.year].filter(Boolean).join(' · ')]}
                                email={person.email}
                                linkedin={person.linkedin}
                                instagram={person.instagram}
                                website={person.website}
                                lead={Boolean(person.lead)}
                            />
                        );
                        return (
                            <>
                                {seniorDevs.length > 0 && (
                                    <div className="cc-grid cc-grid--pair" data-aos="fade-up">
                                        {seniorDevs.map(renderDevCard)}
                                    </div>
                                )}
                                <div className="cc-grid" data-aos="fade-up">
                                    {otherDevs.map(renderDevCard)}
                                    <CrewCard
                                        name="Hari Prasad"
                                        photo={hariTechSupport}
                                        badge="Technical Support"
                                        email="hari_b_prasad@gmrit.edu.in"
                                        showEmail
                                    />
                                </div>
                            </>
                        );
                    })()}
                </div>
            </div>

            <FooterDetails />
        </>
    )
}

export default AboutPage
