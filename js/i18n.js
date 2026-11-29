// Languages. Interface text lives in locales/<code>.json; data files can give
// any text as a plain string or as { "en": "...", "fr": "...", "ar": "..." }.
// The chosen language is kept in this browser only (localStorage), never sent anywhere.

export const LANGS = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

let lang = 'en';
let dict = {};
let fallback = {};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pickInitial() {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch {}
  const browser = (navigator.language || 'en').slice(0, 2).toLowerCase();
  if (LANGS.some((l) => l.code === saved)) return saved;
  if (LANGS.some((l) => l.code === browser)) return browser;
  return 'en';
}

async function load() {
  fallback = await (await fetch('locales/en.json')).json();
  dict = lang === 'en' ? fallback : await (await fetch(`locales/${lang}.json`)).json();
  document.documentElement.lang = lang;
  document.documentElement.dir = LANGS.find((l) => l.code === lang).dir;
}

export async function initI18n() { lang = pickInitial(); await load(); }

export async function setLang(code) {
  if (!LANGS.some((l) => l.code === code)) return;
  lang = code;
  try { localStorage.setItem('lang', code); } catch {}
  await load();
}

export const getLang = () => lang;
export const translationReviewed = () => lang === 'en' || dict.meta?.reviewed === true;

const raw = (key) => dict.strings?.[key] ?? fallback.strings?.[key] ?? key;

// Plain text, for textContent and attributes (escape it yourself if putting into HTML).
export function t(key, vars = {}) {
  return raw(key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Safe HTML: the translated text is escaped, **x** becomes bold, and {vars} are
// inserted as-is, so vars must already be safe HTML (escape data before passing it).
export function tm(key, vars = {}) {
  return esc(raw(key))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// Pick the current language from a data value (string or { en, fr, ar }).
export function L(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v[lang] ?? v.en ?? '';
}

export function num(n, digits = 0) {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-MA' : lang, {
    minimumFractionDigits: digits, maximumFractionDigits: digits, numberingSystem: 'latn',
  }).format(n);
}

const nameCache = new Map();
// Country name in the current language, using the browser's built-in names.
export function countryName(c) {
  if (lang === 'en' || !c.iso2 || !/^[A-Z]{2}$/.test(c.iso2)) return c.name;
  const key = `${lang}:${c.iso2}`;
  if (!nameCache.has(key)) {
    let n = c.name;
    try {
      const d = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }).of(c.iso2);
      if (d) n = d;
    } catch {}
    nameCache.set(key, n);
  }
  return nameCache.get(key);
}

export function collator() { return new Intl.Collator(lang); }
