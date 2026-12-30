// A black 2025 Ford Tourneo Connect with the Rocket Bean logo on its side windows. Built like the E46: one smooth shell through
// cross-sections, with glass, lamps, grille and panel gaps drawn on it by the paint shader. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { merge, above } from './car.js';
import { sticker, logoLine, logoStack, COPPER, CREAM } from './brand.js';

const FRONT = 2.2, BACK = -2.3, AXLES = [1.31, -1.445], ARCH = { r: .378, y: .335 }, WHEEL = .33, TRACK = 1.56;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const curve = pts => { const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
const top = curve([[2.2, .93], [2.08, .985], [1.8, 1.045], [1.4, 1.105], [1.22, 1.135], [1.1, 1.2], [.8, 1.42], [.5, 1.625], [.28, 1.735], [.05, 1.785], [-.5, 1.815], [-1.3, 1.815], [-2.0, 1.79], [-2.3, 1.76]]);
const width = curve([[2.2, .86], [1.8, .905], [1.3, .922], [0, .925], [-1.5, .925], [-2.0, .915], [-2.3, .89]]);
const under = curve([[2.2, .2], [1.6, .19], [.8, .2], [-1, .2], [-1.9, .25], [-2.3, .3]]);
const crown = curve([[2.2, .03], [1.3, .055], [.9, .06], [.2, .05], [-2, .045], [-2.3, .03]]);
const shoulder = z => Math.min(1.06, top(z) - .11);
// The nose rounds back to the corners; the tailgate leans forward a little towards the roof.
function wrap(x, y, z) {
  const ax = Math.abs(x) / .92, f = smooth(1.2, FRONT, z), f2 = smooth(1.85, FRONT, z), r = smooth(-1.5, BACK, z), r2 = smooth(-1.95, BACK, z);
  return z - f * .24 * ax ** 3 + f2 * (.05 * bell(y, .42, .16) - .07 * smooth(.62, 1, y) - .04 * smooth(.3, .18, y)) + r * .07 * ax ** 5 + r2 * (.17 * smooth(1.05, 1.8, y) - .05 * bell(y, .48, .14) + .03 * smooth(.6, .75, y));
}
function flare(x, y, z) {
  if (Math.abs(x) < .7 || y > 1.02) return 0; const far = Math.min(...AXLES.map(a => Math.hypot(z - a, y - ARCH.y)));
  return .016 * bell(far, ARCH.r + .02, .055) * smooth(1, .8, y) + .012 * smooth(.86, .9, y) * smooth(1.02, .95, y) * smooth(2, 1.5, Math.abs(z)) + .016 * smooth(.38, .33, y) * smooth(.4, .5, far) * smooth(1.35, 1.1, Math.abs(z));
}
const SUB = 5, FIL = 5, CROWN = 14;
function section(z) {
  const w = width(z), yb = under(z), ys = shoulder(z), yt = top(z), ye = Math.max(ys + .02, yt - crown(z)), base = w - .035, xe = base - (ye - ys) * .2;
  const c = [[0, yb], [w - .12, yb], [w - .02, yb + .09], [w, .62], [w - .012, ys - .02], [base, ys + .012], [xe, ye], [xe * .86, ye + (yt - ye) * (1 - .86 ** 2)]], fil = [0, .05, .05, .14, .03, .02, .075, 0], out = [];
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
      if (z > 1.2 && p[2] > 6.5) y += .013 * bell(p[0], .3 + (2.1 - z) * .3, .07) * smooth(1.2, 1.4, z) * smooth(2.18, 1.95, z);   // bonnet ridges
      x *= scale; y = cy + (y - cy) * scale; line.push(pos.length / 3); pos.push(x * side, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]); };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = .05, CAP = 22, FC = .6, BC = 1.05;
  for (let k = CAP; k >= 1; k--) row(FRONT, 1 - (k / CAP) * .999, FC, R);
  for (let k = 5; k >= 1; k--) { const a = k / 5 * Math.PI / 2; row(FRONT - R + R * Math.sin(a), 1, FC, R * (1 - Math.cos(a))); }
  for (let z = FRONT - R; z > BACK + R; z -= .042) row(z, 1, .6, 0); row(BACK + R, 1, .6, 0);
  for (let k = 1; k <= 5; k++) { const a = k / 5 * Math.PI / 2; row(BACK + R - R * Math.sin(a), 1, BC, R * (1 - Math.cos(a))); }
  for (let k = 1; k <= CAP; k++) row(BACK, 1 - (k / CAP) * .999, BC, R);
  const n = rows[0].length; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setAttribute('rest', g.attributes.position); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const DETAIL = `
  float ax = abs(vP.x), st = vI.y, y = vP.y, zz = vP.z;
  float inArch = min(length(vec2(zz - ${AXLES[0].toFixed(3)}, y - ${ARCH.y})), length(vec2(zz + ${(-AXLES[1]).toFixed(3)}, y - ${ARCH.y}))); if (inArch < ${ARCH.r} && ax > .5) discard;
  bool body = vI.x > 0., side = vI.x > 4.6 && vI.x < 6.3, roof = vI.x >= 6.3; float glassM = 0., trimM = 0., gap = 0., head = 0., tail = 0., mesh = 0., ink = 0., chromeM = 0.;
  // Side windows: door, sliding door and the long rear quarter, joined by black pillars.
  if (side) { float low = smax(1.125 - y, .062 - vI.z, .03);
    float a = smax(smax(low, st - 1.02, .05), .07 - st, .03), b = smax(smax(low, st + .03, .03), -.93 - st, .03), c = smax(smax(low, st + 1.03, .03), -2.02 - st, .07), w = min(a, min(b, c));
    glassM = aa(w); cut(w - .005, .004, 1.); trimM = aa(max(max(1.10 - y, .045 - vI.z), max(st - 1.06, -2.06 - st))); }
  if (roof) { float ws = smax(smax(.05 - vI.z, st - 1.16, .06), .36 - st, .06); glassM = aa(ws); cut(ws - .005, .004, 1.); trimM = aa(max(st - 1.27, 1.1 - st)); }
  if (zz < -1.98) { float rw = smax(smax(ax - .70, 1.16 - y, .06), y - 1.66, .06); if (!side || ax < .72) { glassM = max(glassM, aa(rw)); cut(rw - .006, .004, 1.); }
    cut(smax(ax - .80, .50 - y, .04), .004, step(y, 1.7)); 
    float t = smax(smax(.735 + .05 * smoothstep(1.0, 1.4, y) - ax, y - 1.50, .03), .90 - y, .03); tail = aa(t) * (1. - glassM); lampD = t; trimM = max(trimM, aa(t - .008)); trimM = max(trimM, aa(max(y - .52, .1 - y))); }
  if (body && !roof && y < 1.12) {                    // doors, and the rail the sliding door runs in
    float d1 = smax(max(st - 1.08 - .04 * smoothstep(.6, .3, y), .02 - st), .30 - y, .05), d2 = smax(max(st - .0, -1.0 - st), .30 - y, .05); cut(d1, .004, 1.); cut(d2, .004, step(.40, inArch)); cut(y - 1.0, .006, step(st, -1.) * step(-2.05, st));
    trimM = max(trimM, aa(y - .335)); trimM = max(trimM, aa(inArch - ${(ARCH.r + .045).toFixed(3)}) * step(.5, ax)); trimM = max(trimM, aa(smax(max(abs(y - .47) - .03, st - 1.0), -1.0 - st, .02)) * step(.43, inArch)); }
  if (roof && st > 1.25) cut(ax - .74 + .1 * smoothstep(1.4, 2.1, st), .004, 1.);
  if (zz > 1.6 && y < 1.02) {
    // The wide six-sided grille with bars, the lower intake, and slim lamps that reach round the corners.
    float g = smax(max(ax - .56 + .5 * max(y - .74, 0.) + .7 * max(.68 - y, 0.), y - .845), .535 - y, .04); mesh = aa(g); chromeM = line(g, .009); trimM = max(trimM, mesh); mouthD = g; bars = mesh * step(.60, fract((y - .535) / .062));
    float l = smax(smax(ax - .60, y - .43, .04), .25 - y, .04), f = smax(smax(abs(ax - .74) - .085, y - .50, .04), .33 - y, .04); trimM = max(trimM, max(aa(l), aa(f)));
    float e = smax(smax(.585 - .25 * (y - .80) - ax, y - .925 + .05 * (.8 - ax), .03), .775 + .10 * max(ax - .6, 0.) - y, .03); e = max(e, 1.72 - zz); head = aa(e); eyesD = e; trimM = max(trimM, aa(e - .008)); }
`;
// `gate` is for the copy of the shell that shows only the tailgate; the rest of the car leaves it out while `hole` is 1.
function shellMaterial(color, glow, part, hole, gate = 0) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: .95, side: THREE.BackSide }) : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 2.2, metalness: .35, roughness: .3, clearcoat: 1, clearcoatRoughness: .03 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 'tourneo-' + part + gate;
  m.onBeforeCompile = s => {
    s.uniforms.brakeGlow = glow; s.uniforms.hole = hole;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info, rest; varying vec3 vI, vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = info; vP = rest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define PART ${PART}
#define GATE ${gate}
#include <common>
      varying vec3 vI, vP; uniform float brakeGlow, hole;
      float aa(float d){ float w = fwidth(d) * .75 + 1e-5; return 1. - smoothstep(-w, w, d); }
      float line(float d, float w){ float f = max(fwidth(d), 1e-5); return (1. - smoothstep(w, w + f * 1.2, abs(d))) * min(1., w * 2.5 / f); }
      #define cut(D, W, K) { float d_ = D, f_ = max(fwidth(d_), 1e-5), w_ = W * .5, k_ = K; gap = max(gap, k_ * (1. - smoothstep(max(w_ - f_ * .5, 0.), max(w_, f_ * .25) + f_ * .5, abs(d_))) * min(1., W * 3.2 / f_)); ink = max(ink, k_ * .35 * exp(-pow(d_ / .009, 2.))); }
      float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.); return max(a, b) + h * h / (4. * k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float lampD = 1., eyesD = 1., mouthD = 1., bars = 0.; ${DETAIL}
      if (GATE == 1 || hole > .5) { bool door = zz < -1.98 && y < 1.72 && smax(ax - mix(.80, .728, smoothstep(.84, .90, y)), .50 - y, .04) < 0.; if (door != (GATE == 1)) discard; }
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      trimM *= 1. - max(glassM, max(head, tail)); gap *= 1. - max(head, tail); if (PART > 0) { trimM = gap = ink = head = tail = bars = chromeM = 0.; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.011, .012, .013), trimM); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .105, .11), bars);
      if (PART == 1) diffuseColor.rgb = vec3(.004, .006, .008);
      float drl = head * line(eyesD + .016, .007), beamM = 0.; vec2 hq = sink(.020), hd = sink(.060); float hl = length(hq - vec2(.690, .852)), h2 = length(hq - vec2(.790, .852)), lampIn = max(aa(hl - .040) * cup(hd - vec2(.690, .852), .040), .75 * aa(h2 - .034) * cup(hd - vec2(.790, .852), .034)); beamM = head * (exp(-pow(length(hd - vec2(.690, .852)) / .017, 2.)) + .10 * line(hl - .036, .002));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .038, .042) + .85 * lampIn + .6 * max(line(hl - .041, .0022), line(h2 - .035, .0022)), head); vec2 tq = sink(.014); float tailIn = .45 + .45 * ribs(tq.y, 85.) + .45 * prisms(tq, 48.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), chromeM * (1. - head));
      float clearT = tail * step(1.10, y) * step(y, 1.20) * step(lampD, -.012); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.36, .004, .006), vec3(.62), clearT) * tailIn, tail);
      diffuseColor.rgb *= 1. - .9 * gap; float shine = max(chromeM * (1. - head), bars * .7);`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .85 * gap) * (1. - .6 * ink * (1. - max(head, tail)));
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); float front = smoothstep(.35, .5, vP.z); diffuseColor.a = mix(.96, mix(.9, .6, front), smoothstep(.0, .55, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(roughnessFactor, .62, trimM), .05, max(head, tail)), .16, shine);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1. - trimM), 1., shine);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(5., 4.9, 4.7) * drl * (.75 - .25 * night) + vec3(10., 9.4, 8.6) * beamM * (.6 + .4 * night);
      { float ring = tail * line(lampD + .022, .010); totalEmissiveRadiance += (1. - clearT) * vec3(1., .012, .01) * (tail * tailIn * (.03 + .12 * night + brakeGlow * 2.0) + ring * (.8 + .6 * night + 3.4 * brakeGlow)); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= (1. - .96 * trimM) * (1. - gap);
      #endif`);
  };
  return battered(m);
}

export function buildTourneo() {
  const car = new THREE.Group(), body = new THREE.Group(), glow = { value: 0 }, hole = { value: 0 }, COLOR = 0x050608; car.add(body); car.userData.lamps = [.7, .85, 2.16];
  const std = o => new THREE.MeshStandardMaterial(o), paint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 2.2, metalness: .35, roughness: .3, clearcoat: 1, clearcoatRoughness: .03, userData: { flake: .8 } });
  const trim = std({ color: 0x0d0e10, roughness: .6 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }), chrome = std({ color: 0xdfe2e6, metalness: 1, roughness: .12, side: THREE.DoubleSide }), silver = std({ color: 0xaeb2b8, metalness: .9, roughness: .35 }), steel = std({ color: 0x8b8f96, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const skin = shell(), hull = add(skin, shellMaterial(COLOR, glow, 'paint', hole)), lining = add(skin, shellMaterial(COLOR, glow, 'lining', hole)), glass = add(above(skin, .9), shellMaterial(COLOR, glow, 'glass', hole)); hull.material.shadowSide = THREE.DoubleSide; lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;

  for (const x of [-1, 1]) {
    for (const z of AXLES) { add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .38, 36, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .71, ARCH.y, z).castShadow = false; add(new THREE.CircleGeometry(ARCH.r + .012, 36, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .53, ARCH.y, z).castShadow = false; }
    // Mirrors, door handles and roof rails.
    const m = new THREE.Group(); m.position.set(x * 1.0, 1.17, .9); body.add(m); const cap = new THREE.SphereGeometry(1, 26, 16), q = cap.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * Math.abs(v) ** .6; q.setXYZ(i, f(q.getX(i)), f(q.getY(i)), q.getZ(i) < 0 ? q.getZ(i) * .25 : q.getZ(i)); } cap.scale(.1, .098, .1); cap.computeVertexNormals();
    add(cap, paint, 0, 0, 0, m); add(box(.17, .15, .006), chrome, 0, 0, -.026, m); add(box(.1, .035, .07), trim, -x * .09, -.08, .01, m); add(new THREE.SphereGeometry(.018, 12, 8), std({ color: 0xff6a10, emissive: 0xff5a00, emissiveIntensity: .3 }), x * .09, 0, .04, m).scale.set(.5, .7, 2);
    for (const z of [.16, -.13]) add(new THREE.CapsuleGeometry(.014, .15, 6, 12).rotateX(Math.PI / 2), paint, x * (sideX(z, .97) + .014), .97, z).scale.y = 1.3;
    const pts = []; for (let i = 0; i <= 20; i++) { const z = .12 - 2.0 * i / 20, e = Math.min(1, Math.min(i, 20 - i) / 2); pts.push(new THREE.Vector3(x * .7, top(z) - .02 + .062 * e, z)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .016, 8), silver); for (const z of [-.05, -.85, -1.7]) add(box(.03, .06, .08), silver, x * .7, top(z) + .008, z);
  }
  // The tailgate: a second copy of the shell on a hinge below the roof. It is only drawn while it is open.
  const HINGE = [0, 1.72, backZ(0, 1.72) + .03], gate = new THREE.Group(), door = (geo, mat, x = 0, y = 0, z = 0) => add(geo, mat, x, y - HINGE[1], z - HINGE[2], gate); gate.position.set(...HINGE); body.add(gate);
  const panels = [['paint', skin], ['lining', skin], ['glass', glass.geometry]].map(([part, g]) => { const m = door(g, shellMaterial(COLOR, glow, part, hole, 1)); m.castShadow = part === 'paint'; m.visible = false; if (part === 'glass') m.renderOrder = 2; return m; });
  // Blue oval badges, number plates, wipers, rear spoiler and the high brake lamp.
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const oval = std({ map: pic(256, 110, (g, w, h) => { const e = (r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - r, h / 2 - r, 0, 0, 7); g.fill(); }; e(0, '#d9dde2'); e(5, '#0d2f7a'); e(10, '#d9dde2'); e(13, '#0d2f7a'); g.fillStyle = '#eef1f5'; g.font = 'italic 700 62px "Brush Script MT", "Segoe Script", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Ford', w / 2, h / 2 + 3); }), alphaTest: .5, transparent: true, roughness: .25 });
  { const b = add(new THREE.PlaneGeometry(.205, .088), oval, 0, .75, frontZ(0, .75) + .016); b.rotation.x = -.12; const r = door(new THREE.PlaneGeometry(.17, .073), oval, 0, 1.04, backZ(0, 1.04) - .008); r.rotation.y = Math.PI; }
  const plate = std({ map: pic(512, 112, (g) => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1a4fa8'; g.fillRect(0, 0, 44, 112); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 506, 106); g.fillStyle = '#111'; g.font = '700 88px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RB 2025', 280, 60); }), roughness: .45 });
  add(new THREE.PlaneGeometry(.52, .112), plate, 0, .475, frontZ(0, .475) + .008); door(new THREE.PlaneGeometry(.52, .112), plate, 0, .74, backZ(0, .74) - .01).rotation.y = Math.PI; door(box(.62, .028, .035), paint, 0, .835, backZ(0, .83) - .01);
  for (const x of [.34, -.3]) add(box(.62, .01, .016), trim, x, 1.175, 1.17).rotation.set(.55, .05, .03);
  add(box(1.3, .035, .17), paint, 0, 1.775, backZ(0, 1.76) + .02).rotation.x = -.04; add(box(.34, .014, .012), std({ color: 0x7a0a0c, emissive: 0xff1408, emissiveIntensity: .6, userData: { brake: true } }), 0, 1.757, backZ(0, 1.76) - .066); door(box(.4, .01, .014), trim, .12, 1.2, backZ(0, 1.2) - .012).rotation.z = .06;
  for (const x of [-1, 1]) add(box(.13, .03, .008), std({ color: 0x8c0c10, emissive: 0x500000, emissiveIntensity: .4 }), x * .7, .46, backZ(.7, .46) - .004);
  // Seats, dashboard and driver behind the glass.
  let helm;
  { const cloth = std({ color: 0x1d1f23, roughness: .95 }), plastic = std({ color: 0x15161a, roughness: .8 }), shirt = std({ color: 0xcf734f, roughness: .85 }), skinTone = std({ color: 0xb98468, roughness: .7 }), hat = std({ color: 0x0d0c0c, roughness: .8 });
    add(box(1.5, .04, 3.3), plastic, 0, .42, -.5); add(box(1.5, .24, .42), plastic, 0, 1.0, .98); add(box(.3, .16, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(.012, .03, .06) }), 0, 1.17, .8);
    for (const z of [.12, -.8]) for (const x of [-.4, .4]) { add(box(.5, .16, .5), cloth, x, .68, z); add(box(.5, .62, .14), cloth, x, 1.02, z - .3).rotation.x = -.16; add(box(.26, .16, .09), cloth, x, 1.42, z - .37); }
    add(new THREE.CapsuleGeometry(.17, .32, 6, 14), shirt, .4, 1.05, -.02); add(new THREE.SphereGeometry(.105, 20, 14), skinTone, .4, 1.43, 0); add(new THREE.SphereGeometry(.112, 20, 8, 0, 6.3, 0, 1.45), hat, .4, 1.45, 0); add(box(.15, .012, .12), hat, .4, 1.468, .13);
    const place = new THREE.Group(); helm = new THREE.Group(); body.add(place); place.add(helm); place.position.set(.4, 1.08, .58); place.rotation.x = .5; add(new THREE.TorusGeometry(.18, .014, 10, 32), plastic, 0, 0, 0, helm); add(new THREE.CylinderGeometry(.055, .06, .03, 24).rotateX(Math.PI / 2), plastic, 0, 0, .01, helm); for (const a of [Math.PI, 1.4, -1.4]) add(box(.03, .15, .012), plastic, Math.sin(a) * .1, Math.cos(a) * .1, .006, helm).rotation.z = -a; for (const k of [-1, 1]) { const a = new THREE.Vector3(.4 + k * .2, 1.2, 0), b = new THREE.Vector3(.4 + k * .16, 1.12, .55), arm = add(new THREE.CapsuleGeometry(.042, a.distanceTo(b), 6, 10), shirt); arm.position.copy(a).lerp(b, .5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); } }
  // Boxes of coffee in the back.
  { const side = std({ roughness: .9, map: pic(256, 180, (g, w, h) => { g.fillStyle = '#b98a5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b88a'; g.fillRect(0, h * .44, w, h * .1); logoStack(g, w * .5, h * .5, h * .8, '#1a1210', '#1a1210'); }) });
    for (const [x, y, z, a] of [[-.36, .62, -1.78, .05], [.33, .62, -1.74, -.08], [-.05, .98, -1.76, .12]]) add(box(.56, .36, .42), side, x, y, z).rotation.y = a; }
  // One tail pipe, for the flames.
  const pipes = []; { const x = .5, z = backZ(x, .3) - .01; add(new THREE.LatheGeometry([[.03, -.08], [.03, .08], [.036, .085], [.04, .08], [.04, -.08]].map(p => new THREE.Vector2(...p)), 28).rotateX(-Math.PI / 2), chrome, x, .27, z); add(new THREE.CircleGeometry(.03, 20).rotateY(Math.PI), well, x, .27, z - .02); pipes.push(new THREE.Vector3(x, .27, z - .1)); }

  // The Rocket Bean logo: large on the side windows, and on the doors, bonnet and rear window.
  for (const s of [1, -1]) {
    const stick = (z, y, w, h, draw, size = 1024) => { const m = sticker(hull, { from: [s * 1.8, y, z], dir: [-s, 0, 0], right: [0, 0, -s], w, h, size, draw, lift: .006 }); m.renderOrder = 4; body.add(m); };
    stick(-1.0, 1.405, 1.72, .36, (g, w, h) => logoLine(g, w / 2, h / 2, h * .92, COPPER, '#ffffff'), 2048);
    stick(-.02, .73, .98, .24, (g, w, h) => logoLine(g, w / 2, h / 2, h * .92, COPPER, CREAM));
  }
  { const m = sticker(hull, { from: [0, 1.36, -3], dir: [0, 0, 1], right: [-1, 0, 0], w: 1.0, h: .26, size: 1024, lift: .006, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .9, COPPER, '#ffffff') }); m.renderOrder = 4; m.position.set(-HINGE[0], -HINGE[1], -HINGE[2]); gate.add(m); }
  body.add(sticker(hull, { from: [0, 2.4, 1.72], dir: [0, -1, 0], right: [1, 0, 0], w: .6, h: .6, nx: 20, ny: 20, draw: (g, w, h) => logoStack(g, w / 2, h / 2, h * .96, COPPER, CREAM) }));

  // Wheels: 17 inch, five double spokes.
  const rubber = std({ color: 0x0c0c0d, roughness: .9 }), alloy = std({ color: 0xa9adb4, metalness: .95, roughness: .26, side: THREE.DoubleSide }), R = WHEEL, W = .11, V2 = p => new THREE.Vector2(...p);
  const tyre = [[.22, -.096], [.228, -W], [.27, -W - .006], [R - .022, -W + .001], [R - .006, -W + .016], [R, -W + .034], [R + .001, 0], [R, W - .034], [R - .006, W - .016], [R - .022, W - .001], [.27, W + .006], [.228, W], [.22, .096]].map(V2), spoke = new THREE.Shape(); spoke.moveTo(-.02, .03); spoke.lineTo(.02, .03); spoke.lineTo(.013, .214); spoke.lineTo(-.013, .214);
  const spokeGeo = new THREE.ExtrudeGeometry(spoke, { depth: .016, bevelEnabled: true, bevelSize: .004, bevelThickness: .005, bevelSegments: 2 }).rotateY(Math.PI / 2), wheels = [];
  for (const [x, z] of [[1, AXLES[0]], [-1, AXLES[0]], [1, AXLES[1]], [-1, AXLES[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (TRACK / 2 + .015), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 56).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out); add(new THREE.LatheGeometry([[.17, -.095], [.207, -.05], [.208, .055], [.216, .09], [.226, .104], [.232, .102]].map(V2), 48).rotateZ(-Math.PI / 2), alloy, 0, 0, 0, out);
    for (let i = 0; i < 10; i++) add(spokeGeo, alloy, .055, 0, 0, out).rotation.x = Math.floor(i / 2) * Math.PI * .4 + (i % 2 ? .17 : -.17);
    add(new THREE.CylinderGeometry(.05, .058, .03, 28).rotateZ(-Math.PI / 2), alloy, .064, 0, 0, out); add(new THREE.CylinderGeometry(.024, .024, .008, 20).rotateZ(Math.PI / 2), std({ color: 0x0d2f7a, roughness: .3 }), .082, 0, 0, out); add(new THREE.CylinderGeometry(.155, .155, .022, 40).rotateZ(Math.PI / 2), steel, 0, 0, 0, out);
    wheels.push({ pivot, spin });
  }
  merge(gate, ...panels, ...gate.children.filter(m => m.renderOrder > 2)); merge(body, hull, lining, glass, gate, helm.parent, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  // After a hard knock the tailgate flies open, swings for a moment and falls shut. `update` is true when it bangs shut.
  let angle = 0, speed = 0, left = 0;
  const pop = () => { left = 1.1; speed = Math.max(speed, 9); };
  function update(dt) {
    if (!left && !angle) return false; left = Math.max(0, left - dt); let shut = false;
    for (let t = Math.min(dt, .1); t > 1e-6; t -= .008) { const h = Math.min(.008, t); speed += (left ? (1.45 - angle) * 90 - speed * 7 : -13 * Math.cos(angle * .8) - speed * .6) * h; angle += speed * h; if (angle <= 0) { angle = 0; shut = !left && speed < -1; speed = 0; break; } }
    hole.value = angle > 0 ? 1 : 0; gate.rotation.x = angle; for (const m of panels) m.visible = angle > 0; return shut;
  }
  return finish({ car, body, wheels, glow, pipes, pop, update, helm, eye: [.38, 1.4, .1] }, { id: 'tourneo', axles: AXLES, flake: .8, bare: 'max(max(trimM, chromeM), max(head, tail))', disc: .155, wipe: { at: 1.18, stretch: 1.25, x: [.46, -.16], reach: .56, from: .30 } });
}
