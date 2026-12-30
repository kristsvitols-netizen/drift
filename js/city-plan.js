// Where everything in the city lies: roads, raised pavements and heights. No three.js in here.
export const ROAD = 18, HALF = ROAD / 2, CORNER = 10, KERB = 0.11;
export const XS = [-150, -50, 50, 150];              // centre lines of the four streets running along z
export const ZS = [-138, -46, 46, 138];              // centre lines of the four avenues running along x
export const EDGE = { x0: -163, x1: 163, z0: -151, z1: 151 };   // inner face of the outer barriers
export const ROUND = { x: 50, z: 46, outer: 25, inner: 8 };
export const PLAZA = { x0: 59, x1: 141, z0: -37, z1: 37 };
export const SPAWN = { x: -128, z: -42.5, h: Math.PI / 2 };

let seed = 4711;
export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export const range = (a, b) => a + (b - a) * rnd();
export const pick = list => list[rnd() * list.length | 0];

// City blocks. The plaza block has no raised ground of its own, only two planted strips.
export const blocks = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
  const b = { i, j, x0: XS[i] + HALF, x1: XS[i + 1] - HALF, z0: ZS[j] + HALF, z1: ZS[j + 1] - HALF, r: CORNER };
  b.plaza = i === 2 && j === 1;
  blocks.push(b);
}
export const strips = [
  { x0: 59, x1: 63.5, z0: -22, z1: 14, r: 2.2 }, { x0: 136.5, x1: 141, z0: -22, z1: 22, r: 2.2 },
];
export const raised = [...blocks.filter(b => !b.plaza), ...strips];

// Distance inside a rounded rectangle (positive inside), with the roundabout cut away.
function inside(b, x, z) {
  const qx = Math.abs(x - (b.x0 + b.x1) / 2) - (b.x1 - b.x0) / 2 + b.r, qz = Math.abs(z - (b.z0 + b.z1) / 2) - (b.z1 - b.z0) / 2 + b.r;
  const d = b.r - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
  return Math.min(d, Math.hypot(x - ROUND.x, z - ROUND.z) - ROUND.outer);
}
const OUT = { x0: XS[0] - HALF, x1: XS[3] + HALF, z0: ZS[0] - HALF, z1: ZS[3] + HALF, r: CORNER };
export function kerbDistance(x, z) {
  let d = ROUND.inner - Math.hypot(x - ROUND.x, z - ROUND.z);
  for (const b of raised) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) d = Math.max(d, inside(b, x, z));
  const qx = Math.abs(x) - OUT.x1 + OUT.r, qz = Math.abs(z) - OUT.z1 + OUT.r;
  return Math.max(d, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - OUT.r);
}
export const groundY = (x, z) => KERB * Math.min(1, Math.max(0, kerbDistance(x, z) / 0.3));

// Outline of a raised area as [x, z] points, anticlockwise seen from above with x right and z up.
export function outline(b) {
  const pts = [], arc = (cx, cz, r, a0, a1, n) => { for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  const q = Math.PI / 2, corners = [[b.x1 - b.r, b.z1 - b.r, 0], [b.x0 + b.r, b.z1 - b.r, q], [b.x0 + b.r, b.z0 + b.r, 2 * q], [b.x1 - b.r, b.z0 + b.r, 3 * q]];
  corners.forEach(([cx, cz, a], k) => {
    const px = k === 0 || k === 3 ? b.x1 : b.x0, pz = k < 2 ? b.z1 : b.z0;
    if (!b.plaza && b.r === CORNER && Math.hypot(px - ROUND.x, pz - ROUND.z) < 14) {
      // This corner is the outside of the roundabout: an arc curving inwards.
      const side = Math.sqrt(ROUND.outer ** 2 - HALF ** 2), m = Math.atan2(HALF, side), base = Math.atan2(pz - ROUND.z, px - ROUND.x), h = Math.PI / 4 - m;
      const at = a => [ROUND.x + Math.cos(a) * ROUND.outer, ROUND.z + Math.sin(a) * ROUND.outer], tip = s => {
        const p = at(base + s * h), q = at(base + s * (h - .16)), alongX = Math.abs(Math.abs(p[1] - ROUND.z) - HALF) < .01;   // round off the pointed ends
        const far = alongX ? [p[0] + Math.sign(p[0] - ROUND.x) * 4.5, p[1]] : [p[0], p[1] + Math.sign(p[1] - ROUND.z) * 4.5], out = [];
        for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; out.push([0, 1].map(c => far[c] * u * u + 2 * p[c] * u * t + q[c] * t * t)); } return out;
      };
      pts.push(...tip(1)); arc(ROUND.x, ROUND.z, ROUND.outer, base + h - .2, base - h + .2, 14); pts.push(...tip(-1).reverse());
    } else arc(cx, cz, b.r, a, a + q, 10);
  });
  return pts;
}
export function outerOutline() { return outline({ ...OUT, plaza: true }); }
