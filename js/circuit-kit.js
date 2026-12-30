// A race track in numbers: the road, its kerbs, grass, gravel traps and the barriers round the outside.
// No drawing in here, so a plan can be checked in Node. `makePlan` turns a list of points into everything the game asks about a track.
import { clamp, lerp, sm, fbm } from './maths.js';
import { trackLine } from './track-line.js';

export function makePlan({ points: PTS, start: START, bounds, area = 0, terrain = null, jump = null, jumps = jump ? [jump] : [], name = 'circuit', stands = [], half = 8.5, pines = false }) {
const HALF = half, KERB = 1.25;                  // half the width of the asphalt, and how wide a kerb is
const T = trackLine(PTS, 60, area);
const { PATH, N, LEN, DS, wrap, pathAt, dirAt, beside, bendAt, locate } = T;

// ---------- Hills and the jump ----------
// `terrain(x, z)` is the height of the land; the road follows it, smoothed. Without it everything you drive on is flat.
// `jumps` are as wide as the road. A ramp is { s, up, down, h }, where `s` is the lip. With `gap` there are vans behind the lip, `roof` high:
// whoever flies too short drives over their roofs, and a landing ramp `land` long brings everybody down. { s, waves, long, h } is a row of bumps.
const RAMPS = jumps.map(j => j.waves ? { ...j, from: 0, to: j.waves * j.long } : { ...j, from: -j.up, to: j.gap ? j.gap + j.land : j.down });
const beyond = (j, s) => ((s - j.s) % LEN + LEN * 1.5) % LEN - LEN / 2;       // metres past the lip
const jumpAt = (s, more = 0) => RAMPS.find(j => { const q = beyond(j, s); return q > j.from - more && q < j.to + more; });
const onRamp = (s, more = 0) => !!jumpAt(s, more), inGap = s => { const j = jumpAt(s), q = j?.gap && beyond(j, s); return !!j?.gap && q > 0 && q < j.gap; };
// Where a fast car is in the air and can neither brake nor steer.
const inFlight = s => RAMPS.some(j => { const q = beyond(j, s); return !j.waves && q > 0 && q < (j.fly ?? 26); });
const rampY = s => {
  const j = jumpAt(s); if (!j) return 0; const q = beyond(j, s); if (j.waves) return j.h * (1 - Math.cos(q / j.long * Math.PI * 2)) / 2;
  if (q < 0) return j.h * (1 + q / j.up) ** 1.45; if (!j.gap) return j.h * (1 - sm(q, 0, j.down));
  return q < j.gap ? lerp(j.h, j.roof, Math.min(1, q / .6)) : j.roof * (1 - sm(q, j.gap, j.gap + j.land));
};

const smooth = (a, times, reach = 1) => { for (let r = 0; r < times; r++) a = a.map((v, i) => (a[wrap(i - reach)] + 2 * v + a[wrap(i + reach)]) / 4); return a; };
const spread = (a, back, on) => a.map((_, i) => { let m = 0; for (let k = -on; k <= back; k++) m = Math.max(m, a[wrap(i + k)]); return m; });
const at = (a, s) => { const f = s / DS, i = Math.floor(f); return lerp(a[wrap(i)], a[wrap(i + 1)], f - i); };
const BEND = smooth(PATH.map((_, i) => bendAt(i * DS)), 12), left = BEND.map(b => Math.max(0, b)), right = BEND.map(b => Math.max(0, -b));

const RISE = terrain ? smooth(PATH.map(([x, z]) => terrain(x, z)), 60, 2) : null;
const roadY = s => (RISE ? at(RISE, s) : 0) + rampY(s);
// Height of the land without kerbs, ramp and the hills behind the barriers.
const base = (x, z, l = locate(x, z)) => { if (!RISE) return 0; const a = Math.abs(l.d), y = at(RISE, l.s); return a < HALF + 2 ? y : lerp(y, terrain(x, z), sm(a, HALF + 2, HALF + 13)); };
// Kerbs: on the inside of every real corner, and on the outside where cars run wide coming out of it.
const kerbs = (inner, outer) => { const a = inner.map(b => b > 1 / 70 ? 1 : 0), out = outer.map((_, i) => Math.max(outer[wrap(i - 14)], outer[wrap(i - 22)]) > 1 / 55 && outer[i] < 1 / 45 ? 1 : 0); let k = spread(a.map((v, i) => Math.max(v, out[i])), 9, 9); k = k.map((_, i) => { let m = 1; for (let q = -7; q <= 7; q++) m = Math.min(m, k[wrap(i + q)]); return m; }); return smooth(k, 4); };   // short gaps are closed
const KL = kerbs(left, right), KR = kerbs(right, left);
const kerbAt = (s, d) => onRamp(s, 6) ? 0 : at(d > 0 ? KL : KR, s);
// Height across a kerb: a gentle ramp up, then a drop to the grass.
const kerbY = q => q <= 0 || q >= KERB ? 0 : .055 * sm(q, 0, .8) * (1 - sm(q, 1.05, KERB));

// Barriers: close on the straights, further away outside the corners, where a gravel trap slows you down first.
const trap = out => smooth(spread(out.map(b => clamp((b - 1 / 75) * 90)), 8, 26), 30);
const TL = trap(right), TR = trap(left);               // a left-hand corner runs wide to the right
const edge = (t, side) => {
  let e = t.map(v => HALF + 5 + 12 * v);
  // Where two parts of the track run close together the barrier must stay on its own side.
  e = e.map((v, i) => { while (v > HALF + 2.5 && Math.abs(locate(...beside(i * DS, side * (v + 1.2))).d) < v + .9) v -= .4; return v; });
  if (jumps.length) e = e.map((v, i) => onRamp(i * DS, 14) ? HALF + .8 : v);     // rails close to the ramp, so nobody hits it from the side
  for (let r = 0; r < 40; r++) e = e.map((v, i) => Math.min(v, (e[wrap(i - 1)] + 2 * v + e[wrap(i + 1)]) / 4));
  return e;
};
const EL = edge(TL, 1), ER = edge(TR, -1);
const edgeAt = (s, d) => at(d > 0 ? EL : ER, s);
const gravelAt = (s, d) => { const a = Math.abs(d), t = at(d > 0 ? TL : TR, s), e = edgeAt(s, d); return sm(t, .25, .5) * sm(a, HALF + 2.6, HALF + 3.6) * (1 - sm(a, e - 1.6, e - 1)); };
// The line good drivers take, dark with rubber: wide, in to the inside of the corner, and wide again.
const LINE = smooth(smooth(BEND, 40, 2).map(b => clamp(b * 190, -HALF + 1.7, HALF - 1.7)), 30, 2);
const lineAt = s => at(LINE, s);

// Metres outside the barrier; below zero is inside. The car can't go past it.
const outside = (x, z) => { const { s, d } = locate(x, z); return Math.abs(d) - edgeAt(s, d) + .35; };
function groundY(x, z) {
  const l = locate(x, z), { s, d } = l, a = Math.abs(d); if (a <= HALF || a < HALF + .9 && onRamp(s)) return roadY(s);
  if (a < HALF + KERB) return base(x, z, l) + kerbY(a - HALF) * kerbAt(s, d);
  return base(x, z, l) + land(x, z, a - edgeAt(s, d));
}
// Behind the barriers the ground rolls gently up into hills.
const FAR = [Math.max(-bounds.x0, bounds.x1) + 5, Math.max(-bounds.z0, bounds.z1) + 10];
const land = (x, z, past) => past < 8 ? 0 : sm(past, 8, 60) * 4.5 * Math.max(0, fbm(x * .012 + 3, z * .012, 3) - .3) + .0009 * Math.max(Math.abs(x) - FAR[0], Math.abs(z) - FAR[1], 0) ** 2;
// What is under a wheel: 0 asphalt or kerb, 1 grass, 2 gravel.
function under(x, z) {
  const { s, d } = locate(x, z), a = Math.abs(d); if (a < HALF + .1 + (KERB - .1) * kerbAt(s, d)) return 0;
  return gravelAt(s, d) > .5 ? 2 : 1;
}
const BOUNDS = bounds;
const SPAWN = (() => { const s = START - 24, [x, z] = pathAt(s), [tx, tz] = dirAt(s); return { x, z, h: Math.atan2(tx, tz) }; })();
// The barrier as it stands: a point beside the road, slid along the slope of `outside` until it is exactly on the edge.
function barrier(s, side, off = 0) {
  let [x, z] = beside(s, side * edgeAt(s, side));
  for (let r = 0; r < 6; r++) { const v = outside(x, z) - .35 - off, gx = (outside(x + .3, z) - outside(x - .3, z)) / .6, gz = (outside(x, z + .3) - outside(x, z - .3)) / .6, g = Math.max(.5, gx * gx + gz * gz); x -= clamp(v * gx / g, -1, 1); z -= clamp(v * gz / g, -1, 1); }
  return [x, z];
}
return { NAME: name, AREA: area, RAMPS, STANDS: [START + 14, ...stands], PINES: pines, HILLS: !!terrain || !!jumps.length, HALF, KERB, PATH, N, LEN, DS, wrap, pathAt, dirAt, beside, bendAt, locate, kerbAt, kerbY, edgeAt, gravelAt, lineAt, outside, groundY, base, roadY, rampY, onRamp, inGap, inFlight, land, under, START, SPAWN, BOUNDS, barrier, BEND, KL, KR, EL, ER };
}
