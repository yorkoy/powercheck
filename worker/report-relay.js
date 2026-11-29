// PowerCheck report relay: a tiny Cloudflare Worker (free plan) that receives
// reports from the site's form and posts them as public GitHub issues.
// Reporters need no account. Nothing is stored here, and IP addresses are never
// written anywhere (they are only used, if configured, for rate limiting).
//
// Settings (see worker/README.md):
//   GITHUB_TOKEN    secret: fine-grained token with "Issues: write" on the one repository
//   GITHUB_REPO     e.g. "your-pseudonym/powercheck"
//   ALLOWED_ORIGIN  the site's address, e.g. "https://your-pseudonym.github.io" (comma-separate several)
//   REPORT_LIMITER  optional rate-limit binding

const TYPES = {
  error: 'Mistake on the site',
  data: 'Missing number or country',
  source: 'Source to add',
  confirm: 'Item checked',
  translation: 'Translation',
  other: 'Other',
};
const LANGS = new Set(['en', 'fr', 'ar']);
const MAX_BODY = 10_000;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' }
      : {};
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors } });

    if (request.method === 'OPTIONS') return new Response(null, { status: allowed.includes(origin) ? 204 : 403, headers: cors });
    if (request.method !== 'POST') return reply(405, { error: 'Method not allowed' });
    if (!allowed.includes(origin)) return reply(403, { error: 'Origin not allowed' });

    if (env.REPORT_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.REPORT_LIMITER.limit({ key: ip });
      if (!success) return reply(429, { error: 'Too many reports. Try again later.' });
    }

    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'Report too long' });
    let r;
    try { r = JSON.parse(text); } catch { return reply(400, { error: 'Invalid report' }); }

    // Honeypot: real people never fill this hidden field. Pretend success so bots don't adapt.
    if (r.website) return reply(200, { ok: true });

    const type = Object.hasOwn(TYPES, r.type) ? r.type : 'other';
    const lang = LANGS.has(r.lang) ? r.lang : 'en';
    const message = clean(r.message, 4000);
    const page = clean(r.page, 200);
    const link = clean(r.link, 500);
    if (message.length < 15) return reply(400, { error: 'Message too short' });
    if (link && !/^https?:\/\/\S+$/.test(link)) return reply(400, { error: 'Invalid link' });

    const title = `[${TYPES[type]}] ${page || firstWords(message, 60)}`.slice(0, 120);
    const body = [
      '> Submitted anonymously through the site\'s report form. Not yet reviewed.',
      '',
      `**Type:** ${TYPES[type]}`,
      page ? `**Page or country:** ${page}` : null,
      link ? `**Source given:** ${link}` : null,
      `**Language:** ${lang}`,
      '',
      '**Report:**',
      '',
      message.split('\n').map((l) => `> ${l}`).join('\n'),
    ].filter((x) => x !== null).join('\n');

    const createIssue = (labels) => fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/issues`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'powercheck-report-relay',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(labels ? { title, body, labels } : { title, body }),
    });
    let res = await createIssue(['from-site', `type:${type}`]);
    // If the labels can't be applied (for example, they don't exist yet), file it without them.
    if (res.status === 422 || res.status === 403) res = await createIssue(null);
    if (!res.ok) return reply(502, { error: 'Could not file the report right now' });
    const issue = await res.json();
    return reply(201, { ok: true, url: issue.html_url });
  },
};

// Trim, cut to length, remove things that could identify the reporter or ping people.
function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email removed]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, (m) => (m.replace(/\D/g, '').length >= 8 ? '[number removed]' : m))
    .replace(/@(?=\w)/g, '@​')
    .trim()
    .slice(0, max);
}

function firstWords(s, n) {
  const one = s.replace(/\s+/g, ' ');
  return one.length <= n ? one : `${one.slice(0, n).replace(/\s\S*$/, '')}…`;
}
