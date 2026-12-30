// How close the car passes to things that would stop it: walls, barriers, posts, parked cars and other players.
// A near miss is counted when the car is clear again, and only if it never touched.
const IN = 1, OUT = 1.35, TOUCH = .03, { abs, hypot, max, min, sin, cos } = Math;
export const LEVELS = [.5, .22];                     // metres: closer than the first is "very close", closer than the second "nearly touching"

// Metres between the car, a turned rectangle, and a point; zero or less when the point is inside.
function toCar(c, K, px, pz) { const dx = px - c.x, dz = pz - c.z, s = sin(c.h), k = cos(c.h), l = dx * k - dz * s, f = dx * s + dz * k; return hypot(max(0, abs(l) - K.half), max(0, f - K.front, K.back - f)); }
const corners = (c, K) => { const s = sin(c.h), k = cos(c.h); return [[K.half, K.front], [-K.half, K.front], [K.half, K.back], [-K.half, K.back]].map(([l, f]) => [c.x + f * s + l * k, c.z + f * k - l * s]); };
// Two shapes with straight sides are closest at a corner of one of them.
export function gapToBox(c, K, b) { let d = Infinity; for (const [x, z] of corners(c, K)) d = min(d, hypot(max(0, b.x0 - x, x - b.x1), max(0, b.z0 - z, z - b.z1))); for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) d = min(d, toCar(c, K, x, z)); return d; }
export function gapToCar(c, K, o) { let d = Infinity; for (const [x, z] of corners(c, K)) d = min(d, toCar(o, o, x, z)); for (const [x, z] of corners(o, o)) d = min(d, toCar(c, K, x, z)); return d; }

// world: { boxes, circles, outside, snow }; K: the size of the car; others: players' cars, with x, z, h and their size.
export function createNear() {
  let passes = new Map(), pause = 0, wx = 0, wz = 0, touched = false, next = null;
  const seen = new Map();
  function look(c, K, W, others, y) {
    seen.clear(); const R = 2.4 + OUT, note = (what, d) => { if (d < OUT) seen.set(what, d); };
    for (const b of W.boxes) if (c.x > b.x0 - R && c.x < b.x1 + R && c.z > b.z0 - R && c.z < b.z1 + R) note(b, gapToBox(c, K, b));
    for (const p of W.circles) if (abs(p.x - c.x) < R + p.r && abs(p.z - c.z) < R + p.r) note(p, toCar(c, K, p.x, p.z) - p.r);
    if (W.outside && !W.snow) note('edge', -max(...corners(c, K).map(q => W.outside(...q))));     // deep snow is soft, so it is no near miss
    for (const o of others) if (abs(o.x - c.x) < 7 && abs(o.z - c.z) < 7 && abs(o.y - y) < 1.4) note(o.id, gapToCar(c, K, o));
  }
  return {
    clear() { passes.clear(); pause = 0; next = null; touched = false; wx = NaN; },
    touch() { touched = true; },                     // the car hit something, however lightly
    // Returns null, or { level, gap } for a near miss. `counts`: the car is sliding, or a chain is alive.
    update(dt, c, K, W, others, { y = 0, speed, counts }) {
      if (!(hypot(c.x - wx, c.z - wz) < 6)) passes.clear();        // put back on the road, or a new map
      wx = c.x; wz = c.z; pause -= dt; look(c, K, W, others, y); let best = next;           // a row of posts counts one at a time, the closest of them first
      for (const [what, d] of seen) { let p = passes.get(what); if (!p) { if (d > IN) continue; passes.set(what, p = { gap: 9, bad: false, ok: false, t: 0 }); } p.t += dt; if (d < p.gap) p.gap = d; if (counts && speed > 8 && d < IN) p.ok = true; }
      if (touched) for (const p of passes.values()) p.bad = true; touched = false;
      for (const [what, p] of passes) {
        if (p.gap < TOUCH) p.bad = true; if (seen.has(what)) continue;
        passes.delete(what); if (p.ok && !p.bad && speed > 5 && (!best || p.gap < best.gap)) best = p;
      }
      // A long wall: every second and a half beside it counts again.
      for (const p of passes.values()) if (p.t > 1.5 && p.ok && !p.bad && (!best || p.gap < best.gap)) { best = { ...p }; Object.assign(p, { t: 0, gap: 9, ok: false }); }
      next = best; if (!best || pause > 0) return null; next = null; pause = .8; return { gap: best.gap, level: best.gap < LEVELS[1] ? 3 : best.gap < LEVELS[0] ? 2 : 1 };
    },
  };
}
