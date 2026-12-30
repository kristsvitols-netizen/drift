// Tarmac and pavement, drawn from noise by world position. No downloads and no uv needed.
import * as THREE from 'three';

// ---------- Tiling noise, kept on the CPU too so the game knows where the puddles are ----------
let seed = 91;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const N = 256;
function fbmTile(cells, octaves) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: cells * cells }, rnd); sum += amp;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = fx | 0, iy = fy | 0;
      let tx = fx - ix, ty = fy - iy; tx *= tx * (3 - 2 * tx); ty *= ty * (3 - 2 * ty);
      const at = (i, j) => g[(j % cells) * cells + i % cells];
      const a = at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx, b = at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx;
      out[y * N + x] += amp * (a * (1 - ty) + b * ty);
    }
  }
  let lo = 1e9, hi = -1e9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return out.map(v => (v - lo) / (hi - lo));
}
const noiseData = new Uint8Array(N * N * 4);
[fbmTile(4, 5), fbmTile(6, 5), fbmTile(16, 4), fbmTile(64, 2)].forEach((ch, k) => ch.forEach((v, i) => { noiseData[i * 4 + k] = Math.round(v * 255); }));
function texture(data, size, aniso = 1) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
export const noiseTex = texture(noiseData, N, 4);
function sample(u, v, k) {
  const x = (u - Math.floor(u)) * N - 0.5, y = (v - Math.floor(v)) * N - 0.5, ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy;
  const at = (i, j) => noiseData[(((iy + j) & 255) * N + ((ix + i) & 255)) * 4 + k] / 255;
  return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
}
const wetness = (x, z) => sample(x / 83, z / 83, 0) * 0.6 + sample(x / 29, z / 29, 1) * 0.4;
// Puddles cover about 9% of the ground, damp patches about a third.
const levels = Float32Array.from({ length: 20000 }, () => wetness(rnd() * 900, rnd() * 900)).sort();
const S_LEVEL = new THREE.Vector2();
const PUDDLE = levels[Math.floor(levels.length * 0.91)], DAMP = levels[Math.floor(levels.length * 0.62)];
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// How much of the open ground lies under water: the start screen is wetter than the maps.
export function setWet(home) { S_LEVEL.set(home ? levels[Math.floor(levels.length * .70)] : PUDDLE, home ? levels[Math.floor(levels.length * .35)] : DAMP); }
export function puddleAt(x, z) { return smooth(PUDDLE - 0.004, PUDDLE + 0.018, wetness(x, z)); }

// ---------- Height pictures turned into normal maps ----------
function normals(height, size, strength, extra) {
  const d = new Uint8Array(size * size * 4), m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = (height[y * size + ((x + 1) & m)] - height[y * size + ((x - 1) & m)]) * strength, dy = (height[((y + 1) & m) * size + x] - height[((y - 1) & m) * size + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    d[i * 4] = 127.5 - dx * l * 127.5; d[i * 4 + 1] = 127.5 - dy * l * 127.5; d[i * 4 + 2] = Math.min(1, height[i]) * 255; d[i * 4 + 3] = (extra ? extra[i] : 1) * 255;
  }
  return texture(d, size, 16);
}
function aggregate() {                       // small stones pressed into tar, tile 1.5 m
  const S = 512, h = new Float32Array(S * S), tone = new Float32Array(S * S).fill(0.5);
  for (let k = 0; k < 15000; k++) {
    const cx = rnd() * S, cy = rnd() * S, r = 1.6 + rnd() * 2.8, top = 0.45 + rnd() * 0.55, t = rnd();
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const q = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (q > 1) continue;
      const i = ((y + S) % S) * S + (x + S) % S, v = top * Math.sqrt(1 - q); if (v > h[i]) { h[i] = v; tone[i] = t; }
    }
  }
  return normals(h, S, 1.5, tone);
}
function cracks() {                          // broken cell edges, tile 16 m
  const S = 1024, C = 7, pts = Array.from({ length: C * C }, () => [rnd(), rnd()]), h = new Float32Array(S * S).fill(1), mask = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, bend = sample(u * 2, v * 2, 2), bend2 = sample(u * 2 + .4, v * 2 + .7, 2);
    const px = (u + (bend - .5) * .05) * C, py = (v + (bend2 - .5) * .05) * C, ix = Math.floor(px), iy = Math.floor(py);
    let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((iy + j + C) % C) * C + (ix + i + C) % C], d = Math.hypot(ix + i + p[0] - px, iy + j + p[1] - py);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const some = smooth(.42, .62, sample(u, v, 1)), c = (1 - smooth(.006, .022, b - a)) * some;
    h[y * S + x] = 1 - c; mask[y * S + x] = c;
  }
  return normals(h, S, 1.6, mask);
}

export const surfaceUniforms = {
  noiseTex: { value: noiseTex }, stoneTex: { value: aggregate() }, crackTex: { value: cracks() },
  puddleLevel: { value: S_LEVEL.set(PUDDLE, DAMP) },
  wNoise: { value: 1 }, wNormal: { value: 1 }, wRough: { value: 1 }, wContact: { value: 1 }, wMirror: { value: 1 },
  mirrorTex: { value: null }, mirrorMatrix: { value: new THREE.Matrix4() },
  carPose: { value: new THREE.Vector4(0, -999, 0, 1) },                       // x, z, sin, cos of the heading
  lampPos: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 9, 0, 0)) },   // xyz and strength
  lampColor: { value: new THREE.Color(1.0, 0.62, 0.30) },
};

const HEAD = `
  varying vec3 vW, vWN;
  uniform sampler2D noiseTex, stoneTex, crackTex, mirrorTex; uniform mat4 mirrorMatrix;
  uniform vec2 puddleLevel; uniform float wNoise, wNormal, wRough, wContact, wMirror; uniform vec4 carPose, lampPos[8]; uniform vec3 lampColor;
  float wetness(vec2 p){ return texture2D(noiseTex, p / 83.).r * .6 + texture2D(noiseTex, p / 29.).g * .4; }
  float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 lampLight(vec3 p){ vec3 s = vec3(0.); for (int i = 0; i < 8; i++) { vec3 v = lampPos[i].xyz - p; float d2 = dot(v, v), c = max(v.y, 0.) / sqrt(d2);
      s += lampPos[i].w * c * smoothstep(.45, .9, c) / (6. + d2); } return s * lampColor; }
  float carShade(vec2 w){ vec2 d = w - carPose.xy, l = vec2(d.x * carPose.w - d.y * carPose.z, d.x * carPose.z + d.y * carPose.w);
      vec2 q = abs(l - vec2(0., -.05)) - vec2(.70, 1.95); float box = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
      float s = .80 * (1. - smoothstep(-.25, .55, box));
      for (int i = 0; i < 4; i++) { vec2 t = l - vec2(i < 2 ? .75 : -.75, (i == 0 || i == 2) ? 1.28 : -1.445); s = max(s, .93 * exp(-dot(t * vec2(1.5, 1.), t * vec2(1.5, 1.)) * 11.)); }
      return 1. - s; }`;

export function surface(name, mat, colour, normal, rough, mirror, more = {}) {
  mat.name = name; mat.customProgramCacheKey = () => name;     // both share one compile function, so name them apart
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, surfaceUniforms, more.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN;' + (more.vertHead ?? ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (more.vert ?? ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq = vec4(transformed, 1.); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
      #endif
      vW = (modelMatrix * wq).xyz; vWN = mat3(modelMatrix) * wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + (more.fragHead ?? ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + colour)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal)
      .replace('#include <opaque_fragment>', mirror + `
        outgoingLight *= mix(1., carShade(vW.xz), wContact * flatUp);
        #include <opaque_fragment>`);
  };
  return mat;
}

export function createGroundMaterial() {
  return surface('tarmac', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), `
    vec2 w = vW.xz; float flatUp = smoothstep(.7, .9, normalize(vWN).y);
    vec4 big = texture2D(noiseTex, w / 47.), mid = texture2D(noiseTex, w / 11. + .3), stone = texture2D(stoneTex, w / 1.1), crack = texture2D(crackTex, w / 16.);
    float wet = wetness(w), puddle = smoothstep(puddleLevel.x - .004, puddleLevel.x + .018, wet) * flatUp;
    float damp = smoothstep(puddleLevel.y, puddleLevel.x, wet + (mid.b - .5) * .05) * flatUp;
    float near = exp(-length(vViewPosition) * .05);
    // Old and new tarmac, pale worn areas, oily stains and square repairs with a tar seam.
    float worn = smoothstep(.45, .75, big.g), stain = smoothstep(.60, .82, mid.r) * smoothstep(.4, .7, big.b);
    vec2 cell = floor(w / 13.), f = fract(w / 13.) - .5; float pick = step(.60, hash2(cell));
    vec2 size = vec2(.12 + .2 * hash2(cell + 3.), .10 + .16 * hash2(cell + 7.)), q = abs(f + (mid.rg - .5) * .012 - .14 * (hash2(cell + 5.) - .5)) - size;
    float box = max(q.x, q.y) * 13., patchM = pick * (1. - smoothstep(-.02, .02, box)), seam = pick * (1. - smoothstep(.03, .07, abs(box)));
    vec3 tar = vec3(.058, .058, .064);
    vec3 col = tar * mix(1., mix(.22, 1.95, smoothstep(.2, .8, big.r)) * mix(.62, 1.4, mid.g), wNoise);
    col = mix(col, vec3(.118, .112, .108), worn * .6 * wNoise); col *= 1. - .5 * stain * wNoise;
    col = mix(col, vec3(.022, .022, .026) * (.8 + .5 * mid.g), patchM * wNoise * .85); col *= 1. - .7 * seam * wNoise;
    col *= mix(1., .50 + 1.25 * stone.a * (.3 + .7 * stone.b), wNormal * (.35 + .65 * near));
    col *= 1. - .82 * crack.a * wNormal;
    col *= 1. - wRough * (.38 * damp + .30 * puddle);
    diffuseColor.rgb *= col;`, `
    { vec2 a = (stone.rg * 2. - 1.) * 1.25 * near, b = (crack.rg * 2. - 1.) * 1.8;
      vec2 ripple = (texture2D(noiseTex, w / 2.3).rg - .5) * .02;
      vec2 sl = mix((a + b) * wNormal * (1. - .4 * damp), ripple, puddle * wRough);
      vec3 n = normalize(vec3(sl.x, 1., sl.y)); normal = normalize(mix(normal, (viewMatrix * vec4(n, 0.)).xyz, flatUp)); }`, `
    roughnessFactor = mix(.95, mix(mix(mix(.93, .70, worn), .36, damp), .045, puddle), wRough); roughnessFactor = mix(roughnessFactor, .55, patchM * (1. - damp) * wRough * .6);`, `
    outgoingLight += lampLight(vW) * diffuseColor.rgb * (1. + 1.2 * damp * wRough);
    { vec4 m = mirrorMatrix * vec4(vW, 1.); vec2 uv = m.xy / m.w; vec2 wob = (texture2D(noiseTex, w / 3.1).rg - .5) * .012 + (stone.rg - .5) * .03 * (1. - puddle);
      float graze = pow(1. - clamp(dot(normalize(vViewPosition), normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), 0., 1.), 3.);
      float k = wMirror * (puddle * mix(.10, .92, graze) + (1. - puddle) * damp * .17 * graze);
      outgoingLight = mix(outgoingLight, textureLod(mirrorTex, uv + wob, mix(3.5, .4, puddle)).rgb * .92, k); }`);
}

export function createPavementMaterial() {
  return surface('pavement', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), `
    vec2 w = vW.xz; float flatUp = smoothstep(.7, .9, normalize(vWN).y);
    vec4 big = texture2D(noiseTex, w / 31.), mid = texture2D(noiseTex, w / 7. + .3), stone = texture2D(stoneTex, w / 1.1);
    float near = exp(-length(vViewPosition) * .05), damp = smoothstep(puddleLevel.y, puddleLevel.x, wetness(w)) * flatUp;
    vec2 g = w / vec2(.9, .6); g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g), e = abs(fract(g) - .5), fw = fwidth(g) + 1e-4;
    float joint = max(smoothstep(.487 - fw.x, .490, e.x) * min(1., .02 / fw.x), smoothstep(.480 - fw.y, .485, e.y) * min(1., .03 / fw.y)) * flatUp;
    vec3 col = vec3(.170, .162, .156) * mix(1., (.72 + .5 * big.r) * (.82 + .34 * mid.g) * (.86 + .28 * hash2(id) * flatUp), wNoise);
    col *= mix(1., .82 + .36 * stone.a, wNormal * near); col *= 1. - .62 * joint; col *= 1. - .34 * damp * wRough;
    diffuseColor.rgb *= col;`, `
    { vec2 a = (stone.rg * 2. - 1.) * .4 * near * wNormal; vec3 n = normalize(vec3(a.x, 1., a.y)); normal = normalize(mix(normal, (viewMatrix * vec4(n, 0.)).xyz, flatUp)); }`, `
    roughnessFactor = mix(.92, mix(.84, .38, damp), wRough);`, `
    outgoingLight += lampLight(vW) * diffuseColor.rgb;`);
}
