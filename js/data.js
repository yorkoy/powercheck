// Loads the site's data: static JSON files from this repository, plus live
// World Bank data straight from the official API. Nothing is stored.
import { FACTORS } from './score.js';

const WB_API = 'https://api.worldbank.org/v2';

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

let cache = null;

export async function loadRepoData() {
  if (cache) return cache;
  const index = await getJson('data/index.json');
  const [sources, countries, positions, snapshots, local, safeReporting] = await Promise.all([
    getJson(index.sources),
    getJson(index.countries),
    getJson(index.positions),
    Promise.all(index.snapshots.map(getJson)),
    Promise.all(index.local.map(getJson)),
    getJson(index.safeReporting),
  ]);
  cache = { index, sources, countries, positions, snapshots, local, safeReporting };
  return cache;
}

// Compact world map (built by tools/build-map.mjs from Natural Earth, public domain).
let worldMap = null;
export function loadWorldMap() {
  worldMap ??= getJson('data/world-map.json').catch((e) => { worldMap = null; throw e; });
  return worldMap;
}

// All locale files, for the Verification page and the data check.
export async function loadAllLocales(index) {
  const entries = await Promise.all(index.locales.map(async (p) => [p.match(/(\w+)\.json$/)[1], await getJson(p)]));
  return Object.fromEntries(entries);
}

// Every country and territory the World Bank covers (regional aggregates removed).
// Returns [{ iso3, iso2, name, region: { id, name } }]
let countryList = null;
export function loadCountryList() {
  countryList ??= getJson(`${WB_API}/country?format=json&per_page=400`).then((json) => {
    if (!Array.isArray(json?.[1])) throw new Error('Unexpected World Bank response');
    return json[1]
      // Keep real countries only, and only well-formed codes (defence in depth for anything built from them).
      .filter((c) => c.region?.id && c.region.id !== 'NA' && /^[A-Z]{3}$/.test(c.id) && /^[A-Z]{3}$/.test(c.region.id))
      .map((c) => ({ iso3: c.id, iso2: c.iso2Code, name: c.name, region: { id: c.region.id, name: c.region.value.trim() } }));
  }).catch((e) => { countryList = null; throw e; });
  return countryList;
}

// Latest WGI estimate + standard error for each factor, for every country, in one request.
// Returns { data: { ISO3: { GOV_WGI_CC: { est, se, year }, ... } }, url }
let latest = null;
export function loadWgiLatest() {
  latest ??= (async () => {
    const ids = FACTORS.flatMap((f) => [`${f.indicator}.EST`, `${f.indicator}.SE`]).join(';');
    const url = `${WB_API}/country/all/indicator/${ids}?source=3&format=json&mrnev=1&per_page=5000`;
    const json = await getJson(url);
    if (!Array.isArray(json) || !Array.isArray(json[1])) throw new Error('Unexpected World Bank response');
    const out = {};
    for (const row of json[1]) {
      if (row.value == null || !/^[A-Z]{3}$/.test(row.countryiso3code ?? '')) continue;
      const [base, kind] = splitId(row.indicator.id);
      // Sanity check: ignore impossible values instead of showing them (WGI estimates stay within about ±2.5).
      if (kind === 'EST' && !(Math.abs(row.value) <= 3.5)) { console.warn('Ignored out-of-range WGI value', row); continue; }
      if (kind === 'SE' && !(row.value >= 0 && row.value <= 1)) { console.warn('Ignored out-of-range WGI error', row); continue; }
      const c = (out[row.countryiso3code] ??= {});
      const d = (c[base] ??= {});
      if (kind === 'EST') { d.est = row.value; d.year = Number(row.date); }
      if (kind === 'SE') d.se = row.value;
    }
    return { data: out, url };
  })().catch((e) => { latest = null; throw e; });
  return latest;
}

// V-Dem corruption indices (0 = clean, 1 = highly corrupt), latest year, loaded
// live from Our World in Data, which republishes V-Dem unchanged.
export const VDEM_INDICATORS = {
  overall: 'political-corruption-index',
  executive: 'executive-corruption-index',
  public: 'public-sector-corruption-index',
};
const OWID = 'https://ourworldindata.org/grapher';
const OWID_ALIASES = { OWID_KOS: 'XKX' }; // Kosovo
export const vdemCsvUrl = (slug) => `${OWID}/${slug}.csv?csvType=filtered&time=latest`;
export const vdemChartUrl = (slug, iso3) => `${OWID}/${slug}?tab=table&country=~${iso3 === 'XKX' ? 'OWID_KOS' : iso3}`;

// Returns { data: { ISO3: { overall, executive, public, year } }, urls: { overall, ... } }
let vdem = null;
export function loadVdemLatest() {
  vdem ??= (async () => {
    const data = {}, urls = {};
    await Promise.all(Object.entries(VDEM_INDICATORS).map(async ([key, slug]) => {
      urls[key] = vdemCsvUrl(slug);
      const res = await fetch(urls[key]);
      if (!res.ok) throw new Error(`${urls[key]} returned ${res.status}`);
      const rows = parseCsv(await res.text());
      const head = rows.shift();
      const iCode = head.indexOf('Code'), iYear = head.indexOf('Year'), iVal = 3;
      for (const r of rows) {
        const iso = OWID_ALIASES[r[iCode]] ?? r[iCode];
        const v = Number(r[iVal]);
        if (!/^[A-Z]{3}$/.test(iso) || r[iVal] === '' || Number.isNaN(v)) continue;
        // Sanity check: V-Dem indices run from 0 to 1; ignore anything else.
        if (v < 0 || v > 1) { console.warn('Ignored out-of-range V-Dem value', slug, r); continue; }
        const c = (data[iso] ??= {});
        c[key] = v;
        c.year = Number(r[iYear]);
      }
    }));
    return { data, urls };
  })().catch((e) => { vdem = null; throw e; });
  return vdem;
}

// Minimal CSV parser (handles quoted fields with commas).
function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    rows.push(out);
  }
  return rows;
}

// Yearly Control of Corruption estimates for one country (for the trend chart).
export async function loadWgiTrend(iso3, indicator = 'GOV_WGI_CC', from = 2010, to = 2030) {
  const url = `${WB_API}/country/${iso3}/indicator/${indicator}.EST?format=json&date=${from}:${to}&per_page=100`;
  const json = await getJson(url);
  const rows = (json[1] || [])
    .filter((r) => r.value != null)
    .map((r) => ({ year: Number(r.date), est: r.value }))
    .sort((a, b) => a.year - b.year);
  return { rows, url };
}

// Link a visitor can open to check a WGI number themselves.
export function wgiCheckUrl(iso3, indicator) {
  return `${WB_API}/country/${iso3}/indicator/${indicator}.EST?format=json&mrnev=1`;
}

function splitId(id) {
  const i = id.lastIndexOf('.');
  return [id.slice(0, i), id.slice(i + 1)];
}
