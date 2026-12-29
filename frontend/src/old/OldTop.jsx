import OldHero from './OldHero.jsx';
import OldPoster from './OldPoster.jsx';
import ThemeDivider from './ThemeDivider.jsx';
import AnnouncementBar from '../Components/AnnouncementBar.jsx';

// The earlier home page, top half: the hero with the infinity loop, admin announcement marquee, the poster section.
const OldTop = () => (
  <div className="old-home">
    <OldHero />
    <AnnouncementBar />
    <ThemeDivider />
    <OldPoster />
    <ThemeDivider />
  </div>
);
export default OldTop;
