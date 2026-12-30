// Race tracks: dry asphalt, red and white kerbs, gravel traps, barriers, a grandstand and pits at sunset.
import * as THREE from 'three';
import { surface, noiseTex } from './surfaces.js';
import { Pile, rgb } from './city-mesh.js';
import { buildTrees, trafficCones } from './city.js';
import { clamp, lerp, rnd } from './maths.js';
import { buildPines } from './pines.js';
import { railBoards, billboards, logoLine, paint as picture, BLACK, COPPER, CREAM } from './brand.js';

// `C` is a plan made by circuit-kit.js.
export function circuitBuilder(C) {
const { HALF, KERB, N, LEN, DS, START, locate, beside, pathAt, dirAt, barrier, groundY } = C;
// Every road that is drawn: the whole lap, and any second way, such as a joker lap: [plan, first metre, last metre].
const BRANCH = C.BRANCHES, WAYS = [[C, 0, N], ...(BRANCH ?? []).map(b => [b.plan, Math.floor(b.from / b.plan.DS), Math.ceil(b.to / b.plan.DS)])], JOKER = BRANCH?.find(b => b.joker);
const V = (x, y, z) => new THREE.Vector3(x, y, z), GL = v => v.toFixed(3);

function mesh(group, geometry, material, { cast = false, ground = false } = {}) { const o = new THREE.Mesh(geometry, material); o.castShadow = cast; o.receiveShadow = true; if (ground) o.userData.ground = true; group.add(o); return o; }
// A ribbon along the track in chunks, so parts out of sight are not drawn. `row(i)` gives [x, y, z, ...extra] for each column.
function ribbon(group, material, columns, row, extra, options, per = 60, first = 0, end = N) {
  for (let from = first; from < end; from += per) {
    const m = Math.min(per, end - from), P = [], E = [], I = [];
    for (let i = 0; i <= m; i++) for (const p of row(from + i)) { P.push(p[0], p[1], p[2]); E.push(...p.slice(3)); }
    for (let i = 0; i < m; i++) for (let j = 0; j < columns - 1; j++) { const a = i * columns + j, b = a + columns; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (extra) g.setAttribute('road', new THREE.Float32BufferAttribute(E, extra)); g.setIndex(I); g.computeVertexNormals();
    mesh(group, g, material, options);
  }
}

// ---------- Asphalt ----------
// Packed gravel: sandy, with stones, darker and smoother where the wheels run, and earth thrown to the sides.
const DIRT = `float rut = exp(-(abs(q) - .8) * (abs(q) - .8) * 2.2) * .7 + exp(-q * q / 7.) * .3, bank = smoothstep(2.6, 5.6, a + (mid.b - .5) * 1.8);
    vec3 soil = mix(vec3(.25, .175, .105), vec3(.36, .275, .18), big.g * .5 + mid.r * .5) * mix(1., (.5 + .85 * stone.a) * (.78 + .4 * mid.g) * (.8 + .4 * fine), wNoise);
    soil *= 1. - .42 * rut * (.5 + .7 * run) * wNoise; soil = mix(soil, vec3(.42, .33, .225) * (.55 + .8 * stone.a), bank * .5 * wNoise); col = mix(col, soil, loose);
    float tracked = (1. - loose) * smoothstep(.5, .75, mid.r * .5 + fine * .5) * ${GL(.35)}; col = mix(col, vec3(.21, .16, .105), tracked * wNoise);`;
function asphalt(group, [P, first, end]) {
  const START = P.START, second = P !== C, gravel = P.LOOSE.map(([a, b]) => `smoothstep(${GL(a - 1)}, ${GL(a + 1)}, s + edgeOf) * (1. - smoothstep(${GL(b - 1)}, ${GL(b + 1)}, s + edgeOf))`);
  const m = surface('circuit-' + P.NAME, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), `
    vec2 w = vW.xz; float flatUp = 1., d = vR.x, s = vR.y, a = abs(d), q = d - vR.z, fw = fwidth(d) + .004;
    vec4 big = texture2D(noiseTex, w / 57.), mid = texture2D(noiseTex, w / 9. + .3), stone = texture2D(stoneTex, w / 1.1), crack = texture2D(crackTex, w / 21.);
    float near = exp(-length(vViewPosition) * .05), run = texture2D(noiseTex, vec2(d / 2.6, s / 140.)).g, fine = texture2D(noiseTex, vec2(d / .9, s / 60. + .4)).b;
    // Rubber lies thickest on the line good drivers take, in two bands a car's width apart.
    float rubber = exp(-q * q / 5.) * .45 + exp(-(abs(q) - .78) * (abs(q) - .78) * 9.) * .55; rubber *= (.55 + .6 * run) * (.7 + .5 * fine);
    float slab = step(.5, fract(s / 260.)), seam = 1. - smoothstep(.02, .02 + fw, abs(d - .15)), old = smoothstep(.5, .8, big.g * .6 + mid.r * .4);
    vec3 col = vec3(.105, .102, .104) * mix(1., (.70 + .5 * big.r) * (.82 + .34 * mid.g) * mix(.86, 1.08, slab), wNoise);
    col = mix(col, vec3(.165, .155, .148), old * .45 * wNoise);
    col *= mix(1., .56 + 1.0 * stone.a * (.35 + .65 * stone.b), wNormal * (.3 + .7 * near)); col *= 1. - .6 * crack.a * wNormal * old; col *= 1. - .35 * seam * wNoise;
    col = mix(col, vec3(.026, .025, .027), min(rubber, .86) * wNoise);
    // White lines: both edges, the start line and the boxes of the grid.
    float worn = 1. - .45 * smoothstep(.45, .8, mid.b * .6 + stone.b * .4), paint = smoothstep(${GL(HALF - .42)} - fw, ${GL(HALF - .42)}, a) * (1. - smoothstep(${GL(HALF - .22)}, ${GL(HALF - .22)} + fw, a));
    float back = ${GL(START)} - s, fs = fwidth(s) + .004;
    if (back > 0. && back < ${C.GRID ? '0.' : '72.'}) { float row = floor(back / 8.), side = mod(row, 2.) * 2. - 1., f = back - row * 8., x = abs(d - side * 3.6);
      paint = max(paint, (1. - smoothstep(.12, .12 + fs, abs(f - .5))) * (1. - smoothstep(1.25, 1.25 + fw, x))); paint = max(paint, (1. - smoothstep(.05, .05 + fw, abs(x - 1.2))) * step(.4, f) * step(f, 1.6)); }
    if (back < 0. && back > -1.5 && a < ${GL(HALF - .42)}) { vec2 g = floor(vec2(d, back) / .5); float k = mod(g.x + g.y, 2.); paint = k; col = mix(col, vec3(.02), .8 * (1. - k)); }
    paint *= worn;${second ? ' paint = 0.;' : ''} float edgeOf = (mid.g - .5) * 5. + (stone.b - .5) * 1.2, loose = ${gravel.join(' + ') || '0.'}; paint *= 1. - loose; col = mix(col, vec3(.62, .61, .58), paint);
    ${gravel.length ? DIRT : ''}
    diffuseColor.rgb *= col;`, `
    { vec2 e = (stone.rg * 2. - 1.) * near * (1. + .7 * loose) * (1. - .6 * paint) * (1. - .45 * min(rubber, 1.)) + (crack.rg * 2. - 1.) * old * .9 * (1. - loose); vec3 n = normalize(vec3(e.x * wNormal, 1., e.y * wNormal)); normal = normalize((viewMatrix * vec4(n, 0.)).xyz); }`, `
    roughnessFactor = mix(.9, mix(mix(.88, .58, min(rubber, 1.) * (1. - loose)), .6, paint), wRough);`, `
    outgoingLight += lampLight(vW) * diffuseColor.rgb;`, { vertHead: '\nattribute vec3 road; varying vec3 vR;', vert: 'vR = road;', fragHead: '\nvarying vec3 vR;' });
  const D = [-HALF, -HALF + 1, -5, -2.5, 0, 2.5, 5, HALF - 1, HALF];
  ribbon(group, m, D.length, i => { const s = i * P.DS; return D.map(d => { const [x, z] = P.beside(s, d); return [x, (P.inGap(s) ? P.base(x, z) : P.roadY(s)) - (second ? .006 : 0), z, d, s, P.lineAt(s)]; }); }, 3, { ground: true }, 60, first, end);
}

// ---------- Kerbs ----------
// True where another of the ways runs over a place beside this one.
const onRoadOf = (P, x, z) => WAYS.some(([O, a, b]) => { if (O === P) return false; const l = O.locate(x, z); return Math.abs(l.d) < HALF + .2 && (O === C || l.s > a * O.DS && l.s < b * O.DS); });
function kerbs(group, [P, first, end]) {
  const m = surface('kerb', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, side: THREE.DoubleSide }), `
    if (vR.z < .5) discard;
    vec2 w = vW.xz; float flatUp = 1., fs = fwidth(vR.y) + .002, f = abs(fract(vR.y / 2.4) - .5) * 2.4; vec4 mid = texture2D(noiseTex, w / 4.), stone = texture2D(stoneTex, w / 1.1);
    float white = smoothstep(.6 - fs, .6 + fs, f), dirt = smoothstep(.35, .85, mid.r * .55 + .45 * texture2D(noiseTex, vec2(vR.x / 1.2, vR.y / 30.)).g) * (1. - .55 * vR.x / ${GL(KERB)});
    vec3 col = mix(vec3(.52, .022, .014), vec3(.66, .64, .60), white); col *= mix(1., .8 + .3 * stone.a, wNormal); col = mix(col, vec3(.045, .042, .042), dirt * .8 * wNoise);
    diffuseColor.rgb *= col;`, `
    { vec2 e = (stone.rg - .5) * .5 * wNormal; normal = normalize(normal + (viewMatrix * vec4(e.x, 0., e.y, 0.)).xyz); }`, 'roughnessFactor = mix(.8, .5 + .3 * dirt, wRough);', 'outgoingLight += lampLight(vW) * diffuseColor.rgb;', { vertHead: '\nattribute vec3 road; varying vec3 vR;', vert: 'vR = road;', fragHead: '\nvarying vec3 vR;' });
  const Q = [0, .2, .4, .6, .8, 1.05, 1.15, KERB];
  for (const side of [-1, 1]) ribbon(group, m, Q.length, i => { const s = i * P.DS, k = BRANCH && side && onRoadOf(P, ...P.beside(s, side * (HALF + .6))) ? 0 : P.kerbAt(s, side); return (side > 0 ? Q : [...Q].reverse()).map(q => { const [x, z] = P.beside(s, side * (HALF + q)); return [x, P.base(x, z) + P.kerbY(q) * k + (q ? .004 : 0), z, q, s, k]; }); }, 3, { ground: true }, 60, first, end);
}

// ---------- Grass and gravel ----------
const BOX = C.AREA ? { x0: C.BOUNDS.x0 - 20, z0: C.BOUNDS.z0 - 20, w: C.BOUNDS.x1 - C.BOUNDS.x0 + 40, h: C.BOUNDS.z1 - C.BOUNDS.z0 + 40 } : { x0: -250, z0: -190, w: 500, h: 384 };      // the area the picture of the track covers, in metres
// How paved the ground is beside the road, where a plan has a go-kart track there: 1 on it, 0 a little further away.
function paved(x, z) {
  let near = 99; for (const way of C.KART) for (let i = 1; i < way.length; i++) { const [a, b] = way[i - 1], [c, d] = way[i], u = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); near = Math.min(near, Math.hypot(x - a - (c - a) * u, z - b - (d - b) * u)); }
  if (C.OLD) for (let i = 1; i < C.OLD.length; i++) { const [a, b] = C.OLD[i - 1], [c, d] = C.OLD[i], u = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); near = Math.min(near, Math.hypot(x - a - (c - a) * u, z - b - (d - b) * u) - 2.4); }
  return clamp(4.6 - near, 0, 1);
}
function plan() {                                       // distance to the road, gravel, distance past the barrier, mowing stripes
  const cell = C.AREA > 600 ? .9 : .55, W = C.AREA ? Math.round(BOX.w / cell) : 1000, H = C.AREA ? Math.round(BOX.h / cell) : 768, d = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const x = BOX.x0 + (i + .5) * BOX.w / W, z = BOX.z0 + (j + .5) * BOX.h / H, p = C.probe(x, z);
    d[k] = half(p.a); d[k + 1] = half(p.gravel); d[k + 2] = half(p.past); d[k + 3] = half(C.KART ? paved(x, z) : 0);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function land(group) {
  const m = surface('grass-' + C.NAME, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), `
    vec2 w = vW.xz, uvP = (w - vec2(${GL(BOX.x0)}, ${GL(BOX.z0)})) / vec2(${GL(BOX.w)}, ${GL(BOX.h)}); vec4 pl = texture2D(planTex, uvP); float flatUp = 1.;
    if (pl.r < ${GL(HALF - .06)}) discard;
    vec4 big = texture2D(noiseTex, w / 61.), mid = texture2D(noiseTex, w / 8.3), sm1 = mix(texture2D(noiseTex, w / 1.7), texture2D(noiseTex, mat2(.8, .6, -.6, .8) * w / 4.3 + .2), .5), stone = texture2D(stoneTex, w / 1.6); float near = exp(-length(vViewPosition) * .035);
    float gravel = smoothstep(.38, .62, pl.g + (sm1.g - .5) * .5), wild = smoothstep(0., 6., pl.b), mow = step(.5, fract(pl.r / 4.4)) * (1. - wild);
    vec3 grass = mix(vec3(.050, .078, .020), vec3(.105, .115, .034), big.g * .55 + mid.r * .45); grass = mix(grass, vec3(.165, .135, .060), .55 * smoothstep(.55, .85, big.b * .6 + mid.g * .4));
    grass *= mix(1., (.55 + .9 * sm1.b) * (.7 + .6 * sm1.r), wNoise * (.4 + .6 * near)) * (.92 + .16 * mow); grass = ${C.PINES ? 'mix(grass, mix(vec3(.115, .078, .040), vec3(.070, .082, .026), smoothstep(.35, .7, big.r * .5 + mid.b * .5)) * (.6 + .8 * sm1.b), wild * .85)' : 'mix(grass, grass * vec3(.70, .74, .66), wild * .6)'};
    float dust = (1. - smoothstep(${GL(HALF + .2)}, ${GL(HALF + 1.7)}, pl.r + (mid.g - .5) * 1.4)); grass = mix(grass, vec3(.130, .105, .072), dust * .75 * wNoise);
    vec3 pebble = vec3(.40, .315, .215) * mix(1., (.75 + .4 * mid.g) * (.45 + .95 * stone.a) , wNoise); float rake = sin(pl.r * 9. + mid.r * 3.) * near; pebble *= 1. + .10 * rake * wNormal;
    diffuseColor.rgb *= mix(grass, pebble, gravel);${C.KART ? ' diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.125, .12, .118) * (.62 + .5 * mid.g) * (.7 + .5 * stone.a), pl.a * (1. - gravel) * smoothstep(-1.5, .5, pl.b));' : ''}`, `
    { vec2 e = mix((sm1.rg - .5) * 1.7 + (texture2D(noiseTex, w / .53).rg - .5) * 1.6 * near, (stone.rg * 2. - 1.) * 1.3 * near + vec2((sm1.r - .5) * .5), gravel) * wNormal; vec3 g = normalize(vWN), n = normalize(g + vec3(e.x, 0., e.y)); normal = normalize((viewMatrix * vec4(n, 0.)).xyz); }`, 'roughnessFactor = .95;', `
    { vec3 toEye = normalize(cameraPosition - vW); outgoingLight += (1. - gravel) * diffuseColor.rgb * vec3(1.5, .95, .35) * skyWarm * pow(max(dot(-toEye, skySun), 0.), 4.) * .9; outgoingLight += lampLight(vW) * diffuseColor.rgb; }`,
    { uniforms: { planTex: { value: plan() } }, fragHead: '\nuniform sampler2D planTex;' });
  const S = C.AREA > 600 ? 4 : C.HILLS ? 3.5 : 5, NX = C.AREA ? Math.round(2 * (C.AREA + 20) / S) + 1 : 151, NZ = C.AREA ? NX : 137, P = new Float32Array(NX * NZ * 3), I = [];
  for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k++) { const x = (i - (NX - 1) / 2) * S, z = (j - (NZ - 1) / 2) * S, p = C.probe(x, z); P.set([x, C.base(x, z, p.l) + C.land(x, z, p.past) - .012, z], k * 3); if (i < NX - 1 && j < NZ - 1) I.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); if (C.AREA <= 600) { mesh(group, g, m, { ground: true }); return; }
  // A big area in squares that share their points, so those out of sight are not drawn.
  const Q = 40; for (let j0 = 0; j0 < NZ - 1; j0 += Q) for (let i0 = 0; i0 < NX - 1; i0 += Q) {
    const J = [], box = new THREE.Box3(), p = V(0, 0, 0); for (let j = j0; j < Math.min(NZ - 1, j0 + Q); j++) for (let i = i0; i < Math.min(NX - 1, i0 + Q); i++) { const k = j * NX + i; J.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1); for (const q of [k, k + NX + 1]) box.expandByPoint(p.fromArray(P, q * 3)); }
    const t = new THREE.BufferGeometry(); t.setAttribute('position', g.attributes.position); t.setAttribute('normal', g.attributes.normal); t.setIndex(J); t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); mesh(group, t, m, { ground: true });
  }
}
// Tufts of grass beside the road, only drawn near the car.
function tufts(group) {
  const R = rnd(515), P = [], Nn = [], K = [], I = [];
  for (let b = 0; b < 6; b++) { const a = b * 1.05 + .3, r = .05 + .10 * ((b * 7) % 5) / 5, h = .10 + .09 * ((b * 3) % 4) / 4, x = Math.cos(a) * r, z = Math.sin(a) * r, lx = Math.cos(a * 2.3) * .07, lz = Math.sin(a * 2.3) * .07, k = P.length / 3; P.push(x - lz * .16, 0, z + lx * .16, x + lz * .16, 0, z - lx * .16, x + lx, h, z + lz); Nn.push(0, 1, 0, 0, 1, 0, 0, 1, 0); K.push(.45, .45, .45, .45, .45, .45, 1.25, 1.25, 1.1); I.push(k, k + 1, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), cells = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), c = new THREE.Color(), len = 34;
  for (let s = 0; s < LEN; s += len) {
    const L = []; for (let i = 0; i < 1500; i++) { const q = s + R() * len, side = R() < .5 ? -1 : 1, e = C.edgeAt(q, side), d = HALF + .25 + R() * (e - HALF + 1.5); if (d < HALF + .2 + KERB * C.kerbAt(q, side) || C.gravelAt(q, side * d) > .25) continue; const at = beside(q, side * d); if (BRANCH && C.under(...at) !== 1) continue; L.push([...at, .75 + R() * .9, R()]); }
    if (!L.length) continue; const o = new THREE.InstancedMesh(g, m, L.length); L.forEach(([x, z, k, r], i) => { o.setMatrixAt(i, M.compose(V(x, C.base(x, z) - .02, z), Q.setFromAxisAngle(Y, r * 6.28), V(k, k, k))); o.setColorAt(i, c.setHSL(.17 + .08 * r, .48, .075 + .06 * ((r * 7) % 1))); });
    o.receiveShadow = true; o.computeBoundingSphere(); const [x, z] = pathAt(s + len / 2); group.add(o); cells.push({ x, z, o });
  }
  return (x, z) => { for (const k of cells) k.o.visible = Math.hypot(k.x - x, k.z - z) < 62; };
}

// ---------- Barriers ----------
function barriers(group, [P, first, end]) {
  const { N, DS, base, edgeAt } = P, hidden = ([x, z]) => BRANCH && C.outside(x, z) < -.05;                 // no barrier across the mouth of the other way
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: .42, metalness: .75, side: THREE.DoubleSide }), wave = [[.03, .22], [-.045, .30], [.02, .38], [-.045, .46], [.03, .55], [-.045, .65], [.02, .73], [-.045, .81], [.03, .89]];
  const post = new Pile(); post.box(-.05, .05, -.1, .92, .03, .15, [1, 1, 1]); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), one = V(1, 1, 1);
  const tyre = new THREE.LatheGeometry([[.17, .02], [.31, .01], [.33, .19], [.28, .235], [.33, .28], [.33, .43], [.28, .475], [.33, .52], [.31, .70], [.17, .70]].map(p => new THREE.Vector2(...p)), 9), rubber = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide }), black = new THREE.Color(0x17171a), red = new THREE.Color(0x9c1a10), white = new THREE.Color(0xc9c4ba);
  for (const side of [-1, 1]) {
    const line = Array.from({ length: N + 1 }, (_, i) => P.barrier(i % N * DS, side)), gone = line.map(hidden), out = line.map((_, i) => { const a = line[(i + N - 1) % N], b = line[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [side * (b[1] - a[1]) / l, -side * (b[0] - a[0]) / l]; });
    ribbon(group, steel, wave.length, i => { const [x, z] = line[i], [nx, nz] = out[i]; return wave.map(([o, y]) => [x + nx * (o + .06), gone[i] ? -1.2 : y + base(x, z), z + nz * (o + .06)]); }, 0, { cast: true }, 80, first, end);
    for (let from = first; from < end; from += 160) {
      const posts = [], stacks = [];
      for (let i = from; i < Math.min(end, from + 160); i++) { if (gone[i]) continue; const [x, z] = line[i], [nx, nz] = out[i], turn = Math.atan2(nx, nz); if (i % 3 === 0) posts.push([x + nx * .06, z + nz * .06, turn]); }
      // Stacks of tyres in front of the rail wherever there is a gravel trap.
      let last = null; for (let i = from; i < Math.min(end, from + 160); i++) { if (gone[i] || edgeAt(i * DS, side) < HALF + 11) { last = null; continue; } const p = [line[i][0] - out[i][0] * .34, line[i][1] - out[i][1] * .34]; if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < .68) continue; last = p; stacks.push([...p, i]); }
      const a = new THREE.InstancedMesh(post.geometry(), steel, posts.length); posts.forEach(([x, z, r], i) => a.setMatrixAt(i, M.compose(V(x, C.base(x, z), z), Q.setFromAxisAngle(Y, r), one))); a.castShadow = a.receiveShadow = true; a.computeBoundingSphere(); group.add(a);
      if (stacks.length) { const b = new THREE.InstancedMesh(tyre, rubber, stacks.length); stacks.forEach(([x, z, k], i) => { b.setMatrixAt(i, M.compose(V(x, C.base(x, z), z), Q.setFromAxisAngle(Y, k * 1.7), V(1, 1.15, 1))); const q = k % 24; b.setColorAt(i, q < 8 ? black : q < 16 ? red : white); }); b.castShadow = b.receiveShadow = true; b.computeBoundingSphere(); group.add(b); }
    }
  }
}

// ---------- Start gantry, pits, grandstand, boards, lights ----------
function buildings(group, lamps, boxes, signs) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .75, ...o }), paint = std({ vertexColors: true, side: THREE.DoubleSide }), R = rnd(77);
  const place = (s, d, face = 0) => { const o = new THREE.Group(), [x, z] = beside(s, d), [tx, tz] = dirAt(s); o.position.set(x, C.base(x, z), z); o.rotation.y = Math.atan2(tx, tz) + face; group.add(o); return o; };   // z runs along the track, x to the left
  const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  // Boxes follow the compass, so along a straight that runs at an angle a long building is made of short ones.
  const solid = (s, d, w, l) => { const n = Math.min(...dirAt(s).map(Math.abs)) < .06 ? 1 : Math.ceil(l / 3); for (let k = 0; k < n; k++) { const m = -l + (2 * k + 1) * l / n, pts = [[-w, -l / n], [w, -l / n], [w, l / n], [-w, l / n]].map(([a, b]) => beside(s + m + b, d + a)); boxes.push({ x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), z0: Math.min(...pts.map(p => p[1])), z1: Math.max(...pts.map(p => p[1])) }); } };
  // Gantry over the line, readable as you drive towards it.
  { const g = place(START + .8, 0), p = new Pile(), W = HALF + 5.9, grey = rgb(0x2a2d33);
    for (const k of [-1, 1]) { p.box(k * W - .28, k * W + .28, 0, 7.6, -.28, .28, grey); p.box(k * W - .55, k * W + .55, 0, .35, -.55, .55, rgb(0x77736c)); }
    p.box(-W, W, 5.6, 5.8, -.3, .3, grey); p.box(-W, W, 7.35, 7.6, -.3, .3, grey); for (let x = -W; x < W - .5; x += 1.5) p.box(x, x + .1, 5.8, 7.35, -.05, .05, grey);
    p.box(-1.9, 1.9, 4.75, 5.55, -.32, .1, rgb(0x0c0c0e)); add(g, p.geometry(), paint);
    const t = picture(2048, 256, (c, w, h) => { c.fillStyle = '#12151c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff5a3c'; c.fillRect(0, h - 22, w, 22); for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#f4efe6' : '#12151c'; c.fillRect(i * 58, j * 58, 58, 58); c.fillRect(w - 406 + i * 58, j * 58, 58, 58); } c.fillStyle = '#f4efe6'; c.font = '800 150px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; if (C.AREA) logoLine(c, w / 2, h / 2 - 8, h * .72, COPPER, CREAM); else c.fillText('POPCORN RING', w / 2, h / 2 - 6); });
    const face = std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .18 }), b = add(g, new THREE.PlaneGeometry(2 * W - 1, 1.5), face, 0, 6.57, -.33); b.rotation.y = Math.PI;
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .25, .1) }); for (let i = -2; i <= 2; i++) add(g, new THREE.SphereGeometry(.21, 14, 10).scale(1, 1, .4), red, i * .72, 5.15, -.34).castShadow = false; }
  // Pit building on the inside of the straight.
  if (C.PITS !== false) { const s = START + 22, d = -(HALF + 5) - 15, g = place(s, d), p = new Pile(), wall = rgb(0xb9b4aa), dark = rgb(0x23262c), L = 36; solid(s, d, 5, L);
    p.box(-5, 5, 0, 4.2, -L, L, wall); p.box(-4.2, 4.2, 4.2, 7.6, -L + 2, L - 2, wall); p.box(-5.4, 6.6, 7.6, 7.95, -L, L, dark); p.box(-5, 6.4, 4.2, 4.42, -L, L, dark); for (let z = -L + 1; z <= L - 1; z += 5.8) p.box(5, 5.25, 0, 4.2, z - .22, z + .22, dark); for (let z = -L; z <= L; z += 3) p.box(6.28, 6.34, 4.42, 5.4, z - .03, z + .03, rgb(0x8d9096)); p.box(6.27, 6.35, 5.36, 5.42, -L, L, rgb(0x8d9096));
    p.box(-6, 14.8, -.01, .012, -L - 12, L + 12, rgb(0x55555a)); add(g, p.geometry(), paint);
    const open = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, .78, .42) }), shut = std({ color: 0x9c1a10, roughness: .5 }), glass = std({ color: 0x1a2430, roughness: .26, metalness: .5 }); let k = 0;
    for (let z = -L + 3.9; z < L - 3; z += 5.8, k++) add(g, new THREE.BoxGeometry(.1, 3.1, 4.6), k % 3 === 1 ? open : shut, 5.02, 1.55, z).castShadow = false; add(g, new THREE.BoxGeometry(.1, 2.2, 2 * L - 6), glass, 4.22, 6, 0);
    for (const z of [-24, -6, 12]) { const [x, y] = beside(s + z, d + 9); lamps.push({ x, y: 5 + C.base(x, y), z: y }); } }
  // Grandstands on the outside, with people in them.
  for (const s of C.STANDS) { const own = C.STAND_AT, d = own ?? HALF + 5 + 4.5, g = place(s, d, own < 0 ? Math.PI : 0), p = new Pile(), L = 34, rows = 9, grey = rgb(0x8a8680), seat = [rgb(0x8e1d13), rgb(0x1f3f7a)]; solid(s, d + 5 * (Math.sign(own ?? 1)), 6, L);
    p.box(-.4, .1, 0, 1.6, -L, L, grey); for (let r = 0; r < rows; r++) { p.box(r * .95, r * .95 + .95, 0, 1.0 + r * .5, -L, L, grey); for (let b = 0; b < 6; b++) p.box(r * .95 + .45, r * .95 + .85, 1.0 + r * .5, 1.16 + r * .5, -L + b * 11.4 + .5, -L + b * 11.4 + 10.6, seat[(b + (r >> 2)) % 2]); }
    const top = rows * .95; p.box(top, top + .25, 0, 9.4, -L, L, rgb(0x6f6c68)); for (let z = -L; z <= L; z += 11.33) p.box(top - .1, top + .4, 0, 9.4, z - .15, z + .15, rgb(0x2a2d33)); p.quad([-1, 8.6, L + 1], [top + .6, 9.6, L + 1], [top + .6, 9.6, -L - 1], [-1, 8.6, -L - 1], rgb(0xc4c0b8)); p.box(-1.05, -.9, 8.3, 8.75, -L - 1, L + 1, rgb(0x9c1a10)); add(g, p.geometry(), paint);
    const body = new THREE.CapsuleGeometry(.17, .38, 1, 6), head = new THREE.SphereGeometry(.115, 6, 4), who = []; for (let r = 0; r < rows; r++) for (let z = -L + .8; z < L - .5; z += .62) if (R() < .62) who.push([r * .95 + .6 + R() * .08, 1.16 + r * .5, z + R() * .15, R()]);
    const A = new THREE.InstancedMesh(body, std({ color: 0xffffff }), who.length), B = new THREE.InstancedMesh(head, std({ color: 0xffffff }), who.length), M = new THREE.Matrix4(), c = new THREE.Color(); who.forEach(([x, y, z, r], i) => { A.setMatrixAt(i, M.makeTranslation(x, y + .33, z)); A.setColorAt(i, c.setHSL((r * 13) % 1, (r * 29) % 1 < .5 ? .08 : .55, .05 + .28 * ((r * 47) % 1))); B.setMatrixAt(i, M.makeTranslation(x, y + .83, z)); B.setColorAt(i, c.setHSL(.06, .4, .18 + .32 * ((r * 71) % 1))); }); for (const o of [A, B]) { o.receiveShadow = true; g.add(o); } }
  // Boards behind the rail, Rocket Bean and some made-up sponsors on the first track, and braking distances before the tight corners.
  const names = [['POPCORN EXHAUST', '#ff5a3c', '#1a0d08'], ['SIDEWAYS CLUB', '#f4efe6', '#1c2f66'], ['DRIFT 46', '#1d3fae', '#f4efe6'], ['HANDBRAKE OIL', '#f0b429', '#17130a']], made = C.AREA ? [] : names.map(([t, back, ink]) => std({ map: picture(1024, 160, (c, w, h) => { c.fillStyle = back; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.font = 'italic 800 112px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + 6); }) })), own = railBoards().map(map => std({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .08 })), ads = made.length ? made.flatMap((m, i) => [own[i % 3], m]) : own, backs = std({ color: 0x3a3c40 }), panel = new THREE.BoxGeometry(5.6, .9, .05), front = new THREE.PlaneGeometry(5.6, .9).translate(0, 0, .03), hung = ads.map(() => []);
  for (let s = 6, k = 0; s < LEN - 6; s += 6, k++) { for (const side of [-1, 1]) { if (C.edgeAt(s, side) > HALF + 6.5 && k % 3) continue; if ((k >> 2) % 3 === (side > 0 ? 0 : 1)) continue; const [x, z] = barrier(s, side, .45); if (BRANCH && C.outside(x, z) < .4) continue; const [x1, z1] = barrier(s + 1, side, .45), y = C.base(x, z), m = new THREE.Matrix4().makeRotationY(Math.atan2(x1 - x, z1 - z) + (side > 0 ? -Math.PI / 2 : Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(side * Math.atan(C.base(x1, z1) - y))).setPosition(x, 1.42 + y, z); hung[((k >> 2) + (side > 0 ? 1 : 0)) % ads.length].push(m); } }
  hung.forEach((list, k) => { for (const [g, m] of [[front, ads[k]], [panel, backs]]) { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); } });
  const count = [50, 100, 150].map(n => std({ map: picture(128, 160, (c, w, h) => { c.fillStyle = '#f4efe6'; c.fillRect(0, 0, w, h); c.fillStyle = '#14161b'; c.font = '800 74px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w / 2, h / 2); }) })), pole = new THREE.CylinderGeometry(.04, .04, 1.6, 6), sheet = new THREE.BoxGeometry(.9, 1.12, .05), number = new THREE.PlaneGeometry(.9, 1.12).rotateY(Math.PI);
  let calm = 0; for (let i = 0; i < N; i++) { const b = C.BEND[i]; if (Math.abs(b) < 1 / 60) { calm++; continue; } if (calm > 120) for (let k = 0; k < 3; k++) { const s = i * DS - 50 * (k + 1), side = -Math.sign(b); if (s < 5 || C.edgeAt(s, side) < 0 || C.looseAt(s) || C.onRamp(s, 4)) continue; const g = place(s, side * (C.edgeAt(s, side) - .9)); add(g, sheet, backs, 0, 1.75, 0); add(g, number, count[k], 0, 1.75, -.03); add(g, pole, backs, 0, .6, .05); } calm = 0; }
  // Floodlights.
  const mast = new Pile(), bulbs = new Pile(); mast.at(new THREE.CylinderGeometry(.09, .16, 11, 8), 0, 5.5, 0, rgb(0x54575c)); mast.box(-1.2, 1.2, 10.7, 11.5, -.08, .08, rgb(0x2a2d33)); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) bulbs.box(-1.1 + i * .58, -.64 + i * .58, 10.76 + j * .37, 11.08 + j * .37, .08, .13, [1, 1, 1]);
  const spots = []; for (let s = 30; s < LEN - 20; s += 78) if (!BRANCH || C.outside(...barrier(s, C.BEND[Math.round(s / DS) % N] > 0 ? 1 : -1, 1.6)) > 1) spots.push(s); const A = new THREE.InstancedMesh(mast.geometry(), paint, spots.length), B = new THREE.InstancedMesh(bulbs.geometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 4.3, 2.8) }), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  spots.forEach((s, i) => { const side = C.BEND[Math.round(s / DS) % N] > 0 ? 1 : -1, p = barrier(s, side, 1.6), [cx, cz] = pathAt(s); M.compose(V(p[0], C.base(...p), p[1]), Q.setFromAxisAngle(V(0, 1, 0), Math.atan2(cx - p[0], cz - p[1])), V(1, 1, 1)); A.setMatrixAt(i, M); B.setMatrixAt(i, M); lamps.push({ x: lerp(p[0], cx, .45), y: 7 + C.base(cx, cz), z: lerp(p[1], cz, .45) }); }); A.castShadow = true; A.frustumCulled = B.frustumCulled = false; group.add(A, B);
  // Big Rocket Bean boards behind the rail where a corner begins, turned to the cars that come up to it.
  { const list = []; let last = -200; for (let i = 0; i < N; i++) { const s = i * DS; if (Math.abs(C.BEND[i]) < 1 / 75 || s - last < 130 || Math.abs(s - START) < 90) continue;
      const side = -Math.sign(C.BEND[i]), t = s + 26, d = C.edgeAt(t, side) + 5, [x, z] = beside(t, side * d), [fx, fz] = pathAt(s - 45); if (C.outside(x, z) < 3) continue; last = s; list.push([x, C.groundY(x, z), z, Math.atan2(fx - x, fz - z)]); }
    billboards(group, list); signs.push(...list); }
  for (const j of C.RAMPS) { ramp(j, group, std, C); if (j.gap) vans(j, group, std); } for (const b of BRANCH ?? []) for (const j of b.plan.RAMPS) if (j.s > b.from && j.s < b.to) ramp(j, group, std, b.plan);
  if (C.GRID) {   // a striped wall at the far end of the start straight
    const P = C.GRID.plan, b = BRANCH.find(q => q.plan === P), s = b.from + 2, [x, z] = P.beside(s, 0), [tx, tz] = P.dirAt(s), g = new THREE.Group(), t = picture(1024, 96, (c, w, h) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#9c1a10' : '#e9e4da'; c.fillRect(i * w / 16, 0, w / 16, h); } }); g.position.set(x, 0, z); g.rotation.y = Math.atan2(tx, tz); group.add(g); add(g, new THREE.BoxGeometry(2 * HALF + 11, 1, .5), std({ map: t }), 0, .5, 0);
    for (let k = -5; k <= 5; k++) { const [px, pz] = P.beside(s, k * 2); boxes.push({ x0: px - 1, x1: px + 1, z0: pz - .8, z1: pz + .8, on: 'wall' }); } }
  if (C.SPLIT) {   // where the joker lap leaves the usual way: a board with arrows
    const [bx, bz] = JOKER.plan.pathAt(JOKER.from + 46), [cx, cz] = pathAt(C.SPLIT + 46), x = (bx + cx) / 2, z = (bz + cz) / 2, g = new THREE.Group(), [tx, tz] = dirAt(C.SPLIT); g.position.set(x, 0, z); g.rotation.y = Math.atan2(tx, tz) + Math.PI; group.add(g);
    const t = picture(1024, 512, (c, w, h) => { c.fillStyle = '#f4b52c'; c.fillRect(0, 0, w, h); c.fillStyle = BLACK; c.fillRect(24, 24, w - 48, h - 48); c.fillStyle = '#f4b52c'; c.font = '800 215px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JOKER', w / 2, 165, w - 120); for (let k = 0; k < 4; k++) { const u = 700 - k * 150; c.beginPath(); c.moveTo(u, 290); c.lineTo(u - 95, 370); c.lineTo(u, 450); c.lineTo(u + 60, 450); c.lineTo(u - 35, 370); c.lineTo(u + 60, 290); c.fill(); } });
    const o = add(g, new THREE.PlaneGeometry(3.2, 1.6), std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25, side: THREE.DoubleSide }), 0, 1.55, 0); o.castShadow = true; for (const k of [-1.4, 1.4]) add(g, new THREE.CylinderGeometry(.05, .05, 2.3, 8), std({ color: 0x2a2d33 }), k, 1.1, -.06); boxes.push({ x0: x - 1.3, x1: x + 1.3, z0: z - .2, z1: z + .2 }); }
}
// A jump: black sides with copper edges, arrows on the way up and an arch with its name.
function ramp(J, group, std, C) {
  const { beside, dirAt } = C, add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; }, place = (s, d) => { const o = new THREE.Group(), [x, z] = beside(s, d), [tx, tz] = dirAt(s); o.position.set(x, C.base(x, z), z); o.rotation.y = Math.atan2(tx, tz); group.add(o); return o; };
  const from = J.s + J.from, to = J.s + J.to, p = new Pile(), col = rgb(J.dirt ? 0x5a4129 : 0x161414), edge = rgb(J.dirt ? 0x86683f : 0xcf734f), side = (a, b, k) => { const quad = (y0, y1, c) => { const f = [[a[0], a[1] + y0(a), a[2]], [b[0], b[1] + y0(b), b[2]], [b[0], b[1] + y1(b), b[2]], [a[0], a[1] + y1(a), a[2]]]; if (k < 0) f.reverse(); p.quad(...f, c); }; quad(() => -.3, q => q[3] - .12, col); quad(q => q[3] - .12, q => q[3] + .02, edge); };
  // Two walls along the road; behind the lip of a gap they stop and go on at the landing ramp.
  if (!J.open) for (const k of [-1, 1]) for (const [s0, s1] of J.gap ? [[from, J.s], [J.s + J.gap, to]] : [[from, to]]) for (let s = s0; s < s1 - .01; s += 1) { const e = Math.min(s1, s + 1), [a, b] = [s, e].map(q => { const [x, z] = beside(q, k * (HALF + .02)); return [x, C.base(x, z), z, C.rampY(Math.max(s0 + .01, Math.min(s1 - .01, q)))]; }); if (a[3] + b[3] < .02) continue; side(a, b, k); }
  const o = new THREE.Mesh(p.geometry(), std({ vertexColors: true, side: THREE.DoubleSide })); o.castShadow = o.receiveShadow = true; group.add(o);
  // Paint on the road: arrows on the way up, or a stripe on the way up each bump.
  const paint = (map, s0, s1, half, rows, tiles = 1) => {
    const P = [], U = [], I = []; for (let r = 0; r <= rows; r++) for (const e of [1, -1]) { const s = s0 + (s1 - s0) * r / rows, [x, z] = beside(s, e * half); P.push(x, C.roadY(s) + .03, z); U.push(e > 0 ? 0 : tiles, r / rows); if (r < rows) { const k = r * 2; if (e > 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, std({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.receiveShadow = true; m.renderOrder = 1; group.add(m);
  };
  if (J.waves) { const t = picture(256, 64, (c, w, h) => { c.fillStyle = COPPER; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(i * 64, h); c.lineTo(i * 64 + 32, 0); c.lineTo(i * 64 + 64, 0); c.lineTo(i * 64 + 32, h); c.fill(); } }); t.wrapS = THREE.RepeatWrapping; for (let i = 0; i < J.waves; i++) paint(t, J.s + (i + .18) * J.long, J.s + (i + .27) * J.long, HALF - .6, 6, 6); }
  else if (!J.dirt) {   // the whole face of the ramp is painted, so it can be told from the road at speed: copper arrows on cream, and a striped lip
    const face = picture(1024, 1024, (c, w, h) => { c.fillStyle = '#e9e0d3'; c.fillRect(0, 0, w, h); c.fillStyle = COPPER; for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { const x = (k + .5) * w / 3, y = 150 + i * 270, u = w / 6 - 24; c.beginPath(); c.moveTo(x, y); c.lineTo(x + u, y + 130); c.lineTo(x + u, y + 230); c.lineTo(x, y + 100); c.lineTo(x - u, y + 230); c.lineTo(x - u, y + 130); c.fill(); }
      c.fillStyle = BLACK; c.fillRect(0, 0, w, 84); c.fillStyle = '#f4b52c'; for (let i = -1; i < 17; i++) { c.beginPath(); c.moveTo(i * 64, 84); c.lineTo(i * 64 + 50, 0); c.lineTo(i * 64 + 82, 0); c.lineTo(i * 64 + 32, 84); c.fill(); }
      c.globalCompositeOperation = 'destination-out'; c.filter = 'blur(5px)'; for (const x of [.27, .36, .64, .73]) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x * w - 16, 0, 32, h); } });   // worn where the wheels go
    paint(face, from + 1.5, J.s - .05, HALF - .1, 30);
  }
  if (!J.sign) return;
  const a = place(from - 16, 0), W = HALF + 2.6, q = new Pile(), grey = rgb(0x161414); for (const k of [-1, 1]) q.box(k * W - .3, k * W + .3, 0, 6.6, -.3, .3, grey); q.box(-W, W, 5, 6.6, -.25, .25, grey, { bottom: true }); add(a, q.geometry(), std({ vertexColors: true }));
  const sign = picture(2048, 170, (c, w, h) => { c.fillStyle = BLACK; c.fillRect(0, 0, w, h); logoLine(c, w * .27, h / 2, h * .76, COPPER, CREAM); c.fillStyle = COPPER; c.font = '800 118px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(J.sign, w * .76, h / 2 + 6, w * .4); });
  add(a, new THREE.PlaneGeometry(2 * W, 1.6), std({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: .2 }), 0, 5.8, -.27).rotation.y = Math.PI;
}
// The parked vans between two ramps, nose to tail across the road, and a striped board on the edge of the landing ramp.
function vans(J, group, std) {
  const H = J.roof, L = 2.55, side = new THREE.Shape([[-L, .42], [-L, H - .12], [-L + .12, H], [L - 1.55, H], [L - .85, 1.22], [L - .1, 1.0], [L, .85], [L, .42]].map(p => new THREE.Vector2(...p)));
  const body = new THREE.ExtrudeGeometry(side, { depth: 1.62, bevelThickness: .06, bevelSize: .03, bevelSegments: 2 }).translate(0, 0, -.81), rest = new Pile(), glass = rgb(0x10161d), black = rgb(0x0b0b0c), steel = rgb(0x8b8f96);
  const quad = pts => { for (const k of [-1, 1]) { const f = pts.map(([x, y]) => [x, y, k * .885]); if (k < 0) f.reverse(); rest.quad(...f, glass); } };
  quad([[L - 2.55, 1.18], [L - .98, 1.18], [L - 1.62, H - .16], [L - 2.55, H - .16]]); quad([[-L + 1.35, 1.18], [L - 2.7, 1.18], [L - 2.7, H - .16], [-L + 1.35, H - .16]]);
  rest.quad([L - .86, 1.26, .74], [L - .86, 1.26, -.74], [L - 1.52, H - .06, -.70], [L - 1.52, H - .06, .70], glass); rest.box(-L - .045, -L - .03, 1.15, H - .2, -.7, .7, glass);
  for (const [x, c] of [[L + .035, rgb(0xfff2d8)], [-L - .04, rgb(0xa01410)]]) for (const z of [-.62, .62]) rest.box(x - .015, x + .015, x > 0 ? .78 : .85, x > 0 ? .92 : 1.12, z - .14, z + .14, c);
  const wheel = new THREE.CylinderGeometry(.32, .32, .22, 18).rotateX(Math.PI / 2), hub = new THREE.CylinderGeometry(.18, .18, .24, 10).rotateX(Math.PI / 2); for (const x of [-L + .95, L - .9]) for (const z of [-.74, .74]) { rest.at(wheel, x, .32, z, black); rest.at(hub, x, .32, z, steel); }
  const paints = [0xf4efe6, 0xcf734f, 0x1d3fae, 0x2b2d31, 0xb9bec6, 0x8e1d13, 0xe0b02c, 0x2f6b4f].map(c => new THREE.Color(c)), rows = Math.floor((J.gap - .6) / 2.4), M = new THREE.Matrix4(), list = [], R = rnd(46);
  for (let r = 0; r < rows; r++) for (const d of [-5.5, 0, 5.5]) { const s = J.s + 1.7 + r * 2.4 + (R() - .5) * .12, [x, z] = beside(s, d + (R() - .5) * .25), [tx, tz] = dirAt(s); list.push([M.makeRotationY(Math.atan2(tx, tz) + (r % 2 ? 0 : Math.PI) + (R() - .5) * .03).setPosition(x, C.base(x, z), z).clone(), paints[Math.floor(R() * 8)]]); }
  const A = new THREE.InstancedMesh(body, std({ color: 0xffffff, roughness: .32, metalness: .15 }), list.length), B = new THREE.InstancedMesh(rest.geometry(), std({ vertexColors: true, roughness: .35 }), list.length); list.forEach(([m, c], i) => { A.setMatrixAt(i, m); A.setColorAt(i, c); B.setMatrixAt(i, m); }); for (const o of [A, B]) { o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); }
  const t = picture(1024, 128, (c, w, h) => { c.fillStyle = BLACK; c.fillRect(0, 0, w, h); c.fillStyle = COPPER; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(i * 128, h); c.lineTo(i * 128 + 96, 0); c.lineTo(i * 128 + 160, 0); c.lineTo(i * 128 + 64, h); c.fill(); } }), wall = std({ map: t });
  for (const [s, y1, turn] of [[J.s + J.gap - 1.04, J.roof, Math.PI], [J.s + 1.06, J.h, 0]]) { const [x, z] = beside(s, 0), [tx, tz] = dirAt(s), o = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, y1), wall); o.position.set(x, C.base(x, z) + y1 / 2, z); o.rotation.y = Math.atan2(tx, tz) + turn; o.receiveShadow = true; group.add(o); }
}

const woodsParts = {};
function woods(group) {
  const R = rnd(2024), parts = new Map(), CELL = 130;
  for (let i = 0, n = 0; i < (C.AREA ? 26000 : 9000) && n < (C.HILLS ? 850 : C.AREA ? 650 : 440); i++) {
    const x = (R() - .5) * (C.AREA ? 2 * C.AREA - 60 : 620), z = (R() - .5) * (C.AREA ? 2 * C.AREA - 120 : 540), l = locate(x, z), past = Math.abs(l.d) - C.edgeAt(l.s, l.d), size = 1.7 + R() * 1.4; if (past < 7 || C.outside(x, z) < 7) continue;
    if (C.STANDS.some(s => Math.abs(((l.s - s + LEN * 1.5) % LEN) - LEN / 2) < (s === C.STANDS[0] ? 85 : 45)) && past < 34) continue;               // room for the pits and the grandstand
    if (texelNoise(x, z) < (C.HILLS ? .36 : past < 60 && Math.abs(x) < (C.AREA ? 260 : 190) && Math.abs(z) < (C.AREA ? 190 : 130) ? .56 : .40)) continue;
    const id = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); if (!parts.has(id)) parts.set(id, []); parts.get(id).push([x, z, size, R() * 6.28]); n++;   // in squares, so those out of sight are not drawn
  }
  for (const p of parts.values()) buildTrees(group, p, { shared: woodsParts, random: rnd(99), ground: (x, z) => groundY(x, z) - 2, hue: [.17, .12, .46, .17] });
}
const texelNoise = (x, z) => { const d = noiseTex.image.data, u = ((Math.floor(x * 1.6) % 256) + 256) % 256, v = ((Math.floor(z * 1.6) % 256) + 256) % 256; return d[(v * 256 + u) * 4 + 1] / 255; };

function minimap(ctx, size) {
  const B = C.BOUNDS, scale = size / (Math.max(B.x1 - B.x0, B.z1 - B.z0) + 10), ox = size / 2 - (B.x0 + B.x1) / 2 * scale, oy = size / 2 - (B.z0 + B.z1) / 2 * scale, line = () => { ctx.beginPath(); C.PATH.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + x * scale, oy + z * scale)); ctx.closePath(); };
  const second = (colour, w) => { for (const b of BRANCH ?? []) { ctx.beginPath(); for (let s = b.from; s < b.to; s += 3) { const [x, z] = b.plan.pathAt(s); ctx[s > b.from ? 'lineTo' : 'moveTo'](ox + x * scale, oy + z * scale); } ctx.strokeStyle = colour ?? (b.joker ? '#e8402c' : '#d9d6d2'); ctx.lineWidth = w; ctx.stroke(); } };
  ctx.lineJoin = 'round'; second('#1c1424', 15); line(); ctx.strokeStyle = '#1c1424'; ctx.lineWidth = 19; ctx.stroke(); second(null, 8); line(); ctx.strokeStyle = '#d9d6d2'; ctx.lineWidth = 12; ctx.stroke();
  const a = beside(START, 9), b = beside(START, -9); ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ox + a[0] * scale, oy + a[1] * scale); ctx.lineTo(ox + b[0] * scale, oy + b[1] * scale); ctx.stroke();
  return { scale, ox, oy };
}

return async function build(group, renderer) {
  const lamps = [], boxes = [], pause = () => new Promise(r => setTimeout(r));     // short pauses keep the page alive while it builds
  for (const w of WAYS) { asphalt(group, w); kerbs(group, w); } await pause(); land(group); await pause(); const grass = tufts(group); await pause(); for (const w of WAYS) barriers(group, w); await pause(); const signs = []; buildings(group, lamps, boxes, signs); if (C.PINES) await pause(); const forest = C.PINES ? buildPines(group, C, signs, renderer) : (woods(group), null);
  // Cones mark where to turn in, just off the outside of the road.
  const at = []; for (let i = 0, was = false; i < N; i++) { const now = Math.abs(C.BEND[i]) > 1 / 50; if (now && !was) for (let k = 0; k < 4; k++) at.push(beside(i * DS - 14 + k * 3.2, -Math.sign(C.BEND[i]) * (HALF + 1.9))); was = now; }
  if (BRANCH) at.splice(0, Infinity, ...at.filter(p => ![0, 3].includes(C.under(...p)))); const coneMesh = trafficCones(at.length); group.add(coneMesh);
  return { boxes, circles: [], cones: at.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY, bounds: C.BOUNDS, minimap, spawn: C.SPAWN,
    dry: true, hills: C.HILLS, crowds: C.STANDS.map(s => beside(s, C.STAND_AT ?? HALF + 12)), under: C.under, outside: C.outside, track: C, mirrorNear: () => false, update(dt, x, z) { grass(x, z); forest?.(x, z); } };
}
}
