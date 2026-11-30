// Data checks. The same code runs in the browser (Verification page) and in
// the automatic GitHub check (tools/check-data.mjs), so both always agree.

const isHttps = (u) => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);
const isIso3 = (s) => typeof s === 'string' && /^[A-Z]{3}$/.test(s);
// Text in data files: a plain string, or { en, fr, ar } with English required.
const hasText = (v) => (typeof v === 'string' && v.trim() !== '') || (v && typeof v === 'object' && typeof v.en === 'string' && v.en.trim() !== '');
const enText = (v) => (typeof v === 'string' ? v : v?.en ?? '');

export function validateAll({ sources, countries, positions, snapshots, local, locales, safeReporting }) {
  const errors = [];
  const toVerify = [];
  const err = (file, msg) => errors.push({ file, msg });
  const missingLangs = new Map(); // lang -> count of data texts without that language
  const langs = Object.keys(locales ?? {}).filter((l) => l !== 'en');
  const checkText = (file, v, what) => {
    if (!hasText(v)) { err(file, `${what} is missing (English is required)`); return; }
    if (typeof v === 'object') for (const l of langs) if (!v[l]) missingLangs.set(l, (missingLangs.get(l) ?? 0) + 1);
  };

  // Sources
  const sourceIds = new Set();
  for (const s of sources?.sources ?? []) {
    if (!s.id) err('sources.json', 'A source is missing its id');
    if (sourceIds.has(s.id)) err('sources.json', `Duplicate source id "${s.id}"`);
    sourceIds.add(s.id);
    for (const k of ['name', 'publisher', 'license']) if (!s[k]) err('sources.json', `Source "${s.id}" is missing "${k}"`);
    checkText('sources.json', s.measures, `Source "${s.id}": "measures"`);
    if (!isHttps(s.url)) err('sources.json', `Source "${s.id}" needs an https link`);
    if (!['score', 'display-only'].includes(s.use)) err('sources.json', `Source "${s.id}": "use" must be "score" or "display-only"`);
    if (s.use === 'score' && /\bND\b|no deriv/i.test(s.license)) {
      err('sources.json', `Source "${s.id}" forbids derivatives, so it cannot be used in the score`);
    }
  }

  // Country details (the country list itself comes live from the World Bank)
  const isoSet = new Set();
  for (const c of countries?.countries ?? []) {
    if (!isIso3(c.iso3)) err('countries.json', `Bad country code "${c.iso3}"`);
    if (isoSet.has(c.iso3)) err('countries.json', `Duplicate country "${c.iso3}"`);
    isoSet.add(c.iso3);
    if (c.system) {
      for (const k of ['type', 'headOfState', 'executivePower']) checkText('countries.json', c.system[k], `${c.iso3}: system "${k}"`);
      if (!isHttps(c.system.source)) err('countries.json', `${c.iso3}: system info needs an https source`);
      if (c.system.verified !== true) toVerify.push({ file: 'countries.json', what: `${c.iso3}: system of government`, url: c.system.source });
    }
  }

  // Snapshots
  for (const snap of snapshots ?? []) {
    const file = `snapshots/${snap.source}-${snap.year}.json`;
    if (!sourceIds.has(snap.source)) err(file, `Unknown source "${snap.source}"`);
    if (!Number.isInteger(snap.year)) err(file, 'Missing year');
    const { min, max } = snap.scale ?? {};
    if (typeof min !== 'number' || typeof max !== 'number') err(file, 'Missing scale min/max');
    if (!isHttps(snap.checked?.checkUrl)) err(file, 'Missing a link where the numbers can be checked');
    // Fingerprint of the exact official file the numbers came from, so anyone can verify it.
    const f = snap.checked?.file;
    if (!isHttps(snap.checked?.dataUrl)) err(file, 'Missing the https address of the official data file (checked.dataUrl)');
    if (!f || !/^[0-9a-f]{64}$/.test(f.sha256 ?? '') || !Number.isInteger(f.bytes) || f.bytes <= 0 || !f.name) {
      err(file, 'Missing the official file\'s fingerprint (checked.file: name, bytes, sha256); re-run tools/import-snapshots.ps1');
    }
    if (snap.checked?.verified !== true) toVerify.push({ file, what: `All ${String(snap.source).toUpperCase()} ${snap.year} scores`, url: snap.checked?.checkUrl, how: snap.checked?.how });
    const seen = new Set();
    for (const v of snap.values ?? []) {
      if (!isIso3(v.iso3)) err(file, `Bad country code "${v.iso3}"`);
      if (seen.has(v.iso3)) err(file, `Duplicate value for ${v.iso3}`);
      seen.add(v.iso3);
      if (typeof v.score !== 'number' || v.score < min || v.score > max) err(file, `${v.iso3}: score ${v.score} is outside ${min}-${max}`);
      if (v.rank != null && (!Number.isInteger(v.rank) || v.rank < 1 || v.rank > (snap.scale?.outOf ?? Infinity))) err(file, `${v.iso3}: bad rank ${v.rank}`);
      if (v.url && !isHttps(v.url)) err(file, `${v.iso3}: link must be https`);
    }
  }

  // Positions
  const pmin = positions?.scale?.min ?? 0, pmax = positions?.scale?.max ?? 10;
  for (const p of positions?.positions ?? []) {
    if (!p.id) err('positions.json', 'A position is missing its id');
    checkText('positions.json', p.name, `Position "${p.id}": name`);
    checkText('positions.json', p.reach, `Position "${p.id}": reach`);
    if (typeof p.power !== 'number' || p.power < pmin || p.power > pmax) err('positions.json', `"${p.id}": power must be ${pmin}-${pmax}`);
    if (!['executive', 'public', 'overall'].includes(p.branch)) err('positions.json', `"${p.id}": branch must be executive, public or overall`);
  }

  // Safe-reporting channels: every one must be checked before it's shown.
  const checkChannels = (file, list) => {
    for (const a of list ?? []) {
      checkText(file, a.name, 'A reporting channel name');
      checkText(file, a.role, `"${enText(a.name)}": description`);
      if (!isHttps(a.url)) err(file, `"${enText(a.name)}" needs an https link`);
      if (a.verified !== true) toVerify.push({ file, what: `Reporting channel: ${enText(a.name)}`, url: a.url });
    }
  };
  checkChannels('safe-reporting.json', safeReporting?.worldwide);

  // Local details
  for (const l of local ?? []) {
    const file = `local/${l.iso3}.json`;
    if (!isIso3(l.iso3)) err(file, `Bad country code "${l.iso3}"`);
    for (const a of l.accountability ?? []) {
      checkText(file, a.name, 'An accountability body name');
      if (!isHttps(a.url)) err(file, `"${enText(a.name)}" needs an https link`);
      if (a.verified !== true) toVerify.push({ file, what: enText(a.name), url: a.url });
    }
    checkChannels(file, l.reportChannels);
    for (const c of l.communes ?? []) {
      const cname = enText(c.name);
      for (const x of c.context ?? []) {
        if (!isHttps(x.url)) err(file, `${cname}: "${enText(x.label)}" needs an https source`);
        if (x.verified !== true) toVerify.push({ file, what: `${cname}: ${enText(x.label)}`, url: x.url });
      }
      for (const f of c.officialFindings ?? []) {
        if (!isHttps(f.reportUrl)) err(file, `${cname}: each finding needs a link to the official report`);
        if (!hasText(f.quote) || !f.year) err(file, `${cname}: each finding needs the quoted finding and its year`);
      }
      for (const p of c.places ?? []) {
        (p.powerChain ?? []).forEach((step) => checkText(file, step, `${cname}: a power chain step`));
        if (p.verified !== true) toVerify.push({ file, what: `${cname}: power chain for ${enText(p.type)}` });
      }
    }
  }

  // Interface translations: every key must exist in English; other languages
  // may lag behind (English is shown instead), which is listed for review.
  if (locales?.en) {
    const enKeys = new Set(Object.keys(locales.en.strings ?? {}));
    for (const [code, loc] of Object.entries(locales)) {
      if (code === 'en') continue;
      const keys = new Set(Object.keys(loc.strings ?? {}));
      for (const k of keys) if (!enKeys.has(k)) err(`locales/${code}.json`, `Key "${k}" doesn't exist in English`);
      const missing = [...enKeys].filter((k) => !keys.has(k));
      if (missing.length) toVerify.push({ file: `locales/${code}.json`, what: `${missing.length} interface text(s) not yet translated into ${loc.meta?.language ?? code}` });
      if (loc.meta?.reviewed !== true) toVerify.push({ file: `locales/${code}.json`, what: `${loc.meta?.language ?? code} translation needs review by a native speaker` });
      for (const [k, v] of Object.entries(loc.strings ?? {})) {
        const want = (locales.en.strings[k]?.match(/\{\w+\}/g) ?? []).sort().join();
        const got = (v.match(/\{\w+\}/g) ?? []).sort().join();
        if (enKeys.has(k) && want !== got) err(`locales/${code}.json`, `"${k}" must keep the placeholders ${want || '(none)'}`);
      }
    }
  }
  for (const [code, n] of missingLangs) {
    toVerify.push({ file: 'data/*.json', what: `${n} data text(s) not yet translated into ${locales[code]?.meta?.language ?? code}` });
  }

  return { errors, toVerify };
}
