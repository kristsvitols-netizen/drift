// The start screen: an evening in front of the new Rocket Bean roastery, an old brick factory hall with a gable,
// a lower wing with four chimneys and warm light on the walls. The front looks along +z and its left corner stands at x = 0.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { logoStack, CREAM } from './brand.js';
import { buildTrees } from './city.js';
import { createGroundMaterial, createPavementMaterial } from './surfaces.js';

const W = 25, EAVES = 10.4, RIDGE = 16.6, PEAK = 13, WARM = '#ffb566', DEEP = 44;
export const HOME = { car: { x: -10.9, z: 28.8, h: -1.0 }, eye: [-16, 1.5, 37], look: [-10.4, 5.2, 0] };

let seed = 46; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export const gable = x => x < PEAK ? EAVES + (RIDGE - EAVES) * Math.max(0, x) / PEAK : EAVES + (RIDGE - EAVES) * Math.max(0, W - x) / (W - PEAK);

// A wall drawn twice: what it looks like in daylight, and what shines by itself (windows, lamps on the brick, the sign).
export function wall(w, h, px, hue, draw, { gloss = .85, stain = .16 } = {}) {
  const make = () => { const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); const g = c.getContext('2d'); g.setTransform(px, 0, 0, -px, 0, c.height); return [c, g]; }, [a, g] = make(), [b, e] = make();
  // Bricks 25 by 8 cm, every one a little different.
  g.fillStyle = hue(.5); g.fillRect(0, 0, w, h);
  for (let r = 0, y = 0; y < h; y += .083, r++) for (let x = r % 2 ? -.13 : 0; x < w; x += .26) { g.fillStyle = hue(R()); g.fillRect(x, y, .245, .068); }
  g.globalAlpha = stain; for (let i = 0; i < w * h * .25; i++) { g.fillStyle = R() < .6 ? '#000' : '#c9a27a'; const s = .4 + R() * 2.2; g.beginPath(); g.ellipse(R() * w, R() * h, s, s * (.4 + R()), 0, 0, 7); g.fill(); } g.globalAlpha = 1;
  e.fillStyle = '#000'; e.fillRect(0, 0, w, h);
  // Light that runs over the brick: the brick itself, brightened where the lamp reaches.
  const wash = (shape, strength = 1) => { const [m, q] = make(); q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(a, 0, 0); q.restore(); q.globalCompositeOperation = 'multiply'; q.fillStyle = WARM; q.fillRect(0, 0, w, h); const [n, l] = make(); shape(l); q.globalCompositeOperation = 'destination-in'; q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(n, 0, 0); q.restore(); e.save(); e.globalCompositeOperation = 'lighter'; e.globalAlpha = strength; e.setTransform(1, 0, 0, 1, 0, 0); e.drawImage(m, 0, 0); e.restore(); };
  const pool = (l, x, y, rx, ry, k = 1) => { l.save(); l.translate(x, y); l.scale(rx, ry); const q = l.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${k})`); q.addColorStop(.35, `rgba(255,255,255,${k * .45})`); q.addColorStop(1, 'rgba(255,255,255,0)'); l.fillStyle = q; l.fillRect(-1, -1, 2, 2); l.restore(); };
  draw({ g, e, wash, pool });
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
  return new THREE.MeshStandardMaterial({ map: tex(a), emissive: 0xffffff, emissiveMap: tex(b), emissiveIntensity: 1.5, roughness: gloss });
}
// A tall factory window with a flat arch, small panes and a dim room behind it.
export function pane(g, e, x, y, w, h, { arch = .28, cols = 4, light = .5, door = false } = {}) {
  const shape = (c, o = 0) => { c.beginPath(); c.moveTo(x - o, y); c.lineTo(x + w + o, y); c.lineTo(x + w + o, y + h - arch); c.quadraticCurveTo(x + w / 2, y + h + arch + o * 2, x - o, y + h - arch); c.closePath(); };
  g.save(); shape(g, .16); g.fillStyle = '#3a2a20'; g.fill(); shape(g); g.fillStyle = '#0a0d10'; g.fill(); g.restore();
  e.save(); shape(e); e.clip(); const q = e.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(255,186,110,${light * 1.1})`); q.addColorStop(.4, `rgba(205,170,130,${light * .62})`); q.addColorStop(1, `rgba(120,135,150,${light * .5})`); e.fillStyle = '#000'; e.fillRect(x, y, w, h + 1); e.fillStyle = q; e.fillRect(x, y, w, h + 1);
  for (let i = 0; i < 5; i++) { e.fillStyle = `rgba(0,0,0,${.12 + R() * .3})`; e.fillRect(x + R() * w, y, .1 + R() * .5, h * (.2 + R() * .5)); }                         // things inside
  for (let i = 0; i < 2; i++) { e.fillStyle = 'rgba(255,214,150,.9)'; e.beginPath(); e.arc(x + w * (.2 + .6 * R()), y + h * (.55 + R() * .3), .07, 0, 7); e.fill(); }
  e.fillStyle = '#000'; for (let k = 1; k < cols; k++) e.fillRect(x + w * k / cols - .025, y, .05, h + 1); for (let r = .55; r < h + .3; r += .55) e.fillRect(x, y + r - .02, w, .04); if (door) { e.fillRect(x, y + 2.5, w, .16); e.fillRect(x + w / 2 - .06, y, .12, 2.5); } e.restore();
  g.save(); shape(g); g.clip(); g.fillStyle = '#17130f'; for (let k = 1; k < cols; k++) g.fillRect(x + w * k / cols - .025, y, .05, h + 1); g.restore();
  g.fillStyle = '#8c6a4c'; if (!door) g.fillRect(x - .2, y - .16, w + .4, .16);                         // sill
}
const plane = (pts, w, h) => {                       // a flat wall from its outline [x, y], with the picture laid over w by h metres
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))), q = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < q.count; i++) u.setXY(i, q.getX(i) / w, q.getY(i) / h); return g;
};

export function buildRoastery(group) {
  const solid = new Pile(), glow = new Pile(), lamps = [], add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  const ochre = v => `hsl(${27 + v * 8},${27 + v * 12}%,${25 + v * 13}%)`, red = v => `hsl(${11 + v * 8},${36 + v * 12}%,${22 + v * 11}%)`, dark = rgb(0x17191d), iron = rgb(0x202226), stone = rgb(0x6d5440), brick = rgb(0x6f5238);

  // ---------- The hall ----------
  const piers = [0.35, 4.6, 8.7, 12.9, 17.1, 20.9, 24.65], uppers = [[1.55, 2.1, 3.0], [5.6, 2.1, 4.5], [9.8, 1.9, 5.9], [14.1, 1.9, 5.4], [18.0, 1.75, 3.9], [21.8, 1.75, 2.7]];
  const front = wall(W, RIDGE + .6, 74, ochre, ({ g, e, wash, pool }) => {
    // Raised brick: the piers, the cornice above the ground floor and the steps under the roof.
    for (const x of piers) { g.fillStyle = 'rgba(255,214,160,.10)'; g.fillRect(x - .4, 0, .8, gable(x) - .3); g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x + .4, 0, .1, gable(x) - .5); }
    for (let x = 0; x < W; x += .42) { const y = gable(x) - 1.25; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, .2, .42); g.fillStyle = 'rgba(255,214,160,.13)'; g.fillRect(x + .2, y - .1, .22, .5); }
    for (let x = 0; x < W; x += .3) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, 4.95, .15, .22); }
    wash(l => { l.fillStyle = '#fff'; const q = l.createLinearGradient(0, 5.45, 0, 8.2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.18, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); l.fillStyle = q; l.fillRect(.4, 5.45, W - .8, 2.8); for (const x of piers) pool(l, x, 5.6, .9, 5.2, .5); }, 1.15);
    wash(l => { for (const x of piers) { pool(l, x, 2.6, 1.0, 2.3, .95); pool(l, x, .6, 1.3, 1.1, .5); } }, 1.1);
    e.fillStyle = '#ffd9a0'; e.fillRect(.4, 5.42, W - .8, .07);
    for (const [x, w, h] of uppers) pane(g, e, x, 5.75, w, h, { light: .38 });
    for (const [x, w, d] of [[1.55, 2.1, 0], [5.35, 2.7, 1], [9.6, 2.2, 0], [13.9, 2.2, 0], [17.7, 2.4, 1], [21.8, 1.8, 0]]) pane(g, e, x, d ? .05 : .55, w, d ? 4.4 : 3.8, { light: .75, door: !!d });
  });
  add(plane([[0, 0], [W, 0], [W, EAVES], [PEAK, RIDGE], [0, EAVES]], W, RIDGE + .6), front);
  // The sign shines by itself, brighter than the brick.
  { const c = document.createElement('canvas'); c.width = 640; c.height = 580; logoStack(c.getContext('2d'), 320, 290, 560, '#ffe6c4', '#ffffff'); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; const o = add(new THREE.PlaneGeometry(5.25, 4.76), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(2.4, 2.3, 2.1), transparent: true, depthWrite: false }), false); o.position.set(PEAK, 12.0, .14); }
  // The moon behind thin cloud, above the roof.
  { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), q = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [t, v] of [[0, .95], [.1, .62], [.3, .26], [.6, .08], [1, 0]]) q.addColorStop(t, `rgba(214,222,226,${v})`); g.fillStyle = q; g.fillRect(0, 0, 256, 256); const o = add(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: .55 }), false); o.receiveShadow = false; o.position.set(92, 95, -190); o.lookAt(...HOME.eye); }
  const cap = (x0, y0, x1, y1, z0, z1, t, col) => { solid.quad([x0, y0, z1], [x1, y1, z1], [x1, y1 + t, z1], [x0, y0 + t, z1], col); solid.quad([x0, y0 + t, z1], [x1, y1 + t, z1], [x1, y1 + t, z0], [x0, y0 + t, z0], col); solid.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], col); };
  cap(-.3, EAVES - .12, PEAK, RIDGE, -.4, .32, .26, stone); cap(PEAK, RIDGE, W + .3, EAVES - .12, -.4, .32, .26, stone);
  cap(-.2, EAVES - .15, PEAK, RIDGE - .1, -DEEP, -.4, .2, dark); cap(PEAK, RIDGE - .1, W + .2, EAVES - .15, -DEEP, -.4, .2, dark);
  solid.box(PEAK - .95, PEAK + .95, RIDGE - .3, RIDGE + .95, -.9, .4, stone); solid.box(PEAK - 1.1, PEAK + 1.1, RIDGE + .95, RIDGE + 1.12, -1, .5, dark); solid.box(-.5, .9, EAVES - .9, EAVES + .75, -.9, .36, stone); solid.box(-.6, 1, EAVES + .75, EAVES + .9, -1, .45, dark); solid.box(W - .7, W + .45, EAVES - .9, EAVES + .45, -.9, .36, stone);
  for (const x of piers) solid.box(x - .36, x + .36, 0, .5, 0, .12, stone); solid.box(0, W, 5.12, 5.38, 0, .2, stone, { bottom: true }); solid.box(W - .02, W, 0, EAVES, -DEEP, -.02, brick); solid.box(.01, .03, 0, EAVES, -DEEP, -.02, brick);
  // Doors stand under small steel roofs; lamps between them.
  for (const x of [5.35, 17.7]) solid.box(x - .25, x + 2.85, 4.62, 4.72, 0, 1.1, iron, { bottom: true });
  for (const x of piers) { solid.box(x - .09, x + .09, 3.15, 3.5, .1, .32, iron); glow.box(x - .07, x + .07, 3.08, 3.15, .12, .3, [9, 5.2, 2.2], { bottom: true }); glow.box(x - .07, x + .07, 3.5, 3.54, .12, .3, [9, 5.2, 2.2]); lamps.push({ x, y: 3.4, z: 1.5 }); }

  // ---------- The wing with the chimneys ----------
  const X0 = -9.4, LOW = 7.3, HIGH = 9.9, wz = -1.2, wing = wall(-X0, HIGH + .4, 74, red, ({ g, e, wash, pool }) => {
    // Light brick below, red above, and the frieze between them.
    for (let r = 0, y = 0; y < 4.4; y += .083, r++) for (let x = r % 2 ? -.13 : 0; x < 9.4; x += .26) { g.fillStyle = ochre(.35 + R() * .75); g.fillRect(x, y, .245, .068); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 4.35, 9.4, .1); for (let x = 0; x < 9.4; x += .3) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, 4.05, .15, .25); }
    wash(l => { for (const x of [.5, 3.3, 5.0, 8.9]) { pool(l, x, 2.7, 1.1, 2.0, 1); } }, 1.2); wash(l => { const q = l.createLinearGradient(0, 4.5, 0, 7); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); l.fillStyle = q; l.fillRect(0, 4.5, 9.4, 2.6); }, .7);
    pane(g, e, 1.0, 4.95, 2.2, 1.75, { arch: .02, light: .4, cols: 3 }); pane(g, e, 4.2, 4.95, 2.2, 1.75, { arch: .02, light: .45, cols: 3 }); pane(g, e, .95, .9, 2.2, 2.4, { arch: .05, light: .95, cols: 3 }); pane(g, e, 5.5, .05, 2.3, 3.35, { arch: .05, light: 1, door: true, cols: 3 });
  });
  { const o = add(plane([[0, 0], [-X0, 0], [-X0, HIGH], [0, LOW]], -X0, HIGH + .4), wing); o.position.set(X0, 0, wz); }
  const long = 34, side = wall(long, LOW, 60, red, ({ g, e, wash, pool }) => {
    for (let r = 0, y = 0; y < 3.6; y += .083, r++) for (let x = r % 2 ? -.13 : 0; x < long; x += .26) { g.fillStyle = ochre(.35 + R() * .75); g.fillRect(x, y, .245, .068); }
    wash(l => { const q = l.createLinearGradient(0, 3.7, 0, 7.1); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,.12)'); l.fillStyle = q; l.fillRect(0, 3.7, long, 3.6); }, 1); wash(l => { for (let x = 1; x < long; x += 4.1) pool(l, x, 2.4, 1.1, 1.8, 1); }, 1.15);
    for (let x = 2; x < long - 2; x += 4.1) { pane(g, e, x, 4.3, 1.5, 2.2, { arch: .1, light: .35, cols: 3 }); pane(g, e, x, .7, 1.5, 2.4, { arch: .1, light: .7, cols: 3 }); }
  });
  { const o = add(new THREE.PlaneGeometry(long, LOW).translate(long / 2, LOW / 2, 0), side); o.rotation.y = -Math.PI / 2; o.position.set(X0, 0, wz - long); }
  cap(X0 - .3, LOW - .05, .1, HIGH, -long + wz, wz + .25, .2, dark);
  for (let k = 0; k < 4; k++) { const z = -5 - k * 7.2, x = -4.6; solid.box(x - .85, x + .85, 7, 16.4, z - .85, z + .85, brick, { taper: .12 }); solid.box(x - .95, x + .95, 16.1, 16.7, z - .95, z + .95, stone); solid.box(x - .8, x + .8, 16.7, 16.85, z - .8, z + .8, dark); }
  for (const [x, z] of [[X0 + .5, wz], [X0 + 3.3, wz], [X0 + 5, wz], [X0 + 8.9, wz]]) { solid.box(x - .09, x + .09, 3, 3.3, z + .04, z + .24, iron); glow.box(x - .07, x + .07, 2.93, 3, z + .06, z + .22, [9, 5.2, 2.2], { bottom: true }); lamps.push({ x, y: 3.3, z: z + 1.4 }); }
  for (let k = 0; k < 4; k++) lamps.push({ x: X0 - 1.5, y: 3.2, z: -5 - k * 8 });
  // A small lit board at the corner door.
  { const b = document.createElement('canvas'); b.width = 128; b.height = 160; const g = b.getContext('2d'); g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, 128, 160); logoStack(g, 64, 80, 118, '#cf734f', CREAM); const t = new THREE.CanvasTexture(b); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), o = add(new THREE.PlaneGeometry(.95, 1.2), m, false); o.position.set(-.75, 3.5, wz + .5); }

  // ---------- The lower house and the yard on the left ----------
  const old = wall(26, 6.6, 50, ochre, ({ g, e, wash, pool }) => { wash(l => { for (let x = 1.2; x < 26; x += 3.6) pool(l, x, 2.6, 1.1, 2.2, 1); }, 1.1); for (let x = 2.2; x < 24; x += 3.6) { pane(g, e, x, 3.9, 1.6, 1.6, { arch: .04, light: .3, cols: 3 }); pane(g, e, x, .7, 1.6, 2, { arch: .04, light: .75, cols: 3 }); } });
  { const o = add(new THREE.PlaneGeometry(26, 6.6).translate(13, 3.3, 0), old); o.position.set(X0 - 27.5, 0, -16); o.rotation.y = .22; }
  solid.quad([X0 - 28.2, 6.5, -15.6], [X0 - 1.6, 6.5, -21.5], [X0 - 3.2, 8.9, -28], [X0 - 29.8, 8.9, -22], dark);
  for (let k = 0; k < 4; k++) lamps.push({ x: X0 - 24 + k * 6, y: 3, z: -13 - k * 1.2 });
  for (let r = 0; r < 4; r++) { const a = [X0 - 26, 5.4, -14 + r * 3.2], b = [X0 - .1, 6.2, -5 - r * 3.4]; for (let i = 0; i <= 26; i++) { const t = i / 26, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 1.5 * 4 * t * (1 - t) * .8, z = a[2] + (b[2] - a[2]) * t; glow.box(x - .045, x + .045, y - .1, y, z - .045, z + .045, [7, 4.6, 2.3], { bottom: true }); if (i) { const u = (i - 1) / 26, X = a[0] + (b[0] - a[0]) * u, Y = a[1] + (b[1] - a[1]) * u - 1.5 * 4 * u * (1 - u) * .8, Z = a[2] + (b[2] - a[2]) * u; solid.quad([X, Y, Z], [x, y, z], [x, y + .025, z], [X, Y + .025, Z], dark); } } }

  // ---------- In front of the walls ----------
  const trees = []; for (const [x, z] of [[.3, 2.6], [9.1, 2.8], [11.4, 2.8], [13.6, 2.8], [16.2, 2.8], [-15, -3], [-19, -7], [-23.5, -5]]) { solid.box(x - .75, x + .75, 0, .95, z - .75, z + .75, rgb(0x5b2f20)); trees.push([x, z, .5, R() * 6]); }
  buildTrees(group, trees, { random: R, ground: () => .2, hue: [.20, .05, .35, .16], shared: {} });
  const wheel = new THREE.TorusGeometry(.33, .025, 6, 20), M = new THREE.Matrix4(), black = rgb(0x0c0d0f), tube = (a, b, r = .02) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [-d[1] / l * r, d[0] / l * r]; return [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]; };
  for (const [x0, n] of [[1.7, 5], [21, 7]]) for (let k = 0; k < n; k++) { const x = x0 + k * .55, z = 1.3 + R() * .3, tone = rgb([0x7a2a22, 0x33464f, 0x9a9a96, 0x20242a][k % 4]); for (const d of [-.5, .5]) solid.add(wheel, M.makeTranslation(x + d, .34, z), black); for (const [a, b] of [[[-.5, .34], [-.15, .8]], [[-.15, .8], [.35, .82]], [[-.05, .32], [.35, .82]], [[-.05, .32], [-.18, .9]], [[-.5, .34], [-.05, .32]], [[.5, .34], [.32, .98]]]) solid.quad(...tube(a, b).map(([p, q]) => [x + p, q, z]), tone); }
  // Low houses in the dark on both sides, so the horizon is not empty.
  for (let k = 0; k < 16; k++) { const x = -110 + k * 15 + R() * 6, z = -62 - R() * 30, h = 7 + R() * 9; if (x > -12 && x < 34) continue; solid.box(x - 8, x + 8, 0, h, z - 7, z + 7, rgb(0x14171d)); for (let q = 0; q < 6; q++) if (R() < .5) { const wx = x - 6 + q * 2.3, wy = 2 + (R() * 3 | 0) * 2.8; if (wy + 1.4 < h) glow.quad([wx, wy, z + 7.05], [wx + 1.1, wy, z + 7.05], [wx + 1.1, wy + 1.4, z + 7.05], [wx, wy + 1.4, z + 7.05], [.42, .25, .11]); } }

  add(solid.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide })); add(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), false);
  const ground = add(new THREE.PlaneGeometry(260, 200, 4, 4).rotateX(-Math.PI / 2), createGroundMaterial(), false); ground.userData.ground = true;
  { const o = add(new THREE.PlaneGeometry(W + 13, 4.6).rotateX(-Math.PI / 2).translate(W / 2 - 5, .06, 1.7), createPavementMaterial(), false); o.userData.ground = true; }
  return { lamps };
}
