import stepconePoster from '/Assets/stepcone_poster_2027.jpg';
import AnimatedText from './AnimatedText';
import './PosterPage_pg3.css';

const PosterPage_pg3 = () => {
  return (
    <div className='poster-section d-flex align-items-center pt-3'>
      <div className='poster-section__content container-fluid mt-4'>
        <div className='row justify-content-center align-items-center g-4'>
          <div className='col-12 col-lg-4'>
            <div className='poster-text-wrapper'>
              <AnimatedText className='' />
              <div className='poster-text'>
                <div className='poster-text-glow'></div>
                <p className='poster-summary mt-4 mb-3'>
                  19th Edition · 29 &amp; 30 January 2027 · Genesis to Regenesis.
                </p>
                <div className='poster-highlights'>
                  <span>Flagship Challenges</span>
                  <span>Technical &amp; Paper Contests</span>
                  <span>Hands-on Workshops</span>
                </div>
                <div className='poster-text-underline'></div>
              </div>
            </div>
          </div>

          <div className='col-12 col-lg-7 poster-details'>
            <div className='poster-img-container'>
              <div className='poster-img-frame'>
                <div className='poster-img-border'></div>
                <div className='poster-img-border-glow'></div>

                <div className='poster-corner-brackets'>
                  <div className='poster-bracket poster-bracket-tl'></div>
                  <div className='poster-bracket poster-bracket-tr'></div>
                  <div className='poster-bracket poster-bracket-bl'></div>
                  <div className='poster-bracket poster-bracket-br'></div>
                </div>

                <div className='poster-img'>
                  <a href="https://www.instagram.com/p/DRyWTPFkWsv/" target="_blank" rel="noopener noreferrer">
                    <img src={stepconePoster} alt="STEPCONE 2027 Poster" className='poster-image w-100' />
                    <div className='poster-image-overlay'></div>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PosterPage_pg3;
