// The Rocket Bean roastery in the middle of the derby arena: the brick hall of the start screen, but with gates to drive through.
// Its front looks along +z. Inside stand the roaster, silos, sacks and stacks of boxes.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { wall, pane, gable } from './roastery.js';
import { logoStack, logoLine, paint as picture, COPPER, CREAM } from './brand.js';
import { surface, noiseTex } from './surfaces.js';

export const HALL = { x: -12.5, z: 3, w: 25, d: 32, wing: 9.4 };      // the left front corner of the hall in the arena, its size, and the width of the wing on its left
const { x: OX, z: OZ, w: W, d: D, wing: WING } = HALL, EAVES = 10.4, RIDGE = 16.6, PEAK = 13, T = .5, GH = 4.5;
// Gates as [from, to] along the wall: two in front, one at the back, one on the right.
const FRONT = [[3.6, 8.6], [16.6, 21.6]], BACK = [[10, 15.4]], RIGHT = [[-20.5, -15.5]], POSTS = [[8, -9], [17.6, -9], [8, -23], [17.6, -23]];
// The solid parts in the arena's own metres.
export const hallBoxes = (() => {
  const out = [], put = (x0, x1, z0, z1, on = 'wall') => out.push({ x0: OX + x0, x1: OX + x1, z0: OZ + z0, z1: OZ + z1, on }), row = (gates, from, to, f) => { let a = from; for (const [g0, g1] of gates) { f(a, g0); a = g1; } f(a, to); };
  row(FRONT, 0, W, (a, b) => put(a, b, -T, 0)); row(BACK, 0, W, (a, b) => put(a, b, -D, -D + T)); row(RIGHT, -D, 0, (a, b) => put(W - T, W, a, b)); put(0, T, -D, 0);
  put(-WING, 0, -28.5, -1.2);                          // the wing with the chimneys stays shut
  put(.9, 4.6, -18.4, -12.6, 'rail'); put(1, 3.4, -28.6, -22.4, 'rail'); put(20.6, 23.6, -28.8, -24.6); put(21.6, 23.9, -10.6, -4.4);      // roaster, silos, sacks, bar
  return out;
})();
export const hallPosts = POSTS.map(([x, z]) => ({ x: OX + x, z: OZ + z, r: .24, on: 'rail' }));
export const inHall = (x, z) => x > OX && x < OX + W && z > OZ - D && z < OZ;
// In the open round the hall, before and behind each gate, and inside; for the rivals to find their way.
export const hallNodes = [[-WING - 5, 6], [-WING - 5, -34], [W + 5, 6], [W + 5, -36], [6.1, 5], [6.1, -5], [19.1, 5], [19.1, -5], [12.7, -28], [12.7, -37], [20, -18], [30, -18], [12.7, -16], [12.7, 6], [12.7, -37]].map(([x, z]) => [OX + x, OZ + z]);

function floor() {
  return surface('derby-hall', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .55 }), `
    vec2 w = vW.xz; float flatUp = 1.; vec4 big = texture2D(noiseTex, w / 13.), sm1 = texture2D(noiseTex, w / 1.9), mid = texture2D(noiseTex, w / 5.1); vec2 slab = abs(fract(w / 5.) - .5) * 5.; float joint = smoothstep(.035, .012, 2.5 - max(slab.x, slab.y)), tyre = smoothstep(.62, .86, mid.g) * .5;
    diffuseColor.rgb *= vec3(.205, .195, .180) * (.72 + .5 * big.g) * (.85 + .3 * sm1.r) * (1. - .55 * joint) * (1. - tyre * .6);`, '', 'roughnessFactor = mix(.62, .34, big.r);', 'outgoingLight += lampLight(vW) * diffuseColor.rgb;');
}
// A flat wall with openings, seen from its front. The picture is laid over it by metres.
function sheet(outline, holes, w, h) {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p))); for (const [a, b, top, arch = 0] of holes) { const q = new THREE.Path(); q.moveTo(a, 0); q.lineTo(b, 0); q.lineTo(b, top - arch); if (arch) q.quadraticCurveTo((a + b) / 2, top + arch, a, top - arch); else q.lineTo(a, top); q.lineTo(a, 0); s.holes.push(q); }
  const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w, p.getY(i) / h); return g;
}

export function buildHall(parent, lamps) {
  const group = new THREE.Group(); group.position.set(OX, 0, OZ); parent.add(group); const solid = new Pile(), glow = new Pile();
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; }, lamp = (x, y, z) => lamps.push({ x: OX + x, y, z: OZ + z });
  const ochre = v => `hsl(${27 + v * 8},${27 + v * 12}%,${25 + v * 13}%)`, red = v => `hsl(${11 + v * 8},${36 + v * 12}%,${22 + v * 11}%)`, pale = v => `hsl(${32 + v * 8},${12 + v * 8}%,${44 + v * 12}%)`, dark = rgb(0x17191d), iron = rgb(0x24262b), stone = rgb(0x6d5440), brick = rgb(0x6f5238), copper = rgb(0xb5613f), steel = rgb(0x8d9298);
  const H = RIDGE + .6, SHINE = .95, house = [[0, 0], [W, 0], [W, EAVES], [PEAK, RIDGE], [0, EAVES]], lit = m => { m.emissiveIntensity = SHINE; return m; };

  // ---------- Walls ----------
  const piers = [.4, 2.9, 9.4, 15.8, 22.4, 24.6], uppers = [[1.0, 1.4, 2.6], [3.9, 2.0, 3.8], [6.6, 2.0, 4.6], [16.6, 2.0, 4.4], [19.4, 2.0, 3.5], [22.9, 1.2, 2.3]];
  const front = lit(wall(W, H, 74, ochre, ({ g, e, wash, pool }) => {
    for (const x of piers) { g.fillStyle = 'rgba(255,214,160,.10)'; g.fillRect(x - .4, 0, .8, gable(x) - .3); g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x + .4, 0, .1, gable(x) - .5); }
    for (let x = 0; x < W; x += .42) { const y = gable(x) - 1.25; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, .2, .42); g.fillStyle = 'rgba(255,214,160,.13)'; g.fillRect(x + .2, y - .1, .22, .5); }
    for (let x = 0; x < W; x += .3) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, 4.95, .15, .22); }
    wash(l => { const q = l.createLinearGradient(0, 5.45, 0, 8.2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.18, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); l.fillStyle = q; l.fillRect(.4, 5.45, W - .8, 2.8); for (const x of piers) pool(l, x, 5.6, .9, 5.2, .5); }, 1.1);
    wash(l => { for (const x of piers) { pool(l, x, 2.6, 1.0, 2.3, .95); pool(l, x, .6, 1.3, 1.1, .5); } }, 1.1); e.fillStyle = '#ffd9a0'; e.fillRect(.4, 5.42, W - .8, .07);
    for (const [x, w, h] of uppers) pane(g, e, x, 5.75, w, h, { light: .38 }); pane(g, e, 10.3, .75, 2.1, 3.6, { light: .8 }); pane(g, e, 12.9, .75, 2.1, 3.6, { light: .8 });
  }));
  const gateHoles = list => list.map(([a, b]) => [a, b, GH, .3]);
  add(sheet(house, gateHoles(FRONT), W, H), front);
  const plain = lit(wall(W, H, 40, ochre, ({ g, e, wash, pool }) => { wash(l => { for (let x = 1; x < W; x += 4.7) pool(l, x, 2.8, 1.2, 2.4, 1); }, 1); for (const x of [1.4, 5.4, 17.4, 21.4]) { pane(g, e, x, 1.0, 2, 3, { light: .6 }); pane(g, e, x, 5.7, 2, 2.6, { light: .35 }); } pane(g, e, 9.6, 6, 2.4, 4.6, { light: .4 }); pane(g, e, 13.2, 6, 2.4, 4.6, { light: .4 }); }));
  { const g = sheet(house.map(([x, y]) => [W - x, y]), gateHoles(BACK.map(([a, b]) => [W - b, W - a])), W, H), o = add(g, plain); o.rotation.y = Math.PI; o.position.set(W, 0, -D); }
  const long = lit(wall(D, EAVES, 44, ochre, ({ g, e, wash, pool }) => { wash(l => { for (let x = 1; x < D; x += 5) pool(l, x, 2.8, 1.2, 2.4, 1); }, 1); for (let x = 2.4; x < D - 3; x += 5) { if (Math.abs(x + 1 - 18) > 4) pane(g, e, x, 1, 2, 3, { light: .6 }); pane(g, e, x, 5.6, 2, 3, { light: .35 }); } }));
  { const o = add(sheet([[0, 0], [D, 0], [D, EAVES], [0, EAVES]], gateHoles(RIGHT.map(([a, b]) => [-b, -a])), D, EAVES), long); o.rotation.y = Math.PI / 2; o.position.set(W, 0, 0); }
  // The same walls from inside: whitewashed brick with warm lamps along it.
  const within = lit(wall(W, H, 40, pale, ({ g, e, wash, pool }) => { g.fillStyle = 'rgba(60,30,15,.55)'; g.fillRect(0, 0, W, 1.25); g.fillStyle = COPPER; g.fillRect(0, 1.25, W, .08); wash(l => { for (let x = 1.6; x < W; x += 4.4) pool(l, x, 3.6, 2.4, 3.4, .8); }, .75); for (const x of [1.4, 5.4, 17.4, 21.4]) pane(g, e, x, 5.7, 2, 2.6, { light: .25 }); }, { stain: .045 })), withinLong = lit(wall(D, EAVES, 40, pale, ({ g, wash, pool }) => { g.fillStyle = 'rgba(60,30,15,.55)'; g.fillRect(0, 0, D, 1.25); g.fillStyle = COPPER; g.fillRect(0, 1.25, D, .08); wash(l => { for (let x = 2; x < D; x += 5) pool(l, x, 3.6, 2.5, 3.4, .8); }, .75); }, { stain: .045 }));
  { const o = add(sheet(house.map(([x, y]) => [W - x, y]), gateHoles(FRONT.map(([a, b]) => [W - b, W - a])), W, H), within, false); o.rotation.y = Math.PI; o.position.set(W, 0, -T); add(sheet(house, gateHoles(BACK), W, H), within, false).position.z = -D + T;
    const a = add(sheet([[0, 0], [D, 0], [D, EAVES], [0, EAVES]], [], D, EAVES), withinLong, false); a.rotation.y = Math.PI / 2; a.position.set(T, 0, 0); const b = add(sheet([[0, 0], [D, 0], [D, EAVES], [0, EAVES]], gateHoles(RIGHT.map(([p, q]) => [D + p, D + q])), D, EAVES), withinLong, false); b.rotation.y = -Math.PI / 2; b.position.set(W - T, 0, -D); }
  // Gates: steel frames with a rolled-up shutter, and black and yellow at the foot.
  const frame = (a, b, along, at) => { const box = (u0, u1, y0, y1, v0, v1, c) => along ? solid.box(at + v0, at + v1, y0, y1, u0, u1, c, { bottom: true }) : solid.box(u0, u1, y0, y1, at + v0, at + v1, c, { bottom: true }); for (const [u, s] of [[a, 1], [b, -1]]) { box(Math.min(u, u + s * .16), Math.max(u, u + s * .16), 0, GH, -T - .08, .08, iron); for (let i = 0; i < 6; i++) box(Math.min(u, u + s * .175), Math.max(u, u + s * .175), .12 + i * .2, .32 + i * .2, -T - .095, .095, i % 2 ? rgb(0xe0a51c) : rgb(0x15161a)); } box(a, b, GH - .32, GH + .16, -T - .1, .22, iron); for (let i = 0; i < 4; i++) box(a + .1, b - .1, GH - .52 + i * .06, GH - .48 + i * .06, .02, .09, steel); };
  for (const [a, b] of FRONT) frame(a, b, false, 0); for (const [a, b] of BACK) frame(a, b, false, -D + T); for (const [a, b] of RIGHT) frame(a, b, true, W);

  // ---------- Roof and wing ----------
  const cap = (x0, y0, x1, y1, z0, z1, t, col) => { solid.quad([x0, y0, z1], [x1, y1, z1], [x1, y1 + t, z1], [x0, y0 + t, z1], col); solid.quad([x1, y1, z0], [x0, y0, z0], [x0, y0 + t, z0], [x1, y1 + t, z0], col); solid.quad([x0, y0 + t, z1], [x1, y1 + t, z1], [x1, y1 + t, z0], [x0, y0 + t, z0], col); solid.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], col); };
  for (const [z0, z1] of [[-.4, .32], [-D - .3, -D + .4]]) { cap(-.3, EAVES - .12, PEAK, RIDGE, z0, z1, .26, stone); cap(PEAK, RIDGE, W + .3, EAVES - .12, z0, z1, .26, stone); } cap(-.2, EAVES - .15, PEAK, RIDGE - .1, -D, -.4, .2, dark); cap(PEAK, RIDGE - .1, W + .2, EAVES - .15, -D, -.4, .2, dark);
  solid.box(PEAK - .95, PEAK + .95, RIDGE - .3, RIDGE + .95, -.9, .4, stone); solid.box(PEAK - 1.1, PEAK + 1.1, RIDGE + .95, RIDGE + 1.12, -1, .5, dark); solid.box(-.5, .9, EAVES - .9, EAVES + .75, -.9, .36, stone); solid.box(-.6, 1, EAVES + .75, EAVES + .9, -1, .45, dark); solid.box(W - .7, W + .45, EAVES - .9, EAVES + .45, -.9, .36, stone);
  for (const x of piers) { solid.box(x - .36, x + .36, 0, .5, 0, .12, stone); solid.box(x - .09, x + .09, 3.15, 3.5, .1, .32, iron); glow.box(x - .07, x + .07, 3.08, 3.15, .12, .3, [9, 5.2, 2.2], { bottom: true }); glow.box(x - .07, x + .07, 3.5, 3.54, .12, .3, [9, 5.2, 2.2]); } solid.box(0, W, 5.12, 5.38, 0, .2, stone, { bottom: true });
  lamp(6, 5.5, 3); lamp(19, 5.5, 3); lamp(12.7, 5.5, -D - 3); lamp(W + 3, 5.5, -18);
  { const c = document.createElement('canvas'); c.width = 640; c.height = 580; logoStack(c.getContext('2d'), 320, 290, 560, '#ffe6c4', '#ffffff'); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; const o = add(new THREE.PlaneGeometry(5.6, 5.08), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(2.2, 2.1, 1.95), transparent: true, depthWrite: false }), false); o.position.set(PEAK, 10.9, .14); }
  const LOW = 7.3, HIGH = 9.9, wz = -1.2, deep = 27.3, wing = lit(wall(WING, HIGH + .4, 60, red, ({ g, e, wash, pool }) => {
    for (let r = 0, y = 0; y < 4.4; y += .083, r++) for (let x = r % 2 ? -.13 : 0; x < WING; x += .26) { g.fillStyle = ochre(.35 + .75 * (((x * 37 + y * 91) % 1 + 1) % 1)); g.fillRect(x, y, .245, .068); } g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 4.35, WING, .1);
    wash(l => { for (const x of [.5, 3.3, 5.0, 8.9]) pool(l, x, 2.7, 1.1, 2.0, 1); }, 1.2); pane(g, e, 1.0, 4.95, 2.2, 1.75, { arch: .02, light: .4, cols: 3 }); pane(g, e, 4.2, 4.95, 2.2, 1.75, { arch: .02, light: .45, cols: 3 }); pane(g, e, .95, .9, 2.2, 2.4, { arch: .05, light: .95, cols: 3 }); pane(g, e, 5.5, .05, 2.3, 3.35, { arch: .05, light: 1, door: true, cols: 3 });
  })), side = lit(wall(deep, LOW, 48, red, ({ g, e, wash, pool }) => { wash(l => { for (let x = 1; x < deep; x += 4.1) pool(l, x, 2.4, 1.1, 1.8, 1); }, 1.15); for (let x = 2; x < deep - 2; x += 4.1) { pane(g, e, x, 4.3, 1.5, 2.2, { arch: .1, light: .35, cols: 3 }); pane(g, e, x, .7, 1.5, 2.4, { arch: .1, light: .7, cols: 3 }); } }));
  { add(sheet([[0, 0], [WING, 0], [WING, HIGH], [0, LOW]], [], WING, HIGH + .4), wing).position.set(-WING, 0, wz); const b = add(sheet([[0, 0], [WING, 0], [WING, LOW], [0, HIGH]], [], WING, HIGH + .4), wing); b.rotation.y = Math.PI; b.position.set(0, 0, wz - deep); const o = add(sheet([[0, 0], [deep, 0], [deep, LOW], [0, LOW]], [], deep, LOW), side); o.rotation.y = -Math.PI / 2; o.position.set(-WING, 0, wz - deep); }
  cap(-WING - .3, LOW - .05, .1, HIGH, wz - deep - .2, wz + .25, .2, dark);
  for (let k = 0; k < 4; k++) { const z = -5 - k * 6.6, x = -4.6; solid.box(x - .85, x + .85, 7, 16.4, z - .85, z + .85, brick, { taper: .12 }); solid.box(x - .95, x + .95, 16.1, 16.7, z - .95, z + .95, stone); solid.box(x - .8, x + .8, 16.7, 16.85, z - .8, z + .8, dark); }
  for (const x of [.5, 3.3, 5, 8.9]) { solid.box(x - WING - .09, x - WING + .09, 3, 3.3, wz + .04, wz + .24, iron); glow.box(x - WING - .07, x - WING + .07, 2.93, 3, wz + .06, wz + .22, [9, 5.2, 2.2], { bottom: true }); } lamp(-WING / 2, 4.8, 2.5); lamp(-WING - 3, 5, -14);

  // ---------- Inside ----------
  const ground = add(new THREE.PlaneGeometry(W + .1, D + .1).rotateX(-Math.PI / 2).translate(W / 2, .012, -D / 2), floor(), false); ground.userData.ground = true;
  for (let z = -5; z > -D + 2; z -= 5.4) { for (const [a, b] of [[[T, EAVES - .5], [PEAK, RIDGE - .7]], [[PEAK, RIDGE - .7], [W - T, EAVES - .5]]]) cap(a[0], a[1], b[0], b[1], z - .1, z + .1, .3, iron); solid.box(T, W - T, EAVES - .8, EAVES - .55, z - .1, z + .1, iron, { bottom: true }); for (const x of [6.5, 13, 19.5]) solid.box(x - .06, x + .06, EAVES - .6, x === 13 ? RIDGE - .8 : 13.3, z - .06, z + .06, iron); }
  for (const [x, z] of POSTS) { solid.at(new THREE.CylinderGeometry(.2, .24, EAVES - .6, 14), x, (EAVES - .6) / 2, z, iron); solid.box(x - .3, x + .3, 0, .9, z - .3, z + .3, rgb(0xe0a51c), { taper: .03 }); }
  for (const x of [6.5, 12.8, 19]) for (const z of [-7, -16, -25]) { solid.box(x - .02, x + .02, 6.3, EAVES - .7, z - .02, z + .02, iron); solid.at(new THREE.CylinderGeometry(.12, .5, .36, 18, 1, true), x, 6.2, z, iron); glow.at(new THREE.SphereGeometry(.17, 12, 8), x, 6.05, z, [8, 5.4, 2.8]); if (x !== 12.8 || z === -16) lamp(x, 6, z); }
  // The roaster: a drum with a cooling tray, a hopper and a copper chimney.
  { const x = 2.75, z = -15.5, c = new THREE.CylinderGeometry(1.15, 1.15, 2.6, 28).rotateX(Math.PI / 2); solid.box(x - 1.5, x + 1.2, 0, .8, z - 2.2, z + 1.2, iron); solid.at(c, x - .2, 1.95, z - .6, rgb(0x2b2320)); for (const d of [-1.95, .75]) solid.at(new THREE.CylinderGeometry(1.22, 1.22, .14, 28).rotateX(Math.PI / 2), x - .2, 1.95, z + d, copper); solid.at(new THREE.CylinderGeometry(1.0, .3, 1.1, 20), x - .2, 3.65, z - .6, copper); solid.at(new THREE.CylinderGeometry(1.35, 1.35, .3, 30), x + .3, .85, z + 1.7, copper); solid.at(new THREE.CylinderGeometry(1.25, 1.25, .06, 30), x + .3, 1.0, z + 1.7, rgb(0x2c160a)); solid.box(x + .28, x + .36, 1.0, 1.1, z + .5, z + 2.9, steel); solid.at(new THREE.CylinderGeometry(.24, .24, 9, 14), x - 1.1, 6.8, z - 1.6, copper); glow.box(x - .5, x + .1, 1.5, 1.75, z + .83, z + .86, [6, 1.9, .4]); }
  for (const z of [-24, -27]) { solid.at(new THREE.CylinderGeometry(1.15, 1.15, 4.2, 26), 2.2, 3.7, z, steel); solid.at(new THREE.CylinderGeometry(1.15, .25, 1.1, 26), 2.2, 1.1, z, steel); solid.at(new THREE.ConeGeometry(1.2, .7, 26), 2.2, 6.1, z, steel); for (const a of [-1, 1]) for (const b of [-1, 1]) solid.box(2.2 + a - .06, 2.2 + a + .06, 0, 2.2, z + b - .06, z + b + .06, iron); }
  { const sack = new THREE.CapsuleGeometry(.3, .55, 4, 10).rotateZ(Math.PI / 2).scale(1, .62, 1), M = new THREE.Matrix4(); for (const px of [21.4, 22.9]) for (const pz of [-27.8, -25.7]) { solid.box(px - .7, px + .7, 0, .16, pz - .9, pz + .9, rgb(0x8a6a42)); for (let l = 0; l < 4; l++) for (let i = 0; i < 3; i++) { M.makeRotationY(l % 2 ? .08 : -.05).setPosition(px + (l % 2 ? .05 : -.05), .34 + l * .34, pz - .6 + i * .6); solid.add(sack, M, rgb([0xb79b6c, 0xa98c5e, 0xc2a878][(l + i) % 3])); } } }
  // The bar, with its board.
  solid.box(21.9, 22.7, 0, 1.12, -10.4, -4.6, rgb(0x2a1c14)); solid.box(21.75, 22.85, 1.12, 1.2, -10.5, -4.5, rgb(0xb08050)); solid.box(23.5, 23.95, 1.6, 1.66, -10.2, -4.8, rgb(0xb08050)); solid.box(22.0, 22.6, 1.2, 1.75, -8.6, -7.4, copper); for (let i = 0; i < 9; i++) solid.at(new THREE.CylinderGeometry(.07, .055, .16, 10), 23.7, 1.74, -10 + i * .6, rgb(i % 3 ? 0xf0e8da : 0xb4532f));
  const board = (w, h, x, y, z, turn, draw, k = 1.3) => { const map = picture(1024, Math.round(1024 * h / w), draw), o = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: .6, transparent: true }), false); o.position.set(x, y, z); o.rotation.y = turn; };
  board(9, 1.7, W - T - .05, 6.6, -7.5, -Math.PI / 2, (g, w, h) => { g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h / 2, h * .74, COPPER, CREAM); }, .8);
  board(6.4, 6.0, 12.7, 9.0, -D + T + .06, 0, (g, w, h) => logoStack(g, w / 2, h / 2, h * .96, '#ffb27a', '#fff3e2'), 1.5);
  board(5, 1.1, 12.7, 5.7, .06 - T - .12, Math.PI, (g, w, h) => { g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h / 2, h * .74, COPPER, CREAM); }, .8);

  add(solid.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide })); add(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), false);
}
