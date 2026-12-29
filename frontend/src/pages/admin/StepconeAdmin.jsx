import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminShell, { ADMIN_BASE_PATH } from './AdminShell';

const AdminOverview = lazy(() => import('./components/AdminOverview'));
const AdminFinance = lazy(() => import('./components/AdminFinance'));
const AdminRegistrations = lazy(() => import('./components/AdminRegistrations'));
const AdminCertificates = lazy(() => import('./components/AdminCertificates'));
const AdminPeople = lazy(() => import('./components/AdminPeople'));
const AdminSystem = lazy(() => import('./components/AdminSystem'));
const AdminSettings = lazy(() => import('./AdminSettings'));
const AdminSpocs = lazy(() => import('./AdminSpocs'));
const AdminReferrals = lazy(() => import('./components/AdminReferrals'));
const Queries = lazy(() => import('./Queries'));

const VALID_SECTIONS = new Set([
  'overview',
  'finance',
  'registrations',
  'certificates',
  'settings',
  'people',
  'spocs',
  'referrals',
  'queries',
  'system',
]);

const SECTION_META = {
  overview: ['Overview & Analytics', 'Central, department, and event metrics across STEPCONE 2027'],
  finance: ['Finance & Treasurer Dashboard', 'Revenue, department counts, packages, external registrations, pending payments, and referrals'],
  registrations: ['Registrations & Attendance', 'Filter participants, reset passwords, mark attendance, and export reports'],
  certificates: ['Certificates', 'Design templates, generate SC27 certificate IDs, and email attended participants'],
  settings: ['Events, Fees & Registration Gates', 'Add/edit events, prizes, coordinators, WhatsApp links, SOP PDFs, posters, slot caps, and theme gates'],
  people: ['Event Monitors & Crew', 'Manage Student Council, Department SPOCs, Faculty Convenors, and Tech Crew live'],
  spocs: ['Department SPOCs', 'Approve department leads, assign coverage slots, and monitor coordination'],
  referrals: ['Student Council Referrals', 'Referral codes and PINs of the 14 council members, their targets, and every student they referred'],
  queries: ['Help Desk Queries', 'Review incoming participant questions and reply by email'],
  system: ['System Health & Recovery', 'Live SMTP diagnostics, site switch, config snapshots, DB browser, and audit log'],
};

function resolveInitialSection(initialSection, search) {
  if (initialSection && VALID_SECTIONS.has(initialSection)) return initialSection;
  const params = new URLSearchParams(search || '');
  const qTab = params.get('tab');
  if (qTab && VALID_SECTIONS.has(qTab)) return qTab;
  return 'overview';
}

export default function StepconeAdmin({ initialSection }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [section, setSection] = useState(() => resolveInitialSection(initialSection, location.search));
  const [regPreset, setRegPreset] = useState(null);

  useEffect(() => {
    setSection(resolveInitialSection(initialSection, location.search));
  }, [initialSection, location.search]);

  const selectSection = (next, sub = '') => {
    if (!VALID_SECTIONS.has(next)) return;
    setSection(next);
    if (next !== 'registrations') setRegPreset(null);

    if (next === 'overview') navigate(ADMIN_BASE_PATH, { replace: true });
    else if (next === 'settings' && sub) navigate(`${ADMIN_BASE_PATH}?tab=settings&sub=${encodeURIComponent(sub)}`, { replace: true });
    else navigate(`${ADMIN_BASE_PATH}?tab=${next}`, { replace: true });
  };

  const inspectRegistrations = (preset) => {
    setRegPreset({ ...preset, _ts: Date.now() });
    setSection('registrations');
    navigate(`${ADMIN_BASE_PATH}?tab=registrations`, { replace: true });
  };

  const openEventEditor = (eventName = '') => {
    setRegPreset(null);
    setSection('settings');
    const qs = eventName ? `?tab=settings&event=${encodeURIComponent(eventName)}` : '?tab=settings';
    navigate(`${ADMIN_BASE_PATH}${qs}`, { replace: true });
  };

  const focusEvent = new URLSearchParams(location.search).get('event') || '';
  const subSection = new URLSearchParams(location.search).get('sub') || '';

  const [title, subtitle] = SECTION_META[section] || SECTION_META.overview;

  const navHighlight = section === 'settings' && (subSection === 'marquee' || subSection === 'gates')
    ? subSection
    : section;

  return (
    <AdminShell
      activeSection={navHighlight}
      onSelectSection={selectSection}
      title={title}
      subtitle={subtitle}
    >
      <Suspense fallback={
        <div className="cd-card" style={{ padding: 28, textAlign: 'center', color: 'var(--ap-text-2)' }}>
          Loading workspace module...
        </div>
      }>
        {section === 'overview' && (
          <AdminOverview onInspectRegistrations={inspectRegistrations} onEditEvent={openEventEditor} />
        )}
        {section === 'finance' && <AdminFinance onEditEvent={openEventEditor} />}
        {section === 'registrations' && <AdminRegistrations preset={regPreset} />}
        {section === 'certificates' && <AdminCertificates />}
        {section === 'settings' && <AdminSettings focusEvent={focusEvent} initialTab={subSection} />}
        {section === 'people' && <AdminPeople />}
        {section === 'spocs' && <AdminSpocs />}
        {section === 'referrals' && <AdminReferrals />}
        {section === 'queries' && <Queries />}
        {section === 'system' && <AdminSystem />}
      </Suspense>
    </AdminShell>
  );
}
