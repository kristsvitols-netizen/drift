// A pine forest along a race track: tall bare trunks, rusty towards the top, with an airy crown of needles in layers.
// Every square of forest is one mesh. Near the car it uses a detailed tree, then a simpler one, and from afar a picture of the tree that turns to the eye.
import * as THREE from 'three';
import { rnd } from './maths.js';
import { SUN_GLSL, WARM } from './sky.js';
import { particleUniforms } from './effects.js';
import { Greenery, leafMaterial, pineTwigs } from './foliage.js';

const CELL = 54, NEAR = 56, FAR = 130, CAST = 70, LOW = 190, SEEN = 620;     // how far away trees are detailed, are pictures, throw shadows; undergrowth is drawn; trees are drawn at all
const H = 20, KINDS = 3, BARK = new THREE.Color(0x54443a), RUST = new THREE.Color(0xa0694a), WOOD = new THREE.Color(0x7d5540);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Branches leave the trunk one above the other, each carrying a few flat clouds of twigs. The tree is one metre tall, and each one is stretched to its real height.
function pine(seed, fine) {
  const R = rnd(seed * 97 + 5), G = new Greenery(), lean = y => Math.sin(y * .2 + seed) * .2, bark = y => BARK.clone().lerp(RUST, Math.min(1, Math.max(0, (y - 4) / 7)));
  G.limb((fine ? [[-.6, .26], [1, .2], [6, .17], [11, .13], [15, .085], [19, .03]] : [[-.6, .23], [10, .15], [18.6, .04]]).map(([y, r]) => [lean(y), y, 0, r, bark(y)]), fine ? 8 : 4);
  const B = 19, low = 10.2 + (seed % 3) * .8, dir = V(), foot = V(), tip = V(), end = V(), centre = V();
  for (let b = 0; b < B; b++) {
    const f = b / (B - 1), y = low + (19 - low) * f ** .9, turn = b * 2.4 + seed + R() * .7, reach = (f < .12 ? 1.5 : 2.7 * Math.sin(Math.PI * (.22 + .72 * f))) * (.65 + R() * .6) + .25, rise = .12 + f * .75 + (R() - .5) * .3;
    tip.set(Math.cos(turn), rise, Math.sin(turn)).normalize(); foot.set(lean(y), y, 0); end.copy(foot).addScaledVector(tip, reach); centre.set(lean(y) + tip.x * reach * .35, y - .5, tip.z * reach * .35);
    if (fine) { const o = G.F.length; for (const [q, r] of [[foot, .05], [end, .012]]) for (const k of [-1, 0, 1]) G.point(at.set(q.x - tip.z * k * r, q.y + (k ? 0 : r * 1.6), q.z + tip.x * k * r), tip.x * .2, .8, tip.z * .2, -1.1, q.y, WOOD.r, WOOD.g, WOOD.b, 0); G.I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4, o + 2, o, o + 5, o, o + 3, o + 5); }
    const pads = reach > 1.5 ? 3 : 2;
    for (let p = 0; p < pads; p++) {
      const t = 1 - p * .34, light = (.62 + .38 * t) * (.70 + .42 * f), many = fine ? (p ? 2 : 3) : 1;
      for (let k = 0; k < many; k++) {
        const a = turn + (fine ? (k - 1) * .95 : (p % 2 ? .6 : -.4)) + (R() - .5) * .5, s = (1.25 + R() * .45) * (fine ? 1 : 1.5); dir.set(Math.cos(a), .28 + f * .5 + (R() - .5) * .5, Math.sin(a)).normalize();
        foot.set(lean(y), y, 0).addScaledVector(tip, reach * t).addScaledVector(dir, -s * .35); foot.y += (R() - .5) * .25;
        G.twig(foot, dir, s, s * 1.12, (k % 2 ? 1 : -1) * (.35 + R() * .5), R() * 4 | 0, centre, [light, light, light], { fold: fine ? .45 : 0, flex: 1 });
      }
    }
  }
  for (let k = 0, m = fine ? 6 : 4; k < m; k++) { const a = k / m * 6.28 + seed; dir.set(Math.cos(a) * .55, 1, Math.sin(a) * .55).normalize(); G.twig(foot.set(lean(18.6), 18.5 - k * .12, 0), dir, 1.35, 1.3, R() * 3, k % 4, centre.set(lean(18), 17.5, 0), [1.1, 1.1, 1.1], { fold: fine ? .4 : 0 }); }
  return G.geometry(H);
}
const at = V();
// The detailed tree and the simple one in one mesh. The simple one, at the end, also draws the shadow: nobody can tell, and shadows cost as much as the trees themselves.
function both(fine, plain) {
  const g = new THREE.BufferGeometry(), a = fine.index.count, b = plain.index.count, more = fine.attributes.position.count;
  for (const k in fine.attributes) { const f = fine.attributes[k], q = new Float32Array(f.array.length + plain.attributes[k].array.length); q.set(f.array); q.set(plain.attributes[k].array, f.array.length); g.setAttribute(k, new THREE.BufferAttribute(q, f.itemSize)); }
  g.setIndex([...fine.index.array, ...Array.from(plain.index.array, i => i + more)]); g.boundingSphere = fine.boundingSphere.clone(); g.userData = { fine: [0, a], plain: [a, b] }; g.setDrawRange(0, a); return g;
}

// Undergrowth: young twigs that stand up and out in a low heap, a metre high.
function bush() {
  const R = rnd(77), G = new Greenery(), dir = V(), foot = V(), centre = V(0, -.4, 0);
  for (let k = 0; k < 13; k++) { const a = k * 2.4, d = Math.sqrt(k / 13) * .62, l = .75 + R() * .35; dir.set(Math.cos(a) * (.25 + d), 1 - d * .5, Math.sin(a) * (.25 + d)).normalize(); G.twig(foot.set(Math.cos(a) * d, -.05, Math.sin(a) * d), dir, .62 + R() * .4, .85, R() * 3, k % 4, centre, [l, l * 1.04, l * .8], { flex: .5, lift: .7 }); }
  return G.geometry();
}

// ---------- Trees far away: a picture of each kind, taken once ----------
const PIC = [256, 512], WIDE = 9.6 / H, HIGH = 21 / H, FOOT = -.6 / H;      // the size of a picture, and of the piece of world it shows for a tree a metre tall
function portraits(renderer, kinds, map) {
  const [w, h] = PIC, out = new THREE.WebGLRenderTarget(w * KINDS, h, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, FOOT + HIGH, FOOT, .1, 4); cam.position.z = 2;
  const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: .3, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (vMapUv.x > -.5) {\n#include <map_fragment>\n}'); };
  const was = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setClearColor(0x2c3a22, 0); out.scissorTest = true;
  kinds.forEach((g, i) => { sc.clear(); sc.add(new THREE.Mesh(g, mat)); out.viewport.set(i * w, 0, w, h); out.scissor.set(i * w, 0, w, h); renderer.setRenderTarget(out); renderer.clear(); renderer.render(sc, cam); });
  out.scissorTest = false; out.viewport.set(0, 0, w * KINDS, h); renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); renderer.autoClear = auto; mat.dispose(); return out.texture;
}
function farMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .7 });
  m.onBeforeCompile = s => { s.uniforms.through = particleUniforms.through;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying vec3 vAt; varying vec2 vOn;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvOn = uv; vMapUv.x = (vMapUv.x + kind) / ${KINDS}.;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; vec2 look = normalize(cameraPosition.xz - root.xz); transformed = vec3(look.y * position.x, position.y, -look.x * position.x); vAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec2 vOn; uniform float through;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 e = normalize(vec3(cameraPosition.x - vAt.x, 0., cameraPosition.z - vAt.z)), beside = vec3(e.z, 0., -e.x); float green = smoothstep(.48, .56, vOn.y);
        normal = normalize((viewMatrix * vec4(normalize(beside * (vOn.x - .5) * mix(5., 2.6, green) + vec3(0., mix(0., .45 + .8 * (vOn.y - .7), green), 0.) + e * .5), 0.)).xyz);`)
      .replace('#include <opaque_fragment>', `outgoingLight += green * through * .5 * vec3(4.6, 2.6, 1.4) * ${WARM} * diffuseColor.rgb * vec3(1.1, 1.2, .5) * pow(max(dot(normalize(vAt - cameraPosition), ${SUN_GLSL}), 0.), 3.);
        #include <opaque_fragment>`); };
  return m;
}

// `C` is a plan made by circuit-kit.js; `signs` are the boards [x, y, z, turn] that must stay in sight. Returns a function that is told where the car is.
export function buildPines(group, C, signs, renderer) {
  const { probe, STANDS, LEN, BOUNDS } = C, R = rnd(616), cells = new Map(), map = pineTwigs(), { mat, shade } = leafMaterial(map, 1);
  const put = (x, z) => {
    const { l, past } = probe(x, z); if (past < 3.2 || past > 105 || past > 42 && R() > .5) return;
    if (STANDS.some(s => Math.abs(((l.s - s + LEN * 1.5) % LEN) - LEN / 2) < 95) && past < 38) return;       // room for the pits and the grandstand
    if (C.KART && x > -64 && x < 108 && z > -75 && z < 178 && R() > .06) return;                                // the open ground of the go-kart track
    if (signs.some(([a, , b, h]) => { const dx = x - a, dz = z - b, f = dx * Math.sin(h) + dz * Math.cos(h); return f > -2.5 && f < 26 && Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < 8; })) return;
    const id = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); if (!cells.has(id)) cells.set(id, []); cells.get(id).push([x, z, 15 + R() * 8, R() * 6.28, R()]);
  };
  const STEP = 5.4, M = 110; for (let x = BOUNDS.x0 - M; x < BOUNDS.x1 + M; x += STEP) for (let z = BOUNDS.z0 - M; z < BOUNDS.z1 + M; z += STEP) put(x + (R() - .5) * 5, z + (R() - .5) * 5);
  const kinds = [3, 8, 13], fine = kinds.map(q => pine(q, true)), tree = kinds.map((q, i) => both(fine[i], pine(q, false))), farMat = farMaterial(portraits(renderer, fine, map)), plane = new THREE.PlaneGeometry(WIDE, HIGH).translate(0, FOOT + HIGH / 2, 0), shrub = bush();
  const list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = V(0, 1, 0), p = V(), k3 = V(), c = new THREE.Color(); let k = 0;
  for (const trees of cells.values()) {
    const kind = k++ % KINDS, o = new THREE.InstancedMesh(tree[kind], mat, trees.length), g = plane.clone(), pics = new Float32Array(trees.length), flat = new THREE.InstancedMesh(g, farMat, trees.length); let x0 = 0, z0 = 0;
    trees.forEach(([x, z, h, turn, r], i) => { const w = h * (.92 + r * .34); x0 += x / trees.length; z0 += z / trees.length; o.setMatrixAt(i, m4.compose(p.set(x, C.groundY(x, z) - .05, z), q.setFromAxisAngle(Y, turn), k3.set(w, h, w))); flat.setMatrixAt(i, m4.compose(p, q.identity(), k3)); pics[i] = (r * 97 | 0) % KINDS; o.setColorAt(i, c.setRGB(.82 + r * .34, .88 + ((r * 7) % 1) * .24, .80 + ((r * 13) % 1) * .3)); });
    g.setAttribute('kind', new THREE.InstancedBufferAttribute(pics, 1)); flat.instanceColor = o.instanceColor;
    const low = trees.filter(t => t[4] < .55), b = new THREE.InstancedMesh(shrub, mat, low.length * 2);
    low.forEach(([x, z, , turn, r], i) => { for (const e of [0, 1]) { const a = turn + e * 2.6, d = 1.1 + r * 2, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, w = 1.5 + ((r * 31 + e * .4) % 1) * 1.6, clear = C.outside(bx, bz) > w * 1.2 + .4 ? w : 0; b.setMatrixAt(i * 2 + e, m4.compose(p.set(bx, C.groundY(bx, bz) - .15, bz), q.setFromAxisAngle(Y, a), k3.set(clear, .8 + ((r * 17 + e * .5) % 1) * 1.6, clear))); b.setColorAt(i * 2 + e, c.setRGB(.8 + r * .8, .9 + r * .4, .8)); } });
    for (const w of [b, o, flat]) { w.receiveShadow = true; w.computeBoundingSphere(); w.boundingSphere.radius += 1; group.add(w); } const t = { o, b, flat, x: x0, z: z0, level: 9 }; list.push(t);
    o.customDepthMaterial = shade; o.onBeforeShadow = () => tree[kind].setDrawRange(...tree[kind].userData.plain); o.onBeforeRender = () => tree[kind].setDrawRange(...tree[kind].userData[t.level ? 'plain' : 'fine']);
  }
  // A little further before a tree gets simpler than before it gets better, so that nothing flickers at the border.
  return (x, z) => { for (const t of list) {
    const away = Math.hypot(t.x - x, t.z - z), was = t.level, level = away < NEAR + (was < 1 ? 6 : 0) ? 0 : away < FAR + (was < 2 ? 8 : 0) ? 1 : 2; t.b.visible = away < LOW; t.o.visible = level < 2; t.flat.visible = level === 2 && away < SEEN; t.o.castShadow = away < CAST;
    t.level = level;
  } };
}
