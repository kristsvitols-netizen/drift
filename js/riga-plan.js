// A lap of Riga in numbers: from the station along Satekles and Valmieras iela, round the triangle at Tallinas iela, back to Matīsa iela,
// then Aleksandra Čaka and Marijas iela. No drawing in here, so the plan can be checked in Node.
// Part of Valmieras iela is driven twice, once each way, so one place on the road can be two places on the lap.
import { trackLine } from './track-line.js';
import { ROUTE, STREETS, HOUSES, SIDES } from './riga-data.js';

const pairs = l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i] / 10, l[i + 1] / 10]); return o; };
export const HALF = 6.3, KERB = .11, OPEN = 9.7;      // half the carriageway, height of the pavement, and where barriers stand if there is no house
const T = trackLine(pairs(ROUTE), 12, 1320);
export const { PATH, N, LEN, DS, wrap, pathAt, dirAt, beside, bendAt, locate } = T;
export const START = 90, roadY = () => 0, RAMPS = [], HILLS = false;
// Houses with their corners in the same order: the wall from one corner to the next looks outwards.
export const houses = HOUSES.map(([h, ...c]) => { let p = pairs(c), a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }); if (a > 0) p = p.reverse(); return { h: h / 10, p, area: Math.abs(a / 2) }; });
export const sides = SIDES.map(pairs);

// ---------- Where the lap passes close to itself ----------
// For every fourth point: a point of the other pass within 32 m, or -1.
const OTHER = new Int16Array(Math.ceil(N / 4)).fill(-1), apart = (a, b) => { const d = Math.abs(a - b) % N; return Math.min(d, N - d); };
for (let i = 0; i < OTHER.length; i++) { const [x, z] = PATH[i * 4]; let best = 32 ** 2; for (let k = 0; k < N; k += 3) if (apart(i * 4, k) > 70) { const d = (PATH[k][0] - x) ** 2 + (PATH[k][1] - z) ** 2; if (d < best) { best = d; OTHER[i] = k; } } }
// The place on the other pass, or null.
export function twin(x, z, s) {
  let k = OTHER[Math.floor(wrap(Math.round(s / DS)) / 4)]; if (k < 0) return null;
  let at = T.beginAt(k, x, z); for (let r = 0; r < 4; r++) { const q = Math.round(at.s / DS); if (Math.abs(q - k) < 8) break; k = q; at = T.beginAt(k, x, z); }
  return apart(Math.round(at.s / DS), Math.round(s / DS)) > 24 ? at : null;
}
const gap = (a, b) => { const d = Math.abs(a - b) % LEN; return Math.min(d, LEN - d); };
// How far along the lap a car is that was at `before` a moment ago.
export function follow(x, z, before) { const a = locate(x, z), b = twin(x, z, a.s); return b && before != null && Math.abs(b.d) < 16 && gap(b.s, before) < gap(a.s, before) ? b : a; }

// ---------- The edges ----------
// How far the car can go from the middle, on each side at every other metre: up to the houses, or to a barrier where a side street opens.
const M = Math.round(LEN / 2), bin = s => ((Math.round(s / LEN * M) % M) + M) % M, near = [new Float32Array(M).fill(99), new Float32Array(M).fill(99)];
for (const { p } of houses) p.forEach((a, i) => {
  const b = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .7);
  for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, at = locate(x, z); for (const o of [at, Math.abs(at.d) < 34 ? twin(x, z, at.s) : null]) if (o) { const q = near[o.d > 0 ? 0 : 1], j = bin(o.s); q[j] = Math.min(q[j], Math.abs(o.d)); } }
});
export const HOUSED = near.map(q => q.map((_, i) => { const m = Math.min(q[i], q[(i + 1) % M], q[(i + M - 1) % M]); return m < 13 ? m : 0; }));
const EDGE = HOUSED.map(q => { const e = q.map(v => v ? v - .12 : OPEN); for (let r = 0; r < 2; r++) { for (let i = 0; i < 2 * M; i++) { const j = i % M, k = (j + 1) % M; e[k] = Math.min(e[k], e[j] + 1); } for (let i = 2 * M; i > 0; i--) { const j = i % M, k = (j + M - 1) % M; e[k] = Math.min(e[k], e[j] + 1); } } return e; });
export const edgeAt = (s, d) => { const e = EDGE[d > 0 ? 0 : 1], f = ((s / LEN * M) % M + M) % M, i = Math.floor(f), k = f - i; return e[i] * (1 - k) + e[(i + 1) % M] * k; };
export const housedAt = (s, d) => HOUSED[d > 0 ? 0 : 1][bin(s)];
const over = ({ s, d }) => Math.abs(d) - edgeAt(s, d);
export const outside = (x, z) => { const a = locate(x, z), b = twin(x, z, a.s); return b ? Math.min(over(a), over(b)) : over(a); };
// Metres from the edge of the carriageway; negative on it.
export const offRoad = (x, z) => { const a = locate(x, z), b = twin(x, z, a.s); return Math.min(Math.abs(a.d), b ? Math.abs(b.d) : 99) - HALF; };
export const groundY = (x, z) => { const a = offRoad(x, z); return a <= 0 ? 0 : KERB * Math.min(1, a / .3); };
export const streetAt = s => { let n = STREETS[0][1]; for (const [a, name] of STREETS) if (s >= a) n = name; return n; };
export const SPAWN = (() => { const s = START - 24, [x, z] = pathAt(s), [tx, tz] = dirAt(s); return { x, z, h: Math.atan2(tx, tz) }; })();
export const BOUNDS = { x0: -800, x1: 1318, z0: -600, z1: 510 };
