// Scripted drives that check the handling: node test-physics.js
import { createCar, step, DEFAULT_TUNE, CAR, useSpec } from './js/physics.js';
const dt = 1 / 480, D = 180 / Math.PI;
const idle = { steer: 0, gas: 0, brake: 0, hand: false };
let failed = 0;
const check = (name, ok, info) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, '|', info); };
function run(c, secs, fn, tune = DEFAULT_TUNE) {
  const log = [];
  for (let t = 0; t < secs; t += dt) { step(c, { ...idle, ...fn(t, c) }, dt, tune); log.push({ t, k: Math.hypot(c.u, c.v) * 3.6, b: c.slipAngle * D, r: c.r, g: c.gear, u: c.u }); }
  return log;
}
{ const c = createCar(); const l = run(c, 14, () => ({ gas: 1 })); const t = l.find(p => p.k > 100)?.t;
  check('0-100 km/h', t > 4.5 && t < 9, `${t?.toFixed(1)} s, ${l.at(-1).k | 0} km/h after 14 s, gear ${c.gear + 1}`);
  check('runs straight', Math.abs(c.x) < 0.1, `x ${c.x.toFixed(3)}`);
  const z = c.z; const s = run(c, 9, () => ({ brake: c.u > 0.5 ? 1 : 0 }));
  check('brakes to a stop', Math.abs(c.u) < 0.5, `${(c.z - z).toFixed(0)} m, ended ${c.u.toFixed(2)} m/s`); }
for (const surface of [1, .66]) { const c = createCar(); let g = 0, n = 0, back = 0; run(c, 6, () => { if (c.gear !== g) { n++; if (c.gear < g) back++; g = c.gear; } return { gas: 1 }; }, { ...DEFAULT_TUNE, surface });
  check('pulls away cleanly, grip ' + surface, n <= 3 && back === 0, `${n} gear changes in 6 s, ${back} back down`); }
{ const c = createCar(); let bad = 0; c.u = 40; c.wheel = 130; c.gear = 4; run(c, 8, t => { if (!(c.gear >= 0 && c.gear < CAR.gears.length)) bad++; return { gas: 1, steer: Math.sin(t * 3) > 0 ? 1 : -1, hand: t % 2 < .4 }; }, { ...DEFAULT_TUNE, surface: .4 }); check('gear stays in the box', !bad && Number.isFinite(c.x), `gear ${c.gear + 1}`); }
{ const c = createCar(); run(c, 3, () => ({ brake: 1 })); check('reverses', c.u < -3, `${(c.u * 3.6).toFixed(0)} km/h`);
  run(c, 4, () => ({ gas: 1 })); check('drives off again', c.u > 3, `${(c.u * 3.6).toFixed(0)} km/h`); }
{ const c = createCar(); run(c, 4, () => ({ gas: .6 })); const l = run(c, 3, () => ({ gas: .15, steer: 1 }));
  check('gentle corner grips', Math.max(...l.map(p => Math.abs(p.b))) < 14, `max angle ${Math.max(...l.map(p => Math.abs(p.b))).toFixed(0)}`); }
{ const c = createCar(); const l = run(c, 10, () => ({ gas: 1, steer: 1 })); const e = l.slice(-480 * 4);
  check('donut from standstill', Math.min(...e.map(p => Math.abs(p.b))) > 12, `angle ${Math.min(...e.map(p => Math.abs(p.b))).toFixed(0)}-${Math.max(...e.map(p => Math.abs(p.b))).toFixed(0)}, ${e.at(-1).k | 0} km/h, gear ${c.gear + 1}`); }
for (const kmh of [50, 70, 90]) for (const side of [1, -1]) {
  // A keyboard player: flick, handbrake, then full gas and on/off taps aiming at 32 degrees.
  const c = createCar(); c.u = kmh / 3.6; c.wheel = c.u / .31; c.gear = kmh < 60 ? 1 : 2; let key = 0, next = 0;
  const l = run(c, 7, (t) => {
    if (t < .75) return { steer: side, hand: t > .15 && t < .6, gas: t > .6 ? 1 : 0 };
    if (t > next) { next = t + .12; const b = Math.abs(c.slipAngle * D), rate = c.r * side; key = b < 28 ? 1 : b > 38 ? -1 : 0; }
    return { gas: 1, steer: key * side };
  });
  const e = l.filter(p => p.t > 1.5), held = e.filter(p => -p.b * side > 12 && -p.b * side < 65).length / e.length;
  check(`handbrake drift ${kmh} km/h ${side > 0 ? 'left' : 'right'}`, held > .85, `held ${(held * 100) | 0}%, peak ${Math.max(...l.map(p => Math.abs(p.b))) | 0} deg, ends ${l.at(-1).k | 0} km/h, gear ${c.gear + 1}, ` + [1, 2, 3, 4, 5, 6].map(s => (-side * l[s * 480].b) | 0)); 
  const o = run(c, 3, () => ({})); check('  straightens when keys released', Math.abs(o.at(-1).b) < 6, `${o.at(-1).b.toFixed(1)} deg`);
}
{ let bad = 0; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) { const c = createCar(); let i = idle, next = 0;
    run(c, 25, t => { if (t > next) { next = t + rnd(); i = { steer: Math.round(rnd() * 2 - 1), gas: rnd() > .3 ? 1 : 0, brake: rnd() > .75 ? 1 : 0, hand: rnd() > .8 }; } return i; });
    if (!Object.values(c).every(v => typeof v === 'boolean' || Number.isFinite(v)) || Math.hypot(c.u, c.v) > 80 || Math.abs(c.r) > 8) bad++; }
  check('random key mashing stays stable', bad === 0, `${bad} of 60 broke`); }
// The vans against what was measured on the real ones: seconds to 100 km/h, top speed, metres to stop from 100, and the share of g they hold in a bend.
for (const [id, to100, top, stop, bend] of [['t2', 22.3, 127, 47.5, .65], ['tourneo', 11.9, 182, 38, .83]]) {
  useSpec(id); const near = (a, b, by) => Math.abs(a / b - 1) < by, tune = { ...DEFAULT_TUNE };
  const c = createCar(), l = run(c, 70, () => ({ gas: 1 }), tune), t = l.find(p => p.k > 100)?.t, z = createCar(); check(`${id} 0-100 km/h`, near(t, to100, .06), `${t?.toFixed(1)} s, real ${to100}`); check(`${id} top speed`, near(l.at(-1).k, top, .05), `${l.at(-1).k | 0} km/h, real ${top}`);
  z.u = 100 / 3.6; z.wheel = z.back = z.u / CAR.wheelR; z.gear = 3; run(z, 8, (_, c) => ({ brake: c.u > .5 ? 1 : 0 }), tune); check(`${id} stops from 100`, near(z.z, stop, .06), `${z.z.toFixed(1)} m, real ${stop}`);
  const q = createCar(); q.u = 20; q.wheel = q.back = 20 / CAR.wheelR; q.gear = 2; let g = 0, n = 0; run(q, 4, (t, c) => { if (t > 2) { g += Math.abs(c.ay) / 9.81; n++; } return { steer: Math.min(1, t * 2), gas: Math.max(0, Math.min(1, (20 - Math.hypot(c.u, c.v)) * 1.5 + .15)) }; }, tune); check(`${id} holds a bend`, near(g / n, bend, .08), `${(g / n).toFixed(2)} g, about ${bend} expected`);
}
useSpec('e46');
process.exit(failed ? 1 : 0);
