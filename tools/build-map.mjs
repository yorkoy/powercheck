// Builds data/world-map.json, the compact world map used on the home page, from
// Natural Earth's public-domain 1:110m countries file.
//
// Usage: node tools/build-map.mjs path/to/ne_110m_admin_0_countries.geojson
// Source: https://github.com/nvkelso/natural-earth-vector (geojson/ne_110m_admin_0_countries.geojson)
//
// Projection: Equal Earth (keeps country areas comparable). Outlines are simplified
// (Douglas-Peucker) and rounded so the file stays small. Antarctica is left out.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const input = process.argv[2];
if (!input) { console.error('Give the path to ne_110m_admin_0_countries.geojson'); process.exit(1); }

const raw = await readFile(input);
const geo = JSON.parse(raw.toString('utf8'));

// Codes that differ from the World Bank's (the site's country list).
const ALIASES = { KOS: 'XKX' };
const codeOf = (p) => {
  for (const c of [p.ISO_A3, p.ISO_A3_EH, p.ADM0_A3]) if (/^[A-Z]{3}$/.test(c ?? '')) return ALIASES[c] ?? c;
  return null;
};

// Equal Earth projection (Šavrič, Patterson & Jenny, 2018).
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
function project([lon, lat]) {
  const l = (lon * Math.PI) / 180, p = (lat * Math.PI) / 180;
  const t = Math.asin(M * Math.sin(p)), t2 = t * t, t6 = t2 * t2 * t2;
  const x = (l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, -y];
}

// Douglas-Peucker simplification on projected points.
function simplify(points, tol) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / len;
      if (d > best) { best = d; idx = i; }
    }
    if (best > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}
// Closed rings start and end on the same point, which would make every distance zero:
// split the ring at its farthest point and simplify the two halves.
function simplifyRing(ring, tol) {
  const open = ring.slice(0, -1);
  if (open.length < 4) return ring;
  let far = 1, best = -1;
  for (let i = 1; i < open.length; i++) { const d = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]); if (d > best) { best = d; far = i; } }
  const a = simplify(open.slice(0, far + 1), tol), b = simplify([...open.slice(far), open[0]], tol);
  return [...a, ...b.slice(1)];
}
const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length]; return s + x * ny - nx * y; }, 0) / 2);

// Project everything first to find the bounds.
const WIDTH = 1000, TOL = 0.35, MIN_AREA = 0.6;
const features = geo.features.filter((f) => codeOf(f.properties) && codeOf(f.properties) !== 'ATA');
const projected = features.map((f) => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return { iso3: codeOf(f.properties), name: f.properties.NAME_EN || f.properties.NAME, polys: polys.map((poly) => poly.map((ring) => ring.map(project))) };
});
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (const c of projected) for (const poly of c.polys) for (const ring of poly) for (const [x, y] of ring) {
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const scale = WIDTH / (maxX - minX);
const HEIGHT = Math.ceil((maxY - minY) * scale);
const fit = ([x, y]) => [(x - minX) * scale, (y - minY) * scale];

const r1 = (v) => Math.round(v * 10) / 10;
const countries = projected.map((c) => {
  const parts = [];
  for (const poly of c.polys) for (const ring of poly) {
    let pts = simplifyRing(ring.map(fit), TOL).map(([x, y]) => [r1(x), r1(y)]);
    pts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (pts.length < 4 || area(pts) < MIN_AREA) continue;
    parts.push('M' + pts.slice(0, -1).map(([x, y]) => `${x} ${y}`).join('L') + 'Z');
  }
  return { iso3: c.iso3, name: c.name, d: parts.join('') };
}).filter((c) => c.d);

const out = {
  source: 'Natural Earth 1:110m Admin 0 countries (public domain)',
  sourceUrl: 'https://github.com/nvkelso/natural-earth-vector',
  sourceFile: { name: input.split(/[\\/]/).pop(), bytes: raw.length, sha256: createHash('sha256').update(raw).digest('hex') },
  projection: 'Equal Earth',
  viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
  countries,
};
const json = JSON.stringify(out);
await writeFile(new URL('../data/world-map.json', import.meta.url), json);
console.log(`Wrote data/world-map.json: ${countries.length} countries, ${Math.round(json.length / 1024)} KB, viewBox ${out.viewBox}`);
