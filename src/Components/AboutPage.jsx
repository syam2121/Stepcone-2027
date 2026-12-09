import { useEffect, useMemo } from 'react';
import './AboutPage.css';
import aboutTeam from '../../public/Assets/aboutTeam.json';
import aboutDev from '../../public/Assets/aboutDev.json';
import eventsData from '../../public/Assets/events.json';
import FooterDetails from './FooterDetails.jsx';
import CrewCard from './CrewCard.jsx';
import hariTechSupport from '/assets_sc/hari_tech_support.jpg';
import suresh from '/Assets/about_info/suresh.webp';
import syam from '/Assets/about_info/scam.jpeg';

import Navbar from './Navbar.jsx';
import AOS from 'aos';

const PHOTOS = { suresh, syam };
const photoFor = (key) => PHOTOS[key] || (/[/.]/.test(key || '') ? key : null);

function parseDetails(s = '') {
    const dept = (s.match(/Dept\s*:\s*(.*?)(?:,|\s+ph\b|$)/i) || [])[1];
    const phone = (s.match(/ph\s*:?\s*([+\d][\d\s-]{6,})/i) || [])[1];
    if (!dept && !phone) return { dept: s.trim(), phone: '' };
    return { dept: dept ? dept.trim() : '', phone: phone ? phone.replace(/[\s-]/g, '') : '' };
}

function sortFeaturedFirst(list) {
    return [...list].sort((a, b) => Number(Boolean(b.lead)) - Number(Boolean(a.lead)));
}

const AboutPage = () => {
    useEffect(() => {
        AOS.init({ duration: 900, delay: 120 });
        AOS.refresh();
    }, []);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    const { facultyConvenors, facultyReps, studentReps, techTeam } = useMemo(() => {
        const convenors = sortFeaturedFirst(
            (aboutTeam?.facultyConvenors || []).filter((p) => p && String(p.name || '').trim())
        );

        const explicitFac = (aboutTeam?.facultyRepresentatives || [])
            .filter((p) => p && String(p.name || '').trim())
            .map((p) => ({
                id: `fac-team-${p.id ?? p.name}`,
                name: p.name.trim(),
                photo: photoFor(p.image),
                badge: p.designation || 'Faculty Representative',
                lines: [p.role, p.dept].filter(Boolean),
                email: p.mail || p.email || '',
                showEmail: Boolean(p.mail || p.email),
                lead: Boolean(p.lead),
            }));

        const explicitStud = (aboutTeam?.studentRepresentatives || [])
            .filter((p) => p && String(p.name || '').trim())
            .map((p) => ({
                id: `stud-team-${p.id ?? p.name}`,
                name: p.name.trim(),
                photo: photoFor(p.image),
                badge: p.designation || 'Student Representative',
                lines: [[p.dept, p.year].filter(Boolean).join(' · '), p.phone ? `Ph: ${p.phone}` : ''].filter(Boolean),
                email: p.mail || p.email || '',
                showEmail: Boolean(p.mail || p.email),
                lead: Boolean(p.lead),
            }));

        const seenFac = new Set(explicitFac.map((x) => x.name.toLowerCase()));
        const seenStud = new Set(explicitStud.map((x) => x.name.toLowerCase()));
        const eventFac = [];
        const eventStud = [];

        (eventsData?.events || []).forEach((cat) => {
            (cat.departments || []).forEach((d) => {
                (d.events || []).forEach((ev) => {
                    (ev.facultyCoordinators || []).forEach((p) => {
                        const name = String(p?.name || '').trim();
                        if (!name || seenFac.has(name.toLowerCase())) return;
                        seenFac.add(name.toLowerCase());
                        const { dept, phone } = parseDetails(p.details);
                        eventFac.push({
                            id: `fac-ev-${name}`,
                            name,
                            photo: null,
                            badge: 'Faculty Coordinator',
                            lines: [dept || ev.dept, ev.name, phone ? `Ph: ${phone}` : ''].filter(Boolean),
                            lead: false,
                        });
                    });
                    (ev.studentCoordinators || []).forEach((p) => {
                        const name = String(p?.name || '').trim();
                        if (!name || seenStud.has(name.toLowerCase())) return;
                        seenStud.add(name.toLowerCase());
                        const { dept, phone } = parseDetails(p.details);
                        eventStud.push({
                            id: `stud-ev-${name}`,
                            name,
                            photo: null,
                            badge: 'Student Coordinator',
                            lines: [dept || ev.dept, ev.name, phone ? `Ph: ${phone}` : ''].filter(Boolean),
                            lead: false,
                        });
                    });
                });
            });
        });

        const devs = sortFeaturedFirst(
            (Array.isArray(aboutDev) ? aboutDev : []).filter((p) => p && String(p.name || '').trim())
        );

        return {
            facultyConvenors: convenors,
            facultyReps: sortFeaturedFirst([...explicitFac, ...eventFac]),
            studentReps: sortFeaturedFirst([...explicitStud, ...eventStud]),
            techTeam: devs,
        };
    }, []);

    return (
        <>
            <Navbar />

            <div className="about-page-shell crew-page">
                <div className="crew-backdrop" aria-hidden="true">
                    <div className="crew-aurora" />
                    <div className="crew-grid" />
                </div>

                <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                    <header className="crew-head">
                        <p className="crew-eyebrow">STEPCONE 2027 · Event crew</p>
                        <h1 className="crew-title">The people behind the fest</h1>
                        <p className="crew-sub">Featured convenors, faculty and student representatives, and the tech team leading STEPCONE 2027.</p>
                    </header>

                    {facultyConvenors.length > 0 && (
                        <>
                            <div className='w-100 px-4 px-md-5 pb-4' style={{ position: 'relative', zIndex: 1 }}>
                                <h1 className="about-title text-center fs-2 border-bottom pb-3">Faculty Convenors</h1>
                            </div>
                            <div className="cc-grid" data-aos="fade-up" style={{ position: 'relative', zIndex: 1 }}>
                                {facultyConvenors.map((person, index) => (
                                    <CrewCard
                                        key={person.id ?? index}
                                        name={person.name}
                                        photo={photoFor(person.image)}
                                        badge={person.designation}
                                        lines={[person.role]}
                                        email={person.mail}
                                        showEmail
                                        lead={Boolean(person.lead)}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {facultyReps.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Faculty Representation</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up">
                            {facultyReps.map((person) => (
                                <CrewCard
                                    key={person.id}
                                    name={person.name}
                                    photo={person.photo}
                                    badge={person.badge}
                                    lines={person.lines}
                                    email={person.email}
                                    showEmail={person.showEmail}
                                    lead={person.lead}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {studentReps.length > 0 && (
                    <div className='about-main' style={{ position: 'relative', zIndex: 1 }}>
                        <div className='w-100 px-4 px-md-5 pb-4 pt-5'>
                            <h1 className="about-title text-center fs-2 border-bottom pb-3">Student Representation</h1>
                        </div>
                        <div className="cc-grid" data-aos="fade-up">
                            {studentReps.map((person) => (
                                <CrewCard
                                    key={person.id}
                                    name={person.name}
                                    photo={person.photo}
                                    badge={person.badge}
                                    lines={person.lines}
                                    email={person.email}
                                    showEmail={person.showEmail}
                                    lead={person.lead}
                                />
                            ))}
                        </div>
                    </div>
                )}

                <div className='about-main crew-tech' style={{ position: 'relative', zIndex: 1 }}>
                    <div className='p-5'>
                        <h1 className="about-title text-center fs-2 border-bottom pb-3">Tech Team</h1>
                    </div>
                    <div className="cc-grid" data-aos="fade-up">
                        {techTeam.map((person, index) => (
                            <CrewCard
                                key={person.id ?? index}
                                name={person.name}
                                photo={photoFor(person.image)}
                                badge={person.tech}
                                lines={[[person.Branch, person.year].filter(Boolean).join(' · ')]}
                                email={person.email}
                                linkedin={person.linkedin}
                                instagram={person.instagram}
                                lead={Boolean(person.lead)}
                            />
                        ))}
                        <CrewCard
                            name="Hari Prasad"
                            photo={hariTechSupport}
                            badge="Technical Support"
                            email="hari_b_prasad@gmrit.edu.in"
                            showEmail
                        />
                    </div>
                </div>
            </div>

            <FooterDetails />
        </>
    );
};

export default AboutPage;
