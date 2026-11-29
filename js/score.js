// The scoring formula. It is the same for every country, and it uses only
// sources whose licenses allow combining them: World Bank WGI (CC BY 4.0) and
// V-Dem (CC BY-SA 4.0). See the methodology page for the reasoning.
// Names and explanations shown to visitors live in locales/*.json
// under factor.<id>.name / factor.<id>.explains and level.<id>.

// Version of the scoring method. Change it whenever the formula, weights, thresholds or
// sources change, and describe the change in CHANGELOG.md, so every score can be traced
// to the method that produced it.
export const METHOD_VERSION = '1.1.0';

// Each factor uses one or more sources. WGI estimates run from about -2.5 (worst)
// to +2.5 (best), 0 being the world average. V-Dem indices run from 0 (clean) to 1 (corrupt).
export const FACTORS = [
  { id: 'abuse', indicator: 'GOV_WGI_CC', indicatorName: 'Control of Corruption', vdem: 'overall', vdemName: 'Political Corruption Index' },
  { id: 'checks', indicator: 'GOV_WGI_RL', indicatorName: 'Rule of Law' },
  { id: 'hidden', indicator: 'GOV_WGI_VA', indicatorName: 'Voice and Accountability' },
];

// Thresholds, relative to the world average (WGI risk 50 = estimate 0).
export const LEVELS = [
  { max: 30, id: 'low', tone: 'good' },
  { max: 50, id: 'moderate', tone: 'mid' },
  { max: 65, id: 'high', tone: 'bad' },
  { max: Infinity, id: 'veryHigh', tone: 'worst' },
];
export const UNKNOWN = { id: 'unknown', tone: 'unknown' };

// How far apart two sources can be (in risk points) and still "agree".
export const AGREEMENT = { agree: 12.5, partly: 18 };

const clamp = (x) => Math.max(0, Math.min(100, x));

// WGI estimate -> risk 0..100 (higher = more risk).
export function toRisk(estimate) {
  return clamp(((2.5 - estimate) / 5) * 100);
}

// V-Dem index (0..1, 1 = most corrupt) -> risk 0..100.
export function vdemToRisk(v) {
  return clamp(v * 100);
}

// 90% margin of error in risk points, from the WGI standard error.
export function marginOfError(standardError) {
  return (1.645 * standardError / 5) * 100;
}

export function level(risk) {
  if (risk == null || Number.isNaN(risk)) return UNKNOWN;
  return LEVELS.find((l) => risk < l.max);
}

export function agreement(a, b) {
  if (a == null || b == null) return null;
  const d = Math.abs(a - b);
  return d < AGREEMENT.agree ? 'agree' : d < AGREEMENT.partly ? 'partly' : 'disagree';
}

// wgi: { GOV_WGI_CC: { est, se, year }, ... } and vdem: { overall, executive, public, year } for one country.
export function scoreCountry(wgi, vdem) {
  const factors = FACTORS.map((f) => {
    const d = wgi?.[f.indicator];
    const wgiRisk = d?.est != null ? toRisk(d.est) : null;
    const vdemRisk = f.vdem && vdem?.[f.vdem] != null ? vdemToRisk(vdem[f.vdem]) : null;
    const parts = [wgiRisk, vdemRisk].filter((x) => x != null);
    if (!parts.length) return { ...f, risk: null, level: UNKNOWN };
    const risk = parts.reduce((s, x) => s + x, 0) / parts.length;
    return {
      ...f,
      estimate: d?.est ?? null,
      year: d?.year ?? vdem?.year ?? null,
      wgiRisk,
      vdemRisk,
      vdemValue: f.vdem ? vdem?.[f.vdem] ?? null : null,
      vdemYear: vdem?.year ?? null,
      sources: parts.length,
      agreement: agreement(wgiRisk, vdemRisk),
      risk,
      // A margin of error is published only by the World Bank; show it when it's the only source.
      margin: parts.length === 1 && wgiRisk != null && d.se != null ? marginOfError(d.se) : null,
      level: level(risk),
    };
  });
  const known = factors.filter((f) => f.risk != null);
  // Overall needs at least 2 of the 3 factors; otherwise it is Unknown.
  const overall = known.length >= 2 ? known.reduce((s, f) => s + f.risk, 0) / known.length : null;
  return { factors, overall, level: level(overall), factorsUsed: known.length, year: known[0]?.year ?? null };
}

// How corrupt the branch a position belongs to is, 0..1, from V-Dem.
// Falls back to the country's overall risk when V-Dem has no data.
export function branchCorruption(branch, vdem, countryRisk) {
  const v = vdem?.[branch] ?? vdem?.overall;
  if (v != null) return { value: v, from: vdem?.[branch] != null ? branch : 'overall' };
  if (countryRisk != null) return { value: countryRisk / 100, from: 'country' };
  return { value: null, from: null };
}

// Unchecked power of a position, 0..10: how much it controls x how corrupt its branch is.
export function uncheckedPower(positionPower, corruption) {
  if (corruption == null) return null;
  return positionPower * corruption;
}

export function powerLevel(v) {
  if (v == null) return UNKNOWN;
  if (v < 2.5) return LEVELS[0];
  if (v < 5) return LEVELS[1];
  if (v < 7.5) return LEVELS[2];
  return LEVELS[3];
}
