// Six small inline icons instead of the Font Awesome library (about 19 KB of JavaScript less).
// Same call style as before: <FontAwesomeIcon icon={faEnvelope} className="..." style={{...}} size="lg" />
const PATHS = {
  anglesRight: <><path d="m6 6 6 6-6 6" /><path d="m13 6 6 6-6 6" /></>,
  circleXmark: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
  envelope: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></>,
  peopleGroup: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1" /><path d="M16 14.2a4 4 0 0 1 5 3.8v2" /></>,
  listCheck: <><path d="m4 6 1.5 1.5L8 5" /><path d="m4 12 1.5 1.5L8 11" /><path d="m4 18 1.5 1.5L8 17" /><path d="M12 6.5h8M12 12.5h8M12 18.5h8" /></>,
  indianRupeeSign: <><path d="M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 6" /></>,
};
export const faAnglesRight = 'anglesRight';
export const faCircleXmark = 'circleXmark';
export const faEnvelope = 'envelope';
export const faPeopleGroup = 'peopleGroup';
export const faListCheck = 'listCheck';
export const faIndianRupeeSign = 'indianRupeeSign';

const SIZES = { xs: '.75em', sm: '.875em', lg: '1.25em', xl: '1.5em', '2xl': '2em' };

export const FontAwesomeIcon = ({ icon, className = '', style, size }) => (
  <svg
    viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    className={className} style={{ verticalAlign: '-0.125em', fontSize: SIZES[size] || undefined, ...style }}
  >
    {PATHS[icon]}
  </svg>
);
