import JournalSpreadCarousel from './ui/JournalSpreadCarousel.jsx';

// The About page's opening: STEPCONE 2026 as a flip-through journal (same photos as the gallery further down).
// Each spread: one wide photo across both pages, polaroid prints and handwritten notes kept clear of the spine (x 42-58%).
const BASE = `${(import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')}Assets/details_info/`;
const big = (n) => `${BASE}${n}.webp`;
const small = (n) => `${BASE}thumb/${n}.webp`;

const SPREADS = [
  {
    label: 'Inauguration',
    image: big('DSC_8051'),
    alt: 'Guests light the lamp to open STEPCONE 2026',
    prints: [{ src: small('DSC_8042'), x: 6, y: 8, w: 19, rotate: -6, caption: 'our hosts :)' }],
    notes: [{ x: 64, y: 66, w: 30, rotate: 2, title: 'Day one', body: 'Lighting the lamp for the 18th STEPCONE.' }],
  },
  {
    label: 'A full house',
    image: big('DSC_8105'),
    alt: 'A packed auditorium for the inauguration',
    prints: [{ src: small('DSC_8088'), x: 74, y: 44, w: 18, rotate: 6, tape: true }],
    notes: [{ x: 6, y: 8, w: 34, style: 'ink', title: 'Full house', body: 'Not a single empty seat.' }],
  },
  {
    label: 'Project expo',
    image: big('DSC_8146'),
    alt: 'Judges review projects in the expo hall',
    prints: [
      { src: small('DSC_8131'), x: 5, y: 46, w: 19, rotate: -5, caption: 'robot says hi' },
      { src: small('DSC_8144'), x: 75, y: 8, w: 18, rotate: 6, tape: true },
    ],
    notes: [{ x: 62, y: 64, w: 32, rotate: -2, title: 'Project expo', body: 'Ideas you could touch.' }],
  },
  {
    label: 'The expo crew',
    image: big('DSC_8159'),
    alt: 'Faculty and organisers at the project expo',
    prints: [{ src: small('DSC_8137'), x: 74, y: 46, w: 19, rotate: 5, caption: 'VIP walkthrough' }],
    notes: [{ x: 5, y: 7, w: 34, style: 'ink', title: 'The crew', body: 'Months of planning, one photo.' }],
  },
  {
    label: 'Field events',
    image: big('DSC_8211'),
    alt: 'Teams test their builds on the outdoor track',
    prints: [{ src: small('DSC_8226'), x: 6, y: 9, w: 20, rotate: -6, caption: 'drones ready' }],
    notes: [{ x: 62, y: 66, w: 32, rotate: 2, title: 'Out on the field', body: 'Mud, wheels and big grins.' }],
  },
  {
    label: 'Culturals',
    image: big('DSC_8229'),
    alt: 'The STEPCONE 2026 Culturals stage',
    prints: [{ src: small('DSC_8249'), x: 75, y: 40, w: 18, rotate: 6, caption: 'classical duet' }],
    notes: [{ x: 5, y: 8, w: 34, style: 'ink', title: 'Culturals 2026', body: 'The night the campus lit up.' }],
  },
  {
    label: 'On stage',
    image: big('DSC_8373'),
    alt: 'A group dance under the stage lights',
    prints: [
      { src: small('DSC_8303'), x: 5, y: 8, w: 18, rotate: -5, caption: 'grace' },
      { src: small('DSC_8314'), x: 76, y: 46, w: 18, rotate: 5, tape: true },
    ],
    notes: [{ x: 60, y: 6, w: 30, rotate: 2, title: 'On stage', body: 'Five steps, perfectly in sync.' }],
  },
  {
    label: 'Lights up',
    image: big('DSC_8447'),
    alt: 'Dancers in the spotlight',
    prints: [{ src: small('DSC_8383'), x: 6, y: 44, w: 19, rotate: -4, caption: 'the voice' }],
    notes: [{ x: 60, y: 7, w: 34, style: 'ink', title: 'Lights up', body: 'Loudest cheers of the fest.' }],
  },
  {
    label: 'Closing',
    image: big('DSC_8587'),
    alt: 'The organising team at the STEPCONE 2026 closing',
    prints: [
      { src: small('DSC_8522'), x: 5, y: 8, w: 18, rotate: -5, tape: true },
      { src: small('DSC_8616'), x: 76, y: 8, w: 17, rotate: 5, caption: 'thank you!' },
    ],
    notes: [{ x: 60, y: 64, w: 34, rotate: -2, title: 'See you in 2027', body: 'Genesis to Regenesis, 29 & 30 Jan.' }],
  },
];

const AboutJournal = () => (
  <JournalSpreadCarousel
    spreads={SPREADS}
    eyebrow="STEPCONE 2026 · 18th edition"
    title="The STEPCONE 2026 journal"
    meta="Drag, swipe or use the arrows to turn the pages"
    onViewAll={() => document.querySelector('.pg')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
  />
);

export default AboutJournal;
