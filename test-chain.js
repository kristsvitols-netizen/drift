// Checks the points: node test-chain.js
import { createChain } from './js/chain.js';
import { createNear, gapToBox, gapToCar } from './js/near.js';
const K = { half: .86, front: 2.05, back: -2.17 }, dt = 1 / 60; let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, info === '' ? '' : `| ${info}`); };
const on = { slip: 30, speed: 15, on: true, air: false }, off = { ...on, slip: 2, on: false }, run = (c, secs, s) => { for (let t = 0; t < secs - 1e-9; t += dt) c.update(dt, s); };

{ const log = [], c = createChain(e => log.push(e)); run(c, 2, on); const v = c.value; check('a plain slide scores as it always did', Math.abs(c.points - 30 * 15 * .32 * 2) < 5 && c.times === 2, `${Math.round(c.points)} ×${c.times}`); run(c, 1.4, off); check('straight ahead banks it', log.at(-1).kind === 'bank' && Math.abs(log.at(-1).points - v) < 1 && c.value === 0); }
{ const log = [], c = createChain(e => log.push(e)); run(c, 1, on); run(c, .8, off); run(c, .2, { ...on, slip: -30 }); const n = c.links.length; run(c, .3, { ...on, slip: -30 }); check('the other way is a switch, a twitch is not', n === 1 && c.links.join() === 'slide,switch', c.links.join()); c.near(3, 20); c.pop(15); check('links add up', c.links.join() === 'slide,switch,near', c.links.join()); run(c, 1, on); c.pop(15); check('pops join in', c.links.at(-1) === 'pops', c.links.join()); const v = c.value; check('a crash loses all of it', c.crash() === v && log.at(-1).kind === 'lost' && c.lost); check('nothing counts right after a crash', c.near(3, 20) === 0 && c.bank() === 0); }
{ const c = createChain(); run(c, 1, on); let t = 0; while (c.links.length && t < 20) { c.update(dt, { ...off, speed: 8 }); c.pop(8); t += dt; } check('pops alone can not keep a chain alive', t < 3, `${t.toFixed(1)} s`); }
{ const c = createChain(); run(c, 30, on); for (let i = 0; i < 9; i++) c.near(3, 40); check('the multiplier stops at 5', c.times === 5); }

const car = (x, z, h = 0) => ({ x, z, h }), box = { x0: 2, x1: 4, z0: 10, z1: 14 };
check('gap to a wall beside', Math.abs(gapToBox(car(0, 12), K, box) - 1.14) < 1e-6); check('gap to a post through the side', gapToBox(car(0, 0), K, { x0: -.1, x1: .1, z0: -.1, z1: .1 }) === 0); check('gap between two cars', Math.abs(gapToCar(car(0, 0), K, { ...car(2.5, .3), ...K }) - .78) < 1e-6);
const world = { boxes: [box], circles: [] };
function pass(x, { counts = true, W = world, speed = 15, hit = false, others = [], to = 30 } = {}) { const n = createNear(), got = []; n.clear(); for (let z = 0; z < to; z += speed * dt) { if (hit && Math.abs(z - 12) < .2) n.touch(); const e = n.update(dt, car(x, z), K, W, others, { speed, counts }); if (e) got.push(e.level); } return got.join(); }
check('0.7 m away is close', pass(.44) === '1', pass(.44)); check('0.4 m is very close', pass(.74) === '2'); check('0.1 m is nearly touching', pass(1.04) === '3'); check('1.2 m is nothing', pass(-.06) === ''); check('a touch is no near miss', pass(1.04, { hit: true }) === '' && pass(1.139) === ''); check('driving straight past is nothing', pass(.74, { counts: false }) === ''); check('slow is nothing', pass(.74, { speed: 5 }) === '');
check('a post', pass(0, { W: { boxes: [], circles: [{ x: 1.3, z: 12, r: .1 }] } }) === '2'); check('another player', pass(0, { W: { boxes: [], circles: [] }, others: [{ id: 'a', y: 0, ...car(2.3, 12), ...K }] }) === '1');
{ const two = { boxes: [], circles: [{ x: 1.6, z: 10, r: .1 }, { x: 1.05, z: 13, r: .1 }] }; check('the closer of two posts is not forgotten', pass(0, { W: two }) === '1,3', pass(0, { W: two })); }
const wall = { boxes: [], circles: [], outside: x => x - 1.4 }; check('a long wall counts again every 1.5 s', pass(0, { W: wall, to: 75 }) === '1,1,1', pass(0, { W: wall, to: 75 })); check('deep snow is soft', pass(0, { W: { ...wall, snow: true } }) === '');
process.exit(failed ? 1 : 0);
