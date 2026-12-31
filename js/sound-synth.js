// Makes every sound in the game from maths: no recordings and no downloads.
// Each function returns a Float32Array. Loops are periodic, so they repeat without a seam.
export const RATE = 44100;

let seed = 4711;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const noise = () => rnd() * 2 - 1;
const TAU = Math.PI * 2;

// ---------- Filters ----------
// A filter is a function that takes one sample and returns one sample.
export function biquad(type, freq, q = 0.707) {
  const w = TAU * Math.min(freq, RATE * 0.45) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  let b0, b1, b2;
  if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else { b0 = al; b1 = 0; b2 = -al; }
  b0 /= a0; b1 /= a0; b2 /= a0; const a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
// Sound bouncing in a pipe: a delay that feeds back, a little duller each time.
export function pipe(seconds, feedback, dull) {
  const line = new Float32Array(Math.max(1, Math.round(seconds * RATE))); let i = 0, low = 0;
  return x => { low += (line[i] - low) * dull; const y = x + feedback * low; line[i] = y; if (++i === line.length) i = 0; return y; };
}
// Runs a chain over a loop twice, so the end of the loop flows into its start.
export function filterLoop(buf, chain) {
  for (let i = 0; i < buf.length; i++) chain(buf[i]);
  for (let i = 0; i < buf.length; i++) buf[i] = chain(buf[i]);
  return buf;
}
function filterShot(buf, chain) { for (let i = 0; i < buf.length; i++) buf[i] = chain(buf[i]); return buf; }
export function setLoudness(buf, rms) { let s = 0; for (const v of buf) s += v * v; const k = rms / (Math.sqrt(s / buf.length) || 1); for (let i = 0; i < buf.length; i++) buf[i] *= k; return buf; }
function setPeak(buf, peak) { let m = 1e-9; for (const v of buf) m = Math.max(m, Math.abs(v)); const k = peak / m; for (let i = 0; i < buf.length; i++) buf[i] *= k; return buf; }
function fadeEnds(buf, out = 0.02) {
  const n = Math.min(buf.length, Math.round(out * RATE)); for (let i = 0; i < n; i++) buf[buf.length - 1 - i] *= i / n;
  for (let i = 0; i < 12; i++) buf[i] *= i / 12; return buf;
}

// ---------- Straight six ----------
// Every cylinder is a little different, which gives the engine its texture.
const CYL_GAIN = [1, 0.84, 1.1, 0.9, 1.14, 0.8], CYL_LATE = [0, 0.006, -0.005, 0.004, -0.007, 0.003];

// A loop that holds a whole number of engine cycles (two turns each). `load` true = on the throttle.
export function engineLoop(rpm, load) {
  const cycles = Math.max(5, Math.round(1.15 * rpm / 120)), n = Math.round(cycles * 120 / rpm * RATE), per = n / cycles;
  const rev = Math.min(1, rpm / 6500), out = new Float32Array(n), air = new Float32Array(n);
  for (let c = 0; c < cycles; c++) for (let k = 0; k < 6; k++) {
    const vary = 1 + noise() * (load ? 0.06 : 0.12), amp = CYL_GAIN[k] * vary;
    const at = (c + (k + CYL_LATE[k] + noise() * (load ? 0.005 : 0.010)) / 6) * per;
    const rise = 0.00035 * RATE, fall = Math.min(per / 6 * 0.42, (load ? 0.0030 : 0.0042) * RATE), len = Math.ceil(per / 6 * 1.6);
    for (let j = 0; j < len; j++) {
      const i = (Math.round(at) + j + n) % n, e = (1 - Math.exp(-j / rise)) * Math.exp(-j / fall);
      out[i] += amp * (e * (1 - 0.55 * j / fall) + noise() * e * (load ? 0.34 : 0.18));
      air[i] += amp * noise() * Math.exp(-j / (fall * 1.7)) * 0.5;
    }
  }
  // Exhaust: long pipe, silencer box and tail pipe.
  const long = pipe(0.0071, -0.46, 0.42), box = pipe(0.0031, 0.34, 0.5), hp = biquad('high', 38);
  const r1 = biquad('band', 105, 1.1), r2 = biquad('band', 215, 1.5), r3 = biquad('band', 470, 1.7), r4 = biquad('band', 980, 1.6), r5 = biquad('band', 2100, 1.3);
  const lp = biquad('low', load ? 3400 + 2600 * rev : 900 + 1100 * rev), lift = load ? 0.55 + 1.1 * rev : 0.35;
  filterLoop(out, x => { const y = box(long(hp(x))); return lp(y * 0.42 + r1(y) * 1.9 + r2(y) * 1.75 + r3(y) * (1.1 + lift) + r4(y) * lift * 1.3 + r5(y) * lift * 0.9); });
  setLoudness(out, 0.3);
  // Intake growl: the third order and its neighbours, sung through the air box.
  const i1 = biquad('band', 390, 3), i2 = biquad('band', 720, 3.5), i3 = biquad('band', 1500, 1.5); let ph = 0;
  for (let i = 0; i < n; i++) {
    ph = TAU * i / per;
    air[i] = air[i] * 0.7 + Math.sin(1.5 * ph + 0.3) * 0.34 + Math.sin(3 * ph) * 0.55 + Math.sin(4.5 * ph + 0.7) * 0.5 + Math.sin(6 * ph + 1.9) * 0.62 + Math.sin(9 * ph + 0.4) * 0.5 + Math.sin(12 * ph + 2.2) * 0.3 + Math.sin(7.5 * ph + 1.1) * 0.2;
  }
  filterLoop(air, x => i1(x) * 1.2 + i2(x) * 1.4 + i3(x) * 0.8); setLoudness(air, load ? 0.09 + 0.12 * rev : 0.03);
  const drive = load ? 2.9 + 0.5 * rev : 1.3;
  for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] + air[i]) * drive);
  const dc = biquad('high', 32); filterLoop(out, dc);
  return { data: setLoudness(out, 0.2), rpm: cycles * 120 * RATE / n };
}

// The starter motor: a geared whine that sags as each cylinder is squeezed.
export function starter() {
  const secs = 1.02, n = Math.round(secs * RATE), out = new Float32Array(n), body = biquad('band', 640, 1.2), low = biquad('low', 3400); let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, squeeze = 0.5 + 0.5 * Math.sin(TAU * 10.5 * t - 1.2), up = 1 - Math.exp(-t / 0.05); p += (235 * up * (1 - 0.16 * squeeze)) / RATE;
    const tooth = ((p % 1) * 2 - 1) * 0.5 + Math.sin(TAU * 3 * p) * 0.3 + Math.sin(TAU * 7 * p) * 0.16;
    out[i] = tooth * (0.55 + 0.45 * squeeze) + noise() * 0.10 + 0.8 * Math.sin(TAU * 10.5 * t - 1.2) ** 3 * Math.sin(TAU * 74 * t);
  }
  filterShot(out, x => low(x * 0.5 + body(x) * 1.1)); return fadeEnds(setPeak(out, 0.8), 0.05);
}
// Straight-cut gear whine, one second at 500 Hz; it follows the car's speed.
export function whineLoop() {
  const n = RATE, out = new Float32Array(n); for (let i = 0; i < n; i++) { const w = TAU * 500 * i / RATE; out[i] = (Math.sin(w) + 0.4 * Math.sin(2 * w + 1) + 0.18 * Math.sin(3 * w)) * (1 + 0.14 * Math.sin(TAU * 13 * i / RATE)); }
  return setLoudness(out, 0.2);
}

// ---------- Popcorn ----------
// kind: 'crack' is sharp and dry, 'bang' is big with a thump, 'gurgle' is a soft double knock in the pipe.
export function pop(kind) {
  const secs = kind === 'bang' ? 0.42 : kind === 'crack' ? 0.24 : 0.26, n = Math.round(secs * RATE), out = new Float32Array(n);
  const hits = kind === 'gurgle' ? [0, 0.028 + rnd() * 0.02, 0.066 + rnd() * 0.03] : kind === 'bang' ? [0, 0.011 + rnd() * 0.006] : rnd() > 0.5 ? [0, 0.019 + rnd() * 0.02] : [0];
  const T = (kind === 'bang' ? 0.0034 : kind === 'crack' ? 0.0011 + rnd() * 0.0006 : 0.0045) * RATE, hiss = (kind === 'crack' ? 0.007 : kind === 'bang' ? 0.016 : 0.006) * RATE;
  hits.forEach((t, h) => {
    const s = Math.round(t * RATE), a = h ? 0.35 + rnd() * 0.3 : 1;
    for (let j = 0; s + j < n; j++) {   // a blast wave, then torn air
      out[s + j] += a * ((1 - j / T) * Math.exp(-j / T) * 1.4 + noise() * Math.exp(-j / hiss) * (kind === 'gurgle' ? 0.18 : 0.75) + noise() * Math.exp(-j / (hiss * 5)) * 0.10);
    }
  });
  const tone = 0.88 + rnd() * 0.24, body = biquad('band', 105 * tone, 2.6), mid = biquad('band', 310 * tone, 3.2), ring = biquad('band', 830 * tone, 4), air = biquad('high', 1500), tail = pipe(0.0066 / tone, -0.5, 0.45);
  const low = kind === 'bang' ? 4.4 : kind === 'crack' ? 1.5 : 3, top = kind === 'bang' ? 0.75 : kind === 'crack' ? 1.35 : 0.12, soft = biquad('low', kind === 'gurgle' ? 1100 : 12000);
  filterShot(out, x => { const y = tail(x); return soft(y * 0.5 + body(y) * low + mid(y) * 1.7 + ring(y) * 0.9 + air(x) * top); });
  setPeak(out, 1); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 2.1);
  return fadeEnds(setPeak(out, 0.95), 0.05);
}

// ---------- Tyres, road and air ----------
// Slow wobble that returns to where it began: a few sines that fit the loop exactly.
export function wobble(secs, from, to, count) {
  const parts = Array.from({ length: count }, () => [Math.round((from + rnd() * (to - from)) * secs) / secs, rnd() * TAU]);
  // Worked out 800 times a second and joined with straight lines, which is much quicker than per sample.
  const size = Math.round(secs * 800), table = new Float32Array(size + 1);
  for (let i = 0; i <= size; i++) { let v = 0; for (const [f, p] of parts) v += Math.sin(TAU * f * (i / size) * secs + p); table[i] = v / Math.sqrt(count / 2); }
  return t => { const x = Math.min(size - 1e-6, t / secs * size), i = x | 0; return table[i] + (table[i + 1] - table[i]) * (x - i); };
}
export function squealLoop() {
  const secs = 2.4, n = Math.round(secs * RATE), out = new Float32Array(n);
  for (const [f0, level, bend] of [[742, 1, 0.045], [905, 0.72, 0.05], [1130, 0.34, 0.06]]) {
    const drift = wobble(secs, 0.6, 5, 5), shake = wobble(secs, 18, 46, 6), swell = wobble(secs, 1, 7, 5), f = new Float32Array(n); let sum = 0;
    for (let i = 0; i < n; i++) { const t = i / RATE; f[i] = f0 * (1 + bend * drift(t) + 0.012 * shake(t)); sum += f[i] / RATE; }
    const fit = Math.round(sum) / sum; let p = 0;
    for (let i = 0; i < n; i++) {
      p += f[i] * fit / RATE; const t = i / RATE, w = TAU * p, a = Math.max(0.12, 0.7 + 0.3 * swell(t)) * (1 + 0.3 * shake(t));
      out[i] += level * a * (Math.sin(w) + 0.42 * Math.sin(2 * w + 0.6) + 0.30 * Math.sin(3 * w + 1.4) + 0.12 * Math.sin(4 * w));
    }
  }
  const grit = new Float32Array(n).map(noise), g1 = biquad('band', 880, 4), g2 = biquad('band', 1750, 2.5); filterLoop(grit, x => g1(x) * 2 + g2(x));
  setLoudness(grit, 0.3); setLoudness(out, 0.5); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] + grit[i]);
  return setLoudness(out, 0.2);
}
// Filtered noise that loops. bands: [frequency, q, level]
export function noiseLoop(secs, bands, rough = 0) {
  const n = Math.round(secs * RATE), out = new Float32Array(n).map(noise), f = bands.map(([hz, q, a]) => [biquad('band', hz, q), a]), chop = wobble(secs, 12, 60, 9);
  filterLoop(out, x => { let y = 0; for (const [b, a] of f) y += b(x) * a; return y; });
  if (rough) for (let i = 0; i < n; i++) out[i] *= Math.max(0.1, 1 + rough * chop(i / RATE));
  return setLoudness(out, 0.2);
}

// ---------- Single hits ----------
// modes: [frequency, decay seconds, level]
function struck(secs, modes, dust, dustDecay, dustHz, fall = 0) {
  const n = Math.round(secs * RATE), out = new Float32Array(n), lp = biquad('low', dustHz), ph = modes.map(() => 0);
  for (let i = 0; i < n; i++) {
    const t = i / RATE; let v = lp(noise()) * dust * Math.exp(-t / dustDecay);
    modes.forEach(([f, d, a], k) => { ph[k] += TAU * f * (1 + fall * Math.exp(-t / 0.03)) / RATE; v += a * Math.sin(ph[k]) * Math.exp(-t / d); });
    out[i] = Math.tanh(v * 1.4);
  }
  return fadeEnds(setPeak(out, 0.9), 0.05);
}
export const thud = () => struck(0.6, [[58, 0.11, 1.3], [92, 0.07, 0.8], [187, 0.05, 0.45], [431, 0.06, 0.16], [713, 0.09, 0.09], [1190, 0.07, 0.05]], 2.2, 0.045, 1900, 0.7);
export const knock = () => { const k = 0.9 + rnd() * 0.25; return struck(0.22, [[196 * k, 0.035, 1], [342 * k, 0.03, 0.7], [618 * k, 0.02, 0.4]], 1.2, 0.006, 5000, 0.15); };
export const click = () => struck(0.12, [[148, 0.018, 0.9], [905, 0.008, 0.35], [2150, 0.006, 0.2]], 0.9, 0.005, 6000);

// ---------- What the wheels roll on ----------
// Hundreds of tiny knocks a second, scattered over a loop. grain(strength) returns [frequency, decay seconds, loudness, how much noise].
function grains(secs, perSecond, grain) {
  const n = Math.round(secs * RATE), out = new Float32Array(n);
  for (let k = 0; k < perSecond * secs; k++) {
    const at = rnd() * n | 0, [f, d, a, dust] = grain(rnd()), w = TAU * f / RATE, p = rnd() * TAU, len = Math.min(n, d * 6 * RATE | 0), fall = Math.exp(-1 / (d * RATE)); let e = a;
    for (let j = 0; j < len; j++) { const i = at + j; out[i < n ? i : i - n] += e * ((1 - dust) * Math.sin(w * j + p) + dust * noise()); e *= fall; }
  }
  return out;
}
const mix = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += b[i % b.length] * k; return a; };
// Packed snow under a tyre: dry creaks and crunches over a soft press.
export function snowLoop() {
  const out = grains(1.6, 420, r => [500 + 1500 * r * r, 0.002 + 0.006 * rnd(), 0.2 + 0.9 * rnd() ** 4, 0.72]), low = biquad('low', 3600), body = biquad('band', 330, 0.8), hp = biquad('high', 90);
  filterLoop(out, x => { const y = hp(x); return low(y) + body(y) * 1.3; }); return setLoudness(out, 0.2);
}
// Loose stones: they rattle against the floor and the wheel arches.
export function gravelLoop() {
  const out = grains(1.8, 190, r => [r < 0.25 ? 180 + 240 * rnd() : 900 + 3600 * rnd() ** 1.5, r < 0.25 ? 0.014 : 0.0015 + 0.003 * rnd(), 0.15 + rnd() ** 5 * 1.6, 0.35]);
  return setLoudness(mix(out, noiseLoop(1.8, [[240, 0.7, 1], [1300, 0.6, 0.8], [3400, 0.7, 0.4]], 0.5), 0.5), 0.2);
}
export const grassLoop = () => mix(noiseLoop(1.7, [[1700, 0.5, 0.8], [4300, 0.6, 0.4], [170, 0.8, 1.6]], 0.45), grains(1.7, 40, () => [90 + 70 * rnd(), 0.02, 0.25 * rnd(), 0.2]), 0.5);
// The ribs of a kerb: twelve knocks in the loop, played faster the faster you go.
export function kerbLoop() {
  const n = RATE, out = new Float32Array(n), ribs = 12;
  for (let k = 0; k < ribs; k++) { const s = Math.round(k * n / ribs), a = 0.85 + 0.3 * rnd(); for (let j = 0; j < n / ribs; j++) { const t = j / RATE; out[(s + j) % n] += a * (Math.sin(TAU * 74 * t) * Math.exp(-t / 0.02) * 1.2 + Math.sin(TAU * 171 * t) * Math.exp(-t / 0.012) * 0.7 + noise() * Math.exp(-t / 0.005) * 0.4); } }
  return setLoudness(filterLoop(out, biquad('low', 2600)), 0.2);
}
// Bodywork dragged along a barrier.
export function scrapeLoop() {
  const parts = [[610, 9], [1130, 12], [1870, 10], [2740, 14], [3950, 9]].map(([f, q]) => biquad('band', f, q)), low = biquad('band', 210, 1), shake = wobble(1.9, 14, 70, 10), n = Math.round(1.9 * RATE), out = new Float32Array(n).map(noise);
  filterLoop(out, x => parts.reduce((y, b, i) => y + b(x) * (1 - i * 0.12), 0) * 1.6 + low(x) * 0.8);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * Math.max(0.15, 1 + 0.6 * shake(i / RATE)) * 2.4); return setLoudness(out, 0.2);
}
// A hard crash: panels fold, bits rattle down, and glass breaks if `glass` is set.
export function crunch(glass) {
  const n = Math.round(1.25 * RATE), out = new Float32Array(n), folds = Array.from({ length: 11 }, (_, i) => [i ? 0.16 * rnd() ** 1.6 : 0, i ? 0.25 + 0.45 * rnd() : 1]);
  for (const [t0, a] of folds) { const s = t0 * RATE | 0, tone = Array.from({ length: 5 }, () => [240 + 2100 * rnd() ** 1.7, 0.018 + 0.05 * rnd(), rnd() * TAU]); for (let j = 0; j < RATE * 0.3 && s + j < n; j++) { const t = j / RATE; let v = noise() * Math.exp(-t / 0.018) * 0.9; for (const [f, d, p] of tone) v += Math.sin(TAU * f * t + p) * Math.exp(-t / d) * 0.24; out[s + j] += v * a; } }
  for (let j = 0; j < n; j++) { const t = j / RATE; out[j] += Math.sin(TAU * (52 + 40 * Math.exp(-t / 0.04)) * t) * Math.exp(-t / 0.12) * 1.5; }
  const bits = (count, from, to, f0, f1, d, a) => { for (let k = 0; k < count; k++) { const s = (from + (to - from) * rnd() ** 1.5) * RATE | 0, f = f0 + (f1 - f0) * rnd(), l = a * rnd() ** 2; for (let j = 0; j < d * 5 * RATE && s + j < n; j++) out[s + j] += l * Math.sin(TAU * f * j / RATE) * Math.exp(-j / RATE / d); } };
  bits(16, 0.12, 1, 700, 2600, 0.012, 0.28); if (glass) bits(90, 0.02, 0.85, 3200, 8800, 0.012, 0.34);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.5); return fadeEnds(setPeak(out, 0.92), 0.2);
}
// Running into a snow bank: a soft push without any ring.
export const whump = () => struck(0.55, [[64, 0.09, 1.1], [118, 0.05, 0.4]], 2.4, 0.09, 700, 0.5);
// The teeth of the handbrake lever.
export function ratchet() {
  const n = Math.round(0.2 * RATE), out = new Float32Array(n);
  for (let k = 0; k < 6; k++) { const s = (0.004 + k * 0.021) * RATE | 0; for (let j = 0; j < 900 && s + j < n; j++) { const t = j / RATE; out[s + j] += (0.6 + 0.08 * k) * (Math.sin(TAU * 1850 * t) * Math.exp(-t / 0.0025) + Math.sin(TAU * 430 * t) * Math.exp(-t / 0.006) * 0.7 + noise() * Math.exp(-t / 0.0015) * 0.5); } }
  return fadeEnds(setPeak(out, 0.8), 0.02);
}

// ---------- The world around ----------
// Wind in trees that rises and falls by itself.
export function breezeLoop() {
  const out = noiseLoop(5, [[300, 0.6, 1], [760, 0.5, 0.6], [2300, 0.5, 0.18]]), gust = wobble(5, 0.2, 1, 4); for (let i = 0; i < out.length; i++) out[i] *= Math.max(0.2, 1 + 0.45 * gust(i / RATE)); return setLoudness(out, 0.2);
}
export const townLoop = () => noiseLoop(4, [[78, 0.7, 1.6], [190, 0.6, 0.7], [520, 0.5, 0.2]], 0);
// A grandstand: many voices, each a buzz shaped like a vowel. `wild` true is the cheer.
export function crowd(wild) {
  const secs = wild ? 2.8 : 3.2, n = Math.round(secs * RATE), out = new Float32Array(n), vowels = [[700, 1150], [480, 900], [560, 1650], [380, 800]];
  for (let k = 0; k < (wild ? 14 : 10); k++) {
    const f0 = (rnd() < 0.6 ? 105 + 60 * rnd() : 190 + 80 * rnd()) * (wild ? 1.6 : 1), [v1, v2] = vowels[k % 4], a = biquad('band', v1, 5), b = biquad('band', v2, 7), talk = wobble(secs, wild ? 0.6 : 1.5, wild ? 2 : 6, 5), sway = wobble(secs, 0.4, 3, 4), one = new Float32Array(n); let sum = 0, p = 0;
    for (let i = 0; i < n; i += 64) sum += f0 * (1 + 0.09 * sway(i / RATE)) * 64 / RATE; const fit = Math.round(sum) / sum;
    for (let i = 0; i < n; i++) { const t = i / RATE; p += f0 * (1 + 0.09 * sway(t)) * fit / RATE; one[i] = ((p % 1) - 0.5 + noise() * 0.25) * Math.max(0, (wild ? 0.7 : 0.25) + 0.5 * talk(t)); }
    filterLoop(one, x => a(x) + b(x) * 0.7); mix(out, one, 0.6 + 0.6 * rnd());
  }
  if (!wild) return setLoudness(out, 0.2);
  mix(out, filterLoop(grains(secs, 95, () => [1100 + 700 * rnd(), 0.004, 0.3 + 0.7 * rnd(), 0.8]), biquad('band', 1500, 0.7)), 0.5);           // clapping
  setLoudness(out, 0.25); for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = Math.tanh(out[i] * 1.6) * Math.min(1, t / 0.35) * Math.min(1, (secs - t) / 1.6); } return out;
}
// A small bird, two notes repeated.
export function bird() {
  const n = Math.round(0.95 * RATE), out = new Float32Array(n), k = 0.92 + 0.16 * rnd(); let p = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE, c = t % 0.31, hi = c < 0.1, q = hi ? c / 0.1 : (c - 0.13) / 0.12, on = t < 0.9 && q > 0 && q < 1; p += (hi ? 4700 : 3500 + 300 * q) * k / RATE; out[i] = on ? Math.sin(Math.PI * q) * Math.sin(TAU * p) : 0; }
  return fadeEnds(setPeak(out, 0.5), 0.03);
}
// Two notes for the finish line; one more when it was your best lap.
export function chime(notes) {
  const n = Math.round((notes.length * 0.11 + 0.5) * RATE), out = new Float32Array(n);
  notes.forEach((f, k) => { for (let i = k * 0.11 * RATE | 0, j = 0; i < n; i++, j++) { const t = j / RATE; out[i] += Math.min(1, t / 0.004) * Math.exp(-t / 0.16) * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) * Math.exp(-t / 0.05)); } });
  return fadeEnds(setPeak(out, 0.7), 0.1);
}

// A short street echo: separate slaps from house fronts, then a thin tail. Returns [left, right].
export function streetEcho() {
  return [0, 1].map(side => {
    const n = Math.round(0.85 * RATE), out = new Float32Array(n), lp = biquad('low', 2600), hp = biquad('high', 160);
    for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = t > 0.03 ? noise() * 0.045 * Math.exp(-t / 0.17) : 0; }
    for (const [t, a] of [[0.041, 0.7], [0.068, 0.5], [0.113, 0.55], [0.171, 0.36], [0.236, 0.24], [0.33, 0.13]]) {
      const s = Math.round((t + (side ? 0.0065 : 0) * (1 + t * 9)) * RATE); for (let j = 0; j < 90 && s + j < n; j++) out[s + j] += a * noise() * Math.exp(-j / 22);
    }
    filterShot(out, x => hp(lp(x))); let e = 0; for (const v of out) e += v * v; const k = 1 / Math.sqrt(e); return fadeEnds(out.map(v => v * k), 0.1);
  });
}

// Cardboard: a hollow thump, then the crackle of board that folds and tears. `soft` is only the thump.
export function box(soft) {
  const n = Math.round(RATE * (soft ? .16 : .42)), out = new Float32Array(n); let low = 0, mid = 0, tear = 0, top = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, x = Math.random() * 2 - 1; low += (x - low) * .035; mid += (x - mid) * .22; if (Math.random() < .012 * Math.exp(-t * 7)) tear = .5 + Math.random() * .8; tear *= .9965; top += (mid - low - top) * .8;
    out[i] = Math.sin(6.283 * (96 * t - 60 * t * t)) * Math.exp(-t * 34) * .75 + low * 3.2 * Math.exp(-t * 26) + (soft ? 0 : top * (tear * 1.3 + .5 * Math.exp(-t * 22)) * Math.exp(-t * 7.5));
  }
  let most = 0; for (const v of out) most = Math.max(most, Math.abs(v)); const k = .9 / most, fade = Math.min(n, 400); for (let i = 0; i < n; i++) out[i] *= k * Math.min(1, i / 30, (n - i) / fade); return out;
}
