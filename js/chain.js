// The points for driving well. A slide, a change of direction, a near miss, exhaust pops and a jump each hang on to the one before
// and make a chain: one growing score, banked when the car runs straight for a moment, and lost in a crash.
export const GRACE = 1.3, MOST = 5, STEP = 1.8;      // seconds to start the next slide; the highest multiplier; seconds of sliding for each step of it
export const NAMES = { slide: 'Slide', switch: 'Switch', near: 'Near miss', pops: 'Pops', jump: 'Jump' };
const { abs, floor, max, min } = Math;

// tell(event): { kind, points, times, links }, where kind is one of the names above, 'times', 'bank' or 'lost'.
export function createChain(tell = () => {}) {
  let points = 0, held = 0, grace = 0, lost = 0, times = 1, links = [], side = 0, other = 0, quiet = 9, popped = false, pops = 0;
  const say = (kind, more) => tell({ kind, points: points * times, times, links: links.length, ...more });
  const step = () => { const n = min(MOST, 1 + floor(held / STEP + 1e-9)); if (n > times) { times = n; say('times'); } };
  // A link: its points, and half a step of the multiplier. The first slide has no bonus of its own.
  function link(kind, bonus, more) { if (links.length) held += STEP / 2; points += bonus; links.push(kind); grace = GRACE; quiet = 0; step(); say(kind, { bonus, ...more }); }
  function clear() { points = held = grace = lost = side = other = pops = 0; times = 1; links = []; quiet = 9; popped = false; }
  function bank() { const v = points * times, n = links; clear(); if (v >= 60) tell({ kind: 'bank', points: v, times: 1, links: n.length, chain: n }); return v >= 60 ? v : 0; }
  return {
    clear, bank,
    get points() { return points; }, get times() { return times; }, get value() { return points * times; }, get links() { return links; }, get grace() { return max(0, grace / GRACE); }, get lost() { return lost > 0; }, get live() { return !(lost > 0) && links.length > 0; },
    // `slip` in degrees, with its sign: which way the car slides. `on` while it counts as a slide.
    update(dt, { slip, speed, on, air }) {
      if (lost > 0) { lost -= dt; if (lost <= 0) clear(); return; } quiet += dt;
      if (on) {
        const way = Math.sign(slip); points += min(abs(slip), 60) * min(speed, 40) * .32 * dt; held += dt; grace = GRACE; popped = false;
        if (!links.length) { links.push('slide'); side = way; }
        // Thrown over to the other side and held there; a short twitch is not a new slide.
        else if (!side) side = way; else if (way !== side) { if ((other += dt) > .3) { side = way; other = 0; link('switch', 60); } } else other = 0;
        step();
      } else if (!air && grace > 0 && (grace -= dt) <= 0) bank();
    },
    // `level`: 1 close, 2 very close, 3 nearly touching.
    near(level, speed) { if (lost > 0) return 0; const bonus = 10 * Math.round([0, 6, 11, 18][level] * min(1.5, max(.6, speed / 18))); link('near', bonus, { level }); return bonus; },
    // Pops count while a chain is alive. They can hold it together only once between two slides, or a parked car could keep it for ever.
    pop(speed) { if (lost > 0 || !links.length || speed < 5 || popped && grace < GRACE) return; if (links.at(-1) === 'pops' || quiet < .5) { points += 6; return; } if (++pops > 5) { points += 6; return; } popped = true; link('pops', 20); },
    jump(seconds) { if (lost > 0) return 0; const bonus = 350 * seconds; link('jump', bonus); return bonus; },
    // Something hard. Returns the points that are gone.
    crash() { const v = points * times; if (lost > 0 || v < 60) { if (!(lost > 0)) clear(); return 0; } const n = links.length; clear(); lost = 1.1; tell({ kind: 'lost', points: v, times: 1, links: n }); return v; },
  };
}
