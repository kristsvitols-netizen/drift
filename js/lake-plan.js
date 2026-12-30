// The frozen lake in numbers: a ploughed track on the ice, with low banks of snow you can break through and open ice all round.
// No drawing in here, so the plan can be checked in Node.
import { lerp, sm, fbm } from './maths.js';
import { trackLine } from './track-line.js';

const PTS = [[-128, -112], [-40, -116], [50, -114], [122, -104], [172, -66], [182, -8], [146, 28], [98, 12], [66, -36], [16, -62], [-34, -44], [-36, 6], [16, 36], [84, 56], [130, 88], [104, 126], [36, 128], [-34, 104], [-84, 62], [-132, 84], [-178, 62], [-184, 6], [-138, -20], [-126, -54], [-172, -84]];
export const HALF = 7.4, EDGE = 10.4, OPEN = true;
export const { PATH, N, LEN, DS, pathAt, dirAt, beside, bendAt, locate } = trackLine(PTS);
export const LAKE = { x: 0, z: 6, rx: 252, rz: 184 };
export const inLake = (x, z) => (1 - Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)) * 170 + 22 * (fbm(x * 0.02 + 4, z * 0.02, 3) - 0.5);   // roughly metres inside the shore
export const zone = (s, a, b, w = 14) => { const m = (a + b) / 2, h = (b - a) / 2, q = Math.abs(((s - m) % LEN + LEN * 1.5) % LEN - LEN / 2); return 1 - sm(q, h - w, h + w); };
export const START = 70, DARK = [200, 0], roadY = () => 0;                   // no dark stretch here
const bank = a => sm(a, HALF - .1, HALF + .9) * (1 - sm(a, HALF + 1.5, HALF + 3.4));

export function ground(x, z, at = locate(x, z)) {
  const e = inLake(x, z), a = Math.abs(at.d); let y = -.5;
  if (e < 4) {
    const out = Math.max(Math.abs(x) - 262, Math.abs(z) - 200, 0);
    y = .35 + 1.5 * sm(-e, 0, 16) + sm(-e, 8, 70) * 9 * fbm(x * .013, z * .013 + 3, 3) + .7 * (fbm(x * .3, z * .3, 3) - .4) + .0016 * out * out + .05 * out;
    y = lerp(Math.max(.05, y), -.5, sm(e, -5, 3));
  }
  const b = bank(a); return b > 0 ? Math.max(y, -.5 + b * (.95 + .5 * (fbm(x * .5, z * .5, 3) - .4) + .25 * (fbm(x * 2.1 + 9, z * 2.1, 2) - .5))) : y;
}
export const groundY = (x, z) => Math.max(0, ground(x, z));
export const outside = (x, z) => -1.5 - inLake(x, z);                        // only the shore stops you
export const deepSnow = (x, z) => bank(Math.abs(locate(x, z).d));
export const onIce = (x, z) => 1 - deepSnow(x, z);
export const SPAWN = (() => { const s = START - 26, [x, z] = pathAt(s), [tx, tz] = dirAt(s); return { x, z, h: Math.atan2(tx, tz) }; })();
export const BOUNDS = { x0: -258, x1: 258, z0: -184, z1: 196 };
