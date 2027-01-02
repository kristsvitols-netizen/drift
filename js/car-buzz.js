// A white Volkswagen ID. Buzz Cargo with the Rocket Bean logo. Built like the Tourneo: one smooth shell through cross-sections, with glass,
// lamps and panel gaps drawn on it by the paint shader. The two rear doors fly open after a hard knock. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { merge, above } from './car.js';
import { sticker, logoLine, logoStack, COPPER, CREAM } from './brand.js';

const FRONT = 2.32, BACK = -2.39, AXLES = [1.47, -1.5], ARCH = { r: .412, y: .372 }, WHEEL = .365, TRACK = 1.67;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
const curve = pts => { const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t; return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u); }; };
const top = curve([[2.32, 1.0], [2.24, 1.06], [2.1, 1.125], [1.96, 1.2], [1.75, 1.36], [1.4, 1.6], [1.1, 1.765], [.8, 1.86], [.4, 1.905], [-.3, 1.925], [-1.4, 1.925], [-2.1, 1.905], [-2.39, 1.875]]);
const width = curve([[2.32, .905], [2.0, .955], [1.5, .98], [0, .985], [-1.9, .985], [-2.2, .975], [-2.39, .955]]);
const under = curve([[2.32, .25], [1.9, .21], [.8, .2], [-1.2, .2], [-2.0, .24], [-2.39, .3]]);
const crown = curve([[2.32, .05], [1.9, .085], [1.2, .09], [.4, .06], [-2, .05], [-2.39, .035]]);
const shoulder = z => Math.min(1.13, top(z) - .13);
// The nose rounds back to the corners; the tailgate leans forward a little towards the roof.
function wrap(x, y, z) {
  const ax = Math.abs(x) / .98, f = smooth(1.25, FRONT, z), f2 = smooth(1.85, FRONT, z), r = smooth(-1.6, BACK, z), r2 = smooth(-2.0, BACK, z);
  return z - f * .25 * ax ** 3 + f2 * (.03 * bell(y, .42, .14) - .10 * smooth(.62, 1.05, y) - .05 * smooth(.32, .2, y)) + r * .06 * ax ** 6 + r2 * (.07 * smooth(1.05, 1.9, y) - .045 * bell(y, .42, .12));
}
function flare(x, y, z) {
  if (Math.abs(x) < .7 || y > 1.12) return 0; const far = Math.min(...AXLES.map(a => Math.hypot(z - a, y - ARCH.y)));
  return .016 * bell(far, ARCH.r + .02, .055) * smooth(1, .8, y) + .012 * smooth(.95, .99, y) * smooth(1.12, 1.04, y) * smooth(2.1, 1.6, Math.abs(z)) + .016 * smooth(.38, .33, y) * smooth(.4, .5, far) * smooth(1.35, 1.1, Math.abs(z));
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
      x *= scale; y = cy + (y - cy) * scale; line.push(pos.length / 3); pos.push(x * side, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]); };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = .05, CAP = 22, FC = .6, BC = 1.1;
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
  // Side windows: the small one in front of the door and the door itself. Behind them a van for parcels has only sheet metal.
  if (side) { float low = smax(1.20 - y, .070 - vI.z, .03);
    float a = smax(smax(low, st - 1.70, .06), 1.17 - st, .03), b = smax(smax(low, st - 1.11, .03), .20 - st, .06), w = min(a, b);
    glassM = aa(w); cut(w - .005, .004, 1.); trimM = aa(max(max(1.17 - y, .050 - vI.z), max(st - 1.86, .15 - st))); }
  if (roof) { float ws = smax(smax(.045 - vI.z, st - 1.93, .08), .80 - st, .08); glassM = aa(ws); cut(ws - .005, .004, 1.); trimM = aa(max(st - 2.02, .74 - st)) * step(.80, max(st - .2, 0.) + .2); }
  if (zz < -2.02) {                                   // two doors with a gap between them, and tall lamps at the corners
    cut(smax(smax(ax - .80, .50 - y, .04), y - 1.77, .04), .005, 1.); cut(ax, .005, step(.50, y) * step(y, 1.77));
    float t = smax(smax(.835 - ax, y - 1.40, .03), .98 - y, .03); tail = aa(t); lampD = t; trimM = max(trimM, aa(t - .008)); trimM = max(trimM, aa(max(y - .47, .1 - y)) * step(.5, 1. - hole)); trimM = max(trimM, aa(max(y - .47, .1 - y))); }
  if (body && !roof && y < 1.16) {                    // doors, and the rail the sliding door runs in
    float d1 = smax(max(st - 1.13 - .05 * smoothstep(.75, .4, y) + .13 * smoothstep(.95, .5, y), .14 - st), .30 - y, .05), d2 = smax(max(st - .12, -.98 - st), .30 - y, .05); cut(d1, .004, 1.); cut(d2, .004, step(.43, inArch)); cut(y - 1.10, .006, step(st, -.98) * step(-2.15, st));
    trimM = max(trimM, aa(y - .345)); trimM = max(trimM, aa(inArch - ${(ARCH.r + .035).toFixed(3)}) * step(.5, ax)); }
  if (side) { cut(max(st - 1.13, .14 - st), .004, step(1.1, y)); cut(max(st - .12, -.98 - st), .004, step(1.1, y)); }
  if (zz > 1.7 && y < 1.08) {
    // A calm white face: the wide lower grille of small cells, slim lamps, and a thin band of light between them.
    float g = smax(max(ax - .70 + .35 * max(y - .40, 0.), y - .545), .275 - y, .05); mesh = aa(g); trimM = max(trimM, mesh); mouthD = g; vec2 cell = abs(fract(vec2(vP.x, y) * vec2(17., 26.) + vec2(.5 * mod(floor(y * 26.), 2.), 0.)) - .5); bars = mesh * step(.36, max(cell.x, cell.y));
    float e = smax(smax(.545 - ax, y - .915 + .05 * (.85 - ax), .03), .800 + .06 * max(ax - .6, 0.) - y, .03); e = max(e, 1.80 - zz); head = aa(e); eyesD = e; trimM = max(trimM, aa(e - .008));
    float lb = max(abs(y - .862) - .009, max(ax - .53, .165 - ax)); band = aa(lb); trimM = max(trimM, aa(lb - .010)); }
`;
// `gate` is for the copy of the shell that shows only the tailgate; the rest of the car leaves it out while `hole` is 1.
function shellMaterial(color, glow, part, hole, gate = 0) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: .95, side: THREE.BackSide }) : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 1.1, metalness: .02, roughness: .28, clearcoat: 1, clearcoatRoughness: .03 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 'buzz-' + part + gate;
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
      float lampD = 1., eyesD = 1., mouthD = 1., bars = 0., band = 0.; ${DETAIL}
      if (GATE > 0 || hole > .5) { bool door = zz < -2.02 && smax(smax(ax - .80, .50 - y, .04), y - 1.77, .04) < 0. && (GATE == 0 || (vP.x > 0.) == (GATE == 1)); if (door != (GATE > 0)) discard; }
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      trimM *= 1. - max(glassM, max(max(head, tail), band)); gap *= 1. - max(head, tail); if (PART > 0) { trimM = gap = ink = head = tail = bars = chromeM = band = 0.; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.011, .012, .013), trimM); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .105, .11), bars);
      if (PART == 1) diffuseColor.rgb = vec3(.004, .006, .008);
      float drl = head * line(eyesD + .016, .007), beamM = 0.; vec2 hq = sink(.020), hd = sink(.060); float hl = length(hq - vec2(.655, .862)), h2 = length(hq - vec2(.765, .862)), lampIn = max(aa(hl - .040) * cup(hd - vec2(.655, .862), .040), .75 * aa(h2 - .034) * cup(hd - vec2(.765, .862), .034)); beamM = head * (exp(-pow(length(hd - vec2(.655, .862)) / .017, 2.)) + .10 * line(hl - .036, .002));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .038, .042) + .85 * lampIn + .6 * max(line(hl - .041, .0022), line(h2 - .035, .0022)), head); vec2 tq = sink(.014); float tailIn = .45 + .45 * ribs(tq.y, 85.) + .45 * prisms(tq, 48.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), max(band, chromeM * (1. - head)));
      float clearT = tail * step(1.04, y) * step(y, 1.11) * step(lampD, -.012); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.36, .004, .006), vec3(.62), clearT) * tailIn, tail);
      diffuseColor.rgb *= 1. - .9 * gap; float shine = max(chromeM * (1. - head), bars * .7);`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .85 * gap) * (1. - .6 * ink * (1. - max(head, tail)));
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); float front = smoothstep(.35, .5, vP.z); diffuseColor.a = mix(.96, mix(.9, .6, front), smoothstep(.0, .55, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(roughnessFactor, .62, trimM), .05, max(head, tail)), .16, shine);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor * (1. - trimM), 1., shine);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(3.2, 3.15, 3.05) * band * (.6 + .4 * night) + vec3(5., 4.9, 4.7) * drl * (.75 - .25 * night) + vec3(10., 9.4, 8.6) * beamM * (.6 + .4 * night);
      { float ring = tail * line(lampD + .022, .010); totalEmissiveRadiance += (1. - clearT) * vec3(1., .012, .01) * (tail * tailIn * (.03 + .12 * night + brakeGlow * 2.0) + ring * (.8 + .6 * night + 3.4 * brakeGlow)); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= (1. - .96 * trimM) * (1. - gap);
      #endif`);
  };
  return battered(m);
}

export function buildBuzz() {
  const car = new THREE.Group(), body = new THREE.Group(), glow = { value: 0 }, hole = { value: 0 }, COLOR = 0xe9ebec; car.add(body); car.userData.lamps = [.7, .86, 2.26];
  const std = o => new THREE.MeshStandardMaterial(o), paint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 1.1, metalness: .02, roughness: .28, clearcoat: 1, clearcoatRoughness: .03 });
  const trim = std({ color: 0x0d0e10, roughness: .6 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide }), chrome = std({ color: 0xdfe2e6, metalness: 1, roughness: .12, side: THREE.DoubleSide }), steel = std({ color: 0x8b8f96, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const skin = shell(), hull = add(skin, shellMaterial(COLOR, glow, 'paint', hole)), lining = add(skin, shellMaterial(COLOR, glow, 'lining', hole)), glass = add(above(skin, 1.0), shellMaterial(COLOR, glow, 'glass', hole)); hull.material.shadowSide = THREE.DoubleSide; lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;

  for (const x of [-1, 1]) {
    for (const z of AXLES) { add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .38, 36, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .77, ARCH.y, z).castShadow = false; add(new THREE.CircleGeometry(ARCH.r + .012, 36, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .59, ARCH.y, z).castShadow = false; }
    const m = new THREE.Group(); m.position.set(x * 1.07, 1.27, 1.2); body.add(m); const cap = new THREE.SphereGeometry(1, 26, 16), q = cap.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * Math.abs(v) ** .6; q.setXYZ(i, f(q.getX(i)), f(q.getY(i)), q.getZ(i) < 0 ? q.getZ(i) * .25 : q.getZ(i)); } cap.scale(.1, .085, .1); cap.computeVertexNormals();
    add(cap, trim, 0, 0, 0, m); add(box(.17, .13, .006), chrome, 0, 0, -.026, m); add(box(.12, .035, .07), trim, -x * .10, -.07, .01, m); add(new THREE.SphereGeometry(.018, 12, 8), std({ color: 0xff6a10, emissive: 0xff5a00, emissiveIntensity: .3 }), x * .09, 0, .04, m).scale.set(.5, .7, 2);
    for (const z of [.27, -.02]) add(new THREE.CapsuleGeometry(.014, .15, 6, 12).rotateX(Math.PI / 2), paint, x * (sideX(z, 1.06) + .012), 1.06, z).scale.y = 1.3;
  }
  // The rear doors: two more copies of the shell, each on hinges at its own corner. They are only drawn while they are open.
  const HX = .80, HZ = backZ(.8, 1.1) + .02, leaves = [1, -1].map((side, i) => {
    const g = new THREE.Group(); g.position.set(side * HX, 0, HZ); body.add(g);
    const panels = [['paint', skin], ['lining', skin]].map(([part, geo]) => { const m = add(geo, shellMaterial(COLOR, glow, part, hole, i + 1), -side * HX, 0, -HZ, g); m.castShadow = part === 'paint'; m.visible = false; return m; });
    return { side, g, panels, angle: 0, speed: 0, left: 0, wide: 1.9 };
  });
  const on = (leaf, geo, mat, x, y, z) => add(geo, mat, x - leaf.side * HX, y, z - HZ, leaf.g);
  // Badges, number plates, wiper, the high brake lamp and the door handle.
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const emblem = std({ map: pic(256, 256, (g, w) => { const c = w / 2; g.fillStyle = '#101317'; g.beginPath(); g.arc(c, c, 126, 0, 7); g.fill(); g.strokeStyle = '#f2f4f6'; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = 13; g.beginPath(); g.arc(c, c, 112, 0, 7); g.stroke(); g.save(); g.beginPath(); g.arc(c, c, 106, 0, 7); g.clip(); g.lineWidth = 17; g.beginPath(); g.moveTo(c - 48, 14); g.lineTo(c, 122); g.lineTo(c + 48, 14); g.stroke(); g.beginPath(); g.moveTo(c - 104, 62); g.lineTo(c - 46, 212); g.lineTo(c, 134); g.lineTo(c + 46, 212); g.lineTo(c + 104, 62); g.stroke(); g.restore(); }), alphaTest: .4, transparent: true, roughness: .3, emissive: 0xffffff, emissiveIntensity: .04 });
  for (let i = 0; i < 3; i++) { const b = add(new THREE.CircleGeometry(.135, 40), emblem, 0, .862, frontZ(0, .862) + .006 + i * .004); b.rotation.x = -.2; }
  { const b = on(leaves[0], new THREE.CircleGeometry(.07, 32), emblem, .66, 1.62, backZ(.66, 1.62) - .009); b.rotation.y = Math.PI; }
  const plate = std({ map: pic(512, 112, g => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1a4fa8'; g.fillRect(0, 0, 44, 112); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 506, 106); g.fillStyle = '#111'; g.font = '700 88px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RB 1D', 280, 60); }), roughness: .45 });
  add(new THREE.PlaneGeometry(.52, .112), plate, 0, .40, frontZ(0, .40) + .008); on(leaves[0], new THREE.PlaneGeometry(.52, .112), plate, .42, .63, backZ(.42, .63) - .01).rotation.y = Math.PI;
  on(leaves[1], box(.03, .16, .03), trim, -.07, .74, backZ(.07, .74) - .014);
  for (const l of leaves) for (const y of [.72, 1.6]) add(box(.05, .09, .05), paint, l.side * .835, y, backZ(.83, y) - .008);
  for (const x of [.42, -.36]) add(box(.72, .01, .016), trim, x, 1.245, 1.915).rotation.set(.6, x > 0 ? .1 : -.02, .03);
  add(box(1.2, .03, .10), paint, 0, 1.855, backZ(0, 1.88) + .01); add(box(.30, .014, .012), std({ color: 0x7a0a0c, emissive: 0xff1408, emissiveIntensity: .6, userData: { brake: true } }), 0, 1.838, backZ(0, 1.84) - .012);
  for (const x of [-1, 1]) add(box(.13, .03, .008), std({ color: 0x8c0c10, emissive: 0x500000, emissiveIntensity: .4 }), x * .74, .40, backZ(.74, .40) - .004);
  // Seats, dashboard and driver, and behind the wall the load.
  let helm;
  { const cloth = std({ color: 0x3a3d42, roughness: .95 }), plastic = std({ color: 0x1b1d21, roughness: .8 }), light = std({ color: 0xb9b6ae, roughness: .8 }), shirt = std({ color: 0xcf734f, roughness: .85 }), skinTone = std({ color: 0xb98468, roughness: .7 }), hat = std({ color: 0x0d0c0c, roughness: .8 });
    add(box(1.62, .04, 4.0), plastic, 0, .50, -.2); add(box(1.62, .20, .62), light, 0, 1.08, 1.48); add(box(1.60, .05, .5), plastic, 0, 1.19, 1.52); add(box(.34, .2, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(.012, .03, .06) }), 0, 1.26, 1.24); add(box(.14, .09, .02), new THREE.MeshBasicMaterial({ color: new THREE.Color(.02, .035, .05) }), .42, 1.27, 1.26);
    for (const x of [-.44, .44]) { add(box(.52, .18, .52), cloth, x, .80, .55); add(box(.52, .66, .14), cloth, x, 1.16, .26).rotation.x = -.14; add(box(.27, .17, .09), cloth, x, 1.56, .20); } add(box(1.62, 1.25, .04), light, 0, 1.15, .06);
    add(new THREE.CapsuleGeometry(.17, .32, 6, 14), shirt, .44, 1.19, .52); add(new THREE.SphereGeometry(.105, 20, 14), skinTone, .44, 1.57, .55); add(new THREE.SphereGeometry(.112, 20, 8, 0, 6.3, 0, 1.45), hat, .44, 1.59, .55); add(box(.15, .012, .12), hat, .44, 1.608, .68);
    const place = new THREE.Group(); helm = new THREE.Group(); body.add(place); place.add(helm); place.position.set(.44, 1.18, 1.1); place.rotation.x = .55; add(new THREE.TorusGeometry(.18, .015, 10, 32), plastic, 0, 0, 0, helm); add(new THREE.CylinderGeometry(.055, .06, .03, 24).rotateX(Math.PI / 2), plastic, 0, 0, .01, helm); for (const a of [Math.PI, 1.4, -1.4]) add(box(.03, .15, .012), plastic, Math.sin(a) * .1, Math.cos(a) * .1, .006, helm).rotation.z = -a; for (const k of [-1, 1]) { const a = new THREE.Vector3(.44 + k * .2, 1.34, .54), b = new THREE.Vector3(.44 + k * .16, 1.22, 1.07), arm = add(new THREE.CapsuleGeometry(.042, a.distanceTo(b), 6, 10), shirt); arm.position.copy(a).lerp(b, .5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); } }
  { const side = std({ roughness: .9, map: pic(256, 180, (g, w, h) => { g.fillStyle = '#b98a5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b88a'; g.fillRect(0, h * .44, w, h * .1); logoStack(g, w * .5, h * .5, h * .8, '#1a1210', '#1a1210'); }) }), sack = std({ color: 0x9c8258, roughness: 1 });
    for (const [x, y, z, a] of [[-.42, .73, -1.86, .04], [.20, .73, -1.88, -.05], [-.40, 1.13, -1.84, -.07], [.22, 1.13, -1.9, .10], [-.12, 1.51, -1.86, .05]]) add(box(.58, .38, .46), side, x, y, z).rotation.y = a; for (const [y, z] of [[.66, -1.86], [.86, -1.84]]) add(new THREE.CapsuleGeometry(.12, .34, 5, 12).rotateX(Math.PI / 2), sack, .64, y, z); }

  // The Rocket Bean logo: large on both sides, in one line on the front doors, and across the two rear doors, half on each.
  const INK = '#15110f';
  for (const s of [1, -1]) {
    const stick = (z, y, w, h, draw, size = 1024, nx, ny) => { const m = sticker(hull, { from: [s * 1.8, y, z], dir: [-s, 0, 0], right: [0, 0, -s], w, h, size, draw, nx, ny, lift: .006 }); m.renderOrder = 4; body.add(m); };
    stick(-.74, 1.33, .98, .98, (g, w, h) => logoStack(g, w / 2, h / 2, h * .97, COPPER, INK), 1024, 26, 26);
    stick(.62, .72, .86, .15, (g, w, h) => logoLine(g, w / 2, h / 2, h * .92, COPPER, INK));
  }
  leaves.forEach(l => { const m = sticker(hull, { from: [l.side * .40, 1.30, -3.2], dir: [0, 0, 1], right: [-1, 0, 0], w: .74, h: .84, size: 768, nx: 18, ny: 18, lift: .006, draw: (g, w, h) => { const k = w / .74; g.save(); g.translate(l.side * .40 * k, 0); logoStack(g, w / 2, h / 2, h * .97, COPPER, INK); g.restore(); } }); m.renderOrder = 4; m.position.set(-l.side * HX, 0, -HZ); l.g.add(m); });

  // Wheels: 19 inch, five wide spokes in black and silver.
  const rubber = std({ color: 0x0c0c0d, roughness: .9 }), alloy = std({ color: 0xb4b8be, metalness: .9, roughness: .28, side: THREE.DoubleSide }), dark = std({ color: 0x15171a, metalness: .4, roughness: .5, side: THREE.DoubleSide }), R = WHEEL, W = .12, V2 = p => new THREE.Vector2(...p);
  const tyre = [[.24, -.104], [.248, -W], [.29, -W - .006], [R - .022, -W + .001], [R - .006, -W + .016], [R, -W + .034], [R + .001, 0], [R, W - .034], [R - .006, W - .016], [R - .022, W - .001], [.29, W + .006], [.248, W], [.24, .104]].map(V2), spoke = new THREE.Shape(); spoke.moveTo(-.036, .03); spoke.lineTo(.036, .03); spoke.lineTo(.062, .234); spoke.lineTo(-.062, .234);
  const spokeGeo = new THREE.ExtrudeGeometry(spoke, { depth: .016, bevelEnabled: true, bevelSize: .004, bevelThickness: .005, bevelSegments: 2 }).rotateY(Math.PI / 2), wheels = [];
  for (const [x, z] of [[1, AXLES[0]], [-1, AXLES[0]], [1, AXLES[1]], [-1, AXLES[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (TRACK / 2 + .015), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 56).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out); add(new THREE.LatheGeometry([[.19, -.10], [.227, -.05], [.228, .06], [.236, .096], [.246, .11], [.252, .108]].map(V2), 48).rotateZ(-Math.PI / 2), dark, 0, 0, 0, out);
    for (let i = 0; i < 5; i++) add(spokeGeo, alloy, .066, 0, 0, out).rotation.x = i * Math.PI * .4;
    add(new THREE.CylinderGeometry(.06, .066, .03, 28).rotateZ(-Math.PI / 2), alloy, .076, 0, 0, out); add(new THREE.CylinderGeometry(.03, .03, .008, 20).rotateZ(Math.PI / 2), trim, .094, 0, 0, out); add(new THREE.CylinderGeometry(.17, .17, .022, 40).rotateZ(Math.PI / 2), steel, 0, 0, 0, out);
    wheels.push({ pivot, spin });
  }
  leaves.forEach(l => merge(l.g, ...l.panels, ...l.g.children.filter(m => m.renderOrder > 2))); merge(body, hull, lining, glass, ...leaves.map(l => l.g), helm.parent, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  // After a hard knock both doors fly open, each a little differently, swing about and slam shut. `update` is true when one slams.
  const pop = () => leaves.forEach(l => { l.left = 1.3 + Math.random() * .9; l.wide = 1.5 + Math.random() * .7; l.speed = Math.max(l.speed, 7 + Math.random() * 4); });
  function update(dt) {
    let shut = false; for (const l of leaves) { if (!l.left && !l.angle) continue; l.left = Math.max(0, l.left - dt);
      for (let t = Math.min(dt, .1); t > 1e-6; t -= .008) { const h = Math.min(.008, t); l.speed += (l.left ? (l.wide - l.angle) * 34 - l.speed * 2.6 : -9 - l.speed * .9) * h; l.angle += l.speed * h; if (l.angle > 2.5) { l.angle = 2.5; l.speed *= -.4; } if (l.angle <= 0) { l.angle = 0; shut ||= !l.left && l.speed < -1; l.speed = 0; break; } }
      l.g.rotation.y = -l.side * l.angle; }
    const open = leaves.some(l => l.angle > 0); hole.value = open ? 1 : 0; for (const l of leaves) for (const m of l.panels) m.visible = open; return shut;
  }
  return finish({ car, body, wheels, glow, pipes: [], pop, update, helm, eye: [.42, 1.56, .72] }, { id: 'buzz', axles: AXLES, flake: 0, bare: 'max(max(trimM, band), max(head, tail))', disc: .17, wipe: { at: 1.24, stretch: 1.25, x: [.46, -.16], reach: .62, from: .30 } });
}
