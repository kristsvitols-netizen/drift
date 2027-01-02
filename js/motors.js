// The tuned engines, one for each car, made from maths. Each is a set of loops at different engine speeds, on the gas and off it.
// Every loop starts on the same stroke, so neighbours stay in step while sound.js fades between them.
import { RATE, biquad, pipe, filterLoop, setLoudness } from './sound-synth.js';

const TAU = Math.PI * 2;
let seed = 90210; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1;

// fire: how hard each cylinder fires, in firing order. late: how far it is off the beat, as a share of the gap between two.
// rasp: torn air in each stroke. drive: how hard the exhaust is overdriven. pipes: [seconds, feedback] of the exhaust, long pipe and box.
// edge: the hard, metallic part on top.
// pitch: above 1 the engine sounds as if it revs higher. body: fixed resonances of the exhaust and the car, [Hz, q, dB]: the revs sweep through them.
// real: how much of the recorded engine is mixed in. turbo: level of the whistle. valve: level of the blow-off, flutter: how much it chatters.
export const MOTORS = {
  // Straight six with a big single turbo and a free exhaust: smooth howl on top, growl below.
  e46: { fire: [1, .78, 1.06, .74, 1.1, .82], late: [0, .02, -.01, .03, -.02, .01], rasp: .3, drive: 2.6, edge: 2.4, pipes: [[.0062, -.5], [.0023, .32]], pitch: 1, body: [[125, .9, 4], [330, 1.3, 5], [760, 1.5, 6], [1650, 1.4, 5], [3100, 1.2, 3]], real: .42, turbo: .8, valve: .8, flutter: .25, top: 1 },
  // The same kind of engine through a straight pipe: hoarser and more uneven.
  e36: { fire: [1, .62, 1.1, .58, 1.04, .7], late: [0, .05, -.02, .06, -.03, .04], rasp: .4, drive: 3.1, edge: 2.9, pipes: [[.0074, -.54], [.0029, .3]], pitch: .98, body: [[105, .9, 5], [270, 1.3, 6], [610, 1.5, 6], [1350, 1.4, 5], [2700, 1.2, 4]], real: .38, turbo: .6, valve: .9, flutter: .8, top: .95 },
  // Rallycross: a two litre four with a huge turbo, almost no silencer and a chattering wastegate.
  rx: { fire: [1, .76, .94, .7], late: [0, .03, -.03, .04], rasp: .46, drive: 3.8, edge: 3.2, pipes: [[.0048, -.48], [.0017, .36]], pitch: 1.2, body: [[140, .9, 4], [420, 1.3, 6], [920, 1.4, 7], [2050, 1.3, 6], [3900, 1.2, 4]], real: .3, turbo: 1.25, valve: 1.25, flutter: 1, top: 1.15 },
  // Three cylinders and a small turbo: an uneven, throbbing hum.
  tourneo: { fire: [1, .84, .92], late: [0, .02, -.02], rasp: .2, drive: 2, edge: 1.7, pipes: [[.0085, -.42], [.0036, .3]], pitch: 1.05, body: [[115, 1, 5], [240, 1.3, 5], [540, 1.4, 4], [1200, 1.2, 2]], real: .22, turbo: .45, valve: .4, flutter: .1, top: .7 },
  // Air-cooled flat four: two cylinders on a short pipe and two on a long one, so it putters.
  t2: { fire: [1, .52, .9, .46], late: [0, .09, -.02, .11], rasp: .3, drive: 1.9, edge: 2, pipes: [[.0095, -.4], [.0041, .34]], pitch: 1, body: [[95, 1, 5], [210, 1.4, 5], [480, 1.6, 5], [1050, 1.4, 3]], real: .16, turbo: 0, valve: 0, flutter: 0, top: .62 },
};
MOTORS.buzz = { electric: true, fire: [1], pitch: 1, body: [[180, .9, 3], [900, 1, 3], [2400, 1.2, 4], [4200, 1.4, 3], [1500, 1, 0]], real: 0, turbo: 0, valve: 0, flutter: 0, top: 1 };
export const strokes = (m, rpm) => rpm / 120 * m.fire.length * m.pitch;       // firings a second

function loop(m, rpm, on, top) {
  const N = m.fire.length, turn = rpm * m.pitch / 120, cycles = Math.max(6, Math.round(1.05 * turn)), n = Math.round(cycles / turn * RATE), per = n / cycles, gap = per / N, rev = Math.min(1, rpm / top), out = new Float32Array(n), air = new Float32Array(n);
  const rise = (on ? .00022 : .0004) * RATE, fall = Math.min(gap * .3, (on ? .0024 : .0034) * RATE), len = Math.ceil(gap * 1.7), uneven = on ? .035 : .09;
  for (let c = 0; c < cycles; c++) for (let k = 0; k < N; k++) {
    // The valve opens with a crack, the gas rushes out, and the pressure swings below zero before the next one.
    const amp = m.fire[k] * (1 + noise() * uneven), at = Math.round((c * N + k + m.late[k] * (on ? 1 : 1.4) + noise() * uneven * .12) * gap) + n;
    for (let j = 0; j < len; j++) { const i = (at + j) % n, e = (1 - Math.exp(-j / rise)) * Math.exp(-j / fall); out[i] += amp * (e * (1 - .62 * j / fall) + noise() * e * m.rasp * (on ? .5 + .7 * rev : .35)); air[i] += amp * noise() * Math.exp(-j / (fall * 2.2)); }
  }
  const long = pipe(...m.pipes[0], .5), box = pipe(...m.pipes[1], .55), hp = biquad('high', 34), low = biquad('low', on ? 5200 + 4200 * rev : 1500 + 1500 * rev);
  filterLoop(out, x => low(box(long(hp(x))))); setLoudness(out, .3);
  // The intake: open throttle bodies sing with the pistons.
  const honk = biquad('band', 520, 2.4), hiss = biquad('band', 1900, .9), o = TAU * N / per;
  for (let i = 0; i < n; i++) air[i] = air[i] * .5 + Math.sin(o * i) * .6 + Math.sin(o * 2 * i + .7) * .7 + Math.sin(o * 3 * i + 1.9) * .5 + Math.sin(o * 1.5 * i + .4) * (N % 2 ? 0 : .35) + Math.sin(o * 4 * i + 1.1) * .3;
  filterLoop(air, x => honk(x) * 1.3 + hiss(x) * .5); setLoudness(air, on ? .07 + .13 * rev : .015);
  // Overdriven more on one side than on the other, which adds the even harmonics: the metal in the sound.
  const k = on ? m.drive * (.75 + .4 * rev) : 1.1, bias = on ? .22 : .08, zero = Math.tanh(bias), dc = biquad('high', 30);
  for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] + air[i]) * k + bias) - zero;
  const top1 = biquad('high', 1100), top2 = biquad('low', 7500), edge = on ? m.edge * (.7 + .5 * rev) : m.edge * .3; filterLoop(out, x => { const y = dc(x); return y + Math.tanh(top2(top1(y)) * 3) * edge * .5; }); return { rpm: cycles / n * RATE * 120 / m.pitch, data: setLoudness(out, .2), rate: RATE };
}
// The work in small pieces: each one adds a loop to `into`, which has a list for on the gas and one for off it.
// An electric motor: the magnets and the gear teeth sing far above the turning of the shaft, in step with it. At 6600 the shaft really turns 11700 times a minute.
function whirr(rpm, on) {
  const hz = rpm / 60 * 1.77, turns = Math.max(12, Math.round(1.1 * hz)), n = Math.round(turns / hz * RATE), out = new Float32Array(n), w = TAU * turns / n;
  const tones = on ? [[1, .10], [4, .30], [8, .85], [12, .22], [16, .30], [23, .62], [24, .40], [36, .12], [46, .22], [48, .20]] : [[1, .10], [4, .22], [8, .42], [16, .16], [23, .55], [46, .16]];
  for (const [k, a] of tones) { if (k * hz > RATE * .42) continue; const p = rnd() * TAU, beat = 1 + (rnd() * 3 | 0); for (let i = 0; i < n; i++) out[i] += a * Math.sin(w * k * i + p + .35 * Math.sin(w * i)) * (1 + .18 * Math.sin(TAU * beat * i / n)); }
  const air = new Float32Array(n).map(noise), f = biquad('band', 700, .6), g = biquad('low', 5200); filterLoop(air, f); setLoudness(air, .16); filterLoop(out, g); setLoudness(out, .3); for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] + air[i]) * (on ? 1.7 : 1.1));
  return { rpm: turns / n * RATE * 60 / 1.77, data: setLoudness(out, .2), rate: RATE };
}
export function motorJobs(m, redline, into) {
  if (m.electric) return [[], []].flatMap((_, side) => [700, 1700, 3400, 6000].map((r, i) => () => { into[side][i] = whirr(r, !side); }));
  const at = f => 750 + (redline - 750) * f, on = [.05, .13, .23, .36, .52, .7, .88, 1.03], off = [.05, .15, .32, .55, .82];
  return [...on.map((f, i) => () => { into[0][i] = loop(m, at(f), true, redline); }), ...off.map((f, i) => () => { into[1][i] = loop(m, at(f), false, redline); })];
}

// The turbo: a thin whistle in rushing air, one second at 4000 Hz. It rises with the boost.
export function spoolLoop() {
  const n = RATE, out = new Float32Array(n), b = biquad('band', 4000, 14), wide = biquad('band', 5200, .8), air = new Float32Array(n).map(noise);
  filterLoop(air, x => b(x) * 2.6 + wide(x) * .35);
  for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = air[i] + (.34 * Math.sin(TAU * 4000 * t + 1.1 * Math.sin(TAU * 7 * t)) + .1 * Math.sin(TAU * 6010 * t)) * (1 + .15 * Math.sin(TAU * 11 * t)); }
  return setLoudness(out, .2);
}
// The gas is closed and the boost has to go: a sharp breath. With `flutter` it goes back through the turbo in chops, slower and slower.
export function blowOff(flutter) {
  const secs = flutter ? .62 : .46, n = Math.round(secs * RATE), out = new Float32Array(n); let l = 0, b = 0, p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, x = noise(), hz = flutter ? 1250 + 1500 * Math.exp(-t / .16) : 1900 + 3600 * Math.exp(-t / .1), f = 2 * Math.sin(Math.PI * hz / RATE);
    l += f * b; b += f * (x - l - (flutter ? .5 : .8) * b); p += (flutter ? 17 + 21 * Math.exp(-t / .2) : 0) / RATE;
    const chop = flutter ? .1 + .9 * Math.max(0, Math.cos(TAU * p)) ** 2 : 1; out[i] = (b + (flutter ? .3 : .12) * x) * chop * Math.min(1, t / .006) * Math.exp(-t / (flutter ? .2 : .13)) * Math.min(1, (secs - t) / .05);
  }
  let m = 1e-9; for (const v of out) m = Math.max(m, Math.abs(v)); return out.map(v => v * .85 / m);
}
