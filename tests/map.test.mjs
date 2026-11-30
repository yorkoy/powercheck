import { test, assert } from './harness.mjs';

async function readText(path) {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return readFile(new URL(`../${path}`, import.meta.url), 'utf8');
  }
  const res = await fetch(new URL(`../${path}`, import.meta.url));
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.text();
}

test('world map file is valid, small and credits its public-domain source', async () => {
  const text = await readText('data/world-map.json');
  assert.ok(text.length < 200 * 1024, `map is ${Math.round(text.length / 1024)} KB, keep it under 200 KB`);
  const map = JSON.parse(text);
  assert.includes(map.source, 'Natural Earth');
  assert.ok(/^[0-9a-f]{64}$/.test(map.sourceFile?.sha256 ?? ''), 'missing source file fingerprint');
  assert.ok(/^0 0 \d+ \d+$/.test(map.viewBox), `bad viewBox ${map.viewBox}`);
});

test('world map has one well-formed shape per country', async () => {
  const map = JSON.parse(await readText('data/world-map.json'));
  assert.ok(map.countries.length >= 150, `only ${map.countries.length} countries`);
  const codes = map.countries.map((c) => c.iso3);
  assert.equal(new Set(codes).size, codes.length, 'duplicate country codes');
  for (const c of map.countries) {
    assert.ok(/^[A-Z]{3}$/.test(c.iso3), `bad code ${c.iso3}`);
    assert.ok(/^M[\d.\sLMZ-]+$/.test(c.d), `bad shape for ${c.iso3}`);
  }
  for (const iso of ['MAR', 'FRA', 'NOR', 'XKX', 'USA', 'BRA', 'IDN', 'NGA']) assert.ok(codes.includes(iso), `${iso} missing from the map`);
});
