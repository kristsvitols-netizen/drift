// The E46 Compact. The body is one smooth shell lofted through cross-sections; glass, panel gaps,
// tail lights and trim are drawn on it by the paint shader. Forward is +z, left is +x, ground is y = 0.
import * as THREE from 'three';
import { battered } from './damage.js';
import { finish } from './finish.js';
import { CAR } from './physics.js';
import { sticker, logoLine, logoStack } from './brand.js';

const ARCH = { r: 0.352, y: 0.318, z: [CAR.a, -CAR.b] };
const FRONT = 2.05, BACK = -2.14;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bell = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));

// Smooth curve through [z, value] points that never overshoots them.
function curve(points) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t;
    return p[i][1] * u * u * (1 + 2 * t) + p[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * u * u - m[i + 1] * t * t * u);
  };
}
const top = curve([[2.05, .735], [1.92, .785], [1.6, .858], [1.2, .925], [.98, .955], [.88, .985], [.6, 1.163], [.28, 1.336], [.1, 1.384], [-.35, 1.408], [-.9, 1.392], [-1.3, 1.345], [-1.5, 1.287], [-1.75, 1.137], [-1.98, .995], [-2.06, .965], [-2.14, .945]]);
const shoulder = curve([[2.05, .69], [1.6, .795], [1.0, .858], [0, .885], [-1, .903], [-1.7, .908], [-2.14, .9]]);
const width = curve([[2.05, .835], [1.7, .858], [1.28, .868], [0, .866], [-1.445, .87], [-1.9, .855], [-2.14, .835]]);
const under = curve([[2.05, .185], [1.6, .175], [.8, .2], [-.8, .205], [-1.8, .24], [-2.14, .27]]);
const crown = curve([[2.05, .035], [1.3, .06], [.8, .075], [.2, .055], [-1.2, .05], [-1.6, .06], [-2.14, .03]]);

// The nose and tail curve back towards the corners, and the bumpers stick out a little.
function wrap(x, y, z) {
  const ax = Math.abs(x) / 0.86;
  const f = smooth(1.15, FRONT, z), f2 = smooth(1.8, FRONT, z), r = smooth(-1.25, BACK, z), r2 = smooth(-1.9, BACK, z);
  return z - f * 0.2 * ax ** 2.5 + f2 * (0.045 * bell(y, 0.42, 0.13) - 0.05 * smooth(0.56, 0.78, y) - 0.03 * smooth(0.3, 0.17, y))
    + r * 0.13 * ax ** 2.8 - r2 * (0.05 * bell(y, 0.45, 0.14) - 0.035 * smooth(0.62, 0.95, y));
}
function flare(x, y, z) {
  if (Math.abs(x) < 0.7 || y > 0.9) return 0;
  // The swage line under the windows, and side skirts between the wheels.
  let f = 0; const far = Math.min(...ARCH.z.map(a => Math.hypot(z - a, y - ARCH.y)));
  const line = 0.011 * smooth(0.752, 0.785, y) * smooth(0.9, 0.84, y) * smooth(2.0, 1.5, z) + 0.016 * smooth(0.345, 0.3, y) * smooth(0.36, 0.46, far) * smooth(1.2, 1.0, Math.abs(z)); for (const a of ARCH.z) f += 0.016 * bell(Math.hypot(z - a, y - ARCH.y), ARCH.r + 0.015, 0.05);
  return f * smooth(0.86, 0.7, y) + line;
}

// One half cross-section at z: list of [x, y, corner number, distance to the roof edge].
const SUB = 4, FIL = 5, CROWN = 14;
function section(z) {
  const w = width(z), yb = under(z), ys = shoulder(z), yt = top(z), base = w - 0.088;
  const ye = Math.max(ys + 0.016, yt - crown(z)), xe = base - Math.max(0, ye - ys - 0.016) * 0.44;
  const c = [[0, yb], [w - .12, yb], [w - .018, yb + .09], [w, .52], [w - .022, ys - .05], [w - .05, ys], [base, ys + .014], [xe, ye], [xe * .86, ye + (yt - ye) * (1 - .86 ** 2)]];
  const fil = [0, .05, .05, .14, .045, .022, .02, .055, 0], out = [];
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const push = (p, s) => out.push([p[0], p[1], s, s >= 6.5 ? xe - p[0] : ye - p[1]]);
  let from = c[0], fromS = 0; push(from, 0);
  for (let i = 1; i < c.length - 1; i++) {
    const la = len(c[i - 1], c[i]) || 1e-6, lb = len(c[i], c[i + 1]) || 1e-6;
    const ta = Math.min(.48, fil[i] / la), tb = Math.min(.48, fil[i] / lb), A = mix(c[i], c[i - 1], ta), B = mix(c[i], c[i + 1], tb);
    for (let k = 1; k < SUB; k++) push(mix(from, A, k / SUB), fromS + (i - ta - fromS) * k / SUB);
    for (let k = 0; k <= FIL; k++) { const t = k / FIL; push(mix(mix(A, c[i], t), mix(c[i], B, t), t), i - ta + (ta + tb) * t); }
    from = B; fromS = i + tb;
  }
  for (let k = 0; k <= CROWN; k++) { const u = .86 * (1 - k / CROWN); push([xe * u, ye + (yt - ye) * (1 - u * u)], 8 + k / CROWN); }
  return out;
}
// Where the side of the body is at height y, for parts that sit on it.
function sideX(z, y) {
  const s = section(z).filter(p => p[2] >= 1 && p[2] <= 7);
  for (let i = 1; i < s.length; i++) if (s[i][1] >= y && s[i - 1][1] <= y) {
    const t = (y - s[i - 1][1]) / (s[i][1] - s[i - 1][1] || 1), x = s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t; return x + flare(x, y, z);
  }
  return s.at(-1)[0];
}
const frontZ = (x, y) => wrap(x, y, FRONT), backZ = (x, y) => wrap(x, y, BACK);

function shell() {
  const pos = [], info = [], idx = [], rows = [];
  const row = (z, scale, cy, inset) => {
    const half = section(z), line = [];
    const add = (p, side) => {
      let x = p[0], y = p[1]; x += flare(x, y, z);
      if (inset) { x = Math.max(0, x - inset * Math.min(1, x * 5)); y += (cy - y) * Math.min(1, inset / Math.max(.05, Math.abs(cy - y))); }
      if (z > 1 && p[2] > 6.5) y += 0.011 * bell(p[0], .2 + (2.02 - z) * .34, .075) * smooth(.98, 1.2, z) * smooth(2.03, 1.85, z);   // bonnet ridges
      x *= scale; y = cy + (y - cy) * scale; x *= side;
      line.push(pos.length / 3); pos.push(x, y, wrap(x, y, z)); info.push(scale < 1 || inset ? -1 : p[2], z, p[3]);
    };
    half.forEach(p => add(p, 1)); half.slice(0, -1).reverse().forEach(p => add(p, -1)); rows.push(line);
  };
  const R = 0.035, CAP = 16, zs = [];
  for (let z = FRONT - R; z > BACK + R; z -= 0.04) zs.push(z); zs.push(BACK + R);
  for (let k = CAP; k >= 1; k--) row(FRONT, 1 - (k / CAP) * 0.999, 0.46, R);
  for (let k = 4; k >= 1; k--) { const a = k / 4 * Math.PI / 2; row(FRONT - R + R * Math.sin(a), 1, 0.46, R * (1 - Math.cos(a))); }
  zs.forEach(z => row(z, 1, 0.5, 0));
  for (let k = 1; k <= 4; k++) { const a = k / 4 * Math.PI / 2; row(BACK + R - R * Math.sin(a), 1, 0.6, R * (1 - Math.cos(a))); }
  for (let k = 1; k <= CAP; k++) row(BACK, 1 - (k / CAP) * 0.999, 0.6, R);
  const n = rows[0].length;
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) {
    const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n]; idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setAttribute('rest', g.attributes.position);
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

const DETAIL = `
  float ax = abs(vP.x), st = vI.y, y = vP.y, zz = vP.z;
  float inArch = min(length(vec2(zz - ${ARCH.z[0].toFixed(3)}, y - ${ARCH.y})), length(vec2(zz + ${(-ARCH.z[1]).toFixed(3)}, y - ${ARCH.y})));
  if (inArch < ${ARCH.r} && ax > .5) discard;
  bool side = vI.x > 5.5 && vI.x < 7.02, roof = vI.x >= 7.02, body = vI.x > 0.;
  float glassM = 0., sunM = 0., trimM = 0., gap = 0., lens = 0., red = 0., clearM = 0., amberM = 0.;
  // Side windows: door glass, then the quarter window with its kink.
  if (side) {
    float belt = .922 - .02 * st, low = max(belt - y, .048 - vI.z);
    float door = smax(smax(low, st - .74, .05), -.335 - st, .02);
    float back = -1.24 - .16 * smoothstep(.93, 1.03, y) + max(0., y - 1.08) * .5;
    float quarter = smax(smax(low, st + .425, .02), back - st, .06);
    float w = min(door, quarter);
    glassM = aa(w); cut(w - .005, .0032, 1.); trimM = aa(min(w - .016, max(max(belt - .012 - y, y - belt), max(st - .8, -1.29 - st))));
    trimM = max(trimM, aa(max(max(low - .012, st + .33), -.43 - st)));
  }
  if (roof) {
    float ws = smax(smax(.055 - vI.z, st - .875, .06), .315 - st, .05);
    float hg = smax(smax(.075 - vI.z, st + 1.545, .05), -1.925 - st, .06);
    float w = min(ws, hg); glassM = aa(w); trimM = aa(w - .014); cut(w - .005, .0036, 1.);
    float sun = smax(smax(ax - .4, st - .02, .06), -.46 - st, .06); cut(sun, .0021, 1.); sunM = aa(sun);
    cut(max(abs(st - .925) , .0) - .012, .0021, step(ax, .7));
  }
  // Panel gaps.
  if (body) {
    float belt = .9 - .02 * st;
    if (!roof && y < belt + .02) {
      float d = smax(smax(st - (.70 + .05 * smoothstep(.55, .3, y)), -.375 - st - .10 * smoothstep(.5, .3, y), .05), .285 - y, .05);
      cut(d, .0021, 1.);
      cut(length(vec2(st + 1.36, y - .76)) - .075, .0021, step(vP.x, 0.));
      if (y > .44 && y < .515 && inArch > .39) { float s = max(abs(y - .478) - .026, max(st - 1.0, -1.17 - st)); trimM = max(trimM, aa(s)); }
    }
    float hood = abs(ax - (.735 - .10 * smoothstep(1.3, 1.95, st))); if (st > .95 && y > .6 && zz < 1.93) cut(hood, .0021, 1.);
  }
  if (zz > 1.62 && y < .7) cut(y - (.528 + .0 * ax), .0021, step(.385, inArch));
  if (zz < -1.80) {
    cut(y - .585, .0021, 1.);
    float hatch = smax(ax - (.735 - .29 * smoothstep(.72, .66, y)), .62 - y, .04); if (y < 1.) cut(hatch, .0021, 1.);
    trimM = max(trimM, aa(max(max(y - .335, .2 - y), ax - .5)));
    // Tail lights: one clear cover that wraps the corner and narrows downwards. Inside sit a large round
    // red brake lamp on the outside, a smaller clear lamp (reverse and indicator) and a red reflector strip.
    float t = lampD = smax(smax(max(.492 + (.885 - y) * .20 - ax, zz + 1.875 + (.885 - y) * .28), .662 - y, .045), y - .885, .035);
    lens = aa(t); trimM = max(trimM, aa(t - .007));
    vec2 q = sink(.010), q2 = sink(.040), A = vec2(.703, .806), B = vec2(.578, .806); float a = length(q - A), b = length(q - B);
    float strip = max(.683 - y, y - .722);
    red = max(aa(a - .058), aa(strip) * .8); clearM = aa(b - .043);
    lampRing = max(line(a - .063, .0055), line(b - .047, .0045)) + .35 * clearM * line(b - .024, .002);
    float a2 = length(q2 - A), b2 = length(q2 - B); lampCore = exp(-a2 * a2 * 1500.); amberM = clearM * exp(-b2 * b2 * 5200.);
    // Behind the clear cover: a silver tray with ribs, cups with facets, ringed red glass, and prisms in the strip.
    lampIn = mix(.30 + .55 * ribs(q2.x, 95.), cup(q2 - B, .043), clearM); redIn = mix(.45 + .75 * prisms(q, 95.), (.50 + .5 * ribs(a, 110.)) * (.75 + .6 * cup(q2 - A, .058)), aa(a - .058));
  }
  if (zz > 1.7) {
    // Lower air intake with fog lamp pockets, and dark lamp housings.
    float intake = smax(smax(ax - .47, y - .385, .05), .225 - y, .04);
    float fog = smax(smax(abs(ax - .64) - .115, y - .385 , .05), .245 - y - (ax - .55) * .12, .05); mesh = max(mesh, 0.);
    float m = max(aa(intake), aa(fog)); trimM = max(trimM, m); mesh = max(aa(intake), aa(fog));
    float eyes = smin(length(vec2(ax - .436, y - .616)) - .086, length(vec2(ax - .626, y - .608)) - .103, .03);
    trimM = max(trimM, aa(eyes)); eyesD = eyes; mouthD = min(intake, fog);
  }
  trimM = max(trimM, aa(y - .215) * step(.1, ax));
  // Dark seals and shaded joints: where trim, lamps, grille and handles meet the paint.
  if (body && PART == 0) {
    cut(inArch - ${ARCH.r + .013}, .002, step(.5, ax) * .7);                                       // behind the arch lips
    if (side || (!roof && ax > .7)) {
      float belt = .922 - .02 * st;
      cut(y - belt + .014, .0018, step(-1.27, st) * step(st, .8) * .9);                            // under the window strip
      if (inArch > .39 && st < 1.02 && st > -1.19) { cut(y - .451, .0014, .8); cut(y - .505, .0014, .8); }   // side moulding
      ink = max(ink, .55 * smoothstep(.020, .0, abs(y - .748)) * smoothstep(2., 1.7, abs(st)) * step(.37, inArch));   // crease under the shoulder line
      ink = max(ink, .75 * exp(-pow(length(max(abs(vec2(st + .22, y - .782)) - vec2(.075, .012), 0.)) * 60., 2.)));   // door handle
      ink = max(ink, .8 * exp(-pow(length(max(abs(vec2(st - .62, y - .93)) - vec2(.03, .01), 0.)) * 32., 2.)));       // mirror foot
      cut(y - .302, .0018, step(.40, inArch) * step(abs(st), 1.) * .8);                            // top of the sill
    }
    if (zz > 1.7) {
      cut(eyesD - .004, .0024, 1.); cut(mouthD - .003, .0020, 1.);
      vec2 k = abs(vec2(ax - .118, y - .640)) - vec2(.078, .032); cut(length(max(k, 0.)) - .036, .0024, 1.);   // kidneys
      vec2 p = abs(vec2(ax, y - .44)) - vec2(.26, .056); float e = max(p.x, p.y); ink = max(ink, .8 * exp(-max(e, 0.) * 70.) * step(0., e));
    }
    if (zz < -1.8) {
      cut(lampD - .009, .0021, 1.); cut(y - .339, .0018, step(ax, .5));
      vec2 p = abs(vec2(ax, y - .73)) - vec2(.26, .056); float e = max(p.x, p.y); ink = max(ink, .8 * exp(-max(e, 0.) * 70.) * step(0., e));
      ink = max(ink, .8 * smoothstep(.030, .0, abs(y - .795)) * step(ax, .31));                    // under the handle bar
    }
  }
`;

// The same shell is drawn three times: painted outside, tinted glass, and dark lining on the inside.
function shellMaterial(color, glow, part) {
  const m = part === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, metalness: 0, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: .02, transparent: true, depthWrite: false })
    : part === 'lining' ? new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: .95, side: THREE.BackSide })
    : new THREE.MeshPhysicalMaterial({ color, envMapIntensity: 2.4, metalness: 0.62, roughness: 0.33, clearcoat: 1, clearcoatRoughness: 0.03 });
  const PART = { paint: 0, glass: 1, lining: 2 }[part]; m.customProgramCacheKey = () => 'e46-' + part;
  m.onBeforeCompile = s => {
    s.uniforms.brakeGlow = glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info, rest; varying vec3 vI, vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = info; vP = rest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define PART ${PART}
#include <common>
      varying vec3 vI, vP; uniform float brakeGlow;
      float aa(float d){ float w = fwidth(d) * .75 + 1e-5; return 1. - smoothstep(-w, w, d); }
      float line(float d, float w){ float f = max(fwidth(d), 1e-5); return (1. - smoothstep(w, w + f * 1.2, abs(d))) * min(1., w * 2.5 / f); }
      // A joint between two parts: a hairline that fades instead of getting wider when it is far away, in a soft shadow.
      #define cut(D, W, K) { float d_ = D, f_ = max(fwidth(d_), 1e-5), w_ = W * .5, k_ = K; gap = max(gap, k_ * (1. - smoothstep(max(w_ - f_ * .5, 0.), max(w_, f_ * .25) + f_ * .5, abs(d_))) * min(1., W * 3.2 / f_)); ink = max(ink, k_ * .30 * exp(-pow(d_ / .007, 2.))); }
      float smax(float a, float b, float k){ float h = max(k - abs(a - b), 0.); return max(a, b) + h * h / (4. * k); }
      float smin(float a, float b, float k){ return -smax(-a, -b, k); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float ink = 0., lampD = 1., eyesD = 1., mouthD = 1., lampRing = 0., lampCore = 0., lampIn = 0., redIn = 0., mesh = 0.; ${DETAIL}
      if (PART == 1 ? glassM < .5 : glassM > .5) discard;
      trimM *= 1. - max(glassM, lens); gap *= 1. - lens; if (PART > 0) { trimM = gap = ink = lens = red = sunM = 0.; }
      float grid = mesh * step(.35, fract(vP.x * 45.)) * step(.35, fract(vP.y * 45.));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .013, .015) * (1. - .7 * grid), trimM);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004, .006, .008), max(sunM, PART == 1 ? 1. : 0.));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(.20, .195, .20), vec3(.80), clearM) * lampIn, vec3(.42, .004, .008) * redIn, red), lens);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .26, .03), lens * amberM);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), lens * lampRing);
      diffuseColor.rgb *= 1. - .95 * gap;
`)
      .replace('#include <opaque_fragment>', `
      if (PART == 0) outgoingLight *= (1. - .90 * gap) * (1. - .62 * ink * (1. - lens));
      if (PART == 1) { float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.a = mix(.92, .32, smoothstep(.0, .50, nv)); outgoingLight /= diffuseColor.a; }
      #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(mix(roughnessFactor, .62, trimM), .03, sunM), .05, lens);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor * (1. - max(trimM, sunM)), .0, lens);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += lens * red * vec3(1., .012, .01) * redIn * (.05 + .22 * night + lampCore * (.5 + 1.6 * night) + brakeGlow * (.55 + 6. * lampCore));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if PART != 2
      material.clearcoat *= 1. - .96 * trimM; material.clearcoat *= 1. - gap * (1. - lens);
      #endif`);
  };
  return battered(m);
}

export function buildCar() {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const glow = { value: 0 }, COLOR = 0x1450b0;
  const std = o => new THREE.MeshStandardMaterial(o);
  const solidPaint = new THREE.MeshPhysicalMaterial({ color: COLOR, envMapIntensity: 2.4, metalness: .62, roughness: .33, clearcoat: 1, clearcoatRoughness: .03, userData: { flake: 1 } });
  const trim = std({ color: 0x0d0e10, roughness: .6 }), well = std({ color: 0x050506, roughness: 1, side: THREE.DoubleSide });
  const chrome = std({ color: 0xdfe2e6, metalness: 1, roughness: .1, side: THREE.DoubleSide });
  const steel = std({ color: 0x8b8f96, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const lampGlass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: .02, metalness: 0, clearcoat: 1, depthWrite: false });
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }), beam = new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13, 11.5) });
  const amber = std({ color: 0xff6a10, emissive: 0xff5a00, emissiveIntensity: .25, roughness: .2 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const disc = (r, d, n = 40, r2 = r, open = false) => new THREE.CylinderGeometry(r, r2, d, n, 1, open).rotateX(Math.PI / 2);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  const skin = shell(), hull = add(skin, shellMaterial(COLOR, glow, 'paint')); hull.material.shadowSide = THREE.DoubleSide;
  const lining = add(skin, shellMaterial(COLOR, glow, 'lining')), glass = add(above(skin, .7), shellMaterial(COLOR, glow, 'glass')); lining.castShadow = glass.castShadow = false; lining.userData.inner = glass.userData.inner = true; glass.renderOrder = 2;
  const helm = cabin(add, std, box, body);

  for (const x of [-1, 1]) {
    for (const z of ARCH.z) {
      // Rolled arch lip and the dark wheel well behind it.
      const pts = []; for (let i = 0; i <= 28; i++) { const a = -.24 + (Math.PI + .48) * i / 28, pz = z + Math.cos(a) * ARCH.r, py = ARCH.y + Math.sin(a) * ARCH.r; pts.push(new THREE.Vector3(x * (sideX(pz, Math.max(py, under(pz) + .03)) - .006), py, wrap(.8, py, pz))); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, .0095, 8), solidPaint);
      add(new THREE.CylinderGeometry(ARCH.r + .012, ARCH.r + .012, .36, 36, 1, true, -.18, Math.PI + .36).rotateZ(Math.PI / 2), well, x * .66, ARCH.y, z).castShadow = false;
      add(new THREE.CircleGeometry(ARCH.r + .012, 36, -.18, Math.PI + .36).rotateY(Math.PI / 2), well, x * .49, ARCH.y, z).castShadow = false;
    }
    // Door mirror.
    const mirror = new THREE.Group(); mirror.position.set(x * .885, .985, .62); body.add(mirror);
    const cap = new THREE.SphereGeometry(1, 28, 18); { const p = cap.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getZ(i); p.setZ(i, v < 0 ? v * .25 : v); const q = Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** .7; p.setX(i, q); p.setY(i, Math.sign(p.getY(i)) * Math.abs(p.getY(i)) ** .7); } cap.scale(.098, .062, .085); cap.computeVertexNormals(); }
    add(cap, solidPaint, 0, 0, 0, mirror); add(box(.16, .09, .006), chrome, 0, 0, -.022, mirror);
    const arm = add(box(.1, .028, .055), trim, -x * .085, -.045, .01, mirror); arm.rotation.z = x * .25;
    // Door handle.
    const h = add(new THREE.CapsuleGeometry(.0125, .13, 6, 14).rotateX(Math.PI / 2), solidPaint, x * (sideX(-.22, .79) + .012), .79, -.22); h.scale.y = 1.25;
    add(box(.004, .036, .15), trim, x * (sideX(-.22, .78) + .001), .78, -.22);
    // Side repeater.
    add(new THREE.SphereGeometry(.022, 16, 10), amber, x * (sideX(.86, .66) - .006), .66, .86).scale.set(.5, .6, 1.5);

    // Twin round headlights under clear covers: the Compact's face.
    for (const [lx, ly, r, main] of [[.436, .616, .074, false], [.626, .608, .091, true]]) {
      const g = new THREE.Group(), z = frontZ(lx, ly); g.position.set(x * lx, ly, z + .004); g.rotation.y = x * Math.atan((frontZ(lx - .03, ly) - frontZ(lx + .03, ly)) / .06) * .75; g.rotation.x = -.05; body.add(g);
      add(new THREE.TorusGeometry(r, .007, 12, 48), chrome, 0, 0, .008, g);
      add(new THREE.LatheGeometry([[.026, -.05], [.034, -.045], [r * .8, -.012], [r, .008]].map(p => new THREE.Vector2(...p)), 44).rotateX(Math.PI / 2), chrome, 0, 0, 0, g);
      const ring = add(new THREE.TorusGeometry(r * .8, .0042, 10, 48), led, 0, 0, .004, g); ring.castShadow = false;
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, rib = add(box(.0025, r * .28, .003), steel, Math.sin(a) * r * .62, Math.cos(a) * r * .62, -.018, g); rib.rotation.z = -a; }
      add(new THREE.TorusGeometry(main ? .045 : .036, .005, 10, 36), steel, 0, 0, -.016, g);
      add(new THREE.SphereGeometry(main ? .04 : .03, 24, 14), main ? beam : led, 0, 0, -.022, g);
      const cover = add(new THREE.SphereGeometry(r * 1.35, 32, 12, 0, Math.PI * 2, 0, .82).rotateX(Math.PI / 2), lampGlass, 0, 0, -r * .86, g); cover.castShadow = false;
    }
    add(new THREE.SphereGeometry(.03, 18, 12), amber, x * .752, .60, frontZ(.752, .60) - .008).scale.set(.75, 1.1, .6);
    { const z = frontZ(.625, .312), g = new THREE.Group(); g.position.set(x * .625, .312, z); g.rotation.y = x * .35; body.add(g);
      add(new THREE.TorusGeometry(.044, .006, 10, 36), chrome, 0, 0, .004, g); add(disc(.04, .01), std({ color: 0xffffff, roughness: .15, metalness: .4, emissive: 0xfff1d8, emissiveIntensity: .5 }), 0, 0, 0, g); }

    // Kidney grille: chrome frame around vertical slats.
    const rr = (w, h, r, S = THREE.Shape) => { const s = new S(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s; };
    const k = new THREE.Group(); k.position.set(x * .118, .640, frontZ(.11, .640) - .010); k.rotation.x = -.2; k.rotation.y = x * .06; body.add(k);
    const frame = rr(.104, .056, .036); frame.holes.push(rr(.092, .044, .027, THREE.Path));
    add(new THREE.ExtrudeGeometry(frame, { depth: .016, bevelEnabled: true, bevelSize: .003, bevelThickness: .004, bevelSegments: 3, curveSegments: 10 }), chrome, 0, 0, 0, k);
    add(new THREE.ShapeGeometry(rr(.097, .049, .03)), well, 0, 0, .004, k);
    for (let i = -5; i <= 5; i++) add(box(.0055, .084, .014), i % 2 ? steel : chrome, i * .0162, 0, .006, k);
  }
  // Round badge, number plates, wipers, antenna and roof-edge spoiler.
  const badge = document.createElement('canvas'); badge.width = badge.height = 128; { const g = badge.getContext('2d'); g.fillStyle = '#0c0d10'; g.arc(64, 64, 64, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f3f5f7' : '#1d74c9'; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 38, i * Math.PI / 2, (i + 1) * Math.PI / 2); g.fill(); } g.strokeStyle = '#d5d8dc'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.stroke(); }
  const badgeTex = new THREE.CanvasTexture(badge); badgeTex.colorSpace = THREE.SRGBColorSpace; const badgeMat = std({ map: badgeTex, roughness: .2, metalness: .2 });
  const b1 = add(new THREE.CircleGeometry(.038, 36), badgeMat, 0, .752, frontZ(0, .74) - .012); b1.rotation.x = -1.02;
  const b2 = add(new THREE.CircleGeometry(.038, 36), badgeMat, 0, .872, backZ(0, .872) - .004); b2.rotation.y = Math.PI;
  const plate = document.createElement('canvas'); plate.width = 512; plate.height = 112; { const g = plate.getContext('2d'); g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1a4fa8'; g.fillRect(0, 0, 44, 112); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(3, 3, 506, 106); g.fillStyle = '#111'; g.font = '700 88px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DRIFT 46', 280, 60); }
  const plateTex = new THREE.CanvasTexture(plate); plateTex.colorSpace = THREE.SRGBColorSpace; plateTex.anisotropy = 8; const plateMat = std({ map: plateTex, roughness: .45 });
  add(new THREE.PlaneGeometry(.52, .112), plateMat, 0, .44, frontZ(0, .44) + .006); const pr = add(new THREE.PlaneGeometry(.52, .112), plateMat, 0, .73, backZ(0, .73) - .008); pr.rotation.y = Math.PI;
  add(box(.6, .02, .03), solidPaint, 0, .81, backZ(0, .81) - .008);
  for (const x of [.32, -.22]) { const w = add(box(.56, .008, .014), trim, x, .992, .905); w.rotation.set(.5, .06, .03); }
  add(new THREE.CapsuleGeometry(.012, .05, 6, 12).rotateX(Math.PI / 2), trim, 0, 1.352, -1.22).scale.y = 1.8;
  { const g = new THREE.BufferGeometry(), v = [], id = []; for (let i = 0; i <= 24; i++) { const x = (i / 24 - .5) * 1.06, e = 1 - (2 * i / 24 - 1) ** 8 * .4, y = 1.303 - x * x * .13, z = -1.44; v.push(x, y, z + .06, x, y + .018 * e, z - .06 * e, x, y - .014, z - .07 * e, x, y - .03, z); if (i < 24) for (let k = 0; k < 3; k++) { const a = i * 4 + k; id.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(id); g.computeVertexNormals(); const m = solidPaint.clone(); m.side = THREE.DoubleSide; add(g, m); }

  // Rear wiper, third brake light, hatch handle and a small diffuser.
  { const w = add(box(.40, .009, .014), trim, .15, 1.03, -1.968); w.rotation.set(-.6, 0, .05); add(new THREE.CylinderGeometry(.016, .02, .03, 16).rotateX(Math.PI / 2 - .5), trim, -.03, 1.0, -2.0); }
  add(box(.30, .016, .01), new THREE.MeshStandardMaterial({ color: 0x7a0a0c, emissive: 0xff1408, emissiveIntensity: .5, roughness: .2, userData: { brake: true } }), 0, 1.262, -1.555);
  for (const x of [-.24, -.08, .08, .24]) add(box(.012, .075, .16), trim, x, .285, backZ(x, .28) + .035);
  for (const x of [-1, 1]) add(box(.15, .03, .008), new THREE.MeshStandardMaterial({ color: 0x8c0c10, roughness: .25, emissive: 0x500000, emissiveIntensity: .4 }), x * .62, .40, backZ(.62, .40) - .003).rotation.y = -x * .16;
  // Exhaust: twin tips on the left, where the flames come out.
  const pipes = [];
  for (const x of [.42, .52]) { const z = backZ(x, .27) - .02; add(new THREE.LatheGeometry([[.032, -.09], [.032, .085], [.036, .09], [.04, .085], [.04, -.09]].map(p => new THREE.Vector2(...p)), 32).rotateX(-Math.PI / 2), chrome, x, .262, z); add(new THREE.CircleGeometry(.032, 24).rotateY(Math.PI), well, x, .262, z - .02); pipes.push(new THREE.Vector3(x, .262, z - .1)); }

  // Wheels: rounded tyre with grooves, deep rim, ten tapered spokes, brake disc and caliper.
  const rubber = std({ color: 0x0c0c0d, roughness: .9 }), alloy = std({ color: 0xb9bdc4, metalness: .95, roughness: .24, side: THREE.DoubleSide });
  const tread = document.createElement('canvas'); tread.width = 256; tread.height = 64; { const g = tread.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#000'; g.lineWidth = 3; for (let i = -2; i < 18; i++) { g.beginPath(); g.moveTo(i * 16, 22); g.lineTo(i * 16 + 9, 32); g.lineTo(i * 16, 42); g.stroke(); } g.fillRect(0, 25, 256, 2.5); g.fillRect(0, 37, 256, 2.5); }
  const treadTex = new THREE.CanvasTexture(tread); treadTex.wrapS = THREE.RepeatWrapping; treadTex.repeat.set(9, 1); treadTex.anisotropy = 8; rubber.bumpMap = treadTex; rubber.bumpScale = 2;
  const R = CAR.wheelR, W = .112, tyre = [[.218, -.098], [.226, -W], [.262, -W - .006], [R - .022, -W + .001], [R - .006, -W + .016], [R, -W + .034], [R + .001, 0], [R, W - .034], [R - .006, W - .016], [R - .022, W - .001], [.262, W + .006], [.226, W], [.218, .098]].map(p => new THREE.Vector2(...p));
  const spoke = new THREE.Shape(); spoke.moveTo(-.017, .035); spoke.lineTo(.017, .035); spoke.quadraticCurveTo(.010, .12, .0125, .212); spoke.lineTo(-.0125, .212); spoke.quadraticCurveTo(-.010, .12, -.017, .035);
  const spokeGeo = new THREE.ExtrudeGeometry(spoke, { depth: .014, bevelEnabled: true, bevelSize: .004, bevelThickness: .005, bevelSegments: 3, curveSegments: 8 });
  { const p = spokeGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + .028 * smooth(.05, .21, y) - .008); } spokeGeo.rotateY(Math.PI / 2); spokeGeo.computeVertexNormals(); }
  const wheels = [];
  for (const [x, z] of [[1, ARCH.z[0]], [-1, ARCH.z[0]], [1, ARCH.z[1]], [-1, ARCH.z[1]]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), out = new THREE.Group(); pivot.position.set(x * (CAR.track / 2 + .008), R, z); pivot.add(spin); spin.add(out); car.add(pivot); if (x < 0) out.rotation.y = Math.PI;
    add(new THREE.LatheGeometry(tyre, 64).rotateZ(-Math.PI / 2), rubber, 0, 0, 0, out);
    add(new THREE.LatheGeometry([[.17, -.095], [.205, -.05], [.206, .055], [.214, .09], [.224, .104], [.23, .102]].map(p => new THREE.Vector2(...p)), 56).rotateZ(-Math.PI / 2), alloy, 0, 0, 0, out);
    for (let i = 0; i < 10; i++) { const m = add(spokeGeo, alloy, .05, 0, 0, out); m.rotation.x = i * Math.PI / 5; }
    add(new THREE.CylinderGeometry(.05, .056, .03, 30).rotateZ(-Math.PI / 2), alloy, .058, 0, 0, out); add(new THREE.CircleGeometry(.031, 28).rotateY(Math.PI / 2), badgeMat, .0745, 0, 0, out);
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; add(new THREE.CylinderGeometry(.007, .007, .012, 8).rotateZ(Math.PI / 2), steel, .072, Math.sin(a) * .041, Math.cos(a) * .041, out); }
    add(new THREE.CylinderGeometry(.158, .158, .022, 48).rotateZ(Math.PI / 2), steel, .0, 0, 0, out); add(new THREE.CylinderGeometry(.09, .09, .05, 30).rotateZ(Math.PI / 2), trim, .002, 0, 0, out);
    const caliper = add(new THREE.TorusGeometry(.135, .032, 10, 14, .9).rotateY(Math.PI / 2), std({ color: 0xb01218, roughness: .4 }), x * .004, 0, 0, pivot); caliper.rotation.x = z > 0 ? 2.7 : .1; caliper.scale.x = 1.1;
    wheels.push({ pivot, spin });
  }
  // Everything that moves together and shares a material becomes one mesh, which keeps the picture quick to draw.
  // Rocket Bean stickers: on both doors, on the bonnet and across the top of the windscreen.
  for (const side of [1, -1]) body.add(sticker(hull, { from: [side * 1.6, .655, .165], dir: [-side, 0, 0], right: [0, 0, -side], w: .98, h: .23, size: 1024, draw: (g, w, h) => logoLine(g, w / 2, h / 2, h * .94, '#ffffff', '#ffffff') }));
  body.add(sticker(hull, { from: [0, 2, 1.36], dir: [0, -1, 0], right: [1, 0, 0], w: .56, h: .56, ny: 20, nx: 20, draw: (g, w, h) => logoStack(g, w / 2, h / 2, h * .96, '#ffffff', '#ffffff') }));
  body.position.y = -.032; merge(body, hull, lining, glass, helm.parent, ...body.children.filter(m => m.renderOrder > 2)); merge(helm); wheels.forEach(w => { merge(w.spin); merge(w.pivot, w.spin); });
  return finish({ car, body, wheels, glow, pipes, helm, eye: [.34, 1.16, .06] }, { id: 'e46', axles: ARCH.z, flake: 1, bare: 'max(max(trimM, lens), sunM)', disc: .158, wipe: { at: .90, stretch: 1.25, x: [.44, -.14], reach: .52, from: .25 } });
}

// The same shell without the triangles below `y`, for the glass.
export function above(skin, y) {
  const g = new THREE.BufferGeometry(), I = skin.index.array, P = skin.attributes.position, keep = []; for (const k in skin.attributes) g.setAttribute(k, skin.attributes[k]);
  for (let i = 0; i < I.length; i += 3) if (Math.max(P.getY(I[i]), P.getY(I[i + 1]), P.getY(I[i + 2])) > y) keep.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(keep); return g;
}
export function merge(group, ...keep) {
  group.updateMatrixWorld(true); const back = group.matrixWorld.clone().invert(), sets = new Map(), old = [];
  (function walk(o) { for (const c of o.children) { if (keep.includes(c)) continue; if (c.isMesh) { old.push(c); const k = c.material.uuid + c.castShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(c); } walk(c); } })(group);
  const made = [];
  for (const list of sets.values()) {
    const parts = list.map(m => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(back.clone().multiply(m.matrixWorld)); return g; });
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const all = new Float32Array(parts.reduce((n, p) => n + p.attributes.position.count, 0) * size); let at = 0;
      for (const p of parts) { if (p.attributes[name]) all.set(p.attributes[name].array, at); at += p.attributes.position.count * size; }
      g.setAttribute(name, new THREE.BufferAttribute(all, size));
    }
    const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = true; made.push(m);
  }
  for (const c of [...group.children]) if (!keep.includes(c)) group.remove(c);
  made.forEach(m => group.add(m));
}

// Seats, dashboard and driver, seen through the tinted glass.
function cabin(add, std, box, body) {
  const cloth = std({ color: 0x24262b, roughness: .95 }), plastic = std({ color: 0x15161a, roughness: .8 }), seam = std({ color: 0x1b4fa0, roughness: .9 });
  const dials = new THREE.MeshBasicMaterial({ color: new THREE.Color(.30, .10, .025) }), suit = std({ color: 0x9a2418, roughness: .85 }), helmet = new THREE.MeshPhysicalMaterial({ color: 0xe9e9e4, roughness: .25, clearcoat: 1 }), visor = std({ color: 0x050608, roughness: .08, metalness: .5 });
  const soft = (w, h, d, r = .05) => { const g = new THREE.BoxGeometry(w, h, d, 6, 6, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), c = new THREE.Vector3(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r)); v.sub(c); if (v.lengthSq() > 1e-9) v.setLength(r); v.add(c); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
  add(box(1.36, .04, 2.7), plastic, 0, .34, -.55); add(soft(1.42, .2, .36, .07), plastic, 0, .84, .78); add(soft(.44, .1, .2, .04), plastic, .36, .955, .68); add(box(.30, .055, .01), dials, .36, .935, .588); add(box(.16, .07, .01), dials, 0, .84, .597);
  add(soft(.24, .26, 1.1, .05), plastic, 0, .47, .1); add(new THREE.CylinderGeometry(.012, .016, .16, 10), plastic, 0, .66, .18); add(new THREE.SphereGeometry(.026, 14, 10), std({ color: 0xc9ccd1, metalness: .8, roughness: .3 }), 0, .745, .18);
  for (const x of [-.36, .36]) {
    add(soft(.5, .17, .52, .07), cloth, x, .5, -.02); const back = add(soft(.5, .66, .15, .07), cloth, x, .82, -.36); back.rotation.x = -.24;
    for (const k of [-1, 1]) { const b = add(soft(.09, .5, .2, .045), cloth, x + k * .215, .78, -.31); b.rotation.x = -.24; const st = add(box(.012, .5, .006), seam, x + k * .13, .84, -.283); st.rotation.x = -.24; }
    add(soft(.27, .17, .1, .045), cloth, x, 1.185, -.475).rotation.x = -.15;
  }
  add(soft(1.24, .16, .46, .06), cloth, 0, .53, -.98); add(soft(1.24, .52, .13, .06), cloth, 0, .80, -1.28).rotation.x = -.3; for (const x of [-.34, .34]) add(soft(.24, .12, .08, .035), cloth, x, 1.08, -1.38); add(box(1.2, .02, .42), plastic, 0, .93, -1.62);
  const place = new THREE.Group(), helm = new THREE.Group(); body.add(place); place.add(helm); place.position.set(.36, .87, .40); place.rotation.x = .42;   // the wheel turns inside its tilted place
  add(new THREE.TorusGeometry(.18, .014, 10, 36), plastic, 0, 0, 0, helm); add(new THREE.CylinderGeometry(.05, .055, .03, 24).rotateX(Math.PI / 2), plastic, 0, 0, .01, helm); for (const a of [Math.PI, 1.35, -1.35]) add(box(.026, .16, .012), plastic, Math.sin(a) * .09, Math.cos(a) * .09, .006, helm).rotation.z = -a;
  add(soft(.42, .5, .24, .1), suit, .36, .84, -.2).rotation.x = -.2; add(new THREE.SphereGeometry(.135, 26, 18), helmet, .36, 1.18, -.2).scale.set(.95, 1.02, 1.12); add(new THREE.SphereGeometry(.137, 26, 12, 0, Math.PI, 1.15, .62), visor, .36, 1.18, -.195).scale.set(.95, 1.02, 1.12);
  for (const k of [-1, 1]) { const a = new THREE.Vector3(.36 + k * .22, .98, -.17), b = new THREE.Vector3(.36 + k * .165, .92, .37), arm = add(new THREE.CapsuleGeometry(.045, a.distanceTo(b), 6, 12), suit); arm.position.copy(a).lerp(b, .5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); }
  return helm;
}
