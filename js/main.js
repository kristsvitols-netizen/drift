import * as THREE from 'three';
import { createGraphics } from './graphics.js';
import { createSky, moodOf, otherTime, TIMES } from './sky.js';
import { createGroundMaterial, createPavementMaterial, puddleAt, setWet } from './surfaces.js';
import { createSmoke, createSkids } from './effects.js';
import { buildCity, SPAWN } from './city.js';
import { groundY as groundAt } from './city-plan.js';
import { createGhost, createLaps, clockText } from './laps.js';
import { gridPlace, startGrid } from './start-grid.js';
import { createRacingLine, VANS } from './racing-line.js';
import { buildCar } from './car.js';
import { buildTourneo } from './car-tourneo.js';
import { buildE36 } from './car-e36.js';
import { buildT2 } from './car-t2.js';
import { buildRx } from './car-rx.js';
import { buildBuzz } from './car-buzz.js';
import { createTogether } from './together.js';
import { createReflections } from './reflections.js';
import { createFlames } from './flames.js';
import { createSound } from './sound.js';
import { createFlow } from './flow.js';
import { createShared } from './shared.js';
import { createPhoto } from './photo.js';
import { buildRoastery, HOME } from './roastery.js';
import { coffeeStand } from './coffee.js';
import { createDamage, createChips, LEAST } from './damage.js';
import { quickest } from './pace.js';
import { SOIL } from './finish.js';
import { createCar, step, CAR, DEFAULT_TUNE, useSpec } from './physics.js';

const $ = id => document.getElementById(id), DEG = 180 / Math.PI;
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 1, 0.1, 1600);
const lamps = [];
// The cars are built when first chosen, then kept. `model` is the one being driven.
const CARS = { e46: { name: 'E46 Compact', voice: [1, 1], build: buildCar, wheel: .31, box: [1, 1.5, -2.32, 2.12], size: { half: .86, front: 2.05, back: -2.17 } }, tourneo: { name: 'Tourneo Connect', voice: [.74, .6], build: buildTourneo, wheel: .33, box: [1.12, 1.95, -2.42, 2.32], size: { half: .92, front: 2.2, back: -2.3 } }, e36: { name: 'E36 Touring', voice: [.95, .95], build: buildE36, wheel: .317, box: [1.0, 1.47, -2.44, 2.2], size: { half: .85, front: 2.11, back: -2.32 } }, t2: { name: 'VW T2', voice: [.68, .5], build: buildT2, wheel: .33, box: [1.02, 2.05, -2.38, 2.36], size: { half: .87, front: 2.22, back: -2.25 } }, rx: { name: 'RX Supercar', voice: [1.12, 1.1], build: buildRx, wheel: .325, box: [1.06, 1.62, -2.24, 2.1], size: { half: .93, front: 1.98, back: -2.02 } }, buzz: { name: 'VW ID. Buzz', voice: [1, 1], cam: [.8, .45], build: buildBuzz, wheel: .365, box: [1.18, 2.05, -2.5, 2.44], size: { half: .98, front: 2.3, back: -2.39 } } };
let carId = 'e46'; try { const saved = localStorage.getItem('drift-car'); if (Object.hasOwn(CARS, saved)) carId = saved; } catch { /* storage is optional */ }
let model = null, flames = null, reflections = null, damage = null;
const smoke = createSmoke(scene), skids = createSkids(scene);
const graphics = createGraphics(renderer, scene, camera, { sky: createSky(), lamps });
const chips = createChips(scene), hideFromPaint = [smoke.points, chips.mesh];
function takeCar(id) {
  const K = CARS[id]; if (!K.model) { K.model = K.build(); scene.add(K.model.car); K.bodyY = K.model.body.position.y; K.model.helm.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive?.setHex(0x23262d); } });   // the wheel stands out from the dark cabin
  K.damage = createDamage(K.model, K.size); K.flames = createFlames(K.model.body, K.model.pipes); hideFromPaint.push(K.model.car); K.reflections = createReflections(renderer, scene, K.model.car, hideFromPaint); }
  for (const k of Object.values(CARS)) if (k.model) k.model.car.visible = k === K;
  carId = id; ({ model, flames, reflections, damage } = K); useSpec(id); voiceOf();
}
let sound = null;
function voiceOf() { sound?.engine(...CARS[carId].voice, CAR.redline, carId); }
takeCar(carId);
try { sound = createSound({ onPop: p => { flames.pop(p); flow.pop(); } }); } catch (e) { console.warn('No sound:', e); }
voiceOf();

// ---------- Maps: built when first chosen, then kept ----------
const circuit = async (group, id) => { const [{ circuitBuilder }, plan] = await Promise.all([import('./circuit.js'), import(`./${id}-plan.js`)]); return circuitBuilder(plan.default)(group, renderer); };
const winter = async (group, id) => { const [{ winterBuilder }, plan] = await Promise.all([import('./forest.js'), import(`./${id}-plan.js`)]); return winterBuilder(plan)(group, renderer); };
// What the derby needs from the game, in the arena and on the other maps.
const brawlEnv = { hide: hideFromPaint, cars: CARS, smoke, chips, look: () => reflections.map, sound: () => sound, flow: { smash: n => flow.smash(n), ram: v => flow.ram(v), wreck: t => flow.wreck(t), fresh: () => flow.fresh(), blast: n => flow.blast(n) }, shock: (...a) => { shoved(a); model.pop?.(); lift.bump = -.16; }, quake: k => { quake = Math.max(quake, k); }, held: () => flow.held || flow.over || !started, online: () => together.state === 'on' };
const MAPS = {
  city: { name: 'City', build: async group => { group.add((await import('./city-spots.js')).paintSpots(groundAt)); const made = buildCity(group, { groundMaterial: createGroundMaterial(), pavementMaterial: createPavementMaterial() }); coffeeStand(group, made.boxes); return { ...made, spawn: SPAWN, gridWidth: -7 }; } },
  forest: { name: 'Winter forest', build: group => winter(group, 'forest') },
  lake: { name: 'Frozen lake', build: group => winter(group, 'lake') },
  circuit: { name: 'Race track', build: group => circuit(group, 'circuit') },
  ring: { name: 'Rocket Bean Ring', build: group => circuit(group, 'ring') },
  cauldron: { name: 'Raganas katls', build: group => circuit(group, 'cauldron') },
  jumps: { name: 'Jump park', build: group => circuit(group, 'jumps') },
  bikernieki: { name: 'Biķernieki', build: group => circuit(group, 'bikernieki') },
  bikerx: { name: 'Biķernieki RX', build: group => circuit(group, 'bikerx') },
  derby: { name: 'Derby arena', build: async group => (await import('./derby.js')).buildDerby(group, brawlEnv) },
  riga: { name: 'Riga streets', build: async group => (await import('./riga.js')).buildRiga(group, { groundMaterial: createGroundMaterial(), pavementMaterial: createPavementMaterial() }) },
};
// The start screen has a place of its own: the car in front of the roastery. The chosen map is loaded meanwhile, but not shown.
const home = new THREE.Group(); home.userData.lamps = buildRoastery(home).lamps; scene.add(home);
function scenery() {
  home.visible = !started; for (const o of scene.children) if (o.isPoints || o.isMesh && o.userData.ground) o.visible = started;       // smoke and tyre marks stay on the map
  for (const m of Object.values(MAPS)) if (m.group) m.group.visible = started && m.made === city;
  lamps.splice(0, Infinity, ...(started ? city?.lamps ?? [] : home.userData.lamps)); graphics.useMood(started ? moodOf(mapId, daytime.time) : 'home'); graphics.refresh();
  if (started) { if (city) { city.update?.(0, car.x, car.z); model.car.position.set(car.x, city.groundY(car.x, car.z), car.z); model.car.rotation.set(0, car.h, 0); } } else { const { x, z, h } = HOME.car; model.car.position.set(x, 0, z); model.car.rotation.set(0, h, 0); model.body.rotation.set(0, 0, 0); model.body.position.y = CARS[carId].bodyY; }
  setWet(!started); reflections.now();                 // the car must be in its new place first, or its paint mirrors the wrong spot
}
// Day, evening or night: picked at random when a map is opened, and again for the next drive from the start screen. `since` is when, in milliseconds.
const daytime = { time: null, since: 0 };
function pickTime() {
  const met = together.light(mapId); if (met) return setTime(met.time, met.age);      // somebody is there already
  let last = daytime.time; try { last ??= localStorage.getItem('drift-time'); } catch { /* storage is optional */ }
  setTime(otherTime(last), 0);
}
function setTime(time, age) { daytime.time = time; daytime.since = performance.now() - age * 1000; try { localStorage.setItem('drift-time', time); } catch { /* storage is optional */ } }
let city = null, cones = [], coneMesh = null, tall = [], laps = null, line = null, mapId = null, mapBusy = false;   // `city` is whichever map is showing
// The boxes and rivals of this map: always in the arena, elsewhere only while the game type is Derby.
const brawl = () => city?.derby ?? (flow.brawling ? MAPS[mapId].brawl?.fight ?? null : null);
// They are made when a derby is first driven on a map. `build` does it, `show` brings them in or takes them away.
async function makeBrawl() {
  const M = MAPS[mapId]; if (M.made.derby || M.brawl) return; mapBusy = true; document.body.classList.add('busy'); note('Stacking the boxes…', 60000);
  try { const { trackFight } = await import('./derby-tracks.js'); await new Promise(r => setTimeout(r, 60)); const b = trackFight(M.made, brawlEnv); b.fight.cast(carId); b.fight.boxes.reset(); b.fight.hidden(true); M.group.add(b.group); M.brawl = b; } finally { mapBusy = false; document.body.classList.remove('busy'); $('note').classList.remove('on'); }
}
function showBrawl() { const now = MAPS[mapId]?.brawl; for (const M of Object.values(MAPS)) if (M.brawl) M.brawl.fight.hidden(M.brawl !== now || !flow.brawling); if (line) line.group.visible = aids.line && !flow.brawling; $('legend').hidden = !(line && aids.line) || flow.brawling; }
async function useMap(id) {
  if (mapBusy || id === mapId || !MAPS[id]) return;
  mapBusy = true; const M = MAPS[id]; document.body.classList.add('busy'); $('loading').textContent = `Loading ${M.name}…`;
  try {
    if (!M.made) {
      if (mapId) { if (started) note(`Loading ${M.name}…`, 60000); await new Promise(r => setTimeout(r, 240)); }
      const group = new THREE.Group(); group.visible = false; scene.add(group);
      try { M.made = await M.build(group); M.group = group; } catch (e) { scene.remove(group); throw e; }
      if (!M.made.noGrid) group.add(startGrid(M.made)); M.tall = M.made.boxes.filter(b => b.x1 - b.x0 > 3 && b.z1 - b.z0 > 3);
      if (M.made.track) { 
        const knots = (await import(`./line-${id}.js`)).default; M.lines = {};
        // The line is as fast as the car can follow it, so each van has one of its own.
        M.lineOf = car => { const k = VANS[car] ? car : 'car', was = M.lines[k]; if (was) return was; const l = M.lines[k] = createRacingLine(M.made.track, knots, id, M.made.groundY, car); l.group.userData.ground = true; group.add(l.group); hideFromPaint.push(l.group); return l; };
        M.lapsOf = {};
        M.guide = dt => { const q = line.guide(dt, Math.hypot(car.u, car.v)); q.y = M.made.track.roadY?.(M.made.track.locate(q.x, q.z).s) ?? 0; return q; };
      }
    }
    laps?.stop(); mapId = id; pickTime(); city = M.made; for (const k of Object.values(CARS)) { k.model?.finish.wash(); k.model?.finish.cool(); } ({ cones, coneMesh } = city); tall = M.tall; if (rival?.map !== id) rival = null; takeLaps(); showAids(); sound?.place(id); mapImage = null; $('map').setAttribute('aria-label', M.name + ' map');
    skids.clear(); skids.tint(city.snow ? 0x37465a : 0x0a0a0c); reset(true); $('lap').hidden = !laps; showLap(true);
    if (!started && !M.warm) {                         // one unseen frame of the new map, so that Drive starts without a stutter
      M.warm = started = true; scenery(); camera.position.set(car.x - Math.sin(car.h) * 6, model.car.position.y + 2, car.z - Math.cos(car.h) * 6); camera.lookAt(car.x, model.car.position.y + 1, car.z);
      graphics.render(0, { car, carObject: model.car, box: CARS[carId].box, lights: 1 }); started = false;
    }
    scenery(); if (!started) drawHome(0);
    $('note').classList.remove('on');
    try { localStorage.setItem('drift-map', id); } catch { /* storage is optional */ }
  } catch (e) { console.error(e); note(`${M.name} could not load. Check the connection and try again.`, 5000); } finally {
    mapBusy = false; document.body.classList.remove('busy'); together.show(); flow.ready();
  }
}
// Each car has its own best laps and its own ghost.
function takeLaps() {
  const M = MAPS[mapId]; line = M.lineOf?.(carId) ?? null; for (const l of Object.values(M.lines ?? {})) l.group.visible = false; laps?.stop(); laps = null; if (!M.lapsOf) return;
  if (!M.lapsOf[carId]) { const l = M.lapsOf[carId] = createLaps(scene, model.car, M.made.track, carId === 'e46' ? mapId : `${mapId}-${carId}`, quickest(carId, mapId)); hideFromPaint.push(l.ghost); l.guide = M.guide; }
  laps = M.lapsOf[carId]; laps.rival = rival;
}
// Another player's best lap on this map, driven by its ghost in that player's own car. Null brings back your own ghost.
let rival = null; const rivalBodies = {};
function chase(r) {
  if (r) { r.body = rivalBodies[r.car] ??= createGhost(scene, (CARS[r.car].model ?? CARS[r.car].build()).car, [1.5, .62, .2]); if (!hideFromPaint.includes(r.body.ghost)) hideFromPaint.push(r.body.ghost); if (!aids.ghost) setAid('ghost'); }
  rival = r; if (laps) laps.rival = r; showLap(true);
}
function useCar(id) {
  if (id === carId || !CARS[id] || mapBusy) return; together.cancel(); const here = model.car.position.clone(); laps?.stop(); takeCar(id); model.car.position.copy(here);
  if (city) { takeLaps(); showAids(); reset(true); showLap(true); lift.y = city.groundY(car.x, car.z); scenery(); } if (!started) sound?.blip();
  if (started) note(CARS[id].name); try { localStorage.setItem('drift-car', id); } catch { /* storage is optional */ }
}
let photo = null;
// On an upright phone the page is turned a quarter by the style sheet, so the size comes from the page and not from the window.
function resize() { const w = document.body.offsetWidth, h = document.body.offsetHeight; if (w && h) graphics.resize(w, h); photo?.redraw(); }
addEventListener('resize', resize); resize();

// ---------- Input ----------
const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand', ShiftLeft: 'clutch', ShiftRight: 'clutch', KeyE: 'clutch' };
const down = { gas: new Set(), brake: new Set(), left: new Set(), right: new Set(), hand: new Set(), clutch: new Set() };
const on = k => down[k].size ? 1 : 0;
const releaseAll = () => { for (const s of Object.values(down)) s.clear(); };
let started = false, paused = false;                // `started` is false on the start screen
const start = () => { if (!started) flow.drive(); };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const side = flow.openSide, at = flow.screen, button = e.target.matches?.('button');
  if (e.code === 'Escape') { if (e.repeat) return; if (side) { flow.side(null); flow.refocus(); } else if (at === 'result') flow.menu(); else flow.pause(); return; }
  if (side && e.target.closest?.('.side') && (e.target.matches('input') && e.code.startsWith('Arrow') || ['Tab', 'Enter', 'Space'].includes(e.code))) return;
  if (button && ['Enter', 'Space', 'Tab'].includes(e.code)) return;
  if (at === 'menu' && !side && e.code.startsWith('Arrow') && !e.repeat) { e.preventDefault(); const d = e.code === 'ArrowRight' || e.code === 'ArrowDown' ? 1 : -1, turn = (l, now) => l[(l.indexOf(now) + d + l.length) % l.length]; if (/Left|Right/.test(e.code)) useMap(turn(Object.keys(MAPS), mapId)); else flow.setMode(turn(flow.modes, flow.mode)); return; }
  if (at === 'photo') { if (e.code === 'KeyO') { if (!e.repeat) flow.photo(); } else photo.key(e); return; }
  if (e.code in KEYS) { if (at !== 'drive') return; e.preventDefault(); down[KEYS[e.code]].add(e.code); return; }
  if (e.repeat) return;
  if (e.code === 'KeyR') { if (at === 'drive') reset(); else if (at === 'result') $('again').click(); }
  else if (e.code === 'KeyN' || e.code === 'KeyV') { if (at === 'drive' || at === 'menu') change(e.code === 'KeyN'); }
  else if (e.code === 'KeyT') flow.side(side === 'tune' ? null : 'tune');
  else if (e.code === 'KeyP') flow.side(side === 'duo' ? null : 'duo');
  else if (e.code === 'KeyO') flow.photo();
  else if (e.code === 'KeyF') { if (at === 'drive') swapView(); }
  else if (e.code === 'KeyH') { if (at === 'drive') repair(); }
  else if (e.code === 'KeyM') mute();
  else if (e.code === 'KeyG') setAid('ghost');
  else if (e.code === 'KeyL') setAid('line');
  else if (WORD_KEYS.includes(e.code)) setWord(WORD_KEYS.indexOf(e.code));
  else if (e.code === 'KeyC') skids.clear();
  else if (e.code === 'Enter' && at === 'menu' && !side) $('go').click();
});
// The next map or the other car, from the keyboard. While driving, the round starts again there.
async function change(map) { if (mapBusy || !city) return; const next = (l, now) => l[(l.indexOf(now) + 1) % l.length], was = flow.screen; if (map) await useMap(next(Object.keys(MAPS), mapId)); else useCar(next(Object.keys(CARS), carId)); flow.cards(); if (was === 'drive') flow.begin(); }
addEventListener('keyup', e => { if (e.code in KEYS) down[KEYS[e.code]].delete(e.code); });
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, () => { if (!started && !paused) sound?.start(); sound?.wake(); }, true);
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && b.closest('.screen, .side, dialog, #top')) sound?.tap(!!b.closest('.pick')); }, true);
addEventListener('blur', releaseAll);
const quiet = () => { sound?.home(!started); if (paused || flow.screen === 'photo' || flow.screen === 'pause' && !shared()) sound?.suspend(); else sound?.resume(); };
const shared = () => together.state === 'on';       // with another player on the line the world doesn't stop for a menu
document.addEventListener('visibilitychange', () => { paused = document.hidden; releaseAll(); if (paused && flow.screen === 'drive' && !shared()) flow.pause(); quiet(); });
// Phones that allow it get the whole screen, locked sideways. iPhones don't, and use the turned page instead.
async function fillScreen() {
  if (!matchMedia('(pointer: coarse)').matches || !document.fullscreenEnabled || document.fullscreenElement) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* not allowed here */ }
}
for (const b of document.querySelectorAll('[data-pad]')) {
  const k = b.dataset.pad;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); down[k].add('p' + e.pointerId); b.classList.add('down'); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, e => { down[k].delete('p' + e.pointerId); b.classList.toggle('down', !!down[k].size); });
  b.addEventListener('contextmenu', e => e.preventDefault());
}

// The steering slider: how far the thumb is from the middle is how far the wheels turn. On an upright phone the page lies on its side, so left and right are up and down.
let thumb = 0;
{ const S = $('steer'), knob = S.firstElementChild; let id = null;
  const move = e => { const r = S.getBoundingClientRect(), side = matchMedia('(pointer: coarse) and (orientation: portrait)').matches, k = S.offsetWidth / 2 - 48, q = Math.max(-1, Math.min(1, (side ? e.clientY - (r.top + r.bottom) / 2 : e.clientX - (r.left + r.right) / 2) / k)); thumb = -Math.sign(q) * Math.abs(q) ** 1.25; knob.style.transform = `translateX(${(q * k).toFixed(1)}px)`; };
  const drop = () => { id = null; thumb = 0; knob.style.transform = ''; S.classList.remove('down'); };
  S.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { S.setPointerCapture(id); } catch { /* the finger is already gone */ } S.classList.add('down'); move(e); });
  S.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) S.addEventListener(ev, e => { if (e.pointerId === id) drop(); }); S.addEventListener('contextmenu', e => e.preventDefault());
}

// ---------- Tuning panel ----------
const tune = { ...DEFAULT_TUNE };
const SLIDERS = [['power', 'Engine power', 0.8, 2.6], ['grip', 'Rear tyre grip', 0.7, 1.3], ['steer', 'Steering reach', 0.6, 1.5], ['help', 'Drift help', 0, 1]];
try { const saved = JSON.parse(localStorage.getItem('drift-tune')); for (const [k, , lo, hi] of SLIDERS) if (saved?.[k] >= lo && saved[k] <= hi) tune[k] = saved[k]; } catch { /* first visit */ }
$('sliders').innerHTML = SLIDERS.map(([k, name, lo, hi]) => `<label for="t-${k}">${name}<output id="o-${k}"></output></label><input id="t-${k}" type="range" min="${lo}" max="${hi}" step="0.05">`).join('');
function showTune() { for (const [k] of SLIDERS) { $('t-' + k).value = tune[k]; $('o-' + k).textContent = Math.round(tune[k] / DEFAULT_TUNE[k] * 100) + '%'; } }
function saveTune() { showTune(); try { localStorage.setItem('drift-tune', JSON.stringify(tune)); } catch { /* storage is optional */ } }
for (const [k] of SLIDERS) { $('t-' + k).addEventListener('input', e => { tune[k] = +e.target.value; saveTune(); }); $('t-' + k).addEventListener('change', e => e.target.blur()); }
showTune();
$('defaults').addEventListener('click', () => { Object.assign(tune, DEFAULT_TUNE); saveTune(); });
$('copy').addEventListener('click', async () => {
  const text = SLIDERS.map(([k, name]) => `${name} ${$('o-' + k).textContent}`).join(', ');
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied. Paste it in the chat.'; } catch { $('copied').textContent = text; }
});
// The twelve graphics steps, each on its own key, and the sound level.
const WORD_KEYS = [...'1234567890'].map(d => 'Digit' + d).concat('Minus', 'Equal'), WORD_LABELS = [...'1234567890-='];
const chosen = {}; try { const saved = JSON.parse(localStorage.getItem('drift-words')); graphics.words.forEach((w, i) => { if (typeof saved?.[i] === 'boolean') { chosen[i] = saved[i]; if (w.on !== saved[i]) w.set(saved[i]); } }); } catch { /* first visit */ }
$('words').innerHTML = graphics.words.map((w, i) => `<button id="w-${i}" aria-pressed="${w.on}"><b>${WORD_LABELS[i]}</b>${w.name}</button>`).join('');
let noteTimer = 0;
function note(message, ms = 1600) { $('note').textContent = message; $('note').classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.remove('on'), ms); }
// The choices are kept for the next visit; what the game turns off by itself on a slow computer is not.
function setWord(i, keep = true) { const w = graphics.words[i]; w.set(!w.on); if (keep) { chosen[i] = w.on; try { localStorage.setItem('drift-words', JSON.stringify(chosen)); } catch { /* storage is optional */ } } $('w-' + i).setAttribute('aria-pressed', String(w.on)); note(`${w.name} ${w.on ? 'on' : 'off'}`); }
graphics.words.forEach((_, i) => $('w-' + i).addEventListener('click', e => { setWord(i); e.currentTarget.blur(); }));
// Two helpers for learning the tracks: the racing line on the road, and the ghost car.
const aids = { line: true, ghost: true }, AIDS = { line: 'Racing line', ghost: 'Ghost car' };
try { const saved = JSON.parse(localStorage.getItem('drift-aids')); for (const k in aids) if (typeof saved?.[k] === 'boolean') aids[k] = saved[k]; } catch { /* first visit */ }
function showAids() {
  if (laps) laps.on = aids.ghost; if (line) line.group.visible = aids.line; $('legend').hidden = !(line && aids.line); if (city && started) showBrawl();
  for (const k in aids) { $('aid-' + k).setAttribute('aria-pressed', String(aids[k])); $('aid-' + k).lastElementChild.textContent = aids[k] ? 'On' : 'Off'; }
}
function setAid(k) { aids[k] = !aids[k]; showAids(); note(`${AIDS[k]} ${aids[k] ? 'on' : 'off'}${line ? '' : '. You can see it on every map with a lap'}`, line ? 1600 : 3500); try { localStorage.setItem('drift-aids', JSON.stringify(aids)); } catch { /* storage is optional */ } }
for (const k in aids) $('aid-' + k).addEventListener('click', e => { setAid(k); e.currentTarget.blur(); });
function mute() { const m = sound?.toggleMute(); $('mute').textContent = m ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', String(!m)); note(m ? 'Sound off' : 'Sound on'); }
$('mute').addEventListener('click', e => { mute(); e.currentTarget.blur(); });
// The announcer can be turned off by itself; the words on the screen stay.
let voice = true; try { voice = localStorage.getItem('drift-voice') !== 'off'; } catch { /* storage is optional */ }
function setVoice(on) { voice = on; if (sound) { sound.voice = on; if (!on) sound.quiet(); } $('voice').setAttribute('aria-pressed', String(on)); $('voice').lastElementChild.textContent = on ? 'On' : 'Off'; }
setVoice(voice);
$('voice').addEventListener('click', e => { setVoice(!voice); if (voice) sound?.say('nice'); note(`Announcer ${voice ? 'on' : 'off'}`); try { localStorage.setItem('drift-voice', voice ? 'on' : 'off'); } catch { /* storage is optional */ } e.currentTarget.blur(); });
let volume = 0.8; try { const v = parseFloat(localStorage.getItem('drift-volume')); if (v >= 0 && v <= 1) volume = v; } catch { /* storage is optional */ }
const setVolume = v => { volume = v; sound?.setVolume(v); $('o-volume').textContent = Math.round(v * 100) + '%'; };
$('volume').value = volume; setVolume(volume);
$('volume').addEventListener('input', e => { setVolume(+e.target.value); try { localStorage.setItem('drift-volume', String(volume)); } catch { /* storage is optional */ } });
$('volume').addEventListener('change', e => e.target.blur());
$('reset-btn').addEventListener('click', e => { reset(); e.currentTarget.blur(); });

// ---------- Car state and collisions ----------
let car, camYaw, spin = [0, 0], lean = { roll: 0, pitch: 0 };
const ZERO = { steer: 0, gas: 0, brake: 0, hand: false, clutch: false };
const air = { y: 0, vy: 0, up: 0, ground: 0 };
// On a track the car goes back on the road where it is, still rolling, and the lap goes on.
function reset(fresh = false) {
  const old = car, T = city.track, here = T && !fresh && started ? (T.follow ? T.follow(car.x, car.z, laps?.at).s : T.locate(car.x, car.z).s) : null;
  if (here !== null) { const way = T.branchAt?.(car.x, car.z), [x, z] = way ? [way.x, way.z] : T.pathAt(here), [tx, tz] = T.dirAt(here); car = createCar(x, z, way ? way.h : Math.atan2(tx, tz)); car.u = 8; car.wheel = car.back = 8 / CAR.wheelR; car.gear = 1; }
  else { const p = !fresh && started && flow.rescue(car) || gridPlace(city, together.slot); car = createCar(p.x, p.z, p.h); laps?.stop(); lapFirst = true; if (!city.derby || fresh || !started) { damage.repair(); chips.clear(); } }
  if (city.derby && !fresh && started) Object.assign(car, createCar(old.x, old.z, Math.atan2(-old.x, -old.z))); else if (fresh || !started) brawl()?.reset(carId, car);
  line?.restart(); camYaw = car.h; lean = { roll: 0, pitch: 0 }; Object.assign(air, { y: city.snow || city.hills ? level(car.x, car.z).y : 0, vy: 0, up: 0 }); air.ground = air.y; if (here !== null) return;
  for (const c of cones) Object.assign(c, { x: c.home[0], z: c.home[1], y: 0, vx: 0, vz: 0, vy: 0, tilt: 0, yaw: 0, hit: false });
  drawCones();
}
const cone3 = new THREE.Object3D();
function drawCones() {
  cones.forEach((c, i) => {
    cone3.position.set(c.x, city.groundY(c.x, c.z) + c.y + Math.sin(c.tilt) * 0.2, c.z); cone3.rotation.set(c.tilt, c.yaw, 0, 'YXZ'); cone3.updateMatrix(); coneMesh.setMatrixAt(i, cone3.matrix);
  });
  coneMesh.instanceMatrix.needsUpdate = true;
}
const local = (px, pz) => { const dx = px - car.x, dz = pz - car.z, s = Math.sin(car.h), c = Math.cos(car.h); return [dx * c - dz * s, dx * s + dz * c]; };
const world = (l, f) => { const s = Math.sin(car.h), c = Math.cos(car.h); return [car.x + f * s + l * c, car.z + f * c - l * s]; };
let clock = 0, lastHit = 0;
// Marks the bodywork where it was hit; (nx, nz) points into the car.
let lastDent = -1;
function dentAt(px, pz, nx, nz, v) {
  lastDent = clock; const [l, f] = local(px, pz), s = Math.sin(car.h), c = Math.cos(car.h); damage.hit(l, .56, f, nx * c - nz * s, nx * s + nz * c, v);
  const y = lift.y + .5; chips.burst(px, y, pz, nx * 1.5 + (s * car.u + c * car.v) * .4, nz * 1.5 + (c * car.u - s * car.v) * .4, Math.min(14, Math.round((v - LEAST) * 1.3))); for (let i = 0; i < Math.min(22, v * 1.6); i++) smoke.grit(px, y, pz, nx * 2, nz * 2);
}
function repair() { const bent = damage.count > 0, dirty = model.finish.dirt > .15; if (!bent && !dirty) return; if (Math.hypot(car.u, car.v) > 1.5) return note(bent ? 'Stop the car to repair it' : 'Stop the car to wash it', 2200); damage.repair(); model.finish.wash(); note(bent ? 'Repaired and washed' : 'Washed'); }
// Pushes the car out of something solid at (px, pz); (nx, nz) points from the obstacle to the car.
// `solid` is false for deep snow.
// `on` is what it is made of, for the sound: 'wall', 'rail', 'tree' or 'car'.
function bump(px, pz, nx, nz, depth, solid = true, on = 'wall') {
  car.x += nx * depth; car.z += nz * depth;
  // The car turns about its centre of mass, which in the two vans is not in the middle.
  const s = Math.sin(car.h), c = Math.cos(car.h), rx = px - car.x - CAR.cg * s, rz = pz - car.z - CAR.cg * c, v = car.v + car.r * CAR.cg;
  let vx = s * car.u + c * v, vz = c * car.u - s * v;
  const pvx = vx + car.r * rz, pvz = vz - car.r * rx, into = pvx * nx + pvz * nz;
  if (into >= 0) return;
  if (into < -0.8 && clock - lastHit > 0.15) { lastHit = clock; sound?.hit(Math.min(1, -into / 14), solid ? on : 'soft'); if (solid) { flow.crash(-into); if (into < -5) model.pop?.(); } }
  if (solid && -into > LEAST && clock - lastDent > .12) dentAt(px, pz, nx, nz, -into);
  const hit = (dx, dz, amount) => {
    const arm = rz * dx - rx * dz, j = amount / (1 / CAR.mass + arm * arm / CAR.inertia);
    vx += j * dx / CAR.mass; vz += j * dz / CAR.mass; car.r += arm * j / CAR.inertia; return j;
  };
  // Only a real hit bounces; a car that leans on the wall stays there. The harder the hit, the more the bodywork crumples and the less it throws the car back.
  hit(nx, nz, -(into < -1.5 ? 1 + .25 / (1 + (into / 9) ** 2) : 1) * into);
  const along = -pvx * nz + pvz * nx; if (solid) sound?.scrape(Math.abs(along), on);
  hit(-nz, nx, -Math.sign(along) * Math.min(Math.abs(along), (.2 + .15 * Math.min(1, -into / 10)) * -into));       // torn metal digs in
  car.u = s * vx + c * vz; car.v = c * vx - s * vz - car.r * CAR.cg;
  if (Math.abs(car.r) > 3) car.r = Math.sign(car.r) * (3 + 1.6 * Math.tanh((Math.abs(car.r) - 3) / 3));   // bodywork crumples: a crash turns the car, it doesn't make it a spinning top
}
// Overlap between the car and an upright box: the axis with the least overlap says which way to push.
function hitBox(b) {
  const s = Math.sin(car.h), c = Math.cos(car.h), mid = (CAR.front + CAR.back) / 2, len = (CAR.front - CAR.back) / 2;
  const cx = car.x + mid * s, cz = car.z + mid * c, bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2, hw = (b.x1 - b.x0) / 2, hd = (b.z1 - b.z0) / 2, dx = cx - bx, dz = cz - bz;
  if (Math.abs(dx) > hw + 2.4 || Math.abs(dz) > hd + 2.4) return;
  let best = Infinity, nx = 0, nz = 0, mine = false;
  for (const [ax, az, own] of [[1, 0, false], [0, 1, false], [s, c, true], [c, -s, true]]) {
    const reach = len * Math.abs(ax * s + az * c) + CAR.half * Math.abs(ax * c - az * s) + hw * Math.abs(ax) + hd * Math.abs(az), d = dx * ax + dz * az, over = reach - Math.abs(d);
    if (over <= 0) return;
    if (over < best - 1e-6) { best = over; const g = d < 0 ? -1 : 1; nx = ax * g; nz = az * g; mine = own; }
  }
  // Contact point: the car's corners furthest into the box, or the box corner furthest into the car.
  const corners = mine ? [[b.x0, b.z0], [b.x0, b.z1], [b.x1, b.z0], [b.x1, b.z1]] : [world(CAR.half, CAR.front), world(-CAR.half, CAR.front), world(CAR.half, CAR.back), world(-CAR.half, CAR.back)];
  const depth = corners.map(([x, z]) => (x * nx + z * nz) * (mine ? 1 : -1)), most = Math.max(...depth); let px = 0, pz = 0, n = 0;
  corners.forEach(([x, z], i) => { if (depth[i] > most - 0.04) { px += x; pz += z; n++; } });
  px /= n; pz /= n; if (!mine) { px = Math.min(b.x1, Math.max(b.x0, px)); pz = Math.min(b.z1, Math.max(b.z0, pz)); }
  const w = Math.min(b.x1 - b.x0, b.z1 - b.z0), l = Math.max(b.x1 - b.x0, b.z1 - b.z0); bump(px, pz, nx, nz, best, true, b.on ?? (l < 1 ? 'rail' : w > 1.4 && w < 2.3 && l > 3.4 && l < 5.6 ? 'car' : 'wall'));
}
function collide() {
  for (const b of city.boxes) hitBox(b);
  for (const p of city.circles) {
    if (Math.abs(p.x - car.x) > 3 + p.r || Math.abs(p.z - car.z) > 3 + p.r) continue;
    const [l, f] = local(p.x, p.z), cl = Math.min(CAR.half, Math.max(-CAR.half, l)), cf = Math.min(CAR.front, Math.max(CAR.back, f));
    const [x, z] = world(cl, cf), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), made = p.on ?? (p.r < .4 ? 'rail' : 'wall');
    if (d < p.r) { if (d > 1e-4) bump(x, z, dx / d, dz / d, p.r - d, true, made); else { const e = Math.hypot(car.x - p.x, car.z - p.z) || 1; bump(p.x, p.z, (car.x - p.x) / e, (car.z - p.z) / e, 0.2, true, made); } }
  }
  if (city.outside) {                                // the barrier or the deep snow beside a track
    // The corners that are in deepest are hit together, at the point between them. One by one they would send the car spinning.
    const hits = [[CAR.half, CAR.front], [-CAR.half, CAR.front], [CAR.half, CAR.back], [-CAR.half, CAR.back]].map(([l, f]) => { const [x, z] = world(l, f); return { x, z, d: city.outside(x, z) }; }).filter(p => p.d > 0);
    if (hits.length) {
      const most = Math.max(...hits.map(p => p.d)), near = hits.filter(p => p.d > most - .12), x = near.reduce((a, p) => a + p.x, 0) / near.length, z = near.reduce((a, p) => a + p.z, 0) / near.length;
      const gx = city.outside(x + .4, z) - city.outside(x - .4, z), gz = city.outside(x, z + .4) - city.outside(x, z - .4), g = Math.hypot(gx, gz); if (g > .05) bump(x, z, -gx / g, -gz / g, Math.min(.35, most), !city.snow, city.tight || city.derby ? 'wall' : 'rail');
    }
  }
  const B = city.bounds; car.x = Math.min(B.x1 - .5, Math.max(B.x0 + .5, car.x)); car.z = Math.min(B.z1 - .5, Math.max(B.z0 + .5, car.z));
}
function moveCones(dt) {
  let moved = false;
  const s = Math.sin(car.h), c = Math.cos(car.h), vx = s * car.u + c * car.v, vz = c * car.u - s * car.v;
  for (const k of cones) {
    const [l, f] = local(k.x, k.z);
    if (k.y < 0.5 && Math.abs(l) < CAR.half + 0.17 && f < CAR.front + 0.17 && f > CAR.back - 0.17) {
      const px = vx + car.r * (k.z - car.z), pz = vz - car.r * (k.x - car.x), speed = Math.hypot(px, pz);
      if (speed > 0.3) {
        const side = Math.sign(l) || 1;
        k.vx = px * 1.15 + c * side * speed * 0.25; k.vz = pz * 1.15 - s * side * speed * 0.25;
        k.vy = Math.min(4.5, speed * 0.3); k.yaw = Math.atan2(k.vx, k.vz); if (!k.hit) { sound?.cone(Math.min(1, speed / 14)); flow.spots.cone(); } k.hit = true;
      }
    }
    if (!k.hit) continue;
    moved = true;
    k.x += k.vx * dt; k.z += k.vz * dt; k.y += k.vy * dt; k.vy -= 9.8 * dt;
    k.tilt = Math.min(Math.PI / 2, k.tilt + dt * 7);
    if (k.y < 0) { k.y = 0; k.vy = k.vy < -1.5 ? -k.vy * 0.35 : 0; }
    if (k.y === 0) { const m = Math.exp(-2.6 * dt); k.vx *= m; k.vz *= m; }
    const B = city.bounds; if (k.x < B.x0 + .3 || k.x > B.x1 - .3) { k.x = Math.min(B.x1 - .3, Math.max(B.x0 + .3, k.x)); k.vx *= -.4; } if (k.z < B.z0 + .3 || k.z > B.z1 - .3) { k.z = Math.min(B.z1 - .3, Math.max(B.z0 + .3, k.z)); k.vz *= -.4; }
    for (const b of tall) if (k.x > b.x0 && k.x < b.x1 && k.z > b.z0 && k.z < b.z1) { k.x -= k.vx * dt; k.z -= k.vz * dt; k.vx *= -.4; k.vz *= -.4; }
    if (k.y === 0 && Math.hypot(k.vx, k.vz) < 0.05 && k.tilt > 1.5) k.hit = false;
  }
  if (moved) drawCones();
}

// The other player's car. Each device moves only its own car, so whoever sees the hit first takes half of the shock and sends the other half over.
// For a moment after that the two only keep apart, or the same hit would count again and again.
function meet() {
  const D = brawl(); for (const o of D ? [...together.solids(), ...D.solids()] : together.solids()) {
    if (Math.abs(o.x - car.x) > 6 || Math.abs(o.z - car.z) > 6 || Math.abs(o.y - lift.y) > 1.4) continue;
    const s = Math.sin(car.h), c = Math.cos(car.h), S = Math.sin(o.h), C = Math.cos(o.h), mine = [CAR.front - CAR.half, (CAR.front + CAR.back) / 2, CAR.back + CAR.half], theirs = [o.front - o.half, (o.front + o.back) / 2, o.back + o.half]; let most = 0, hit = null;
    for (const f of mine) for (const g of theirs) { const ax = car.x + f * s, az = car.z + f * c, bx = o.x + g * S, bz = o.z + g * C, dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 1e-3, deep = CAR.half + o.half - d; if (deep > most) { most = deep; hit = [ax - dx / d * CAR.half, az - dz / d * CAR.half, dx / d, dz / d]; } }
    if (!hit) continue; const [x, z, nx, nz] = hit;
    if (o.shaken) { car.x += nx * most * .1; car.z += nz * most * .1; continue; }
    const vx = s * car.u + c * car.v, vz = c * car.u - s * car.v, was = car.r, du = s * o.vx + c * o.vz, dv = c * o.vx - s * o.vz;
    car.u -= du; car.v -= dv; bump(x, z, nx, nz, most * .5, true, 'car'); car.u += du; car.v += dv;
    const px = (s * car.u + c * car.v - vx) / 2, pz = (c * car.u - s * car.v - vz) / 2; car.r = (car.r + was) / 2; if (Math.hypot(px, pz) < .15) continue;
    car.u = s * (vx + px) + c * (vz + pz); car.v = c * (vx + px) - s * (vz + pz); (o.bot ? D : together).shove(o.id, [x, z, -px, -pz]);
  }
}
// The other half of a hit, sent by the other player's device.
function shoved([x, z, dx, dz]) {
  const s = Math.sin(car.h), c = Math.cos(car.h), rx = x - car.x, rz = z - car.z; if (Math.hypot(rx, rz) > 6) return;
  car.u += s * dx + c * dz; car.v += c * dx - s * dz; car.r = Math.max(-4, Math.min(4, car.r + (rz * dx - rx * dz) * CAR.mass / CAR.inertia)); lastHit = clock; const push = Math.hypot(dx, dz); sound?.hit(Math.min(1, push / 7), 'car'); if (push * 1.6 > LEAST) dentAt(x, z, dx / push, dz / push, push * 1.6);
}

// ---------- Main loop ----------
const DT = 1 / 480;
let left = 0, last = performance.now(), puffs = 0, shown = {};
function text(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
// Snow grips less than tarmac and ice less than snow. Over a crest the car can leave the ground, and then nothing grips.
let street = '';                                     // the street the car is in, on a map with real streets
let steps = 0;                                       // counted across frames, so fast screens check walls just as often
const now = {}; let lapFirst = true, deep = 0;
// Take-off follows the smooth line of the road. The lumps of snow beside it only rock the car: they must never throw it up.
const level = (x, z) => { if (city.hills) return { y: city.track.groundY(x, z), road: true }; const at = city.track.locate(x, z); return { y: city.track.roadY(at.s) * (1 - city.onIce(x, z)), road: Math.abs(at.d) < city.track.HALF - .2 }; };
// Beside a track the nearest piece of road can change from one moment to the next, and with it the height of the land. The ground under the car
// therefore never moves faster than the car could climb, or a car pushed against the edge there would be thrown up again and again.
const climb = (y, dt, both) => { const most = (.5 + .45 * Math.hypot(car.u, car.v)) * dt; return Math.max(both ? air.ground - most : -Infinity, Math.min(air.ground + most, y)); };
function snowDrive(dt) {
  const { y: at, road } = level(car.x, car.z), y = climb(at, dt, true), was = air.up; deep = 0;
  for (const [l, f] of [[.74, CAR.a], [-.74, CAR.a], [.74, -CAR.b], [-.74, -CAR.b]]) deep += city.deepSnow(...world(l, f)) / 4;
  air.vy -= 9.8 * dt; air.y += air.vy * dt; const rise = road && city.onIce(car.x, car.z) === 0 ? Math.max(-6, Math.min(3.5, (y - air.ground) / dt)) : Math.min(0, (y - air.ground) / dt); air.ground = y;
  if (air.y <= y) { if (was > .12 && rise - air.vy > 1.2) { sound?.hit(Math.min(.5, (rise - air.vy) / 9), city.snow ? 'soft' : 'land'); lift.bump = Math.min(.09, (rise - air.vy) * .022); if (car.u > 5) for (let i = 0; i < 26; i++) { const [x, z] = world((Math.random() - .5) * 1.9, (Math.random() - .5) * 3.6); smoke.powder(x, y + .15, z, Math.sin(car.h) * car.u * .5, 1.4, Math.cos(car.h) * car.u * .5, .3); } } air.y = y; air.vy = Math.max(-5, rise); }
  air.up = air.y - y; const off = Math.min(1, Math.max(0, (air.up - .03) / .07)), ice = city.onIce(car.x, car.z);
  Object.assign(now, tune, { surface: (.66 - .24 * ice) * (1 - .97 * off) * (1 - .15 * deep), power: tune.power * (.85 - .16 * ice), help: tune.help * (CAR.fwd ? .45 : 1), calm: CAR.fwd ? 1 : 1.35 });   // slides on snow turn slowly enough to be caught
  if (!off) { const k = Math.exp(-deep * 1.1 * Math.min(1, .25 + Math.hypot(car.u, car.v) / 9) * dt);   // slow cars can dig themselves out
     car.u *= k; car.v *= k; }
}
// On a dry track with hills the car follows the road, leaves it over the ramp and gets pulled down the slopes.
function hillDrive(dt) {
  const y = climb(level(car.x, car.z).y, dt, false), was = air.up; air.vy -= 9.8 * dt; air.y += air.vy * dt; const rise = Math.max(-6, Math.min(6.5, (y - air.ground) / dt)); air.ground = y;
  if (air.y <= y) {
    const drop = rise - air.vy; if (was > .1 && drop > 1.2) { sound?.hit(Math.min(.55, drop / 11), 'land'); lift.bump = Math.min(.13, drop * .024); for (let i = 0; i < 14; i++) { const [x, z] = world((Math.random() - .5) * 1.7, (Math.random() - .5) * 3); smoke.dust(x, y + .1, z, Math.sin(car.h) * car.u * .4, .8, Math.cos(car.h) * car.u * .4, .16); } }
    if (jumped > .45) landed(jumped, Math.hypot(car.x - leftAt[0], car.z - leftAt[1])); jumped = 0; air.y = y; air.vy = Math.max(-6, rise);
  } else if (air.y - y > .06) { if (!jumped) leftAt = [car.x, car.z]; jumped += dt; }
  air.up = air.y - y; const fly = Math.min(1, Math.max(0, (air.up - .03) / .07)); now.surface *= 1 - .97 * fly; if (fly) return;
  const g = (f, l) => { const [x, z] = world(l, f); return city.track.groundY(x, z); }; car.u -= 9.8 * dt * .8 * Math.max(-.2, Math.min(.2, (g(1.3, 0) - g(-1.3, 0)) / 2.6));
}
let jumped = 0, leftAt = [0, 0];
function landed(seconds, metres) { model.pop?.(); if (flow.jump(seconds, metres)) sound?.cheer(nearCrowd()); }
// Grass is slippery and gravel slows the car down hard. Asphalt and kerbs grip fully.
let off = 0, sunk = 0, loose = 0;                     // shares of the four wheels: off the road, in a gravel trap, and on a road of packed gravel
function trackDrive(dt) {
  off = sunk = loose = 0; for (const [l, f] of [[.74, CAR.a], [-.74, CAR.a], [.74, -CAR.b], [-.74, -CAR.b]]) { const u = city.under(...world(l, f)); if (u === 3) { loose += .25; continue; } if (u) off += .25; if (u === 2) sunk += .25; }
  Object.assign(now, tune, { calm: 1, surface: 1 - .42 * off + .04 * sunk - .27 * loose });
  if (city.hills && air.up > .06) return;
  const speed = Math.hypot(car.u, car.v), k = Math.exp(-(off * .16 + loose * .035 + sunk * Math.min(1.5, .2 + 9 / (speed + 6)) * Math.min(1, .12 + speed / 9)) * dt); if (speed > 1) { car.u *= k; car.v *= k; }
}
const worn = {};
function advance(dt, input) {
  if (!city.snow && !city.dry || now.surface === undefined) Object.assign(now, tune, { surface: 1, calm: 1 });
  const wait = (together.held || flow.held) && { x: car.x, z: car.z, h: car.h };
  left += dt; const D = brawl();
  // A battered car is weaker and pulls to the side that was hit in front.
  const h = damage.hurt, hurtInput = h.all ? { ...input, steer: Math.max(-1, Math.min(1, input.steer + h.pull * Math.min(1, Math.abs(car.u) / 8))) } : input;
  // Walls are checked every 1/120 s, so a fast car can't jump through one.
  while (left >= DT) { step(car, hurtInput, DT, h.all ? Object.assign(worn, now, { power: now.power * (1 - .42 * h.front) }) : now); left -= DT; if (++steps % 4 === 0) { collide(); meet(); if (D) { const k = 1 - D.step(DT * 4, car, CARS[carId].size, city.snow || city.hills ? air.y : lift.y); car.u *= k; car.v *= k; } if (city.snow) snowDrive(DT * 4); else if (city.dry) { trackDrive(DT * 4); if (city.hills) hillDrive(DT * 4); } } }
  if (wait) Object.assign(car, wait, { u: 0, v: 0, r: 0 });         // front-wheel drive would pull the car over the line against its handbrake
  moveCones(dt);
}
let sprayed = 0, wet = 0;
// Dirt gathers with every metre driven: slowly from the road, faster from puddles, and quickly off the road and in snow. Hard stops heat the brakes.
function wearFinish(dt, input, speed) {
  const go = Math.min(1, speed / 18), slip = Math.min(1, car.rearSlip / 8), grounded = air.up < .06; let soil = .0032, tint = SOIL.road;
  if (city.snow) { soil = .010 + .03 * slip + .05 * deep; tint = SOIL.snow; }
  else if (city.dry && (loose > .2 || off > .2)) { const mud = off > loose; soil = mud ? .055 * off : .022 * loose; tint = mud ? SOIL.earth : SOIL.dust; }
  else soil += .022 * wet;
  model.finish.update(dt, { brake: grounded ? car.reversing ? input.gas : input.brake : 0, hand: grounded && input.hand ? 1 : 0, speed, soil: grounded ? soil * go : 0, tint });
}
// Every wheel throws up snow; a sliding one throws a lot more. On clean ice there is little to throw.
function snowEffects(t, vx, vz, s, c, speed, rear, front, splash) {
  if (air.up > .06) { for (let i = 0; i < 4; i++) skids.mark(i, 0, 0, 0); return; }
  [[t, CAR.a, front], [-t, CAR.a, front], [t, -CAR.b, rear], [-t, -CAR.b, rear]].forEach(([l, f, slip], i) => {
    const [x, z] = world(l, f), y = city.groundY(x, z), ice = city.onIce(x, z), bank = city.deepSnow(x, z);
    skids.mark(i, x, z, Math.min(.55, .10 * Math.min(1, speed / 3) + slip * .07) * (1 - .55 * ice) * (1 - bank), y + .012);
    if (!splash || speed + slip < 2.5) return;
    const kick = i > 1 !== CAR.fwd ? car.wheel * CAR.wheelR - car.u : 0, amount = (Math.min(1, speed / 24) * .35 + Math.min(1, slip / 9) * 1.5 + bank * Math.min(1, speed / 8) * 1.6) * (1 - .72 * ice);
    for (let k = amount + Math.random(); k > 1; k--) smoke.powder(x + (Math.random() - .5) * .25, y + .12, z + (Math.random() - .5) * .25, vx * .42 - s * kick * .22, 1 + Math.min(2.6, (speed + slip) * .09) + bank * 1.4, vz * .42 - c * kick * .22, Math.min(.34, .09 + slip * .022 + bank * .14));
  });
}
const nearCrowd = () => Math.max(0, ...(city.crowds ?? []).map(([x, z]) => 1 - Math.hypot(car.x - x, car.z - z) / 130)) ** 1.5;
// Smoke from under the bonnet of a badly hit car.
let fume = 0;
function engineSmoke(dt, vx, vz) { chips.update(dt, city.groundY); const h = Math.max(0, damage.hurt.front - .45); if (h > 0) fume += h * 34 * dt; while (fume > 1) { fume--; const [x, z] = world((Math.random() - .5) * .7, CAR.front - .55); smoke.puff(x, lift.y + .95, z, vx * .55, vz * .55, .1 + h * .3); } }
function effects(dt, input) {
  const s = Math.sin(car.h), c = Math.cos(car.h), vx = s * car.u + c * car.v, vz = c * car.u - s * car.v, t = CAR.track / 2, speed = Math.hypot(car.u, car.v);
  wearFinish(dt, input, speed); const rear = Math.max(0, car.rearSlip - 2.2), front = Math.max(0, car.frontSlip - 3); wet = 0; sprayed += dt; const flying = city.hills && air.up > .06;
  const splash = sprayed > 0.016; if (splash) sprayed = 0;
  if (city.snow) { snowEffects(t, vx, vz, s, c, speed, rear, front, splash); engineSmoke(dt, vx, vz); smoke.update(dt); flames.update(dt); if (started) sound?.update(dt, car, input, { wet: .8, spray: 0, speed, snow: 1, ice: city.onIce(car.x, car.z), air: air.up > .06 ? 1 : 0 }); return; }
  [[t, CAR.a, front], [-t, CAR.a, front], [t, -CAR.b, rear], [-t, -CAR.b, rear]].forEach(([l, f, slip], i) => {
    const [x, z] = world(l, f), y = city.groundY(x, z), flat = y < 0.02, under = city.dry ? city.under(x, z) : 0, water = flat && !city.dry ? puddleAt(x, z) : 0; wet += under ? .2 : water / 4;
    skids.mark(i, x, z, flying ? 0 : flat || city.dry ? Math.min(0.62, slip * 0.09) * (1 - water) * (under ? .6 : 1) : 0, city.dry ? y : 0);
    // Off the road the tyres throw up earth and dust instead of smoke.
    if (flying) return; if (under && splash && speed + slip > 4) { for (let k = 0; k < 2; k++) smoke.grit(x, y + .06, z, vx * .6, vz * .6); if (Math.random() < Math.min(.8, (speed + slip * 2) / 30)) smoke.dust(x, y + .15, z, vx * .35, .7 + under * .5, vz * .35, Math.min(.30, .05 + (speed + slip) * .006) * (under === 2 ? 1.5 : 1)); }
    if (splash && water > 0.3 && speed + slip > 3) for (let k = 0; k < 2; k++) smoke.spray(x, 0.08, z, vx * 0.45, vz * 0.45, Math.min(0.6, 0.12 + (speed + slip) * 0.02));
    if (splash && slip > 4 && Math.random() < 0.18) smoke.grit(x, y + 0.06, z, vx * 0.5, vz * 0.5);
  });
  const pulling = CAR.fwd && front > rear;             // smoke comes from the axle that slides most
  puffs += Math.min(95, Math.max(rear, CAR.fwd ? front : 0) * 13) * (1 - 0.75 * wet) * (city.dry ? 1 - Math.max(off, loose) : 1) * (flying ? 0 : 1) * dt;
  while (puffs > 1) {
    puffs--;
    const [x, z] = world((Math.random() < .5 ? t : -t) + (Math.random() - .5) * .2, pulling ? CAR.a - .3 : -CAR.b - .15), kick = pulling || !CAR.fwd ? car.wheel * CAR.wheelR - car.u : 0;
    smoke.puff(x, .16 + (city.hills ? city.groundY(x, z) : 0), z, vx * .35 - s * kick * .16, vz * .35 - c * kick * .16, Math.min(.42, .1 + Math.max(rear, pulling ? front : 0) * .03));
  }
  smoke.update(dt); flames.update(dt); if (!started) return;
  engineSmoke(dt, vx, vz);
  const heard = { wet, speed, air: flying ? 1 : 0, hold: CAR.gripF };
  if (city.dry) {
    Object.assign(heard, { dirt: loose, gravel: sunk, grass: Math.max(0, off - sunk), wet: 0 });
    const T = city.track; if (T) heard.kerb = Math.min(1, [[t, CAR.a], [-t, CAR.a], [t, -CAR.b], [-t, -CAR.b]].reduce((q, [l, f]) => { const at = T.locate(...world(l, f)), a = Math.abs(at.d) - T.HALF; return q + (a > 0 && a < T.KERB ? T.kerbAt(at.s, at.d) * .5 : 0); }, 0));
    heard.crowd = nearCrowd();
  }
  sound?.update(dt, car, input, heard);
}
// How far the camera can go back before a building is in the way.
function clearBack(dx, dz, want) {
  for (const b of tall) {
    let near = 0, far = want + 0.6;
    for (const [o, d, lo, hi] of [[car.x, dx, b.x0, b.x1], [car.z, dz, b.z0, b.z1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) near = Infinity; continue; } const p = (lo - o) / d, q = (hi - o) / d; near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q)); }
    if (near < far) want = Math.min(want, Math.max(2.6, near - 0.6));
  }
  if (city.walls) for (let d = .4; d < want + .4; d += .25) if (city.walls(car.x + dx * d, car.z + dz * d) > -.2) { want = Math.max(1.6, d - .5); break; }   // inside the hall
  if (city.tight) while (want > 2.6 && city.outside(car.x + dx * want, car.z + dz * want) > -.35) want -= .3;   // houses that stand at an angle
  return want;
}
let quake = 0, look = 0, glance = 0, seat = false; const head = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3();
try { seat = localStorage.getItem('drift-view') === 'inside'; } catch { /* storage is optional */ }
function swapView() { seat = !seat; note(seat ? "Driver's view" : 'View from behind'); try { localStorage.setItem('drift-view', seat ? 'inside' : 'behind'); } catch { /* storage is optional */ } }
$('view-btn').addEventListener('click', e => { swapView(); e.currentTarget.blur(); }); $('hurt').addEventListener('click', e => { repair(); e.currentTarget.blur(); });
 const lift = { y: 0, pitch: 0, roll: 0, bump: 0, cam: 0, snow: 0, high: 0 }, map = $('map').getContext('2d'); let camBack = 6, mapInfo = null, mapImage = null;
// The map turns with the camera, so that ahead is always up. The car stays a little below the middle, to see further forward.
// Whatever has to be found but lies outside the map waits at its rim.
const MAP = { at: 150, r: 146, x: 150, y: 186 };
function drawMap() {
  if (!mapImage) {
    mapImage = document.createElement('canvas'); mapImage.width = mapImage.height = 300; const all = 150 / city.minimap(mapImage.getContext('2d'), 300).scale, seen = Math.min(220, Math.max(Math.min(90, all * 1.1), all * .55));      // metres from the middle to the edge
    mapImage.width = mapImage.height = Math.round(300 * all / seen); mapInfo = city.minimap(mapImage.getContext('2d'), mapImage.width);
  }
  const { scale: k, ox, oy } = mapInfo, turn = camYaw - Math.PI, s = Math.sin(turn), c = Math.cos(turn), at = (x, z) => { const a = (x - car.x) * k, b = (z - car.z) * k; return [MAP.x + a * c - b * s, MAP.y + a * s + b * c]; };
  map.clearRect(0, 0, 300, 300); map.save(); map.beginPath(); map.arc(MAP.at, MAP.at, MAP.r, 0, 7); map.fillStyle = '#1c142499'; map.fill(); map.clip();
  map.save(); map.translate(MAP.x, MAP.y); map.rotate(turn); map.translate(-ox - car.x * k, -oy - car.z * k); map.drawImage(mapImage, 0, 0);
  const D = brawl(); if (D) { map.fillStyle = '#e0b072'; for (const [x, z] of D.boxDots()) map.fillRect(ox + x * k - 2, oy + z * k - 2, 4, 4); }
  map.restore(); map.restore(); map.strokeStyle = '#fff6ee90'; map.lineWidth = 3; map.beginPath(); map.arc(MAP.at, MAP.at, MAP.r, 0, 7); map.stroke();
  // `lit` runs from 0 to 1 for a dot that blinks.
  for (const [x, z, color, lit] of [...together.dots(), ...(D?.dots() ?? []), ...flow.coffee.dots()]) {
    let [px, py] = at(x, z); const far = MAP.r - 12; if (Math.hypot(px - MAP.at, py - MAP.at) > far) { const dx = px - MAP.x, dy = py - MAP.y, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, fx = MAP.x - MAP.at, fy = MAP.y - MAP.at, b = fx * ux + fy * uy, d = -b + Math.sqrt(b * b - fx * fx - fy * fy + far * far); px = MAP.x + ux * d; py = MAP.y + uy * d; }
    map.strokeStyle = '#1c1424'; map.lineWidth = 3; map.fillStyle = lit === undefined ? color : lit > .5 ? '#ffffff' : color; map.beginPath(); map.arc(px, py, lit === undefined ? 9 : 10 + 4 * lit, 0, 7); map.stroke(); map.fill();
    if (lit !== undefined) { map.strokeStyle = color; map.lineWidth = 4; map.beginPath(); map.arc(px, py, 16 + 6 * lit, 0, 7); map.stroke(); }
  }
  map.save(); map.translate(MAP.x, MAP.y); map.rotate(camYaw - car.h);
  map.fillStyle = '#ff5a3c'; map.strokeStyle = '#fff6ee'; map.lineWidth = 3; map.beginPath(); map.moveTo(0, -15); map.lineTo(10, 12); map.lineTo(0, 7); map.lineTo(-10, 12); map.closePath(); map.stroke(); map.fill(); map.restore();
}
function lapEvent(e) { if (e === 'best') board.add('laps', mapId, carId); if (e && flow.over) return; if (!together.racing && (e === 'best' || e === 'lap')) sound?.cheer(nearCrowd() * (e === 'best' ? 1 : .5)); if (!together.racing && flow.lap(e, laps.last)) return; if (together.racing) { if (e === 'best' || e === 'lap') sound?.lap(e === 'best'); together.lap(e); return; } if (e === 'best' || e === 'lap') sound?.lap(e === 'best'); if (e === 'best') note(`Best lap ${clockText(laps.best)}`, 3500); else if (e === 'lap') note(`Lap ${clockText(laps.last)}, ${(laps.last - laps.best).toFixed(2)} s behind your best`, 3500); else if (e === 'start') note(!laps.on ? 'Lap started' : laps.rival ? `Chase ${laps.rival.name}` : laps.best ? 'Chase your best lap' : 'Lap started. Follow the ghost car', 2200); }
function showLap(force) { if (!laps) return; if (force) shown.lap = shown.best = null; text('lap-time', laps.time === null ? '0:00.00' : clockText(laps.time)); const d = laps.gain; text('lap-gain', d === null ? '' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}`); $('lap-gain').classList.toggle('slow', d > 0); text('lap-best', laps.rival ? `${laps.rival.name} ${clockText(laps.rival.time)}` : laps.best ? 'Best ' + clockText(laps.best) : 'Cross the line to start a lap'); }
// The start screen: the camera sways a little, the car stands still with its lights on.
// On the start screen the camera tips down until the whole car stands above the bar, whatever the shape of the window.
const corner = new THREE.Vector3();
function liftCar(c) {
  const menu = document.getElementById('menu'), bar = document.getElementById('roll'), { half, front, back } = CARS[carId].size; if (!menu.clientHeight) return;
  let low = 1; camera.updateMatrixWorld();
  for (const f of [front, back]) for (const s of [half, -half]) low = Math.min(low, corner.set(c.x + Math.sin(c.h) * f + Math.cos(c.h) * s, 0, c.z + Math.cos(c.h) * f - Math.sin(c.h) * s).project(camera).y);
  const want = 1 - 2 * (bar.offsetTop - 16) / menu.clientHeight, t = Math.tan(camera.fov * Math.PI / 360);
  if (want > low) camera.rotateX(Math.atan(low * t) - Math.atan(want * t));
}
function drawHome(dt) {
  const middle = 1;
  look += calmMotion ? 0 : dt; const [ex, ey, ez] = HOME.eye, a = Math.sin(look * .13) * .9, wide = camera.aspect > 1.1, c = HOME.car;
  { const f = 56 - 10 * middle; if (Math.abs(camera.fov - f) > .02) { camera.fov = f; camera.updateProjectionMatrix(); } }
  if (wide) { camera.position.set(ex + a, ey + Math.sin(look * .09) * .12, ez); camera.lookAt(HOME.look[0] + a * .3 + middle * 14, HOME.look[1] - middle * 4.6, HOME.look[2]); } else { camera.position.set(c.x - 1 + a, 1.6, c.z + 8.5); camera.lookAt(c.x, .5, c.z); }
  liftCar(c);
  model.glow.value += -model.glow.value * Math.min(1, dt * 9); model.update?.(dt); together.update(dt, () => {}); for (const o of together.others) if (o.model) o.model.car.visible = false;
  sound?.evening(dt); reflections.update(); graphics.render(dt, { car: { h: c.h }, carObject: model.car, box: CARS[carId].box, lights: 1 });
}
function draw(dt, input) {
  const ease = k => 1 - Math.exp(-k * dt), t = CAR.track / 2;
  const [fl, fr, rl, rr] = [[t, CAR.a], [-t, CAR.a], [t, -CAR.b], [-t, -CAR.b]].map(([l, f]) => city.groundY(...world(l, f)));
  const soft = city.snow ? 16 - 12 * deep : 16, mean = (fl + fr + rl + rr) / 4;
  if (city.snow || city.hills) { const y = air.ground; lift.snow += (mean - y - lift.snow) * ease(soft); lift.y = y + air.up + lift.snow; } else lift.y += (mean - lift.y) * ease(18);
  // In the air the car keeps the slope it left with and its nose sinks slowly.
  if (city.hills && air.up > .06) lift.pitch += (.05 - lift.pitch) * ease(1.1); else lift.pitch += ((rl + rr - fl - fr) / 2 / (CAR.a + CAR.b) - lift.pitch) * ease(soft); lift.roll += ((fl + rl - fr - rr) / 2 / CAR.track - lift.roll) * ease(soft);
  model.car.position.set(car.x, lift.y, car.z); model.car.rotation.set(lift.pitch, car.h, lift.roll, 'YXZ');
  { const soft = 8 / Math.sqrt(CAR.sway); lean.roll += (car.ay * 0.0085 * CAR.sway - lean.roll) * ease(soft); lean.pitch += (-car.ax * 0.0065 * Math.sqrt(CAR.sway) - lean.pitch) * ease(soft); }   // a van on soft springs leans further and takes longer over it
  model.body.rotation.set(lean.pitch, 0, lean.roll); lift.bump *= 1 - ease(9); model.body.position.y = CARS[carId].bodyY - lift.bump;
  spin[0] += (CAR.fwd ? car.wheel : CAR.awd ? car.back : car.u / CAR.wheelR) * dt; spin[1] += (CAR.fwd ? car.back : car.wheel) * dt;
  if (model.update?.(dt)) sound?.hit(.16);
  model.wheels.forEach((w, i) => { w.spin.rotation.x = spin[i >> 1]; if (i < 2) w.pivot.rotation.y = car.steer; }); model.helm.rotation.z = -car.steer * 3.2;
  model.glow.value += (((car.reversing ? input.gas : input.brake) || input.hand ? 1 : 0) - model.glow.value) * ease(25);

  // The camera looks partly where the car is going, so the slide is visible from behind.
  const speed = Math.hypot(car.u, car.v), slide = speed > 3 && car.u > 0 ? Math.atan2(car.v, car.u) : 0;
  let turn = car.h + slide * 0.6 - camYaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); camYaw += turn * ease(5);
  const narrow = camera.aspect < 0.8 ? 1.35 : 1, sx = Math.sin(camYaw), sz = Math.cos(camYaw);
  const [behind, over] = CARS[carId].cam ?? [0, 0], room = clearBack(-sx, -sz, (5.3 + behind + speed * 0.035) * narrow);       // further back and higher for a car that hides the road camBack = room < camBack ? room : camBack + (room - camBack) * ease(4);
  const B = city.bounds, cx = Math.min(B.x1 + 1, Math.max(B.x0 - 1, car.x - sx * camBack)), cz = Math.min(B.z1 + 1, Math.max(B.z0 - 1, car.z - sz * camBack));
  if (!started || flow.over) {   // start screen and results: the camera moves slowly round the nose of the car, which stands to the right of the text
    look += calmMotion ? 0 : dt; const a = car.h + .47 + Math.sin(look * .16) * .5, far = 5.7, px = car.x + Math.sin(a) * far, pz = car.z + Math.cos(a) * far, wide = camera.aspect > 1.1 ? 1.55 : 0;
    camera.position.set(px, Math.max(lift.y + 1.15, city.groundY(px, pz) + .6), pz); camera.lookAt(car.x + Math.cos(a) * -wide, lift.y + (wide ? .45 : -.4), car.z + Math.sin(a) * wide);
  } else { lift.high += ((line && aids.line ? .85 : 0) - lift.high) * ease(2);   // a little higher, to see the line over the roof
    camera.position.set(cx, lift.y + 1.8 * narrow + over + lift.high + Math.max(0, 5 - camBack) * .35, cz); camera.lookAt(car.x + sx * 2.5, 0.95 + lift.y, car.z + sz * 2.5); }
  // The view from the driver's seat: the head stays level with the car and looks a little into the slide.
  const inside = seat && started && !flow.over;
  if (inside) {
    glance += (Math.max(-.5, Math.min(.5, slide * .45 + car.steer * .22)) - glance) * ease(6); model.car.updateMatrixWorld(true); head.fromArray(model.eye); head.z += Math.max(-.05, Math.min(.04, -car.ax * .004)); model.body.localToWorld(head); camera.position.copy(head);
    ahead.set(model.eye[0] + Math.sin(glance), model.eye[1] - .09, model.eye[2] + Math.cos(glance)); model.body.localToWorld(ahead); up.set(0, 1, 0).transformDirection(model.body.matrixWorld); camera.up.lerpVectors(camera.up.set(0, 1, 0), up, .6); camera.lookAt(ahead); camera.up.set(0, 1, 0);
  }
  if (started && !flow.over && !inside && (city.snow || city.hills)) { const g = city.groundY(camera.position.x, camera.position.z) + .7; if (camera.position.y < g) camera.position.y = g; }
  // The camera tilts into the slide and trembles a little at speed.
  if (started && !flow.over && !calmMotion) { lift.cam += ((inside ? 0 : -slide * .055) - lift.cam) * ease(4); camera.rotateZ(lift.cam); const q = Math.min(1, Math.max(0, speed - 16) / 24) * .0035; camera.rotateX(Math.sin(clock * 47) * q); camera.rotateY(Math.sin(clock * 39 + 1) * q); }
  if (quake > .01) { if (started && !flow.over && !calmMotion) { camera.rotateX(Math.sin(clock * 71) * quake * .022); camera.rotateZ(Math.sin(clock * 53 + 2) * quake * .018); } quake *= 1 - ease(3.2); }       // an explosion near by
  { const f = (inside ? 70 : 56) + (calmMotion ? 0 : Math.min(inside ? 6 : 12, speed * (inside ? .14 : .28))); if (Math.abs(f - camera.fov) > .02) { camera.fov += (f - camera.fov) * ease(3); camera.updateProjectionMatrix(); } }

  text('kmh', String(Math.round(speed * 3.6)));
  { const pct = Math.round(damage.hurt.all * 100); if (shown.hurt !== pct) { shown.hurt = pct; $('hurt').hidden = pct < 1; $('hurt-is').textContent = `Damage ${pct}%`; $('hurt').classList.toggle('bad', pct >= 50); } }
  text('gear', input.clutch ? 'N' : car.reversing ? 'R' : CAR.electric ? 'D' : String(car.gear + 1));
  const share = car.rpm / CAR.redline, turning = Math.min(1, share * 6600 / 7000).toFixed(3); if (shown.rev !== turning) { shown.rev = turning; $('rev').style.strokeDashoffset = 100 - turning * 100; $('rev').classList.toggle('hot', share > .924); }
  if (started && dt > 0) flow.update(dt, { car, slip: car.slipAngle * DEG, scene: { world: city, size: CAR, others: together.solids(), y: lift.y }, angle: Math.abs(car.slipAngle) * DEG, speed: car.u > 0 ? speed : 0, air: !!city.hills && air.up > .06, ground: air.up < .06 && (city.dry ? off < .5 : !city.snow || deep < .5) });
  if (started) drawMap();
  city.update?.(dt, car.x, car.z); if (!city.derby && started) brawl()?.update(dt); if (line) {
    line.update(car.x, car.z, speed); const over = speed - line.where(line.at + 2 + speed * .3).v, now = over > 1.8 ? 'brake' : over > -.6 ? 'ease' : 'gas';   // a moment ahead, so there is time to react
    if (shown.advice !== now) { shown.advice = now; for (const e of $('legend').children) e.classList.toggle('on', e.dataset.do === now); }
  }
  if (laps) { laps.on = aids.ghost && !together.race && !flow.brawling; if (started) lapEvent(laps.update(dt, car.x, lift.y, car.z, car.h, lapFirst)); lapFirst = false; showLap(); }
  if (started && city.track?.branchAt?.(car.x, car.z)?.joker) flow.joker();
  if (started && city.track?.streetAt) { const s = city.track.streetAt(laps.at); if (s !== street) { street = s; note(s, 2200); } } else street = '';
  together.update(dt, (...a) => smoke.puff(a[0], a[1], a[2], a[3], a[4], a[5]));
  reflections.update();
  graphics.render(dt, stage()); skids.flushed();
}
const stage = () => ({ car, carObject: model.car, box: CARS[carId].box, lights: 1, onMirror: city.onMirror, mirrored: !city.mirrorNear || city.mirrorNear(camera.position.x, camera.position.z) });
// Before a race starts the car stays on the line, but you can hold the clutch and rev.
const inputNow = () => {
  if (flow.over) return { ...ZERO, brake: car.u > 2 ? .7 : 0, hand: car.u <= 2 }; if (!started) return ZERO; const P = pad.read, wait = together.held || flow.held, steer = Math.max(-1, Math.min(1, on('left') - on('right') + thumb + P.steer));
  return { steer, gas: Math.max(on('gas'), P.gas), brake: wait ? 0 : Math.max(on('brake'), P.brake), hand: wait || !!on('hand') || P.hand, clutch: !!on('clutch') || P.clutch };
};
// A game controller, read once a frame. In the menus its buttons press what is on the screen.
const pad = { read: { steer: 0, gas: 0, brake: 0, hand: false, clutch: false }, was: [] };
function readPad() {
  let g = null; try { g = [...navigator.getGamepads()].find(p => p?.connected && p.mapping === 'standard') ?? null; } catch { /* not allowed on this page */ }
  const R = pad.read; if (!g) { Object.assign(R, { steer: 0, gas: 0, brake: 0, hand: false, clutch: false }); pad.was = []; return; }
  const b = i => g.buttons[i]?.value ?? 0, held = i => !!g.buttons[i]?.pressed, now = g.buttons.map((_, i) => held(i)), hit = i => now[i] && !pad.was[i], at = flow.screen, first = !pad.was.length;
  const x = g.axes[0] ?? 0, far = Math.max(0, (Math.abs(x) - .1) / .9); Object.assign(R, { steer: -Math.sign(x) * far ** 1.4, gas: b(7), brake: b(6), hand: held(0) || held(5), clutch: held(2) || held(4) }); if (at !== 'drive') Object.assign(R, { steer: 0, gas: 0, brake: 0, hand: false, clutch: false });
  if (!first && !(now.some(Boolean) && pad.hush)) {
    const turn = (l, v, d) => l[(l.indexOf(v) + d + l.length) % l.length];
    if (at === 'photo') { if (hit(0)) photo.save(); else if (hit(1) || hit(8) || hit(9)) flow.pause(); }
    else if (hit(9)) at === 'menu' ? $('go').click() : at === 'result' ? $('again').click() : flow.pause();
    else if (flow.openSide) { if (hit(1)) { flow.side(null); flow.refocus(); } }
    else if (at === 'drive') { if (hit(3)) reset(); else if (hit(8)) flow.photo(); }
    else if (hit(0)) { pad.hush = true; $({ menu: 'go', pause: 'resume', result: 'again' }[at]).click(); }
    else if (hit(1) && at !== 'menu') at === 'pause' ? flow.pause() : flow.menu();
    else if (at === 'menu') { if (hit(14) || hit(15)) useMap(turn(Object.keys(MAPS), mapId, hit(15) ? 1 : -1)).then(flow.cards); else if (hit(12) || hit(13)) flow.setMode(turn(flow.modes, flow.mode, hit(13) ? 1 : -1)); else if (hit(3)) { useCar(turn(Object.keys(CARS), carId, 1)); flow.cards(); } }
  }
  if (at === 'photo') photo.stick((g.axes[2] ?? 0) + x, (g.axes[3] ?? 0) + (g.axes[1] ?? 0), b(7) - b(6));
  if (!now.some(Boolean)) pad.hush = false; if (pad.hush) R.hand = false; pad.was = now;
}
// On a slow computer the picture gets smaller first. If that isn't enough, the costliest steps go off one by one.
let slowTime = 0, slowFrames = 0; const costly = [6, 9, 3];
function easeLoad(ms) {
  if (!started || ms > 250 || graphics.quality.scale > 0.51) { slowTime = slowFrames = 0; return; }
  slowTime += ms; if (++slowFrames < 90) return;
  if (slowTime / slowFrames > 28) { const i = costly.find(k => graphics.words[k].on); if (i !== undefined) setWord(i, false); }
  slowTime = slowFrames = 0;
}
let idle = 0;
function frame(now) {
  easeLoad(now - last); readPad();
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  const still = flow.screen === 'pause' && !shared();
  if (!paused && city && !mapBusy) { if (flow.screen === 'photo') photo.frame(); else if (still) { if (++idle % 6 === 0) draw(0, ZERO); } else if (!started) drawHome(dt); else { const input = inputNow(); clock += dt; if (started) advance(dt, input); effects(dt, input); draw(dt, input); } }
  requestAnimationFrame(frame);
}
const together = createTogether({
  raced: (...a) => flow.raced(...a), scene, hide: hideFromPaint, cars: CARS, maps: MAPS, note, go: useMap, clock: clockText, shoved, look: () => reflections.map, beep: go => sound?.count(go),
  where() { if (!car || !city) return { map: null }; const s = Math.sin(car.h), c = Math.cos(car.h), T = city.track; return { map: mapId, time: daytime.time, age: (performance.now() - daytime.since) / 1000, car: carId, track: !!T, part: T ? (((T.follow ? T.follow(car.x, car.z, laps?.at) : T.locate(car.x, car.z)).s - T.START) % T.LEN + T.LEN) % T.LEN / T.LEN : 0,
    x: car.x, y: lift.y, z: car.z, h: car.h, pitch: lift.pitch + lean.pitch, roll: lift.roll + lean.roll, steer: car.steer, u: car.u, vx: s * car.u + c * car.v, vz: c * car.u - s * car.v, r: car.r, slip: car.rearSlip, brake: model.glow.value > .5, dents: [damage.repairs, damage.count, damage.log] }; },
  // Everybody on a map has the same time of day.
  daylight(time, age) { const was = daytime.time; setTime(time, age); if (was !== time && started) scenery(); },
  // Everybody in their own painted box behind the line.
  line() { flow.race(); if (!started) wake(); showBrawl(); reset(true); },
});
function wake() { const was = started; started = true; if (!was) scenery(); sound?.start(); quiet(); }
const board = createShared({ cars: CARS, maps: MAPS, changed: () => flow.records() });
photo = createPhoto({ camera, graphics, note, name: () => mapId, room: clearBack, floor: (x, z) => city.groundY(x, z), pause: () => flow.pause(), get bounds() { return city.bounds; }, get blurs() { return graphics.words[10].on; },
  get car() { const s = Math.sin(car.h), c = Math.cos(car.h); return { x: car.x, y: lift.y, z: car.z, h: car.h, vx: s * car.u + c * car.v, vz: c * car.u - s * car.v }; },
  options: pan => ({ ...stage(), pan }),
  // The racing line and the ghosts are for driving; they stay out of the picture.
  clean(on) { if (line) line.group.visible = !on && aids.line; if (on && laps) { laps.ghost.visible = false; if (laps.rival) laps.rival.body.ghost.visible = false; } } });
const flow = createFlow({ photo: on => photo.show(on), scene, get car() { return car; }, get city() { return city; }, get model() { return model; }, shared: board, chase, get rival() { return rival; }, cars: CARS, maps: MAPS, clock: clockText, note, useMap, useCar, sound: () => sound, together: () => together, fill: fillScreen, get carId() { return carId; }, get mapId() { return mapId; }, get busy() { return mapBusy; },
  begin() { together.cancel(); wake(); showBrawl(); reset(true); showLap(true); }, makeBrawl, brawlReady: () => !!(city?.derby || MAPS[mapId]?.brawl), boxCount: () => city?.derby?.boxes.total ?? 0,
  leave() { together.cancel(); started = false; showBrawl(); showAids(); releaseAll(); reset(true); pickTime(); scenery(); quiet(); } });
{ // The rev counter is an arc from lower left to lower right.
  const at = (f, r) => { const a = (140 + 260 * f) * Math.PI / 180; return `${(108 + Math.cos(a) * r).toFixed(1)} ${(94 + Math.sin(a) * r).toFixed(1)}`; }, arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 ${b - a > .69 ? 1 : 0} 1 ${at(b, r)}`, [track, red, rev, ticks] = $('dash').querySelectorAll('path');
  track.setAttribute('d', arc(0, 1, 84)); rev.setAttribute('d', arc(0, 1, 84)); red.setAttribute('d', arc(6100 / 7000, 1, 84)); ticks.setAttribute('d', Array.from({ length: 8 }, (_, i) => `M${at(i / 7, 74)}L${at(i / 7, 67)}`).join(''));
}
new MutationObserver(() => { quiet(); if (flow.screen !== 'drive') releaseAll(); }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
let first = 'city'; try { const saved = localStorage.getItem('drift-map'); if (Object.hasOwn(MAPS, saved)) first = saved; } catch { /* storage is optional */ }
await useMap(first); if (!city) await useMap('city'); document.body.classList.add('ready'); board.connect();
window.drift = { photo, daytime, setTime(t) { if (TIMES.includes(t)) { setTime(t, 0); scenery(); } }, pad: readPad, home: drawHome, inputNow, get car() { return car; }, tune, scene, camera, renderer, graphics, get city() { return city; }, get laps() { return laps; }, get line() { return line; }, air, useMap, reset, sound, get flames() { return flames; }, get model() { return model; }, get damage() { return damage; }, swapView, repair, start, useCar, flow, get carId() { return carId; }, together, board, chase,
  frame(dt, input) { const i = { ...ZERO, ...input }; clock += dt; advance(dt, i); effects(dt, i); },
  // Runs the game without waiting for real time; used by the tests.
  sim(secs, input, show = 1) { start(); const i = { ...ZERO, ...input }; for (let t = 0; t < secs; t += 1 / 60) { clock += 1 / 60; advance(1 / 60, i); effects(1 / 60, i); } for (let k = 0; k < show; k++) draw(1 / 60, i); } };
requestAnimationFrame(frame);
