// The derby itself, on any map: cardboard boxes to smash and three rivals that want to ram you. The arena is in derby.js, the other maps in derby-tracks.js.
import * as THREE from 'three';
import { SOIL } from './finish.js';
import { clamp } from './maths.js';
import { paint as picture, BLACK } from './brand.js';
import { createDamage } from './damage.js';
import { createBoxes } from './derby-boxes.js';

const HEALTH = 100, NAMES = ['Red', 'Blue', 'Yellow'], DOTS = ['#ff5a4a', '#4fb4ff', '#ffd54a'], wrapped = a => Math.atan2(Math.sin(a), Math.cos(a));
const garage = [{}, {}, {}];                           // the rivals' cars, built once and taken along from map to map
// env: { hide, cars, look(), sound(), smoke, chips, flow, held(), online() }
// field: what a map tells about itself. outside(x, z): metres into something solid, below zero in the open. ground(x, z): height. posts: where the rivals start, [x, z, heading].
// layout: the boxes. far: see derby-boxes.js. mu: grip. top: their highest speed. aim(b, t, now): where to steer for, or null for straight at it. again(b, me): a place to come back to, or null. lost: metres after which a rival gives up and comes back near the player.
export function createFight(group, env, field) {
  let me = { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0 }, clock = 0; const { outside, ground, posts, mu: MU = 7.2 } = field;
  const boxes = createBoxes(group, { layout: field.layout, ground, far: field.far, sound: (v, x, z, soft) => env.sound()?.box(v * clamp(1.15 - Math.hypot(x - me.x, z - me.z) / 60), soft, clamp(((x - me.x) * Math.cos(me.h) - (z - me.z) * Math.sin(me.h)) / -14, -.7, .7)), dust: (...a) => env.smoke.dust(...a) }); boxes.outside = outside;
  const bots = garage.map((models, i) => ({ i, id: `bot${i}`, models, wheel: 0 }));
  function dress(b, id) {
    for (const m of Object.values(b.models)) m.car.visible = false; b.kind = id; if (b.models[id]) group.add(b.models[id].car);
    if (!b.models[id]) { const m = b.models[id] = env.cars[id].build(), all = new Set(); m.y = m.body.position.y; m.car.traverse(q => { if (q.isMesh && q.material.isMeshStandardMaterial) all.add(q.material); }); m.shiny = [...all]; m.damage = createDamage(m, env.cars[id].size);
      const t = picture(256, 256, (g, w, h) => { g.fillStyle = DOTS[b.i]; g.beginPath(); g.arc(w / 2, h / 2, 122, 0, 7); g.fill(); g.fillStyle = BLACK; g.font = 'italic 800 190px Saira, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.i + 1, w / 2 - 6, h / 2 + 12); }), top = (m.car.updateMatrixWorld(true), new THREE.Raycaster(new THREE.Vector3(0, 5, -.35), new THREE.Vector3(0, -1, 0)).intersectObject(m.body, true)[0]?.point.y ?? env.cars[id].box[1] - .1);      // a number board on the roof tells them apart
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .03, 28), [new THREE.MeshStandardMaterial({ color: DOTS[b.i] }), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 }), new THREE.MeshStandardMaterial({ color: 0x111111 })]); s.position.set(0, top - m.y + .012, -.35); s.rotation.y = Math.PI / 2; m.body.add(s);
      group.add(m.car); env.hide.push(m.car); }
    b.model = b.models[id];
  }
  function spawn(b, [x, z, h] = posts[b.i]) { Object.assign(b, { x, z, h, y: ground(x, z), pitch: 0, roll: 0, plan: null, later: 0, vx: 0, vz: 0, r: 0, u: 0, v: 0, steer: 0, gas: 0, spun: 0, hp: HEALTH, out: 0, calm: 0, stuck: 0, backing: 0, side: 1, mood: 1 + Math.random() * 2, slip: 0, fume: 0, target: null, ...env.cars[b.kind].size }); if (b.model.damage.count) b.model.damage.repair(); b.model.car.visible = true; }
  // The rivals drive the cars you don't.
  function cast(mine) { const ids = ['e36', 'buzz', 't2', 'tourneo', 'e46'].filter(id => id !== mine).slice(0, 3); bots.forEach((b, i) => { dress(b, ids[i]); spawn(b); }); }

  function hurt(b, x, z, nx, nz, v, mine) {              // (nx, nz) points into the car
    if (v < 2.2) return; const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z; b.model.damage.hit(dx * c - dz * s, .56, dx * s + dz * c, nx * c - nz * s, nx * s + nz * c, v); if (v > 5) b.model.pop?.(); env.chips.burst(x, b.y + .55, z, nx * 2, nz * 2, Math.min(9, Math.round(v))); for (let i = 0; i < Math.min(14, v * 1.3); i++) env.smoke.grit(x, b.y + .5, z, nx * 2, nz * 2);
    if (b.out) return; b.hp -= (v - 2) * (mine ? 5.2 : 1.6); if (mine) env.flow.ram(v);
    if (b.hp <= 0) { b.out = 9; env.sound()?.cheer(.9); if (mine) env.flow.wreck(`${NAMES[b.i]} is out`); }
  }
  function push(b, x, z, dx, dz) { b.vx += dx; b.vz += dz; b.r = clamp(b.r + ((z - b.z) * dx - (x - b.x) * dz) * .62, -4.5, 4.5); b.spun = Math.min(1.2, b.spun + Math.hypot(dx, dz) * .10); }

  function think(b, dt) {
    if (b.out || env.held()) { b.gas = 0; b.steer *= .9; return; } const s = Math.sin(b.h), c = Math.cos(b.h);
    if ((b.mood -= dt) < 0 || !b.target) { b.mood = 3 + Math.random() * 3; const hunting = bots.filter(o => o !== b && o.target === 'you' && !o.out).length; b.target = hunting < (Math.random() < .3 ? 2 : 1) && Math.random() < .7 ? 'you' : Math.random() < .5 ? bots[(b.i + 1 + (Math.random() * 2 | 0)) % 3] : 'boxes'; if (b.target === 'boxes') { const left = boxes.all.filter(q => q.state !== 2 && q.y - q.home.g < 1 && Math.hypot(q.x - b.x, q.z - b.z) < 90), q = left[Math.random() * left.length | 0]; b.spot = q ? { x: q.x, z: q.z, vx: 0, vz: 0 } : null; } }
    const t = b.target === 'you' ? me : b.target === 'boxes' ? b.spot ?? me : b.target.out ? me : b.target, dist = Math.hypot(t.x - b.x, t.z - b.z), lead = clamp(dist / 16, 0, 1.1); let tx = t.x + t.vx * lead, tz = t.z + t.vz * lead; if (b.target === 'boxes' && dist < 3) b.target = null;
    // A route round corners, or along the road; worked out a few times a second.
    if ((b.later -= dt) <= 0) { b.later = .25 + Math.random() * .15; b.plan = field.aim(b, { x: tx, z: tz }, dist); } if (b.plan) [tx, tz] = b.plan;
    else if (field.wide && outside(b.x + s * 8, b.z + c * 8) > -2.5 && dist > 7) { tx = b.x * .3; tz = b.z * .3; }
    const e = wrapped(Math.atan2(tx - b.x, tz - b.z) - b.h);
    if (b.backing > 0) { b.backing -= dt; b.gas = -1; b.steer = clamp(-e * 1.5, -1, 1); if (outside(b.x - s * 4, b.z - c * 4) > -.6) b.backing = 0; return; }
    b.steer = clamp(e * 2.2, -1, 1); b.gas = Math.abs(e) > 1.9 && b.u > 5 ? .1 : 1; if (field.top || b.plan) { const bend = Math.max(.02, Math.abs(Math.sin(e))), way = Math.max(6, Math.hypot(tx - b.x, tz - b.z)), safe = Math.min(Math.sqrt(MU * way / (2 * bend)), field.top ? 99 : 5.5 + way * .55); if (b.u > safe) b.gas = b.u > safe * 1.25 ? -1 : 0; } b.stuck = Math.abs(b.u) < 1 ? b.stuck + dt : 0; if (b.stuck > .7) { b.stuck = 0; b.backing = .9 + Math.random() * .8; }
  }
  function drive(b, dt) {
    const s = Math.sin(b.h), c = Math.cos(b.h); let u = b.vx * s + b.vz * c, v = b.vx * c - b.vz * s; b.spun = Math.max(0, b.spun - dt); b.calm = Math.max(0, b.calm - dt); const hold = 1 - .7 * clamp(b.spun), fast = field.top ? clamp(Math.hypot(me.vx, me.vz) + 5, 15.5, field.top) : 15.5, top = b.gas < 0 && b.u < 1 ? 7 : fast;
    if (b.gas) u += b.gas * (field.top ? 8 : 6.4) * (.55 + .45 * clamp(b.hp / HEALTH)) * clamp(1 - Math.abs(u) / top * (Math.sign(u) === Math.sign(b.gas) ? 1 : 0)) * dt * (1 + (Math.sign(u) !== Math.sign(b.gas) ? .6 : 0)); u *= Math.exp(-(b.out ? 2.2 : .10) * dt); const stop = Math.min(Math.abs(v), MU * hold * dt); b.slip = Math.abs(v); v -= Math.sign(v) * stop;
    const want = clamp(u * Math.tan(b.steer * .52) / 2.55, -1, 1) * Math.min(Math.abs(u * Math.tan(b.steer * .52) / 2.55), MU / Math.max(2, Math.abs(u))) || 0, goal = Math.sign(u * b.steer) * Math.min(Math.abs(u * Math.tan(b.steer * .52) / 2.55), MU / Math.max(2, Math.abs(u))); b.r += ((want === 0 && !b.steer ? 0 : goal) - b.r) * Math.min(1, dt * (b.out ? 2.5 : 6 * hold)); b.u = u; b.v = v;
    b.vx = s * u + c * v; b.vz = c * u - s * v; b.x += b.vx * dt; b.z += b.vz * dt; b.h += b.r * dt;
    // Against the wall: the corner that is in deepest.
    let most = 0, hit = null; const S = Math.sin(b.h), C = Math.cos(b.h); for (const l of [-b.half, b.half]) for (const f of [b.front, 0, b.back]) { const x = b.x + f * S + l * C, z = b.z + f * C - l * S, d = outside(x, z); if (d > most) { most = d; hit = [x, z]; } }
    const y = ground(b.x, b.z); b.y = Math.max(y, b.y - 7 * dt);
    if (hit) { const [x, z] = hit, gx = outside(x + .3, z) - outside(x - .3, z), gz = outside(x, z + .3) - outside(x, z - .3), g = Math.hypot(gx, gz) || 1, nx = -gx / g, nz = -gz / g; { const m = Math.min(most, .4); b.x += nx * m; b.z += nz * m; } const into = -(b.vx * nx + b.vz * nz); if (into > 0) { b.vx += nx * into * 1.25; b.vz += nz * into * 1.25; b.r *= .7; if (into > 4) { hurt(b, x, z, nx, nz, into * .7, false); loud(into, x, z, 'wall'); } } }
  }
  const loud = (v, x, z, on) => env.sound()?.hit(clamp(v / 15) * clamp(1.1 - Math.hypot(x - me.x, z - me.z) / 55), on);
  function clash(a, b) {                                 // two rivals: three circles along each car
    if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6 || Math.abs(a.y - b.y) > 1.5) return; let most = 0, hit = null; const rows = o => [o.front - o.half, (o.front + o.back) / 2, o.back + o.half].map(f => [o.x + f * Math.sin(o.h), o.z + f * Math.cos(o.h)]);
    for (const [ax, az] of rows(a)) for (const [bx, bz] of rows(b)) { const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 1e-3, deep = a.half + b.half - d; if (deep > most) { most = deep; hit = [ax - dx / d * a.half, az - dz / d * a.half, dx / d, dz / d]; } } if (!hit) return;
    const [x, z, nx, nz] = hit; a.x += nx * most / 2; a.z += nz * most / 2; b.x -= nx * most / 2; b.z -= nz * most / 2; const into = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz); if (into <= 0) return; const j = into * .62; push(a, x, z, nx * j, nz * j); push(b, x, z, -nx * j, -nz * j); if (into > 3) { hurt(a, x, z, nx, nz, into, false); hurt(b, x, z, -nx, -nz, into, false); loud(into, x, z, 'car'); for (const q of [a, b]) if (!q.out && Math.random() < .5) q.backing = .8; }
  }
  const busy = () => !env.online();                      // with friends in the arena the rivals stay away
  return {
    boxes, bots, cast, solid: outside,
    // Something blew up at (x, z): boxes burst, rivals are thrown away from it. Gives back how many boxes went.
    blast(x, z, reach, mine) { if (busy()) for (const b of bots) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; if (d > reach) continue; const v = 3 + 9 * (1 - d / reach); push(b, b.x - dx / d * 1.6, b.z - dz / d * 1.6, dx / d * v, dz / d * v); hurt(b, b.x - dx / d * 1.6, b.z - dz / d * 1.6, dx / d, dz / d, v, mine); } return boxes.blast(x, z, reach * .8); }, hidden(on) { for (const b of bots) if (b.model) b.model.car.visible = !on; group.visible = !on; },
    reset(mine, at) { if (at) me = { ...me, x: at.x, z: at.z, h: at.h, vx: 0, vz: 0 }; boxes.reset(); cast(mine); clock = 0; },
    // Outlines of the rivals for the player's own bumps, and the other half of such a bump.
    solids: () => busy() ? bots.map(b => ({ id: b.id, bot: b, shaken: b.calm > 0, x: b.x, y: b.y, z: b.z, h: b.h, vx: b.vx, vz: b.vz, half: b.half, front: b.front, back: b.back })) : [],
    // A bump counts for points only when you drove into them.
    shove(id, [x, z, dx, dz]) { const b = bots.find(q => q.id === id), v = Math.hypot(dx, dz); if (!b || v < .01) return; b.calm = .22; push(b, x, z, dx, dz); hurt(b, x, z, dx / v, dz / v, v * 1.9, (me.vx * dx + me.vz * dz) / v > 2); if (b.target === 'you' && !b.out) b.backing = .7 + Math.random() * .7; else if (!b.out && Math.random() < .5) b.target = 'you'; },
    // Every 1/120 s. Gives back the share of the player's speed that the boxes took.
    step(dt, car, size, y = 0) {
      clock += dt; const s = Math.sin(car.h), c = Math.cos(car.h); me = { x: car.x, y, z: car.z, h: car.h, vx: s * car.u + c * car.v, vz: c * car.u - s * car.v }; const hit = boxes.meet({ ...me, r: car.r, half: size.half, front: size.front, back: size.back }); if (hit.n) env.flow.smash(hit.n);
      if (busy()) { for (const b of bots) { think(b, dt); drive(b, dt); const q = boxes.meet(b); b.vx *= 1 - q.took; b.vz *= 1 - q.took; } clash(bots[0], bots[1]); clash(bots[1], bots[2]); clash(bots[0], bots[2]);
        for (const b of bots) { if (b.out) { if ((b.out -= dt) > 0) continue; } else if (!field.lost || Math.hypot(b.x - me.x, b.z - me.z) < field.lost || env.held()) continue;
          const q = field.again(b, me); if (q && bots.every(o => o === b || Math.hypot(o.x - q[0], o.z - q[1]) > 6)) spawn(b, q); else if (b.out) b.out = .5; } }
      boxes.step(dt); if (boxes.refill(dt, me)) env.flow.fresh(); return hit.took;
    },
    dots: () => busy() ? bots.map(b => [b.x, b.z, b.out ? '#777' : DOTS[b.i]]) : [],
    boxDots: () => boxes.all.filter(b => b.state !== 2).map(b => [b.x, b.z]),
    update(dt) {
      boxes.draw(); const on = busy(), look = env.look();
      for (const b of bots) { const m = b.model; m.car.visible = on; if (!on) continue; { const S = Math.sin(b.h), C = Math.cos(b.h), g = (f, l) => ground(b.x + S * f + C * l, b.z + C * f - S * l), k = Math.min(1, dt * 14); b.pitch += (Math.atan((g(-1.4, 0) - g(1.4, 0)) / 2.8) - b.pitch) * k; b.roll += (Math.atan((g(0, .7) - g(0, -.7)) / 1.4) - b.roll) * k; } m.car.position.set(b.x, b.y, b.z); m.car.rotation.set(b.pitch, b.h, b.roll, 'YXZ'); m.update?.(dt); m.body.rotation.z += (clamp(-b.v * .02 + b.r * b.u * .004, -.07, .07) - m.body.rotation.z) * Math.min(1, dt * 8); m.body.rotation.x += (clamp(-b.gas * .02, -.03, .03) - m.body.rotation.x) * Math.min(1, dt * 6);
        b.wheel += b.u / env.cars[b.kind].wheel * dt; m.wheels.forEach((w, i) => { w.spin.rotation.x = b.wheel; if (i < 2) w.pivot.rotation.y = b.steer * .5; }); m.helm.rotation.z = -b.steer * 1.6; m.glow.value += ((b.gas < 0 && b.u > 1 ? 1 : 0) - m.glow.value) * Math.min(1, dt * 20); m.finish.update(dt, { brake: b.gas < 0 && b.u > 1 ? 1 : 0, speed: Math.abs(b.u), soil: (field.soil ?? .02) * Math.min(1, Math.abs(b.u) / 18), tint: SOIL[field.tint ?? 'dust'] });
        if (look) for (const q of m.shiny) if (q.envMap !== look) { q.envMap = look; q.needsUpdate = true; }
        if (!(dt > 0)) continue; const s = Math.sin(b.h), c = Math.cos(b.h); b.fume += (b.out ? 26 : b.hp < 45 ? 9 : 0) * dt; while (b.fume > 1) { b.fume--; env.smoke.puff(b.x + s * 1.5 + (Math.random() - .5) * .6, b.y + .95, b.z + c * 1.5 + (Math.random() - .5) * .6, b.vx * .4, b.vz * .4, b.out ? .30 : .14); }
        if (Math.random() < (field.dusty === false ? 0 : 1) * (Math.abs(b.u) + b.slip * 2) * dt * 1.3) env.smoke.dust(b.x - s * 1.4 + (Math.random() - .5) * 1.4, b.y + .15, b.z - c * 1.4 + (Math.random() - .5) * 1.4, b.vx * .35, .8, b.vz * .35, .10 + Math.min(.14, b.slip * .02)); }
      if (field.dusty === false) for (const b of bots) if (on && dt > 0 && b.slip > 3 && Math.random() < b.slip * dt * 3) { const s = Math.sin(b.h), c = Math.cos(b.h); env.smoke.puff(b.x - s * 1.4 + c * (Math.random() < .5 ? .7 : -.7), b.y + .16, b.z - c * 1.4, b.vx * .3, b.vz * .3, Math.min(.34, .08 + b.slip * .025)); }
    },
  };
}

// Finds a way round walls. `nodes` are places in the open; two of them are joined when nothing stands between them.
export function wayfinder(nodes, outside, room = 1.35) {
  const free = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .9); for (let i = 1; i < n; i++) { const t = i / n; if (outside(ax + (bx - ax) * t, az + (bz - az) * t) > -room) return false; } return true; };
  const N = nodes.length, D = nodes.map((a, i) => nodes.map((b, j) => i === j ? 0 : free(...a, ...b) ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity)); for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) D[i][j] = Math.min(D[i][j], D[i][k] + D[k][j]);
  // The next place to steer for on the way from `a` to `b`, or null when the way is clear or there is none.
  return (a, b) => {
    if (free(a.x, a.z, b.x, b.z)) return null; const near = (p, most) => nodes.map((q, i) => [i, Math.hypot(q[0] - p.x, q[1] - p.z)]).sort((u, v) => u[1] - v[1]).slice(0, most), ends = near(b, 7).filter(([i]) => free(...nodes[i], b.x, b.z)), last = ends.length ? ends : near(b, 1); let best = Infinity, to = null;
    for (const [i, d] of near(a, 9)) { if (d < 3) continue; const rest = Math.min(...last.map(([j, e]) => D[i][j] + e)); if (d + rest < best && free(a.x, a.z, ...nodes[i])) { best = d + rest; to = nodes[i]; } } return to;
  };
}
