// A red Volkswagen T2 bus with a white roof and Rocket Bean stickers. Built like the other cars: one smooth shell through cross-sections,
// with glass, grille, louvres and panel gaps drawn on it by the paint shader. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { merge, above } from './car.js';
import { sticker, logoLine } from './brand.js';

const FRONT = 2.17, BACK = -2.2, AXLES = [1.13, -1.27], ARCH = { r: .368, y: .335 }, WHEEL = .33, TRACK = 1.41, GUTTER = 1.725;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const curve = pts => { const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
const top = curve([[2.17, 1.86], [1.95, 1.90], [1.6, 1.932], [1.0, 1.948], [0, 1.95], [-1.4, 1.948], [-1.9, 1.93], [-2.2, 1.87]]);
const width = curve([[2.17, .815], [1.8, .85], [1.2, .86], [-1.4, .86], [-1.9, .85], [-2.2, .82]]);
const under = curve([[2.17, .34], [1.7, .29], [.8, .27], [-1, .27], [-1.8, .30], [-2.2, .36]]);
const shoulder = () => 1.09;
// The face is upright and very round at its corners; the windscreen leans back from the belt line, and the roof rolls over both ends.
function wrap(x, y, z) {
  const ax = Math.abs(x) / .86, f = smooth(1.15, FRONT, z), g = smooth(.75, FRONT, z), r = smooth(-1.5, BACK, z), lean = u => Math.sqrt(u * u + .0016) + u - .04;   // a soft knee at the belt
  return z - f * (.30 * ax ** 3.2 + .05 * smooth(.62, .34, y)) + f * .02 * bell(y, .82, .3) - g * (.27 * lean(y - 1.10) + .26 * smooth(1.66, 1.98, y))
    + r * (.15 * ax ** 4 + .05 * smooth(.62, .34, y) + .12 * lean(y - 1.12) + .16 * smooth(1.68, 1.98, y));
}
function flare(x, y, z) {
  if (Math.abs(x) < .5) return 0; const far = Math.min(...AXLES.map(a => Math.hypot(z - a, y - ARCH.y)));
  return .016 * bell(far, ARCH.r + .015, .05) * smooth(.95, .8, y) + .012 * smooth(1.02, 1.055, y) * smooth(1.13, 1.075, y) + .012 * bell(y, GUTTER, .016);
}
const SUB = 5, FIL = 5, CROWN = 12;
function section(z) {
  const w = width(z), yb = under(z), ys = shoulder(z), yt = top(z), ye = yt - .15, base = w - .022, xe = base - (ye - ys) * .15;
  const c = [[0, yb], [w - .11, yb], [w - .015, yb + .10], [w, .70], [w - .006, ys - .035], [base, ys + .012], [xe, ye], [xe * .86, ye + (yt - ye) * (1 - .86 ** 2)]], fil = [0, .05, .06, .14, .03, .02, .13, 0], out = [];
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
      x *= scale; y = cy + (y - cy) * scale; line.push(pos.length / 3); pos.push(x * side, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]); };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = .06, CAP = 24, FC = 1.05, BC = 1.05;
  for (let k = CAP; k >= 1; k--) row(FRONT, 1 - (k / CAP) * .999, FC, R);
  for (let k = 5; k >= 1; k--) { const a = k / 5 * Math.PI / 2; row(FRONT - R + R * Math.sin(a), 1, FC, R * (1 - Math.cos(a))); }
  for (let z = FRONT - R; z > BACK + R; z -= .05) row(z, 1, 1, 0); row(BACK + R, 1, 1, 0);
  for (let k = 1; k <= 5; k++) { const a = k / 5 * Math.PI / 2; row(BACK + R - R * Math.sin(a), 1, BC, R * (1 - Math.cos(a))); }
  for (let k = 1; k <= CAP; k++) row(BACK, 1 - (k / CAP) * .999, BC, R);
  const n = rows[0].length; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('rest', g.attributes.position); return g;   // `rest` keeps the paint in its place when a crash moves the metal
}

const DETAIL = `
  float ax = abs(vP.x), st = vI.y, y = vP.y, zz = vP.z;
  float inArch = min(length(vec2(zz - ${AXLES[0].toFixed(3)}, y - ${ARCH.y})), length(vec2(zz + ${(-AXLES[1]).toFixed(3)}, y - ${ARCH.y}))); if (inArch < ${ARCH.r} && ax > .5) discard;
  bool body = vI.x > 0., cap = vI.x < 0.;
  roofM = aa(${GUTTER} - .004 - y); trimM = max(trimM, aa(abs(y - ${GUTTER} + .010) - .004) * .9);
  float seal = 1.;
  if (body && y < 1.7) {
    // Front door with its little vent window, the sliding door, and the long rear window: all with round corners.
    float low = max(1.175 - y, y - 1.625), a = smax(smax(low, st - 1.70, .09), .80 - st, .09), b = smax(smax(low, st - .60, .09), -.46 - st, .09), c = smax(smax(low, st + .60, .09), -1.66 - st, .09), w = min(a, min(b, c));
    float vent = abs(st - 1.36) - .013; seal = w; if (a < 0.) { trimM = max(trimM, aa(vent)); w = max(w, -vent); }
    glassM = aa(w);
    // Air for the engine comes in through louvres behind the last window.
    float l = smax(max(1.27 - y, y - 1.60), max(st + 1.76, -2.0 - st), .03); louvre = aa(l) * smoothstep(.25, .6, fract((y - 1.27) / .041)); ink = max(ink, aa(l) * .5); }
  if (cap && zz > 1.3) {
    float ws = smax(smax(ax - .765 + .12 * (y - 1.2), 1.150 - y, .14), y - 1.680, .14); glassM = aa(ws); seal = ws;
    // Fresh air grille under the screen.
    float g = smax(max(ax - .37, y - 1.068), 1.000 - y, .02); trimM = max(trimM, aa(g)); slats = aa(g) * step(.5, fract((y - 1.0) / .0136)); cut(g - .004, .003, 1.); }
  if (cap && zz < -1.3) {
    float rw = smax(smax(ax - .60, 1.185 - y, .09), y - 1.605, .09); glassM = aa(rw); seal = rw;
    cut(smax(smax(ax - .665, 1.02 - y, .06), y - 1.675, .06), .0034, 1.); cut(smax(smax(ax - .50, .545 - y, .05), y - .945, .05), .0034, 1.); }
  float rim = step(abs(seal), .06); trimM = max(trimM, rim * aa(abs(seal - .010) - .012)); chromeM = rim * aa(abs(seal - .013) - .0035);
  if (body && y < 1.69) {
    float d1 = smax(max(st - 1.80 + .05 * smoothstep(.9, .3, y), .70 - st), max(.36 - y, y - 1.672), .05); cut(d1, .0034, step(.40, inArch));
    float d2 = smax(max(st - .67, -.53 - st), max(.33 - y, y - 1.672), .05); if (vP.x < 0.) { cut(d2, .0034, 1.); float rail = max(abs(y - 1.018) - .008, max(st + .53, -1.98 - st)); trimM = max(trimM, aa(rail)); ink = max(ink, .5 * aa(rail - .01)); }
    else cut(length(vec2(st + 1.95, y - .80)) - .075, .003, 1.);
    cut(y - .375, .0026, step(.42, inArch) * step(st, 1.8) * step(-2., st) * .7); }
  ink = max(ink, .55 * smoothstep(.022, .0, abs(y - 1.03)) * (1. - aa(ax - .42) * step(1.3, zz)));   // shade under the belt crease
`;
function shellMaterial(color, part) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0xd8d0c0, roughness: .95, emissive: 0x2a2520, side: THREE.BackSide }) : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 1.8, metalness: .12, roughness: .36, clearcoat: 1, clearcoatRoughness: .04 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 't2-' + part;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info, rest; varying vec3 vI, vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = info; vP = rest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define PART ${PART}
#include <common>
      varying vec3 vI, vP;
      float aa(float d){ float w = fwidth(d) * .75 + 1e-5; return 1. - smoothstep(-w, w, d); }
      float line(float d, float w){ float f = max(fwidth(d), 1e-5); return (1. - smoothstep(w, w + f * 1.2, abs(d))) * min(1., w * 2.5 / f); }
      #define cut(D, W, K) { float d_ = D, f_ = max(fwidth(d_), 1e-5), w_ = W * .5, k_ = K; gap = max(gap, k_ * (1. - smoothstep(max(w_ - f_ * .5, 0.), max(w_, f_ * .25) + f_ * .5, abs(d_))) * min(1., W * 3.2 / f_)); ink = max(ink, k_ * .32 * exp(-pow(d_ / .008, 2.))); }
      float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.); return max(a, b) + h * h / (4. * k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float glassM = 0., trimM = 0., gap = 0., ink = 0., chromeM = 0., slats = 0., louvre = 0., roofM = 0.; ${DETAIL}
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      trimM *= 1. - max(glassM, chromeM); if (PART > 0) { trimM = gap = ink = chromeM = slats = louvre = roofM = 0.; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .77, .70), roofM * (1. - trimM)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.013), trimM); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10), slats); diffuseColor.rgb *= 1. - .93 * louvre;
      if (PART == 1) diffuseColor.rgb = vec3(.004, .006, .008);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80), chromeM); diffuseColor.rgb *= 1. - .92 * gap;`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .88 * gap) * (1. - .6 * ink);
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.a = mix(.92, mix(.78, .38, smoothstep(.72, .80, vP.z)), smoothstep(.0, .55, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, .62, trimM), .14, chromeM);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1. - trimM), 1., chromeM);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= (1. - .96 * trimM) * (1. - gap) * (1. - louvre);
      #endif`);
  };
  return battered(m);
}

export function buildT2() {
  const car = new THREE.Group(), body = new THREE.Group(), glow = { value: 0 }, COLOR = 0xa80d0a; car.add(body); car.userData.lamps = [.57, .775, 2.12];
  const std = o => new THREE.MeshStandardMaterial(o), paint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 1.8, metalness: .12, roughness: .36, clearcoat: 1, clearcoatRoughness: .04 });
  const trim = std({ color: 0x0d0e10, roughness: .6 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }), chrome = std({ color: 0xdfe2e6, metalness: 1, roughness: .13, side: THREE.DoubleSide }), white = std({ color: 0xe6e0d2, roughness: .35 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), V2 = p => new THREE.Vector2(...p), V = (...p) => new THREE.Vector3(...p);
  const skin = shell(), hull = add(skin, shellMaterial(COLOR, 'paint')), lining = add(skin, shellMaterial(COLOR, 'lining')), glass = add(above(skin, 1.1), shellMaterial(COLOR, 'glass')); hull.material.shadowSide = THREE.DoubleSide; lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  // Which way the skin faces at (x, y) on the front (1) or back (-1), for parts that lie on it.
  const face = (o, x, y, s, out = 0) => { const f = s > 0 ? frontZ : backZ, e = .01, n = V(-(f(x + e, y) - f(x - e, y)) / (2 * e), -(f(x, y + e) - f(x, y - e)) / (2 * e), 1).normalize().multiplyScalar(s); o.position.set(x, y, f(x, y)).addScaledVector(n, out); o.lookAt(o.position.clone().add(n)); return o; };

  const lens = std({ color: 0xcfd3d6, roughness: .12, emissive: 0xfff0cf, emissiveIntensity: 1 }), amber = std({ color: 0xd0560a, roughness: .25, emissive: 0xff5a00, emissiveIntensity: .25 });
  // Old headlamp glass: upright ribs over a silver bowl, brightest at the bulb. The middle of a lamp is at x = +-.565, y = .775.
  lens.customProgramCacheKey = () => 't2-head'; lens.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 lq = sink(.05) - vec2(.565, .775), lf = vec2(abs(vSpot.x), vSpot.y) - vec2(.565, .775); float rib = mix(ribs(lf.x, 105.), ribs(lf.x + .5 * lf.y, 48.), step(.035, abs(lf.y))), bowl = cup(lq, .09), bulb = exp(-dot(lq, lq) * 1900.); diffuseColor.rgb = vec3(.60, .62, .64) * bowl * (.45 + .7 * rib);`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= (.18 + .5 * bowl * night + bulb * (5. + 4. * night)) * (.55 + .6 * rib);'); };
  amber.customProgramCacheKey = () => 't2-amber'; amber.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= .55 + .75 * prisms(sink(.010), 62.);'); };
  const lampRed = std({ color: 0x7a0508, roughness: .2, emissive: 0xff0805, emissiveIntensity: 1 }); lampRed.customProgramCacheKey = () => 't2-tail'; lampRed.onBeforeCompile = s => { s.uniforms.brakeGlow = glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float brakeGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec2 tq = sink(.010), td = sink(.05); float inTail = .45 + .75 * prisms(tq, 62.), bulb = exp(-pow(length(td - vec2(.665, vSpot.y > .80 ? .86 : .753)) / .032, 2.)); diffuseColor.rgb *= .5 + inTail; totalEmissiveRadiance *= inTail * (.05 + .20 * night + bulb * (.45 + night) + brakeGlow * (1.1 + 4.5 * bulb)); }'); };
  for (const x of [-1, 1]) {
    for (const z of AXLES) { add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .36, 32, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .655, ARCH.y, z).castShadow = false; add(new THREE.CircleGeometry(ARCH.r + .012, 32, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .48, ARCH.y, z).castShadow = false; }
    // Headlights in chrome rings, indicators beside the grille, and tall tail lamps.
    { const g = face(new THREE.Group(), x * .565, .775, 1, .002); body.add(g); add(new THREE.LatheGeometry([[.088, -.05], [.112, -.05], [.112, .002], [.104, .016], [.092, .018], [.088, .008]].map(V2), 40).rotateX(Math.PI / 2), chrome, 0, 0, 0, g); add(new THREE.SphereGeometry(.2, 28, 8, 0, 6.2832, 0, .46).rotateX(Math.PI / 2), lens, 0, 0, -.168, g); }
    { const g = face(new THREE.Group(), x * .565, 1.018, 1, .0); body.add(g); add(box(.15, .062, .03), chrome, 0, 0, 0, g); add(box(.136, .048, .03), amber, 0, 0, .006, g); }
    { const g = face(new THREE.Group(), x * .665, .86, -1, 0); body.add(g); add(box(.112, .315, .04), chrome, 0, 0, 0, g); for (const [y, h, m] of [[.108, .083, amber], [.0, .118, lampRed], [-.107, .083, lampRed]]) add(box(.098, h, .04), m, 0, y, .009, g); }
    // Round mirrors on thin arms, and door handles.
    const m = new THREE.Group(); m.position.set(x * 1.0, 1.30, 1.50); body.add(m); add(new THREE.SphereGeometry(1, 20, 12).scale(.082, .105, .03), chrome, 0, 0, .012, m); add(new THREE.CircleGeometry(1, 24).rotateY(Math.PI).scale(.074, .096, 1), chrome, 0, 0, -.021, m);
    { const a = V(x * .85, 1.12, 1.56), b = V(x * .99, 1.27, 1.52), arm = add(new THREE.CapsuleGeometry(.008, a.distanceTo(b), 4, 8), chrome); arm.position.copy(a).lerp(b, .5); arm.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); }
    for (const z of x > 0 ? [.80] : [.80, .57]) add(new THREE.CapsuleGeometry(.011, .11, 6, 10).rotateX(Math.PI / 2), chrome, x * (sideX(z, .985) + .014), .985, z).scale.y = 1.4;
  }
  // Bumpers: a deep blade that follows the round corners and runs a little way along the sides.
  for (const s of [1, -1]) { const y = s > 0 ? .50 : .52, f = s > 0 ? frontZ : backZ, pts = []; for (let i = 0; i <= 26; i++) { const q = i / 13 - 1, x = q * .85, side = Math.max(0, Math.abs(q) - .86) / .14; pts.push(V(x + Math.sign(q) * .035 * side, 0, f(x, .8) + s * (.055 - .10 * side))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 52, .032, 8).scale(1, 2.5, 1), white, 0, y, 0); for (const x of [-.5, .5]) add(box(.05, .06, .12), trim, x, y, f(x, .5) + s * .0); }
  // The big round emblem.
  const emblem = pic(256, 256, g => { g.strokeStyle = '#f1ede2'; g.lineWidth = 17; g.lineJoin = 'miter'; g.beginPath(); g.arc(128, 128, 117, 0, 7); g.stroke(); g.save(); g.beginPath(); g.arc(128, 128, 116, 0, 7); g.clip(); g.lineWidth = 19; g.beginPath(); g.moveTo(80, 8); g.lineTo(128, 116); g.lineTo(176, 8); g.stroke(); g.beginPath(); g.moveTo(24, 62); g.lineTo(86, 214); g.lineTo(128, 134); g.lineTo(170, 214); g.lineTo(232, 62); g.stroke(); g.restore(); });
  const badge = std({ map: emblem, alphaTest: .4, transparent: true, roughness: .3, side: THREE.DoubleSide }); for (let i = 0; i < 4; i++) add(new THREE.CircleGeometry(.158, 40), badge, 0, .775, frontZ(0, .775) + .006 + i * .004);   // four layers give it depth
  const plate = std({ map: pic(512, 112, (g) => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1a4fa8'; g.fillRect(0, 0, 44, 112); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 506, 106); g.fillStyle = '#111'; g.font = '700 88px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RB 1972', 280, 60); }), roughness: .45 });
  add(new THREE.PlaneGeometry(.46, .10), plate, 0, .50, frontZ(0, .8) + .092); add(new THREE.PlaneGeometry(.46, .10), plate, 0, .72, backZ(0, .72) - .012).rotation.y = Math.PI; add(box(.2, .03, .04), chrome, 0, .80, backZ(0, .80) - .015); add(box(.12, .035, .03), chrome, 0, 1.075, backZ(0, 1.075) - .012);
  // Wipers rest along the lower edge of the screen.
  for (const x of [.36, -.30]) { const a = V(x + .26, 1.19, 0), b = V(x - .26, 1.165, 0); a.z = frontZ(a.x, a.y) + .012; b.z = frontZ(b.x, b.y) + .012; const w = add(new THREE.CapsuleGeometry(.006, a.distanceTo(b), 4, 6), trim); w.position.copy(a).lerp(b, .5); w.position.z = frontZ(x, 1.18) + .012; w.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize()); }

  // Cab: a thin dash, a big nearly flat wheel, a front bench, the driver, and two benches behind.
  const helmPlace = new THREE.Group(), helm = new THREE.Group(); body.add(helmPlace); helmPlace.position.set(.38, 1.14, 1.60); helmPlace.rotation.x = .90; helmPlace.add(helm);
  { const cloth = std({ color: 0x5a4632, roughness: .95 }), pad = std({ color: 0x343436, roughness: .85 }), metal = std({ color: COLOR, roughness: .45 }), shirt = std({ color: 0xcf734f, roughness: .85 }), skinTone = std({ color: 0xb98468, roughness: .7 }), hat = std({ color: 0x0d0c0c, roughness: .8 }), rim = std({ color: 0x4a4a4c, roughness: .4 });
    add(box(1.56, .04, 3.5), pad, 0, .53, -.25); add(box(1.5, .30, .05), metal, 0, .93, 1.80); add(box(1.52, .045, .20), pad, 0, 1.095, 1.83); add(box(.62, .21, .12), pad, .38, 1.105, 1.825);
    const dials = pic(512, 160, (g, w, h) => { g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, w, h); const dial = (x, r, n, needle) => { g.fillStyle = '#050506'; g.strokeStyle = '#8c8c88'; g.lineWidth = 4; g.beginPath(); g.arc(x, 80, r, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#e8e6de'; g.fillStyle = '#e8e6de'; g.lineWidth = 3; g.font = '700 16px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i <= n; i++) { const a = Math.PI * (.75 + 1.5 * i / n), c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(x + c * (r - 6), 80 + s * (r - 6)); g.lineTo(x + c * (r - 16), 80 + s * (r - 16)); g.stroke(); if (n === 7) g.fillText(i * 20, x + c * (r - 30), 80 + s * (r - 30)); } const a = Math.PI * (.75 + 1.5 * needle); g.strokeStyle = '#ff5a1e'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 80); g.lineTo(x + Math.cos(a) * (r - 14), 80 + Math.sin(a) * (r - 14)); g.stroke(); }; dial(256, 72, 7, .15); dial(100, 60, 4, .6); dial(412, 60, 4, .4); });
    const d = add(new THREE.PlaneGeometry(.50, .155), new THREE.MeshBasicMaterial({ map: dials, color: new THREE.Color(1.6, 1.5, 1.35) }), .38, 1.135, 1.752); d.rotation.set(.2, Math.PI, 0, 'YXZ'); d.castShadow = false; add(box(.24, .06, .02), trim, -.05, .97, 1.768); add(box(.36, .16, .015), trim, -.48, .95, 1.775);
    for (const x of [-.36, .38]) { add(box(x > 0 ? .54 : .84, .16, .50), cloth, x, .82, .84); add(box(x > 0 ? .54 : .84, .60, .13), cloth, x, 1.14, .58).rotation.x = -.12; }
    for (const z of [-.42, -1.35]) { add(box(1.44, .16, .48), cloth, 0, .82, z); add(box(1.44, .56, .12), cloth, 0, 1.12, z - .26).rotation.x = -.12; }
    add(new THREE.CapsuleGeometry(.17, .30, 6, 14), shirt, .38, 1.17, .83); add(new THREE.SphereGeometry(.10, 20, 14), skinTone, .38, 1.52, .87); add(new THREE.SphereGeometry(.107, 20, 8, 0, 6.3, 0, 1.45), hat, .38, 1.54, .87); add(box(.14, .012, .10), hat, .38, 1.555, .97);
    for (const k of [-1, 1]) { const a = V(.38 + k * .21, 1.30, .87), e = V(.38 + k * .29, 1.08, 1.18), b = V(.38 + k * .205, 1.145, 1.53); for (const [p, q, r] of [[a, e, .052], [e, b, .042]]) { const arm = add(new THREE.CapsuleGeometry(r, p.distanceTo(q), 6, 10), shirt); arm.position.copy(p).lerp(q, .5); arm.quaternion.setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()); } add(new THREE.SphereGeometry(.044, 14, 10), skinTone, b.x, b.y + .005, b.z + .035).scale.set(.85, .9, 1.1); }
    // Two spokes and a horn button; the wheel turns about its own z.
    add(new THREE.TorusGeometry(.212, .0125, 10, 44), rim, 0, 0, 0, helm); add(new THREE.CylinderGeometry(.045, .055, .035, 24).rotateX(Math.PI / 2), rim, 0, 0, .02, helm); add(new THREE.CircleGeometry(.036, 24).rotateY(Math.PI), badge, 0, 0, .0, helm); for (const a of [Math.PI / 2 + .3, -Math.PI / 2 - .3]) { const s = add(box(.032, .17, .012), rim, Math.sin(a) * .125, -Math.cos(a) * .125, .012, helm); s.rotation.z = a; } add(new THREE.CylinderGeometry(.018, .02, .42, 12).rotateX(Math.PI / 2), trim, 0, 0, .24, helm); }

  // One tail pipe on the left, where the flames come out.
  const pipes = []; { const x = .42, z = backZ(x, .36) - .02; add(new THREE.LatheGeometry([[.026, -.10], [.026, .08], [.03, .085], [.033, .08], [.033, -.10]].map(V2), 24).rotateX(-Math.PI / 2), chrome, x, .335, z); add(new THREE.CircleGeometry(.026, 20).rotateY(Math.PI), well, x, .335, z - .02); pipes.push(V(x, .335, z - .1)); }

  // Rocket Bean stickers: large along both sides, on the rear side windows, and on the back window.
  for (const s of [1, -1]) { const stick = (z, y, w, h, size) => { const m = sticker(hull, { from: [s * 1.8, y, z], dir: [-s, 0, 0], right: [0, 0, -s], w, h, size, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, '#ffffff', '#ffffff'), lift: .006 }); m.renderOrder = 4; body.add(m); }; stick(-.07, .80, 2.0, .32, 2048); stick(-1.13, 1.40, .94, .17, 1024); }
  { const m = sticker(hull, { from: [0, 1.40, -3], dir: [0, 0, 1], right: [-1, 0, 0], w: 1.0, h: .18, size: 1024, lift: .006, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, '#ffffff', '#ffffff') }); m.renderOrder = 4; body.add(m); }

  // Wheels: steel discs in the roof's white with chrome hub caps.
  const rubber = std({ color: 0x0c0c0d, roughness: .9 }), disc = std({ color: 0xf0ebdf, roughness: .45, side: THREE.DoubleSide }), R = WHEEL, W = .098, wheels = [];
  const tyre = [[.188, -.086], [.196, -W], [.25, -W - .010], [R - .024, -W], [R - .006, -W + .018], [R, -W + .036], [R + .001, 0], [R, W - .036], [R - .006, W - .018], [R - .024, W], [.25, W + .010], [.196, W], [.188, .086]].map(V2);
  for (const [x, z] of [[1, AXLES[0]], [-1, AXLES[0]], [1, AXLES[1]], [-1, AXLES[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (TRACK / 2 + .02), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 48).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out); add(new THREE.LatheGeometry([[.0, .035], [.11, .035], [.135, .055], [.155, .052], [.168, .025], [.18, .025], [.186, .085], [.197, .100], [.202, .094]].map(V2), 48).rotateZ(-Math.PI / 2), disc, 0, 0, 0, out);
    add(new THREE.LatheGeometry([[.0, .098], [.035, .096], [.065, .088], [.09, .070], [.105, .040]].map(V2), 40).rotateZ(-Math.PI / 2), chrome, 0, 0, 0, out); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; add(box(.004, .020, .034), trim, .040, Math.cos(a) * .172, Math.sin(a) * .172, out).rotation.x = a; }
    wheels.push({ pivot, spin });
  }
  merge(body, hull, lining, glass, helmPlace, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  return finish({ car, body, wheels, glow, pipes, helm, eye: [.35, 1.50, 1.17] }, { id: 't2', axles: AXLES, flake: 0, bare: '0.', disc: 0, wipe: { up: true, at: 1.17, stretch: 1, x: [.40, -.26], reach: .44, from: 1.3 } });
}
