// The cardboard boxes of the derby arena. A box that is hit hard bursts into flaps and coffee beans, a softer push only moves it,
// and boxes that lose what they stand on fall. Everything is drawn in a few instanced meshes.
import * as THREE from 'three';
import { logoStack, logoLine, paint } from './brand.js';
import { clamp, rnd } from './maths.js';

const G = 9.8, STILL = 0, MOVING = 1, GONE = 2, SIDES = 460, BEANS = 700, REST = .005;
const INK = '#2a1b10', KRAFT = [186, 140, 90];

// Brown board: fine fibres and the faint stripes of the waves inside.
function board(g, w, h, seed, dark = 1) {
  const R = rnd(seed); g.fillStyle = `rgb(${KRAFT.map(v => v * dark | 0)})`; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 5) { g.fillStyle = `rgba(70,40,15,${.03 + .05 * R()})`; g.fillRect(x, 0, 2, h); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = R() < .5 ? `rgba(60,34,12,${R() * .16})` : `rgba(255,226,180,${R() * .13})`; g.fillRect(R() * w, R() * h, 1 + R() * 7, 1); }
  const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(50,26,8,.20)'); e.addColorStop(.07, 'rgba(50,26,8,0)'); e.addColorStop(.9, 'rgba(50,26,8,0)'); e.addColorStop(1, 'rgba(40,20,6,.34)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
}
const tape = (g, x, y, w, h) => { g.fillStyle = 'rgba(214,178,122,.62)'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,240,205,.35)'; g.fillRect(x, y, w, 2); g.fillRect(x, y + h * .4, w, 2); };
const small = (g, text, x, y, size) => { g.fillStyle = INK; g.font = `700 ${size}px Saira, "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
const front = () => paint(512, 512, (g, w, h) => { board(g, w, h, 11); tape(g, w * .44, 0, w * .12, 54); logoStack(g, w / 2, h * .46, h * .62, INK, INK); small(g, 'COFFEE BEANS   12 × 1 KG', w / 2, h * .90, 30); });
const side = () => paint(512, 512, (g, w, h) => { board(g, w, h, 23, .96); tape(g, w * .44, 0, w * .12, 54); logoLine(g, w / 2, h * .32, h * .14, '#a8421f', INK); g.strokeStyle = g.fillStyle = INK; g.lineWidth = 9;
  for (const x of [w * .30, w * .44]) { g.beginPath(); g.moveTo(x, h * .82); g.lineTo(x, h * .60); g.stroke(); g.beginPath(); g.moveTo(x - 24, h * .64); g.lineTo(x, h * .55); g.lineTo(x + 24, h * .64); g.fill(); } g.fillRect(w * .25, h * .85, w * .24, 8); small(g, 'THIS WAY UP', w * .72, h * .64, 34); small(g, 'ROASTED IN RIGA', w * .72, h * .74, 26); });
const lid = () => paint(512, 512, (g, w, h) => { board(g, w, h, 37, 1.03); g.fillStyle = 'rgba(40,22,8,.75)'; g.fillRect(0, h / 2 - 2, w, 4); tape(g, 0, h * .43, w, h * .14); });
// A torn-off side: the edge is ragged, the back is plain.
const torn = printed => paint(256, 256, (g, w, h) => { board(g, w, h, printed ? 51 : 63, printed ? 1 : .86); if (printed) logoStack(g, w / 2, h * .48, h * .66, INK, INK);
  const R = rnd(printed ? 5 : 5); g.globalCompositeOperation = 'destination-out'; for (const k of [0, 1, 2, 3]) { g.save(); g.translate(w / 2, h / 2); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(-w, -h); for (let x = -w / 2; x <= w / 2; x += 9) g.lineTo(x, -h / 2 + 3 + R() * (k % 2 ? 26 : 9)); g.lineTo(w, -h); g.fill(); g.restore(); } });

// Puts boxes in shapes. Each shape stands at (x, z) on its own ground; `put` adds one box.
export function stacker(seed = 77, ground = () => 0) {
  const list = [], R = rnd(seed), S = .86, put = (x, z, y, g = ground(x, z), s = S) => list.push({ x: x + (R() - .5) * .05, z: z + (R() - .5) * .05, y: g + y + s / 2, g, s, yaw: (R() - .5) * .10 });
  const wall = (x, z, turn, n, high) => { const c = Math.cos(turn), s = Math.sin(turn), g = ground(x, z); for (let l = 0; l < high; l++) for (let i = 0; i < n - l; i++) { const d = (i - (n - 1 - l) / 2) * (S + .03); put(x + d * c, z - d * s, l * S, g); list.at(-1).yaw += turn; } };
  const pyramid = (x, z, n) => { const g = ground(x, z); for (let l = 0; l < n; l++) for (let i = 0; i < n - l; i++) for (let j = 0; j < n - l; j++) put(x + (i - (n - 1 - l) / 2) * (S + .02), z + (j - (n - 1 - l) / 2) * (S + .02), l * S, g); };
  const tower = (x, z, high) => { const g = ground(x, z); for (let l = 0; l < high; l++) for (const a of [-.5, .5]) for (const b of [-.5, .5]) put(x + a * (S + .02), z + b * (S + .02), l * S, g); };
  return { list, wall, pyramid, tower };
}
let looks = null;                                      // the pictures are painted once and shared by all maps

// `far`: boxes that are gone come back by themselves once the player is that many metres away; without it new ones drop from above when few are left.
export function createBoxes(group, { sound, dust, layout, ground = () => 0, far = 0 }) {
  const all = layout.map(h => ({ home: h, q: new THREE.Quaternion(), w: new THREE.Vector3(), state: STILL, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wait: 0 }));
  const mat = map => new THREE.MeshStandardMaterial({ map, roughness: .88 }), flat = map => new THREE.MeshStandardMaterial({ map, roughness: .9, alphaTest: .5, side: THREE.DoubleSide }); looks ??= { F: mat(front()), D: mat(side()), T: mat(lid()), A: flat(torn(true)), B: flat(torn(false)) }; const { F, D, T } = looks;
  const cube = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [D, D, T, T, F, F], all.length);
  const sheet = new THREE.PlaneGeometry(1, 1, 3, 1); { const p = sheet.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .10 * (1 - (p.getX(i) * 2) ** 2)); sheet.computeVertexNormals(); }      // a flap is a little bent
  const A = new THREE.InstancedMesh(sheet, looks.A, SIDES / 2), B = new THREE.InstancedMesh(sheet, looks.B, SIDES / 2);
  const bean = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5).scale(.021, .013, .015), new THREE.MeshStandardMaterial({ color: 0x3a1c0c, roughness: .38 }), BEANS);
  for (const m of [cube, A, B, bean]) { m.castShadow = m !== bean; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
  const flaps = [], beans = []; let nextFlap = 0, nextBean = 0, dirty = true;
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), K = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), nil = new THREE.Matrix4().makeScale(0, 0, 0), r = (s = 1) => (Math.random() - .5) * 2 * s;
  const near = (a, b) => Math.abs(a.x - b.x) < (a.home.s + b.home.s) * .46 && Math.abs(a.z - b.z) < (a.home.s + b.home.s) * .46;

  function reset(b, high = 0) { const h = b.home; Object.assign(b, { x: h.x, y: h.y + high, z: h.z, vx: 0, vy: 0, vz: 0, state: high ? MOVING : STILL, wait: 0, fresh: high > 0 }); b.w.set(0, 0, 0); b.q.setFromAxisAngle(UP, h.yaw); dirty = true; }
  // Whatever stood on a box that is gone or moved has to look for a new place.
  function loosen(b) { for (const o of all) if (o.state === STILL && o !== b && o.y > b.y + .2 && o.y - b.y < (o.home.s + b.home.s) * .5 + .12 && near(o, b)) { o.state = MOVING; o.w.set(r(.5), 0, r(.5)); loosen(o); } }
  function wake(b, vx, vy, vz, turn) { if (b.state === GONE) return; const was = b.state; b.state = MOVING; b.fresh = false; b.vx = vx; b.vy = vy; b.vz = vz; b.w.set(r(turn), r(turn), r(turn)); if (was === STILL) loosen(b); }
  function burst(b, vx, vz, v) {
    const s = b.home.s, k = clamp(v / 16, .35, 1); b.state = GONE; b.since = 0; dirty = true; loosen(b); const g = ground(b.x, b.z); sound(clamp(v / 15, .25, 1), b.x, b.z);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + r(.5), out = 1.5 + 3.4 * k * Math.random(), f = flaps[nextFlap] ??= { q: new THREE.Quaternion(), w: new THREE.Vector3() }; f.slot = nextFlap; nextFlap = (nextFlap + 1) % SIDES;
      Object.assign(f, { x: b.x + Math.cos(a) * s * .35, y: b.y + r(s * .35), z: b.z + Math.sin(a) * s * .35, vx: vx * (.45 + .5 * Math.random()) + Math.cos(a) * out, vy: 1.6 + Math.random() * 4.2 * k, vz: vz * (.45 + .5 * Math.random()) + Math.sin(a) * out, sx: s * (.55 + .45 * Math.random()), sy: s * (.5 + .5 * Math.random()), life: 13 + Math.random() * 5, down: false, g }); f.w.set(r(11), r(8), r(11)); f.q.setFromEuler(E.set(r(3), r(3), r(3))); }
    for (let i = 0; i < 13; i++) { const f = beans[nextBean] ??= {}; f.slot = nextBean; nextBean = (nextBean + 1) % BEANS; Object.assign(f, { x: b.x + r(.3), y: b.y + r(.3), z: b.z + r(.3), vx: vx * (.3 + .6 * Math.random()) + r(3), vy: 1 + Math.random() * 4, vz: vz * (.3 + .6 * Math.random()) + r(3), a: r(3), b: r(3), life: 5 + Math.random() * 3, g }); }
    for (let i = 0; i < 3; i++) dust(b.x + r(.4), b.y, b.z + r(.4), vx * .3, .8, vz * .3, .09 + .08 * k);
  }

  // A car against the boxes. `c`: x, z, h, vx, vz, r and the size of its outline. Gives back how much of its speed the boxes took and how many burst.
  function meet(c) {
    const s = Math.sin(c.h), k = Math.cos(c.h); let took = 0, n = 0; if (Math.abs(c.vx) + Math.abs(c.vz) + Math.abs(c.r) < .15) c.slow = true; else c.slow = false;
    for (const b of all) {
      if (b.state === GONE) continue; const dx = b.x - c.x, dz = b.z - c.z; if (dx * dx + dz * dz > 12) continue; const up = b.y - (c.y ?? 0); if (up - b.home.s / 2 > 1.32 || up < -1) continue;
      const l = dx * k - dz * s, f = dx * s + dz * k, e = b.home.s * .5, cl = clamp(l, -c.half, c.half), cf = clamp(f, c.back, c.front), ox = l - cl, of = f - cf, d = Math.hypot(ox, of); if (d > e) continue;
      // The way out: along the shortest line from the car, or through its nearest side when the middle of the box is inside.
      let nl = ox / (d || 1), nf = of / (d || 1), deep = e - d; if (d < 1e-3) { const a = c.half - Math.abs(l), q = Math.min(c.front - f, f - c.back); if (a < q) { nl = Math.sign(l) || 1; nf = 0; deep = a + e; } else { nl = 0; nf = f > (c.front + c.back) / 2 ? 1 : -1; deep = q + e; } }
      const nx = nf * s + nl * k, nz = nf * k - nl * s, px = c.vx + c.r * dz, pz = c.vz - c.r * dx, v = (px - b.vx) * nx + (pz - b.vz) * nz;
      if (v > 4.2 && !(up > 1.05 && Math.random() < .5)) { burst(b, px, pz, v); n++; took += .011 * b.home.s; continue; }
      b.x += nx * deep; b.z += nz * deep; dirty = true; if (v > 0) { const lift = v > 3 ? .16 * v : .3; wake(b, px * .75 + nx * v * .5, up > 1.05 && v > 3 ? 1.5 + v * .22 : lift, pz * .75 + nz * v * .5, Math.min(6, v * .55)); took += .004; } else if (b.state === STILL) wake(b, 0, 0, 0, 0);
    }
    return { took: Math.min(.12, took), n };
  }

  function step(dt) {
    for (const b of all) {
      if (b.state !== MOVING) continue; dirty = true; const s = b.home.s; if (b.wait > 0) { b.wait -= dt; continue; }
      b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const w = b.w.length(); if (w > .01) b.q.premultiply(Q.setFromAxisAngle(P.copy(b.w).divideScalar(w), w * dt)).normalize();
      if (outside(b.x, b.z) > -s * .5) { const gx = outside(b.x + .3, b.z) - outside(b.x - .3, b.z), gz = outside(b.x, b.z + .3) - outside(b.x, b.z - .3), g = Math.hypot(gx, gz) || 1, o = outside(b.x, b.z) + s * .5, v = (b.vx * gx + b.vz * gz) / g; b.x -= gx / g * o; b.z -= gz / g * o; if (v > 0) { b.vx -= 1.4 * v * gx / g; b.vz -= 1.4 * v * gz / g; } }
      const land = ground(b.x, b.z); let floor = land; for (const o of all) { if (o === b || o.state === GONE) continue; const dy = b.y - o.y, reach = (s + o.home.s) / 2;
        if (!near(b, o)) continue; if (o.state === STILL && dy > reach * .55) { floor = Math.max(floor, o.y + o.home.s / 2); continue; }
        if (Math.abs(dy) < reach * .9) { const rx = b.vx - o.vx, rz = b.vz - o.vz, v = Math.hypot(rx, rz); if (v > 1.6 && rx * (o.x - b.x) + rz * (o.z - b.z) > 0) { wake(o, o.vx + rx * .55, 1 + v * .10, o.vz + rz * .55, Math.min(4, v * .4)); b.vx -= rx * .6; b.vz -= rz * .6; } } }
      if (b.y - s / 2 <= floor) {
        const v = -b.vy; b.y = floor + s / 2; if (!b.fresh && Math.hypot(v, b.vx * .6, b.vz * .6) > 9.5) { burst(b, b.vx, b.vz, 7); continue; }
        b.vy = v > 1.6 ? v * .22 : 0; if (v > 2.2) sound(.10 + v * .012, b.x, b.z, true); const rub = Math.exp(-(floor > land ? 5 : 3.4) * dt); b.vx *= rub; b.vz *= rub; b.w.multiplyScalar(Math.exp(-7 * dt));
        // It comes to rest on one of its sides.
        P.copy(UP).applyQuaternion(Q.copy(b.q).invert()); const ax = Math.abs(P.x), ay = Math.abs(P.y), az = Math.abs(P.z); if (ax > ay && ax > az) P.set(Math.sign(P.x), 0, 0); else if (ay > az) P.set(0, Math.sign(P.y), 0); else P.set(0, 0, Math.sign(P.z));
        P.applyQuaternion(b.q); Q.setFromUnitVectors(P, UP); const off = 2 * Math.acos(Math.min(1, Math.abs(Q.w))); b.q.premultiply(Q.slerp(I, Math.exp(-11 * dt))).normalize();
        if (b.vy === 0 && Math.hypot(b.vx, b.vz) < .12 && off < .02) { b.state = STILL; b.fresh = false; b.vx = b.vz = 0; }
      }
    }
    for (const f of flaps) { if (f.life <= 0) continue; f.life -= dt; if (f.down) continue; const air = Math.exp(-1.5 * dt); f.vx *= air; f.vz *= air; f.vy = (f.vy - G * .62 * dt) * Math.exp(-(f.vy < 0 ? 1.7 : .5) * dt); f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const w = f.w.length(); if (w > .01) f.q.premultiply(Q.setFromAxisAngle(P.copy(f.w).divideScalar(w), w * dt)).normalize();
      if (f.y < f.g + .05 && f.vy < 0) { f.y = f.g + .02 + REST * (f.slot % 7); const rub = Math.exp(-6 * dt); f.vx *= rub; f.vz *= rub; f.vy = 0; f.w.multiplyScalar(Math.exp(-9 * dt)); P.set(0, 0, 1).applyQuaternion(f.q); if (P.y < 0) P.negate(); Q.setFromUnitVectors(P, UP); f.q.premultiply(Q.slerp(I, Math.exp(-14 * dt))).normalize(); if (P.y > .9995 && Math.hypot(f.vx, f.vz) < .15) f.down = true; } }
    for (const f of beans) { if (f.life <= 0) continue; f.life -= dt; if (f.y <= f.g + .012 && f.vy === 0) continue; f.vy -= G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.vx * 5 * dt; if (f.y < f.g + .012) { f.y = f.g + .012; f.vy = f.vy < -1 ? -f.vy * .32 : 0; f.vx *= .55; f.vz *= .55; } }
  }
  const I = new THREE.Quaternion(); let outside = () => -99, waiting = 0;
  return {
    set outside(f) { outside = f; },
    blast(x, z, reach) { let n = 0; for (const b of all) { if (b.state === GONE) continue; const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1; if (d > reach) continue; const v = 16 * (1 - d / reach) + 3; if (d < reach * .55) { burst(b, dx / d * v, dz / d * v, v); n++; } else wake(b, dx / d * v * .8, 2 + v * .3, dz / d * v * .8, 5); } return n; }, meet, step, get all() { return all; },
    get left() { return all.reduce((n, b) => n + (b.state === GONE ? 0 : 1), 0); }, total: all.length,
    reset() { for (const b of all) reset(b); for (const f of [...flaps, ...beans]) f.life = 0; waiting = 0; },
    // When few are left, new ones come down from above, layer by layer. True when that starts.
    refill(dt, me) {
      if (far) { if ((waiting -= dt) > 0) return false; waiting = .5; for (const b of all) if (b.state === GONE && Math.hypot(b.home.x - me.x, b.home.z - me.z) > far && (b.since += .5) > 6) reset(b); return false; }
      const gone = all.filter(b => b.state === GONE); if (waiting > 0) { waiting -= dt; if (waiting <= 0) { for (const b of gone) { reset(b, 9 + (b.home.y - b.home.g) * 1.6); b.wait = Math.random() * .25; } } return false; } if (gone.length > all.length * .72) { waiting = 1.6; return true; } return false; },
    draw() {
      if (dirty) { all.forEach((b, i) => cube.setMatrixAt(i, b.state === GONE ? nil : M.compose(P.set(b.x, b.y, b.z), b.q, K.setScalar(b.home.s)))); cube.instanceMatrix.needsUpdate = true; dirty = false; }
      for (let i = 0; i < SIDES; i++) { const f = flaps[i], m = i % 2 ? B : A; m.setMatrixAt(i >> 1, !f || f.life <= 0 ? nil : M.compose(P.set(f.x, f.y, f.z), f.q, K.set(f.sx, f.sy, 1).multiplyScalar(clamp(f.life)))); } A.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < BEANS; i++) { const f = beans[i]; bean.setMatrixAt(i, !f || f.life <= 0 ? nil : M.compose(P.set(f.x, f.y, f.z), Q.setFromEuler(E.set(f.a, f.b, 0)), K.setScalar(clamp(f.life) * 1.5))); } bean.instanceMatrix.needsUpdate = true;
    },
    clearOf(x, z) { return all.every(b => b.state === GONE || Math.hypot(b.x - x, b.z - z) > 3.2); },
  };
}
