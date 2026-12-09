// Canonical department lists and matching helpers shared across SignUp, Events, and Registrations.

export const SIGNUP_BRANCHES = [
  { value: 'CSE', label: 'CSE — Computer Science & Engineering' },
  { value: 'IT', label: 'IT — Information Technology' },
  { value: 'AIML', label: 'AIML — AI & Machine Learning' },
  { value: 'AIDS', label: 'AIDS — AI & Data Science' },
  { value: 'ECE', label: 'ECE — Electronics & Communication' },
  { value: 'EEE', label: 'EEE — Electrical & Electronics' },
  { value: 'MECH', label: 'MECH — Mechanical Engineering' },
  { value: 'CIVIL', label: 'CIVIL — Civil Engineering' },
  { value: 'CHEM', label: 'CHEM — Chemical Engineering' },
  { value: 'OTHERS', label: 'OTHERS' },
];

export const EVENT_DEPARTMENT_OPTIONS = [
  { value: 'all', label: 'All Departments' },
  { value: 'CSE', label: 'CSE' },
  { value: 'IT', label: 'IT' },
  { value: 'AIML', label: 'AIML' },
  { value: 'ECE', label: 'ECE' },
  { value: 'EEE', label: 'EEE' },
  { value: 'MECH', label: 'Mechanical (MECH)' },
  { value: 'CIVIL', label: 'Civil (CIVIL)' },
  { value: 'CENTRAL', label: 'Central (All Branches)' },
];

export const normalizeDeptToken = (value = '') =>
  String(value).replace(/\s+/g, '').toLowerCase();

const CLUSTER_ALIASES = {
  CSE: ['cse', 'cse/it/ai&ml/ai&ds', 'cse/it/aiml/aids', 'cse/it/aiml&ds'],
  IT: ['it', 'cse/it/ai&ml/ai&ds', 'cse/it/aiml/aids', 'cse/it/aiml&ds'],
  AIML: ['aiml', 'ai&ml', 'aids', 'ai&ds', 'cse/it/ai&ml/ai&ds', 'cse/it/aiml/aids', 'cse/it/aiml&ds'],
  ECE: ['ece'],
  EEE: ['eee', '(eee)'],
  MECH: ['mech', 'mechanical'],
  CIVIL: ['civil'],
  CENTRAL: ['', 'central', 'all'],
};

export function matchesDepartmentFilter(eventDept = '', selectedDept = 'all', category = '') {
  if (!selectedDept || selectedDept === 'all') return true;
  if (selectedDept === 'CENTRAL') {
    return category === 'central' || normalizeDeptToken(eventDept) === '' || normalizeDeptToken(eventDept) === 'central';
  }
  const norm = normalizeDeptToken(eventDept);
  const aliases = CLUSTER_ALIASES[selectedDept] || [selectedDept.toLowerCase()];
  if (aliases.includes(norm)) return true;
  return norm.includes(selectedDept.toLowerCase());
}
