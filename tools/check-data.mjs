// Runs the same data checks as the site's Verification page, from the command line.
// Used by the GitHub check on every pull request and once a week.
// Usage: node tools/check-data.mjs
import { readFile } from 'node:fs/promises';
import { validateAll } from '../js/validate.js';

const read = async (p) => JSON.parse(await readFile(new URL(`../${p}`, import.meta.url), 'utf8'));

const index = await read('data/index.json');
const repo = {
  sources: await read(index.sources),
  countries: await read(index.countries),
  positions: await read(index.positions),
  safeReporting: await read(index.safeReporting),
  snapshots: await Promise.all(index.snapshots.map(read)),
  local: await Promise.all(index.local.map(read)),
  locales: Object.fromEntries(await Promise.all(index.locales.map(async (p) => [p.match(/(\w+)\.json$/)[1], await read(p)]))),
};

const { errors, toVerify } = validateAll(repo);
console.log(`Items waiting for a person to confirm: ${toVerify.length}`);
for (const t of toVerify) console.log(`  - ${t.what} (${t.file})`);

if (errors.length) {
  console.error(`\n${errors.length} problem(s) found:`);
  for (const e of errors) console.error(`  ✗ ${e.file}: ${e.msg}`);
  process.exit(1);
}
console.log('\nAll data checks passed.');
