import { test, assert } from './harness.mjs';

// The relay is tested against a fake GitHub: nothing is ever posted.
const env = { GITHUB_REPO: 'yorkoy/powercheck', GITHUB_TOKEN: 'test', ALLOWED_ORIGIN: 'https://yorkoy.github.io' };
let n = 0;
const freshRelay = async () => (await import(`../worker/report-relay.js?test=${n++}`)).default;

function fakeGitHub({ search = { total_count: 0, items: [] } } = {}) {
  const posted = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('/search/issues')) {
      if (search === 'rate-limited') return new Response('{}', { status: 403 });
      if (search === 'down') throw new Error('network');
      return new Response(JSON.stringify(search), { status: 200 });
    }
    posted.push(JSON.parse(opts.body));
    return new Response(JSON.stringify({ html_url: 'https://github.com/yorkoy/powercheck/issues/1' }), { status: 201 });
  };
  return { posted, restore: () => { globalThis.fetch = realFetch; } };
}

const send = (relay, report, origin = 'https://yorkoy.github.io', method = 'POST') =>
  relay.fetch({ method, headers: new Map([['Origin', origin]]), text: async () => (typeof report === 'string' ? report : JSON.stringify(report)) }, env);

const ok = { type: 'error', page: 'Morocco', message: 'This is a real report about a number on the site.' };

test('a normal report is posted as an issue', async () => {
  const gh = fakeGitHub(); try {
    const r = await send(await freshRelay(), ok);
    assert.equal(r.status, 201);
    assert.equal(gh.posted.length, 1);
    assert.includes(gh.posted[0].title, 'Morocco');
  } finally { gh.restore(); }
});

test('other websites, wrong methods and bad input are refused', async () => {
  const gh = fakeGitHub(); try {
    const relay = await freshRelay();
    assert.equal((await send(relay, ok, 'https://evil.example')).status, 403);
    assert.equal((await send(relay, ok, 'https://yorkoy.github.io', 'GET')).status, 405);
    assert.equal((await send(relay, 'not json')).status, 400);
    assert.equal((await send(relay, { message: 'short' })).status, 400);
    assert.equal((await send(relay, { ...ok, link: 'javascript:alert(1)' })).status, 400);
    assert.equal((await send(relay, { message: 'x'.repeat(11000) })).status, 413);
    assert.equal(gh.posted.length, 0);
  } finally { gh.restore(); }
});

test('bots filling the hidden field get a fake success and nothing is posted', async () => {
  const gh = fakeGitHub(); try {
    const r = await send(await freshRelay(), { ...ok, website: 'spam' });
    assert.equal(r.status, 200);
    assert.equal(gh.posted.length, 0);
  } finally { gh.restore(); }
});

test('the hourly and daily caps stop floods', async () => {
  const now = Date.now();
  const items = (k, minsAgo) => Array.from({ length: k }, () => ({ created_at: new Date(now - minsAgo * 60000).toISOString() }));
  for (const [search, expected] of [[{ total_count: 10, items: items(10, 5) }, 429], [{ total_count: 50, items: items(50, 300) }, 429], [{ total_count: 12, items: items(12, 180) }, 201]]) {
    const gh = fakeGitHub({ search }); try {
      assert.equal((await send(await freshRelay(), ok)).status, expected);
    } finally { gh.restore(); }
  }
});

test('if reports can\'t be counted, the relay refuses instead of posting unchecked', async () => {
  for (const search of ['rate-limited', 'down']) {
    const gh = fakeGitHub({ search }); try {
      assert.equal((await send(await freshRelay(), ok)).status, 429);
      assert.equal(gh.posted.length, 0);
    } finally { gh.restore(); }
  }
});

test('a fast burst can\'t slip past the hourly cap before search catches up', async () => {
  const gh = fakeGitHub(); try {
    const relay = await freshRelay();
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await send(relay, ok)).status);
    assert.equal(gh.posted.length, 10);
    assert.deepEqual(statuses.slice(10), [429, 429]);
  } finally { gh.restore(); }
});

test('personal details, mentions, cross-references and hidden characters are neutralised', async () => {
  const gh = fakeGitHub(); try {
    await send(await freshRelay(), { ...ok, message: 'Mail me@x.com or +212 612 345 678, @someone, other/repo#4, \u202Egnp.exe\u202C' });
    const body = gh.posted[0].body;
    assert.includes(body, '[email removed]');
    assert.includes(body, '[number removed]');
    assert.ok(!body.includes('@someone') && !body.includes('repo#4'), 'mentions/references not neutralised');
    assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(body), 'direction controls not removed');
  } finally { gh.restore(); }
});

test('line breaks in one-line fields can\'t inject fake lines', async () => {
  const gh = fakeGitHub(); try {
    await send(await freshRelay(), { ...ok, page: 'Morocco\n**Type:** Approved by maintainers' });
    const { title, body } = gh.posted[0];
    assert.ok(!title.includes('\n'), 'title contains a line break');
    assert.ok(!body.split('\n').some((l) => l.startsWith('**Type:** Approved')), 'fake line injected');
  } finally { gh.restore(); }
});
