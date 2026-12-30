// What stands out from the houses of Riga: gables over the front, bay windows, corner towers and dormers.
// A front is { a, b, l, ux, uz, nx, nz }: its two ends, its length, the way along it and the way out of it.
import { GROUND } from './city-facade.js';

const at = (f, t, y, out) => [f.a[0] + f.ux * t + f.nx * out, y, f.a[1] + f.uz * t + f.nz * out];
// Outline of a gable from left to right, for a width and a height of 1.
const arc = (n, x0, x1, y0, y1) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [(x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, y0 + Math.sin(a) * (y1 - y0)]; });
const SHAPES = {
  point: [[0, 0], [0, .12], [.44, .94], [.44, 1], [.56, 1], [.56, .94], [1, .12], [1, 0]],
  round: [[0, 0], [0, .3], ...arc(12, .04, .96, .3, 1), [1, .3], [1, 0]],
  bell: [[0, 0], [0, .2], [.1, .26], [.2, .42], [.24, .62], ...arc(8, .26, .74, .68, 1), [.76, .62], [.8, .42], [.9, .26], [1, .2], [1, 0]],
  step: [[0, 0], [0, .34], [.16, .34], [.16, .6], [.32, .6], [.32, .82], [.42, .82], [.42, 1], [.58, 1], [.58, .82], [.68, .82], [.68, .6], [.84, .6], [.84, .34], [1, .34], [1, 0]]
};
const PANE = [.03, .035, .045], LIT = [1.5, .95, .5];

function pane(S, G, f, t, y, w, h, out, trim, lit) {
  const q = (s, d, u, v) => [at(f, t - s, y - u, d), at(f, t + s, y - u, d), at(f, t + s, y + v, d), at(f, t - s, y + v, d)];
  S.quad(...q(w / 2 + .12, out + .015, h / 2 + .12, h / 2 + .14), trim); (lit ? G : S).quad(...q(w / 2, out + .03, h / 2, h / 2), lit ? LIT : PANE);
}
export function gable(S, G, f, t, y, w, h, shape, col, trim, roof, lit) {
  const deep = -Math.min(4.2, h * .9 + .6), out = .14;
  if (shape === 'belfry') {                                                 // a square bell tower on the front
    const box = (s, y0, y1, c) => { const p = [[t - s, out + .1], [t + s, out + .1], [t + s, out + .1 - 2 * s], [t - s, out + .1 - 2 * s]]; p.forEach((q, i) => { const r = p[(i + 1) % 4]; S.quad(at(f, q[0], y0, q[1]), at(f, r[0], y0, r[1]), at(f, r[0], y1, r[1]), at(f, q[0], y1, q[1]), c); }); S.quad(...p.map(q => at(f, q[0], y1, q[1])), c); return p; };
    box(w / 2, y - 1, y + h * .8, col); box(w / 2 + .2, y + h * .72, y + h * .8, trim); const p = box(w / 2 + .22, y + h * .8, y + h * .83, roof), top = at(f, t, y + h * 1.08, out + .1 - w / 2);
    p.forEach((q, i) => { const r = p[(i + 1) % 4]; S.quad(at(f, q[0], y + h * .83, q[1]), at(f, r[0], y + h * .83, r[1]), top, top, roof); }); for (const k of [-.24, .24]) pane(S, G, f, t + k * w, y + h * .5, w * .26, h * .3, out + .1, trim, false); return;
  }
  const P = SHAPES[shape].map(([u, v]) => [t + (u - .5) * w, y + v * h]);
  for (let i = 0; i + 1 < P.length; i++) {
    const [u0, v0] = P[i], [u1, v1] = P[i + 1]; if (u1 - u0 > 1e-4) S.quad(at(f, u0, y - .2, out), at(f, u1, y - .2, out), at(f, u1, v1, out), at(f, u0, v0, out), col);
    S.quad(at(f, u0, v0, out + .1), at(f, u1, v1, out + .1), at(f, u1, v1, -.25), at(f, u0, v0, -.25), trim);      // the coping
    S.quad(at(f, u0, v0 - .12, -.2), at(f, u1, v1 - .12, -.2), at(f, u1, v1 - .12, deep), at(f, u0, v0 - .12, deep), roof);
  }
  const wide = w > 5 ? [-.16, .16] : [0]; for (const k of wide) pane(S, G, f, t + k * w, y + Math.min(1.5, h * .4), Math.min(1.1, w * .2), Math.min(1.6, h * .42), out, trim, lit && k <= 0);
  if (h > 4) pane(S, G, f, t, y + h * .74, .6, .8, out, trim, false);
}
// A bay window from above the ground floor to y1.
export function bay(T, f, t, base, h, w, y1, style, seed, col, trim) {
  const d = .85, y0 = GROUND + .1, L = [t - w / 2, 0], R = [t + w / 2, 0], l = [t - w / 2 + .45, d], r = [t + w / 2 - .45, d], p = q => { const a = at(f, q[0], 0, q[1]); return [a[0], a[2]]; };
  T.walls.wall(...p(l), ...p(r), y0, y1, style, seed, col, 0, base, h); for (const [a, b] of [[L, l], [r, R]]) T.solid.quad(at(f, a[0], y0, a[1]), at(f, b[0], y0, b[1]), at(f, b[0], y1, b[1]), at(f, a[0], y1, a[1]), col);
  T.solid.quad(at(f, L[0], y0 - .5, 0), at(f, R[0], y0 - .5, 0), at(f, r[0], y0, d), at(f, l[0], y0, d), trim); T.solid.quad(at(f, l[0], y1, d), at(f, r[0], y1, d), at(f, R[0], y1 + .5, -.05), at(f, L[0], y1 + .5, -.05), trim);
  for (const [a, b, up] of [[L, l, 0], [r, R, 1]]) T.solid.quad(at(f, a[0], up ? y1 : y1 + .5, a[1]), at(f, b[0], up ? y1 + .5 : y1, b[1]), at(f, up ? R[0] : L[0], y1 + .5, 0), at(f, up ? R[0] : L[0], y1 + .5, 0), trim);
}
// A turned shape round (x, z): rings of [radius, height] with n sides.
function turned(S, x, z, rings, n, turn, col) {
  const p = (r, k) => [x + Math.cos(turn - k * 2 * Math.PI / n) * r, z + Math.sin(turn - k * 2 * Math.PI / n) * r];
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const [r0, y0, c] = rings[i], [r1, y1] = rings[i + 1], a = p(r0, k), b = p(r0, k + 1), e = p(r1, k + 1), g = p(r1, k); S.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [e[0], y1, e[1]], [g[0], y1, g[1]], c ?? col); }
}
// A tower on the corner (x, z) of a house whose walls are h high. `turn` is the way it looks: out over the crossing.
export function tower(T, x, z, turn, h, base, [shape, up, r, roof], style, seed, col, trim) {
  const cx = x - Math.cos(turn) * r * .62, cz = z - Math.sin(turn) * r * .62, square = shape === 'block' || shape === 'pagoda', n = square ? 4 : 8, t0 = turn + Math.PI / n, y1 = h + up, y0 = GROUND + .1, R = square ? r * 1.2 : r;
  const p = k => [cx + Math.cos(t0 - k * 2 * Math.PI / n) * R, cz + Math.sin(t0 - k * 2 * Math.PI / n) * R];
  for (let k = 0; k < n; k++) { const a = p(k), b = p(k + 1); T.walls.wall(...a, ...b, y0, y1, style, seed + k * .01, col, 0, 0, y1); }
  const S = T.solid, ring = (rings, c) => turned(S, cx, cz, rings, n, t0, c), eave = R + .35;
  ring([[R * .35, y0 - 1.5], [R, y0]], trim); ring([[R, y1 - .3], [eave, y1 - .1], [eave, y1 + .15], [R * .96, y1 + .15]], trim);
  if (shape === 'dome') ring([[R * .96, y1], [R * .98, y1 + R * .45], [R * .82, y1 + R * .85], [R * .5, y1 + R * 1.12], [R * .24, y1 + R * 1.22], [R * .24, y1 + R * 1.6], [R * .06, y1 + R * 1.8], [0, y1 + R * 2.2]], roof);
  else if (shape === 'spire') ring([[R * 1.1, y1], [R * .75, y1 + 1.1], [R * .42, y1 + 3.4], [.07, y1 + 7.4], [0, y1 + 8.4]], roof);
  else if (shape === 'pagoda') ring([[eave, y1 + .15], [R * .72, y1 + 1.2], [R * .5, y1 + 2.8], [R * .5, y1 + 3.1], [R * .42, y1 + 3.1], [R * .40, y1 + 4.1, trim], [R * .48, y1 + 4.1], [R * .2, y1 + 5.2], [0, y1 + 6.2]], roof);
  else if (shape === 'lantern') ring([[eave, y1 + .15], [R * .8, y1 + 1.0], [R * .5, y1 + 1.6], [R * .5, y1 + 1.6 + R * .8], [R * .62, y1 + 1.6 + R * .8], [R * .42, y1 + 1.6 + R * 1.25], [.08, y1 + 1.6 + R * 1.6], [0, y1 + 2.4 + R * 1.9]], roof);
  else if (shape === 'block') { ring([[R * .96, y1 + .15], [0, y1 + .16]], roof); ring([[R * .7, y1], [R * .7, y1 + 1.6], [R * .76, y1 + 1.6], [R * .76, y1 + 1.8], [0, y1 + 1.82]], col); }
  else ring([[R * .96, y1 + .15], [R * .96, y1 + .5], [0, y1 + .52]], roof);
}
// Windows in a steep roof, one over every second bay.
export function dormers(S, G, f, y, rise, run, bays, col, roof, skip, random) {
  const h = Math.min(1.5, rise * .62), w = 1.25; if (rise < 1.4) return;
  for (let k = 0; k < bays; k += 2) {
    const t = (k + .5 + (bays % 2 ? 0 : .5)) * f.l / bays; if (t < run + .8 || t > f.l - run - .8 || skip.some(([a, b]) => t > a - .9 && t < b + .9)) continue;
    const y0 = y + .35, y1 = y0 + h, o = -.35 * run / rise - .02, back = -(y1 + .2 - y) * run / rise - .1, L = t - w / 2, R = t + w / 2;
    S.quad(at(f, L, y0 - .3, o), at(f, R, y0 - .3, o), at(f, R, y1, o), at(f, L, y1, o), col); S.quad(at(f, L, y0 - .3, back), at(f, L, y0 - .3, o), at(f, L, y1, o), at(f, L, y1, back), col); S.quad(at(f, R, y0 - .3, o), at(f, R, y0 - .3, back), at(f, R, y1, back), at(f, R, y1, o), col);
    S.quad(at(f, L - .12, y1, o + .14), at(f, R + .12, y1, o + .14), at(f, R + .12, y1 + .2, back), at(f, L - .12, y1 + .2, back), roof); S.quad(at(f, L - .12, y1 - .12, o + .14), at(f, R + .12, y1 - .12, o + .14), at(f, R + .12, y1, o + .14), at(f, L - .12, y1, o + .14), roof);
    pane(S, G, f, t, y0 + h * .5 - .04, w - .44, h - .4, o, col.map(v => Math.min(.8, v * 1.3)), random() < .3);
  }
}
