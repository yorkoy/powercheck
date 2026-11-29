// PowerCheck report relay: a tiny Cloudflare Worker (free plan) that receives
// reports from the site's form and posts them as public GitHub issues.
// Reporters need no account. Nothing is stored here, and IP addresses are never
// written anywhere (they are only used, if the optional binding is configured, for rate limiting).
//
// Settings (see worker/README.md):
//   GITHUB_TOKEN    secret: fine-grained token with "Issues: write" on the one repository
//   GITHUB_REPO     e.g. "your-pseudonym/powercheck"
//   ALLOWED_ORIGIN  the site's address, e.g. "https://your-pseudonym.github.io" (comma-separate several)
//   REPORT_LIMITER  optional rate-limit binding
//   MAX_PER_HOUR    optional, default 10: site reports accepted per hour, for everyone together
//   MAX_PER_DAY     optional, default 50: site reports accepted per day, for everyone together

const MARKER = 'Submitted anonymously through the site';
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
    const page = clean(r.page, 200, true);
    const link = clean(r.link, 500, true);
    if (message.length < 15) return reply(400, { error: 'Message too short' });
    if (link && !/^https?:\/\/\S+$/.test(link)) return reply(400, { error: 'Invalid link' });

    // Flood protection: cap how many site reports reach GitHub per hour and per day,
    // counted from GitHub itself, so nothing about anyone is stored here.
    const caps = await overCap(env);
    if (caps) return reply(429, { error: 'Too many reports right now. Try again later.' });

    const title = `[${TYPES[type]}] ${page || firstWords(message, 60)}`.slice(0, 120);
    const body = [
      `> ${MARKER}'s report form. Not yet reviewed.`,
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
    recent.push(Date.now());
    const issue = await res.json();
    return reply(201, { ok: true, url: issue.html_url });
  },
};

// Reports accepted by this running copy of the relay in the last hour (timestamps only,
// nothing about the sender). GitHub's search takes a little while to see new issues, so
// this stops a fast burst from slipping past the cap before search catches up.
const recent = [];

// True when the hourly or daily cap of site reports is reached. If GitHub's search
// fails (including when someone floods it to hit GitHub's rate limit), the relay
// refuses rather than accepting unchecked: reports aren't urgent, floods are harmful.
async function overCap(env) {
  const perHour = Number(env.MAX_PER_HOUR) || 10;
  const perDay = Number(env.MAX_PER_DAY) || 50;
  const now = Date.now();
  while (recent.length && recent[0] < now - 3600 * 1000) recent.shift();
  if (recent.length >= perHour) return true;
  const dayAgo = new Date(now - 24 * 3600 * 1000).toISOString().slice(0, 19) + 'Z';
  const hourAgo = now - 3600 * 1000;
  const q = `repo:${env.GITHUB_REPO} is:issue in:body "${MARKER}" created:>=${dayAgo}`;
  try {
    const res = await fetch(`https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=100`, {
      headers: {
        'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'powercheck-report-relay',
      },
    });
    if (!res.ok) return true;
    const data = await res.json();
    const lastDay = data.total_count ?? 0;
    const lastHour = (data.items ?? []).filter((i) => Date.parse(i.created_at) >= hourAgo).length;
    return Math.max(lastHour, recent.length) >= perHour || lastDay >= perDay;
  } catch {
    return true;
  }
}

// Trim, cut to length, remove things that could identify the reporter or ping people.
// singleLine: fields shown on one line (page, link) can't contain line breaks,
// so they can't add fake lines like "**Type:** Approved" outside the quoted report.
function clean(v, max, singleLine = false) {
  if (typeof v !== 'string') return '';
  if (singleLine) v = v.replace(/[\r\n\u2028\u2029]+/g, ' ');
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    // Invisible direction controls can disguise text (e.g. make "exe.png" look like "gnp.exe").
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email removed]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, (m) => (m.replace(/\D/g, '').length >= 8 ? '[number removed]' : m))
    .replace(/@(?=\w)/g, '@​')
    // Stop "#123" or "owner/repo#123" from linking to (and leaving notices on) other issues.
    .replace(/#(?=\d)/g, '#​')
    .trim()
    .slice(0, max);
}

function firstWords(s, n) {
  const one = s.replace(/\s+/g, ' ');
  return one.length <= n ? one : `${one.slice(0, n).replace(/\s\S*$/, '')}…`;
}
