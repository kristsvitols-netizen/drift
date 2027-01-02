// How a session goes: choose a car, a map and a mode, drive, see how it went, go again. Also counts the points for sliding.
import { pace } from './pace.js';
import INFO from './maps-info.js';
import { NEWS } from './news.js';
import { createSpots } from './city-spots.js';
import { createCoffee } from './coffee.js';
import { createAnnouncer } from './announcer.js';
import { createChain, NAMES } from './chain.js';
import { createNear } from './near.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), num = n => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const MEDALS = ['', 'bronze', 'silver', 'gold'], RUN = 90;
// The colours of each map's card: sky above, sky at the horizon, ground.
const LOOKS = { city: ['#4b3a68', '#e08a5c', '#3a2b3f'], forest: ['#4a78bd', '#c6d8ee', '#8fa6c4'], lake: ['#0c1b3c', '#1f9d7c', '#23386b'], circuit: ['#3f7fd0', '#a9cdf0', '#5b7a45'], ring: ['#7a4a72', '#ffab5e', '#5a4a2c'], cauldron: ['#7d93a3', '#e3d6b4', '#5f7156'], jumps: ['#1d2a66', '#e0705f', '#3a3350'], bikernieki: ['#5b8fc4', '#dbe4dc', '#3f5a35'], bikerx: ['#6d9cc9', '#ecdcc0', '#8a6238'], derby: ['#2a2f63', '#d8775a', '#7a4e30'], riga: ['#4f86c6', '#cfe0ef', '#8d6f58'] };
const CITY = { path: 'M38 8H112M38 24H112M38 40H112M44 3V45M64 3V45M86 3V45M106 3V45', start: '' };
const DERBY = { path: 'M42 10H78A24 24 0 0 1 102 34V36A24 24 0 0 1 78 60H42A24 24 0 0 1 18 36V34A24 24 0 0 1 42 10ZM52 30H68V46H52ZM60 30V46', start: '' };
const noLap = id => id === 'city' || id === 'derby', modeName = (m, id) => id === 'derby' && (m === 'drift' || m === 'derby') ? 'Smash run' : MODES[m].name;      // no laps there; in the arena boxes and cars count instead of slides
const MODES = {
  free: { name: 'Free drive', about: id => id === 'city' ? 'No clock and no end. Six marked places have tasks with stars.' : id === 'derby' ? 'No clock and no end. Smash the boxes and ram the other three. New boxes drop in when few are left.' : 'No clock and no end. Slide, explore, learn the map.' },
  laps: { name: 'Lap run', about: (id, F) => noLap(id) ? 'There is no lap here. Choose another map for a lap run.' : `${F.laps(id)} laps, and your best one counts. Gold: ${F.clock(F.targets(id)[2])} or faster.${hasJoker(id) ? ' Take the joker lap once.' : ''}` },
  drift: { name: 'Drift run', about: (id, F) => id === 'derby' ? `${RUN} seconds. A box is 10 points, a hit on a rival more, a wreck 300. Keep smashing and the multiplier grows. Gold: ${num(F.prizes(id)[2])}.` : `${RUN} seconds to slide for points. Gold: ${num(F.prizes(id)[2])}.` },
  derby: { name: 'Derby', about: (id, F) => `${RUN} seconds with three rivals after you and boxes along the way. A box is 10 points, a hit on a rival more, a wreck 300. Gold: ${num(F.prizes(id, 'derby')[2])}.` },
  driftlaps: { name: 'Drift laps', about: (id, F) => noLap(id) ? 'There is no lap here. Choose another map for drift laps.' : `${F.rounds} laps to slide for points, added up at the finish. Gold: ${num(F.prizes(id, 'driftlaps')[2])}.` },
  coffee: { name: 'Coffee run', about: (id, F) => id === 'city' ? `Carry coffee to the shops before closing time. Slides earn tips, crashes spill the cups. Gold: ${F.prizes(id, 'coffee')[2]} €.` : 'The coffee run is in the City. Choose that map.' },
};
const hasJoker = id => id === 'bikerx', PENALTY = 30;     // a rallycross race: the longer joker lap has to be driven once, or it costs 30 seconds
const byLap = m => m === 'laps' || m === 'driftlaps', sliding = m => m === 'drift' || m === 'driftlaps', ROUNDS = [3, 5, 10];
const fits = (m, id) => m === 'coffee' ? id === 'city' : !(byLap(m) && noLap(id)), amount = (m, v) => m === 'coffee' ? `${num(v)} €` : num(v);      // which game types a map has, and how their results are written

// game: { shared, chase(lap), rival, cars, maps, clock, note, sound, useMap, useCar, begin(hold), leave(), menuView(), together, carId, mapId }
export function createFlow(game) {
  let screen = 'menu', mode = 'free', round = null, wantGo = false;
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
  if (Object.hasOwn(MODES, store('drift-mode') ?? '')) mode = store('drift-mode');
  const COFFEE = [25, 60, 100];
  let rounds = ROUNDS.includes(store('drift-rounds')) ? store('drift-rounds') : 5;
  const key = (id, car = game.carId) => car === 'e46' ? id : `${id}-${car}`;
  const bestLap = id => { const b = store('drift-best-' + key(id)); return b?.time > 20 ? b.time : null; }, runKey = (id, m) => (m === 'coffee' ? 'drift-coffee-' : m === 'derby' && id !== 'derby' ? 'drift-derby-' : m === 'driftlaps' ? `drift-laps${rounds}-` : 'drift-run-') + key(id), bestRun = (id, m) => { const v = store(runKey(id, m)); return Number.isFinite(v) && v > 0 ? v : null; };
  const F = {
    clock: game.clock, laps: () => rounds,
    // Bronze, silver and gold: lap times to beat, and points to reach. The front-wheel-drive van is slower and slides less.
    targets: id => [1.42, 1.22, 1.09].map(k => Math.ceil(INFO[id].ideal * k * pace(game.carId, id) * 2) / 2),
    get rounds() { return rounds; },
    prizes: (id, m) => { if (m === 'coffee') return COFFEE.map(v => Math.round(v * ({ tourneo: .7, t2: .55, buzz: .85, rx: 1.2 }[game.carId] ?? 1) / 5) * 5); if (m === 'driftlaps') return F.prizes(id).map(p => Math.round(p * rounds * INFO[id].ideal * 1.35 / RUN / 500) * 500); if (id === 'derby') return [4000, 9000, 16000]; if (m === 'derby') return [2000, 5000, 9000]; const slick = id === 'forest' || id === 'lake'; return !['tourneo', 't2', 'buzz'].includes(game.carId) ? slick ? [8000, 25000, 60000] : [5000, 15000, 35000] : slick ? [2500, 7000, 15000] : [1500, 4000, 9000]; },
  };
  const medalFor = (id, m, v) => v === null ? 0 : m === 'laps' ? F.targets(id).filter(t => v <= t).length : F.prizes(id, m).filter(p => v >= p).length;

  // ---------- Screens ----------
  const SIDES = ['tune', 'duo', 'help', 'news', 'spots', 'records'];
  function side(id) { for (const s of SIDES) $(s).hidden = s !== id; if (id === 'duo') game.together().show(); if (id === 'spots') spotList(); if (id === 'records') { game.shared.call(); recordList(); } if (id) $(id).querySelector('[data-close]').focus({ preventScroll: true }); }
  const openSide = () => SIDES.find(s => !$(s).hidden) ?? null;
  function show(name) {
    screen = name; document.body.dataset.screen = name; for (const s of ['menu', 'pause', 'result', 'photo']) $(s).hidden = s !== name; game.photo?.(name === 'photo'); $('hud').hidden = name === 'menu'; side(null);
    if (name === 'menu') { cardOf = null; cards(); $('go').focus({ preventScroll: true }); } if (name === 'pause') $('resume').focus({ preventScroll: true }); if (name === 'result') $('again').focus({ preventScroll: true }); if (name === 'photo') $('photo-save').focus({ preventScroll: true }); if (name === 'drive') $('view').focus({ preventScroll: true });
  }

  // ---------- The start screen ----------
  $('maps').innerHTML = Object.entries(game.maps).map(([id, m]) => { const o = INFO[id] ?? (id === 'derby' ? DERBY : CITY), [a, b, c] = LOOKS[id], w = INFO[id] ? 5 : 4; return `<button data-map="${id}" style="--sky1:${a};--sky2:${b};--land:${c}"><svg viewBox="0 0 120 72" aria-hidden="true"><path d="${o.path}" stroke="#1c1424" stroke-width="${w + 4}"/><path d="${o.path}" stroke="#fff6ee" stroke-width="${w}"/><path d="${o.start}" stroke="#ff5a3c" stroke-width="4"/></svg><span>${m.name}</span><small></small></button>`; }).join('');
  // The places in the city, each with a record for each car.
  const starred = n => '★'.repeat(n) + '☆'.repeat(3 - n), inCity = () => game.mapId === 'city';
  const spots = createSpots({
    ease: () => ({ e46: 1, tourneo: .3, t2: .3, buzz: .35 })[game.carId] ?? .45,          // the vans slide less
    read: () => store('drift-spots' + (game.carId === 'e46' ? '' : `-${game.carId}`)), write: v => store('drift-spots' + (game.carId === 'e46' ? '' : `-${game.carId}`), v),
    tell(s, best, v, n) { $('spot').hidden = !s; if (!s) return; put('spot-name', s.name); put('spot-stars', starred(n)); const next = s.stars[n]; put('spot-now', v > 0 ? s.say(v) : s.task); put('spot-next', `${best === undefined ? '' : `Record ${s.say(best)}. `}${next === undefined ? '' : `${'★'.repeat(n + 1)} at ${s.say(next)}`}`); },
    done(s, v, n, record) { game.note(`${s.name}: ${s.say(v)}${n ? ` ${'★'.repeat(n)}` : ''}${record ? '. New record' : ''}`, 3500); if (record) game.sound()?.lap(n === 3); },
  });
  const coffee = createCoffee({ get scene() { return game.scene; }, get city() { return game.city; }, get model() { return game.model; }, note: game.note, sound: game.sound });
  function spotList() { $('spot-list').replaceChildren(...spots.list.map(s => { const li = document.createElement('li'); for (const [tag, t] of [['b', s.name], ['i', starred(s.got)], ['span', s.task], ['small', `${s.best === undefined ? 'No record yet' : `Record ${s.say(s.best)}`}. Stars at ${s.stars.map(s.say).join(', ')}`]]) { const e = document.createElement(tag); e.textContent = t; if (tag === 'i') e.setAttribute('aria-label', `${s.got} of 3 stars`); li.append(e); } return li; })); $('spot-total').textContent = `${spots.total} of ${spots.list.length * 3} stars with the ${game.cars[game.carId].name}.`; }
  // What the slanted bar says.
  function spins() {
    const say = (id, value, title) => { const s = $(id).querySelector('span'); if (s.lastElementChild.textContent !== value) s.lastElementChild.textContent = value; if (title && s.firstElementChild.textContent !== title) s.firstElementChild.textContent = title; };
    say('spin-car', game.cars[game.carId].name); say('spin-mode', modeName(mode, game.mapId)); const laps = byLap(mode); say('spin-laps', laps ? String(rounds) : mode === 'drift' || mode === 'derby' ? `${RUN} seconds` : mode === 'coffee' ? 'Cups add time' : 'No limit', laps ? 'Laps' : 'Time'); $('spin-laps').classList.toggle('off', !laps);
  }
  let cardOf = null, rolled = 0;
  function cards() {
    spots.load(); $('spots-btn').hidden = !inCity();
    $('go').disabled = !fits(mode, game.mapId); spins();
    for (const b of document.querySelectorAll('[data-map]')) {
      const id = b.dataset.map, t = b.lastElementChild; b.setAttribute('aria-pressed', String(id === game.mapId)); t.textContent = '';
      const m = mode === 'derby' ? 'derby' : id === 'city' && mode === 'coffee' ? 'coffee' : noLap(id) ? 'drift' : sliding(mode) ? mode : 'laps', v = m === 'laps' ? bestLap(id) : bestRun(id, m), got = medalFor(id, m, v); if (got) { const d = document.createElement('span'); d.className = 'medal'; d.dataset.m = got; d.title = MEDALS[got]; t.append(d); }
      t.append(v === null ? INFO[id] ? `${INFO[id].km.toFixed(1)} km` : mode === 'derby' && id === 'city' ? 'Derby' : id === 'derby' ? '392 boxes' : `★ ${spots.total}/${spots.list.length * 3}` : m === 'laps' ? game.clock(v) : amount(m, v));
    }
    $('where').textContent = game.maps[game.mapId]?.name ?? '';
    if (cardOf !== game.mapId) { cardOf = game.mapId; showCard(); }                       // the chosen map rolls into sight
    if (game.mapId) $('about').textContent = MODES[mode].about(game.mapId, F); records();
  }

  // ---------- Everybody's records on this map ----------
  const KIND = () => mode === 'derby' && game.mapId !== 'derby' ? 'derby' : mode === 'coffee' && inCity() ? 'coffee' : noLap(game.mapId) || mode === 'drift' || mode === 'derby' ? 'run' : mode === 'driftlaps' ? `laps${rounds}` : 'laps', said = (kind, v) => kind === 'laps' ? game.clock(v) : amount(kind, v);
  const SAYS = { off: 'Records are shared when you play on claude.ai. These are from this device.', wait: 'Connecting to the shared records…', on: 'Everyone who can open the game sees these records, with names.', late: 'The shared records can\'t be reached right now. Yours are kept on this device.', read: 'You can see the records here, but yours stay on this device: your access is view only. The owner can change it in the Share menu.', none: 'Sign in to claude.ai to see and share records.', lost: 'The connection to the records was lost. Reload the page to get it back.' };
  function records() { if (!game.mapId) return; const kind = KIND(), top = game.shared.list(kind, game.mapId)[0]; $('record-top').hidden = !top; if (top) $('record-top').textContent = `Record here: ${top.name}, ${said(kind, top.v)}`; if (!$('records').hidden) recordList(); }
  function recordList() {
    const id = game.mapId, make = (tag, text, name = '') => { const e = document.createElement(tag); e.textContent = text; e.className = name; return e; }, parts = []; $('records-state').textContent = SAYS[game.shared.state]; $('records-map').textContent = game.maps[id]?.name ?? '';
    for (const [kind, title] of [['laps', 'Fastest lap'], ['run', modeName('drift', id)], ['derby', 'Derby'], ['coffee', 'Coffee run'], ...ROUNDS.map(n => [`laps${n}`, `Drift laps, ${n} laps`])]) {
      if (kind === 'coffee' ? id !== 'city' : kind === 'derby' ? id === 'derby' : kind !== 'run' && noLap(id)) continue; const all = game.shared.list(kind, id); if (!all.length && !['laps', 'run', 'coffee'].includes(kind)) continue;
      parts.push(make('h3', title)); if (!all.length) { parts.push(make('p', 'Nobody yet.')); continue; }
      const ol = make('ol', '', 'ranks'); for (const q of all) {
        const li = make('li', '', q.me ? 'me' : ''); li.append(make('span', q.name), make('b', said(kind, q.v)), make('small', game.cars[q.car].name));
        if (kind === 'laps' && !q.me) { const now = game.rival?.id === q.id && game.rival.car === q.car, b = make('button', loading === q.id ? 'Loading…' : now ? 'Stop chasing' : 'Race the ghost'); b.dataset.k = q.id; b.setAttribute('aria-label', `${b.textContent}: ${q.name}`); b.disabled = !!loading; b.addEventListener('click', () => now ? stopChase() : chase(q)); li.append(b); }
        ol.append(li);
      } parts.push(ol);
    }
    const had = $('records-list').contains(document.activeElement) ? document.activeElement.dataset.k : null; $('records-list').replaceChildren(...parts); if (had) [...$('records-list').querySelectorAll('button')].find(b => b.dataset.k === had)?.focus({ preventScroll: true });
  }
  let loading = null;
  function stopChase() { game.chase(null); recordList(); }
  // Fetches the ghost and starts a lap run against it.
  async function chase(q) {
    const map = game.mapId; loading = q.id; recordList(); const g = await game.shared.ghost(q.id, map, q.car); loading = null; recordList(); if (map !== game.mapId || $('records').hidden) return;
    if (!g) { $('records-state').textContent = 'That ghost could not load. Try again in a moment.'; return; } game.chase(g); game.fill(); setMode('laps'); begin();
  }
  function setMode(m) { mode = m; store('drift-mode', m); cards(); }
  // Each arrow pair goes round its own list.
  const turn = (l, now, by) => l[(l.indexOf(now) + by + l.length) % l.length], spin = (id, go) => $(id).querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { go(i ? 1 : -1); cards(); }));
  spin('spin-car', by => game.useCar(turn(Object.keys(game.cars), game.carId, by))); spin('spin-mode', by => setMode(turn(Object.keys(MODES), mode, by))); spin('spin-laps', by => { rounds = turn(ROUNDS, rounds, by); store('drift-rounds', rounds); });
  // The roll of maps: the arrows and the wheel move it, and it goes round at the ends. A map is chosen by its card.
  const roll = $('maps'), glide = left => roll.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  function showCard() { const b = roll.querySelector('[aria-pressed=true]'); if (b && roll.clientWidth && (b.offsetLeft < roll.scrollLeft - 2 || b.offsetLeft + b.offsetWidth > roll.scrollLeft + roll.clientWidth + 2)) glide(b.offsetLeft); }
  for (const [id, by] of [['map-prev', -1], ['map-next', 1]]) $(id).addEventListener('click', () => { const end = roll.scrollWidth - roll.clientWidth, at = roll.scrollLeft; glide(by > 0 && at > end - 4 ? 0 : by < 0 && at < 4 ? end : at + by * (roll.clientWidth + 6)); });
  // Once the mouse has left the roll for a while, the chosen map comes back into sight.
  let back; $('roll').addEventListener('pointerenter', () => clearTimeout(back)); $('roll').addEventListener('pointerleave', e => { clearTimeout(back); if (e.pointerType === 'mouse') back = setTimeout(showCard, 4000); });
  roll.addEventListener('wheel', e => { if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; e.preventDefault(); if (Math.abs(e.deltaY) < 4 || e.timeStamp - rolled < 260) return; rolled = e.timeStamp; glide(roll.scrollLeft + Math.sign(e.deltaY) * (roll.clientWidth / 4 + 1.5)); }, { passive: false });
  $('maps').addEventListener('click', async e => { const b = e.target.closest('button'); if (b) { await game.useMap(b.dataset.map); cards(); } });

  // ---------- A round ----------
  // `hold` counts 3, 2, 1 with the car on the line. Free driving starts at once.
  let making = false;
  function begin() {
    if (mode === 'derby' && game.mapId && !game.busy && !game.brawlReady()) { if (!making) { making = true; game.makeBrawl().catch(e => { console.error(e); mode = 'free'; }).then(() => { making = false; begin(); }); } return; }      // boxes and rivals first
    if (!game.mapId || game.busy) { wantGo = true; return; } wantGo = false; if (!fits(mode, game.mapId)) { if (screen !== 'drive') return; mode = 'free'; }      // the next map, chosen while driving, may not have this game type
    const hold = mode === 'free' ? 0 : 3; round = { mode: mode === 'derby' && game.mapId === 'derby' ? 'drift' : mode, hold, told: 9, laps: [], left: RUN, over: false, was: mode === 'laps' ? bestLap(game.mapId) : bestRun(game.mapId, mode), rounds, mark: 0, last: false, time: 0, top: 0, clean: true, joker: 0, boxes: 0, wrecks: 0, hardest: 0 }; clearSlide(); caller.begin(); total = 0; spots.load(); $('spots-p').hidden = !inCity() || mode === 'coffee' || mode === 'derby'; document.body.classList.toggle('hold', hold > 0);
    show('drive'); coffee.stop(); game.begin(); if (mode === 'coffee') coffee.start(game.car); $('run').hidden = !(sliding(mode) || mode === 'derby' || mode === 'coffee' || mode === 'free' && noLap(game.mapId)); $('lap').hidden = !$('run').hidden || noLap(game.mapId); $('count').hidden = true; $('race').hidden = true; tell();
  }
  function drive() { if (screen === 'menu') { mode = 'free'; begin(); } else show('drive'); }       // straight to driving, also for two players
  function menu() { round = null; coffee.stop(); clearSlide(); spots.leave(); $('count').hidden = $('race').hidden = true; game.leave(); show('menu'); }
  function pause() { if (screen === 'drive' && !round?.over) { $('pause-title').textContent = game.together().state === 'on' ? 'Menu' : 'Paused'; $('again-p').hidden = !!game.together().racing; $('photo-p').hidden = game.together().state === 'on'; show('pause'); } else if (screen === 'photo') show('pause'); else if (screen === 'pause') show('drive'); }
  // Photo mode stops the world, which can't be done to other players. It ends on the pause screen, so that nobody is thrown back into the middle of a slide.
  function photo() { if (screen === 'photo') return pause(); if (screen !== 'drive' && screen !== 'pause' || round?.over) return; if (game.together().state === 'on') return game.note('Photo mode works when you drive alone', 2500); if (screen === 'drive') pause(); show('photo'); }
  async function next() { const ids = Object.keys(game.maps).filter(id => fits(mode, id)), to = ids[(ids.indexOf(game.mapId) + 1) % ids.length]; await game.useMap(to); begin(); }
  function finish(title, big, medal, words, facts) {
    $('res-title').textContent = title; $('big').textContent = big; $('res-medal').hidden = !medal; $('res-medal').dataset.m = medal; $('res-text').textContent = words;
    $('facts').replaceChildren(...facts.map(([a, b, top]) => { const li = document.createElement('li'); if (top) li.className = 'top'; for (const t of [a, b]) { const s = document.createElement('span'); s.textContent = t; li.append(s); } return li; }));
    $('again').textContent = 'Go again'; $('next').hidden = false; $('race').hidden = $('count').hidden = true; if (round) round.over = true; show('result');
  }
  const goal = (id, m, got) => got === 3 ? 'Gold. There is nothing higher.' : `${got ? `${MEDALS[got][0].toUpperCase()}${MEDALS[got].slice(1)}. ` : ''}Next: ${MEDALS[got + 1]} at ${m === 'laps' ? game.clock(F.targets(id)[got]) : amount(m, F.prizes(id, m)[got])}.`;
  function endLaps() {
    bank(); const id = game.mapId, best = Math.min(...round.laps), got = medalFor(id, 'laps', best), record = round.was === null || best < round.was, R = game.rival, won = R && best < R.time;
    game.sound()?.lap(true); finish(won ? `You beat ${R.name}` : record ? 'New best lap' : 'Run finished', game.clock(best), got, goal(id, 'laps', got), [...round.laps.map((t, i) => [`Lap ${i + 1}`, game.clock(t), t === best]), ...(R ? [[`${R.name}, best lap`, game.clock(R.time)]] : []), ...(record && round.was === null ? [] : [['Your best before', game.clock(round.was)]]), ...(hasJoker(id) ? [['Joker lap', round.joker ? `Lap ${round.joker}` : `Not taken, +${PENALTY} s`], ['Race time', game.clock(round.laps.reduce((a, b) => a + b, round.joker ? 0 : PENALTY)), true]] : []), ['Drift points', num(total)]]);
  }
  function endDrift() {
    bank(); const id = game.mapId, m = round.mode, got = medalFor(id, m, total), record = total > 0 && (round.was === null || total > round.was); if (record) { store(runKey(id, m), Math.round(total)); game.shared.add(m === 'drift' ? 'run' : m === 'derby' ? 'derby' : `laps${round.rounds}`, id, game.carId); } if (round.last) round.laps[round.laps.length - 1] += total - round.mark;
    game.sound()?.lap(record); if (record) caller.record(); const most = Math.max(...round.laps);
    finish(record ? 'New best run' : m !== 'driftlaps' ? "Time's up" : `${round.rounds} laps finished`, num(total), got, goal(id, m, got), [...round.laps.map((v, i) => [`Lap ${i + 1}`, num(v), v === most && v > 0]), ...(m === 'driftlaps' ? [['Total', num(total), true], ['Time', game.clock(round.time)]] : []), ...(inArena() ? [['Boxes smashed', num(round.boxes)], ['Cars wrecked', num(round.wrecks)], ...(round.blasts ? [['Coffee machines blown up', num(round.blasts)]] : []), ['Hardest hit', `${Math.round(round.hardest * 3.6)} km/h`], ['Best streak', num(round.top)]] : [[round.long > 1 ? `Best chain (longest: ${round.long} links)` : 'Best slide', num(round.top)], ...(round.near ? [['Near misses', num(round.near)]] : [])]), ...(round.was === null ? [] : [['Your best before', num(round.was)]])]);
  }
  function endCoffee() {
    bank(); const id = game.mapId, v = coffee.money, S = coffee.stats, got = medalFor(id, 'coffee', v), record = v > 0 && (round.was === null || v > round.was); coffee.stop(); if (record) { store(runKey(id, 'coffee'), v); game.shared.add('coffee', id, game.carId); }
    game.sound()?.lap(record); if (record) caller.record(); finish(record ? 'New best coffee run' : 'Closing time', amount('coffee', v), got, goal(id, 'coffee', got), [['Cups delivered', num(S.cups), true], ['Tips for sliding', amount('coffee', S.tips)], ['Slide stops', num(S.stops)], ['Coffee spilled', S.spilled < .005 ? 'Not a drop' : `${(S.spilled).toFixed(1)} trays`], ['Drift points', num(total)], ...(round.was === null ? [] : [['Your best before', amount('coffee', round.was)]])]); $('next').hidden = true;
  }
  // From the lap clock: 'start', 'lap' or 'best'. True when the round has dealt with it.
  function lap(event, time) {
    if (event && round?.mode === 'derby') return true; if (!round || !byLap(round.mode) || round.over || !event) return false; if (round.mode === 'driftlaps') return driftLap(event); const n = F.laps(game.mapId);
    if (event === 'start') { if (!round.laps.length) game.note(`Lap 1 of ${n}`, 2200); return true; }
    round.laps.push(time); game.sound()?.lap(event === 'best');
    if (round.laps.length >= n) endLaps(); else { const got = medalFor(game.mapId, 'laps', time); game.note(`${game.clock(time)}${got ? `, ${MEDALS[got]}` : ''}. ${round.laps.length + 1 === n ? 'Last lap' : `Lap ${round.laps.length + 1} of ${n}`}`, 3500); } tell(); return true;
  }
  // The car is on the joker lap.
  function joker() { if (!round || round.over || round.mode !== 'laps' || round.joker || waiting()) return; round.joker = round.laps.length + 1; game.note('Joker lap taken', 2200); tell(); }
  // A lap of sliding is over. A slide that is still going counts for the lap in which it ends; after the last lap there is time to end it.
  function driftLap(event) {
    const n = round.rounds; if (round.last) return true; if (event === 'start') { if (!round.laps.length) game.note(`Lap 1 of ${n}`, 2200); return true; }
    const v = total - round.mark; round.mark = total; round.laps.push(v); game.sound()?.lap(false); if (round.laps.length >= n) { round.last = true; round.left = 0; } else game.note(`${num(v)} points. ${round.laps.length + 1 === n ? 'Last lap' : `Lap ${round.laps.length + 1} of ${n}`}`, 3000); return true;
  }
  function tell() {
    if (!round) return; if (round.mode === 'free') $('run').hidden = !noLap(game.mapId); if ($('run').hidden) put('lap-drift', `${num(total)} drift points`); if (round.mode === 'laps') { $('race').hidden = false; put('race', `Lap ${Math.min(F.laps(game.mapId), round.laps.length + 1)} of ${F.laps(game.mapId)}${hasJoker(game.mapId) ? round.joker ? ', joker done' : ', joker to do' : ''}`); }
    if (round.mode === 'coffee') { const s = Math.ceil(coffee.left); put('run-main', amount('coffee', coffee.money)); put('run-side', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`); return; }
    if (round.mode === 'drift' || round.mode === 'derby') { put('run-main', num(total)); const s = Math.max(0, Math.ceil(round.left)); put('run-side', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`); } else if (round.mode === 'driftlaps') { put('run-main', num(total)); put('run-side', round.last ? 'Last slide' : `Lap ${round.laps.length + 1} of ${round.rounds}, ${num(total - round.mark)} in this lap`); } else if (!$('run').hidden) { put('run-main', num(total)); put('run-side', inArena() ? `${num(round.boxes ?? 0)} ${round.boxes === 1 ? 'box' : 'boxes'}, ${num(round.wrecks ?? 0)} ${round.wrecks === 1 ? 'wreck' : 'wrecks'}` : 'Drift points'); }
  }

  // ---------- Points for sliding ----------
  let chain = 0, points = 0, times = 1, held = 0, grace = 0, total = 0, lost = 0; const shown = {}, GRACE = 1.3;
  function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function clearSlide() { chain = 0; points = held = grace = lost = 0; times = 1; combo.clear(); near.clear(); flash = 0; $('drift').className = ''; put('links', ''); put('bonus', ''); }
  // Outside the arena slides, near misses and the rest hang together in a chain: js/chain.js counts it, this part shows it.
  let flash = 0; const combo = createChain(moment), near = createNear(), NEAR = ['', 'Near miss', 'Close call', 'By a hair'];
  function moment(e) {
    if (e.kind === 'bank') { total += e.points; if (round) { round.top = Math.max(round.top, e.points); round.long = Math.max(round.long ?? 0, e.links); } const said = caller.slide(e.points); if (said) game.note(`${e.links > 2 ? said.replace(/slide$/, 'chain') : said} +${num(e.points)}`, 1800); }
    else if (e.kind === 'times') caller.times(e.times); else if (e.kind === 'switch') praise(`Switch +${num(e.bonus)}`);
    else if (e.kind === 'near') { if (round) round.near = (round.near ?? 0) + 1; caller.near(e.level); praise(`${NEAR[e.level]} +${num(e.bonus)}`); }
  }
  function praise(text) { flash = 1.1; put('bonus', text); }
  // The last few links, so that the line never gets longer than a phone.
  function trail(l) { const all = []; for (const k of l) { if (all.at(-1)?.[0] === k) all.at(-1)[1]++; else all.push([k, 1]); } return (all.length > 4 ? '… › ' : '') + all.slice(-4).map(([k, n]) => NAMES[k] + (n > 1 ? ` ×${n}` : '')).join(' › '); }
  const caller = createAnnouncer((word, wait) => game.sound()?.say(word, wait));
  function bank() { if (!inArena()) combo.bank(); else if (points > 0) { const v = points * times; total += v; if (round) round.top = Math.max(round.top, v); const said = caller.hits(v); if (said) game.note(`${said} +${num(v)}`, 1800); } clearSlide(); }
  // A landing. The longest flight on each map is kept, and in the air the slide's multiplier waits. True for a new record.
  function jump(seconds, metres) {
    const id = game.mapId, was = store('drift-jump-' + key(id)), far = Math.round(metres), record = far >= 15 && (!Number.isFinite(was) || far > was); if (record) store('drift-jump-' + key(id), far);
    const got = round && !round.over && round.mode === 'drift' && !inArena() ? combo.jump(seconds) : 0;
    game.note(`Jump: ${far} m in ${seconds.toFixed(1)} s${got ? `, +${num(got * combo.times)}` : ''}${record && Number.isFinite(was) ? '. Your longest here' : ''}`, 2600); return record;
  }
  // Called when the car hits something; metres a second. The lightest touch spoils a near miss, a real hit ends the chain.
  function crash(v) { if (inArena()) return; if (counting()) coffee.crash(v); near.touch(); if (v <= 3.2) return; spots.crash(); if (combo.lost) return; const gone = combo.crash(); caller.crash(gone); if (!gone) return; flash = 0; $('drift').className = 'on lost'; put('points', num(gone)); put('angle', 'Crashed'); put('links', ''); put('bonus', ''); }
  // In the derby arena: boxes and rivals. A streak lives as long as the next hit comes before the bar runs out, and every ten boxes raise the multiplier.
  const inArena = () => game.mapId === 'derby' || round?.mode === 'derby', counting = () => round && !round.over && !waiting();
  function streak(n, label) { points += n; grace = GRACE * 1.25; held += n / 100; times = Math.min(5, 1 + Math.floor(held)); caller.times(times); $('drift').className = 'on'; put('points', num(points)); put('times', times > 1 ? `×${times}` : ''); put('angle', label); }
  function smash(n) { if (!counting()) return; round.boxes = (round.boxes ?? 0) + n; chain += n; streak(10 * n, `${chain} ${chain === 1 ? 'box' : 'boxes'}`); }
  function ram(v) { if (!counting() || v < 3) return; round.hardest = Math.max(round.hardest ?? 0, v); streak(Math.round(v * 8), v > 11 ? 'Huge hit' : v > 6.5 ? 'Hard hit' : 'Hit'); }
  function wreck(text) { if (!counting()) return; round.wrecks = (round.wrecks ?? 0) + 1; streak(300, 'Wrecked'); caller.wreck(); game.note(`${text}, +300`, 2600); }
  // A coffee machine blew up because of you, and took `n` boxes with it.
  function blast(n) { if (!counting()) return; round.blasts = (round.blasts ?? 0) + 1; if (n) { round.boxes = (round.boxes ?? 0) + n; chain += n; points += 10 * n; } streak(150, 'Kaboom!'); }
  function fresh() { if (screen === 'drive') game.note('New boxes are coming down', 2200); }
  function fade(dt) { if (grace <= 0) return; if ((grace -= dt) <= 0) { chain = 0; return bank(); } const k = clamp(grace / (GRACE * 1.25), 0, 1).toFixed(2); if (shown.grace !== k) { shown.grace = k; $('grace').firstElementChild.style.transform = `scaleX(${k})`; } }
  function slide(dt, now) {
    if (inArena()) return fade(dt);
    const { car, angle, speed, ground, air, slip, scene } = now, on = ground && angle >= 12 && speed > 5;
    combo.update(dt, { slip, speed, on, air }); if (combo.lost) return;
    const miss = near.update(dt, car, scene.size, scene.world, scene.others, { y: scene.y, speed: Math.hypot(car.u, car.v), counts: on || combo.live && !air }); if (miss) combo.near(miss.level, speed);
    if (flash > 0 && (flash -= dt) <= 0) put('bonus', '');
    const seen = combo.value > 25; $('drift').className = seen ? 'on' : ''; if (!seen) return;
    put('points', num(Math.floor(combo.points / 10) * 10)); put('times', combo.times > 1 ? `×${combo.times}` : ''); put('angle', on ? `${Math.round(angle)}°` : ' '); put('links', combo.links.length > 1 ? trail(combo.links) : ''); const k = combo.grace.toFixed(2); if (shown.grace !== k) { shown.grace = k; $('grace').firstElementChild.style.transform = `scaleX(${k})`; }
  }

  // ---------- Every frame of driving ----------
  const waiting = () => !!round && !round.over && round.hold > 0 && round.mode !== 'free';
  let speedNow = 0; const idle = () => inArena() ? points === 0 : !combo.live;      // nothing is left to count
  function update(dt, now) {
    speedNow = now.speed;
    if (!round || round.over || screen === 'result') return; const T = game.together();
    if (round.hold > -1 && round.mode !== 'free') {
      const n = Math.ceil(round.hold); if (n !== round.told) { round.told = n; if (n >= 0) { $('count').hidden = false; $('count').textContent = n > 0 ? n : 'Go!'; game.sound()?.count(n === 0); } } round.hold -= dt; document.body.classList.toggle('hold', waiting()); if (round.hold <= -1) $('count').hidden = true;
    }
    if (round.hold > 0 || T.held) return; slide(dt, now); if (!T.racing) { if (inCity() && round.mode !== 'coffee' && round.mode !== 'derby') spots.update(dt, now.car, now.angle, now.ground && now.angle >= 12 && now.speed > 5); }
    if (round.mode === 'coffee') { if (!coffee.update(dt, now.car, now.ground && now.angle >= 12 && now.speed > 5, total + combo.value)) return endCoffee(); return tell(); }
    if (round.mode === 'driftlaps') { round.time += round.last ? 0 : dt; if (round.last) { round.left -= dt; if (idle() || round.left < -8) return endDrift(); } tell(); }
    else if (round.mode === 'drift' || round.mode === 'derby') { round.left -= dt; if (round.left <= 0 && (idle() || round.left < -8)) return endDrift(); if (round.left <= 0) put('run-side', inArena() ? 'Last streak' : 'Last slide'); else tell(); } else tell();
  }

  // ---------- Buttons ----------
  $('go').addEventListener('click', () => { game.fill(); begin(); });
  $('pause-btn').addEventListener('click', pause); $('photo-btn').addEventListener('click', photo); $('photo-p').addEventListener('click', photo); $('resume').addEventListener('click', () => show('drive')); $('to-menu').addEventListener('click', menu); $('res-menu').addEventListener('click', menu);
  $('again-p').addEventListener('click', begin); $('again').addEventListener('click', () => { const T = game.together(); if (round?.mode === 'race') { if (!T.start()) begin(); } else begin(); }); $('next').addEventListener('click', next);
  for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => side(b.dataset.open)); for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { side(null); refocus(); });
  const refocus = () => $({ menu: 'go', pause: 'resume', result: 'again', photo: 'photo-save' }[screen] ?? 'view').focus({ preventScroll: true });
  $('duo-btn').addEventListener('click', () => side('duo')); $('two').addEventListener('click', () => { game.fill(); drive(); side('duo'); game.together().join(); });

  // ---------- What's new ----------
  const played = () => { try { return localStorage.getItem('drift-map') !== null; } catch { return false; } };   // a first-time player has nothing to compare with
  $('news-list').innerHTML = NEWS.map(n => `<h3>Version ${n.id}, ${n.date}</h3><ul>${n.items.map(t => `<li>${t}</li>`).join('')}</ul>`).join('');
  { const b = $('news-btn'), seen = store('drift-news'), fresh = seen !== NEWS[0].id && (seen !== null || played()); const label = on => { b.classList.toggle('new', on); b.textContent = on ? `New version ${NEWS[0].id}: see what changed` : `Version ${NEWS[0].id}, ${NEWS[0].date}`; };
    label(fresh); b.addEventListener('click', () => { side('news'); store('drift-news', NEWS[0].id); label(false); }); if (!fresh) store('drift-news', NEWS[0].id); }

  return {
    modes: Object.keys(MODES), spots, coffee, rescue: car => round?.mode === 'coffee' && !round.over && !waiting() ? coffee.rescue(car) : null, begin, drive, menu, pause, photo, lap, joker, smash, ram, wreck, fresh, blast, crash, jump, combo, pop() { if (!round || round.over) return; spots.pop(); if (!inArena()) combo.pop(speedNow); }, update, cards, records, side, refocus, get screen() { return screen; }, get mode() { return mode; }, setMode, get round() { return round; }, get total() { return total; }, get openSide() { return openSide(); },
    get brawling() { return round?.mode === 'derby'; }, get held() { return waiting(); }, get over() { return screen === 'result'; },
    // The map is ready; Drive may have been pressed while it was loading.
    ready() { cards(); if (wantGo) begin(); },
    // A race between two players: it starts for both, whatever screen they are on, and ends with a result.
    race() { coffee.stop(); mode = 'free'; round = { mode: 'race', hold: -9, over: false, laps: [], top: 0 }; clearSlide(); caller.begin(); total = 0; $('run').hidden = true; $('lap').hidden = false; show('drive'); },
    raced(place, time, facts) { bank(); facts = [...facts, ['Your drift points', num(total)]]; finish(place === 1 ? 'You win!' : `You finished ${['1st', '2nd', '3rd', '4th'][place - 1]}`, game.clock(time), 0, '', facts); $('again').textContent = 'Race again'; $('next').hidden = true; },
  };
}
