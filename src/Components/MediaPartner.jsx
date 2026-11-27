import React, { useEffect, useRef, useState } from 'react';
import communityRadioImg from '/Assets/SC2026/community.jpg';
import danceClubImg from '/Assets/SC2026/dance_club_gmrit.webp';
import './MediaPartner.css';

const DANCE_CLUB_URL = 'https://www.instagram.com/danceclub_gmrit.du_?knvt=MTc1ZzZqNXY1eXlmbw==';

// Plays the cultural-partner entrance once, when the logo scrolls into view.
function useInView(threshold = 0.35) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (!('IntersectionObserver' in window)) { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
}

const MediaPartner = () => {
  const [cultRef, cultSeen] = useInView();

  return (
    <div className='media-partner-main'>
      <div className='media-partner-main__content sub-main container d-flex flex-column py-5'>
        <div className='media-partner-heading m-2'>
          <h1 className='text-center fs-1'>Our Media Partner</h1>
        </div>
        <div className='row justify-content-center align-items-center'>
          <div className='col-12 col-md-8 col-lg-6 d-flex justify-content-center my-4'>
            <a href="https://www.instagram.com/_community_radio_90.4/" target="_blank" rel="noopener noreferrer" className='media-partner-link'>
              <div className='media-partner-card'>
                <div className='media-partner-image'>
                  <img src={communityRadioImg} alt="Community Radio-Gmrit" />
                </div>

              </div>
            </a>
          </div>
        </div>

        {/* ---------- Cultural partner ---------- */}
        <div ref={cultRef} className={`cultural-partner ${cultSeen ? 'is-in' : ''}`}>
          <div className='media-partner-heading m-2 cultural-heading'>
            <h1 className='text-center fs-1'>Our Cultural Partner</h1>
          </div>

          <a
            href={DANCE_CLUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className='cp-link'
            aria-label='Dance Club GMRIT DU on Instagram (opens in a new tab)'
          >
            <span className='cp-stage' aria-hidden='true'>
              <span className='cp-ring' />
              <span className='cp-ring cp-ring-2' />
              <span className='cp-pulse' />
              <span className='cp-note cp-n1'>♪</span>
              <span className='cp-note cp-n2'>♫</span>
              <span className='cp-note cp-n3'>♪</span>
              <span className='cp-spark cp-s1' />
              <span className='cp-spark cp-s2' />
              <span className='cp-spark cp-s3' />
            </span>
            <img src={danceClubImg} alt='Dance Club, GMRIT DU logo' className='cp-logo' loading='lazy' />
          </a>

          <p className='cp-name'>Dance Club <span>· GMRIT DU</span></p>
          <a href={DANCE_CLUB_URL} target="_blank" rel="noopener noreferrer" className='cp-follow'>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z" /></svg>
            Follow on Instagram
          </a>
        </div>
      </div>
    </div>
  );
};

export default MediaPartner;
