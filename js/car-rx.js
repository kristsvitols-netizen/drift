// A rallycross supercar of our own design: a short, wide hatchback with a cage, a big wing and Rocket Bean colours. Built like the other cars: one smooth
// shell through cross-sections, with glass, lamps, grille and panel gaps drawn on it by the paint shader. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { merge, above } from './car.js';
import { sticker, logoLine, logoStack } from './brand.js';

const FRONT = 1.98, BACK = -2.0, AXLES = [1.27, -1.26], ARCH = { r: .372, y: .345 }, WHEEL = .325, TRACK = 1.6;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const curve = pts => { const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
const top = curve([[1.98, .715], [1.88, .775], [1.6, .860], [1.25, .930], [1.0, .975], [.92, .992], [.82, 1.045], [.5, 1.215], [.2, 1.340], [.0, 1.378], [-.35, 1.398], [-1.0, 1.388], [-1.5, 1.360], [-2.0, 1.315]]);
const width = curve([[1.98, .80], [1.7, .835], [1.3, .845], [0, .845], [-1.2, .85], [-1.7, .845], [-2.0, .81]]);
const under = curve([[1.98, .165], [1.6, .16], [.8, .19], [-1, .19], [-1.7, .24], [-2.0, .30]]);
const crown = curve([[1.98, .02], [1.6, .045], [1.0, .06], [.7, .07], [.1, .045], [-1.4, .04], [-2.0, .035]]);
const shoulder = z => Math.min(.925 + .035 * smooth(.6, -1.6, z), top(z) - .055);
// The nose is blunt and rounds back at the corners; the tailgate leans forward from the lamps up to the roof.
function wrap(x, y, z) {
  const ax = Math.abs(x) / .85, f = smooth(1.2, FRONT, z), f2 = smooth(1.7, FRONT, z), r = smooth(-1.3, BACK, z), t = smooth(-1.05, BACK, z), r2 = smooth(-1.7, BACK, z);
  return z - f * .20 * ax ** 3.6 + f2 * (.045 * bell(y, .36, .15) - .07 * smooth(.54, .76, y)) + r * .12 * ax ** 4.5 + t * .42 * smooth(.88, 1.40, y) - r2 * (.05 * bell(y, .48, .14));
}
// Boxed wheel arches stand out from the body, and the sills between them too.
function flare(x, y, z) {
  if (Math.abs(x) < .60 || y > .95) return 0; const far = Math.min(...AXLES.map(a => Math.hypot((z - a) * .94, y - ARCH.y)));
  return .082 * smooth(ARCH.r + .19, ARCH.r + .10, far) * smooth(.90, .78, y) + .045 * smooth(.36, .28, y) * smooth(1.3, 1.0, Math.abs(z)) + .010 * bell(y, .80, .035) * smooth(1.9, 1.4, Math.abs(z));
}
const SUB = 4, FIL = 5, CROWN = 14;
function section(z) {
  const w = width(z), yb = under(z), ys = shoulder(z), yt = top(z), ye = Math.max(ys + .02, yt - crown(z)), base = w - .05, xe = base - (ye - ys) * .34;
  const c = [[0, yb], [w - .12, yb], [w - .02, yb + .09], [w, .52], [w - .014, ys - .035], [base, ys + .012], [xe, ye], [xe * .86, ye + (yt - ye) * (1 - .86 ** 2)]], fil = [0, .05, .05, .14, .03, .018, .06, 0], out = [];
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], push = (p, s) => out.push([p[0], p[1], s, s >= 6 ? xe - p[0] : ye - p[1]]);
  let from = c[0], fromS = 0; push(from, 0);
  for (let i = 1; i < c.length - 1; i++) {
    const la = len(c[i - 1], c[i]) || 1e-6, lb = len(c[i], c[i + 1]) || 1e-6, ta = Math.min(.48, fil[i] / la), tb = Math.min(.48, fil[i] / lb), A = mix(c[i], c[i - 1], ta), B = mix(c[i], c[i + 1], tb);
    for (let k = 1; k < SUB; k++) push(mix(from, A, k / SUB), fromS + (i - ta - fromS) * k / SUB);
    for (let k = 0; k <= FIL; k++) { const t = k / FIL; push(mix(mix(A, c[i], t), mix(c[i], B, t), t), i - ta + (ta + tb) * t); }
    from = B; fromS = i + tb;
  }
  for (let k = 0; k <= CROWN; k++) { const u = .86 * (1 - k / CROWN); push([xe * u, ye + (yt - ye) * (1 - u * u)], 7 + k / CROWN); }
  return out;
}
function sideX(z, y) { const s = section(z).filter(p => p[2] >= 1 && p[2] <= 6); for (let i = 1; i < s.length; i++) if (s[i][1] >= y && s[i - 1][1] <= y) { const t = (y - s[i - 1][1]) / (s[i][1] - s[i - 1][1] || 1), x = s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t; return x + flare(x, y, z); } return s.at(-1)[0]; }
const frontZ = (x, y) => wrap(x, y, FRONT), backZ = (x, y) => wrap(x, y, BACK);

function shell() {
  const pos = [], info = [], idx = [], rows = [];
  const row = (z, scale, cy, inset) => {
    const half = section(z), line = [], add = (p, side) => {
      let x = p[0] + flare(p[0], p[1], z), y = p[1]; if (inset) { x = Math.max(0, x - inset * Math.min(1, x * 5)); y += (cy - y) * Math.min(1, inset / Math.max(.05, Math.abs(cy - y))); }
      if (z > .95 && p[2] > 6.5) y += .022 * smooth(.42, .30, Math.abs(p[0])) * smooth(1.02, 1.2, z) * smooth(1.9, 1.5, z);   // a raised middle on the bonnet
      x *= scale; y = cy + (y - cy) * scale; line.push(pos.length / 3); pos.push(x * side, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]); };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = .05, CAP = 22, FC = .45, BC = .8;
  for (let k = CAP; k >= 1; k--) row(FRONT, 1 - (k / CAP) * .999, FC, R);
  for (let k = 5; k >= 1; k--) { const a = k / 5 * Math.PI / 2; row(FRONT - R + R * Math.sin(a), 1, FC, R * (1 - Math.cos(a))); }
  for (let z = FRONT - R; z > BACK + R; z -= .036) row(z, 1, .6, 0); row(BACK + R, 1, .6, 0);
  for (let k = 1; k <= 5; k++) { const a = k / 5 * Math.PI / 2; row(BACK + R - R * Math.sin(a), 1, BC, R * (1 - Math.cos(a))); }
  for (let k = 1; k <= CAP; k++) row(BACK, 1 - (k / CAP) * .999, BC, R);
  const n = rows[0].length; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('rest', g.attributes.position); return g;   // `rest` keeps the paint in its place when a crash moves the metal
}

const DETAIL = `
  float ax = abs(vP.x), st = vI.y, y = vP.y, zz = vP.z;
  float inArch = min(length(vec2(zz - ${AXLES[0].toFixed(3)}, y - ${ARCH.y})), length(vec2(zz + ${(-AXLES[1]).toFixed(3)}, y - ${ARCH.y}))); if (inArch < ${ARCH.r} && ax > .5) discard;
  bool body = vI.x > 0., side = vI.x > 4.6 && vI.x < 6.3, roof = vI.x >= 6.3;
  // Side windows: the door and a short one behind it.
  if (side) { float belt = .968 + .036 * smoothstep(.6, -1.6, st), low = smax(belt - y, .052 - vI.z, .02);
    float a = smax(smax(low, st - .78, .05), -.36 - st, .02), b = smax(smax(low, st + .44, .02), -1.16 + .9 * (y - 1.) * -.5 - st, .06), w = min(a, b);
    glassM = aa(w); cut(w - .005, .0034, 1.); trimM = aa(max(max(belt - .014 - y, .040 - vI.z), max(st - .82, -1.42 - st))); }
  if (roof) { float ws = smax(smax(.050 - vI.z, st - .86, .06), .20 - st, .05); glassM = aa(ws); cut(ws - .005, .0036, 1.); trimM = aa(ws - .016); trimM = max(trimM, aa(max(st - .98, .84 - st)) * step(ax, .70));
    // Air out of the bonnet: two slatted openings.
    float v = smax(smax(max(.11 - ax, ax - .33), st - 1.50, .03), 1.24 - st, .03); mesh2 = aa(v); trimM = max(trimM, mesh2); cut(v, .004, 1.); }
  if (vI.x < 0. && zz < -1.3) { float rw = smax(smax(ax - .60 + .18 * (y - 1.), .985 - y, .06), y - 1.272, .06); glassM = max(glassM, aa(rw)); trimM = max(trimM, aa(rw - .016)); cut(rw - .006, .0036, 1.); }
  if (zz < -1.55) {
    if (y > .55) cut(smax(ax - .66, .62 - y, .05), .0028, step(y, 1.30));
    // Tail lamps: a slim hook of light on each corner.
    float t = lampD = smax(smax(.50 - ax, .775 - y, .03), y - .915, .03), hollow = smax(smax(.60 - ax, .70 - y, .02), y - .868, .02); t = lampD = max(max(t, -hollow), zz + 1.60); tail = aa(t); trimM = max(trimM, aa(max(smax(smax(.485 - ax, .76 - y, .03), y - .930, .03), zz + 1.60)));
    // A wide opening under the bumper, with a grid, that lets the air out.
    if (vI.x < 0.) { float g = smax(smax(ax - .62, y - .50, .05), .24 - y, .05); mesh2 = max(mesh2, aa(g)); trimM = max(trimM, aa(g)); cut(g, .004, 1.); } }
  if (body && !roof && y < .97) {
    float d1 = smax(max(st - .80 - .05 * smoothstep(.55, .3, y), -.40 - st), .34 - y, .05); cut(d1, .0030, step(.40, inArch));
    trimM = max(trimM, aa(y - .235)); }
  if (inArch > .372 && ax > .6) trimM = max(trimM, aa(inArch - .392));
  if (st > .95 && y > .6 && zz < 1.86) cut(ax - .70 + .14 * smoothstep(1.3, 1.95, st), .0030, 1.);
  if (zz > 1.35 && y < .80) {
    // Slanted lamps with two light bars, and a mouth that takes most of the nose.
    float up = y - .10 * (ax - .55), e = smax(smax(max(.40 - ax, ax - .765), .585 - up, .03), up - .675, .03); head = aa(e); eyesD = e; trimM = max(trimM, aa(e - .010));
    float m = smax(smax(ax - .47 + .35 * abs(y - .42), y - .56, .05), .225 - y, .05); mesh2 = max(mesh2, aa(m)); trimM = max(trimM, aa(m - .012)); mesh2 *= 1. - aa(abs(y - .455) - .018); cut(m - .016, .003, 1.);
    float f = smax(smax(max(.565 - ax, ax - .74), y - .47, .04), .255 - y, .04); mesh2 = max(mesh2, aa(f)); trimM = max(trimM, aa(f - .008)); }
  // The colours: cream above, copper sweeping up over the back, black below and on the arches.
  if (y < 5.) { float wave = st * .62 + y * 1.0 + .06 * sin(st * 2.2), n = .10; liveA = 1. - aa(wave - .10); liveA = 1. - liveA; float edgeA = wave - .10; liveA = aa(edgeA); liveB = aa(abs(edgeA - .055) - .022); liveB = max(liveB, aa(abs(edgeA - .125) - .010)); liveC = aa(y - .30); if (roof && st > .9) { liveB = max(liveB, aa(abs(ax - .47) - .020)); } }
`;
function shellMaterial(color, glow, part) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0x3a3c42, roughness: .95, side: THREE.BackSide }) : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 2.0, metalness: .25, roughness: .33, clearcoat: 1, clearcoatRoughness: .03 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 'rx-' + part;
  m.onBeforeCompile = s => {
    s.uniforms.brakeGlow = glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info, rest; varying vec3 vI, vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = info; vP = rest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define PART ${PART}
#include <common>
      varying vec3 vI, vP; uniform float brakeGlow;
      float aa(float d){ float w = fwidth(d) * .75 + 1e-5; return 1. - smoothstep(-w, w, d); }
      float line(float d, float w){ float f = max(fwidth(d), 1e-5); return (1. - smoothstep(w, w + f * 1.2, abs(d))) * min(1., w * 2.5 / f); }
      #define cut(D, W, K) { float d_ = D, f_ = max(fwidth(d_), 1e-5), w_ = W * .5, k_ = K; gap = max(gap, k_ * (1. - smoothstep(max(w_ - f_ * .5, 0.), max(w_, f_ * .25) + f_ * .5, abs(d_))) * min(1., W * 3.2 / f_)); ink = max(ink, k_ * .32 * exp(-pow(d_ / .008, 2.))); }
      float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.); return max(a, b) + h * h / (4. * k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float glassM = 0., trimM = 0., gap = 0., head = 0., tail = 0., mesh = 0., mesh2 = 0., ink = 0., chromeM = 0., bars = 0., amberM = 0., amber2 = 0., clearM = 0., lampLine = 0., liveA = 0., liveB = 0., liveC = 0., lampD = 1., eyesD = 1., fogD = 1., fog = 0.; ${DETAIL}
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      float lens = max(max(head, tail), max(amber2, fog)); trimM *= 1. - max(glassM, max(lens, chromeM)); gap *= 1. - lens; if (PART > 0) { trimM = gap = ink = head = tail = bars = chromeM = amber2 = fog = lens = mesh2 = 0.; }
      if (PART == 0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .17, .070), liveA); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), max(liveB, liveC)); }
      vec2 lp = vec2(ax, y - .10 * (ax - .55) - .63); float barL = max(line(lp.y - .020, .007), line(lp.y + .022, .007)) * step(.425, ax) * step(ax, .745); vec2 rq = sink(.030), tq = sink(.012); float cells = .30 + .70 * smoothstep(.0, .10, abs(fract((rq.x - .4) * 44.) - .5) * 1.8 + .02), ring = 0., bowl = barL, core = head * barL * .55 * cells, tailIn = .40 + .55 * ribs(tq.x + tq.y, 90.) + .35 * prisms(tq, 55.), tube = exp(-pow((lampD + .020) / .006, 2.));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.011, .012, .013) + .02 * mesh2 * step(.4, fract((vP.x + vP.y) * 26.)) * step(.4, fract((vP.x - vP.y) * 26.)), trimM); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09), bars);
      if (PART == 1) diffuseColor.rgb = vec3(.004, .006, .008);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.030, .032, .036) + .10 * ribs(rq.x, 130.) * ribs(rq.y, 130.), vec3(.45, .47, .5), max(bowl * .55, ring)), head); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55), fog); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82), chromeM);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .20, .015) * (.75 + .25 * step(.5, fract(y * 90.))), amber2);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(.38, .004, .006), vec3(.62, .17, .012), amberM), vec3(.52), clearM) * tailIn, tail); diffuseColor.rgb *= 1. - .8 * lampLine;
      diffuseColor.rgb *= 1. - .92 * gap; float shine = chromeM;`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .88 * gap) * (1. - .6 * ink * (1. - lens));
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))), front = smoothstep(-.32, -.28, vI.y); diffuseColor.a = mix(.95, mix(.82, .45, front), smoothstep(.0, .55, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(roughnessFactor, .62, trimM), .05, lens), .12, shine);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1. - max(trimM, lens)), 1., shine);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(9., 7.6, 5.6) * core * .9 + vec3(.5, .42, .3) * head * bowl + vec3(2.2, 1.9, 1.4) * fog * exp(-fogD * fogD * 900.);
      totalEmissiveRadiance += tail * (1. - max(amberM, clearM)) * vec3(1., .012, .01) * (tailIn * (.05 + .15 * night + brakeGlow * 1.5) + tube * (1.1 + .9 * night + 4. * brakeGlow)) + max(amberM, amber2) * vec3(.10, .025, .0);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= (1. - .96 * trimM) * (1. - gap);
      #endif`);
  };
  return battered(m);
}

export function buildRx() {
  const car = new THREE.Group(), body = new THREE.Group(), glow = { value: 0 }, COLOR = 0xe9e2d6; car.add(body); car.userData.lamps = [.58, .63, 1.85];
  const std = o => new THREE.MeshStandardMaterial(o), V = (...p) => new THREE.Vector3(...p), V2 = p => new THREE.Vector2(...p), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const paint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 1.6, roughness: .33, clearcoat: 1, clearcoatRoughness: .03 }), copper = new THREE.MeshPhysicalMaterial({ color: 0xcf734f, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, userData: { flake: .3 } });
  const carbon = std({ color: 0x111215, roughness: .42, metalness: .2 }), trim = std({ color: 0x0d0e10, roughness: .7 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }), steel = std({ color: 0x8b8f96, metalness: 1, roughness: .32, side: THREE.DoubleSide }), tube = std({ color: 0xc9ccd0, roughness: .45, metalness: .3 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const rod = (a, b, r, mat, parent = body) => { const m = add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), mat, 0, 0, 0, parent); m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return m; };
  // A flat plate cut to an outline in the x-z plane, or standing in the z-y plane.
  const plate = (pts, h, mat, y) => add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(V2)), { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2), mat, 0, y, 0), fin = (pts, w, mat, x) => add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2), mat, x - w / 2, 0, 0);
  const skin = shell(), hull = add(skin, shellMaterial(COLOR, glow, 'paint')), lining = add(skin, shellMaterial(COLOR, glow, 'lining')), glass = add(above(skin, .85), shellMaterial(COLOR, glow, 'glass')); hull.material.shadowSide = THREE.DoubleSide; lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;

  for (const x of [-1, 1]) {
    for (const z of AXLES) { add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .42, 36, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .69, ARCH.y, z).castShadow = false; add(new THREE.CircleGeometry(ARCH.r + .012, 36, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .485, ARCH.y, z).castShadow = false;
      add(box(.26, .20, .012), trim, x * .80, .20, z - ARCH.r - .055).rotation.x = .08; }                      // mud flaps
    // Slim mirrors, a door catch and air intakes behind the doors.
    const m = new THREE.Group(); m.position.set(x * .925, 1.02, .66); body.add(m); add(new THREE.SphereGeometry(1, 20, 12).scale(.085, .05, .07), carbon, 0, 0, 0, m); add(box(.13, .07, .006), steel, 0, 0, -.062, m); add(box(.12, .02, .04), carbon, -x * .10, -.03, 0, m);
    add(box(.012, .03, .12), trim, x * (sideX(-.24, .84) + .004), .84, -.24);
    // Splitter winglets and the sill blade.
    add(box(.025, .06, 1.62), carbon, x * .915, .195, 0); fin([[1.94, .16], [1.94, .30], [1.70, .34], [1.70, .16]], .014, carbon, x * .845);
  }
  // Splitter in front, diffuser with fins behind.
  { const edge = []; for (let i = 0; i <= 20; i++) { const x = -.84 + 1.68 * i / 20; edge.push([x, frontZ(x, .3) + .075]); } plate([[-.84, 1.45], ...edge, [.84, 1.45]], .022, carbon, .165); }
  plate([[-.66, -1.55], [-.66, -2.06], [.66, -2.06], [.66, -1.55]], .018, carbon, .235).rotation.x = Math.PI * 0; for (const x of [-.5, -.25, 0, .25, .5]) fin([[-1.72, .225], [-2.06, .225], [-2.06, .34], [-1.9, .32]], .012, carbon, x);
  // The wing: two blades between tall end plates, on two swan-neck stays.
  { const blade = (c, t, z, y, tilt, w) => { const p = []; for (let i = 0; i <= 12; i++) { const u = i / 12; p.push([u * c, t * Math.sin(Math.PI * Math.sqrt(u)) - .10 * c * Math.sin(Math.PI * u)]); } for (let i = 11; i > 0; i--) { const u = i / 12; p.push([u * c, -.14 * c * Math.sin(Math.PI * u) - .004]); } const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2); const o = add(g, carbon, 0, y, z); o.rotation.x = tilt; return o; };
    blade(.30, .030, -1.70, 1.545, .10, 1.62); blade(.16, .018, -1.965, 1.640, .42, 1.62);
    for (const x of [-1, 1]) { fin([[-1.60, 1.60], [-1.72, 1.73], [-2.14, 1.76], [-2.18, 1.42], [-1.98, 1.30], [-1.70, 1.44]], .018, copper, x * .82); fin([[-1.36, 1.33], [-1.52, 1.33], [-1.90, 1.52], [-1.86, 1.55], [-1.70, 1.55]], .022, carbon, x * .34); }
    add(box(1.22, .025, .20), paint, 0, 1.352, -1.60).rotation.x = -.10; }
  // Roof scoop with a dark mouth, an aerial, bonnet pins, towing straps and a rain light.
  { const pts = [[0, 0], [.02, .085], [.10, .115], [.34, .075], [.52, .0]], g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: .34, bevelEnabled: true, bevelSize: .012, bevelThickness: .02, bevelSegments: 2 }).translate(0, 0, -.17).rotateY(Math.PI / 2); add(g, carbon, 0, 1.375, .08); add(box(.29, .058, .01), well, 0, 1.425, .098); }
  rod(V(.3, 1.38, -.75), V(.3, 1.72, -.92), .004, trim); for (const x of [-.55, .55]) add(new THREE.CylinderGeometry(.022, .022, .012, 16), steel, x, top(1.62) + .002, 1.62 - .02);
  { const red = std({ color: 0xc01a10, roughness: .8 }); add(box(.035, .10, .012), red, .30, .30, frontZ(.3, .3) + .05).rotation.x = -.4; add(box(.035, .10, .012), red, -.42, .42, backZ(.42, .42) - .015); const s = std({ color: 0x7a0a0c, emissive: 0xff1408, emissiveIntensity: 1.6 }); add(box(.10, .05, .02), s, 0, .60, backZ(0, .60) - .012); }

  // Inside: cage, bucket seat, driver in a helmet, a bare dash with one bright screen.
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const helmPlace = new THREE.Group(), helm = new THREE.Group(); body.add(helmPlace); helmPlace.position.set(.34, .93, .30); helmPlace.rotation.x = .30; helmPlace.add(helm);
  { const cloth = std({ color: 0x1c1d21, roughness: .95 }), soft = std({ color: 0x24262b, roughness: .95 }), suit = std({ color: 0xcf734f, roughness: .85 }), glove = std({ color: 0x0b0b0c, roughness: .75 }), shell_ = new THREE.MeshPhysicalMaterial({ color: 0xf0ebe2, roughness: .25, clearcoat: 1 }), visor = std({ color: 0x07090c, roughness: .08, metalness: .4 });
    add(box(1.36, .04, 2.7), cloth, 0, .33, -.45); add(box(1.36, .13, .36), soft, 0, .885, .74); add(box(1.36, .25, .05), soft, 0, .76, .60);
    const screen = pic(512, 256, (g, w, h) => { g.fillStyle = '#04070a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { g.fillStyle = i < 9 ? '#27d07a' : i < 13 ? '#ffc31f' : '#ff3b26'; g.globalAlpha = i < 11 ? 1 : .25; g.fillRect(20 + i * 30, 20, 24, 34); } g.globalAlpha = 1; g.fillStyle = '#f6efe6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 150px Saira, Arial, sans-serif'; g.fillText('RX', w / 2, 150); g.font = '700 34px Saira, Arial, sans-serif'; g.fillText('OIL 98', 74, 120); g.fillText('H2O 86', 74, 180); g.fillText('4WD', 440, 120); g.fillText('ALS', 440, 180); });
    const d = add(new THREE.PlaneGeometry(.23, .115), new THREE.MeshBasicMaterial({ map: screen, color: new THREE.Color(1.5, 1.5, 1.5) }), .34, 1.005, .545); d.rotation.set(.2, Math.PI, 0, 'YXZ'); d.castShadow = false; add(box(.26, .14, .03), trim, .34, 1.003, .565).rotation.x = -.2;
    { const b = add(box(.22, .16, .03), trim, -.04, .86, .56); b.rotation.x = -.2; for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(.011, .011, .02, 12).rotateX(Math.PI / 2), i % 3 ? steel : copper, -.10 + (i % 3) * .06, .89 - Math.floor(i / 3) * .055, .537); }
    rod(V(.02, .36, .18), V(.05, .82, .12), .013, steel); add(new THREE.SphereGeometry(.026, 14, 10), copper, .05, .83, .12); rod(V(-.07, .36, .10), V(-.05, .86, .02), .012, steel); add(new THREE.CylinderGeometry(.017, .017, .13, 12), trim, -.05, .87, .02);      // gear stick and the tall handbrake
    add(box(.46, .12, .48), cloth, .34, .46, -.12); add(box(.44, .74, .10), cloth, .34, .82, -.40).rotation.x = -.18; for (const k of [-1, 1]) { add(box(.05, .40, .26), cloth, .34 + k * .24, .72, -.28); add(box(.045, .24, .24), cloth, .34 + k * .185, 1.14, -.38); }
    add(new THREE.CapsuleGeometry(.17, .28, 6, 14), suit, .34, .84, -.26); add(new THREE.SphereGeometry(.128, 24, 18).scale(1, 1.02, 1.1), shell_, .34, 1.165, -.20); add(new THREE.SphereGeometry(.131, 24, 10, -.95 + Math.PI / 2 - Math.PI, 1.9, 1.2, .62).rotateY(Math.PI / 2 - 0).scale(1, 1.02, 1.1), visor, .34, 1.165, -.20);
    for (const k of [-1, 1]) { const a = V(.34 + k * .20, .98, -.20), e = V(.34 + k * .25, .82, .05), b = V(.34 + k * .16, .935, .245); for (const [p, q, r] of [[a, e, .054], [e, b, .044]]) { const arm = add(new THREE.CapsuleGeometry(r, p.distanceTo(q), 6, 10), suit); arm.position.copy(p).lerp(q, .5); arm.quaternion.setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()); } add(new THREE.SphereGeometry(.045, 14, 10), glove, b.x, b.y + .02, b.z + .03).scale.set(.8, 1.15, .9); }
    // The cage.
    const r = .019; for (const k of [-1, 1]) { const A = V(k * .60, .36, .66), B1 = V(k * .555, 1.245, .16), D1 = V(k * .55, 1.31, -.52), E = V(k * .62, .36, -.56), F = V(k * .50, .62, -1.45); rod(A, B1, r, tube); rod(B1, D1, r, tube); rod(D1, E, r, tube); rod(D1, F, r, tube); rod(V(k * .61, .42, .55), V(k * .61, .72, -.55), r * .8, tube); rod(V(k * .61, .72, .5), V(k * .61, .42, -.55), r * .8, tube); }
    rod(V(-.555, 1.245, .16), V(.555, 1.245, .16), r, tube); rod(V(-.55, 1.31, -.52), V(.55, 1.31, -.52), r, tube); rod(V(-.55, 1.31, -.52), V(.62, .36, -.56), r, tube); rod(V(-.62, .36, -.56), V(.55, 1.31, -.52), r, tube); rod(V(-.58, .95, -.54), V(.58, .95, -.54), r, tube);
    // A flat-bottomed wheel, turning about its own z.
    add(new THREE.TorusGeometry(.165, .0165, 10, 40, Math.PI * 1.56).rotateZ(-Math.PI * .28), glove, 0, 0, 0, helm); rod(V(-.105, -.128, 0), V(.105, -.128, 0), .0165, glove, helm); add(new THREE.CylinderGeometry(.045, .05, .03, 24).rotateX(Math.PI / 2), carbon, 0, 0, .012, helm); for (const a of [Math.PI / 2 + .1, -Math.PI / 2 - .1, 0]) { const s = add(box(.03, .115, .01), carbon, Math.sin(a) * .10, -Math.cos(a) * (a ? .10 : .07), .008, helm); s.rotation.z = a; } add(box(.012, .03, .014), copper, 0, .165, 0, helm); add(new THREE.CylinderGeometry(.025, .03, .26, 14).rotateX(Math.PI / 2), trim, 0, 0, .15, helm); }

  // One fat pipe in the middle of the back, where the flames come out.
  const pipes = []; { const x = -.30, y = .40, z = backZ(x, y) - .02; add(new THREE.LatheGeometry([[.044, -.12], [.044, .08], [.049, .086], [.054, .08], [.054, -.12]].map(V2), 28).rotateX(-Math.PI / 2), steel, x, y, z); add(new THREE.CircleGeometry(.044, 20).rotateY(Math.PI), well, x, y, z - .02); pipes.push(V(x, y, z - .1)); }

  // Stickers: the logo on doors, bonnet and tailgate, and a start number.
  const INK = '#0d0c0c', number = (g, w, h) => { g.fillStyle = '#0d0c0c'; g.beginPath(); g.roundRect(0, 0, w, h, h * .12); g.fill(); g.fillStyle = '#f6efe6'; g.font = `italic 800 ${h * .86}px Saira, "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('46', w * .48, h * .54); };
  for (const s of [1, -1]) {
    const stick = (z, y, w, h, size, draw) => { const m = sticker(hull, { from: [s * 1.8, y, z], dir: [-s, 0, 0], right: [0, 0, -s], w, h, size, draw, lift: .006 }); m.renderOrder = 4; body.add(m); };
    stick(.17, .575, 1.12, .19, 2048, (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, INK, INK)); stick(.52, .80, .30, .20, 512, number);
  }
  body.add(sticker(hull, { from: [0, 2, 1.62], dir: [0, -1, 0], right: [1, 0, 0], w: .62, h: .115, ny: 10, nx: 20, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, '#cf734f', INK) }));
  { const m = sticker(hull, { from: [0, .70, -3], dir: [0, 0, 1], right: [-1, 0, 0], w: .86, h: .14, size: 1024, lift: .006, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, INK, INK) }); m.renderOrder = 4; body.add(m); }
  { const m = sticker(hull, { from: [0, 3, .37], dir: [0, -1, 0], right: [-1, 0, 0].map(v => -v), w: 1.0, h: .10, size: 1024, lift: .006, draw: (g, w, h) => { g.fillStyle = '#cf734f'; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h / 2, h * .8, INK, INK); } }); m.renderOrder = 4; body.add(m); }

  // Wheels: 17 inch, dished, eight thick spokes, on wide gravel tyres with blocks cut into the tread.
  const rubber = std({ color: 0x0c0c0d, roughness: .95 }), alloy = std({ color: 0xcf8a5f, metalness: .55, roughness: .36, side: THREE.DoubleSide }), R = WHEEL, W = .118, wheels = [];
  const tyre = [[.216, -.104], [.224, -W], [.262, -W - .008], [R - .026, -W + .001], [R - .010, -W + .016], [R - .004, -W + .034], [R - .003, 0], [R - .004, W - .034], [R - .010, W - .016], [R - .026, W - .001], [.262, W + .008], [.224, W], [.216, .104]].map(V2), spoke = new THREE.Shape(); spoke.moveTo(-.024, .045); spoke.lineTo(.024, .045); spoke.lineTo(.015, .208); spoke.lineTo(-.015, .208);
  const spokeGeo = new THREE.ExtrudeGeometry(spoke, { depth: .018, bevelEnabled: true, bevelSize: .004, bevelThickness: .005, bevelSegments: 1 }).rotateY(Math.PI / 2), block = box(.048, .008, .040);
  for (const [x, z] of [[1, AXLES[0]], [-1, AXLES[0]], [1, AXLES[1]], [-1, AXLES[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (TRACK / 2 + .008), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 56).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out); add(new THREE.LatheGeometry([[.17, -.10], [.203, -.05], [.204, .055], [.212, .094], [.222, .110], [.228, .108]].map(V2), 48).rotateZ(-Math.PI / 2), alloy, 0, 0, 0, out);
    for (let i = 0; i < 40; i++) for (const k of [-1, 0, 1]) { const a = (i + (k ? 0 : .5)) * Math.PI / 20, b = add(block, rubber, k * .066, Math.cos(a) * (R - .002), Math.sin(a) * (R - .002), out); b.rotation.x = a; }
    for (let i = 0; i < 8; i++) add(spokeGeo, alloy, .040, 0, 0, out).rotation.x = i * Math.PI / 4;
    add(new THREE.CylinderGeometry(.056, .062, .03, 28).rotateZ(-Math.PI / 2), alloy, .050, 0, 0, out); add(new THREE.CylinderGeometry(.024, .028, .03, 6).rotateZ(-Math.PI / 2), copper, .075, 0, 0, out); add(new THREE.CylinderGeometry(.162, .162, .026, 40).rotateZ(Math.PI / 2), steel, 0, 0, 0, out);
    wheels.push({ pivot, spin });
  }
  merge(body, hull, lining, glass, helmPlace, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  return finish({ car, body, wheels, glow, pipes, helm, eye: [.34, 1.19, .0] }, { id: 'rx', axles: AXLES, flake: .3, bare: 'max(max(trimM, lens), max(liveB, liveC))', disc: .162, wipe: { at: .88, stretch: 1.2, x: [.02], reach: .60, from: .15 } });
}
