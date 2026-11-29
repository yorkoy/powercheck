// A tiny test runner with no dependencies. It works the same in Node (CI: `node tests/run.mjs`)
// and in a browser (tests/run.html), so tests can run even without Node installed.

const tests = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

const show = (v) => JSON.stringify(v);

export const assert = {
  equal(actual, expected, msg = '') {
    if (actual !== expected) throw new Error(`${msg} expected ${show(expected)}, got ${show(actual)}`.trim());
  },
  near(actual, expected, tolerance = 1e-6, msg = '') {
    if (typeof actual !== 'number' || Math.abs(actual - expected) > tolerance) throw new Error(`${msg} expected ≈${expected}, got ${show(actual)}`.trim());
  },
  ok(value, msg = 'expected a true value') {
    if (!value) throw new Error(msg);
  },
  deepEqual(actual, expected, msg = '') {
    if (show(actual) !== show(expected)) throw new Error(`${msg} expected ${show(expected)}, got ${show(actual)}`.trim());
  },
  includes(text, part, msg = '') {
    if (!String(text).includes(part)) throw new Error(`${msg} expected ${show(text)} to include ${show(part)}`.trim());
  },
};

// Runs every registered test, logs results, returns the number of failures.
export async function run(log = console.log) {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      log(`  ✓ ${name}`);
    } catch (e) {
      failed++;
      log(`  ✗ ${name}\n      ${e.message}`);
    }
  }
  log(`\n${tests.length - failed} of ${tests.length} tests passed`);
  tests.length = 0;
  return failed;
}
