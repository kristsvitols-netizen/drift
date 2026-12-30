// The Rocket Bean logo and everything that carries it: rail boards, billboards, banners and stickers for the cars.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';

export const COPPER = '#cf734f', BLACK = '#0d0c0c', CREAM = '#f6efe6';
// The picture is white on clear, so it can be tinted. Its three parts lie at these places.
const PARTS = { rocket: [306, 6, 582, 531], ROCKET: [6, 666, 1182, 222], BEAN: [195, 927, 774, 219] };
const picture = await new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => { console.warn('The logo could not load.'); done(null); }; i.src = new URL('../tex/rocketbean.webp', import.meta.url).href; });
const tinted = new Map();
function ink(colour) {
  if (!tinted.has(colour)) { const c = document.createElement('canvas'); c.width = picture.width; c.height = picture.height; const g = c.getContext('2d'); g.drawImage(picture, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, c.width, c.height); tinted.set(colour, c); }
  return tinted.get(colour);
}
// Draws one part `h` high with its left top corner at (x, y) and returns its width.
function part(g, name, x, y, h, colour) {
  const [sx, sy, sw, sh] = PARTS[name], w = sw / sh * h; if (picture) g.drawImage(ink(colour), sx, sy, sw, sh, x, y, w, h);
  else if (name !== 'rocket') { g.fillStyle = colour; g.font = `800 ${h * 1.3}px Saira, Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(name, x, y, w); }
  return w;
}
const wide = (name, h) => PARTS[name][2] / PARTS[name][3] * h;
// The logo in one line: rocket, ROCKET BEAN.
export function logoLine(g, cx, cy, h, rocket, words) {
  h = Math.min(h, g.canvas.width * .94 / 6.54);       // it is 6.54 times as wide as it is high
  const t = h * .56, gap = t * .42, total = wide('rocket', h) + gap + wide('ROCKET', t) + gap + wide('BEAN', t); let x = cx - total / 2;
  x += part(g, 'rocket', x, cy - h / 2, h, rocket) + gap; x += part(g, 'ROCKET', x, cy - t / 2, t, words) + gap; part(g, 'BEAN', x, cy - t / 2, t, words); return total;
}
// The logo as it is printed: the rocket above the two words.
export function logoStack(g, cx, cy, h, rocket, words) {
  const k = h / 1140; for (const [name, y] of [['rocket', 0], ['ROCKET', 660], ['BEAN', 921]]) { const [, , w, q] = PARTS[name]; part(g, name, cx - w * k / 2, cy - h / 2 + y * k, q * k, name === 'rocket' ? rocket : words); }
}
export function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const LOOKS = [[BLACK, COPPER, CREAM], [COPPER, BLACK, BLACK], [CREAM, COPPER, BLACK]];
// Three long boards for the rails: black, copper and cream.
export const railBoards = (w = 1024, h = 160) => LOOKS.map(([back, a, b]) => paint(w, h, g => { g.fillStyle = back; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h / 2, h * .76, a, b); }));

// Billboards on two legs. `places` holds [x, ground, z, turn]; a board looks along +z before it is turned.
export function billboards(group, places, { w = 7, h = 3.6, foot = 1.5, boxes = null } = {}) {
  const shapes = LOOKS.map(([back, a, b], k) => paint(1024, Math.round(1024 * h / w), (g, W, H) => { g.fillStyle = back; g.fillRect(0, 0, W, H); if (k === 1) logoLine(g, W / 2, H / 2, H * .34, a, b); else logoStack(g, W / 2, H / 2, H * .78, a, b); }));
  const frame = new Pile(), grey = rgb(0x2a2d33); for (const x of [-w * .32, w * .32]) frame.box(x - .1, x + .1, -1.5, foot + .4, -.22, -.04, grey); frame.box(-w / 2 - .08, w / 2 + .08, foot - .08, foot + h + .08, -.14, -.01, grey, { bottom: true });
  const face = new THREE.PlaneGeometry(w, h).translate(0, foot + h / 2, .01), M = new THREE.Matrix4(), steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 });
  const at = ([x, y, z, r]) => M.makeRotationY(r).setPosition(x, y, z).clone();
  const put = (g, m, list) => { if (!list.length) return; const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => o.setMatrixAt(i, at(p))); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); };
  put(frame.geometry(), steel, places); shapes.forEach((map, k) => put(face, new THREE.MeshStandardMaterial({ map, roughness: .7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .16 }), places.filter((_, i) => i % 3 === k)));
  if (boxes) for (const [x, , z, r] of places) for (const k of [-1, 1]) { const px = x + Math.cos(r) * k * w * .32, pz = z - Math.sin(r) * k * w * .32; boxes.push({ x0: px - .18, x1: px + .18, z0: pz - .18, z1: pz + .18 }); }
}

// A sticker that follows the bodywork: a grid of points thrown at `target` from `from` along `dir`.
// `right` is the reading direction; w and h are in metres.
export function sticker(target, { from, dir, right, w, h, draw, size = 512, nx = 28, ny = 10, lift = .0035, material = {} }) {
  const D = new THREE.Vector3(...dir).normalize(), X = new THREE.Vector3(...right).normalize(), Y = new THREE.Vector3().crossVectors(D, X).multiplyScalar(-1), O = new THREE.Vector3(...from), ray = new THREE.Raycaster(), p = new THREE.Vector3();
  const P = [], U = [], I = [], hit = [], old = target.material.side; target.updateMatrixWorld(true); target.material.side = THREE.DoubleSide;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    p.copy(O).addScaledVector(X, (i / nx - .5) * w).addScaledVector(Y, (.5 - j / ny) * h); ray.set(p, D); const f = ray.intersectObject(target, false)[0]; hit.push(!!f);
    const q = f ? f.point : p; P.push(q.x - D.x * lift, q.y - D.y * lift, q.z - D.z * lift); U.push(i / nx, 1 - j / ny);
    if (i < nx && j < ny) { const a = j * (nx + 1) + i; I.push([a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2]); }
  }
  target.material.side = old; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I.filter(q => q.every(k => hit[k])).flat()); g.computeVertexNormals();
  const map = paint(size, Math.round(size * h / w), draw), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .22, transparent: true, roughness: .45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...material }));
  m.renderOrder = 3; m.castShadow = false; m.receiveShadow = true; return m;
}
