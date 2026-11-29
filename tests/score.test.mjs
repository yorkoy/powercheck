import { test, assert } from './harness.mjs';
import { toRisk, vdemToRisk, level, scoreCountry, agreement, uncheckedPower, powerLevel, branchCorruption, marginOfError, METHOD_VERSION } from '../js/score.js';

test('method version is set', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(METHOD_VERSION), `bad version ${METHOD_VERSION}`);
});

test('WGI estimate converts to risk: 0 is the world average (50)', () => {
  assert.near(toRisk(0), 50);
  assert.near(toRisk(2.5), 0);
  assert.near(toRisk(-2.5), 100);
  assert.near(toRisk(-0.5027918), 60.05584, 1e-4);
});

test('risk is clamped to 0–100', () => {
  assert.equal(toRisk(3), 0);
  assert.equal(toRisk(-3), 100);
  assert.equal(vdemToRisk(1.2), 100);
  assert.equal(vdemToRisk(-0.1), 0);
});

test('V-Dem index converts to risk by ×100', () => {
  assert.near(vdemToRisk(0.671), 67.1);
});

test('level thresholds: below 30 low, 30–50 moderate, 50–65 high, 65+ very high', () => {
  assert.equal(level(29.99).id, 'low');
  assert.equal(level(30).id, 'moderate');
  assert.equal(level(49.99).id, 'moderate');
  assert.equal(level(50).id, 'high');
  assert.equal(level(64.99).id, 'high');
  assert.equal(level(65).id, 'veryHigh');
  assert.equal(level(null).id, 'unknown');
  assert.equal(level(NaN).id, 'unknown');
});

test('margin of error uses the 90% range (1.645 × standard error)', () => {
  assert.near(marginOfError(0.1651116), 5.4322, 1e-3);
});

const morocco = {
  wgi: { GOV_WGI_CC: { est: -0.5027918, se: 0.165, year: 2025 }, GOV_WGI_RL: { est: -0.3409583, se: 0.155, year: 2025 }, GOV_WGI_VA: { est: -0.6919971, se: 0.144, year: 2025 } },
  vdem: { overall: 0.671, executive: 0.616, public: 0.707, year: 2025 },
};

test('Morocco example: abuse = average of World Bank and V-Dem, overall ≈ 61.4 (High)', () => {
  const s = scoreCountry(morocco.wgi, morocco.vdem);
  assert.near(s.factors[0].risk, (60.05584 + 67.1) / 2, 1e-3);
  assert.equal(s.factors[0].sources, 2);
  assert.equal(s.factors[0].agreement, 'agree');
  // (63.578 abuse + 56.819 checks + 63.840 hidden) / 3
  assert.near(s.overall, 61.412, 0.001);
  assert.equal(s.level.id, 'high');
});

test('without V-Dem, the score uses World Bank data only', () => {
  const s = scoreCountry(morocco.wgi, undefined);
  assert.equal(s.factors[0].sources, 1);
  assert.near(s.factors[0].risk, 60.05584, 1e-4);
  assert.ok(s.factors[0].margin > 0, 'single-source factor should show a margin of error');
});

test('overall needs at least 2 of 3 factors, otherwise Unknown', () => {
  const one = scoreCountry({ GOV_WGI_CC: { est: 0, year: 2025 } }, undefined);
  assert.equal(one.overall, null);
  assert.equal(one.level.id, 'unknown');
  const none = scoreCountry(undefined, undefined);
  assert.equal(none.level.id, 'unknown');
});

test('agreement between sources', () => {
  assert.equal(agreement(60, 67), 'agree');
  assert.equal(agreement(57.6, 42.3), 'partly');
  assert.equal(agreement(60.3, 79.5), 'disagree');
  assert.equal(agreement(60, null), null);
});

test('unchecked power = position power × branch corruption', () => {
  assert.near(uncheckedPower(4, 0.707), 2.828);
  assert.equal(uncheckedPower(4, null), null);
  assert.equal(powerLevel(2.8).id, 'moderate');
  assert.equal(powerLevel(6.2).id, 'high');
  assert.equal(powerLevel(null).id, 'unknown');
});

test('branch corruption falls back: branch → overall → country risk', () => {
  assert.deepEqual(branchCorruption('public', morocco.vdem, 61), { value: 0.707, from: 'public' });
  assert.deepEqual(branchCorruption('judicial', morocco.vdem, 61), { value: 0.671, from: 'overall' });
  assert.deepEqual(branchCorruption('public', undefined, 61), { value: 0.61, from: 'country' });
  assert.deepEqual(branchCorruption('public', undefined, null), { value: null, from: null });
});
