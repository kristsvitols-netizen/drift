// Plays the car. Each car's engine is made by motors.js with some of a recorded one mixed in; the crashes are recordings (snd/CREDITS.txt); the rest is made at load by sound-synth.js. This file mixes them live.
import * as synth from './sound-synth.js';
import RECORDED from './recorded.js';
import { MOTORS, strokes, motorJobs, spoolLoop, blowOff } from './motors.js';
import * as foley from './foley.js';
import VOICES from './voices.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a, b, x) => clamp((x - a) / (b - a));
// How often the engine fires at each engine speed: a straight six, a little livelier at the bottom, as in the recording.
const FIRING = [[850, 62], [1500, 84], [2400, 124], [3300, 168], [6600, 335]];
const firing = rpm => { let i = 0; while (i < FIRING.length - 2 && rpm > FIRING[i + 1][0]) i++; const [a, b] = [FIRING[i], FIRING[i + 1]]; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); };
// Only if the recordings can't be loaded: engine speeds to make loops for.
const SPARE = [850, 1350, 2050, 2950, 3950, 5050, 6200];
async function recording(name) {
  const get = import.meta.url, r = await fetch(new URL(`../snd/${name}.wav`, get)); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const file = await r.arrayBuffer(), look = new DataView(file); let at = 12, size = 0;
  while (at + 8 <= file.byteLength) { size = look.getUint32(at + 4, true); if (look.getUint32(at) === 0x64617461) break; at += 8 + size + (size & 1); }       // the part named 'data'; there can be others
  const all = new Int16Array(file.slice(at + 8, at + 8 + size)), out = new Float32Array(all.length); for (let i = 0; i < all.length; i++) out[i] = all[i] / 32768; return out;
}
// How loud each part is in the mix.
const LEVEL = { grip: 0.8, slip: 1.3, tear: 1.4, boom: 0.62, crush: 1.05, debris: 0.8, clang: 0.75, stone: 0.8, timber: 0.9, bumper: 0.7, landing: 0.9, grind: 0.8, explosion: 1.5, burning: 0.5, ping: 0.22, rut: 0.42, dirt: 0.78, plough: 0.9,
  engine: 0.95, spool: 0.13, valve: 0.42, pops: 2.1, squeal: 0.5, scrub: 0.2, road: 0.45, wind: 0.22, spray: 0.35, whine: 0.075, starter: 0.5, hit: 1, cone: 0.6, tap: 0.8, crash: 1.7, soft: 0.62, click: 0.22, evening: 0.34, tick: 0.16, count: 0.2, voice: 1.5,
  snow: 0.62, gravel: 0.75, grass: 0.4, kerb: 0.8, drag: 0.8, ratchet: 0.2, breeze: 0.12, town: 0.12, crowd: 0.3, cheer: 0.55, bird: 0.07, chime: 0.22 };
// A crash sounds of what the car meets: another car, a steel barrier, a house or a tree; lightly (Tap) or hard (Hit). `soft` is snow or a landing.
const THINGS = ['car', 'rail', 'wall', 'tree'], HITS = [...THINGS.flatMap(k => [k + 'Tap', k + 'Hit']), 'soft'], DRAGS = ['railDrag', 'wallDrag'];
// How much echo each map gives back, and what you hear when standing still.
const PLACES = { city: { echo: 0.5, air: 'town' }, forest: { echo: 0.15, air: 'breeze' }, lake: { echo: 0.1, air: 'breeze' }, circuit: { echo: 0.24, air: 'breeze' }, ring: { echo: 0.24, air: 'breeze' }, cauldron: { echo: 0.2, air: 'breeze' }, jumps: { echo: 0.24, air: 'breeze' }, bikernieki: { echo: 0.2, air: 'breeze' }, bikerx: { echo: 0.2, air: 'breeze' }, derby: { echo: 0.42, air: 'breeze' }, riga: { echo: 0.55, air: 'town' } };

// `context` is only for tests: an OfflineAudioContext to render into.
export function createSound({ onPop = () => {}, context = null } = {}) {
  let ctx = context, live = null, bank = null, volume = 0.8, muted = false, place = 'city', started = false, paused = false;
  const api = { ready: false, renderMs: 0 };

  // ---------- Make the sounds in small slices so the page never freezes ----------
  const jobs = [], raw = { voices: [], pops: { crack: [], bang: [], gurgle: [] } };
  for (const [kind, count] of [['crack', 6], ['bang', 4], ['gurgle', 4]]) for (let i = 0; i < count; i++) jobs.push(() => raw.pops[kind].push(synth.pop(kind)));
  jobs.push(
    () => { raw.grip = foley.gripLoop(); }, () => { raw.slip = foley.slipLoop(); }, () => { raw.tear = foley.tearLoop(); }, () => { raw.grind = foley.grindLoop(); }, () => { raw.scrub = synth.noiseLoop(1.7, [[420, 0.8, 1], [1100, 0.9, 0.9], [2600, 0.8, 0.45]], 0.3); },
    () => { raw.road = synth.noiseLoop(1.9, [[62, 0.9, 1.6], [150, 0.8, 0.8], [520, 0.7, 0.16]], 0.18); }, () => { raw.wind = synth.noiseLoop(2.3, [[380, 0.6, 1], [900, 0.6, 0.5]]); },
    () => { raw.spray = synth.noiseLoop(1.5, [[3300, 0.6, 1], [6500, 0.7, 0.8], [900, 0.8, 0.3]], 0.2); },
    () => { raw.knocks = [synth.knock(), synth.knock(), synth.knock()]; raw.click = synth.click(); raw.starter = synth.starter(); raw.whine = synth.whineLoop(); raw.spool = spoolLoop(); raw.valve = [blowOff(false), blowOff(true)]; raw.echo = synth.streetEcho(); },
  );
  // Several of each, so that no two crashes sound the same.
  raw.layers = {}; for (const [k, count, make = foley[k]] of [['boom', 3], ['crush', 5], ['debris', 3, () => foley.debris(false)], ['glass', 3, () => foley.debris(true)], ['clang', 3], ['stone', 3], ['timber', 3], ['bumper', 4], ['landing', 3], ['ping', 9], ['rut', 5], ['explosion', 2], ['burning', 1]]) { raw.layers[k] = []; for (let i = 0; i < count; i++) jobs.push(() => raw.layers[k].push(make())); }
  jobs.push(() => { raw.dirt = foley.dirtLoop(); }, () => { raw.plough = foley.ploughLoop(); }, () => { raw.gravel = foley.stonesLoop(); });
  for (const k of ['snow', 'grass', 'kerb', 'breeze', 'town']) jobs.push(() => { raw[k] = synth[k + 'Loop'](); });
  jobs.push(() => { raw.crowd = synth.crowd(false); }, () => { raw.cheer = synth.crowd(true); },
    () => { raw.ratchet = synth.ratchet(); raw.bird = synth.bird(); raw.lap = synth.chime([660, 880]); raw.best = synth.chime([660, 880, 1320]); });
  // The recordings. Every voice is a loop of the engine at one speed, on the gas or off it. Under gas at low revs the quiet loops do for both.
  const loaded = Promise.all([recording('engine'), recording('hits')]).then(([engine, hits]) => {
    const cut = ([hz, at, n]) => ({ hz, data: engine.subarray(at, at + n), rate: RECORDED.rate }), pull = RECORDED.pull.map(cut), coast = RECORDED.coast.map(cut);
    raw.voices = [[...coast.filter(v => v.hz < 150), ...pull], coast]; raw.hits = Object.fromEntries(HITS.concat(DRAGS).map(k => [k, RECORDED[k].map(([at, n]) => hits.subarray(at, at + n))]));
  }).catch(e => {
    console.warn('The recordings did not load, so the sounds are made instead:', e); raw.voices = [true, false].map(on => SPARE.map(r => { const v = synth.engineLoop(r, on); return { hz: firing(v.rpm), data: v.data, rate: synth.RATE }; }));
    const spare = d => [Float32Array.from({ length: Math.floor(d.length * RECORDED.rate / synth.RATE) }, (_, i) => d[Math.floor(i * synth.RATE / RECORDED.rate)])]; raw.hits = Object.fromEntries([...HITS.map(k => [k, spare(k === 'soft' ? synth.whump() : k.endsWith('Tap') ? synth.thud() : synth.crunch(false))]), ...DRAGS.map(k => [k, spare(synth.scrapeLoop())])]);
  });
  const made = new Promise(done => {
    const work = () => {
      const t0 = performance.now();
      while (jobs.length && performance.now() - t0 < 8) jobs.shift()();
      api.renderMs += performance.now() - t0;
      if (jobs.length) setTimeout(work, 0); else loaded.then(() => { bank = raw; done(); });
    };
    setTimeout(work, 0);
  });

  // ---------- Wire up the mixer ----------
  function wire() {
    if (live || !bank || !ctx) return;
    const buffer = (channels, rate = synth.RATE) => { const b = ctx.createBuffer(channels.length, channels[0].length, rate); channels.forEach((d, i) => b.copyToChannel(d, i)); return b; };
    // A convolver only accepts a buffer at the sound card's own rate, which is 48000 on many computers, not 44100.
    const matched = channels => {
      const step = synth.RATE / ctx.sampleRate, n = Math.floor((channels[0].length - 1) / step), b = ctx.createBuffer(channels.length, n, ctx.sampleRate);
      channels.forEach((d, c) => { const out = b.getChannelData(c); for (let i = 0; i < n; i++) { const x = i * step, k = Math.floor(x); out[i] = (d[k] + (d[k + 1] - d[k]) * (x - k)) * step; } });
      return b;
    };
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const loop = (data, to, rate = 1, made) => { const s = ctx.createBufferSource(); s.buffer = buffer([data], made); s.loop = true; s.playbackRate.value = rate; s.connect(to); return s; };

    // Everything runs into a compressor, then the volume, then a gentle ceiling that cannot clip.
    const ceiling = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); }
    ceiling.curve = curve; ceiling.connect(ctx.destination);
    const master = gain(muted ? 0 : volume, ceiling), comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.16; comp.connect(master);
    const bus = gain(0.9, comp), echo = ctx.createConvolver(); echo.normalize = false; echo.buffer = matched(bank.echo); const echoBack = gain(PLACES[place].echo, bus); echo.connect(echoBack);
    const wet = v => gain(v, echo);

    // Engine: one loop for each speed, on and off the gas. All play at the pitch of the current engine speed and the nearest two are heard.
    const engine = gain(0, bus); engine.connect(wet(0.16));
    // The throttle opens the sound up: closed it is dull and distant, open it is bright. A late, quieter copy on each side makes it wide.
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.8; tone.frequency.value = 2000; tone.connect(engine);
    if (ctx.createStereoPanner) for (const [late, side] of [[0.009, -0.8], [0.0136, 0.8]]) { const d = ctx.createDelay(0.05), pan = ctx.createStereoPanner(); d.delayTime.value = late; pan.pan.value = side; engine.connect(d); d.connect(pan); pan.connect(gain(0.3, bus)); }
    const voices = [], sources = [];
    // The exhaust and the body of the car ring at their own pitches whatever the revs are. The recording and the made engine both go through them.
    const body = [0, 1, 2, 3, 4].map(() => { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.gain.value = 0; return f; }); body.forEach((f, i) => f.connect(body[i + 1] ?? tone));
    const real = gain(1, body[0]), made = gain(0, body[0]);
    bank.voices.forEach((list, side) => voices.push(list.map(v => { const g = gain(0, real), s = loop(v.data, g, firing(850) / v.hz, v.rate); sources.push(s); return { g: g.gain, s, hz: v.hz }; })));

    const part = (data, sendLevel, rate = 1, made) => { const g = gain(0, bus); if (sendLevel) g.connect(wet(sendLevel)); const s = loop(data, g, rate, made); sources.push(s); return { g: g.gain, rate: s.playbackRate }; };
    // Pops go round the compressor, which would squash them, and straight to the volume control.
    // Tyres: each axle has its own three stages, and the side that carries the weight is the louder one.
    const lean = ctx.createStereoPanner?.() ?? null, tyreBus = gain(1, lean ?? bus); if (lean) lean.connect(bus); tyreBus.connect(wet(0.13));
    const tyre = (data, rate) => { const g = gain(0, tyreBus), s = loop(data, g, rate); sources.push(s); return { g: g.gain, rate: s.playbackRate }; };
    const tyres = { lean: lean?.pan, grip: tyre(bank.grip, 1), rear: tyre(bank.slip, 1), front: tyre(bank.slip, 1.17), rearTear: tyre(bank.tear, 1), frontTear: tyre(bank.tear, 1.13) };
    const popBus = gain(LEVEL.pops, master); popBus.connect(wet(0.34));
    const hitBus = gain(1, bus); hitBus.connect(wet(0.2));
    // Crashes go round it too, so that a hard one is really louder than a knock.
    const crashBus = gain(0.85, master); crashBus.connect(wet(0.22));
    // Music that plays inside the roastery and is heard through its walls.
    const inside = ctx.createBiquadFilter(); inside.type = 'lowpass'; inside.frequency.value = 760; inside.Q.value = 0.4; const evening = gain(0, bus); inside.connect(evening); evening.connect(wet(0.5));
    live = {
      master, engine: engine.gain, tone: tone.frequency, voices, popBus, hitBus, crashBus, body, real: real.gain, made, loop, gain, spool: part(bank.spool, 0.1), valve: bank.valve.map(d => buffer([d])),
      inside, evening: evening.gain, ...tyres, layers: Object.fromEntries(Object.entries(bank.layers).map(([k, list]) => [k, list.map(d => buffer([d]))])), grind: part(bank.grind, 0.14), scrub: part(bank.scrub, 0.08), road: part(bank.road, 0), wind: part(bank.wind, 0), spray: part(bank.spray, 0), whine: part(bank.whine, 0.05), starter: buffer([bank.starter]),
      pops: Object.fromEntries(Object.entries(bank.pops).map(([k, list]) => [k, list.map(d => buffer([d]))])),
      ...Object.fromEntries(['snow', 'dirt', 'plough', 'gravel', 'grass', 'kerb', 'breeze', 'town'].map(k => [k, part(bank[k], 0)])), ...Object.fromEntries(DRAGS.map(k => [k, part(bank.hits[k][0], 0.12, 1, RECORDED.rate)])), hits: Object.fromEntries(HITS.map(k => [k, bank.hits[k].map(d => buffer([d], RECORDED.rate))])), crowd: part(bank.crowd, 0.1), echoBack: echoBack.gain,
      ...Object.fromEntries(['cheer', 'ratchet', 'bird', 'lap', 'best'].map(k => [k, buffer([bank[k]])])),
      knocks: bank.knocks.map(d => buffer([d])), click: buffer([bank.click]), boxes: [0, 1, 2, 3].map(() => buffer([synth.box(false)])), thud: buffer([synth.box(true)]),
    };
    const at = ctx.currentTime + 0.02; for (const s of sources) s.start(at);
    api.ready = true; fit();
  }
  const slide = (param, value, time = 0.03) => param.setTargetAtTime(value, ctx.currentTime, time);
  function play(buf, level, rate, to, delay = 0, pan = 0) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = level; s.connect(g);
    let end = g; if (pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan; g.connect(end); }
    end.connect(to); s.onended = () => { s.disconnect(); g.disconnect(); end.disconnect(); }; s.start(ctx.currentTime + delay);
  }

  // ---------- Popcorn ----------
  let nature = { pitch: 1, bright: 1, scale: 1, id: 'e46', redline: 6600 };
  // ---------- The engine of the chosen car ----------
  // Its loops are made the first time the car is chosen, one at a time between frames; until then the recording plays alone.
  const shelf = {}; let fitted = null;
  const tuned = (id, redline) => shelf[id] ??= new Promise(done => {
    const lists = [[], []], todo = motorJobs(MOTORS[id], redline, lists), next = () => { todo.shift()(); if (todo.length) setTimeout(next, 0); else { shelf[id].lists = lists; done(); fit(); } }; setTimeout(next, 0);
  });
  function fit() {
    const { id } = nature, m = MOTORS[id], lists = shelf[id]?.lists; if (!live || !lists || fitted?.id === id) return;
    if (fitted) { const old = fitted; slide(old.out.gain, 0, 0.03); for (const s of old.sources) s.stop(ctx.currentTime + 0.25); setTimeout(() => old.out.disconnect(), 400); }
    const out = live.gain(0, live.made), sources = [], at = ctx.currentTime + 0.02;
    const voices = lists.map(list => list.map(v => { const g = live.gain(0, out), s = live.loop(v.data, g, heard / v.rpm, v.rate); sources.push(s); return { g: g.gain, s, rpm: v.rpm }; }));
    for (const s of sources) s.start(at); live.made.gain.value = 0.66; slide(out.gain, 1, 0.05); slide(live.real, m.real * 0.8, 0.05);
    live.body.forEach((f, i) => { const [hz, q, dB] = m.body[i] ?? [1000, 1, 0]; slide(f.frequency, hz); slide(f.Q, q); slide(f.gain, dB); }); fitted = { id, m, out, voices, sources };
  }
  // Turbo pressure. It builds under gas and goes out through the valve when the gas closes.
  let boost = 0, surge = 0;
  function turbo(dt, car, on, rpm) {
    const m = fitted?.m; if (!m?.turbo) { slide(live.spool.g, 0, 0.05); boost = 0; return; }
    const shut = car.throttle < 0.35 || car.shift > 0, want = shut ? 0 : on * ramp(1900, 4600, rpm * nature.scale);
    if (shut && boost > 0.45) { const chatter = Math.random() < m.flutter; play(live.valve[chatter ? 1 : 0], LEVEL.valve * m.valve * boost * (car.shift > 0 ? 0.65 : 1), 0.92 + Math.random() * 0.16, live.hitBus, 0.02); boost = 0.12; }
    boost += (want - boost) * (1 - Math.exp(-dt / (want > boost ? 0.42 : 0.16)));
    slide(live.spool.g, LEVEL.spool * m.turbo * boost ** 1.6, 0.04); slide(live.spool.rate, 0.55 + 0.95 * boost + 0.25 * ramp(2500, 6600, rpm * nature.scale), 0.06);
  }
  let hot = 0, crackle = 0, fire = 0, lastShift = 0, lastGear = 0, load = 0, stutter = 0, volley = [], duck = 0, stun = 0, talk = null;
  function firePop(kind, strength) {
    const list = live.pops[kind], level = strength * (kind === 'bang' ? 1 : kind === 'crack' ? 0.78 : 0.6);
    play(list[Math.random() * list.length | 0], level, 0.86 + Math.random() * 0.32, live.popBus, 0, (Math.random() - 0.5) * 0.3);
    duck = Math.max(duck, clamp(strength) * (kind === 'gurgle' ? 0.3 : 0.6));      // the engine steps back for a moment, so the pop stands out
    onPop(clamp(strength * (kind === 'bang' ? 1.1 : kind === 'crack' ? 0.8 : 0.35)));
  }
  function popcorn(dt, car, input) {
    const gas = car.throttle, rpm = car.rpm * nature.scale;       // as if every engine stopped at the same speed
    // Hard driving leaves fuel in the hot exhaust; lifting off sets it alight.
    if (gas > 0.5 && rpm > 2700) hot = Math.min(1, hot + dt * 1.9);
    if (gas < 0.3) {
      if (hot > 0.15 && rpm > 2900) {
        crackle = hot * ramp(2000, 5600, rpm); hot = 0;
        if (Math.random() < 0.55 + 0.45 * crackle) volley.push([0, 'bang', 0.6 + 0.4 * crackle]);
      }
    } else if (gas > 0.5) crackle = 0;
    if (crackle > 0) {
      crackle = rpm < 1900 ? 0 : crackle * Math.exp(-dt / 0.75);
      fire += dt * (36 * crackle ** 1.2 + (rpm > 2300 ? 1.8 : 0)) * (0.35 + 0.65 * ramp(1900, 3800, rpm)) * -Math.log(1 - Math.random() * 0.999);
      if (fire >= 1) {
        fire = 0; const r = Math.random(), s = 0.34 + 0.45 * Math.random() + 0.3 * crackle;
        firePop(r < 0.52 ? 'crack' : r < 0.52 + 0.24 * crackle ? 'bang' : 'gurgle', Math.min(1, s)); return;
      }
      if (crackle < 0.012) crackle = 0;
    }
    // A bang or two on each change of gear.
    if (car.shift > 0 && lastShift === 0) {
      const up = car.gear > lastGear; play(live.click, LEVEL.click, 0.92 + Math.random() * 0.16, live.hitBus);
      if (up && input.gas > 0.5) { volley.push([0.03, 'bang', 0.6 + Math.random() * 0.2]); if (Math.random() < 0.5) volley.push([0.07 + Math.random() * 0.03, 'crack', 0.7]); if (Math.random() < 0.35) volley.push([0.13, 'crack', 0.45]); }
      else if (!up && rpm > 2600) volley.push([0.04, 'crack', 0.45]);
    }
    lastShift = car.shift; lastGear = car.gear;
    // On the limiter the ignition cuts in and out.
    if (rpm > 6480 && input.gas > 0.5) { stutter += dt * 15; if (stutter > 1) { stutter -= 1; volley.push([0, Math.random() < 0.3 ? 'bang' : 'crack', 0.45 + Math.random() * 0.35]); } } else stutter = 0;
    volley = volley.filter(v => { v[0] -= dt; if (v[0] <= 0) firePop(v[1], v[2]); return v[0] > 0; });
  }

  // ---------- Key in the lock ----------
  // `age` counts from the first frame with sound: the starter turns, the engine catches, flares and settles.
  let age = 0, turned = false, heard = 850, home = false; const CATCH = 0.84;
  // Two neighbouring loops share the current engine speed.
  const electric = () => !!MOTORS[nature.id]?.electric;
  function motor(rpm, on, level) {
    if (electric()) return hum(rpm, on, level);
    const m = fitted?.m, revs = firing(rpm) * 20, hz = m ? strokes(m, revs) : firing(rpm) * nature.pitch, rev = ramp(700, 6600, rpm * nature.scale);
    if (m) fitted.voices.forEach((list, side) => {
      let k = 0; while (k < list.length - 2 && revs > list[k + 1].rpm) k++; const t = ramp(list[k].rpm, list[k + 1].rpm, revs), much = (side ? 1 - on : on) ** 0.7;
      list.forEach((v, i) => { slide(v.g, much * (i === k ? 1 - t : i === k + 1 ? t : 0), 0.018); slide(v.s.playbackRate, revs / v.rpm, 0.02); });
    });
    live.voices.forEach((list, side) => {
      let k = 0; while (k < list.length - 2 && hz > list[k + 1].hz) k++; const t = ramp(list[k].hz, list[k + 1].hz, hz), much = Math.sqrt(side ? 1 - on : on);
      list.forEach((v, i) => { slide(v.g, much * Math.sqrt(i === k ? 1 - t : i === k + 1 ? t : 0), 0.018); slide(v.s.playbackRate, hz / v.hz, 0.02); });
    });
    slide(live.engine, level * LEVEL.engine * 0.9 * (0.44 + 0.56 * rev ** 0.9) * (0.50 + 0.50 * on), 0.012); slide(live.tone, (m?.top ?? nature.bright) * (1400 + 1900 * rev + (3600 + 9700 * rev) * on), on > 0.5 ? 0.05 : 0.09);
  }
  // The electric motor: silent at rest, a rising song under way, softer when the car rolls.
  function hum(rpm, on, level) {
    const m = fitted?.m; if (!m?.electric) return slide(live.engine, 0, 0.02);
    fitted.voices.forEach((list, side) => { let k = 0; while (k < list.length - 2 && rpm > list[k + 1].rpm) k++; const t = ramp(list[k].rpm, list[k + 1].rpm, rpm), much = (side ? 1 - on : on) ** 0.7; list.forEach((v, i) => { slide(v.g, much * (i === k ? 1 - t : i === k + 1 ? t : 0), 0.02); slide(v.s.playbackRate, Math.max(0.04, rpm / v.rpm), 0.025); }); });
    slide(live.engine, level * LEVEL.engine * ramp(20, 700, rpm) * (0.22 + 0.42 * ramp(0, 6600, rpm)) * (0.45 + 0.55 * on), 0.03); slide(live.tone, 1500 + 5200 * ramp(300, 5000, rpm) * (0.5 + 0.5 * on), 0.06);
  }
  // ---------- Called every frame ----------
  api.update = (dt, car, input = {}, { wet = 0, speed = Math.hypot(car.u, car.v), spray = wet, snow = 0, ice = 0, dirt = 0, gravel = 0, grass = 0, kerb = 0, crowd = 0, air = 0, hold = 1 } = {}) => {
    if (!live || paused || home || !(dt > 0)) return;
    if (!turned) { turned = true; play(live.click, LEVEL.click * 1.4, 0.8, live.hitBus); if (!electric()) play(live.starter, LEVEL.starter, 1, live.hitBus, 0.05); } if (!electric() && age < CATCH && age + dt >= CATCH) firePop('gurgle', 0.7); age += dt;
    const caught = ramp(CATCH, CATCH + 0.07, age), flare = age > CATCH ? 1750 * (1 - Math.exp(-(age - CATCH) / 0.06)) * Math.exp(-(age - CATCH) / 0.32) : 0;
    // The ear hears a heavy flywheel: the revs glide, they never jump.
    heard += ((electric() ? car.rpm * nature.scale : Math.max(car.rpm, 850 + flare)) - heard) * (1 - Math.exp(-dt * 13));
    sway += ((Math.random() - 0.5) * 60 - sway) * (1 - Math.exp(-dt * 7));       // an engine never idles perfectly evenly
    const rpm = electric() ? heard : clamp(heard + sway * (1 - ramp(900, 1800, heard)), 700, 6900), cutting = car.shift > 0 || (stutter > 0 && stutter < 0.45);
    load += ((cutting ? 0 : car.throttle) - load) * (1 - Math.exp(-dt * (cutting ? 45 : 24)));
    if (car.shift > 0) surge = 1; else surge *= Math.exp(-dt / 0.12);       // the next gear bites: a short bark
    const on = Math.min(1, load * 1.15); motor(rpm, on, caught * (1 - Math.max(duck, stun, talk ? 0.35 : 0)) * (1 - 0.2 * ramp(2, 7, Math.max(car.rearSlip, car.frontSlip)) * (1 - clamp(wet))) * (car.shift > 0 ? 0.6 : 1 + 0.28 * surge * on)); turbo(dt, car, on, rpm); duck *= Math.exp(-dt / 0.09); stun *= Math.exp(-dt / 0.45);

    // Tyres: a squeal that climbs with the slide and turns to a roar when the wheels really spin.
    const down = 1 - clamp(air), dry = (1 - 0.85 * clamp(wet)) * (1 - clamp(gravel + grass + dirt)) * down, stop = (input.brake > 0.3 && car.u > 2 ? 1 : 0) * ramp(5, 9.5, -(car.ax ?? 0)),      // tyres at their limit under hard braking
      rs = car.rearSlip, fs = car.frontSlip, moving = ramp(0.5, 3, Math.max(speed, rs));
    // First a moan while the tyres still hold but are near their limit, then the squeal as they let go, then a roar when they are gone.
    const pull = Math.hypot(car.ay ?? 0, input.brake > 0.1 ? car.ax ?? 0 : 0) / (9.81 * hold), near = ramp(0.5, 1, pull) * ramp(4, 11, speed);
    const quickly = (p, v) => slide(p, v, v > (was.get(p) ?? 0) ? 0.022 : 0.085, was.set(p, v)), stage = (squeal, tear, slip, extra, pitch) => {
      const gone = ramp(5.5, 15, slip), begun = Math.max(ramp(1.1, 4.6, slip), extra) ** 0.8;
      quickly(squeal.g, LEVEL.slip * dry * moving * begun * (1 - 0.6 * gone)); slide(squeal.rate, pitch * (0.84 + 0.22 * ramp(1, 9, slip) + 0.1 * ramp(6, 34, speed) - 0.16 * gone), 0.07);
      quickly(tear.g, LEVEL.tear * dry * moving * gone ** 0.7); slide(tear.rate, pitch * (0.78 + 0.42 * ramp(5, 26, slip)), 0.09);
    };
    stage(live.rear, live.rearTear, rs, 0, 1); stage(live.front, live.frontTear, fs * 0.92, 0.6 * stop, 1.15);
    slide(live.grip.g, LEVEL.grip * dry * near * (1 - 0.75 * ramp(3, 8, Math.max(rs, fs))), 0.05); slide(live.grip.rate, 0.82 + 0.3 * near + 0.14 * ramp(8, 40, speed), 0.08);
    if (live.lean) slide(live.lean, clamp((car.ay ?? 0) / 9.81, -1, 1) * 0.38, 0.12);
    // Stones thrown up against the floor.
    const loose = clamp(gravel + dirt * 0.4); if (loose > 0.15 && Math.random() < dt * 20 * loose * down * ramp(3, 24, speed + rs)) layer('ping', LEVEL.ping * (0.25 + 0.75 * Math.random() ** 2), 0.75 + Math.random() * 0.6, 0, Math.random() * 1.4 - 0.7, live.hitBus);
    slide(live.scrub.g, LEVEL.scrub * (1 - 0.85 * clamp(dirt + gravel)) * moving * down * (1 - 0.5 * wet) * Math.max(ramp(1, 13, rs + fs * 0.5), 0.55 * stop), 0.06); slide(live.scrub.rate, 0.8 + 0.5 * ramp(0, 20, rs), 0.1);
    slide(live.road.g, LEVEL.road * down * (1 - 0.5 * snow) * ramp(0.5, 32, speed) ** 0.8, 0.1); slide(live.road.rate, 0.75 + 0.6 * ramp(0, 45, speed), 0.1);
    slide(live.wind.g, LEVEL.wind * ramp(6, 52, speed) ** 1.6, 0.15); slide(live.wind.rate, 0.8 + 0.5 * ramp(5, 50, speed), 0.15);
    const whine = ramp(3, 34, speed); slide(live.whine.g, LEVEL.whine * whine * (0.35 + 0.65 * on), 0.08); slide(live.whine.rate, 0.35 + 2.1 * ramp(0, 45, speed), 0.05);
    slide(live.spray.g, LEVEL.spray * clamp(spray) * ramp(1, 18, speed + rs * 0.6), 0.05);
    // The ground under the wheels. A sliding wheel is louder than a rolling one.
    const busy = ramp(0.4, 20, speed + rs * 0.7) ** 0.7, quick = 0.72 + 0.6 * ramp(0, 34, speed + rs * 0.5);
    slide(live.snow.g, LEVEL.snow * snow * (1 - 0.85 * ice) * down * busy, 0.05); slide(live.snow.rate, quick, 0.08);
    // Packed dirt: it drums under a rolling wheel and is torn up by a sliding one, and now and then a wheel drops into a rut.
    const slid = Math.max(rs, fs * 0.9), dig = ramp(1.4, 9, slid), roll = ramp(0.6, 24, speed);
    slide(live.dirt.g, LEVEL.dirt * dirt * down * roll ** 0.65 * (1 - 0.35 * dig), 0.05); slide(live.dirt.rate, 0.62 + 0.62 * ramp(1, 32, speed), 0.09);
    slide(live.plough.g, LEVEL.plough * dirt * down * dig ** 0.8, dig > 0.3 ? 0.03 : 0.08); slide(live.plough.rate, 0.74 + 0.5 * ramp(2, 20, slid), 0.07);
    if (dirt > 0.4 && Math.random() < dt * 5.5 * down * ramp(3, 20, speed)) layer('rut', LEVEL.rut * (0.3 + 0.7 * Math.random() ** 1.5) * (0.5 + 0.5 * roll), 0.85 + Math.random() * 0.35, 0, Math.random() * 0.8 - 0.4, live.hitBus);
    slide(live.gravel.g, LEVEL.gravel * gravel * busy, 0.04); slide(live.gravel.rate, quick, 0.08);
    slide(live.grass.g, LEVEL.grass * grass * busy, 0.05); slide(live.grass.rate, quick, 0.08);
    slide(live.kerb.g, LEVEL.kerb * kerb * ramp(0.5, 9, speed), 0.015); slide(live.kerb.rate, clamp(speed / 0.9 / 12, 0.2, 3.4), 0.03);
    for (const k of DRAGS) { slide(live[k].g, LEVEL.drag * rub[k], 0.03); slide(live[k].rate, 0.7 + 0.6 * ramp(2, 35, speed), 0.06); }
    slide(live.grind.g, LEVEL.grind * Math.max(rub.railDrag, rub.wallDrag * 0.55), 0.025); slide(live.grind.rate, (rub.railDrag >= rub.wallDrag ? 0.8 : 0.58) + 0.45 * ramp(2, 38, speed), 0.06); for (const k of DRAGS) rub[k] *= Math.exp(-dt / 0.11);
    // The place: town hum or wind, people in the grandstand, now and then a bird.
    for (const k of ['breeze', 'town']) slide(live[k].g, PLACES[place].air === k ? LEVEL[k] : 0, 0.4);
    slide(live.crowd.g, LEVEL.crowd * clamp(crowd) * (1 + joy), 0.2); joy *= Math.exp(-dt / 2);
    if (place !== 'city' && (nextBird -= dt) < 0) { nextBird = 5 + Math.random() * 14; play(live.bird, LEVEL.bird * (0.4 + 0.6 * Math.random()), 0.9 + Math.random() * 0.25, live.hitBus, 0, Math.random() * 1.6 - 0.8); }
    if (input.hand && !pulled && speed < 60) play(live.ratchet, LEVEL.ratchet, 0.95 + Math.random() * 0.1, live.hitBus); pulled = !!input.hand;
    if (!electric()) popcorn(dt, car, input);
  };
  const was = new Map(), layer = (k, level, rate = 1, delay = 0, pan = 0, to = live.crashBus) => { const l = live.layers[k]; if (level > 0.01) play(l[Math.random() * l.length | 0], level, rate, to, delay, pan); };
  const rub = { railDrag: 0, wallDrag: 0 }; let sway = 0, joy = 0, nextBird = 4, pulled = false;
  // Each car has its own voice: the van's engine is lower and duller.
  api.engine = (pitch, bright, redline = 6600, id = 'e46') => { nature = { pitch, bright, scale: 6600 / redline, id: MOTORS[id] ? id : 'e46', redline }; boost = 0; tuned(nature.id, redline); fit(); };
  api.tuned = id => shelf[id];
  api.place = id => { place = PLACES[id] ? id : 'city'; rub.railDrag = rub.wallDrag = joy = 0; if (live) slide(live.echoBack, PLACES[place].echo, 0.1); };
  // Called while the car slides along something hard; metres a second.
  api.scrape = (v, on = 'wall') => { const k = on === 'rail' ? 'railDrag' : 'wallDrag'; rub[k] = Math.max(rub[k], ramp(2, 22, v) ** 0.8); };
  api.lap = best => { if (!live || paused) return; play(best ? live.best : live.lap, LEVEL.chime, 1, live.hitBus); };
  api.cheer = near => { if (!live || paused || !(near > 0.05)) return; joy = 1.5; play(live.cheer, LEVEL.cheer * near, 0.96 + Math.random() * 0.08, live.hitBus, 0, -0.3); };
  // A cardboard box: bursting, or only thudding down.
  let lastBox = -1, thuds = 0;
  api.box = (strength, soft, pan = 0) => {
    if (!live || paused || !(strength > 0.03) || ctx.currentTime - lastBox < (soft ? 0.07 : 0.028)) return; lastBox = ctx.currentTime;
    play(soft ? live.thud : live.boxes[thuds++ % 4], (soft ? 0.5 : 0.85) * (0.35 + 0.65 * clamp(strength)), 0.82 + Math.random() * 0.4, live.hitBus, 0, pan);
  };
  // Something blows up; `near` is 1 beside it and close to 0 across the arena. Far away it is a dull thud.
  api.blast = (near, pan = 0) => { if (!live || paused) return; const s = clamp(near); duck = Math.max(duck, 0.85 * s); stun = Math.max(stun, 0.8 * s); layer('explosion', LEVEL.explosion * (0.2 + 0.8 * s), 0.8 + 0.2 * s + Math.random() * 0.06, 0, pan * 0.6); layer('burning', LEVEL.burning * s * s, 0.9 + Math.random() * 0.2, 0.5, pan); };
  let lastHit = -1, lastCone = -1;
  // `on` says what was hit: one of THINGS, or 'soft' for a snow bank or a landing, a push without metal.
  api.hit = (strength, on = 'car') => {
    if (!live || paused || !(strength > 0.03) || ctx.currentTime - lastHit < 0.09) return; lastHit = ctx.currentTime;
    const s = clamp(strength), pick = k => live.hits[k][Math.random() * live.hits[k].length | 0], rate = 0.92 + Math.random() * 0.14, pan = (Math.random() - 0.5) * 0.3;
    if (on === 'land') { duck = Math.max(duck, 0.3 * s); return layer('landing', LEVEL.landing * (0.25 + 0.9 * s), 0.92 + Math.random() * 0.16); }
    if (on === 'soft') return play(pick('soft'), LEVEL.soft * s ** 0.6, rate, live.crashBus);
    // A crash is built in layers. A knock is only the bumper; harder, and the weight comes in, metal folds, bits fall off, and last the glass goes. The harder, the lower.
    duck = Math.max(duck, 0.8 * ramp(0.08, 0.6, s)); stun = Math.max(stun, 0.7 * ramp(0.25, 0.9, s));       // after a big one it stays back, so the bits are heard
    const hard = ramp(0.1, 0.42, s), deep = 1.08 - 0.2 * s, own = { rail: 'clang', wall: 'stone', tree: 'timber' }[on], any = () => 0.93 + Math.random() * 0.14;
    layer('bumper', LEVEL.bumper * (1 - 0.7 * hard) * (0.3 + 1.6 * s), any(), 0, pan); if (hard < 1) play(pick(on + 'Tap'), LEVEL.tap * 0.7 * (1 - hard) * (0.4 + 2 * s), rate * 1.05, live.crashBus, 0, pan);
    if (own) layer(own, LEVEL[own] * (0.12 + 0.88 * ramp(0.05, 0.6, s)), any() * deep, 0, pan);
    layer('boom', LEVEL.boom * ramp(0.06, 0.6, s) ** 0.8, any() * deep);
    if (hard > 0) { play(pick(on + 'Hit'), LEVEL.crash * 0.55 * hard * (0.3 + 0.7 * s), rate * deep, live.crashBus, 0, pan); layer('crush', LEVEL.crush * hard * (0.35 + 0.65 * s) * (on === 'tree' ? 0.75 : 1), any() * deep, 0.006, pan); }
    layer(s > 0.55 ? 'glass' : 'debris', LEVEL.debris * ramp(0.2, 0.75, s), any(), 0.07 + 0.05 * Math.random(), -pan * 1.6);
  };
  api.cone = strength => {
    if (!live || paused || !(strength > 0) || ctx.currentTime - lastCone < 0.03) return; lastCone = ctx.currentTime;
    play(live.knocks[Math.random() * 3 | 0], LEVEL.cone * (0.35 + 0.65 * clamp(strength)), 0.9 + Math.random() * 0.25, live.hitBus, 0, (Math.random() - 0.5) * 0.5);
  };

  // ---------- The start screen ----------
  // An evening in front of the roastery: the town far away and slow music from inside. The engine is off; `api.home(false)` turns the key again.
  let bar = 0, next = 0, blip = 9;
  const CHORDS = [[110, 261.6, 329.6, 392, 493.9], [87.3, 220, 261.6, 329.6, 392], [130.8, 246.9, 293.7, 329.6, 392], [98, 246.9, 293.7, 329.6, 440]], BEAT = 0.82;
  function note(hz, at, len, level, to, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz; o.connect(g); g.connect(to); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + Math.min(0.012, len / 4)); g.gain.exponentialRampToValueAtTime(level * 0.001, at + len);
    o.start(at); o.stop(at + len); o.onended = () => { o.disconnect(); g.disconnect(); }; return o;
  }
  api.home = on => {
    if (on === home) return; home = on; if (!on) { age = 0; turned = false; heard = 850; } blip = 9; hot = crackle = 0; volley = [];
    if (!live) return; slide(live.evening, on ? LEVEL.evening : 0, on ? 1.2 : 0.25); if (on) hush();
  };
  const hush = () => { slide(live.engine, 0, 0.08); for (const k of ['grip', 'rear', 'front', 'rearTear', 'frontTear', 'grind', 'scrub', 'road', 'wind', 'spray', 'whine', 'spool', 'snow', 'dirt', 'plough', 'gravel', 'grass', 'kerb', 'breeze', 'crowd', ...DRAGS]) slide(live[k].g, 0, 0.1); slide(live.town.g, LEVEL.town * 0.4, 0.8); };
  api.evening = dt => {
    if (!live || paused || !home) return; const now = ctx.currentTime;
    if (next < now) { next = now + 0.1; slide(live.evening, LEVEL.evening, 1.2); hush(); }
    if (next < now + 0.6) {
      const c = CHORDS[bar % 4], up = (bar / 4 | 0) % 2;
      note(c[0], next, BEAT * 3.4, 0.5, live.inside); note(c[0] * 1.5, next + BEAT * 2.5, BEAT * 1.3, 0.3, live.inside);
      c.slice(1).forEach((hz, i) => { for (const [k, level] of [[1, 0.17], [2, 0.05], [3.01, 0.03]]) note(hz * k, next + i * 0.018, BEAT * 3.6 / k, level, live.inside); });
      [[1.5, 4], [2, 3], [3, up ? 2 : 4], [3.5, 1]].forEach(([b, i], q) => { if (q % 2 === up || Math.random() < 0.5) for (const [k, level] of [[2, 0.13], [4, 0.03]]) note(c[i] * k, next + b * BEAT, BEAT * 1.6, level, live.inside); });
      for (const b of [0, 2]) { const o = note(62, next + b * BEAT, 0.22, 0.75, live.inside); o.frequency.setValueAtTime(115, next + b * BEAT); o.frequency.exponentialRampToValueAtTime(50, next + b * BEAT + 0.09); }
      next += BEAT * 4; bar++;
    }
    // The chosen car answers with a short touch of the gas.
    if (blip < 1.7) { blip += dt; const up = ramp(0.12, 0.4, blip) * (1 - ramp(0.5, 1.3, blip)); motor((electric() ? 0 : 900) + 3300 * up, blip < 0.48 ? ramp(0.08, 0.2, blip) : 0, 0.62 * ramp(0, 0.1, blip) * (1 - ramp(1.2, 1.6, blip))); if (blip >= 1.7) slide(live.engine, 0, 0.05); }
  };
  api.blip = () => { if (home) blip = 0; };
  // Buttons: a small wooden tick, two rising ones for a choice.
  api.tap = (choice = false) => {
    if (!live || paused) return; const at = ctx.currentTime + 0.004;
    for (const [t, k] of choice ? [[0, 1], [0.055, 1.33]] : [[0, 1]]) { note(880 * k, at + t, 0.055, LEVEL.tick, live.hitBus, 'triangle'); note(230 * k, at + t, 0.05, LEVEL.tick * 1.6, live.hitBus); }
  };
  // Three short tones and a long high one.
  api.count = go => { if (!live || paused) return; const at = ctx.currentTime + 0.004, hz = go ? 1046.5 : 523.3, len = go ? 0.75 : 0.24; note(hz, at, len, LEVEL.count, live.hitBus, 'triangle'); note(hz * 2, at, len * 0.7, LEVEL.count * 0.3, live.hitBus); note(hz / 2, at, len, LEVEL.count * 0.6, live.hitBus); };

  // ---------- The announcer ----------
  // One word at a time: a new one cuts the old one short, or with `wait` follows it. It goes round the compressor, as the pops do, and the engine steps back.
  let words = null, talkEnd = 0; const spoken = recording('voices').then(d => { words = d; }).catch(e => console.warn('The announcer did not load:', e));
  api.spoken = spoken; api.voice = true;
  api.say = (word, wait = false) => {
    if (!live || paused || !words || !api.voice || !VOICES.words[word]) return; const [at, n] = VOICES.words[word], now = ctx.currentTime, start = wait ? Math.max(now, talkEnd - 0.45) : now;
    if (!wait) api.quiet();
    const b = ctx.createBuffer(1, n, VOICES.rate); b.copyToChannel(words.subarray(at, at + n), 0); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = LEVEL.voice; s.connect(g); g.connect(live.master);
    s.onended = () => { s.disconnect(); g.disconnect(); if (talk?.s === s) talk = null; }; s.start(start); talk = { s, g }; talkEnd = start + n / VOICES.rate;
  };
  api.quiet = () => { if (!talk) return; talk.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); talk.s.stop(ctx.currentTime + 0.12); talk = null; talkEnd = 0; };

  // ---------- Controls ----------
  api.start = async () => {
    try {
      if (!ctx) { const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!Ctx) return; ctx = new Ctx({ latencyHint: 'interactive' }); }
      if (!context && ctx.state !== 'running' && !paused) ctx.resume().catch(() => {});
      if (started) return; started = true;
      await made; wire();
    } catch (e) { console.warn('Sound is not available:', e); }
  };
  const applyVolume = () => { if (live) slide(live.master.gain, muted ? 0 : volume, 0.02); };
  api.setVolume = v => { volume = clamp(v); applyVolume(); };
  api.toggleMute = () => { muted = !muted; applyVolume(); return muted; };
  api.suspend = () => { paused = true; if (!context) ctx?.suspend().catch(() => {}); };
  api.resume = () => { paused = false; if (!context) ctx?.resume().catch(() => {}); };
  // Browsers may refuse or stop sound until the next click or key press, so every one of them tries again.
  api.wake = () => { if (started && !paused && !context && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };
  api.made = made;
  return api;
}
