import { loadRepoData, loadAllLocales, loadCountryList, loadWgiLatest, loadWgiTrend, wgiCheckUrl, loadVdemLatest, vdemChartUrl, VDEM_INDICATORS, loadWorldMap } from './data.js';
import { FACTORS, LEVELS, AGREEMENT, METHOD_VERSION, scoreCountry, uncheckedPower, powerLevel, toRisk, branchCorruption } from './score.js';

// V-Dem is optional at runtime: if it can't be reached, scores fall back to World Bank data alone and the page says so.
const loadVdemSafe = () => loadVdemLatest().catch((e) => { console.warn('V-Dem unavailable', e); return null; });
import { validateAll } from './validate.js';
import { countryNames, searchCountries, normalizeText } from './search.js';
import { REPO_URL, REPORT_ENDPOINT, SITE_NAME } from './config.js';
import { LANGS, initI18n, setLang, getLang, t, tm, L, num, countryName, collator, translationReviewed } from './i18n.js';

const main = document.getElementById('main');

// Clickjacking protection: GitHub Pages can't send the header that forbids framing,
// so refuse to run inside another site's frame and offer a direct link instead.
if (window.top !== window.self) {
  document.body.textContent = '';
  const a = document.createElement('a');
  a.href = location.href; a.target = '_top'; a.rel = 'noopener';
  a.textContent = 'Open PowerCheck directly';
  document.body.append(a);
  throw new Error('PowerCheck refuses to run inside a frame');
}

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https:\/\//.test(u || '') ? esc(u) : '#');
const ext = (url, text) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
const lvlName = (lvl) => t(`level.${lvl.id}`);
const badge = (lvl, text) => `<span class="badge tone-${lvl.tone}">${esc(text ?? lvlName(lvl))}</span>`;
const warnTag = (key) => ` <span class="tag warn">${esc(t(key))}</span>`;
const reportHref = (params = {}) => `#/report?${new URLSearchParams(params)}`;
const reportLink = (params, key) => `<a href="${esc(reportHref(params))}">${esc(t(key))}</a>`;

function setTitle(s) { document.title = s ? `${s} · ${SITE_NAME}` : `${SITE_NAME}: ${t('site.tagline')}`; }

function renderChrome(route) {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('site.description'));
  document.querySelectorAll('nav a').forEach((a) => {
    const r = a.getAttribute('href').slice(2).split(/[/?]/)[0];
    if (r === route || (r === '' && route === 'country')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const box = document.getElementById('lang');
  box.innerHTML = LANGS.map((l) => `<button type="button" data-lang="${l.code}" lang="${l.code}" ${l.code === getLang() ? 'aria-pressed="true"' : 'aria-pressed="false"'}>${esc(l.label)}</button>`).join('');
  const banner = document.getElementById('translation-banner');
  banner.hidden = translationReviewed();
  if (!banner.hidden) banner.innerHTML = tm('translation.needsReview', { link: `<a href="${esc(reportHref({ type: 'translation' }))}">${esc(t('translation.suggest'))}</a>` });
}

// Mobile menu: the navigation folds behind a button on small screens.
const menuBtn = document.getElementById('menu-toggle'), navEl = document.getElementById('main-nav');
menuBtn.addEventListener('click', () => {
  const open = menuBtn.getAttribute('aria-expanded') !== 'true';
  menuBtn.setAttribute('aria-expanded', String(open));
  navEl.classList.toggle('open', open);
});
navEl.addEventListener('click', (e) => {
  if (e.target.closest('a')) { menuBtn.setAttribute('aria-expanded', 'false'); navEl.classList.remove('open'); }
});

document.getElementById('lang').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-lang]');
  if (!b || b.dataset.lang === getLang()) return;
  await setLang(b.dataset.lang);
  route();
});

const liveError = (e) => `<div class="note"><strong>${esc(t('error.wbTitle'))}</strong> ${esc(t('error.wbBody'))}<br><span class="muted small">${esc(e.message)}</span></div>`;

async function findCountry(iso3) {
  const list = await loadCountryList();
  return list.find((c) => c.iso3 === iso3);
}

// ---------- router ----------
async function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = '', arg] = path.split('/');
  const params = new URLSearchParams(query);
  renderChrome(name);
  main.innerHTML = `<p class="muted">${esc(t('common.loading'))}</p>`;
  try {
    const repo = await loadRepoData();
    if (name === '') await viewHome(repo);
    else if (name === 'country') await viewCountry(repo, (arg || '').toUpperCase());
    else if (name === 'method') viewMethod(repo);
    else if (name === 'verify') await viewVerify(repo);
    else if (name === 'report') await viewReport(params);
    else if (name === 'safe') await viewSafe(repo, params);
    else if (name === 'contribute') viewContribute();
    else if (name === 'about') viewAbout();
    else main.innerHTML = `<h1>${esc(t('notFound.title'))}</h1><p><a href="#/">${esc(t('notFound.back'))}</a></p>`;
  } catch (e) {
    main.innerHTML = `<h1>${esc(t('error.generic'))}</h1><p class="error">${esc(e.message)}</p>`;
    console.error(e);
  }
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
initI18n().then(route);

// ---------- home ----------
async function viewHome(repo) {
  setTitle('');
  main.innerHTML = `
    <h1>${esc(t('home.title'))}</h1>
    <p class="lead">${esc(t('home.lead'))}</p>
    <figure class="worldmap" id="worldmap">
      <div class="map-frame" id="map-frame"><p class="muted small">${esc(t('common.loading'))}</p></div>
      <div class="map-tip" id="map-tip" role="status" hidden></div>
      <figcaption>
        <div class="map-legend">${[...LEVELS, { id: 'unknown', tone: 'unknown' }].map((l) => `<span><i class="swatch tone-${l.tone}"></i>${esc(lvlName(l))}</span>`).join('')}</div>
        <p class="muted small" style="margin:.25rem 0 0">${esc(t('map.note'))}</p>
      </figcaption>
    </figure>
    <form class="search" role="search" id="search">
      <label for="q" class="skip">${esc(t('home.searchLabel'))}</label>
      <input type="search" id="q" placeholder="${esc(t('home.searchPlaceholder'))}" autocomplete="off">
      <button type="submit">${esc(t('home.show'))}</button>
    </form>
    <p id="search-msg" class="error small" aria-live="polite"></p>
    <div id="list"><p class="muted">${esc(t('common.loadingLive'))}</p></div>`;

  let countries;
  try { countries = await loadCountryList(); }
  catch (e) { document.getElementById('list').innerHTML = liveError(e); return; }
  const coll = collator();
  const named = countries.map((c) => ({ ...c, label: countryName(c) })).sort((a, b) => coll.compare(a.label, b.label));
  const regions = [...new Set(named.map((c) => c.region.id))].sort((a, b) => coll.compare(t(`region.${a}`), t(`region.${b}`)));
  const localIso = new Set(repo.local.map((l) => l.iso3));
  for (const c of named) c.names = countryNames(c);

  document.getElementById('list').innerHTML = `
    <p class="muted small">${esc(t('home.count', { n: named.length }))}</p>
    ${regions.map((r) => `
      <section class="region" data-region="${esc(r)}">
        <h2>${esc(t(`region.${r}`))}</h2>
        <ul class="country-list">${named.filter((c) => c.region.id === r).map((c) => `
          <li data-iso="${esc(c.iso3)}">
            <a href="#/country/${esc(c.iso3)}"><span>${esc(c.label)}${localIso.has(c.iso3) ? ` <span class="tag">${esc(t('home.localTag'))}</span>` : ''}</span>
            <span class="row-end"><span class="muted small" data-risk="${esc(c.iso3)}"></span><span class="badge tone-unknown" data-level="${esc(c.iso3)}">…</span></span></a>
          </li>`).join('')}</ul>
      </section>`).join('')}`;

  const q = document.getElementById('q'), msg = document.getElementById('search-msg');
  const byIso = new Map(named.map((c) => [c.iso3, c]));
  const filter = () => {
    msg.textContent = '';
    const raw = q.value.trim();
    const hits = raw ? searchCountries(raw, named) : named;
    // Show exact (substring) matches if any; otherwise the closest typo matches.
    const best = hits.length && hits[0].score === 0 ? hits.filter((h) => h.score === 0) : hits;
    const keep = new Set(best.map((h) => h.iso3));
    document.querySelectorAll('.country-list li').forEach((li) => { li.hidden = !keep.has(li.dataset.iso); });
    document.querySelectorAll('.region').forEach((s) => { s.hidden = !s.querySelector('li:not([hidden])'); });
    if (raw && best.length && best[0].score > 0) msg.textContent = t('home.didYouMean', { names: best.slice(0, 3).map((h) => byIso.get(h.iso3).label).join(' · ') });
    return best;
  };
  q.addEventListener('input', filter);
  document.getElementById('search').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = q.value.trim();
    if (!raw) { msg.textContent = t('home.typeFirst'); return; }
    const best = filter();
    const exact = best.find((c) => c.names.includes(normalizeText(raw)));
    if (exact || best.length === 1) location.hash = `#/country/${(exact || best[0]).iso3}`;
    else if (!best.length) msg.textContent = t('home.noMatch', { q: raw });
  });

  const scores = new Map();
  const mapReady = drawWorldMap(byIso, scores).catch((e) => {
    const frame = document.getElementById('map-frame');
    if (frame) frame.innerHTML = `<p class="muted small">${esc(t('map.error'))}</p>`;
    console.warn('map', e);
  });

  try {
    const [{ data }, vd] = await Promise.all([loadWgiLatest(), loadVdemSafe()]);
    for (const c of named) {
      const s = scoreCountry(data[c.iso3], vd?.data[c.iso3]);
      scores.set(c.iso3, s);
      const b = main.querySelector(`[data-level="${c.iso3}"]`);
      if (!b) return; // page changed meanwhile
      b.className = `badge tone-${s.level.tone}`;
      b.textContent = lvlName(s.level);
      main.querySelector(`[data-risk="${c.iso3}"]`).textContent = s.overall != null ? num(s.overall) : '';
    }
    await mapReady;
    colourWorldMap(scores);
  } catch (e) {
    main.querySelectorAll('[data-level]').forEach((el) => { el.textContent = '?'; });
    msg.textContent = t('error.wbTitle');
  }
}

// ---------- world map ----------
// Territories whose status is disputed: shown neutrally (grey, dashed), never coloured.
const DISPUTED = new Set(['ESH', 'CYN', 'SOL']);

async function drawWorldMap(byIso, scores) {
  const map = await loadWorldMap();
  const frame = document.getElementById('map-frame');
  if (!frame) return;
  frame.innerHTML = `<svg viewBox="${esc(map.viewBox)}" dir="ltr" role="img" aria-label="${esc(t('map.aria'))}" focusable="false">${map.countries.map((c) => {
    const known = byIso.has(c.iso3);
    const cls = DISPUTED.has(c.iso3) ? 'disputed' : known ? 'country' : 'nodata';
    return `<path class="${cls}" data-iso="${esc(c.iso3)}" data-name="${esc(known ? byIso.get(c.iso3).label : c.name)}" d="${esc(c.d)}"></path>`;
  }).join('')}</svg>`;

  const svg = frame.querySelector('svg'), tip = document.getElementById('map-tip'), fig = document.getElementById('worldmap');
  const show = (path, ev) => {
    const iso = path.dataset.iso, s = scores.get(iso);
    const line2 = DISPUTED.has(iso) ? t('map.disputed') : !byIso.has(iso) ? t('map.noData') : s ? `${lvlName(s.level)}${s.overall != null ? ` · ${num(s.overall)}/100` : ''}` : t('common.loading');
    tip.innerHTML = `<strong>${esc(path.dataset.name)}</strong><br><span class="small">${esc(line2)}</span>`;
    tip.hidden = false;
    const box = fig.getBoundingClientRect();
    const x = Math.min(Math.max(ev.clientX - box.left + 12, 0), box.width - tip.offsetWidth);
    tip.style.left = `${x}px`;
    tip.style.top = `${ev.clientY - box.top + 12}px`;
  };
  svg.addEventListener('pointermove', (ev) => { const p = ev.target.closest('path'); if (p) show(p, ev); else tip.hidden = true; });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  svg.addEventListener('click', (ev) => {
    const p = ev.target.closest('path.country');
    if (p) location.hash = `#/country/${p.dataset.iso}`;
  });
  if (scores.size) colourWorldMap(scores);
}

function colourWorldMap(scores) {
  document.querySelectorAll('#map-frame path.country').forEach((p) => {
    const s = scores.get(p.dataset.iso);
    p.setAttribute('class', `country tone-${s ? s.level.tone : 'unknown'}`);
  });
}

// ---------- country ----------
async function viewCountry(repo, iso3) {
  const country = await findCountry(iso3);
  if (!country) { main.innerHTML = `<h1>${esc(t('country.notFound'))}</h1><p><a href="#/">${esc(t('notFound.back'))}</a></p>`; return; }
  const name = countryName(country);
  setTitle(name);
  const details = repo.countries.countries.find((c) => c.iso3 === iso3);
  const local = repo.local.find((l) => l.iso3 === iso3);

  main.innerHTML = `
    <p class="small"><a href="#/">${esc(t('country.all'))}</a></p>
    <h1>${esc(name)}</h1>
    <p><span class="tag">${esc(t('country.depth'))}: ${esc(t(local ? 'country.depthLocal' : 'country.depthCountry'))}</span> <span class="muted small">${esc(t(`region.${country.region.id}`))}</span></p>
    <div id="score"><p class="muted">${esc(t('common.loadingLive'))}</p></div>`;

  let latest, vd;
  try { [latest, vd] = await Promise.all([loadWgiLatest(), loadVdemSafe()]); }
  catch (e) { document.getElementById('score').innerHTML = liveError(e); return; }
  const vdemCountry = vd?.data[iso3];
  const s = scoreCountry(latest.data[iso3], vdemCountry);
  const reportCtx = { type: 'error', page: name };
  const agreeNote = s.factors[0].agreement ? `<p class="small agree agree-${s.factors[0].agreement}" style="margin:.75rem 0 0">${esc(t(`agree.${s.factors[0].agreement}`))}</p>` : '';
  const vdemNote = !vd ? `<p class="small muted" style="margin:.5rem 0 0">${esc(t('country.vdemDown'))}</p>` : (!vdemCountry ? `<p class="small muted" style="margin:.5rem 0 0">${esc(t('country.vdemNone'))}</p>` : '');

  // Plain-language comparison with all other countries, using the same formula.
  let plain = '';
  if (s.overall != null) {
    const all = (await loadCountryList()).map((c) => scoreCountry(latest.data[c.iso3], vd?.data[c.iso3]).overall).filter((x) => x != null);
    const pct = Math.round((all.filter((x) => x < s.overall).length / all.length) * 100);
    plain = `<p class="plain" style="margin:.75rem 0 0">${esc(t(s.overall >= 50 ? 'country.plainAbove' : 'country.plainBelow', { name, pct }))}</p>`;
  }

  // Shortcuts to each section of this long page (buttons, so they don't disturb the page address).
  const toc = [['trend', 'country.trendTitle'], ['other', 'toc.other'], ['power', 'toc.power'], [local ? 'local' : null, 'local.title'], ['limits', 'country.limitsTitle']]
    .filter(([id]) => id)
    .map(([id, key]) => `<button type="button" class="chip" data-jump="${id}">${esc(t(key))}</button>`).join('');

  document.getElementById('score').innerHTML = `
    <nav class="toc" aria-label="${esc(t('toc.label'))}">${toc}</nav>
    <div class="hero">
      <div class="card">
        <div class="muted small">${esc(t('country.risk'))}</div>
        <div class="big-level" style="color:var(--${s.level.tone})">${esc(lvlName(s.level))}</div>
        <div class="big-num">${s.overall != null ? esc(t('country.outOf', { n: num(s.overall) })) : esc(t('country.notEnough'))}</div>
        ${plain}
        <p class="muted small" style="margin:.75rem 0 0">${esc(t('country.liveNote', { year: s.year ?? '—' }))} <a href="#/method">${esc(t('method.version', { v: METHOD_VERSION }))}</a></p>
        ${agreeNote}${vdemNote}
      </div>
      <div class="card">${s.factors.map(factorHtml(iso3)).join('')}</div>
    </div>

    <details>
      <summary>${esc(t('country.howCalc'))}</summary>
      ${calcHtml(s)}
    </details>

    <h2 data-section="trend">${esc(t('country.trendTitle'))}</h2>
    <div class="card trend" id="trend"><p class="muted small">${esc(t('common.loading'))}</p></div>

    <h2 data-section="other">${esc(t('country.otherTitle'))}</h2>
    <p class="muted small">${esc(t('country.otherNote'))}</p>
    ${otherScoresHtml(repo, iso3, name)}

    <h2 data-section="power">${esc(t('power.title'))}</h2>
    ${powerToolHtml(repo)}

    ${systemHtml(details)}
    ${local ? localHtml(local) : ''}

    <h2 data-section="limits">${esc(t('country.limitsTitle'))}</h2>
    <ul>
      <li>${esc(t('country.limit1'))}</li>
      <li>${esc(t('country.limit2'))}</li>
      <li>${esc(t('country.limit3'))}</li>
    </ul>
    <p>${tm('country.foundMistake', { link: reportLink(reportCtx, 'common.reportError') })}</p>
    <p>${tm('country.safeLink', { link: `<a href="#/safe?c=${esc(iso3)}">${esc(t('nav.safe'))}</a>` })}</p>`;

  wirePowerTool(repo, s.overall, vdemCountry, iso3);
  main.querySelector('.toc')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-jump]');
    if (b) main.querySelector(`[data-section="${b.dataset.jump}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  try {
    const tr = await loadWgiTrend(iso3);
    document.getElementById('trend').innerHTML = trendSvg(tr.rows) + `<p class="muted small" style="margin:.5rem 0 0">${esc(t('country.trendNote'))} ${ext(tr.url, t('common.checkData'))}</p>`;
  } catch (e) {
    document.getElementById('trend').innerHTML = `<p class="muted small">${esc(t('country.trendError'))}</p>`;
  }
}

const factorHtml = (iso3) => (f) => {
  const title = esc(t(`factor.${f.id}.name`));
  if (f.risk == null) return `<div class="factor"><div class="card-row"><h3>${title}</h3>${badge(f.level)}</div><p class="muted small">${esc(t('common.noData'))}</p></div>`;
  const lo = Math.max(0, f.risk - (f.margin ?? 0)), hi = Math.min(100, f.risk + (f.margin ?? 0));
  return `
    <div class="factor">
      <div class="card-row"><h3>${title}</h3>${badge(f.level)}</div>
      <div class="bar" role="img" aria-label="${esc(t('factor.riskAria', { n: num(f.risk) }))}">
        <div class="fill tone-${f.level.tone}" style="width:${f.risk}%"></div>
        ${f.margin != null ? `<div class="moe" style="inset-inline-start:${lo}%;width:${hi - lo}%"></div>` : ''}
        <div class="avg"></div>
      </div>
      <div class="small muted">${esc(f.sources > 1 ? t('factor.combined', { n: num(f.risk) }) : t('factor.line', { n: num(f.risk), lo: num(lo), hi: num(hi) }))}</div>
      <ul class="sources small muted">
        ${f.wgiRisk != null ? sourceLine('wb', f.indicator, f.year, f.wgiRisk, wgiCheckUrl(iso3, f.indicator)) : ''}
        ${f.vdemRisk != null ? sourceLine('vdem', `vdem.${f.vdem}`, f.vdemYear, f.vdemRisk, vdemChartUrl(VDEM_INDICATORS[f.vdem], iso3)) : ''}
      </ul>
    </div>`;
};

// One source on its own line. <bdi> keeps English names from scrambling Arabic text.
function sourceLine(publisher, indicatorKey, year, risk, url) {
  return `<li><bdi>${esc(t(`pub.${publisher}`))}</bdi> · <bdi>${esc(indName(indicatorKey))}</bdi> <bdi>(${esc(String(year ?? '—'))})</bdi>: <strong>${num(risk)}</strong> · ${ext(url, t('common.checkYourself'))}</li>`;
}

// Indicator name in the visitor's language, with the official English name kept for checking.
function indName(key) {
  const official = { GOV_WGI_CC: 'Control of Corruption', GOV_WGI_RL: 'Rule of Law', GOV_WGI_VA: 'Voice and Accountability', 'vdem.overall': 'Political Corruption Index', 'vdem.executive': 'Executive Corruption Index', 'vdem.public': 'Public Sector Corruption Index' }[key] ?? key;
  const local = t(`ind.${key}`);
  return getLang() === 'en' || local === `ind.${key}` ? official : `${local} — ${official}`;
}

function levelRanges() {
  return LEVELS.map((l, i) => {
    const range = i === 0 ? t('level.below', { n: l.max }) : l.max === Infinity ? t('level.andAbove', { n: LEVELS[i - 1].max }) : t('level.between', { a: LEVELS[i - 1].max, b: l.max });
    return `<strong>${esc(lvlName(l))}</strong> ${esc(range)}`;
  }).join(', ');
}

function calcHtml(s) {
  const name = (f) => esc(t(`factor.${f.id}.name`));
  const rows = s.factors.flatMap((f) => {
    if (f.risk == null) return [`<tr><td>${name(f)}</td><td colspan="2">${esc(t('common.noData'))}</td></tr>`];
    const out = [];
    if (f.wgiRisk != null) out.push(`<tr><td>${name(f)}<br><span class="muted small"><bdi>${esc(t('pub.wb'))}</bdi> · <bdi>${esc(indName(f.indicator))}</bdi></span></td><td dir="ltr">${num(f.estimate, 2)}</td><td dir="ltr">(2.5 − ${num(f.estimate, 2)}) ÷ 5 × 100 = <strong>${num(f.wgiRisk, 1)}</strong></td></tr>`);
    if (f.vdemRisk != null) out.push(`<tr><td>${name(f)}<br><span class="muted small"><bdi>${esc(t('pub.vdem'))}</bdi> · <bdi>${esc(indName(`vdem.${f.vdem}`))}</bdi></span></td><td dir="ltr">${num(f.vdemValue, 3)}</td><td dir="ltr">${num(f.vdemValue, 3)} × 100 = <strong>${num(f.vdemRisk, 1)}</strong></td></tr>`);
    if (f.sources > 1) out.push(`<tr><td>${name(f)}<br><span class="muted small">${esc(t('calc.average'))}</span></td><td></td><td dir="ltr">(${num(f.wgiRisk, 1)} + ${num(f.vdemRisk, 1)}) ÷ 2 = <strong>${num(f.risk, 1)}</strong></td></tr>`);
    return out;
  }).join('');
  return `
    <p>${esc(t('calc.step1'))}</p>
    <p>${esc(t('calc.step2'))}</p>
    <p>${esc(t('calc.step2b'))}</p>
    <div class="table-wrap"><table><thead><tr><th>${esc(t('calc.colFactor'))}</th><th>${esc(t('calc.colEstimate'))}</th><th>${esc(t('calc.colRisk'))}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p style="margin-top:1rem">${tm('calc.step3', { n: `<strong>${s.overall != null ? num(s.overall, 1) : esc(t('country.notEnough'))}</strong>` })}${s.factorsUsed < 3 && s.factorsUsed > 0 ? ' ' + esc(t('calc.fromN', { n: s.factorsUsed })) : ''}</p>
    <p>${tm('calc.step4', { ranges: levelRanges(), level: `<strong>${esc(lvlName(s.level))}</strong>` })}</p>
    <p class="muted small">${tm('calc.more', { link: `<a href="#/method">${esc(t('nav.method'))}</a>` })}</p>`;
}

function otherScoresHtml(repo, iso3, name) {
  const cards = repo.snapshots.map((snap) => {
    const src = repo.sources.sources.find((x) => x.id === snap.source);
    const v = snap.values.find((x) => x.iso3 === iso3);
    if (!v) {
      return `<div class="card"><h3 dir="ltr">${esc(src.name)} ${esc(snap.year)}</h3>
        <p class="small muted">${esc(t('other.notAdded'))}</p>
        <p class="small" style="margin:0">${ext(src.url, t('other.lookUp', { publisher: src.publisher }))} · ${reportLink({ type: 'data', page: `${name}: ${src.name} ${snap.year}` }, 'other.helpAdd')}</p></div>`;
    }
    const ind = v.indicators ? `<p class="small muted" style="margin:.5rem 0 0">${esc(t('other.indicatorRanks'))}: ${Object.entries(v.indicators).map(([k, r]) => `${esc(t(`rsf.${k}`))} ${esc(r)}`).join(' · ')}</p>` : '';
    return `<div class="card">
      <h3 dir="ltr">${esc(src.name)} ${esc(snap.year)}</h3>
      <div class="big-level" style="font-size:1.6rem">${num(v.score, Number.isInteger(v.score) ? 0 : 2)}<span class="muted" style="font-size:1rem"> / ${snap.scale.max}</span></div>
      <div class="small muted">${esc(t('other.ranked', { rank: v.rank, of: snap.scale.outOf }))}</div>
      ${ind}
      <p class="small" style="margin:.5rem 0 0">${esc(src.publisher)} · ${ext(v.url || snap.checked.checkUrl, t('common.checkYourself'))}${snap.checked.verified ? '' : warnTag('other.unconfirmed')}</p>
    </div>`;
  });
  return `<div class="row-2">${cards.join('')}</div>`;
}

function powerToolHtml(repo) {
  const ps = repo.positions.positions;
  return `
    <div class="card">
      <label for="pos" class="muted small">${esc(t('power.yourPosition'))}</label>
      <div class="search" style="margin:.25rem 0 1rem"><select id="pos">${ps.map((p) => `<option value="${esc(p.id)}">${esc(L(p.name))}</option>`).join('')}</select></div>
      <div class="row-2">
        <div><h3>${esc(t('power.above'))}</h3><ul class="list-plain" id="above"></ul></div>
        <div><h3>${esc(t('power.mine'))}</h3><div id="mine"></div></div>
      </div>
      <p class="muted small" style="margin:1rem 0 0">${tm('power.explain')}${repo.positions.status === 'placeholder' ? warnTag('power.placeholder') : ''}</p>
    </div>`;
}

function wirePowerTool(repo, risk, vdemCountry, iso3) {
  const ps = repo.positions.positions, sel = document.getElementById('pos');
  const corr = (p) => branchCorruption(p.branch, vdemCountry, risk);
  const render = () => {
    const me = ps.find((p) => p.id === sel.value);
    const above = ps.filter((p) => p.power > me.power).sort((a, b) => b.power - a.power);
    document.getElementById('above').innerHTML = above.length
      ? above.map((p) => `<li><span>${esc(L(p.name))}<br><span class="muted small">${esc(t('power.reaches'))}: ${esc(L(p.reach))}</span></span>${badge(powerLevel(uncheckedPower(p.power, corr(p).value)))}</li>`).join('')
      : `<li class="muted small">${esc(t('power.noneAbove'))}</li>`;
    const c = corr(me);
    const u = uncheckedPower(me.power, c.value);
    const fromLine = c.from === 'country'
      ? esc(t('power.fromCountry'))
      : c.from ? `${esc(t(`power.branch.${c.from}`))}: <strong>${num(c.value, 2)}</strong> · ${ext(vdemChartUrl(VDEM_INDICATORS[c.from], iso3), t('common.checkYourself'))}` : '';
    document.getElementById('mine').innerHTML = `
      <p style="margin:.5rem 0">${badge(powerLevel(u))} <span class="muted small">${u != null ? esc(t('power.uncheckedOf', { n: num(u, 1) })) : ''}</span></p>
      <p class="small">${tm('power.holds', { n: `<strong>${num(me.power, 1)} / 10</strong>` })}<br>${fromLine}<br>${esc(t('power.whoReach'))}: ${esc(L(me.reach))}</p>
      ${u != null ? `<p class="small muted" dir="ltr">${num(me.power, 1)} × ${num(c.value, 2)} = ${num(u, 1)}</p>` : ''}
      ${me.detail ? `<p class="small muted">${esc(L(me.detail))}</p>` : ''}`;
  };
  sel.addEventListener('change', render);
  render();
}

function systemHtml(d) {
  if (!d?.system) return '';
  const sys = d.system;
  return `
    <h2>${esc(t('system.title'))}</h2>
    <div class="card">
      <p style="margin:0 0 .25rem"><strong>${esc(L(sys.type))}</strong> · ${esc(t('system.headOfState'))}: ${esc(L(sys.headOfState))}</p>
      <p class="small muted" style="margin:0">${esc(L(sys.executivePower))}. ${esc(t('system.contextOnly'))}${sys.verified ? '' : warnTag('system.toConfirm')}</p>
    </div>`;
}

function localHtml(l) {
  const acc = l.accountability.map((a) => `<li><span>${ext(a.url, L(a.name))}<br><span class="muted small">${esc(L(a.role))}</span></span>${a.verified ? '' : `<span class="tag warn">${esc(t('common.toConfirm'))}</span>`}</li>`).join('');
  const communes = l.communes.map((c) => `
    <div class="card" style="margin-top:12px">
      <h3>${esc(L(c.name))} <span class="muted small" style="font-weight:400">· ${esc(L(c.region))}</span></h3>
      ${c.context.map((x) => `<p class="small" style="margin:.25rem 0">${esc(L(x.label))}: <strong>${esc(x.value)}</strong> · ${ext(x.url, L(x.source))}${x.verified ? '' : warnTag('common.toConfirm')}</p>`).join('')}
      <p class="small" style="margin:.75rem 0 .25rem"><strong>${esc(t('local.findings'))}</strong> (${ext(c.auditBody.url, L(c.auditBody.name))})</p>
      ${c.officialFindings.length ? `<ul>${c.officialFindings.map((f) => `<li class="small">${esc(f.year)}: “${esc(L(f.quote))}” ${ext(f.reportUrl, t('local.readReport'))}</li>`).join('')}</ul>` : `<p class="small muted">${esc(t('local.noFindings'))}</p>`}
      ${c.places.map((p) => `
        <p class="small" style="margin:.75rem 0 .25rem">${tm('local.placeIntro', { type: esc(L(p.type)) })}</p>
        <ol class="chain small">${p.powerChain.map((x) => `<li>${esc(L(x))}</li>`).join('')}</ol>
        ${p.verified ? '' : `<p class="small" style="margin:.25rem 0 0"><span class="tag warn">${esc(t('common.toConfirm'))}</span></p>`}`).join('')}
    </div>`).join('');
  return `
    <h2 data-section="local">${esc(t('local.title'))}</h2>
    <p class="muted small">${esc(t('local.note'))}</p>
    <div class="card"><h3>${esc(t('local.whoChecks'))}</h3><ul class="list-plain">${acc}</ul></div>
    ${communes}`;
}

function trendSvg(rows) {
  if (rows.length < 2) return `<p class="muted small">${esc(t('country.trendFew'))}</p>`;
  const W = 640, H = 180, P = { l: 34, r: 12, t: 12, b: 24 };
  const xs = rows.map((r) => r.year), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const X = (y) => P.l + ((y - x0) / (x1 - x0)) * (W - P.l - P.r);
  const Y = (risk) => P.t + (1 - risk / 100) * (H - P.t - P.b);
  const pts = rows.map((r) => `${X(r.year).toFixed(1)},${Y(toRisk(r.est)).toFixed(1)}`).join(' ');
  const grid = [0, 50, 100].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" ${v === 50 ? 'stroke-dasharray="4 4"' : ''}/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const last = rows[rows.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" dir="ltr" role="img" aria-label="${esc(t('country.trendAria', { a: x0, b: x1 }))}">
    ${grid}
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    ${rows.map((r) => `<circle cx="${X(r.year)}" cy="${Y(toRisk(r.est))}" r="3" fill="var(--accent)"><title>${r.year}: ${num(toRisk(r.est), 1)}</title></circle>`).join('')}
    <text x="${X(x0)}" y="${H - 6}">${x0}</text><text x="${X(x1)}" y="${H - 6}" text-anchor="end">${x1}</text>
    <text x="${X(last.year) - 6}" y="${Y(toRisk(last.est)) - 8}" text-anchor="end">${num(toRisk(last.est))}</text>
  </svg>`;
}

// ---------- methodology ----------
function viewMethod(repo) {
  setTitle(t('nav.method'));
  const src = repo.sources.sources;
  main.innerHTML = `
    <h1>${esc(t('method.title'))}</h1>
    <p class="lead">${esc(t('method.lead'))}</p>
    <p><span class="tag">${esc(t('method.version', { v: METHOD_VERSION }))}</span> ${REPO_URL ? ext(`${REPO_URL}/blob/main/CHANGELOG.md`, t('method.changelog')) : ''}</p>

    <h2>${esc(t('method.whatTitle'))}</h2>
    <p>${tm('method.what1')}</p>
    <p>${esc(t('method.what2'))}</p>
    <ul>${FACTORS.map((f) => `<li><strong>${esc(t(`factor.${f.id}.name`))}</strong>: ${esc(t(`factor.${f.id}.explains`))} <span class="muted">(<bdi>${esc(t('pub.wb'))}: ${esc(indName(f.indicator))}</bdi>${f.vdem ? ` + <bdi>${esc(t('pub.vdem'))}: ${esc(indName(`vdem.${f.vdem}`))}</bdi>` : ''})</span></li>`).join('')}</ul>

    <h2>${esc(t('method.formulaTitle'))}</h2>
    <p>${esc(t('method.formulaIntro'))}</p>
    <ol>
      <li>${esc(t('method.f1'))}</li>
      <li>${tm('method.f2', { formula: '<code dir="ltr">risk = (2.5 − estimate) ÷ 5 × 100</code>' })}</li>
      <li>${tm('method.f2b', { formula: '<code dir="ltr">risk = V-Dem index × 100</code>' })}</li>
      <li>${esc(t('method.f3'))}</li>
      <li>${tm('method.f4', { ranges: levelRanges() })}</li>
      <li>${esc(t('method.f5'))}</li>
    </ol>
    <p>${esc(t('method.choices'))}</p>
    <p>${esc(t('method.agree', { a: AGREEMENT.agree, b: AGREEMENT.partly }))}</p>
    <p class="muted small">${esc(t('method.overlap'))}</p>

    <h2>${esc(t('method.powerTitle'))}</h2>
    <p>${tm('method.power1', { formula: `<code dir="ltr">unchecked = power × V-Dem index</code>` })}</p>
    <p class="note">${esc(t('method.power2'))}</p>

    <h2>${esc(t('method.sourcesTitle'))}</h2>
    <div class="table-wrap"><table><thead><tr><th>${esc(t('method.colSource'))}</th><th>${esc(t('method.colMeasures'))}</th><th>${esc(t('method.colLicense'))}</th><th>${esc(t('method.colUsed'))}</th></tr></thead><tbody>
      ${src.map((s) => `<tr><td>${ext(s.url, s.name)}<br><span class="muted small">${esc(s.publisher)}</span></td><td class="small">${esc(L(s.measures))}${s.citation ? `<br><span class="muted" dir="ltr">${esc(s.citation)}</span>` : ''}</td><td class="small"><span dir="ltr">${esc(s.license)}</span>${s.shareAlike ? `<br><span class="muted">${esc(L(s.shareAlike))}</span>` : ''}</td><td class="small">${s.use === 'score' ? esc(t('method.usedYes')) : `${esc(t('method.usedNo'))} ${esc(L(s.whyDisplayOnly))}`}</td></tr>`).join('')}
    </tbody></table></div>

    <h2>${esc(t('method.rulesTitle'))}</h2>
    <ul>${['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((k) => `<li>${tm(`method.${k}`)}</li>`).join('')}</ul>`;
}

// ---------- verification ----------
async function viewVerify(repo) {
  setTitle(t('nav.verify'));
  const locales = await loadAllLocales(repo.index);
  const { errors, toVerify } = validateAll({ ...repo, locales });
  main.innerHTML = `
    <h1>${esc(t('verify.title'))}</h1>
    <p class="lead">${esc(t('verify.lead'))}</p>

    <h2>${esc(t('verify.autoTitle'))}</h2>
    <div class="card">${errors.length
      ? `<p class="error"><strong>${esc(t('verify.problems', { n: errors.length }))}</strong></p><ul>${errors.map((e) => `<li class="small" dir="ltr"><code>${esc(e.file)}</code>: ${esc(e.msg)}</li>`).join('')}</ul>`
      : `<p style="margin:0">${badge({ tone: 'good' }, t('verify.passed'))} ${esc(t('verify.passedBody'))}</p>`}</div>

    <h2>${esc(t('verify.liveTitle'))}</h2>
    <div class="card" id="live"><p class="muted small">${esc(t('common.loading'))}</p></div>

    <h2>${esc(t('verify.waitingTitle', { n: toVerify.length }))}</h2>
    <p class="muted small">${esc(t('verify.waitingNote'))}</p>
    <div class="table-wrap"><table><thead><tr><th>${esc(t('verify.colItem'))}</th><th>${esc(t('verify.colFile'))}</th><th>${esc(t('verify.colWhere'))}</th></tr></thead><tbody>
      ${toVerify.map((x) => `<tr><td class="small" dir="ltr">${esc(x.what)}${x.how ? `<br><span class="muted">${esc(x.how)}</span>` : ''}</td><td class="small"><code>${esc(x.file)}</code></td><td class="small">${x.url ? ext(x.url, t('verify.official')) : '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="small" style="margin-top:.75rem">${tm('verify.helpConfirm', { link: reportLink({ type: 'confirm' }, 'verify.sendCheck') })}</p>

    <h2>${esc(t('verify.snapTitle'))}</h2>
    <div class="table-wrap"><table><thead><tr><th>${esc(t('method.colSource'))}</th><th>${esc(t('verify.colCountries'))}</th><th>${esc(t('verify.colHow'))}</th></tr></thead><tbody>
      ${repo.snapshots.map((s) => {
        const src = repo.sources.sources.find((x) => x.id === s.source);
        return `<tr><td class="small" dir="ltr">${esc(src?.name)} ${esc(s.year)}</td><td class="small">${esc(String(s.values.length))}</td><td class="small" dir="ltr">${esc(s.checked.how)} ${s.checked.dataUrl ? ext(s.checked.dataUrl, t('verify.officialFile')) : ''} ${ext(s.checked.checkUrl, t('verify.official'))}${s.checked.file ? `<br><span class="muted">${esc(s.checked.file.name)} · ${esc(String(s.checked.file.bytes))} bytes · SHA-256 <code class="hash">${esc(s.checked.file.sha256)}</code></span>` : ''}</td></tr>`;
      }).join('')}
    </tbody></table></div>
    <p class="small muted" style="margin-top:.5rem">${esc(t('verify.checksumHow'))} <code dir="ltr">Get-FileHash FILE -Algorithm SHA256</code> · <code dir="ltr">shasum -a 256 FILE</code></p>
    <p class="small">${tm('common.seeWrong', { link: reportLink({ type: 'error' }, 'common.reportIt') })}</p>`;

  try {
    const [{ data, url }, list, vd] = await Promise.all([loadWgiLatest(), loadCountryList(), loadVdemSafe()]);
    const counts = [3, 2, 1, 0].map((n) => list.filter((c) => FACTORS.filter((f) => data[c.iso3]?.[f.indicator]?.est != null).length === n).length);
    const vdemCount = vd ? list.filter((c) => vd.data[c.iso3]?.overall != null).length : 0;
    document.getElementById('live').innerHTML = `
      <p class="small" style="margin:0 0 .5rem">${esc(t('verify.liveLoaded'))} ${ext(url, t('verify.openRequest'))}</p>
      <ul class="list-plain">
        <li><span>${esc(t('verify.coverAll'))}</span>${badge({ tone: 'good' }, String(counts[0]))}</li>
        <li><span>${esc(t('verify.coverPart'))}</span>${badge({ tone: 'mid' }, String(counts[1] + counts[2]))}</li>
        <li><span>${esc(t('verify.coverNone'))}</span>${badge({ tone: 'unknown' }, String(counts[3]))}</li>
      </ul>
      <p class="small" style="margin:1rem 0 .5rem"><strong>V-Dem</strong> · ${vd ? `${esc(t('verify.liveLoaded'))} ${Object.entries(vd.urls).map(([k, u]) => ext(u, k)).join(' · ')}` : esc(t('country.vdemDown'))}</p>
      ${vd ? `<ul class="list-plain"><li><span>${esc(t('verify.vdemCover'))}</span>${badge({ tone: 'good' }, String(vdemCount))}</li><li><span>${esc(t('verify.vdemMissing'))}</span>${badge({ tone: 'unknown' }, String(list.length - vdemCount))}</li></ul>` : ''}`;
  } catch (e) { document.getElementById('live').innerHTML = liveError(e); }
}

// ---------- report a corruption case safely ----------
async function viewSafe(repo, params) {
  setTitle(t('nav.safe'));
  const countries = await loadCountryList().catch(() => []);
  const coll = collator();
  const withChannels = new Set(repo.local.filter((l) => l.reportChannels?.length).map((l) => l.iso3));
  const named = countries.map((c) => ({ ...c, label: countryName(c) })).sort((a, b) => coll.compare(a.label, b.label));
  const chosen = (params.get('c') || '').toUpperCase();
  const channelList = (items) => `<ul class="list-plain">${items.map((a) => `<li><span>${ext(a.url, L(a.name))}<br><span class="muted small">${esc(L(a.role))}</span></span>${a.verified ? '' : `<span class="tag warn">${esc(t('common.toConfirm'))}</span>`}</li>`).join('')}</ul>`;
  main.innerHTML = `
    <h1>${esc(t('safe.title'))}</h1>
    <p class="lead">${esc(t('safe.lead'))}</p>
    <div class="note"><p style="margin:0"><strong>${esc(t('safe.whyTitle'))}</strong> ${esc(t('safe.whyBody'))}</p></div>

    <h2>${esc(t('safe.beforeTitle'))}</h2>
    <ol>${['b1', 'b2', 'b3', 'b4', 'b5'].map((k) => `<li>${tm(`safe.${k}`)}</li>`).join('')}</ol>

    <h2>${esc(t('safe.countryTitle'))}</h2>
    <div class="search" style="margin:.25rem 0 1rem">
      <label for="safe-c" class="skip">${esc(t('safe.countryTitle'))}</label>
      <select id="safe-c"><option value="">${esc(t('safe.pickCountry'))}</option>${named.map((c) => `<option value="${esc(c.iso3)}" ${c.iso3 === chosen ? 'selected' : ''}>${esc(c.label)}${withChannels.has(c.iso3) ? ' ✓' : ''}</option>`).join('')}</select>
    </div>
    <div id="safe-country"></div>

    <h2>${esc(t('safe.worldTitle'))}</h2>
    <div class="card">${channelList(repo.safeReporting.worldwide)}</div>
    <p class="small muted" style="margin-top:1rem">${tm('safe.missing', { link: reportLink({ type: 'source', page: t('nav.safe') }, 'safe.suggest') })}</p>`;

  const sel = document.getElementById('safe-c');
  const show = () => {
    const iso = sel.value, box = document.getElementById('safe-country');
    if (!iso) { box.innerHTML = ''; return; }
    const local = repo.local.find((l) => l.iso3 === iso);
    box.innerHTML = local?.reportChannels?.length
      ? `<div class="card">${channelList(local.reportChannels)}</div>`
      : `<p class="small muted">${esc(t('safe.noneYet'))}</p>`;
  };
  sel.addEventListener('change', () => { history.replaceState(null, '', `#/safe?c=${sel.value}`); show(); });
  show();
}

// ---------- report form (no GitHub needed) ----------
const REPORT_TYPES = ['error', 'data', 'source', 'confirm', 'translation', 'other'];

async function viewReport(params) {
  setTitle(t('nav.report'));
  const pre = { type: REPORT_TYPES.includes(params.get('type')) ? params.get('type') : 'error', page: params.get('page') || '' };
  main.innerHTML = `
    <h1>${esc(t('report.title'))}</h1>
    <p class="lead">${esc(t('report.lead'))}</p>
    <div class="note">
      <p style="margin:0 0 .5rem"><strong>${esc(t('report.publicTitle'))}</strong> ${esc(t('report.publicBody'))}</p>
      <p style="margin:0"><strong>${esc(t('report.notForCasesTitle'))}</strong> ${esc(t('report.notForCasesBody'))} <a href="#/safe">${esc(t('nav.safe'))}</a></p>
    </div>
    <form id="report" class="card form" novalidate>
      <fieldset>
        <legend>${esc(t('report.typeQ'))}</legend>
        <div class="choices">${REPORT_TYPES.map((k) => `<label class="choice"><input type="radio" name="type" value="${k}" ${k === pre.type ? 'checked' : ''}> ${esc(t(`report.type.${k}`))}</label>`).join('')}</div>
      </fieldset>
      <label for="r-page">${esc(t('report.pageQ'))}</label>
      <input type="text" id="r-page" maxlength="200" value="${esc(pre.page)}" placeholder="${esc(t('report.pagePh'))}">
      <label for="r-msg">${esc(t('report.msgQ'))}</label>
      <textarea id="r-msg" rows="6" maxlength="4000" placeholder="${esc(t('report.msgPh'))}"></textarea>
      <p class="error small" id="r-msg-err" aria-live="polite"></p>
      <label for="r-link">${esc(t('report.linkQ'))}</label>
      <input type="url" id="r-link" maxlength="500" placeholder="https://…" dir="ltr">
      <p class="error small" id="r-link-err" aria-live="polite"></p>
      <div class="hp" aria-hidden="true"><label for="r-website">Website</label><input type="text" id="r-website" tabindex="-1" autocomplete="off"></div>
      <label class="choice"><input type="checkbox" id="r-ok"> ${esc(t('report.confirmNoPersonal'))}</label>
      <p class="error small" id="r-ok-err" aria-live="polite"></p>
      <button type="submit" class="primary">${esc(t('report.send'))}</button>
      <div id="r-result" aria-live="polite"></div>
    </form>
    <p class="muted small" style="margin-top:1rem">${esc(t('report.github'))}</p>`;

  const form = document.getElementById('report');
  const field = (id) => document.getElementById(id);
  ['r-msg', 'r-link', 'r-ok'].forEach((id) => field(id).addEventListener('input', () => { field(`${id}-err`).textContent = ''; }));
  field('r-ok').addEventListener('change', () => { field('r-ok-err').textContent = ''; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const report = {
      type: form.querySelector('input[name="type"]:checked')?.value || 'other',
      page: field('r-page').value.trim(),
      message: field('r-msg').value.trim(),
      link: field('r-link').value.trim(),
      lang: getLang(),
      website: field('r-website').value, // honeypot: real people leave it empty
    };
    let ok = true;
    if (report.message.length < 15) { field('r-msg-err').textContent = t('report.errMsg'); ok = false; }
    if (report.link && !/^https?:\/\/\S+$/.test(report.link)) { field('r-link-err').textContent = t('report.errLink'); ok = false; }
    if (!field('r-ok').checked) { field('r-ok-err').textContent = t('report.errOk'); ok = false; }
    if (!ok) return;

    const out = field('r-result');
    if (!REPORT_ENDPOINT) {
      out.innerHTML = `<div class="note"><p style="margin:0 0 .5rem">${esc(t('report.notConnected'))}</p><textarea readonly rows="6" dir="auto">${esc(formatReport(report))}</textarea></div>`;
      return;
    }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = t('report.sending');
    try {
      const res = await fetch(REPORT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      form.reset();
      out.innerHTML = `<div class="note"><strong>${esc(t('report.thanks'))}</strong> ${body.url ? ext(body.url, t('report.seeIt')) : ''}</div>`;
    } catch (err) {
      out.innerHTML = `<p class="error">${esc(t('report.failed'))} <span class="small">${esc(err.message)}</span></p>`;
    } finally {
      btn.disabled = false; btn.textContent = t('report.send');
    }
  });
}

function formatReport(r) {
  const head = [`Type: ${r.type}`, r.page && `Page: ${r.page}`, r.link && `Source: ${r.link}`, `Language: ${r.lang}`].filter(Boolean);
  return `${head.join('\n')}\n\n${r.message}`;
}

// ---------- contribute / about ----------
function viewContribute() {
  setTitle(t('nav.contribute'));
  const ways = ['report', 'source', 'confirm', 'local', 'translate', 'discuss'];
  main.innerHTML = `
    <h1>${esc(t('contribute.title'))}</h1>
    <p class="lead">${esc(t('contribute.lead'))}</p>
    <div class="row-2">
      <div class="card"><h3>${esc(t('contribute.noTechTitle'))}</h3><p class="small">${esc(t('contribute.noTechBody'))}</p><p style="margin:0"><a class="button" href="#/report">${esc(t('nav.report'))}</a></p></div>
      <div class="card"><h3>${esc(t('contribute.techTitle'))}</h3><p class="small">${esc(t('contribute.techBody'))}</p><p style="margin:0">${REPO_URL ? ext(REPO_URL, t('contribute.openGithub')) : `<span class="muted small">${esc(t('contribute.repoSoon'))}</span>`}</p></div>
    </div>
    <h2>${esc(t('contribute.waysTitle'))}</h2>
    <div class="row-2">${ways.map((w) => `<div class="card"><h3>${esc(t(`contribute.${w}.title`))}</h3><p class="small" style="margin:0">${esc(t(`contribute.${w}.body`))}</p></div>`).join('')}</div>
    <h2>${esc(t('contribute.sourceRulesTitle'))}</h2>
    <ul>${['s1', 's2', 's3', 's4', 's5'].map((k) => `<li>${esc(t(`contribute.${k}`))}</li>`).join('')}</ul>
    <h2>${esc(t('contribute.rulesTitle'))}</h2>
    <ul>${['c1', 'c2', 'c3', 'c4'].map((k) => `<li>${esc(t(`contribute.${k}`))}</li>`).join('')}</ul>`;
}

function viewAbout() {
  setTitle(t('nav.about'));
  main.innerHTML = `
    <h1>${esc(t('about.title'))}</h1>
    <p class="lead">${esc(t('about.lead', { site: SITE_NAME }))}</p>
    <h2>${esc(t('about.indepTitle'))}</h2>
    <ul>${['i1', 'i2', 'i3', 'i4'].map((k) => `<li>${esc(t(`about.${k}`))}</li>`).join('')}</ul>
    <h2>${esc(t('about.whoTitle'))}</h2>
    <p>${esc(t('about.who'))}</p>
    <h2>${esc(t('about.licTitle'))}</h2>
    <p>${tm('about.lic', { link: `<a href="#/method">${esc(t('nav.method'))}</a>` })}</p>`;
}
