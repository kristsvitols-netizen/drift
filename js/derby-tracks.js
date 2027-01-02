// The derby on every other map: boxes stand along the road, and the rivals chase you round it.
import * as THREE from 'three';
import { rnd } from './maths.js';
import { stacker } from './derby-boxes.js';
import { createFight, wayfinder } from './derby-fight.js';
import { XS, ZS, ROUND } from './city-plan.js';

// Metres into something solid: the edge of the road or of the map, a house, a tree. Only what stands near is looked at.
function solids(world) {
  const CELL = 12, cells = new Map(), key = (i, j) => i * 4096 + j, near = (x0, x1, z0, z1, it) => { for (let i = Math.floor((x0 - 3) / CELL); i <= Math.floor((x1 + 3) / CELL); i++) for (let j = Math.floor((z0 - 3) / CELL); j <= Math.floor((z1 + 3) / CELL); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); } };
  for (const b of world.boxes) near(b.x0, b.x1, b.z0, b.z1, { b }); for (const p of world.circles) near(p.x - p.r, p.x + p.r, p.z - p.r, p.z + p.r, { p });
  const B = world.bounds; return (x, z) => {
    let d = world.outside ? world.outside(x, z) : -99; d = Math.max(d, B.x0 - x, x - B.x1, B.z0 - z, z - B.z1);
    for (const { b, p } of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) { if (p) { d = Math.max(d, p.r - Math.hypot(x - p.x, z - p.z)); continue; } const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1); d = Math.max(d, -Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0)); } return d;
  };
}
// One stack across the road at (x, z); `turn` is square to it. Returns how far it reaches.
function stack(L, k, x, z, turn) { if (k % 5 === 0) { L.pyramid(x, z, 3); return 1.6; } if (k % 5 === 2) { L.wall(x, z, turn, 5, 4); return 2.3; } if (k % 5 === 4) { L.wall(x, z, turn, 4, 3); return 1.9; } L.tower(x, z, k % 5 === 1 ? 3 : 2); return 1.1; }

export function trackFight(world, env) {
  const group = new THREE.Group(), outside = solids(world), ground = world.groundY, T = world.track, start = world.spawn, R = rnd(4242), sign = Math.sign, L = stacker(91, ground), snowy = !!world.snow;
  const clear = (x, z, r) => outside(x, z) < -r && [0, 1, 2, 3, 4, 5].every(i => outside(x + Math.cos(i * 1.05) * r, z + Math.sin(i * 1.05) * r) < -.25), common = { outside, ground, layout: L.list, far: 95, lost: 150, mu: snowy ? 4.6 : 8, dusty: !!world.dry && !!world.looseAll, soil: snowy ? .02 : .004, tint: snowy ? 'snow' : 'road' };
  if (T) {
    const { LEN, HALF } = T, from = T.START ?? 0, short = d => ((d + LEN / 2) % LEN + LEN) % LEN - LEN / 2, at = (s, d) => T.beside(((s % LEN) + LEN) % LEN, d), air = s => T.onRamp?.(s, 14) || T.inFlight?.(s);
    const step = Math.max(38, LEN / 62); for (let s = 34, k = 0; s < LEN - 26; s += step, k++) { const q = (from + s) % LEN; if (air(q)) continue; const d = (R() - .5) * 2 * (HALF - 2.6), [x, z] = at(q, d), [tx, tz] = T.dirAt(q); if (clear(x, z, 2.3)) stack(L, k, x, z, Math.atan2(tx, tz)); }
    const post = (s, d, back) => { const q = ((s % LEN) + LEN) % LEN, [x, z] = at(q, d), [tx, tz] = T.dirAt(q); return [x, z, Math.atan2(tx * back, tz * back)]; };
    return { group, solid: outside, fight: createFight(group, env, { ...common, top: snowy ? 26 : 36, posts: [post(from + 44, 2, -1), post(from + 70, -2.4, -1), post(from - 46, 0, 1)],
      // Close by it goes straight for its target; further away it follows the road, the shorter way round.
      aim(b, t, dist) { if (dist < 16) return null; const a = T.locate(b.x, b.z), way = short(T.locate(t.x, t.z).s - a.s); if (Math.abs(way) < 14) return null; return at(a.s + sign(way) * Math.min(Math.abs(way), 9 + Math.abs(b.u) * .75), (b.i - 1) * Math.min(2.2, HALF - 3)); },
      // It comes back round the next bend: ahead of a car that is moving, behind one that isn't sure.
      again(b, me) { const l = T.locate(me.x, me.z), [tx, tz] = T.dirAt(l.s), v = me.vx * tx + me.vz * tz, ahead = Math.random() < .75 ? 1 : -1, dir = v < -2 ? -1 : 1, s = l.s + dir * ahead * (75 + Math.random() * 35); if (air(((s % LEN) + LEN) % LEN)) return null; const p = post(s, (Math.random() - .5) * 5, -dir * ahead); return outside(p[0], p[1]) < -1.2 ? p : null; } }) };
  }
  // The city: stacks along the streets, and a way from crossing to crossing.
  const out = [], nodes = []; for (const x of XS) for (const z of ZS) { const round = Math.hypot(x - ROUND.x, z - ROUND.z) < 5; if (round) for (const [a, b] of [[17, 0], [-17, 0], [0, 17], [0, -17], [12, 12], [-12, 12], [12, -12], [-12, -12]]) nodes.push([x + a, z + b]); else nodes.push([x, z]); }
  let k = 0; const put = (x, z, turn) => { const o = (R() - .5) * 8; x += turn ? 0 : o; z += turn ? o : 0; if (Math.hypot(x - start.x, z - start.z) < 16 || !clear(x, z, 2.6)) return; stack(L, k++, x, z, turn); out.push([x, z]); };
  for (const x of XS) for (let j = 0; j < 3; j++) for (const f of [.28, .5, .72]) put(x, ZS[j] + (ZS[j + 1] - ZS[j]) * f, 0); for (const z of ZS) for (let i = 0; i < 3; i++) for (const f of [.24, .5, .76]) put(XS[i] + (XS[i + 1] - XS[i]) * f, z, Math.PI / 2);
  const spots = []; for (const x of XS) for (let j = 0; j < 3; j++) { const z = (ZS[j] + ZS[j + 1]) / 2 + 9; spots.push([x + 3, z, 0], [x - 3, z, Math.PI]); } for (const z of ZS) for (let i = 0; i < 3; i++) { const x = (XS[i] + XS[i + 1]) / 2 + 11; spots.push([x, z + 3, Math.PI / 2], [x, z - 3, -Math.PI / 2]); } const free = spots.filter(([x, z]) => clear(x, z, 2.2)), by = p => free.map(q => [Math.hypot(q[0] - p.x, q[1] - p.z), q]).filter(([d]) => d > 45 && d < 125).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  const first = by(start), route = wayfinder(nodes, outside, 1.2);
  return { group, solid: outside, fight: createFight(group, env, { ...common, top: 28, posts: [first[0], first[2], first[4]], aim: route, again(b, me) { const l = by(me); return l[Math.random() * Math.min(6, l.length) | 0] ?? null; } }) };
}
