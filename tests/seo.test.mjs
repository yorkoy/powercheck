import { test, assert } from './harness.mjs';

// Reads a project file in Node (CI) or through the local server (browser).
async function readFile(path) {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { readFile: rf } = await import('node:fs/promises');
    return rf(new URL(`../${path}`, import.meta.url), 'utf8');
  }
  const res = await fetch(new URL(`../${path}`, import.meta.url));
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.text();
}

const meta = (html, attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];

test('page has a descriptive title, description and canonical URL', async () => {
  const html = await readFile('index.html');
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  assert.ok(title.length >= 30 && title.length <= 70, `title length ${title.length}`);
  const desc = meta(html, 'name', 'description') ?? '';
  assert.ok(desc.length >= 70 && desc.length <= 170, `description length ${desc.length}`);
  assert.includes(html, '<link rel="canonical" href="https://yorkoy.github.io/powercheck/">');
});

test('link previews: Open Graph and Twitter tags with an absolute image URL', async () => {
  const html = await readFile('index.html');
  for (const p of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) assert.ok(meta(html, 'property', p), `missing ${p}`);
  assert.ok(/^https:\/\//.test(meta(html, 'property', 'og:image')), 'og:image must be an absolute https URL');
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
});

test('structured data parses and describes the dataset and its licence', async () => {
  const html = await readFile('index.html');
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(json, 'no JSON-LD block');
  const graph = JSON.parse(json)['@graph'];
  const types = graph.map((n) => n['@type']);
  for (const t of ['Organization', 'WebSite', 'Dataset']) assert.ok(types.includes(t), `missing ${t}`);
  const dataset = graph.find((n) => n['@type'] === 'Dataset');
  assert.equal(dataset.license, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.ok(dataset.description.length >= 50, 'Dataset description too short for search engines');
  assert.ok(!JSON.stringify(graph).match(/"@type":\s*"Person"/), 'structured data must not name a person (anonymity)');
});

test('crawlers that do not run JavaScript still get a real summary', async () => {
  const html = await readFile('index.html');
  const mainHtml = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';
  const words = mainHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 80, `only ${words} words in the static page`);
  assert.includes(mainHtml, '<h1>');
});

test('the preview image and llms.txt exist', async () => {
  await readFile('llms.txt');
  if (typeof process !== 'undefined' && process.versions?.node) {
    const { stat } = await import('node:fs/promises');
    assert.ok((await stat(new URL('../docs/og-image.png', import.meta.url))).size > 10000, 'og-image.png missing or empty');
  } else {
    const res = await fetch(new URL('../docs/og-image.png', import.meta.url));
    assert.ok(res.ok, 'og-image.png missing');
  }
});
