// Filling stations beside the derby arena: a canopy with pumps, a lit shop behind it and a tall sign. The names are plain lettering.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { paint as picture } from './brand.js';

const FONT = 'Saira, "Arial Narrow", Arial, sans-serif';
// o: { x, z, turn, name, main, second, ink }: `turn` 0 looks along +z. Colours are CSS hex.
export function buildStation(parent, lamps, o) {
  const group = new THREE.Group(); group.position.set(o.x, 0, o.z); group.rotation.y = o.turn; parent.add(group); const solid = new Pile(), glow = new Pile();
  const add = (g, m, cast = true) => { const q = new THREE.Mesh(g, m); q.castShadow = cast; q.receiveShadow = true; group.add(q); return q; }, col = h => rgb(new THREE.Color(h).getHex()), main = col(o.main), second = col(o.second), white = rgb(0xe9e9e6), grey = rgb(0x8c9094), dark = rgb(0x1b1d20);
  const lamp = (x, y, z) => { const s = Math.sin(o.turn), c = Math.cos(o.turn); lamps.push({ x: o.x + x * c + z * s, y, z: o.z - x * s + z * c }); };
  const text = (w, h, x, y, z, turn, draw, k = .9) => { const map = picture(1024, Math.round(1024 * h / w), draw), q = add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: .5 }), false); q.position.set(x, y, z); q.rotation.y = turn; };
  const word = (g, t, x, y, size, ink, most) => { g.fillStyle = ink; g.font = `italic 800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, most); };

  // The yard, with painted lanes and a kerb.
  solid.box(-24, 24, -.2, .03, -17, 15, rgb(0x35363a)); solid.box(-24, 24, .03, .14, 14.6, 15, grey); for (const x of [-9, 0, 9]) for (const s of [-1, 1]) solid.box(x + s * 1.75 - .06, x + s * 1.75 + .06, .03, .045, -2, 10, white);
  // The canopy: a white slab with a coloured edge, on four pairs of columns.
  const X = 14.5, Z0 = -2.5, Z1 = 10.5, Y = 5.2; solid.box(-X, X, Y, Y + .25, Z0, Z1, white, { bottom: true }); solid.box(-X - .1, X + .1, Y + .1, Y + 2.1, Z0 - .1, Z1 + .1, main, { bottom: true }); solid.box(-X - .14, X + .14, Y + .1, Y + .3, Z0 - .14, Z1 + .14, second, { bottom: true });
  for (const x of [-9, 0, 9]) for (const z of [.2, 7.8]) solid.box(x - .18, x + .18, 0, Y, z - .18, z + .18, white);
  for (let i = -3; i <= 3; i++) for (const z of [.6, 4, 7.4]) glow.box(i * 4 - .55, i * 4 + .55, Y - .05, Y - .01, z - .3, z + .3, [5.5, 5.2, 4.6], { bottom: true });
  for (const [x, z, t, w] of [[0, Z1 + .16, 0, 13], [-X - .16, 4, -Math.PI / 2, 8.5], [X + .16, 4, Math.PI / 2, 8.5]]) text(w, 1.66, x, Y + 1.2, z, t, (g, W, H) => { g.fillStyle = o.main; g.fillRect(0, 0, W, H); word(g, o.name, W / 2, H * .54, H * 1.02, o.ink, W * .9); }, 1.1);
  // Pumps on their islands.
  for (const x of [-9, 0, 9]) { solid.box(x - .7, x + .7, .03, .2, 1, 7, rgb(0xb8b8b2)); for (const z of [2.4, 5.6]) { solid.box(x - .32, x + .32, .2, 1.75, z - .55, z + .55, white); solid.box(x - .34, x + .34, 1.75, 2.1, z - .57, z + .57, main); solid.box(x - .34, x + .34, .2, .5, z - .57, z + .57, dark); for (const s of [-1, 1]) { glow.box(x + s * .33 - .01, x + s * .33 + .01, 1.25, 1.55, z - .3, z + .3, [.35, .6, .75]); for (let i = 0; i < 3; i++) solid.box(x + s * .36 - .05, x + s * .36 + .05, .72, 1.05, z - .36 + i * .3, z - .28 + i * .3, [rgb(0x1f7a3a), dark, rgb(0xb02a20)][i]); } } }
  // The shop.
  solid.box(-11, 11, 0, 4.2, -15.5, -7.5, white, { roof: rgb(0x55585c) }); solid.box(-11.2, 11.2, 3.5, 4.4, -15.7, -7.3, main); solid.box(-11.24, 11.24, 3.5, 3.62, -15.74, -7.26, second, { bottom: true });
  text(19, 3.0, 0, 1.72, -7.46, 0, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff0cf'); q.addColorStop(1, '#b98d5c'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = ['#8a2b22', '#d8b04a', '#3c6b46', '#f3ead8', '#4a5f86', '#c9653b'][i * 7 % 6]; g.fillRect(20 + (i % 30) * (w - 40) / 30, h * (.32 + .2 * (i / 30 | 0)), w / 42, h * .13); } g.fillStyle = '#22252a'; for (let i = 0; i <= 8; i++) g.fillRect(i * w / 8 - 4, 0, 8, h); g.fillRect(0, h * .2, w, 6); g.fillStyle = '#2b2f35cc'; g.fillRect(w * .44, h * .22, w * .12, h * .78); }, .85);
  text(9, .74, 0, 3.96, -7.27, 0, (g, w, h) => { g.fillStyle = o.main; g.fillRect(0, 0, w, h); word(g, o.name, w / 2, h * .54, h * .95, o.ink, w * .9); }, 1.1);
  // The sign that can be seen from the whole arena.
  { const x = o.pylon ?? 19.5, z = 10.5, W = 3.9; solid.box(x - W / 2, x + W / 2, 0, 13.6, z - .3, z + .3, main); solid.box(x - W / 2 - .06, x + W / 2 + .06, 9.35, 9.6, z - .36, z + .36, second); for (const s of [1, -1]) { text(W - .2, 3.6, x, 11.6, z + s * .32, s > 0 ? 0 : Math.PI, (g, w, h) => { g.fillStyle = o.main; g.fillRect(0, 0, w, h); const parts = o.name.split(' '); parts.forEach((t, i) => word(g, t, w / 2, h * (parts.length > 1 ? .30 + i * .42 : .52), parts.length > 1 ? h * .40 : h * .36, o.ink, w * .9)); }, 1.1);
      text(W - .5, 5.6, x, 6.2, z + s * .32, s > 0 ? 0 : Math.PI, (g, w, h) => { g.fillStyle = '#101216'; g.fillRect(0, 0, w, h); ['95', '98', 'D', 'COFFEE'].forEach((t, i) => { g.fillStyle = '#23262c'; g.fillRect(w * .05, h * (.03 + i * .245), w * .9, h * .215); word(g, t, w / 2, h * (.143 + i * .245), h * (t.length > 2 ? .13 : .17), i === 3 ? '#ffb566' : '#f4f4f0', w * .82); }); }, .8); } }
  lamp(-7, 5, 4); lamp(7, 5, 4);
  add(solid.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide })); add(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), false);
}
