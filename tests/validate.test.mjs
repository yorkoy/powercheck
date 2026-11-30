import { test, assert } from './harness.mjs';
import { validateAll } from '../js/validate.js';

// A small, valid set of data files.
const good = () => ({
  sources: { sources: [
    { id: 'wgi', name: 'WGI', publisher: 'World Bank', license: 'CC BY 4.0', use: 'score', url: 'https://example.org', measures: { en: 'x', fr: 'x' } },
    { id: 'cpi', name: 'CPI', publisher: 'TI', license: 'CC BY-ND 4.0', use: 'display-only', url: 'https://example.org', measures: 'x' },
  ] },
  countries: { countries: [{ iso3: 'MAR' }] },
  positions: { scale: { min: 0, max: 10 }, positions: [{ id: 'police', power: 4, branch: 'public', name: { en: 'Police', fr: 'Policier' }, reach: { en: 'Anyone', fr: 'Tous' } }] },
  snapshots: [{ source: 'cpi', year: 2025, scale: { min: 0, max: 100, outOf: 182 }, checked: { verified: true, checkUrl: 'https://example.org', dataUrl: 'https://example.org/data.xlsx', file: { name: 'data.xlsx', bytes: 1234, sha256: 'a'.repeat(64) } }, values: [{ iso3: 'MAR', score: 39, rank: 91 }] }],
  local: [],
  safeReporting: { worldwide: [{ name: { en: 'TI', fr: 'TI' }, role: { en: 'x', fr: 'x' }, url: 'https://example.org', verified: true }] },
  locales: { en: { meta: { reviewed: true }, strings: { a: 'Hi {name}' } }, fr: { meta: { reviewed: true }, strings: { a: 'Salut {name}' } } },
});

test('valid data passes with no errors', () => {
  const { errors } = validateAll(good());
  assert.deepEqual(errors, []);
});

test('a score outside its scale is an error', () => {
  const d = good(); d.snapshots[0].values[0].score = 140;
  assert.includes(validateAll(d).errors.map((e) => e.msg).join(), 'outside 0-100');
});

test('a no-derivatives source can never be used in the score', () => {
  const d = good(); d.sources.sources[1].use = 'score';
  assert.includes(validateAll(d).errors.map((e) => e.msg).join(), 'forbids derivatives');
});

test('every snapshot records the fingerprint of the official file it came from', () => {
  const missing = good(); delete missing.snapshots[0].checked.file;
  assert.includes(validateAll(missing).errors.map((e) => e.msg).join(), 'fingerprint');
  const bad = good(); bad.snapshots[0].checked.file.sha256 = 'not-a-hash';
  assert.includes(validateAll(bad).errors.map((e) => e.msg).join(), 'fingerprint');
});

test('links must be https', () => {
  const d = good(); d.safeReporting.worldwide[0].url = 'http://example.org';
  assert.includes(validateAll(d).errors.map((e) => e.msg).join(), 'https');
});

test('position power must stay within 0–10 and have a known branch', () => {
  const d = good(); d.positions.positions[0].power = 11; d.positions.positions[0].branch = 'army';
  const msgs = validateAll(d).errors.map((e) => e.msg).join();
  assert.includes(msgs, 'power must be');
  assert.includes(msgs, 'branch must be');
});

test('translations must keep the same {placeholders}', () => {
  const d = good(); d.locales.fr.strings.a = 'Salut';
  assert.includes(validateAll(d).errors.map((e) => e.msg).join(), 'placeholders');
});

test('unconfirmed items are listed for a person to check, not treated as errors', () => {
  const d = good(); d.safeReporting.worldwide[0].verified = false;
  const { errors, toVerify } = validateAll(d);
  assert.deepEqual(errors, []);
  assert.equal(toVerify.length, 1);
});
