import React from 'react';
import communityRadioImg from '/Assets/SC2026/community.jpg';
import danceClubImg from '/Assets/SC2026/dance_club_gmrit.webp';
import filmClubImg from '/Assets/SC2026/film_club_gmr.webp';
import './MediaPartner.css';

const RADIO_URL = 'https://www.instagram.com/_community_radio_90.4/';
const DANCE_CLUB_URL = 'https://www.instagram.com/danceclub_gmrit.du_?jplx=MXRyMGpzdjY1dW15ZQ==';
const FILM_CLUB_URL = 'https://www.instagram.com/film_club_gmr';

const InstagramIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 3.6a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.9 1.4 1.4 0 0 0 0-2.9z" /></svg>
);

// Media, cultural (Dance Club, in the middle on laptops, first on phones) and videography partners.
const MediaPartner = () => (
  <section className="media-partner-main mp" aria-label="Our partners">
    <div className="mp-grid">
      <article className="mp-card mp-card--media">
        <div className="media-partner-heading mp-heading"><h2>Our Media Partner</h2></div>
        <a href={RADIO_URL} target="_blank" rel="noopener noreferrer" className="mp-logo mp-logo--wide"
          aria-label="GMRIT Community Radio 90.4 FM on Instagram (opens in a new tab)">
          <img src={communityRadioImg} alt="GMRIT Community Radio 90.4 FM logo" loading="lazy" />
        </a>
        <p className="mp-name">GMRIT Community Radio <span>· 90.4 FM</span></p>
        <a href={RADIO_URL} target="_blank" rel="noopener noreferrer" className="mp-follow"><InstagramIcon />Follow on Instagram</a>
      </article>

      <article className="mp-card mp-card--dance">
        <div className="media-partner-heading mp-heading cultural-heading"><h2>Our Cultural Partner</h2></div>
        <a href={DANCE_CLUB_URL} target="_blank" rel="noopener noreferrer" className="mp-logo mp-logo--round mp-logo--dance"
          aria-label="Dance Club GMRIT DU on Instagram (opens in a new tab)">
          <img src={danceClubImg} alt="Dance Club, GMRIT DU logo" loading="lazy" />
        </a>
        <p className="mp-name">Dance Club <span>· GMRIT DU</span></p>
        <a href={DANCE_CLUB_URL} target="_blank" rel="noopener noreferrer" className="mp-follow"><InstagramIcon />Follow on Instagram</a>
      </article>

      <article className="mp-card mp-card--film">
        <div className="media-partner-heading mp-heading cultural-heading"><h2>Our Videography Partner</h2></div>
        <a href={FILM_CLUB_URL} target="_blank" rel="noopener noreferrer" className="mp-logo mp-logo--round"
          aria-label="Film Club GMRIT DU on Instagram (opens in a new tab)">
          <img src={filmClubImg} alt="Film Club, GMRIT DU logo" loading="lazy" />
        </a>
        <p className="mp-name">Film Club <span>· GMRIT DU</span></p>
        <a href={FILM_CLUB_URL} target="_blank" rel="noopener noreferrer" className="mp-follow"><InstagramIcon />Follow on Instagram</a>
      </article>
    </div>
  </section>
);

export default MediaPartner;
