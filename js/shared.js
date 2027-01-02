// Records everybody can see: the best lap, drift run and drift laps of each player on each map, and the ghosts of their laps.
// They live in the database of the page on claude.ai. Anywhere else the game keeps only this device's own records.
// Everything that arrives is checked first: the other side could have stored anything.
import INFO from './maps-info.js';
import { quickest } from './pace.js';

const KINDS = ['laps', 'run', 'derby', 'coffee', 'laps3', 'laps5', 'laps10'], LONGEST = 600, SKIP = 2;      // a ghost is stored ten times a second, half of what the lap clock keeps
const round = v => Math.round(v * 1000) / 1000, better = (kind, a, b) => b === undefined || (kind === 'laps' ? a < b : a > b);

// The path of a lap is x, y, z, heading for every 0.05 s. Stored: every second of those in whole centimetres and milliradians, each as the step from the one before.
export function pack(path) {
  const out = [], was = [0, 0, 0, 0];
  for (let i = 0; i + 3 < path.length; i += 4 * SKIP) for (let j = 0; j < 4; j++) { const v = Math.round(path[i + j] * (j === 3 ? 1000 : 100)); out.push(v - was[j]); was[j] = v; }
  return out;
}
// Back to a path for the lap clock, or null when it can't be a lap of this length.
export function unpack(d, time) {
  if (!Array.isArray(d) || d.length % 4 || d.length < 400 || d.length > LONGEST * 44 || !d.every(v => Number.isInteger(v) && Math.abs(v) < 1e7) || !(Math.abs(d.length / 4 * .1 - time) < 1)) return null;
  const at = [0, 0, 0, 0], out = []; let old = null;
  for (let i = 0; i < d.length; i += 4) {
    for (let j = 0; j < 4; j++) at[j] += d[i + j]; const p = [at[0] / 100, at[1] / 100, at[2] / 100, at[3] / 1000];
    if (Math.abs(p[0]) > 5000 || Math.abs(p[1]) > 200 || Math.abs(p[2]) > 5000) return null;
    if (old) out.push(...old.map((v, j) => (v + p[j]) / 2)); out.push(...p); old = p;
  }
  return out;
}

// game: { cars, maps, changed() }
export function createShared(game) {
  let db = null, me = null, user = null, state = 'off', sent = false, tries = 0, chain = Promise.resolve(), names = {};
  const others = new Map(), mine = {}, stored = {};      // by player; my best here and elsewhere; what the database has of mine
  const local = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const lapKey = (map, car) => 'drift-best-' + (car === 'e46' ? map : `${map}-${car}`), keyOf = { run: 'drift-run-', coffee: 'drift-coffee-', derby: 'drift-derby-', laps3: 'drift-laps3-', laps5: 'drift-laps5-', laps10: 'drift-laps10-' };
  const fits = (kind, map, car, v) => Number.isFinite(v) && (kind !== 'coffee' || map === 'city') && (kind === 'laps' ? !!INFO[map] && v > quickest(car, map) && v <= LONGEST : v > 0 && v < 1e8);
  // Only what belongs to a known map and car, and could be true.
  function clean(o) {
    const out = {}; for (const kind of KINDS) for (const map of Object.keys(game.maps)) for (const car of Object.keys(game.cars)) { const k = `${map}_${car}`, q = o?.[kind], v = q && typeof q === 'object' && Object.hasOwn(q, k) ? q[k] : null; if (fits(kind, map, car, v)) (out[kind] ??= {})[k] = v; }
    return out;
  }
  const keep = (into, from) => { for (const kind in from) for (const k in from[kind]) if (better(kind, from[kind][k], into[kind]?.[k])) (into[kind] ??= {})[k] = from[kind][k]; };
  function look(kind, map, car) { const v = kind === 'laps' ? local(lapKey(map, car))?.time : local(keyOf[kind] + (car === 'e46' ? map : `${map}-${car}`)); if (fits(kind, map, car, v)) keep(mine, { [kind]: { [`${map}_${car}`]: kind === 'laps' ? round(v) : Math.round(v) } }); }
  for (const kind of KINDS) for (const map of Object.keys(game.maps)) for (const car of Object.keys(game.cars)) look(kind, map, car);

  // ---------- Saving ----------
  // Sends what is better than the database has. The ghost goes first, so that a listed lap always has one.
  function save() { chain = chain.then(send).catch(e => { console.warn('Records not saved:', e); if (e?.code === 'invalid_argument') state = 'read'; else { if (state === 'on') state = 'late'; if (tries++ < 4) setTimeout(save, 15000 * tries); } game.changed(); }); }
  async function send() {
    if (!db || !me || !sent || state === 'read' || state === 'lost') return; const now = JSON.parse(JSON.stringify(mine)), news = {};
    for (const kind in now) for (const k in now[kind]) if (better(kind, now[kind][k], stored[kind]?.[k])) (news[kind] ??= {})[k] = now[kind][k];
    for (const k in news.laps) {
      const [map, car] = k.split('_'), b = local(lapKey(map, car)); if (!b || round(b.time) !== news.laps[k] || !Array.isArray(b.path)) { delete news.laps[k]; continue; }
      await db.doc(`records/${me}/ghosts/${k}`).set({ time: news.laps[k], path: pack(b.path) });
    }
    for (const kind in news) if (!Object.keys(news[kind]).length) delete news[kind]; if (!Object.keys(news).length) return;
    const mineAt = db.doc(`records/${me}`); if (send.exists) await mineAt.update(news); else { await mineAt.set({ v: 1, ...news }); send.exists = true; }
    keep(stored, news); tries = 0; if (state === 'late') state = 'on'; game.changed();
  }

  // ---------- Connecting ----------
  const soon = (p, ms) => Promise.race([p, new Promise(f => setTimeout(f, ms, null))]);
  async function connect() {
    if (state !== 'off' || !globalThis.claude?.use) return; state = 'wait'; game.changed();
    try { [db, user] = await soon(Promise.all([globalThis.claude.use('db'), globalThis.claude.use('user')]), 90000) ?? []; } catch (e) { console.warn(e); }
    if (!db) { state = 'none'; game.changed(); return; }
    try { me = await user?.id() ?? null; } catch { /* no name here */ }
    // Somebody invited from outside may have no id of their own. An editor can still save, under an id that this device keeps.
    if (!me) { me = local('drift-player'); if (typeof me !== 'string' || !/^guest-[a-z0-9]{8,24}$/.test(me)) { me = 'guest-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), v => (v % 36).toString(36)).join(''); try { localStorage.setItem('drift-player', JSON.stringify(me)); } catch { /* only for this visit then */ } } }
    const timer = setTimeout(() => { if (state === 'wait') { state = 'late'; game.changed(); } }, 10000);
    db.collection('records').onSnapshot(s => {
      others.clear(); for (const d of s.docs) if (d.id !== me) others.set(d.id, clean(d.data()));
      const own = s.docs.find(d => d.id === me); if (own) { const c = clean(own.data()); keep(mine, c); if (!s.metadata.fromCache && !own.metadata.hasPendingWrites) keep(stored, c); }
      if (!s.metadata.fromCache) { clearTimeout(timer); if (state === 'wait' || state === 'late') state = 'on'; if (!sent) { sent = true; send.exists = !!own; save(); } }
      call(); game.changed();
    }, e => { console.warn('Records:', e); clearTimeout(timer); state = 'lost'; game.changed(); });
  }
  // What the others are called. Asked again each time, because names change and are never stored.
  async function call() { const ids = [...others.keys()]; if (!user || !ids.length) return; try { const p = await user.profiles(ids); let fresh = false; for (const id of ids) { const n = (p[id]?.name || '').slice(0, 40); if (names[id] !== n) { names[id] = n; fresh = true; } } if (fresh) game.changed(); } catch { /* without names then */ } }
  const nameOf = id => names[id] || (others.size > 1 ? `Player ${[...others.keys()].sort().indexOf(id) + 2}` : 'The other player');

  return {
    connect, call, get state() { return state; },
    // A new record on this device: 'laps' for a lap, 'run' for a drift run, 'laps5' for five drift laps.
    add(kind, map, car) { look(kind, map, car); save(); },
    // Everybody's best on a map with whichever car, the best first.
    list(kind, map) {
      const best = (id, all) => { let top = null; for (const car of Object.keys(game.cars)) { const v = all[kind]?.[`${map}_${car}`]; if (v !== undefined && (!top || better(kind, v, top.v))) top = { id, me: id === null, name: id === null ? 'You' : nameOf(id), car, v }; } return top; };
      return [best(null, mine), ...[...others].map(([id, all]) => best(id, all))].filter(Boolean).sort((a, b) => kind === 'laps' ? a.v - b.v : b.v - a.v);
    },
    // The ghost of somebody's best lap, or null.
    async ghost(id, map, car) {
      if (!db || !others.has(id)) return null; let d = null; try { const s = await soon(db.doc(`records/${id}/ghosts/${map}_${car}`).get(), 15000); d = s?.exists ? s.data() : null; } catch (e) { console.warn(e); }
      if (!d || !fits('laps', map, car, d.time)) return null; const path = unpack(d.path, d.time); return path && { id, map, car, name: nameOf(id), time: d.time, path };
    },
  };
}
