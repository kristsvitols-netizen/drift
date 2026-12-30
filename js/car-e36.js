// A red BMW E36 Touring with Rocket Bean stickers. Built like the other cars: one smooth shell through cross-sections, with glass,
// lamps, grille and panel gaps drawn on it by the paint shader. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { merge, above } from './car.js';
import { sticker, logoLine, logoStack } from './brand.js';

const FRONT = 2.11, BACK = -2.32, AXLES = [1.35, -1.35], ARCH = { r: .352, y: .322 }, WHEEL = .317, TRACK = 1.43;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const curve = pts => { const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
const top = curve([[2.11, .725], [2.0, .775], [1.7, .848], [1.3, .910], [1.0, .945], [.9, .960], [.8, 1.0], [.5, 1.168], [.2, 1.305], [.02, 1.348], [-.35, 1.374], [-1.1, 1.376], [-1.7, 1.352], [-2.1, 1.322], [-2.32, 1.30]]);
const width = curve([[2.11, .81], [1.8, .838], [1.35, .848], [0, .85], [-1.4, .85], [-1.9, .838], [-2.32, .81]]);
const under = curve([[2.11, .165], [1.6, .16], [.8, .19], [-1, .19], [-1.9, .22], [-2.32, .26]]);
const crown = curve([[2.11, .02], [1.6, .04], [1.0, .055], [.7, .07], [.1, .045], [-1.4, .04], [-2.32, .035]]);
const shoulder = z => Math.min(.915 + .012 * smooth(.6, -1.6, z), top(z) - .055);
// The nose is flat and rounds back only at the corners; the tailgate leans forward from the lamps up to the roof.
function wrap(x, y, z) {
  const ax = Math.abs(x) / .85, f = smooth(1.3, FRONT, z), f2 = smooth(1.8, FRONT, z), r = smooth(-1.5, BACK, z), t = smooth(-1.25, BACK, z), r2 = smooth(-1.95, BACK, z);
  return z - f * .15 * ax ** 4 + f2 * (.035 * bell(y, .44, .13) - .045 * smooth(.56, .74, y) - .03 * smooth(.28, .16, y)) + r * .08 * ax ** 5 + t * .36 * smooth(.86, 1.40, y) - r2 * (.04 * bell(y, .45, .13) - .03 * smooth(.56, .64, y));
}
function flare(x, y, z) {
  if (Math.abs(x) < .66 || y > .93) return 0; const far = Math.min(...AXLES.map(a => Math.hypot(z - a, y - ARCH.y)));
  return .015 * bell(far, ARCH.r + .015, .05) * smooth(.86, .7, y) + .009 * smooth(.735, .765, y) * smooth(.88, .82, y) * smooth(2, 1.6, Math.abs(z)) + .018 * smooth(.35, .30, y) * smooth(.37, .46, far) * smooth(1.25, 1.05, Math.abs(z));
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
      if (z > .95 && p[2] > 6.5) y += .010 * bell(p[0], .20 + (2.1 - z) * .24, .06) * smooth(.95, 1.15, z);   // two folds run from the grille to the screen
      x *= scale; y = cy + (y - cy) * scale; line.push(pos.length / 3); pos.push(x * side, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]); };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = .05, CAP = 22, FC = .47, BC = .8;
  for (let k = CAP; k >= 1; k--) row(FRONT, 1 - (k / CAP) * .999, FC, R);
  for (let k = 5; k >= 1; k--) { const a = k / 5 * Math.PI / 2; row(FRONT - R + R * Math.sin(a), 1, FC, R * (1 - Math.cos(a))); }
  for (let z = FRONT - R; z > BACK + R; z -= .042) row(z, 1, .6, 0); row(BACK + R, 1, .6, 0);
  for (let k = 1; k <= 5; k++) { const a = k / 5 * Math.PI / 2; row(BACK + R - R * Math.sin(a), 1, BC, R * (1 - Math.cos(a))); }
  for (let k = 1; k <= CAP; k++) row(BACK, 1 - (k / CAP) * .999, BC, R);
  const n = rows[0].length; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('rest', g.attributes.position); return g;   // `rest` keeps the paint in its place when a crash moves the metal
}

const DETAIL = `
  float ax = abs(vP.x), st = vI.y, y = vP.y, zz = vP.z;
  float inArch = min(length(vec2(zz - ${AXLES[0].toFixed(3)}, y - ${ARCH.y})), length(vec2(zz + ${(-AXLES[1]).toFixed(3)}, y - ${ARCH.y}))); if (inArch < ${ARCH.r} && ax > .5) discard;
  bool body = vI.x > 0., side = vI.x > 4.6 && vI.x < 6.3, roof = vI.x >= 6.3;
  // Side windows: front door, rear door and the long quarter window of the estate.
  if (side) { float belt = .952 + .010 * smoothstep(.6, -1.6, st), low = smax(belt - y, .050 - vI.z, .02);
    float a = smax(smax(low, st - .70, .05), -.275 - st, .02), b = smax(smax(low, st + .345, .02), -1.02 - st, .02), c = smax(smax(low, st + 1.10, .02), -1.93 - st, .07), w = min(a, min(b, c));
    glassM = aa(w); cut(w - .005, .0034, 1.); trimM = aa(max(max(belt - .016 - y, .044 - vI.z), max(st - .74, -1.06 - st))); trimM = max(trimM, aa(w - .014)); }
  if (roof) { float ws = smax(smax(.050 - vI.z, st - .83, .06), .235 - st, .05); glassM = aa(ws); cut(ws - .005, .0036, 1.); trimM = aa(ws - .014); trimM = max(trimM, aa(max(st - .915, .80 - st)) * step(ax, .70));
    float sun = smax(smax(ax - .38, st + .06, .05), -.50 - st, .05); cut(sun, .0024, 1.); }
  if (vI.x < 0. && zz < -1.6) { float rw = smax(smax(ax - .615 + .16 * (y - 1.), .965 - y, .06), y - 1.262, .06); glassM = max(glassM, aa(rw)); trimM = max(trimM, aa(rw - .014)); cut(rw - .006, .0036, 1.); }
  if (zz < -1.85) {
    // Tailgate, and lamps that are wider than high: amber above, red below, clear for reversing on the inside.
    if (y > .6) cut(max(ax - (.60 + .13 * smoothstep(.86, .93, y)), .60 - y), .0026, step(y, 1.30));
    cut(y - .592, .0026, 1.);
    float t = lampD = smax(smax(.475 - ax, .640 - y, .02), y - .832, .02); t = lampD = max(t, zz + 1.98); tail = aa(t); trimM = max(trimM, aa(t - .006));
    amberM = tail * step(.752, y) * step(.60, ax); clearM = tail * step(.752, y) * step(ax, .60); lampLine = tail * max(line(y - .752, .0025), line(ax - .60, .0025) * step(.752, y));
    trimM = max(trimM, aa(max(max(y - .315, .15 - y), ax - .56))); if (vI.x < 0.) trimM = max(trimM, aa(abs(y - .487) - .030)); }
  if (body && !roof && y < .96) {
    float d1 = smax(max(st - .74 - .04 * smoothstep(.55, .3, y), -.31 - st), .285 - y, .04), d2 = smax(max(st + .31, -1.06 - st), .285 - y, .04); cut(d1, .0026, 1.); cut(d2, .0026, step(.385, inArch));
    if (inArch > .385) { float m = max(abs(y - .487) - .030, max(st - 1.0, -1.0 - st)); trimM = max(trimM, aa(m)); trimM = max(trimM, aa(max(abs(y - .487) - .030, 1.70 - abs(st)))); }
    trimM = max(trimM, aa(y - .205)); cut(y - .305, .002, step(.40, inArch) * step(abs(st), 1.) * .8);
    ink = max(ink, .5 * smoothstep(.018, .0, abs(y - .742)) * step(.37, inArch) * smoothstep(2., 1.7, abs(st)));
    cut(length(vec2(st + 1.38, y - .765)) - .072, .0022, step(vP.x, 0.)); }
  if (st > .9 && y > .6 && zz < 1.95) cut(ax - .735 + .10 * smoothstep(1.4, 2.05, st), .0026, 1.);
  if (zz > 1.55 && y < .75) {
    cut(y - .568, .0026, step(.385, inArch)); cut(y - .708, .0024, step(ax, .66));
    // Twin round lamps behind one flat cover, an amber corner lamp, and the two kidneys in the panel between.
    float e = smax(smax(max(.338 - ax, ax - .668), .586 - y, .02), y - .690, .02); head = aa(e); eyesD = e;
    float a = smax(smax(max(.682 - ax, ax - .83), .586 - y, .015), y - .690, .015); amber2 = aa(a); trimM = max(trimM, max(aa(e - .007), aa(a - .005)));
    vec2 k = abs(vec2(ax - .112, y - .640)) - vec2(.080, .022); float q = length(max(k, 0.)) - .022; chromeM = max(aa(q) * (1. - aa(q + .012)), 0.); mesh = aa(q + .012); bars = mesh * step(.55, fract(ax * 62.)); trimM = max(trimM, mesh);
    float l = smax(smax(ax - .50, y - .385, .04), .215 - y, .04), f = smax(smax(abs(ax - .655) - .095, y - .385, .04), .235 - y, .04); trimM = max(trimM, max(aa(l), aa(f))); mesh2 = max(aa(l), aa(f)); fogD = length(vec2(ax - .655, (y - .31) * 1.0)); fog = aa(fogD - .048); cut(min(l, f), .003, 1.); }
`;
function shellMaterial(color, glow, part) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0x3a3c42, roughness: .95, side: THREE.BackSide }) : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 2.0, metalness: .25, roughness: .33, clearcoat: 1, clearcoatRoughness: .03 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 'e36-' + part;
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
      float glassM = 0., trimM = 0., gap = 0., head = 0., tail = 0., mesh = 0., mesh2 = 0., ink = 0., chromeM = 0., bars = 0., amberM = 0., amber2 = 0., clearM = 0., lampLine = 0., lampD = 1., eyesD = 1., fogD = 1., fog = 0.; ${DETAIL}
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      float lens = max(max(head, tail), max(amber2, fog)); trimM *= 1. - max(glassM, max(lens, chromeM)); gap *= 1. - lens; if (PART > 0) { trimM = gap = ink = head = tail = bars = chromeM = amber2 = fog = lens = mesh2 = 0.; }
      vec2 lp = sink(.022) - vec2(0., .638), deep = sink(.055) - vec2(0., .638), P1 = vec2(.420, 0.), P2 = vec2(.583, 0.); float r1 = length(lp - P1), r2 = length(lp - P2), e1 = length(deep - P1), e2 = length(deep - P2), cups = max(aa(r1 - .043) * cup(deep - P1, .043), aa(r2 - .043) * cup(deep - P2, .043)), ring = max(line(r1 - .043, .003), line(r2 - .043, .003)), bowl = max(aa(r1 - .043), aa(r2 - .043)), core = head * (exp(-e1 * e1 * 5200.) + exp(-e2 * e2 * 5200.) + .22 * (line(r1 - .034, .0025) + line(r2 - .034, .0025)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.011, .012, .013) + .02 * mesh2 * step(.4, fract(vP.x * 40.)) * step(.4, fract(vP.y * 40.)), trimM); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09), bars);
      if (PART == 1) diffuseColor.rgb = vec3(.004, .006, .008);
      vec2 tq = sink(.012), tb = sink(.045); float bulb = exp(-pow(length((tb - vec2(.66, .695)) * vec2(1., 1.25)) / .040, 2.)), tailIn = .42 + .50 * ribs(tq.y, 130.) + .55 * prisms(tq, 60.) * step(y, .752);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.035, .038, .042), vec3(.45, .47, .5), max(cups * 1.5, ring * 1.6)), head); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62) * cup(sink(.03) - vec2(.655, .31), .048) * (.45 + .65 * ribs(ax, 90.)), fog); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82), chromeM);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .20, .015) * (.45 + .85 * prisms(sink(.012), 70.)), amber2);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(.40, .004, .006), vec3(.66, .17, .012), amberM), vec3(.62), clearM) * tailIn, tail); diffuseColor.rgb *= 1. - .8 * lampLine;
      diffuseColor.rgb *= 1. - .92 * gap; float shine = chromeM;`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .88 * gap) * (1. - .6 * ink * (1. - lens));
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))), front = smoothstep(-.32, -.28, vI.y); diffuseColor.a = mix(.95, mix(.82, .45, front), smoothstep(.0, .55, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(roughnessFactor, .62, trimM), .05, lens), .12, shine);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1. - max(trimM, lens)), 1., shine);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(9., 7.6, 5.6) * core * .9 * (.55 + .45 * night) + vec3(.5, .42, .3) * head * cups * (.5 + .8 * night) + vec3(2.2, 1.9, 1.4) * fog * exp(-fogD * fogD * 1800.) * (.35 + .65 * night);
      totalEmissiveRadiance += tail * (1. - max(amberM, clearM)) * vec3(1., .012, .01) * tailIn * (.05 + .20 * night + bulb * (.5 + 1.3 * night) + brakeGlow * (.9 + 4.5 * bulb)) + max(amberM, amber2) * vec3(.10, .025, .0);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= (1. - .96 * trimM) * (1. - gap);
      #endif`);
  };
  return battered(m);
}

export function buildE36() {
  const car = new THREE.Group(), body = new THREE.Group(), glow = { value: 0 }, COLOR = 0x0b6a3a; car.add(body); car.userData.lamps = [.5, .64, 2.0];
  const std = o => new THREE.MeshStandardMaterial(o), paint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 2.0, metalness: .25, roughness: .33, clearcoat: 1, clearcoatRoughness: .03, userData: { flake: .9 } });
  const trim = std({ color: 0x0d0e10, roughness: .6 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }), chrome = std({ color: 0xdfe2e6, metalness: 1, roughness: .12, side: THREE.DoubleSide }), steel = std({ color: 0x8b8f96, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const skin = shell(), hull = add(skin, shellMaterial(COLOR, glow, 'paint')), lining = add(skin, shellMaterial(COLOR, glow, 'lining')), glass = add(above(skin, .85), shellMaterial(COLOR, glow, 'glass')); hull.material.shadowSide = THREE.DoubleSide; lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;

  for (const x of [-1, 1]) {
    for (const z of AXLES) { add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .36, 36, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .645, ARCH.y, z).castShadow = false; add(new THREE.CircleGeometry(ARCH.r + .012, 36, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .475, ARCH.y, z).castShadow = false; }
    // Mirrors, door handles and black roof rails.
    const m = new THREE.Group(); m.position.set(x * .915, .985, .60); body.add(m); const cap = new THREE.SphereGeometry(1, 24, 14), q = cap.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * Math.abs(v) ** .62; q.setXYZ(i, f(q.getX(i)), f(q.getY(i)), q.getZ(i) < 0 ? q.getZ(i) * .3 : q.getZ(i)); } cap.scale(.09, .062, .085); cap.computeVertexNormals();
    add(cap, paint, 0, 0, 0, m); add(box(.15, .095, .006), chrome, 0, 0, -.027, m); add(box(.11, .03, .05), trim, -x * .10, -.035, .01, m);
    for (const z of [-.18, -.92]) { add(new THREE.CapsuleGeometry(.011, .13, 6, 12).rotateX(Math.PI / 2), paint, x * (sideX(z, .80) + .010), .80, z).scale.y = 1.5; }
    const X = z => { const s = section(z).find(p => p[2] >= 6.02); return s[0] - .045; }, pts = []; for (let i = 0; i <= 20; i++) { const z = -.02 - 1.78 * i / 20, e = Math.min(1, Math.min(i, 20 - i) / 2); pts.push(new THREE.Vector3(x * X(z), top(z) - .032 + .05 * e, z)); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .013, 8), trim); for (const z of [-.3, -.9, -1.5]) add(box(.022, .05, .07), trim, x * X(z), top(z) - .008, z);
  }
  const ROOF_Y = top(BACK) - .012, ROOF_Z = wrap(0, top(BACK), BACK) - .02;
  // Badges, number plates, wipers, tailgate handle and the high brake lamp.
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const badge = std({ map: pic(128, 128, g => { const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(64, 64, r, 0, 7); g.fill(); }; disc(64, '#c9ccd1'); disc(59, '#0b0c0e'); disc(37, '#c9ccd1'); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e8eaee' : '#1f6fc4'; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 34, i * Math.PI / 2 - Math.PI, i * Math.PI / 2 - Math.PI / 2); g.fill(); } }), alphaTest: .5, transparent: true, roughness: .25 });
  add(new THREE.CircleGeometry(.036, 28).rotateX(-Math.PI / 2 + .75), badge, 0, top(2.0) + .004, wrap(0, .757, 2.0) + .012); add(new THREE.CircleGeometry(.036, 28).rotateY(Math.PI), badge, 0, .885, backZ(0, .885) - .006);
  const plate = std({ map: pic(512, 112, (g) => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1a4fa8'; g.fillRect(0, 0, 44, 112); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 506, 106); g.fillStyle = '#111'; g.font = '700 88px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DRIFT 36', 280, 60); }), roughness: .45 });
  add(new THREE.PlaneGeometry(.52, .112), plate, 0, .475, frontZ(0, .475) + .008); add(new THREE.PlaneGeometry(.52, .112), plate, 0, .715, backZ(0, .715) - .012).rotation.y = Math.PI; add(box(.60, .024, .03), paint, 0, .800, backZ(0, .80) - .010);
  for (const x of [.32, -.24]) add(box(.56, .009, .014), trim, x, .992, .845).rotation.set(.5, .05, .03);
  add(box(.98, .022, .13), paint, 0, ROOF_Y, ROOF_Z).rotation.x = -.12; add(box(.30, .012, .012), std({ color: 0x7a0a0c, emissive: 0xff1408, emissiveIntensity: .6, userData: { brake: true } }), 0, ROOF_Y - .004, ROOF_Z - .066); { const w = add(box(.36, .009, .014), trim, .12, .985, backZ(0, .985) - .012); w.rotation.z = .06; }

  // Seats, dashboard and driver. The dash is also what the driver's view shows, so it has real gauges.
  const helmPlace = new THREE.Group(), helm = new THREE.Group(); body.add(helmPlace); helmPlace.position.set(.36, .895, .43); helmPlace.rotation.x = .42; helmPlace.add(helm);
  { const cloth = std({ color: 0x34373e, roughness: .95 }), plastic = std({ color: 0x2c2e34, roughness: .8 }), soft = std({ color: 0x3a3c43, roughness: .9 }), shirt = std({ color: 0x20242c, roughness: .85 }), glove = std({ color: 0x0b0b0c, roughness: .7 }), skinTone = std({ color: 0xb98468, roughness: .7 }), hat = std({ color: 0xf0ebe2, roughness: .8 });
    add(box(1.36, .04, 3.0), plastic, 0, .33, -.6); add(box(1.4, .20, .34), soft, 0, .83, .74); add(box(1.4, .02, .40), soft, 0, .935, .72).rotation.x = .06;
    // Hood over the gauges, gauges, and a middle console turned to the driver.
    { const hood = new THREE.CylinderGeometry(.21, .21, .16, 28, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, .42, 1), o = add(hood, std({ color: 0x15161a, roughness: .85, side: THREE.DoubleSide }), .36, .945, .56); o.castShadow = false; }
    const dials = pic(512, 192, (g, w, h) => { g.fillStyle = '#050506'; g.fillRect(0, 0, w, h); const dial = (x, r, n, red, needle) => { g.strokeStyle = '#d8d8d2'; g.lineWidth = 3; g.fillStyle = '#e8e6de'; g.font = '700 17px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i <= n; i++) { const a = Math.PI * (.75 + 1.5 * i / n), c = Math.cos(a), s = Math.sin(a); g.strokeStyle = i >= red ? '#ff4a2a' : '#d8d8d2'; g.beginPath(); g.moveTo(x + c * r, 100 + s * r); g.lineTo(x + c * (r - 11), 100 + s * (r - 11)); g.stroke(); if (i % 2 === 0) g.fillText(n > 9 ? i * 20 : i, x + c * (r - 25), 100 + s * (r - 25)); } const a = Math.PI * (.75 + 1.5 * needle); g.strokeStyle = '#ff5a1e'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 100); g.lineTo(x + Math.cos(a) * (r - 14), 100 + Math.sin(a) * (r - 14)); g.stroke(); g.fillStyle = '#1a1a1c'; g.beginPath(); g.arc(x, 100, 10, 0, 7); g.fill(); }; dial(150, 78, 12, 99, .3); dial(362, 78, 7, 6, .4); dial(48, 34, 4, 99, .7); dial(464, 34, 4, 99, .5); });
    const d = add(new THREE.PlaneGeometry(.40, .15), new THREE.MeshBasicMaterial({ map: dials, color: new THREE.Color(3, 2.5, 2.1) }), .36, .945, .552); d.rotation.set(.18, Math.PI, 0, 'YXZ'); d.castShadow = false;
    const console_ = add(box(.34, .26, .06), plastic, -.02, .79, .565); console_.rotation.y = -.16; add(box(.19, .05, .01), new THREE.MeshBasicMaterial({ color: new THREE.Color(.32, .10, .02) }), .0, .865, .53).rotation.y = -.16; for (const x of [-.08, 0, .08]) add(new THREE.CylinderGeometry(.018, .018, .02, 16).rotateX(Math.PI / 2), trim, x, .775, .53);
    for (const x of [-.56, -.32, .10, .60]) { add(box(.10, .05, .012), trim, x, .875, .567); }
    add(box(.22, .24, 1.0), plastic, 0, .45, .05); add(new THREE.CylinderGeometry(.011, .015, .17, 10), plastic, .0, .65, .2); add(new THREE.SphereGeometry(.026, 14, 10), steel, 0, .74, .2);
    for (const x of [-.36, .36]) { add(box(.5, .16, .5), cloth, x, .47, -.04); add(box(.48, .60, .13), cloth, x, .80, -.38).rotation.x = -.2; add(box(.25, .15, .08), cloth, x, 1.165, -.465); for (const k of [-1, 1]) add(box(.07, .44, .16), cloth, x + k * .22, .76, -.32).rotation.x = -.2; }
    add(box(1.26, .15, .46), cloth, 0, .49, -.92); add(box(1.26, .5, .12), cloth, 0, .79, -1.2).rotation.x = -.22; for (const x of [-.36, .36]) add(box(.24, .12, .07), cloth, x, 1.09, -1.27);
    add(new THREE.CapsuleGeometry(.165, .28, 6, 14), shirt, .36, .84, -.23); add(new THREE.SphereGeometry(.10, 20, 14), skinTone, .36, 1.17, -.17); add(new THREE.SphereGeometry(.107, 20, 8, 0, 6.3, 0, 1.45), hat, .36, 1.19, -.17); add(box(.14, .012, .10), hat, .36, 1.205, -.05);
    for (const k of [-1, 1]) { const a = new THREE.Vector3(.36 + k * .21, .97, -.18), e = new THREE.Vector3(.36 + k * .25, .80, .10), b = new THREE.Vector3(.36 + k * .165, .90, .385); for (const [p, q, r] of [[a, e, .05], [e, b, .042]]) { const arm = add(new THREE.CapsuleGeometry(r, p.distanceTo(q), 6, 10), shirt); arm.position.copy(p).lerp(q, .5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()); } add(new THREE.SphereGeometry(.045, 14, 10), glove, b.x, b.y + .02, b.z + .025).scale.set(.8, 1.15, .9); }
    // The steering wheel: three spokes. It turns about its own z.
    add(new THREE.TorusGeometry(.18, .0145, 10, 40), glove, 0, 0, 0, helm); add(new THREE.CylinderGeometry(.058, .062, .035, 24).rotateX(Math.PI / 2), plastic, 0, 0, .012, helm); add(new THREE.CircleGeometry(.02, 20).rotateY(Math.PI), badge, 0, 0, -.007, helm); for (const a of [Math.PI / 2 + .12, -Math.PI / 2 - .12, 0]) { const s = add(box(.034, .125, .014), plastic, Math.sin(a) * .115, -Math.cos(a) * .115, .008, helm); s.rotation.z = a; } add(new THREE.CylinderGeometry(.03, .035, .16, 14).rotateX(Math.PI / 2), plastic, 0, 0, .1, helm); }

  // Twin tail pipes on the left, where the flames come out.
  const pipes = []; for (const x of [.40, .49]) { const z = backZ(x, .25) - .01; add(new THREE.LatheGeometry([[.028, -.08], [.028, .08], [.032, .085], [.036, .08], [.036, -.08]].map(p => new THREE.Vector2(...p)), 28).rotateX(-Math.PI / 2), chrome, x, .245, z); add(new THREE.CircleGeometry(.028, 20).rotateY(Math.PI), well, x, .245, z - .02); pipes.push(new THREE.Vector3(x, .245, z - .1)); }

  // Rocket Bean stickers: on the doors, the rear side windows and the bonnet.
  for (const s of [1, -1]) {
    const stick = (z, y, w, h, size = 1024) => { const m = sticker(hull, { from: [s * 1.8, y, z], dir: [-s, 0, 0], right: [0, 0, -s], w, h, size, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, '#ffffff', '#ffffff'), lift: .005 }); m.renderOrder = 4; body.add(m); };
    stick(-1.13, 1.135, 1.28, .21, 2048); stick(.17, .655, .96, .21);
  }
  body.add(sticker(hull, { from: [0, 2, 1.42], dir: [0, -1, 0], right: [1, 0, 0], w: .54, h: .54, ny: 20, nx: 20, draw: (g, w, h) => logoStack(g, w / 2, h / 2, h * .96, '#ffffff', '#ffffff') }));

  // Wheels: 17 inch with thin crossed spokes.
  const rubber = std({ color: 0x0c0c0d, roughness: .9 }), alloy = std({ color: 0xd2d5da, metalness: .7, roughness: .32, side: THREE.DoubleSide }), R = WHEEL, W = .112, V2 = p => new THREE.Vector2(...p);
  const tyre = [[.218, -.098], [.226, -W], [.262, -W - .006], [R - .022, -W + .001], [R - .006, -W + .016], [R, -W + .034], [R + .001, 0], [R, W - .034], [R - .006, W - .016], [R - .022, W - .001], [.262, W + .006], [.226, W], [.218, .098]].map(V2), spoke = new THREE.Shape(); spoke.moveTo(-.010, .04); spoke.lineTo(.010, .04); spoke.lineTo(.0075, .213); spoke.lineTo(-.0075, .213);
  const spokeGeo = new THREE.ExtrudeGeometry(spoke, { depth: .013, bevelEnabled: true, bevelSize: .003, bevelThickness: .004, bevelSegments: 1 }).rotateY(Math.PI / 2), wheels = [];
  for (const [x, z] of [[1, AXLES[0]], [-1, AXLES[0]], [1, AXLES[1]], [-1, AXLES[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (TRACK / 2 + .008), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 56).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out); add(new THREE.LatheGeometry([[.17, -.095], [.205, -.05], [.206, .055], [.214, .09], [.224, .104], [.23, .102]].map(V2), 48).rotateZ(-Math.PI / 2), alloy, 0, 0, 0, out);
    for (let i = 0; i < 20; i++) { const g = add(spokeGeo, alloy, .058, 0, 0, out), h = new THREE.Group(); out.remove(g); h.add(g); h.rotation.x = Math.floor(i / 2) * Math.PI / 5; g.rotation.x = i % 2 ? .17 : -.17; g.position.set(.058, 0, i % 2 ? -.018 : .018); out.add(h); }
    add(new THREE.CylinderGeometry(.056, .062, .03, 28).rotateZ(-Math.PI / 2), alloy, .064, 0, 0, out); add(new THREE.CircleGeometry(.03, 24).rotateY(Math.PI / 2), badge, .0805, 0, 0, out); add(new THREE.CylinderGeometry(.155, .155, .022, 40).rotateZ(Math.PI / 2), steel, 0, 0, 0, out);
    wheels.push({ pivot, spin });
  }
  merge(body, hull, lining, glass, helmPlace, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  return finish({ car, body, wheels, glow, pipes, helm, eye: [.36, 1.165, .02] }, { id: 'e36', axles: AXLES, flake: .9, bare: 'max(trimM, max(lens, chromeM))', disc: .155, wipe: { at: .85, stretch: 1.25, x: [.44, -.14], reach: .52, from: .18 } });
}
