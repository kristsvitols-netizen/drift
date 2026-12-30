// What all green trees share: painted twigs, soft edges, light through the leaves, and wind.
import * as THREE from 'three';
import { rnd } from './maths.js';
import { noiseTex } from './surfaces.js';
import { SUN_GLSL, WARM } from './sky.js';
import { particleUniforms } from './effects.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, TILE = 512;

// ---------- Pictures of twigs ----------
// Four twigs on one sheet, each growing from the bottom middle of its square. `twig(g, R)` draws one with the origin at its foot, growing towards -y.
function sheet(seed, twig) {
  const R = rnd(seed), c = document.createElement('canvas'), W = c.width = c.height = TILE * 2, g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = 'round';
  for (let k = 0; k < 4; k++) { const x = k % 2 * TILE, y = (k >> 1) * TILE; g.save(); g.beginPath(); g.rect(x + 6, y + 6, TILE - 12, TILE - 12); g.clip(); g.translate(x + TILE / 2, y + TILE - 8); twig(g, R, k); g.restore(); }
  // The empty parts get the average colour of the leaves, or the twigs would have dark edges from afar.
  const d = g.getImageData(0, 0, W, W).data, sum = [0, 0, 0]; let n = 1; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; for (let j = 0; j < 3; j++) sum[j] += d[i + j]; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 90) for (let j = 0; j < 3; j++) d[i + j] = sum[j] / n;
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, W); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const line = (g, x, y, a, l, w, colour) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
// A shoot of a Scots pine is a bottle brush: long needles all along it, pointing forward, the freshest at the tip.
let pine = null, leaf = null;
export const pineTwigs = () => pine ??= sheet(31, (g, R) => {
  const brush = (x, y, a, l) => {
    line(g, x, y, a, l, 5, '#5d4a38');
    for (let i = 0, n = l * .2; i < n; i++) { const f = i / n, px = x + Math.sin(a) * l * f, py = y - Math.cos(a) * l * f; for (const k of [-1, 1]) { const v = .45 + .5 * f + R() * .3; line(g, px, py, a + k * (.85 - .45 * f + (R() - .5) * .5), 38 + R() * 32, 3 + R() * 1.3, `rgb(${128 * v | 0},${142 * v | 0},${92 * v | 0})`); } }
  };
  const lean = (R() - .5) * .2; line(g, 0, 0, lean, 330, 8, '#5d4a38');
  for (let i = 0; i < 7; i++) { const f = .16 + i * .115, k = i % 2 ? 1 : -1, l = 330 * f; brush(Math.sin(lean) * l, -Math.cos(lean) * l, lean + k * (1.12 - f * .55 + (R() - .5) * .25), (185 - 90 * Math.abs(f - .35)) * (.6 + R() * .6)); }
  brush(Math.sin(lean) * 300, -Math.cos(lean) * 300, lean, 130);
});
// A twig of a lime tree. Grey, because every tree has its own green.
export const leafTwigs = () => leaf ??= sheet(47, (g, R) => {
  const one = (x, y, a, s) => { const v = 128 + R() * 100 | 0, c = q => `rgb(${v * q | 0},${v * q | 0},${v * q * .8 | 0})`; g.save(); g.translate(x, y); g.rotate(a); g.scale(s * (.7 + R() * .3), s); g.fillStyle = c(1); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-25, -6, -25, -34, 0, -54); g.bezierCurveTo(25, -34, 25, -6, 0, 0); g.fill(); g.fillStyle = c(.84); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(25, -6, 25, -34, 0, -54); g.fill(); g.restore(); };
  const branch = (x, y, a, l) => { line(g, x, y, a, l, 4, '#77706a'); for (let d = 16; d < l; d += 21) for (const k of [-1, 1]) one(x + Math.sin(a) * d, y - Math.cos(a) * d, a + k * (.85 + (R() - .5) * .8), .5 + R() * .3); one(x + Math.sin(a) * l, y - Math.cos(a) * l, a, .75); };
  const lean = (R() - .5) * .25; line(g, 0, 0, lean, 330, 7, '#6b645e');
  for (let i = 0; i < 8; i++) { const f = .1 + i * .11, k = i % 2 ? 1 : -1, l = 330 * f; branch(Math.sin(lean) * l, -Math.cos(lean) * l, lean + k * (1.05 - f * .4 + (R() - .5) * .3), (215 - 110 * Math.abs(f - .35)) * (.5 + R() * .55)); }
  branch(Math.sin(lean) * 310, -Math.cos(lean) * 310, lean, 110);
});

// ---------- The mesh ----------
const v3 = () => new THREE.Vector3(), side = v3(), up = v3(), at = v3(), n = v3();
export class Greenery {
  P = []; N = []; U = []; K = []; F = []; I = [];
  point(p, nx, ny, nz, u, v, r, g, b, flex) { this.P.push(p.x, p.y, p.z); this.N.push(nx, ny, nz); this.U.push(u, v); this.K.push(r, g, b); this.F.push(flex); return this.F.length - 1; }
  // A twig from `foot` along `dir`, turned about itself by `roll`. `fold` bends it along the middle, so that it never looks flat. `centre` is what the leaves are lit around.
  twig(foot, dir, len, wide, roll, kind, centre, [r, g, b], { fold = 0, flex = 1, lift = .35 } = {}) {
    side.set(dir.z, 0, -dir.x); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize().applyAxisAngle(dir, roll); up.crossVectors(dir, side).normalize(); const o = this.F.length, cols = fold ? [-1, 0, 1] : [-1, 1];
    for (const j of [0, 1]) for (const i of cols) {
      at.copy(foot).addScaledVector(dir, j * len).addScaledVector(side, i * wide / 2).addScaledVector(up, -Math.abs(i) * fold * wide / 2); n.copy(at).sub(centre).normalize(); n.y += lift; n.normalize();
      const l = j ? 1 : .62; this.point(at, n.x, n.y, n.z, (kind % 2 + .5 + i * .485) / 2, ((kind >> 1) + .985 - j * .97) / 2, r * l, g * l, b * l, flex * (.25 + .75 * j));
    }
    const m = cols.length; for (let i = 0; i < m - 1; i++) this.I.push(o + i, o + i + 1, o + i + m, o + i + 1, o + i + m + 1, o + i + m);
  }
  // A limb between points [x, y, z, radius, colour]. A texture coordinate below zero marks wood.
  limb(points, sides) {
    points.forEach(([x, y, z, r, c], k) => { for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2, q = this.point(at.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r), Math.cos(a), 0, Math.sin(a), -1 - i / sides, y, c.r, c.g, c.b, 0); if (k && i < sides) this.I.push(q - sides - 1, q, q - sides, q - sides, q, q + 1); } });
  }
  // `size` shrinks the whole tree, so that one a metre tall can be stretched to any height.
  geometry(size = 1) {
    const g = new THREE.BufferGeometry(); for (const [name, l, w] of [['position', this.P.map(q => q / size), 3], ['normal', this.N, 3], ['uv', this.U, 2], ['color', this.K, 3], ['flex', this.F, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(l, w)); g.setIndex(this.I); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.04; return g;
  }
}

// ---------- Wind ----------
// Gusts roll over the map. A tree leans by the square of its height and its twigs tremble by `flex`. `tall` is the height of the tree in its own units. Instanced meshes only.
export function windy(material, tall) {
  if (calm) return material; const was = material.onBeforeCompile; material.defines = { ...material.defines, TALL: tall.toFixed(2) };
  material.onBeforeCompile = (s, r) => { was.call(material, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float flex;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat3 im = mat3(instanceMatrix); vec3 root = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, size = vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); float high = position.y / TALL, own = fract(root.x * .37 + root.z * .73) * 6.283;
        float gust = .55 + .45 * sin(skyTime * .55 - root.x * .021 - root.z * .034), tremble = dot(position, vec3(23.1, 17.3, 29.7)) / TALL;
        vec3 push = vec3(.86, 0., .51) * high * high * TALL * sqrt(size.y) * .013 * gust * (.9 + .8 * sin(skyTime * (1.1 + .25 * sin(own)) + own));
        push += flex * (.35 + gust) * .055 * vec3(sin(skyTime * 2.3 + tremble + own), .8 * sin(skyTime * 2.9 + tremble * 1.3), sin(skyTime * 1.9 + tremble * .8));
        transformed += (push * im) / size; }`); };
  return material;
}

// ---------- The material ----------
export function leafMaterial(map, tall, glow = .5) {
  const cut = { map, alphaTest: .3, side: THREE.DoubleSide }, m = new THREE.MeshStandardMaterial({ ...cut, alphaToCoverage: true, vertexColors: true, roughness: .85, envMapIntensity: .7 });
  // Far away a thin needle covers less than a pixel. Its picture is thickened as it shrinks, or the crowns would thin out. Wood is always solid.
  const thick = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `float wood = step(vMapUv.x, -.5); { vec2 dx = dFdx(vMapUv) * ${TILE * 2}., dy = dFdy(vMapUv) * ${TILE * 2}.; float mip = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))); diffuseColor.a = max(wood, min(1., diffuseColor.a * (1. + mip * .16))); }
      #include <alphatest_fragment>`); };
  m.onBeforeCompile = s => { thick(s); Object.assign(s.uniforms, { through: particleUniforms.through, barkTex: { value: noiseTex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float through; uniform sampler2D barkTex;')
      .replace('#include <map_fragment>', 'if (vMapUv.x > -.5) {\n#include <map_fragment>\n}')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (wood > .5) { float b = texture2D(barkTex, vec2(vMapUv.x * .5, vAt.y * .16)).b, fine = texture2D(barkTex, vec2(vMapUv.x * 1.7, vAt.y * .7)).g; diffuseColor.rgb *= .35 + 1.15 * smoothstep(.2, .8, b * .55 + fine * .45); }')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')          // the same light on both sides of a leaf
      .replace('#include <opaque_fragment>', `outgoingLight += (1. - wood) * through * GLOW * vec3(4.6, 2.6, 1.4) * ${WARM} * diffuseColor.rgb * vec3(1.1, 1.2, .5) * pow(max(dot(normalize(vAt - cameraPosition), ${SUN_GLSL}), 0.), 3.);
        #include <opaque_fragment>`); };
  m.defines = { ...m.defines, GLOW: glow.toFixed(2) };
  const shade = new THREE.MeshDepthMaterial(cut); shade.onBeforeCompile = thick;
  return { mat: windy(m, tall), shade: windy(shade, tall) };           // `shade` draws the shadow, which moves along
}
