// A closed road drawn as a smooth line through points, with the questions every track needs answered:
// where am I along it, how far from its middle, which way does it go and how sharply does it bend.
import { clamp, lerp } from './maths.js';

function curve(PTS, soft) {
  const out = [], n = PTS.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(k => PTS[(i + k + n) % n]), d = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
    const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), mix = (a, b, ta, tb, t) => [0, 1].map(k => (a[k] * (tb - t) + b[k] * (t - ta)) / (tb - ta));
    for (let k = 0; k < 60; k++) { const t = lerp(t1, t2, k / 60), A = mix(p0, p1, 0, t1, t), B = mix(p1, p2, t1, t2, t), C = mix(p2, p3, t2, t3, t); out.push(mix(mix(A, B, 0, t2, t), mix(B, C, t1, t3, t), t1, t2, t)); }
  }
  // Even steps of about a metre, with the corners softened a little.
  const run = [0]; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; run.push(run[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = run[out.length], N = Math.round(L); let P = [];
  for (let i = 0, k = 0; i < N; i++) { const s = i / N * L; while (run[k + 1] < s) k++; const f = (s - run[k]) / (run[k + 1] - run[k]), a = out[k], b = out[(k + 1) % out.length]; P.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]); }
  for (let r = 0; r < soft; r++) P = P.map((p, i) => [0, 1].map(k => (P[(i + N - 1) % N][k] + 2 * p[k] + P[(i + 1) % N][k]) / 4));
  return P;
}

// `area` is the half size of the square of land the road lies in.
export function trackLine(PTS, soft = 60, area = 0) {
  const PATH = curve(PTS, soft), N = PATH.length;
  const lens = PATH.map((p, i) => { const q = PATH[(i + 1) % N]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const LEN = lens.reduce((a, b) => a + b, 0), DS = LEN / N;
  const wrap = i => ((i % N) + N) % N;
  const pathAt = s => { const f = s / DS, i = Math.floor(f), k = f - i, a = PATH[wrap(i)], b = PATH[wrap(i + 1)]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };
  const dirAt = s => { const a = pathAt(s - 1.5), b = pathAt(s + 1.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // A point beside the road: d metres to the left of the middle, seen in the driving direction.
  const beside = (s, d) => { const [x, z] = pathAt(s), [tx, tz] = dirAt(s); return [x + tz * d, z - tx * d]; };
  const bendAt = s => { const a = dirAt(s - 6), b = dirAt(s + 6); return (a[1] * b[0] - a[0] * b[1]) / 12; };   // 1 / radius, positive turns left
  // Nearest road point, by a coarse table and a short search around its answer.
  const CELL = 6, X0 = area ? -area : -360, Z0 = area ? -area : -320, NX = area ? Math.ceil(area / 3) : 120, NZ = area ? NX : 107, near = new Int16Array(NX * NZ);
  // A long road: first the cells close to it, from the road outwards; the empty land between gets a rough answer.
  if (area > 1000) {
    const far = new Float32Array(NX * NZ).fill(1e9), R = 15;
    for (let k = 0; k < N; k += 2) { const [x, z] = PATH[k], ci = Math.floor((x - X0) / CELL), cj = Math.floor((z - Z0) / CELL); for (let j = Math.max(0, cj - R); j <= Math.min(NZ - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(NX - 1, ci + R); i++) { const d = (X0 + (i + .5) * CELL - x) ** 2 + (Z0 + (j + .5) * CELL - z) ** 2, q = j * NX + i; if (d < far[q]) { far[q] = d; near[q] = k; } } }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = j * NX + i; if (far[q] < 1e9) continue; for (let k = 0; k < N; k += 40) { const d = (PATH[k][0] - X0 - (i + .5) * CELL) ** 2 + (PATH[k][1] - Z0 - (j + .5) * CELL) ** 2; if (d < far[q]) { far[q] = d; near[q] = k; } } }
  } else for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL; let best = 1e9; for (let k = 0; k < N; k += 3) { const d = (PATH[k][0] - x) ** 2 + (PATH[k][1] - z) ** 2; if (d < best) { best = d; near[j * NX + i] = k; } } }
  // The place on the road near point number k.
  function locate(x, z) { const i = clamp(Math.floor((x - X0) / CELL), 0, NX - 1), j = clamp(Math.floor((z - Z0) / CELL), 0, NZ - 1); return beginAt(near[j * NX + i], x, z); }
  function beginAt(k, x, z) {
    let best = 1e9, m = k;
    for (let q = k - 9; q <= k + 9; q++) { const p = PATH[wrap(q)], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; m = q; } }
    const a = PATH[wrap(m - 1)], b = PATH[wrap(m + 1)], p = PATH[wrap(m)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz), dx = x - p[0], dz = z - p[1];
    const along = clamp((dx * tx + dz * tz) / l, -1, 1), side = Math.sign(dx * tz - dz * tx) || 1;
    return { s: ((m * DS + along) % LEN + LEN) % LEN, d: side * Math.sqrt(Math.max(0, best - along * along)) };
  }
  return { PATH, N, LEN, DS, wrap, pathAt, dirAt, beside, bendAt, locate, beginAt };
}
