// The forest track in numbers: the road, its hills and crests, the frozen lake and the height of the ground.
// No drawing in here, so the plan can be checked in Node.
import { clamp, lerp, sm, fbm, rnd, noise } from './maths.js';
import { trackLine } from './track-line.js';
export { clamp, lerp, sm, fbm, rnd, noise };

// ---------- The road: a closed smooth line through these points ----------
const PTS = [[-105, -128], [-40, -132], [40, -122], [115, -130], [172, -112], [186, -62], [150, -28], [112, -4], [122, 42], [150, 78], [132, 122], [78, 134], [18, 118], [-8, 78], [18, 38], [30, -8], [4, -52], [-46, -58], [-70, -18], [-52, 34], [-58, 92], [-104, 132], [-160, 118], [-184, 68], [-160, 18], [-150, -30], [-184, -72], [-162, -118]];
export const HALF = 7.4, EDGE = 10.4;                  // half the ploughed width, and where the deep snow stops you
export const { PATH, N, LEN, DS, pathAt, dirAt, beside, bendAt, locate } = trackLine(PTS);
const X0 = -360, Z0 = -320;

// ---------- The lake, the hills and the crests ----------
export const LAKE = { x: 92, z: 112, rx: 92, rz: 50 };
export function inLake(x, z) {                        // roughly metres inside the shore, negative outside
  const u = (x - LAKE.x) / LAKE.rx, v = (z - LAKE.z) / LAKE.rz, r = Math.hypot(u, v); if (r > 2) return -40;
  return (1 - r) * 54 + 16 * (fbm(x * 0.03 + 4, z * 0.03, 3) - 0.5);
}
export const zone = (s, a, b, w = 14) => { const m = (a + b) / 2, h = (b - a) / 2, q = Math.abs(((s - m) % LEN + LEN * 1.5) % LEN - LEN / 2); return 1 - sm(q, h - w, h + w); };
const wetS = PATH.map((p, i) => i).filter(i => inLake(...PATH[i]) > 0), LA = Math.min(...wetS) * DS, LB = Math.max(...wetS) * DS;
export const ICE = [LA, LB], START = 45, DARK = [LEN * .69, LEN * .815], CRESTS = [165, LEN * .905];
const hills = s => { const q = s / LEN * Math.PI * 2; return 3.4 + 1.9 * Math.sin(2 * q + 0.6) + 1.2 * Math.sin(5 * q + 2) + 0.5 * Math.sin(11 * q); };
export const roadY = s => {
  let y = hills(s) * (1 - zone(s, LA - 22, LB + 22, 34)) + 0.06;
  for (const c of CRESTS) { const q = ((s - c) % LEN + LEN * 1.5) % LEN - LEN / 2; y += 1.15 * Math.exp(-((q / 9.5) ** 2)); }
  return y;
};
// Away from the road the ground follows a smooth average of the road's height, so it has no steps.
const B = 8, BX = 92, BZ = 82, base = new Float32Array(BX * BZ);
for (let j = 0; j < BZ; j++) for (let i = 0; i < BX; i++) { const x = X0 + i * B, z = Z0 + j * B; let a = 0, w = 0; for (let k = 0; k < N; k += 6) { const q = 1 / (60 + (PATH[k][0] - x) ** 2 + (PATH[k][1] - z) ** 2) ** 2; a += q * roadY(k * DS); w += q; } base[j * BX + i] = a / w; }
function baseAt(x, z) { const u = clamp((x - X0) / B, 0, BX - 1.01), v = clamp((z - Z0) / B, 0, BZ - 1.01), i = Math.floor(u), j = Math.floor(v), q = k => base[k]; return lerp(lerp(q(j * BX + i), q(j * BX + i + 1), u - i), lerp(q(j * BX + BX + i), q(j * BX + BX + i + 1), u - i), v - j); }

export function ground(x, z, at = locate(x, z)) {
  const { s, d } = at, a = Math.abs(d), e = inLake(x, z), up = sm(a, HALF - 0.1, HALF + 1.5), down = sm(a, HALF + 1.7, HALF + 5);
  let y = a < HALF + .6 ? roadY(s) : a < HALF + 7.6 ? lerp(roadY(s), baseAt(x, z), sm(a, HALF + .6, HALF + 7.6)) : baseAt(x, z);
  y -= 0.03 * Math.min(1, a / HALF) ** 2;
  if (up > 0) {
    const lump = fbm(x * 0.5, z * 0.5, 4), clod = fbm(x * 2.1 + 9, z * 2.1, 2);
    y += up * (0.55 + 0.8 * (lump - 0.4) + 0.28 * (clod - 0.5) * (1 - down)) * (1 - 0.35 * down);
    y += sm(a, HALF + 2.6, HALF + 17) * 2.4 * (fbm(x * 0.05 + 5, z * 0.05, 4) - 0.42) + sm(a, 20, 60) * 5 * (fbm(x * 0.013, z * 0.013 + 3, 3) - 0.42);
    const out = Math.max(Math.abs(x) - 205, Math.abs(z) - 155, 0); y += 0.0016 * out * out + 0.05 * out;
  }
  y = Math.max(y, 0.05);
  return e > -7 ? lerp(y, -0.5, sm(e, -6, 3)) : y;
}
export const groundY = (x, z) => { const at = locate(x, z), y = ground(x, z, at); return y < 0 ? 0 : y; };
// How far a point is outside the drivable area, in metres. Below zero is fine.
export const outside = (x, z) => Math.min(Math.abs(locate(x, z).d) - EDGE, -1.5 - inLake(x, z));
export const deepSnow = (x, z) => inLake(x, z) > -1 ? 0 : sm(Math.abs(locate(x, z).d), HALF + 0.1, HALF + 1.8);
export const onIce = (x, z) => sm(inLake(x, z), 0, 2);
export const SPAWN = (() => { const s = START - 26, [x, z] = pathAt(s), [tx, tz] = dirAt(s); return { x, z, h: Math.atan2(tx, tz) }; })();
export const BOUNDS = { x0: -230, x1: 230, z0: -180, z1: 190 };
