import OldHero from './OldHero.jsx';
import OldPoster from './OldPoster.jsx';
import ThemeDivider from './ThemeDivider.jsx';

// The earlier home page, top half: the hero with the infinity loop, the divider line, the poster section.
const OldTop = () => (
  <div className="old-home">
    <OldHero />
    <ThemeDivider />
    <OldPoster />
    <ThemeDivider />
  </div>
);
export default OldTop;
