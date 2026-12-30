// Playing together, up to four players. Each device drives its own car and tells the others where it is, about 20 times a second.
// Everything that arrives is checked first: the other side could send anything.
import { SOIL } from './finish.js';
import { createDamage } from './damage.js';
import { TIMES } from './sky.js';

const $ = id => document.getElementById(id), LAPS = 5, WAIT = 5, SEND = .05, MOST = 3, CALM = 350, KEYS = ['x', 'y', 'z', 'h', 'pitch', 'roll', 'steer', 'u', 'vx', 'vz', 'r', 'slip'];
const PLACES = ['1st', '2nd', '3rd', '4th'], COLORS = ['#4fc3ff', '#ffd54a', '#7ff0a4'];
const wrapped = a => Math.atan2(Math.sin(a), Math.cos(a)), short = v => Math.round(v * 1000) / 1000;

// game: { scene, hide, cars, maps, daylight(time, age), where(), look(), note(), go(map), line(up), clock(t), beep(last) }
export function createTogether(game) {
  let room = null, state = 'off', since = 0, count = 0, race = null, seen = null, shown = '', drop = null;
  const others = new Map();                          // by connection id
  let hits = 0, lastHit = null, past = null, told = '';      // `past`: a finished race, still told to the others so their places stay right
  const myId = () => room?.peers?.().find(q => q.sameTab)?.peer ?? '~';
  const racing = () => !!race && !race.done;

  // ---------- The other cars ----------
  function valid(g) {
    if (!g || typeof g !== 'object' || !Object.hasOwn(game.maps, g.map) || !Object.hasOwn(game.cars, g.car) || !Array.isArray(g.p) || g.p.length !== KEYS.length || !g.p.every(v => Number.isFinite(v) && Math.abs(v) < 5000)) return null;
    const p = Object.fromEntries(KEYS.map((k, i) => [k, g.p[i]])); if (Math.abs(p.y) > 200) return null;
    for (const k of ['u', 'vx', 'vz']) p[k] = Math.max(-90, Math.min(90, p[k])); p.r = Math.max(-8, Math.min(8, p.r));
    const q = g.race, r = q && typeof q === 'object' && typeof q.id === 'string' && q.id.length < 40 && [q.left, q.done].every(Number.isFinite) ? { id: q.id, left: q.left, done: q.done, time: Number.isFinite(q.time) ? q.time : null, order: Array.isArray(q.order) && q.order.length <= MOST + 1 && q.order.every(v => typeof v === 'string' && v.length < 200) ? q.order : [] } : null;
    const h = g.hit, hit = h && typeof h === 'object' && typeof h.to === 'string' && Number.isFinite(h.n) && Array.isArray(h.v) && h.v.length === 4 && h.v.every(v => Number.isFinite(v) && Math.abs(v) < 5000) && Math.hypot(h.v[2], h.v[3]) < 40 ? h : null;
    const d = g.dents, dents = Array.isArray(d) && d.length === 3 && [d[0], d[1]].every(v => Number.isInteger(v) && v >= 0 && v < 1e5) && Array.isArray(d[2]) && d[2].length <= 10 && d[2].every(q => Array.isArray(q) && q.length === 6 && q.every(v => Number.isFinite(v) && Math.abs(v) < 30)) ? d : null;
    return { hit, dents, time: TIMES.includes(g.time) && Number.isFinite(g.age) && g.age >= 0 ? g.time : null, age: Math.min(g.age, 1e6), map: g.map, car: g.car, seq: g.seq, brake: g.brake === 1, p, race: r };
  }
  function dress(o, id) {                            // give this player the right car model
    if (o.kind === id) return; o.model && (o.model.car.visible = false); o.kind = id;
    if (!o.models[id]) { const m = o.models[id] = game.cars[id].build(), all = new Set(); m.car.visible = false; m.y = m.body.position.y; game.scene.add(m.car); game.hide.push(m.car); m.car.traverse(q => { if (q.isMesh && q.material.isMeshStandardMaterial) all.add(q.material); }); m.shiny = [...all]; m.damage = createDamage(m, game.cars[id].size); }
    o.model = o.models[id];
  }
  function lose(id) { const o = others.get(id); if (!o) return; for (const m of Object.values(o.models)) { game.scene.remove(m.car); const i = game.hide.indexOf(m.car); if (i >= 0) game.hide.splice(i, 1); } others.delete(id); const q = race?.rivals.get(id), quit = q && !q.gone && q.time === null; if (q) q.gone = true; game.note(quit && !race.done ? `${name(id)} left the race` : `A player left. ${people()}`, 3500); }
  const people = () => others.size ? `${others.size + 1} of you are here` : 'You are alone here now', name = id => `Player ${race.order.indexOf(id) + 1}`;
  function hear(list) {
    const here = new Set();
    for (const q of list) {
      if (q.sameTab) continue; const g = valid(q.presence?.g); if (!g) continue;
      if (!others.has(q.peer) && others.size >= MOST) continue; here.add(q.peer); let o = others.get(q.peer);
      if (!o) { others.set(q.peer, o = { models: {}, kind: null, model: null, at: 0, pose: null, wheel: 0, puff: 0, calm: 0, hitSeen: undefined }); game.note(`A player joined. ${people()}`, 3000); }
      if (o.g?.seq !== g.seq) { o.at = performance.now(); o.fresh = true; } o.g = g;
      // Their half of a hit. If this device saw the same hit itself, it has already moved its own car.
      if (g.hit && g.hit.n !== o.hitSeen) { const first = o.hitSeen === undefined; o.hitSeen = g.hit.n; if (!first && g.hit.to === myId() && g.map === game.where().map && performance.now() > o.calm) { o.calm = performance.now() + CALM; game.shoved(g.hit.v); } } else if (!g.hit) o.hitSeen ??= null;
      // Somebody started a race with this player in it. If two press Start at once, the same one of the two wins everywhere.
      if (g.race && g.race.id !== race?.id && g.race.left > .3 && g.map === game.where().map && g.race.order.includes(myId()) && (!racing() ? g.race.id !== seen : performance.now() < race.go && g.race.id < race.id)) begin(g.race.id, g.race.left, g.race.order);
      const r = race?.rivals.get(q.peer); if (r && g.race?.id === race.id) { r.at = g.race.done; r.time ??= g.race.time; }
    }
    for (const id of [...others.keys()]) if (!here.has(id)) lose(id);
    sameLight(); show();
  }

  // The time of day of whoever has been on this map longest counts for everybody there. Clocks that agree within a second or so go by the connection id.
  function light(map, id = '~', age = -9) {
    let best = null;
    for (const [k, o] of others) if (o.g.map === map && o.g.time) { const a = o.g.age + (performance.now() - o.at) / 1000, more = a - age; if (more > 1.5 || more > -1.5 && k < id) { best = { time: o.g.time, age: a }; id = k; age = a; } }
    return best;
  }
  function sameLight() { const w = game.where(), q = w.map && light(w.map, myId(), w.age); if (q && q.time !== w.time) game.daylight(q.time, q.age); }

  // ---------- Joining ----------
  async function join() {
    if (state !== 'off') return; state = 'joining'; show();
    let r = null; try { r = await Promise.race([globalThis.claude?.use?.('room') ?? null, new Promise(f => setTimeout(f, 15000, null))]); } catch (e) { console.warn(e); }
    if (state !== 'joining') return;
    if (!r) { state = 'off'; shown = ''; show('Could not connect. Open the game from its claude.ai link, sign in on both devices, and try again.'); return; }
    room = r; state = 'on'; since = SEND; const stop = r.onPeers(e => { if (state === 'on') hear(e.peers); }); drop = typeof stop === 'function' ? stop : null; send(); if (r.peers) hear(r.peers()); show();
  }
  function leave() { state = 'off'; cancel(); try { room?.presence({ g: null }); drop?.(); } catch { /* already gone */ } room = drop = null; for (const id of [...others.keys()]) lose(id); show(); }
  function send() {
    const w = game.where(); if (!w.map || !room) return;
    const left = race ? (race.go - performance.now()) / 1000 : 0;
    const g = { map: w.map, time: w.time, age: short(w.age), car: w.car, seq: ++count, brake: w.brake ? 1 : 0, hit: lastHit, dents: w.dents, p: KEYS.map(k => short(w[k] || 0)), race: race ? { id: race.id, left: short(left), done: short(race.at), time: race.time, order: race.order } : past };
    try { Promise.resolve(room.presence({ g })).catch(() => {}); } catch { /* the next one will do */ }
  }

  // ---------- The race ----------
  const near = () => [...others.values()].filter(o => o.g.map === game.where().map);
  // `order` holds the connection ids by starting box. Whoever starts the race makes it, and everybody uses the same one.
  function begin(id, left, order) {
    seen = id; race = { id, order, rivals: new Map(order.filter(k => k !== myId()).map(k => [k, { car: others.get(k)?.g.car ?? 'e46', at: -1, time: null, gone: !others.has(k) }])), go: performance.now() + left * 1000, map: game.where().map, laps: 0, crossed: false, at: -1, time: null, done: false, told: 99 }; told = '';
    game.line(); show();
  }
  const present = () => [...others].filter(([, o]) => o.g.map === game.where().map).map(([k]) => k).concat(myId()).sort();
  // The box this player starts from; the first one when alone.
  const slot = () => state !== 'on' ? 0 : Math.max(0, (race ? race.order : present()).indexOf(myId())) % (MOST + 1);
  const taken = () => near().some(o => o.g.race && o.g.race.time === null && o.g.race.id !== race?.id);      // a race without this player
  function start() { if (state !== 'on' || racing() || !near().length || taken() || !game.where().track) return false; begin(Math.random().toString(36).slice(2, 12), WAIT, present()); send(); return true; }
  const cancel = () => { if (race) { past = race.done ? { id: race.id, left: -99, done: LAPS, time: race.time, order: race.order } : null; race = null; told = ''; $('race').hidden = $('count').hidden = true; show(); } };
  // How many are ahead. A finished time counts also when that player has left since.
  function place() { return [...race.rivals.values()].filter(q => race.time !== null ? q.time !== null && q.time < race.time : q.time !== null || !q.gone && q.at > race.at).length; }
  function lap(event) {                              // from the lap clock: 'start', 'lap' or 'best'
    if (!racing() || !event || performance.now() < race.go) return;
    if (event === 'start') { race.crossed = true; return; } race.crossed = true; race.laps++;
    if (race.laps >= LAPS) { race.time = short((performance.now() - race.go) / 1000); race.at = LAPS; race.done = true; send(); told = ''; results(); show(); }
  }
  // The result, again whenever another player gets to the finish.
  function results() {
    const facts = [[race.time, 'You', true], ...[...race.rivals].map(([id, q]) => [q.time ?? (q.gone ? 1e9 : 1e8 - q.at), `${name(id)}, ${game.cars[q.car].name}`, false])].sort((a, b) => a[0] - b[0]).map(([t, who, me], i) => [t < 1e7 ? `${PLACES[i]}  ${who}` : who, t < 1e7 ? game.clock(t) : t === 1e9 ? 'left the race' : 'still driving', me]), key = JSON.stringify([place(), facts]);
    if (key !== told) { told = key; game.raced(place() + 1, race.time, facts); }
  }
  function tick() {
    if (!race) return;
    if (game.where().map !== race.map) return cancel();
    const left = (race.go - performance.now()) / 1000, n = Math.ceil(left);
    $('count').hidden = left < -1; $('count').textContent = left > 0 ? String(n) : 'Go!'; if (n !== race.told && n >= 0 && n <= 3) { race.told = n; game.beep(n === 0); }
    if (race.done) results(); else race.at = race.crossed ? race.laps + Math.min(.999, game.where().part) : Math.min(0, game.where().part - 1);
    $('race').hidden = false; const text = race.done ? `Finished ${PLACES[place()]}` : `Lap ${Math.min(LAPS, race.laps + 1)} of ${LAPS}, ${PLACES[place()]} of ${race.order.length}`; if ($('race').textContent !== text) $('race').textContent = text;
  }

  // ---------- Every frame ----------
  function update(dt, smoke) {
    if (state !== 'on') return; if ((since += dt) >= SEND) { since = Math.min(SEND, since - SEND); send(); } tick();
    const here = game.where().map, env = game.look();
    for (const o of others.values()) {
      const same = o.g.map === here; if (same) dress(o, o.g.car); if (!o.model) continue; o.model.car.visible = same; if (!same) { o.pose = null; continue; }
      // Where the car is by now: a little further on than the last word from it, turning at the same rate.
      const g = o.g.p, age = Math.min(.3, (performance.now() - o.at) / 1000 + .05), old = performance.now() - o.at > 1500, k = old ? 0 : age, to = { ...g, x: g.x + g.vx * k, z: g.z + g.vz * k, h: g.h + g.r * k }, P = o.pose;
      if (!P || Math.hypot(P.x - to.x, P.z - to.z) > 12) o.pose = { ...to };
      else { const e = 1 - Math.exp(-14 * dt); P.x += g.vx * dt * (old ? 0 : 1); P.z += g.vz * dt * (old ? 0 : 1); P.h += g.r * dt * (old ? 0 : 1); for (const n of ['x', 'y', 'z', 'pitch', 'roll', 'steer', 'u', 'vx', 'vz', 'r', 'slip']) P[n] += (to[n] - P[n]) * e; P.h += wrapped(to.h - P.h) * e; }
      o.solid = !old; const m = o.model; if (o.g.dents) m.damage.follow(...o.g.dents); const p = o.pose, spec = game.cars[o.kind]; m.car.position.set(p.x, p.y, p.z); m.car.rotation.set(p.pitch, p.h, 0, 'YXZ'); m.body.rotation.z = p.roll; o.wheel += p.u / spec.wheel * dt;
      m.wheels.forEach((w, i) => { w.spin.rotation.x = o.wheel; if (i < 2) w.pivot.rotation.y = p.steer; }); m.helm.rotation.z = -p.steer * 3.2; m.glow.value += ((o.g.brake ? 1 : 0) - m.glow.value) * Math.min(1, dt * 25); m.finish.update(dt, { brake: o.g.brake ? 1 : 0, speed: Math.abs(p.u), soil: .004 * Math.min(1, Math.abs(p.u) / 18), tint: SOIL.road });
      if (env) for (const q of m.shiny) if (q.envMap !== env) { q.envMap = env; q.needsUpdate = true; }
      o.puff += old ? 0 : Math.min(60, Math.max(0, p.slip - 2.2) * 9) * dt; while (o.puff > 1) { o.puff--; const l = (Math.random() < .5 ? .72 : -.72), s = Math.sin(p.h), c = Math.cos(p.h); smoke(p.x + l * c - 1.5 * s, p.y + .16, p.z - l * s - 1.5 * c, p.vx * .35, p.vz * .35, Math.min(.4, .1 + p.slip * .025)); }
    }
  }
  // Solid outlines of the cars on this map, for bumping into them.
  const solids = () => state !== 'on' ? [] : [...others].filter(([, o]) => o.pose && o.solid && o.g.map === game.where().map).map(([id, o]) => ({ id, shaken: performance.now() < o.calm, ...o.pose, ...game.cars[o.kind].size }));

  function shove(id, v) { const o = others.get(id); if (!o) return; o.calm = performance.now() + CALM; lastHit = { to: id, n: ++hits, v: v.map(short) }; send(); }

  // ---------- The panel ----------
  function show(problem) {
    const all = [...others.values()], n = near().length, w = game.where(), away = all.find(o => o.g.map !== w.map);
    const text = problem ?? (state === 'joining' ? 'Connecting…' : state === 'off' ? 'Not connected.' : !all.length ? 'Connected. Now the others open the game and press Join too.' : racing() ? 'Race on.' : !n ? `${all.length === 1 ? 'The other player is' : `The other ${all.length} players are`} on ${[...new Set(all.map(o => game.maps[o.g.map].name))].join(' and ')}.` : taken() ? 'A race is on. You can join the next one.' : `${n + 1} players here${all.length > n ? `, ${all.length - n} on another map` : ''}. ${w.track ? 'Start a race, or just drift together.' : 'For a race, choose any map but the city.'}`);
    const key = [text, state, n, racing(), taken(), away?.g.map, w.track].join(); if (key === shown) return; shown = key;
    $('duo-state').textContent = text; $('duo-join').textContent = state === 'on' ? 'Leave' : state === 'joining' ? 'Connecting…' : 'Join'; $('duo-join').disabled = state === 'joining';
    $('duo-race').hidden = !(state === 'on' && n && w.track && !racing() && !taken()); $('duo-go').hidden = !away; if (away) { $('duo-go').textContent = `Go to ${game.maps[away.g.map].name}`; $('duo-go').dataset.to = away.g.map; }
  }
  $('duo-join').addEventListener('click', e => { state === 'on' ? leave() : join(); e.currentTarget.blur(); });
  $('duo-race').addEventListener('click', e => { start(); e.currentTarget.blur(); });
  $('duo-go').addEventListener('click', e => { game.go(e.currentTarget.dataset.to); e.currentTarget.blur(); });
  addEventListener('pagehide', () => { try { room?.presence({ g: null }); } catch { /* closing anyway */ } });
  show();

  return {
    update, light, solids, shove, lap, cancel, join, leave, start, show, get racing() { return racing(); }, get slot() { return slot(); }, get state() { return state; }, get race() { return race; }, get others() { return [...others.values()]; },
    get held() { return !!race && performance.now() < race.go; },      // before the start the car waits on the line
    dots() { return state !== 'on' ? [] : [...others.values()].filter(o => o.pose && o.g.map === game.where().map).map((o, i) => [o.pose.x, o.pose.z, COLORS[i % COLORS.length]]); },
  };
}
