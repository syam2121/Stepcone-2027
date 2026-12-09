import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminShell, { ADMIN_BASE_PATH } from './AdminShell';

const AdminOverview = lazy(() => import('./components/AdminOverview'));
const AdminRegistrations = lazy(() => import('./components/AdminRegistrations'));
const AdminFinance = lazy(() => import('./components/AdminFinance'));
const AdminPeople = lazy(() => import('./components/AdminPeople'));
const AdminSystem = lazy(() => import('./components/AdminSystem'));
const AdminSettings = lazy(() => import('./AdminSettings'));
const AdminSpocs = lazy(() => import('./AdminSpocs'));
const Queries = lazy(() => import('./Queries'));

const VALID_SECTIONS = new Set([
  'overview',
  'registrations',
  'finance',
  'settings',
  'people',
  'spocs',
  'queries',
  'system',
]);

const SECTION_META = {
  overview: ['Overview & Analytics', 'Central, department, and event metrics across STEPCONE 2027'],
  registrations: ['Registrations & Attendance', 'Filter participants, reset passwords, mark attendance, and export reports'],
  finance: ['Finance & Treasurer', 'Revenue targets, external packages, pending approvals, and non-registered analytics'],
  settings: ['Gates, WhatsApp & Events', 'Control site gates, theme colors, registration popup, fees, SOPs, and invite links'],
  people: ['Faculty, Team & Crew', 'Manage faculty convenors, department reps, and tech crew'],
  spocs: ['Department SPOCs', 'Approve department leads, assign coverage slots, and monitor coordination'],
  queries: ['Help Desk Queries', 'Review incoming participant questions and reply by email'],
  system: ['System Health & Recovery', 'Live SMTP diagnostics, config snapshot rollback, DB browser, and audit log'],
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

  const selectSection = (next) => {
    if (!VALID_SECTIONS.has(next)) return;
    setSection(next);
    if (next !== 'registrations') setRegPreset(null);

    if (next === 'settings') navigate(`${ADMIN_BASE_PATH}/settings`, { replace: true });
    else if (next === 'spocs') navigate(`${ADMIN_BASE_PATH}/spocs`, { replace: true });
    else if (next === 'queries') navigate(`${ADMIN_BASE_PATH}/stepcone-queries`, { replace: true });
    else if (next === 'finance') navigate(`${ADMIN_BASE_PATH}?tab=finance`, { replace: true });
    else if (next === 'overview') navigate(ADMIN_BASE_PATH, { replace: true });
    else navigate(`${ADMIN_BASE_PATH}?tab=${next}`, { replace: true });
  };

  const inspectRegistrations = (preset) => {
    setRegPreset({ ...preset, _ts: Date.now() });
    setSection('registrations');
    navigate(`${ADMIN_BASE_PATH}?tab=registrations`, { replace: true });
  };

  const [title, subtitle] = SECTION_META[section] || SECTION_META.overview;

  return (
    <AdminShell
      activeSection={section}
      onSelectSection={selectSection}
      title={title}
      subtitle={subtitle}
    >
      <Suspense fallback={
        <div className="cd-card" style={{ padding: 28, textAlign: 'center', color: '#637089' }}>
          Loading workspace module...
        </div>
      }>
        {section === 'overview' && (
          <AdminOverview onNavigate={selectSection} onInspectRegistrations={inspectRegistrations} />
        )}
        {section === 'registrations' && <AdminRegistrations preset={regPreset} />}
        {section === 'finance' && <AdminFinance />}
        {section === 'settings' && <AdminSettings />}
        {section === 'people' && <AdminPeople />}
        {section === 'spocs' && <AdminSpocs />}
        {section === 'queries' && <Queries />}
        {section === 'system' && <AdminSystem />}
      </Suspense>
    </AdminShell>
  );
}
