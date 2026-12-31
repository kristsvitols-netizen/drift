// The coffee run: carry three cups through the city, hand them over before closing time, and fetch the next three.
// Sliding on the way and stopping in a slide earn tips; hard hits spill the coffee.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { COPPER, logoLine, paint } from './brand.js';
import { XS, ZS, KERB, ROUND, groundY } from './city-plan.js';

const { hypot, abs, min, max, atan2, sin, cos, sign, PI } = Math, $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CUPS = 3, NEAR = 6.5, SLOW = 7, START = 25;      // cups on a tray, metres from the middle of a ring, metres a second to hand over, seconds on the clock
const STAND = { x: -97, z: -34.2 }, HOME = { name: 'Rocket Bean', x: STAND.x, z: -41.6 };
// Who orders: the name on a shop sign (its place in SIGNS) and roughly where that sign hangs. The nearest sign with the name is taken.
const SHOPS = [[0, 'Mokka & Milk', -75, 124], [1, 'Lumina Bar', -136, -92], [2, 'Vinyl 46', 95, -60], [3, 'Pasta Vento', -64, 112], [4, 'Hotel Aurelia', 131, 60], [5, 'Noodle Haus', 31, -60], [6, 'Kiosk 24', 12, 60], [7, 'Studio Nord', 36, -105],
  [8, 'Bakery Zelta', -36, -20], [9, 'Garage Sixline', 136, -114], [10, 'Book Fox', 13, 124], [11, 'Tango', 136, 105], [12, 'Optika Lunet', -125, -124], [13, 'Bloom & Stem', -136, 72], [14, 'Pixel Arcade', -105, 32], [15, 'Apteka Verde', -31, -124]];
const blocksAway = (a, b) => abs(a.x - b.x) + abs(a.z - b.z);
function addresses(signs) {
  return SHOPS.map(([id, name, x, z]) => { const s = signs.filter(q => q[5] === id && q[1] < 4).sort((a, b) => hypot(a[0] - x, a[2] - z) - hypot(b[0] - x, b[2] - z))[0]; return s && { name, x: s[0] + sin(s[3]) * 9.7, z: s[2] + cos(s[3]) * 9.7 }; }).filter(Boolean);
}
// The shortest way round all the orders and back to the stand.
function tour(from, list) { return list.length ? min(...list.map(o => blocksAway(from, o) + tour(o, list.filter(q => q !== o)))) : blocksAway(from, HOME); }

// ---------- What it looks like ----------
const cupGeometry = (() => {
  let g = null; return () => { if (g) return g; const p = new Pile(), at = (a, b, h, y, c) => p.at(new THREE.CylinderGeometry(a, b, h, 20), 0, y, 0, rgb(c)); at(.5, .36, 1.1, .55, 0xf6efe6); at(.475, .415, .46, .56, 0xb4532f); at(.55, .55, .1, 1.13, 0x17100e); at(.44, .5, .12, 1.23, 0x17100e); return g = p.geometry(); };
})();
const cupMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, emissive: 0xffffff, emissiveIntensity: .05 });
// A ring on the road, a pillar of light and a cup above it.
function marker(colour) {
  const group = new THREE.Group(), glow = (g, opacity, more) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.6), transparent: true, opacity, depthWrite: false, ...more }));
  const ring = glow(new THREE.RingGeometry(NEAR - .5, NEAR, 64).rotateX(-PI / 2).translate(0, .05, 0), .95, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); ring.userData.ground = true;
  const wall = new THREE.CylinderGeometry(NEAR - .2, NEAR - .2, 9, 48, 8, true).translate(0, 4.5, 0), c = [], y = wall.attributes.position; for (let i = 0; i < y.count; i++) c.push(1, 1, 1, (1 - y.getY(i) / 9) ** 2); wall.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
  const light = glow(wall, .32, { vertexColors: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const cup = new THREE.Mesh(cupGeometry(), cupMaterial); cup.scale.setScalar(1.9); for (const o of [ring, light]) o.renderOrder = 2; group.add(ring, light, cup); group.visible = false; return { group, cup, ring, light };
}
// The Rocket Bean stand on the pavement: part of the city in every mode. Adds what the car can hit to `boxes`.
export function coffeeStand(group, boxes) {
  const p = new Pile(), { x, z } = STAND, W = 1.5, D = .8, B = rgb(0x14100f), C = rgb(COPPER), y = KERB;
  p.box(x - W, x + W, y + .12, y + 1.15, z - D, z + D, B); p.box(x - W - .08, x + W + .08, y + 1.15, y + 1.23, z - D - .12, z + D + .05, rgb(0x8a5a34));
  for (const [a, b] of [[-W + .06, -D + .06], [W - .06, -D + .06], [-W + .06, D - .06], [W - .06, D - .06]]) p.box(x + a - .05, x + a + .05, y, y + 2.5, z + b - .05, z + b + .05, B);
  p.box(x - .55, x + .1, y + 1.23, y + 1.75, z - .1, z + .4, rgb(0xb9bcc0)); p.box(x - .5, x + .05, y + 1.3, y + 1.4, z - .22, z - .1, rgb(0x33363a));             // the espresso machine
  for (let k = 0; k < 8; k++) { const a = x - W - .3 + k * .45; p.quad([a + .45, y + 2.45, z - D - .75], [a, y + 2.45, z - D - .75], [a, y + 2.8, z + D], [a + .45, y + 2.8, z + D], k % 2 ? C : rgb(0xf6efe6)); p.quad([a, y + 2.44, z - D - .75], [a + .45, y + 2.44, z - D - .75], [a + .45, y + 2.79, z + D], [a, y + 2.79, z + D], rgb(0x4a2f24)); }
  const body = new THREE.Mesh(p.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 })); body.castShadow = body.receiveShadow = true; group.add(body);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .56).rotateY(PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.5), map: paint(1024, 205, (g, w, h) => { g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h / 2, h * .62, COPPER, '#f6efe6'); }) })); sign.position.set(x, y + .66, z - D - .02); group.add(sign);
  for (const a of [.45, .85, 1.2]) { const c = new THREE.Mesh(cupGeometry(), cupMaterial); c.scale.setScalar(.22); c.position.set(x + a, y + 1.23, z - .35); group.add(c); }
  boxes.push({ x0: x - W, x1: x + W, z0: z - D, z1: z + D });
}

// ---------- The game ----------
// game: { scene, city, model, note, sound }
export function createCoffee(game) {
  let on = false, orders = [], shops = [], full = 1, left = 0, money = 0, tray = 0, mark = 0, aim = null, slid = 9, beep = 0, turn = 0, stats = null, last = [], roof = null; const shown = {};
  let marks = null, homeMark = null, load = null;
  const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
  function build() { if (marks) return; marks = Array.from({ length: CUPS }, () => marker('#5dffa6')); homeMark = marker('#ff9a5c'); for (const m of [...marks, homeMark]) game.scene.add(m.group); load = new THREE.Group(); for (let k = 0; k < CUPS; k++) { const c = new THREE.Mesh(cupGeometry(), cupMaterial); c.castShadow = true; c.scale.setScalar(.27); c.position.set((k - 1) * .33, .05, 0); load.add(c); } const p = new Pile(); p.box(-.55, .55, 0, .12, -.2, .2, rgb(0x9a7450)); const t = new THREE.Mesh(p.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); t.castShadow = true; load.add(t); }
  // The cups ride on the roof, wherever this car has it.
  function carry() {
    const body = game.model.body; if (load.parent === body) return; load.removeFromParent(); body.updateWorldMatrix(true, true);
    const ray = new THREE.Raycaster(body.localToWorld(new THREE.Vector3(0, 5, -.1)), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObject(body, true)[0]; roof = hit ? body.worldToLocal(hit.point.clone()).y : 1.4; body.add(load); load.position.set(0, roof - .01, -.1);
  }
  function fresh() {                                   // three customers, not close to each other and none of the last ones
    const pool = shops.filter(s => !last.includes(s.name) && blocksAway(s, HOME) > 60).sort(() => Math.random() - .5), out = []; for (const s of pool) if (out.length < CUPS && out.every(o => hypot(o.x - s.x, o.z - s.z) > 60)) out.push(s); for (const s of pool) if (out.length < CUPS && !out.includes(s)) out.push(s);
    last = out.map(o => o.name); const pace = 12 * 1.12 ** tray, time = tour(HOME, out) / pace / CUPS + 3; tray++; return out.map(o => ({ ...o, time }));
  }
  const wantsHome = () => !orders.length || full <= 0;
  function place() {
    marks.forEach((m, k) => { const o = orders[k]; m.group.visible = on && !!o && full > 0; if (o) m.group.position.set(o.x, groundY(o.x, o.z), o.z); }); homeMark.group.visible = on && (wantsHome() || full < .7); homeMark.group.position.set(HOME.x, 0, HOME.z);
    load.visible = on; load.children.slice(0, CUPS).forEach((c, k) => { c.visible = full > 0 && k < orders.length; });
  }
  // The nearest place to go. It changes only when another one is clearly nearer, so that the arrow doesn't flicker.
  function choose(c) { const list = wantsHome() ? [HOME] : orders, near = list.reduce((a, b) => blocksAway(b, c) < blocksAway(a, c) ? b : a); if (!list.includes(aim) || blocksAway(near, c) < blocksAway(aim, c) - 15) aim = near; }
  // The next checkpoint blinks, a little faster than once a second, and its light stands taller than the others.
  const lit = () => calm ? 1 : .5 + .5 * sin(turn * 8);
  function blink() { const b = lit(); [...marks.map((m, k) => [m, orders[k]]), [homeMark, HOME]].forEach(([m, o]) => { const next = !!aim && o === aim; m.ring.material.opacity = next ? .15 + .85 * b : .55; m.light.material.opacity = next ? .06 + .54 * b : .16; m.light.scale.y = next ? 2.4 : 1; m.cup.scale.setScalar(next ? 1.9 + .35 * b : 1.6); }); }
  function tell(c, speed) {
    const d = hypot(aim.x - c.x, aim.z - c.z), inside = d < NEAR && speed > SLOW; put('coffee-to', aim.name); put('coffee-far', inside ? 'Slow down!' : `${Math.round(d)} m`); const pct = Math.round(full * 100);
    put('coffee-cups', full <= 0 ? 'Spilled. Fetch new coffee' : orders.length ? `${orders.length} ${orders.length === 1 ? 'cup' : 'cups'}, ${pct}% full` : 'Tray empty. Fetch three more'); if (shown.full !== pct) { shown.full = pct; $('coffee-full').style.transform = `scaleX(${orders.length ? pct / 100 : 0})`; $('coffee').classList.toggle('low', pct < 50); }
    const a = Math.round(-(atan2(aim.x - c.x, aim.z - c.z) - c.h) * 180 / PI); if (shown.arrow !== a) { shown.arrow = a; $('coffee-arrow').style.transform = `rotate(${a}deg)`; }
  }
  function deliver(o, points) {
    const cup = 1 + Math.round(4 * full), slide = min(4, Math.floor(max(0, points - mark) / 400)), stop = slid < 1.2 ? 2 : 0, pay = cup + slide + stop; mark = points; money += pay; left += o.time; stats.cups++; stats.tips += slide + stop; if (stop) stats.stops++;
    orders = orders.filter(q => q !== o); game.sound()?.lap(!!stop);
    game.note(`${o.name}: +${pay} €${stop ? ', slide stop' : ''}${slide ? `${stop ? ' and' : ','} sideways on the way` : ''}. +${Math.round(o.time)} s`, 2800); if (!orders.length) full = 1; place();
  }
  const dot = (o, colour) => o === aim ? [o.x, o.z, colour, lit()] : [o.x, o.z, colour];
  return {
    get on() { return on; }, get left() { return left; }, get money() { return money; }, get stats() { return stats; }, get orders() { return orders; }, get aim() { return aim; }, get full() { return full; }, home: HOME,
    start(c) { build(); shops = addresses(game.city.signs); on = true; full = 1; left = START; money = tray = mark = 0; aim = null; slid = beep = 9; last = []; stats = { cups: 0, tips: 0, stops: 0, spilled: 0 }; orders = fresh(); carry(); place(); choose(c); tell(c, 0); blink(); $('coffee').hidden = false; },
    stop() { if (!on) return; on = false; place(); $('coffee').hidden = true; },
    crash(v) { if (!on || !orders.length || full <= 0 || v < 2.5) return; const was = full; full = max(0, full - min(.6, (v - 1.5) * .05)); if (full < .05) full = 0; stats.spilled += was - full; if (full <= 0) game.note('All the coffee is spilled. Fetch new cups at Rocket Bean', 3000); place(); },
    // Back on the road with the nose towards the next customer, five seconds later.
    rescue(c) {
      if (!on) return null; left = max(0, left - 5); game.note('Back on the road, −5 s', 1800); const road = (l, v) => l.reduce((a, b) => abs(b - v) < abs(a - v) ? b : a), X = road(XS, c.x), Z = road(ZS, c.z), alongZ = abs(c.x - X) < abs(c.z - Z); let x = alongZ ? X : max(XS[0], min(XS[3], c.x)), z = alongZ ? max(ZS[0], min(ZS[3], c.z)) : Z;
      if (hypot(x - ROUND.x, z - ROUND.z) < 17) { if (alongZ) z = ROUND.z + (sign(c.z - ROUND.z) || 1) * 17; else x = ROUND.x + (sign(c.x - ROUND.x) || 1) * 17; }
      return { x, z, h: alongZ ? aim.z > z ? 0 : PI : aim.x > x ? PI / 2 : -PI / 2 };
    },
    // `points`: all the points for sliding so far. False when the time is up.
    update(dt, c, sliding, points) {
      const speed = hypot(c.u, c.v); left -= dt; slid = sliding ? 0 : slid + dt; if (points < mark) mark = points;   // a slide lost in a crash
      if (left <= 0) { left = 0; return false; } const s = Math.ceil(left); if (s <= 5 && s !== beep) game.sound()?.count(false); beep = s;
      if (speed < SLOW) {
        if (full > 0) { const o = orders.find(q => hypot(q.x - c.x, q.z - c.z) < NEAR); if (o) deliver(o, points); }
        if (hypot(HOME.x - c.x, HOME.z - c.z) < NEAR && (wantsHome() || full < .7)) { if (!orders.length) { orders = fresh(); game.note(`Three cups for ${orders.map(o => o.name).join(', ')}`, 3500); } else game.note('Cups filled up', 2000); full = 1; game.sound()?.lap(false); place(); }
      }
      choose(c); tell(c, speed); turn += dt; blink(); for (const m of [...marks, homeMark]) { m.cup.rotation.y = turn * 1.4; m.cup.position.y = 2.6 + sin(turn * 2) * .2; } load.rotation.set(-c.ax * .008, 0, max(-.25, min(.25, c.ay * .018))); return true;
    },
    dots() { return on ? [...(full > 0 ? orders.map(o => dot(o, '#5dffa6')) : []), ...(wantsHome() || full < .7 ? [dot(HOME, '#ff9a5c')] : [])] : []; },
  };
}
