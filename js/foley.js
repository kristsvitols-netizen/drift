// Tyres at three stages of letting go, and the layers that make up a crash. All made from maths; sound.js mixes them live.
import { RATE, biquad, filterLoop, setLoudness, wobble } from './sound-synth.js';

const TAU = Math.PI * 2;
let seed = 31337; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1, between = (a, b) => a + (b - a) * rnd();
const shot = secs => new Float32Array(Math.round(secs * RATE));
// `press` squeezes the peaks, so the quieter part that follows the first blow is heard too.
function finish(out, peak = .9, tail = .04, press = 0) {
  if (press) { let top = 1e-9; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] / top * press); }
  let m = 1e-9; for (const v of out) m = Math.max(m, Math.abs(v)); const n = out.length, t = Math.min(n, tail * RATE);
  for (let i = 0; i < n; i++) out[i] *= peak / m * Math.min(1, i / 16, (n - 1 - i) / t); return out;
}
// Adds a struck piece: modes are [Hz, seconds to fade, loudness]. A turning pointer for each mode is much quicker than a sine for each sample.
function ring(out, at, modes, level = 1) {
  const s = Math.round(at * RATE); for (const [hz, fade, a] of modes) {
    if (hz > RATE * .45) continue; const w = TAU * hz / RATE, k = 2 * Math.cos(w) , r = Math.exp(-1 / (fade * RATE)), n = Math.min(out.length - s, fade * 6 * RATE | 0); let y1 = 0, y2 = -Math.sin(w) * a * level;
    for (let j = 0; j < n; j++) { const y = k * r * y1 - r * r * y2; y2 = y1; y1 = y; out[s + j] += y; }
  }
}
// Adds a burst of torn air.
function burst(out, at, fade, level, filter = x => x) { const s = Math.round(at * RATE), n = Math.min(out.length - s, fade * 6 * RATE | 0); for (let j = 0; j < n; j++) out[s + j] += filter(noise()) * level * Math.exp(-j / (fade * RATE)); }
const sheet = (from, to, count, fade) => Array.from({ length: count }, () => { const f = from * (to / from) ** rnd(); return [f, fade * between(.4, 1.2) * (from / f) ** .3, between(.25, 1)]; });

// ---------- Tyres ----------
// Rubber sticks and lets go, over and over. Several patches of tread do it at almost the same pitch, never quite evenly, which is what makes it rubber and not a whistle.
function rubber(secs, patches, bend, rough, sharp) {
  const n = Math.round(secs * RATE), out = new Float32Array(n);
  for (const [f0, level] of patches) {
    const drift = wobble(secs, .5, 4, 5), shake = wobble(secs, 22, 75, 9), swell = wobble(secs, 2, 11, 7), f = new Float32Array(n); let sum = 0, p = rnd();
    for (let i = 0; i < n; i++) { const t = i / RATE; f[i] = f0 * (1 + bend * drift(t) + bend * .55 * shake(t)); sum += f[i] / RATE; }
    const fit = Math.round(sum) / sum;
    for (let i = 0; i < n; i++) { const t = i / RATE; p += f[i] * fit / RATE; const c = p - Math.floor(p), slip = c < sharp ? c / sharp : 1 - (c - sharp) / (1 - sharp); out[i] += level * (slip * 2 - 1 + noise() * rough * (1 - slip)) * Math.max(.08, 1 + .38 * swell(t) + .3 * shake(t)); }
  }
  return out;
}
const chain = bands => { const f = bands.map(([hz, q, a]) => [biquad('band', hz, q), a]); return x => { let y = 0; for (const [b, a] of f) y += b(x) * a; return y; }; };
// Still holding, but only just: a low, hollow moan.
export function gripLoop() { const out = rubber(2.7, [[212, 1], [251, .8], [318, .5]], .05, 1.3, .7), low = biquad('low', 1500); filterLoop(out, (f => x => low(f(x)))(chain([[290, 1.1, 1], [560, 1.6, .9], [980, 1.8, .45]]))); setLoudness(out, .4); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.4); return setLoudness(out, .2); }
// Letting go: the squeal, dark and grainy.
export function slipLoop() {
  const out = rubber(3.1, [[538, 1], [611, .85], [727, .6], [884, .35]], .042, .9, .78); filterLoop(out, chain([[620, 1.2, .9], [1180, 1.7, 1], [1950, 1.8, .6], [3300, 1.4, .28]]));
  setLoudness(out, .42); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.5); return setLoudness(out, .2);
}
// Gone: rubber tears off in strips. A roar with a flutter, hot hiss on top.
export function tearLoop() {
  const secs = 2.9, n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), flap = wobble(secs, 26, 95, 10), swell = wobble(secs, 1.5, 9, 6), moan = rubber(secs, [[172, 1], [233, .7], [405, .5]], .09, 1, .6);
  filterLoop(out, chain([[190, .8, 1.5], [430, .8, 1.3], [980, .7, .85], [2400, .7, .42], [5200, .7, .24]])); filterLoop(moan, chain([[380, .9, 1], [900, 1, .5]])); setLoudness(out, .3); setLoudness(moan, .2);
  for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = Math.tanh((out[i] + moan[i]) * Math.max(.2, 1 + .42 * flap(t) + .2 * swell(t)) * 1.6); } return setLoudness(out, .2);
}

// ---------- Crash layers ----------
// The weight of it: felt more than heard.
export function boom() {
  const out = shot(.62), low = biquad('low', 420), k = between(.9, 1.1); let p = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE; p += (47 + 95 * Math.exp(-t / .028)) * k / RATE; out[i] = Math.tanh((Math.sin(TAU * p) * Math.exp(-t / .13) * 1.5 + low(noise()) * Math.exp(-t / .035) * 2.6) * 1.3); }
  return finish(out, .92, .12);
}
// Metal folds in several steps, each one duller than the last, while the panels ring and rub.
export function crush() {
  const out = shot(1), folds = 8 + rnd() * 5 | 0; let t = 0;
  for (let k = 0; k < folds; k++) { const a = k ? between(.3, .75) * (1 - k / folds * .55) : 1; burst(out, t, between(.008, .022), a * .85, biquad('low', between(2600, 7500))); ring(out, t, sheet(170, 4200, 11, .045), a * .26); t += between(.012, .05) * (1 + k * .12); }
  const grind = biquad('band', between(700, 1100), 1.1), top = biquad('band', 3100, .9), shake = wobble(1, 30, 110, 8); for (let i = 0; i < out.length; i++) { const s = i / RATE, x = noise(); out[i] += (grind(x) * 1.1 + top(x) * .5) * Math.max(0, .5 + .7 * shake(s)) * Math.exp(-s / .13) * .8; }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.25); return finish(out, .92, .15, 4);
}
// What falls off: plastic, trim and glass, each bit bouncing a few times, closer and closer together.
export function debris(glass) {
  const out = shot(1.9), count = glass ? 34 : 17;
  for (let k = 0; k < count; k++) {
    const kind = rnd(), chip = glass && kind < .7, modes = chip ? sheet(3200, 9500, 3, .02) : kind < .8 ? sheet(420, 2300, 4, .014) : sheet(900, 5200, 5, .07); let t = between(0, .5) ** 1.3, gap = between(.05, .2), a = between(.2, 1) ** 1.6 * (chip ? .45 : .8);
    for (let b = 0; b < 6 && t < 1.7; b++) { ring(out, t, modes, a * .5); burst(out, t, .0025, a * .35); t += gap; gap *= between(.55, .8); a *= .62; }
  }
  if (glass) burst(out, .004, .035, .5, biquad('high', 3800)); return finish(out, .85, .3, 4);
}
// A steel barrier: the long rail rings, bolts and posts rattle after it.
export function clang() {
  const out = shot(1.7), k = between(.93, 1.07); burst(out, 0, .006, .7); ring(out, 0, [[143, .3, .9], [227, .42, .8], [391, .5, .75], [598, .55, .6], [871, .45, .5], [1283, .36, .42], [1874, .28, .34], [2690, .2, .26], [3720, .13, .18]].map(([f, d, a]) => [f * k * between(.985, 1.015), d, a]), .5);
  for (let i = 0, t = .05; i < 9; i++) { ring(out, t, sheet(700, 3600, 4, .03), .22 * (1 - i / 10)); t += between(.03, .09); } for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.2); return finish(out, .88, .3, 2.5);
}
// Concrete or brick: a hard dry crack, then grit running down.
export function stone() {
  const out = shot(.95), dull = biquad('low', 3000); burst(out, 0, .009, 1.4, dull); ring(out, 0, [[118, .05, 1], [263, .03, .8], [540, .018, .6], [1150, .009, .4]], .7);
  for (let k = 0; k < 90; k++) { const t = .03 + .8 * rnd() ** 1.8; burst(out, t, between(.001, .004), .3 * rnd() ** 2 * (1 - t), biquad('band', between(1100, 5200), 1.5)); } return finish(out, .9, .2, 3.5);
}
// A tree: the trunk knocks, wood splits, twigs come down.
export function timber() {
  const out = shot(1.5); ring(out, 0, [[88, .09, 1], [176, .06, .9], [342, .035, .7], [690, .016, .4]], .8); burst(out, 0, .006, .9, biquad('low', 4500));
  for (let k = 0, t = .012; k < 11; k++) { burst(out, t, between(.0015, .005), between(.3, .9) * (1 - k / 13)); ring(out, t, sheet(480, 2400, 3, .009), .4 * (1 - k / 13)); t += between(.006, .045); }
  const leaf = biquad('high', 2400), wave = wobble(1.5, 4, 19, 7); for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] += leaf(noise()) * .15 * Math.max(0, .5 + .6 * wave(t)) * Math.min(1, t / .12) * Math.exp(-t / .42); } return finish(out, .9, .3, 3.5);
}
// A bumper that only touches: hollow plastic.
export function bumper() { const out = shot(.32), k = between(.85, 1.2); burst(out, 0, .004, .7, biquad('low', 5000)); ring(out, 0, [[96 * k, .045, 1], [214 * k, .032, .9], [437 * k, .022, .7], [812 * k, .014, .45], [1530 * k, .008, .3]], .7); ring(out, between(.02, .045), sheet(500, 1900, 3, .012), .3); return finish(out); }
// The car comes down on its springs: a thud, the stops, and everything loose in the car.
export function landing() { const out = boom(), n = shot(.62); for (let k = 0, t = .018; k < 7; k++) { ring(n, t, sheet(230, 1700, 4, .02), .5 * (1 - k / 9)); burst(n, t, .003, .3 * (1 - k / 8)); t += between(.022, .06); } for (let i = 0; i < out.length; i++) out[i] += n[i] * .4; return finish(out, .92, .12); }
// A stone against the floor of the car: a dry tick and a dull knock of the sheet. It must not ring, or many of them sound like dripping water.
export function ping() { const out = shot(.09), low = biquad('low', between(1800, 4200)); burst(out, 0, between(.0012, .003), 1, low); ring(out, 0, sheet(170, 900, 7, .006), .35); if (rnd() < .4) burst(out, between(.012, .03), .0015, .4, low); return finish(out, .8, .03, 1.6); }

// An explosion: a crack that tears the air, a deep blow that sinks away, and a long rumble with pieces coming down.
export function explosion() {
  const out = shot(3.2), low = biquad('low', 260), mid = biquad('low', 1500), sub = biquad('low', 90), swell = wobble(3.2, 3, 14, 7), k = between(.9, 1.1); let p = 0;
  for (let i = 0; i < out.length; i++) { const t = i / RATE, x = noise(); p += (26 + 88 * Math.exp(-t / .055)) * k / RATE; const crack = x * Math.exp(-t / .012) * 1.5 + mid(x) * Math.exp(-t / .11) * 2.4; out[i] = Math.tanh(crack + Math.sin(TAU * p) * Math.exp(-t / .42) * 1.7 + (low(x) * 5 + sub(x) * 7) * Math.exp(-t / .62) * Math.max(.2, 1 + .5 * swell(t))); }
  for (let i = 0; i < 40; i++) { const t = between(.35, 2.6); ring(out, t, sheet(240, 2600, 4, .025), .11 * rnd() * (1 - t / 3.2)); burst(out, t, .004, .16 * rnd()); } return finish(out, .95, .6, 2.4);
}
// Fire afterwards: a soft roar and dry snaps.
export function burning() {
  const out = shot(6), a = biquad('band', 240, .7), b = biquad('band', 620, .8), flick = wobble(6, 3, 11, 9); for (let i = 0; i < out.length; i++) { const t = i / RATE, x = noise(); out[i] = (a(x) * 1.6 + b(x) * .7) * Math.max(.15, 1 + .6 * flick(t)) * Math.min(1, t / .5) * Math.min(1, (6 - t) / 2.5) * .4; }
  for (let i = 0; i < 90; i++) { const t = between(.2, 5.4); burst(out, t, between(.0008, .003), .7 * rnd() ** 2 * Math.min(1, (6 - t) / 2.5), biquad('low', between(2200, 6500))); } return finish(out, .7, .5, 1.5);
}

// ---------- Dirt and gravel ----------
// Crumbs that break under the tyre. Each is a speck of filtered noise with no pitch of its own; they come in clusters, a few loud and most of them faint.
function crumbs(secs, perSecond, from, to, longest) {
  const n = Math.round(secs * RATE), out = new Float32Array(n), dense = wobble(secs, 3, 17, 8);
  for (let k = 0; k < perSecond * secs; k++) {
    const at = rnd() * n | 0; if (rnd() > .5 + .45 * dense(at / RATE)) continue; const f = 2 * Math.sin(Math.PI * from * (to / from) ** rnd() / RATE), fade = between(.0008, longest) * RATE, a = .12 + rnd() ** 5 * 1.7, len = fade * 5 | 0; let l = 0, b = 0;
    for (let j = 0; j < len; j++) { l += f * b; b += f * (noise() - l - 1.1 * b); out[(at + j) % n] += (b + l * .5) * a * Math.min(1, j / 6) * Math.exp(-j / fade); }
  }
  return out;
}
// Rolling over packed dirt: the ground drums low and unevenly through the car, and crumbs crunch under the tread.
export function dirtLoop() {
  const secs = 3.3, n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), grit = crumbs(secs, 950, 260, 1900, .006), lump = wobble(secs, 3, 13, 9), rough = wobble(secs, 18, 46, 9), top = biquad('low', 3400);
  filterLoop(out, chain([[58, 1, 2.2], [104, 1.1, 1.8], [190, 1, .9], [370, .8, .30]])); setLoudness(out, .24); filterLoop(grit, top); setLoudness(grit, .15);
  for (let i = 0; i < n; i++) { const t = i / RATE, r = rough(t); out[i] = Math.tanh((out[i] * Math.max(.15, 1 + .55 * lump(t) + .22 * r) + grit[i] * Math.max(.25, 1 + .45 * r)) * 1.7); } return setLoudness(out, .2);
}
// Sliding on it: the tyre ploughs. A coarse, tearing scrape in chunks, and clods flung away.
export function ploughLoop() {
  const secs = 2.9, n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), clods = crumbs(secs, 420, 180, 1100, .014), tear = wobble(secs, 13, 41, 10), heave = wobble(secs, 2, 8, 6), top = biquad('low', 3000);
  filterLoop(out, chain([[120, .9, 1.5], [270, .9, 1.5], [560, .9, 1], [1150, .8, .42]])); setLoudness(out, .26); filterLoop(clods, top); setLoudness(clods, .2);
  for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = Math.tanh((out[i] * Math.max(.08, 1 + .72 * tear(t) + .28 * heave(t)) + clods[i]) * 2); } return setLoudness(out, .2);
}
// Loose stones, deep: the same crumbs, bigger and brighter, over a heavy drag.
export function stonesLoop() {
  const secs = 3.1, n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), a = crumbs(secs, 900, 500, 3200, .005), b = crumbs(secs, 160, 200, 900, .012), drag = wobble(secs, 7, 27, 9);
  filterLoop(out, chain([[90, .9, 1.7], [240, .9, 1.1], [620, .8, .5]])); setLoudness(out, .17); setLoudness(a, .19); setLoudness(b, .14); for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] * Math.max(.15, 1 + .6 * drag(i / RATE)) + a[i] + b[i]) * 1.7); return setLoudness(out, .2);
}
// A wheel drops into a rut: the suspension thumps.
export function rut() { const out = shot(.24), k = between(.8, 1.25); ring(out, 0, [[62 * k, .045, 1], [118 * k, .028, .6], [236 * k, .012, .3]], 1); burst(out, 0, .006, .5, biquad('low', 900)); return finish(out, .85, .06, 1.4); }
// Bodywork ground away along something hard: a scream from the panel, chatter, and sparks.
export function grindLoop() {
  const secs = 2.3, n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), jump = wobble(secs, 16, 60, 9), slow = wobble(secs, 1, 6, 5), cry = rubber(secs, [[873, 1], [1322, .7], [2140, .4]], .03, 1.2, .5);
  filterLoop(out, chain([[260, .9, 1], [720, 2, 1], [1490, 3, 1.1], [2830, 3, .8], [5100, 1.2, .5]])); filterLoop(cry, chain([[1300, 1.2, 1], [2900, 1.5, .8]])); setLoudness(out, .3); setLoudness(cry, .13);
  for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = Math.tanh((out[i] * Math.max(.12, 1 + .6 * jump(t)) + cry[i] * Math.max(0, .7 + .7 * slow(t))) * 2); } return setLoudness(out, .2);
}
