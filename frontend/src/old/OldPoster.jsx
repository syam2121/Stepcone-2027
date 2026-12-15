import { useEffect, useRef } from 'react';
import stepconePoster from '/Assets/stepcone_poster_2027.webp'
import AnimatedText from './AnimatedText'
import './OldPoster.css'
import AOS from 'aos';
import 'aos/dist/aos.css';

const PosterPage_pg3 = () => {
  // the poster tilts toward the pointer and a soft glare follows it (mouse / trackpad only)
  const tiltRef = useRef(null);
  const frame = useRef(0);
  const fine = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: fine)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onMove = (e) => {
    const el = tiltRef.current;
    if (!fine || !el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      el.style.setProperty('--rx', `${(0.5 - y) * 8}deg`);
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.classList.add('is-tilting');
    });
  };
  const onLeave = () => {
    const el = tiltRef.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  // useEffect(() => {
  //   AOS.init({
  //     duration: 600,
  //     delay: 50,
  //     easing: 'ease-out-cubic',
  //     once: false,
  //     offset: 100
  //   });
  //   AOS.refresh();
  // }, []);

  return (
    <div className='poster-section d-flex align-items-center pt-3'>
      <div className='poster-section__content container-fluid mt-5'>
        <div className='row justify-content-center align-items-center'>
          <div className='col-12 col-lg-4'>
            {/* Animated Text Section */}
            <div className='poster-text-wrapper'>
              <AnimatedText className='' />
              <div className='poster-text'
              >
                <div className='poster-text-glow'></div>
                <p className='m-2 text-secondary mt-5'>
                  GMRIT-DU proudly announces the 19th edition of STEPCONE 2027, the national level Student Technical Project And Paper Contest Exhibition, on 29th &amp; 30th January. With the theme &quot;Genesis to Regenesis&quot;, the event celebrates the journey from the birth of an idea to the renewal of our world through technology, with motivational talks, cutting-edge workshops, competitive events, and thrilling flagship activities such as GMR Premier League, Hack Regenesis, Silicon Innovators, Drone Aero Rush, Design Forge and Intra X. STEPCONE 2027 aims to inspire young minds to transform ideas into impactful solutions, driving societal progress and shaping the nation's future.
                </p>
                <div className='poster-text-underline'></div>
              </div>
            </div>
          </div>

          <div className='col col-12 col-lg-7 poster-details'>
            {/* Poster Image with Futuristic Effects */}
            <div className='poster-img-container' ref={tiltRef} onPointerMove={onMove} onPointerLeave={onLeave}>
              <div className='poster-img-frame'>
                {/* Glowing Border */}
                <div className='poster-img-border'></div>
                <div className='poster-img-border-glow'></div>

                {/* Corner Brackets */}
                <div className='poster-corner-brackets'>
                  <div className='poster-bracket poster-bracket-tl'></div>
                  <div className='poster-bracket poster-bracket-tr'></div>
                  <div className='poster-bracket poster-bracket-bl'></div>
                  <div className='poster-bracket poster-bracket-br'></div>
                </div>

                {/* Image */}
                <div className='poster-img pt-3 px-2'>
                  <a href="https://www.instagram.com/gmritdu_student_council" target="_blank" rel="noopener noreferrer" className="poster-link-wrap" aria-label="STEPCONE 2027 poster: open the GMRIT DU Student Council on Instagram" title="GMRIT DU Student Council on Instagram">
                    <img src={stepconePoster} alt="STEPCONE 2027 Poster" className='poster-image w-100 mb-3 mx-3' />
                    <div className='poster-image-overlay'></div>
                    <div className='poster-sheen' aria-hidden='true'></div>
                    <span className="poster-cta-pill">Follow the Student Council on Instagram →</span>
                  </a>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PosterPage_pg3
