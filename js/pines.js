// A pine forest along a race track: tall bare trunks, rusty towards the top, with a loose crown of needles.
// Every square of forest is one mesh. Near the car it uses a detailed tree, further away a simple one.
import * as THREE from 'three';
import { rnd } from './maths.js';

const CELL = 72, NEAR = 85, LOW = 190, SEEN = 620;          // how far away trees are detailed, undergrowth is drawn and trees are drawn at all
function needles() {
  const R = rnd(31), c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.lineCap = 'round';
  // Tufts of needles on thin twigs. The corner stays solid white: trunks take their colour from there.
  for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 92, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r; for (let k = 0; k < 34; k++) { const t = R() * 6.28, l = 16 + R() * 17, v = 105 + R() * 135 | 0; g.strokeStyle = `rgb(${v},${v},${v * .86 | 0})`; g.lineWidth = 2.1 + R() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); } }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 12, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// `sides` and `cards` set how detailed the tree is. It is one metre tall, and each one is stretched to its real height.
function pine(seed, sides, clumps, cards, big) {
  const R = rnd(seed), P = [], Nn = [], U = [], K = [], I = [], H = 20, bark = new THREE.Color(0x4b3a30), rust = new THREE.Color(0xa8663a), mix = new THREE.Color(), lean = y => Math.sin(y * .22 + seed) * .16;
  const rings = sides > 4 ? [[-.6, .25], [1.2, .2], [7, .165], [12, .13], [18.6, .05]] : [[-.6, .22], [9, .15], [17.5, .06]];
  rings.forEach(([y, r], k) => { for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2; P.push(lean(y) + Math.cos(a) * r, y, Math.sin(a) * r); Nn.push(Math.cos(a), 0, Math.sin(a)); U.push(.015, .985); mix.copy(bark).lerp(rust, Math.min(1, Math.max(0, (y - 3) / 7))); K.push(mix.r, mix.g, mix.b); if (k && i < sides) { const q = P.length / 3 - 1, o = q - sides - 1; I.push(o, q, o + 1, o + 1, q, q + 1); } } });
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let c = 0; c < clumps; c++) {
    const f = c / (clumps - 1), y = 11.8 + f * 7, turn = c * 2.4 + seed, out = (1 - f) * 1.5 * (.6 + R() * .6) + .15, cx = lean(y) + Math.cos(turn) * out, cz = Math.sin(turn) * out, r = 1.15 + (1 - Math.abs(f - .45)) * .55;
    if (sides > 4 && out > .5) { const o = P.length / 3, x0 = lean(y - .8); for (const [x, yy, z] of [[x0, y - .85, 0], [x0, y - .72, 0], [cx, y, cz]]) { P.push(x, yy, z); Nn.push(-Math.sin(turn), .3, Math.cos(turn)); U.push(.015, .985); K.push(rust.r * .8, rust.g * .8, rust.b * .8); } I.push(o, o + 1, o + 2); }
    for (let k = 0; k < cards; k++) {
      v.set(R() - .5, (R() - .4) * .8, R() - .5).normalize(); const d = r * (.3 + R() * .5), s = big * (.8 + R() * .35), o = P.length / 3; a.set(R() - .5, R() - .5, R() - .5).cross(v).normalize(); b.crossVectors(v, a).lerp(v, (R() - .5) * .9).normalize();
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(cx + v.x * d + (a.x * i + b.x * j) * s, y + v.y * d * .7 + (a.y * i + b.y * j) * s * .75, cz + v.z * d + (a.z * i + b.z * j) * s); Nn.push(v.x * .8, v.y * .7 + .45, v.z * .8); U.push(i < 0 ? .06 : .97, j < 0 ? .03 : .94); const l = .62 + .4 * Math.max(0, v.y) + .2 * f; K.push(.070 * l, .118 * l, .040 * l); }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  for (let i = 0; i < P.length; i++) P[i] /= H;
  const g = new THREE.BufferGeometry(); for (const [n, l, w] of [['position', P, 3], ['normal', Nn, 3], ['uv', U, 2], ['color', K, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, w)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

// Undergrowth: a low heap of the same needle cards, a metre high.
function bush() {
  const R = rnd(77), P = [], Nn = [], U = [], K = [], I = [];
  for (let k = 0; k < 11; k++) { const a = k * 2.4, d = .1 + R() * .75, y = .28 + R() * .42, t = R() * 3.1, s = .42 + R() * .2, x = Math.cos(a) * d, z = Math.sin(a) * d, o = P.length / 3, l = .7 + y * .6; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + Math.cos(t) * i * s, y + j * s, z + Math.sin(t) * i * s); Nn.push(x * .7, .8, z * .7); U.push(i < 0 ? .06 : .97, j < 0 ? .03 : .94); K.push(.085 * l, .125 * l, .035 * l); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); for (const [n, l, w] of [['position', P, 3], ['normal', Nn, 3], ['uv', U, 2], ['color', K, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, w)); g.setIndex(I); return g;
}

// `C` is a plan made by circuit-kit.js; `signs` are the boards [x, y, z, turn] that must stay in sight. Returns a function that is told where the car is.
export function buildPines(group, C, signs) {
  const { probe, STANDS, LEN, BOUNDS } = C, R = rnd(616), cells = new Map(), map = needles();
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .38, roughness: .9, side: THREE.DoubleSide, envMapIntensity: .7 });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };       // the same light on both sides of a card
  const put = (x, z) => {
    const { l, past } = probe(x, z); if (past < 3.2 || past > 105 || past > 42 && R() > .5) return;
    if (STANDS.some(s => Math.abs(((l.s - s + LEN * 1.5) % LEN) - LEN / 2) < 95) && past < 38) return;       // room for the pits and the grandstand
    if (C.KART && x > -64 && x < 108 && z > -75 && z < 178 && R() > .06) return;                                // the open ground of the go-kart track
    if (signs.some(([a, , b, h]) => { const dx = x - a, dz = z - b, f = dx * Math.sin(h) + dz * Math.cos(h); return f > -2.5 && f < 26 && Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < 8; })) return;
    const id = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); if (!cells.has(id)) cells.set(id, []); cells.get(id).push([x, z, 15 + R() * 8, R() * 6.28, R()]);
  };
  const STEP = 5.4, M = 110; for (let x = BOUNDS.x0 - M; x < BOUNDS.x1 + M; x += STEP) for (let z = BOUNDS.z0 - M; z < BOUNDS.z1 + M; z += STEP) put(x + (R() - .5) * 5, z + (R() - .5) * 5);
  const near = [pine(3, 7, 9, 9, .95), pine(8, 7, 10, 8, 1)], far = [pine(3, 3, 9, 3, 1.1), pine(8, 3, 9, 3, 1.12)], shrub = bush(), list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), k3 = new THREE.Vector3(), c = new THREE.Color();
  let k = 0; for (const trees of cells.values()) {
    const kind = k++ % 2, o = new THREE.InstancedMesh(far[kind], mat, trees.length); let x0 = 0, z0 = 0;
    trees.forEach(([x, z, h, turn, r], i) => { x0 += x / trees.length; z0 += z / trees.length; o.setMatrixAt(i, m4.compose(p.set(x, C.groundY(x, z) - .05, z), q.setFromAxisAngle(Y, turn), k3.set(h * (.95 + r * .25), h, h * (.95 + r * .25)))); o.setColorAt(i, c.setRGB(.86 + r * .3, .9 + ((r * 7) % 1) * .2, .85 + ((r * 13) % 1) * .2)); });
    const low = trees.filter(t => t[4] < .55), b = new THREE.InstancedMesh(shrub, mat, low.length * 2);
    low.forEach(([x, z, , turn, r], i) => { for (const e of [0, 1]) { const a = turn + e * 2.6, d = 1.1 + r * 2, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, w = 1.5 + ((r * 31 + e * .4) % 1) * 1.6, clear = C.outside(bx, bz) > w * 1.2 + .4 ? w : 0; b.setMatrixAt(i * 2 + e, m4.compose(p.set(bx, C.groundY(bx, bz) - .15, bz), q.setFromAxisAngle(Y, a), k3.set(clear, .8 + ((r * 17 + e * .5) % 1) * 1.6, clear))); b.setColorAt(i * 2 + e, c.setRGB(.8 + r * .8, .9 + r * .4, .8)); } });
    b.receiveShadow = true; b.computeBoundingSphere(); group.add(b);
    o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); list.push({ o, b, x: x0, z: z0, kind });
  }
  return (x, z) => { for (const t of list) { const away = Math.hypot(t.x - x, t.z - z); t.b.visible = away < LOW; t.o.visible = away < SEEN; const close = away < NEAR + (t.close ? 8 : 0); if (close === !!t.close) continue; t.close = close; t.o.geometry = (close ? near : far)[t.kind]; t.o.castShadow = close; } };
}
