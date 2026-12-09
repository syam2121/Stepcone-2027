import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  SIGNUP_BRANCHES,
  EVENT_DEPARTMENT_OPTIONS,
  matchesDepartmentFilter,
} from '../src/departments.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('departments: SIGNUP_BRANCHES and EVENT_DEPARTMENT_OPTIONS are complete and consistent', () => {
  const branchValues = SIGNUP_BRANCHES.map((b) => b.value);
  for (const required of ['CSE', 'IT', 'AIML', 'ECE', 'EEE', 'MECH', 'CIVIL']) {
    assert.ok(branchValues.includes(required), `Missing signup branch ${required}`);
  }
  const eventDeptValues = EVENT_DEPARTMENT_OPTIONS.map((d) => d.value);
  for (const required of ['all', 'CSE', 'IT', 'AIML', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CENTRAL']) {
    assert.ok(eventDeptValues.includes(required), `Missing event filter ${required}`);
  }
});

test('departments: matchesDepartmentFilter handles aliases and clusters', () => {
  assert.equal(matchesDepartmentFilter('ECE', 'all', 'frontline'), true);
  assert.equal(matchesDepartmentFilter('CSE/IT/AI&ML/AI&DS', 'CSE', 'frontline'), true);
  assert.equal(matchesDepartmentFilter('CSE/IT/AI&ML/AI&DS', 'AIML', 'frontline'), true);
  assert.equal(matchesDepartmentFilter('ECE', 'CSE', 'frontline'), false);
  assert.equal(matchesDepartmentFilter('mech', 'MECH', 'signature'), true);
  assert.equal(matchesDepartmentFilter('', 'CENTRAL', 'central'), true);
});

test('assets: JSON datasets parse cleanly and contain expected sections', () => {
  const events = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/Assets/events.json'), 'utf8'));
  assert.ok(Array.isArray(events.events) && events.events.length >= 5);

  const aboutTeam = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/Assets/aboutTeam.json'), 'utf8'));
  assert.ok(Array.isArray(aboutTeam.facultyConvenors));
  assert.ok(Array.isArray(aboutTeam.facultyRepresentatives));
  assert.ok(Array.isArray(aboutTeam.studentRepresentatives));

  const siteConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/Assets/siteConfig.json'), 'utf8'));
  assert.match(siteConfig.theme.primary, /^#[0-9a-f]{6}$/i);
  assert.equal(typeof siteConfig.registrationControls.generalRegistrationOpen, 'boolean');
  assert.equal(typeof siteConfig.registrationPopup.enabled, 'boolean');
});

test('admin sync: admin_app/www and public/admin-control are byte-for-byte identical', () => {
  const srcDir = path.join(ROOT, 'admin_app/www');
  const dstDir = path.join(ROOT, 'public/admin-control');
  const files = fs.readdirSync(srcDir);
  assert.ok(files.length >= 9);
  for (const file of files) {
    const h1 = crypto.createHash('sha256').update(fs.readFileSync(path.join(srcDir, file))).digest('hex');
    const h2 = crypto.createHash('sha256').update(fs.readFileSync(path.join(dstDir, file))).digest('hex');
    assert.equal(h1, h2, `Drift detected in admin-control/${file}`);
  }
});

test('CSS: no legacy unloaded font families remain in src/**/*.css', () => {
  const srcRoot = path.join(ROOT, 'src');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : (full.endsWith('.css') ? [full] : []);
  });
  for (const cssFile of walk(srcRoot)) {
    const text = fs.readFileSync(cssFile, 'utf8');
    assert.equal(/(Mulish|Rajdhani|Times New Roman|Plus Jakarta Sans)/.test(text), false, `Legacy font found in ${cssFile}`);
  }
});
