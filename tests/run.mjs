// Runs all tests. In CI: `node tests/run.mjs` (exit code 1 if any test fails).
// In a browser: open tests/run.html through the local server.
import { run } from './harness.mjs';

export const files = ['./score.test.mjs', './validate.test.mjs', './search.test.mjs', './relay.test.mjs', './seo.test.mjs', './map.test.mjs'];

export async function runAll(log = console.log) {
  let failed = 0;
  for (const f of files) {
    log(`\n${f.replace('./', '')}`);
    await import(f);
    failed += await run(log);
  }
  return failed;
}

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const failed = await runAll();
  console.log(failed ? `\n${failed} test(s) failed` : '\nAll tests passed');
  process.exit(failed ? 1 : 0);
}
