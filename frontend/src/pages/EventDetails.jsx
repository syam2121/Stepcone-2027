import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { mayBeSignedIn, clearSignedInNote } from '../utils/session.js';
import './EventPage.css';
import { posterFor } from '../utils/eventPosters.js';
import { PATHS, BASE } from '../utils/paths.js';
import { findLiveEvent, resolvePublicRuleBookUrl, getEventSlotInfo, getRecommendedDeptEvents } from '../utils/eventStatus.js';
import eventsData from '../../public/Assets/events.json';
import { useContentVersion, refreshContentOverrides } from '../utils/contentOverride.js';

const REG_FORM_PATH = PATHS.eventForm;
const LOGIN_PATH = PATHS.login;
const PDF_BASE = `${BASE}Assets/events_info`;

const CATEGORY_LABELS = { central: 'Central', signature: 'Signature', frontline: 'Frontline', onsite: 'On-site', workshops: 'Workshops' };
const TBA = /^\s*(to be (informed|announced)|tba|-)?\s*$/i;

// Fields shown in their own places on the page; anything else that is text or a list gets a section of its own.
// Faculty are shown in the order saved in the event data: the official GMRIT-DU hierarchy order
// (STEPCONE_2027_All_Events_Master_Hierarchy.xlsx). Reorder them in the admin event editor if it ever changes.

const HANDLED = new Set(['id', 'name', 'dept', 'image', 'ruleBook', 'description', 'facultyCoordinators', 'studentCoordinators',
  'externalJudges', 'teamTarget', 'externalTeamsTarget', 'internalTeamsTarget', 'registrationFee', 'teamSize', 'firstPrize',
  'secondPrize', 'date', 'problemStatements', 'expectedNoOfParticipants', 'facultySpoc', 'schedule', 'rounds', 'agenda',
  'evaluationAndResult', 'planOfAction', 'guidelines', 'eventGuidelines', 'requirements', 'judgingCriteria', 'highlights',
  'registration', 'registrationNote', 'registrationOpen', 'registrationClosed', 'whatsappLink', 'posterColor', 'prizes', 'poster',
  'feeUnit', 'totalPrize', 'thirdPrize', 'minTeamSize', 'overnight', 'time', 'duration', 'venue', 'note', 'notes',
  'eventType', '_category', '_dept', 'specialAward']);
// Guidelines, judging criteria and notes are in each event's rule book (SOP), so the page does not repeat them.

const humanize = (k) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const asList = (v) => (Array.isArray(v) ? v : typeof v === 'string' && !TBA.test(v) ? [v] : []).filter((x) => typeof x === 'string' && x.trim());

// "Dept: IT ph: 9177377469" / "Dept: CSE, Ph: 939..." / "AI&ML"
function parseDetails(s = '') {
  const trimmed = String(s || '').trim();
  const barePhone = trimmed.match(/^\+?[\d][\d\s-]{6,}$/);
  if (barePhone) return { dept: '', phone: trimmed.replace(/[\s-]/g, '') };
  const dept = (trimmed.match(/Dept\s*:\s*(.*?)(?:,|\s+ph\b|$)/i) || [])[1];
  const phone = (trimmed.match(/ph\s*:?\s*([+\d][\d\s-]{6,})/i) || [])[1];
  if (!dept && !phone) return { dept: trimmed };
  return { dept: dept ? dept.trim() : '', phone: phone ? phone.replace(/[\s-]/g, '') : '' };
}
function initials(name = '') {
  const words = name.replace(/\b(Dr|Mr|Mrs|Ms|Prof)\.?\s*/gi, '').replace(/\./g, ' ').trim().split(/\s+/).filter((w) => w.length > 1 || /[A-Z]/.test(w));
  const pick = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return pick.map((w) => w[0]).join('').toUpperCase().slice(0, 2) || '?';
}

// true / false once known, null while checking. Rejects the dev server's HTML fallback too.
function usePdf(url) {
  const [ok, setOk] = useState(url ? null : false);
  useEffect(() => {
    if (!url) { setOk(false); return undefined; }
    let alive = true;
    fetch(url, { method: 'HEAD' })
      .then((r) => { if (alive) setOk(r.ok && !(r.headers.get('content-type') || '').includes('text/html')); })
      .catch(() => { if (alive) setOk(false); });
    return () => { alive = false; };
  }, [url]);
  return ok;
}

const Icon = ({ d, size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const I = {
  back: <path d="M19 12H5M12 19l-7-7 7-7" />,
  arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  ticket: <><path d="M3 9a3 3 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a3 3 0 0 0 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1Z" /><path d="M13 5v2M13 17v2M13 11v2" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  trophy: <><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" /><path d="M4 22h16" /><path d="M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22" /><path d="M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8" /><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  file: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="M16 13H8M16 17H8M10 9H8" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />,
  check: <path d="m5 12 5 5L20 7" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  medal: <><circle cx="12" cy="15" r="6" /><path d="M8.5 9.5 6 3h12l-2.5 6.5" /><path d="m12 12.5.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z" /></>,
};

const Section = ({ title, children, id }) => (
  <section className="ed-section" aria-labelledby={id}>
    <h2 className="ed-section-title" id={id}>{title}</h2>
    {children}
  </section>
);

const List = ({ items, tick }) => (
  <ul className={`ed-list ${tick ? 'ed-list--tick' : ''}`}>
    {items.map((t, i) => (
      <li key={i}>{tick && <span className="ed-tick"><Icon d={I.check} size={14} /></span>}<span>{t}</span></li>
    ))}
  </ul>
);

function resolveCoordPhoto(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  const clean = s.startsWith('/stepcone/') ? s.slice('/stepcone'.length) : s;
  if (clean.startsWith(BASE)) return clean;
  return `${BASE}${clean.replace(/^\/+/, '')}`;
}

const People = ({ people, kind }) => (
  <ul className="ed-people">
    {people.map((p, i) => {
      const { dept, phone } = parseDetails(p.details);
      const photoUrl = resolveCoordPhoto(p.photo);
      const showPhone = phone && kind !== 'faculty';
      return (
        <li key={`${p.name}-${i}`} className={`ed-person ed-person--${kind}`}>
          {photoUrl
            ? <img className="ed-avatar ed-avatar--photo" src={photoUrl} alt="" width="56" height="70" loading="lazy" decoding="async" />
            : <span className="ed-avatar" aria-hidden="true">{initials(p.name)}</span>}
          <span className="ed-person-text">
            <span className="ed-person-name">{p.name.trim()}</span>
            <span className="ed-person-meta">
              {p.designation && <span className="ed-person-dept">{p.designation}</span>}
              {dept && <span className="ed-person-dept">{dept}</span>}
              {showPhone && (
                <a className="ed-call" href={`tel:${phone}`} aria-label={`Call ${p.name.trim()}, ${phone}`}>
                  <Icon d={I.phone} size={13} />{phone}
                </a>
              )}
            </span>
          </span>
        </li>
      );
    })}
  </ul>
);

const EventDetails = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const contentVer = useContentVersion();
  const { event: stateEvent, fromCategory: stateCat, fromDepartment: stateDept } = location.state || {};
  const queryEvent = new URLSearchParams(location.search).get('event');
  const liveMatch = useMemo(
    () => findLiveEvent(eventsData, stateEvent?.name || queryEvent),
    [stateEvent?.name, queryEvent, contentVer]
  );
  const event = liveMatch?.event || stateEvent;
  const fromCategory = stateCat || liveMatch?.category;
  const fromDepartment = stateDept || liveMatch?.dept;
  const [loggedIn, setLoggedIn] = useState(false);
  const [userAff, setUserAff] = useState(''); // '0' = external, '1' = GMRIT internal
  const [posterOpen, setPosterOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    refreshContentOverrides(false);
    setPosterOpen(false);
  }, [event?.name]);

  useEffect(() => {
    if (!posterOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setPosterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [posterOpen]);

  useEffect(() => {
    if (!mayBeSignedIn()) return; // never signed in on this browser: no need to ask the server
    setLoggedIn(true);
    axios.get(`${BASE}stepcone_backend/userdata.php`)
      .then((res) => {
        if (res.data?.session?.myemail) {
          setLoggedIn(true);
          const aff = String(res.data?.user?.affiliated ?? res.data?.session?.aff ?? '');
          if (aff === '0' || aff === '1') setUserAff(aff);
        } else {
          setLoggedIn(false);
          setUserAff('');
          clearSignedInNote();
        }
      })
      .catch(() => { /* stay on the local value */ });
  }, []);

  const ruleBookUrl = resolvePublicRuleBookUrl(event?.ruleBook);
  const psUrl = event && event.problemStatements ? `${PDF_BASE}${event.problemStatements}` : '';
  const ruleBookOk = usePdf(ruleBookUrl);
  const psOk = usePdf(psUrl);

  const view = useMemo(() => {
    if (!event) return null;
    const fee = String(event.registrationFee ?? '').trim();
    const slotInfo = getEventSlotInfo(event, fromCategory);
    const isWorkshop = String(fromCategory || '').toLowerCase() === 'workshops';
    // Even when slot limits are completed, external students (and signed-out external visitors) can still register for workshops.
    const externalWorkshopBypass = isWorkshop && slotInfo.full && !slotInfo.closed && userAff !== '1';
    const closed = slotInfo.closed;
    const blocked = closed || (slotInfo.full && !externalWorkshopBypass);
    const feeText = blocked
      ? 'Registrations closed'
      : fee ? (/person|participant|member|head|candidate/i.test(String(event.feeUnit || '')) ? `₹${fee} per person` : `${event.feeUnit ? `${event.feeUnit} ` : ''}₹${fee}`) : 'To be announced';
    const recommendations = blocked
      ? getRecommendedDeptEvents(eventsData, event, 4)
      : [];
    const ts = Number(event.teamSize);
    const mn = Number(event.minTeamSize);
    const teamText = !ts ? '' : ts === 1 ? 'Individual' : mn > 1 && mn < ts ? `${mn}–${ts} members` : mn === ts ? `${ts} members` : `Up to ${ts} members`;
    const placed = [['1st', event.firstPrize], ['2nd', event.secondPrize], ['3rd', event.thirdPrize]]
      .filter(([, p]) => p && !TBA.test(String(p)));
    const total = event.totalPrize && !TBA.test(String(event.totalPrize)) ? String(event.totalPrize) : '';
    const prizeKnown = placed.length > 0 || Boolean(total);
    const prizeText = placed.length
      ? placed.map(([n, p]) => `${n} ${p}`).join(' · ')
      : total ? (/^[₹\d]/.test(total) ? `${total} in total` : total) : 'To be announced';
    const timeText = [event.time, event.duration].filter((x) => x && String(x).trim()).join(' · ');
    const venueText = event.venue ? String(event.venue).trim() : '';

    const rounds = [];
    (Array.isArray(event.rounds) ? event.rounds : []).forEach((r) => rounds.push({ title: r.name || r.title, text: r.details || r.description }));
    (Array.isArray(event.agenda) ? event.agenda : []).forEach((a, i) => {
      const key = Object.keys(a).find((k) => /^round/i.test(k));
      rounds.push({ title: (key && a[key]) || `Round ${i + 1}`, text: a.topics || a.details || a.description });
    });
    if (event.evaluationAndResult && typeof event.evaluationAndResult === 'object') {
      Object.entries(event.evaluationAndResult).forEach(([k, v]) => {
        if (v && v.description) rounds.push({ title: humanize(k).replace(/Round(\d)/, 'Round $1'), text: v.description });
      });
    }
    const plan = (event.planOfAction && Array.isArray(event.planOfAction.schedule) ? event.planOfAction.schedule : [])
      .map((s) => (s.Phase ? `${s.Phase}${s.Duration ? ` (${s.Duration})` : ''}` : s.Activity))
      .filter(Boolean);
    const rewards = event.prizes && typeof event.prizes === 'object'
      ? Object.values(event.prizes).filter((v) => typeof v === 'string' && !TBA.test(v)) : [];
    const extra = Object.entries(event)
      .filter(([k, v]) => !HANDLED.has(k) && asList(v).length > 0)
      .map(([k, v]) => ({ title: humanize(k), items: asList(v) }));

    const specialAward = (event.specialAward && typeof event.specialAward === 'object')
      ? event.specialAward
      : (/paper\s*presentation/i.test(String(event.name || ''))
        ? {
            title: 'PADMASHRI, Dr. N. Prabhakar Memorial Award',
            subtitle: 'Best Student Paper Presentation — STEPCONE 2027',
            prize: 'Silver Medal · Weight: 45 Grams (1st Prize)',
            note: 'Open to both Internal (GMRIT) and External college students across all engineering disciplines.',
          }
        : null);

    return {
      fee, closed, blocked, slotInfo, externalWorkshopBypass, recommendations, feeText, teamText, prizeText, prizeKnown, timeText, venueText, rounds, plan, rewards, extra, specialAward,
      highlights: asList(event.highlights),
      registrationNote: asList(event.registration)[0] || '',
      schedule: asList(event.schedule)[0] || '',
      date: asList(event.date)[0] || '',
      faculty: (event.facultyCoordinators || []).filter((p) => p && p.name),
      students: (event.studentCoordinators || []).filter((p) => p && p.name),
      judges: (event.externalJudges || []).filter((p) => p && p.name),
    };
  }, [event, fromCategory, contentVer, userAff]);

  if (!event || !view) {
    return (
      <div className="ed-page ed-empty">
        <p>This event could not be opened directly. Pick it from the events list.</p>
        <Link to="/events?view=all" className="ed-btn ed-btn--primary">See all events</Link>
      </div>
    );
  }

  const poster = posterFor(event);
  const categoryLabel = CATEGORY_LABELS[fromCategory] || '';

  const goBack = () => {
    if (location.key !== 'default') { navigate(-1); return; }
    navigate(fromDepartment && fromCategory && fromCategory !== 'central'
      ? `/events/${fromCategory}?dept=${encodeURIComponent(fromDepartment)}`
      : `/events/${fromCategory || 'central'}`);
  };

  const register = () => {
    if (view.blocked) return;
    if (loggedIn) {
      navigate(REG_FORM_PATH, { state: { event } });
    } else {
      navigate(LOGIN_PATH, { state: { event, redirectTo: REG_FORM_PATH, redirectState: { event } } });
    }
  };

  const RegisterButton = ({ className = '' }) => (
    <button type="button" className={`ed-btn ed-btn--primary ${className}`} onClick={register} disabled={view.blocked}>
      {view.blocked ? 'Registrations closed' : loggedIn ? 'Register now' : 'Sign in to register'}
      {!view.blocked && <Icon d={I.arrow} />}
    </button>
  );

  return (
    <div className="ed-page">
      <div className="ed-backdrop" style={{ backgroundImage: `url("${poster}")` }} aria-hidden="true" />

      <div className="ed-shell">
        <button type="button" className="ed-back" onClick={goBack}>
          <Icon d={I.back} /> Back to events
        </button>

        <div className="ed-layout">
          {/* poster stays in view on wide screens; click to open full poster */}
          <aside className="ed-poster-col">
            <div
              className="ed-poster ed-poster--interactive"
              role="button"
              tabIndex={0}
              aria-label={`Open full-size ${event.name.trim()} poster`}
              onClick={() => setPosterOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPosterOpen(true);
                }
              }}
              style={event.posterColor ? { borderColor: event.posterColor, boxShadow: `0 14px 36px ${event.posterColor}38` } : undefined}
            >
              <img decoding="async" src={poster} alt={`${event.name} poster`} />
              <span className="ed-poster-hint">
                <span>View full poster</span>
                <Icon d={I.arrow} size={14} />
              </span>
            </div>
          </aside>

          <main className="ed-main">
            <div className="ed-tags">
              {categoryLabel && <span className="ed-tag ed-tag--cat">{categoryLabel}</span>}
              {event.dept && <span className="ed-tag">{event.dept}</span>}
              {event.overnight && <span className="ed-tag">Overnight</span>}
            </div>
            <h1 className="ed-title">{event.name.trim()}</h1>

            {view.specialAward && (
              <div className="ed-award-banner" role="region" aria-label="Special Memorial Award">
                <div className="ed-award-icon" aria-hidden="true">
                  <Icon d={I.medal} size={28} />
                </div>
                <div className="ed-award-body">
                  <div className="ed-award-eyebrow">1st Prize · Special Memorial Award</div>
                  <div className="ed-award-title">{view.specialAward.title}</div>
                  {view.specialAward.subtitle && (
                    <div className="ed-award-sub">{view.specialAward.subtitle}</div>
                  )}
                  <div className="ed-award-meta">
                    {view.specialAward.prize && (
                      <span className="ed-award-weight">{view.specialAward.prize}</span>
                    )}
                    {view.specialAward.note && (
                      <span className="ed-award-note">{view.specialAward.note}</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            <dl className="ed-facts">
              <div className={`ed-fact ${view.blocked ? 'is-closed' : ''}`}>
                <dt><Icon d={I.ticket} /> Registration fee</dt>
                <dd>{view.feeText}</dd>
              </div>
              {view.teamText && (
                <div className="ed-fact">
                  <dt><Icon d={I.users} /> Team size</dt>
                  <dd>{view.teamText}</dd>
                </div>
              )}
              <div className={`ed-fact ${view.prizeKnown ? '' : 'is-muted'}`}>
                <dt><Icon d={I.trophy} /> Prizes</dt>
                <dd>{view.prizeText}</dd>
              </div>
              <div className="ed-fact">
                <dt><Icon d={view.schedule ? I.clock : I.calendar} /> {view.schedule ? 'Duration' : 'When'}</dt>
                <dd>{view.schedule || view.date || '29 – 30 Jan 2027'}</dd>
              </div>
              {view.timeText && (
                <div className="ed-fact">
                  <dt><Icon d={I.clock} /> Time</dt>
                  <dd>{view.timeText}</dd>
                </div>
              )}
              {view.venueText && (
                <div className="ed-fact">
                  <dt><Icon d={I.pin} /> Venue</dt>
                  <dd>{view.venueText}</dd>
                </div>
              )}
            </dl>

            <div className="ed-actions">
              <RegisterButton />
              {ruleBookUrl && ruleBookOk !== false && (
                <a className="ed-btn ed-btn--ghost" href={ruleBookUrl} target="_blank" rel="noopener noreferrer" aria-disabled={ruleBookOk === null}>
                  <Icon d={I.file} /> Rule book
                </a>
              )}
              {ruleBookUrl && ruleBookOk === false && (
                <span className="ed-btn ed-btn--ghost is-disabled" aria-disabled="true"><Icon d={I.file} /> Rule book coming soon</span>
              )}
              {psUrl && psOk && (
                <a className="ed-btn ed-btn--ghost" href={psUrl} target="_blank" rel="noopener noreferrer">
                  <Icon d={I.file} /> Problem statements
                </a>
              )}
            </div>
            {view.externalWorkshopBypass && (
              <p className="ed-note"><Icon d={I.info} size={16} /> Workshop seats are full for GMRIT students, but <strong>external college students can still register</strong>.</p>
            )}
            {view.registrationNote && <p className="ed-note"><Icon d={I.info} size={16} /> {view.registrationNote}</p>}

            {view.blocked && view.recommendations.length > 0 && (
              <Section
                title={`Recommended open events in ${event.dept || 'this department'}`}
                id="ed-recommend"
              >
                <p className="ed-note" style={{ marginTop: 0 }}>
                  Explore these open events in {event.dept || 'the same department'}:
                </p>
                <ul className="ed-list">
                  {view.recommendations.map((rec) => (
                    <li key={rec.event.name} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div>
                        <strong>{rec.event.name}</strong>
                        <div style={{ fontSize: '.86rem', opacity: .82 }}>
                          Fee: ₹{rec.event.registrationFee ?? 0}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ed-btn ed-btn--primary"
                        style={{ padding: '7px 14px', fontSize: '.85rem' }}
                        onClick={() => navigate(PATHS.eventDetails, {
                          state: { event: rec.event, fromCategory: rec.category, fromDepartment: rec.dept },
                        })}
                      >
                        View &amp; Register <Icon d={I.arrow} size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {event.description && (
              <Section title="About the event" id="ed-about">
                <p className="ed-about">{event.description.replace(/\.(?=[A-Z])/g, '. ')}</p>
              </Section>
            )}

            {view.rounds.length > 0 && (
              <Section title={view.rounds.length > 1 ? 'Rounds' : 'Format'} id="ed-rounds">
                <ol className="ed-rounds">
                  {view.rounds.map((r, i) => (
                    <li key={i}>
                      <span className="ed-round-no">{i + 1}</span>
                      <div>
                        <h3>{r.title}</h3>
                      </div>
                    </li>
                  ))}
                </ol>
              </Section>
            )}

            {view.plan.length > 0 && <Section title="Plan of the day" id="ed-plan"><List items={view.plan} /></Section>}
            {view.rewards.length > 0 && <Section title="Certificates and rewards" id="ed-rew"><List items={view.rewards} /></Section>}
            {view.extra.map((x, i) => (
              <Section key={x.title} title={x.title} id={`ed-x${i}`}><List items={x.items} /></Section>
            ))}
          </main>

          <div className="ed-side-panel">
            {(view.faculty.length > 0 || view.students.length > 0 || view.judges.length > 0 || event.facultySpoc) && (
              <section className="ed-side-card" aria-labelledby="ed-coord">
                <h2 className="ed-side-title" id="ed-coord">Coordinators</h2>
                {event.facultySpoc && <p className="ed-spoc">Faculty SPOC: <b>{event.facultySpoc}</b></p>}
                {view.faculty.length > 0 && (<><h3 className="ed-sub">Faculty</h3><People people={view.faculty} kind="faculty" /></>)}
                {view.students.length > 0 && (<><h3 className="ed-sub">Students</h3><People people={view.students} kind="student" /></>)}
                {view.judges.length > 0 && (<><h3 className="ed-sub">External judges</h3><People people={view.judges} kind="faculty" /></>)}
              </section>
            )}
            {view.highlights.length > 0 && (
              <section className="ed-side-card" aria-labelledby="ed-high">
                <h2 className="ed-side-title" id="ed-high">Highlights</h2>
                <List items={view.highlights} />
              </section>
            )}
            {view.faculty.length === 0 && view.students.length === 0 && view.judges.length === 0 && !event.facultySpoc && view.highlights.length === 0 && (
              <section className="ed-side-card" aria-label="Event summary">
                <h2 className="ed-side-title">Quick summary</h2>
                <p className="ed-side-copy">
                  {categoryLabel ? `${categoryLabel} event` : 'STEPCONE 2027 event'}
                  {event.dept ? ` hosted by ${event.dept}` : ''}. Click the poster above anytime to inspect full event artwork.
                </p>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* phones: registration stays one tap away */}
      <div className="ed-mobilebar">
        <div className="ed-mobilebar-fee">
          <span>Fee</span>
          <b>{view.blocked ? 'Closed' : view.fee ? `₹${view.fee}` : 'TBA'}</b>
        </div>
        <RegisterButton className="ed-mobilebar-btn" />
      </div>

      {posterOpen && (
        <div
          className="ed-lightbox-bg"
          role="dialog"
          aria-modal="true"
          aria-label={`${event.name.trim()} poster preview`}
          onClick={(e) => { if (e.target === e.currentTarget) setPosterOpen(false); }}
        >
          <div className="ed-lightbox">
            <div className="ed-lightbox-head">
              <div className="ed-lightbox-titlewrap">
                {(categoryLabel || event.dept) && (
                  <span className="ed-lightbox-kicker">{[categoryLabel, event.dept].filter(Boolean).join(' · ')}</span>
                )}
                <h2 className="ed-lightbox-title">{event.name.trim()}</h2>
              </div>
              <button
                type="button"
                className="ed-lightbox-close"
                aria-label="Close poster preview"
                onClick={() => setPosterOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="ed-lightbox-body">
              <img src={poster} alt={`${event.name} full poster`} />
            </div>
            <div className="ed-lightbox-foot">
              <div className="ed-lightbox-meta">
                <span>{view.feeText}</span>
                {view.teamText && <span> · {view.teamText}</span>}
                <span> · {view.date || '29 – 30 Jan 2027'}</span>
              </div>
              <div className="ed-lightbox-actions">
                {ruleBookUrl && ruleBookOk !== false && (
                  <a className="ed-btn ed-btn--ghost" href={ruleBookUrl} target="_blank" rel="noopener noreferrer">
                    <Icon d={I.file} /> Rule book
                  </a>
                )}
                <RegisterButton />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventDetails;
