// Country search that forgives the way people actually type:
// any of the site's languages, missing accents or hamza, and small typos.
// Pure functions, so they can be tested automatically (tests/search.test.mjs).

const NAME_LANGS = ['en', 'fr', 'ar'];

// Common short names and abbreviations people type.
const ALIASES = {
  USA: ['usa', 'us', 'america', 'etats unis', 'امريكا'],
  GBR: ['uk', 'britain', 'england', 'angleterre', 'بريطانيا'],
  ARE: ['uae', 'eau', 'الامارات'],
  SAU: ['ksa', 'saudi', 'السعوديه'],
  COD: ['drc', 'rdc', 'congo kinshasa'],
  COG: ['congo brazzaville'],
  KOR: ['south korea', 'coree du sud'],
  PRK: ['north korea', 'coree du nord'],
  CIV: ['ivory coast', 'cote d ivoire'],
  CZE: ['czech republic'],
  NLD: ['holland'],
  PSE: ['palestine', 'فلسطين'],
};
const displayNames = {};
const dn = (lang) => {
  if (!(lang in displayNames)) {
    try { displayNames[lang] = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); }
    catch { displayNames[lang] = null; }
  }
  return displayNames[lang];
};

// Lowercase, remove accents and Arabic vowel marks, unify Arabic letter variants.
export function normalizeText(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')             // accents and Arabic harakat
    .replace(/[أإآٱ]/g, 'ا')            // alef with hamza or madda -> alef
    .replace(/ة/g, 'ه')                 // taa marbuta -> haa
    .replace(/ى/g, 'ي')                 // alef maqsura -> yaa
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/ـ/g, '')                  // tatweel
    .replace(/[^\p{L}\p{N}]+/gu, ' ')   // punctuation and dashes -> space
    .trim();
}

// Every name a person might use for a country, normalised: the World Bank's
// English name plus its names in each site language.
export function countryNames(country) {
  const names = new Set([normalizeText(country.name)]);
  if (country.iso2 && /^[A-Z]{2}$/.test(country.iso2)) {
    for (const lang of NAME_LANGS) {
      const n = dn(lang)?.of(country.iso2);
      if (n) names.add(normalizeText(n));
    }
  }
  for (const a of ALIASES[country.iso3] ?? []) names.add(normalizeText(a));
  names.delete('');
  return [...names];
}

// Damerau-Levenshtein distance (insertions, deletions, substitutions, swaps).
export function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

const allowedTypos = (len) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3);

// How closely a normalised query matches one normalised name:
// 0 = contains it, higher = more typos, Infinity = no match.
export function matchScore(query, name) {
  if (!query) return Infinity;
  if (name.includes(query)) return 0;
  const limit = allowedTypos(query.length);
  if (!limit) return Infinity;
  let best = Infinity;
  // Compare with the whole name, each word, and each prefix of the query's length.
  const candidates = new Set([name, ...name.split(' ')]);
  for (const w of [...candidates]) if (w.length > query.length) candidates.add(w.slice(0, query.length));
  for (const c of candidates) best = Math.min(best, editDistance(query, c));
  return best <= limit ? best : Infinity;
}

// countries: [{ iso3, names: [normalised names], ... }]. Returns matches, best first.
export function searchCountries(query, countries) {
  const q = normalizeText(query);
  if (!q) return [];
  return countries
    .map((c) => ({ c, score: Math.min(...c.names.map((n) => matchScore(q, n))) }))
    .filter((x) => x.score !== Infinity)
    .sort((a, b) => a.score - b.score)
    .map((x) => ({ ...x.c, score: x.score }));
}
