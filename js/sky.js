// The sky and the light of each map, in high dynamic range, made in the shader: glow, clouds lit from the sun's side, sun or moon, stars, northern lights.
import * as THREE from 'three';
import { noiseTex } from './surfaces.js';

// ---------- One light for every material ----------
// The light changes from map to map, so its direction and colours are uniforms that every material gets, whatever else it does when it compiles.
export const SUN = new THREE.Vector3();
const vecs = n => Array.from({ length: n }, () => new THREE.Vector3());
export const skyUniforms = { skySun: { value: SUN }, skyWarm: { value: new THREE.Vector3(1, 1, 1) }, skyDim: { value: new THREE.Vector3(1, 1, 1) }, skyFog: { value: vecs(3) }, skyC: { value: vecs(10) }, skyMore: { value: new THREE.Vector4() }, skyTime: { value: 0 }, skyNight: { value: 0 } };
const DECLARED = 'uniform vec3 skySun, skyWarm, skyDim, skyFog[3], skyC[10]; uniform vec4 skyMore; uniform float skyTime, skyNight;\n', plainCompile = THREE.Material.prototype.onBeforeCompile, own = new WeakMap(), wrapped = new WeakMap();
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true, set(f) { own.set(this, f); wrapped.delete(this); },
  get() {
    let w = wrapped.get(this); if (w) return w; const f = own.get(this) ?? plainCompile;
    w = (s, r) => { f.call(this, s, r); if (s.fragmentShader.startsWith(DECLARED)) return; Object.assign(s.uniforms, skyUniforms); s.vertexShader = DECLARED + s.vertexShader; s.fragmentShader = DECLARED + s.fragmentShader; };
    w.toString = () => f.toString(); wrapped.set(this, w); return w;      // three.js tells programs apart by this text
  },
});
// For shaders: the direction to the sun, its light compared with the sunset's, and how light the shade is compared with the sunset's.
export const SUN_GLSL = 'skySun', WARM = 'skyWarm', DIM = 'skyDim';
// Colour of the air just above the horizon. The haze uses the same function, so far things melt into the sky.
export const HORIZON = `vec3 horizon(vec3 n){ float s = max(dot(normalize(vec3(n.x, .12, n.z)), normalize(vec3(skySun.x, min(skySun.y, .3), skySun.z))), 0.);
  return mix(skyFog[0], skyFog[1], pow(s, 3.)) + skyFog[2] * pow(s, 24.); }`;

// ---------- The light of each map ----------
// fog: air away from the sun, towards it, glow around it. sky: low, low at the sun, top; clouds: shade, shade at the sun, bright, bright at the sun; halo, disc, ground. more: cloud cover, stars, northern lights, cloud strength.
const SUNSET = { up: 12, side: 15, sun: 0xff9a55, power: 4.6, warm: [1, 1, 1], dim: [1, 1, 1], hemi: [0x8c93d8, 0x4d3b3a, .55], env: .95, haze: .0017, shafts: 1, expose: 1, shadows: [-.006, .003, .020], lights: [1.045, 1, .93], beams: 1, lamps: 1,
  fog: [[.36, .27, .36], [1.05, .50, .25], [.75, .32, .10]], sky: [[.30, .24, .42], [.62, .34, .34], [.075, .13, .33], [.17, .14, .24], [.42, .22, .24], [.80, .42, .40], [2.6, 1.25, .55], [1.44, .68, .26], [30, 19, 9], [.11, .095, .10]], more: [.47, 0, 0, .88] };
export const MOODS = {
  sunset: SUNSET,
  // A clear day with white clouds.
  day: { ...SUNSET, up: 36, side: 32, sun: 0xfff1dc, power: 4.4, warm: [.42, .80, 1.5], dim: [1.5, 1.75, 1.75], hemi: [0xa9c6f2, 0x6b6550, .85], env: 1, haze: .0011, shafts: .22, expose: 1.12, shadows: [-.004, .001, .010], lights: [1.015, 1, .975], beams: .12, lamps: 0,
    fog: [[.60, .74, .92], [.92, .92, .90], [.18, .16, .10]], sky: [[.36, .56, .90], [.60, .74, .94], [.065, .17, .50], [.50, .56, .68], [.62, .64, .70], [1.25, 1.27, 1.32], [1.75, 1.66, 1.5], [.55, .50, .40], [40, 37, 32], [.20, .21, .18]], more: [.50, 0, 0, .92] },
  // A cold, clear winter morning.
  frost: { ...SUNSET, up: 17, side: 24, sun: 0xffd9a8, power: 4.3, warm: [.72, 1.05, 1.5], dim: [1.12, 1.35, 1.35], hemi: [0x9dbdf5, 0x7f8ba6, .70], env: .95, haze: .0022, shafts: .6, expose: .95, shadows: [-.006, .002, .016], lights: [1.02, 1, .975], beams: .35, lamps: .5,
    fog: [[.44, .58, .80], [1.0, .82, .66], [.50, .30, .14]], sky: [[.30, .47, .80], [.70, .66, .72], [.055, .14, .42], [.42, .48, .62], [.62, .55, .58], [1.05, 1.0, 1.05], [2.1, 1.65, 1.2], [1.1, .80, .48], [34, 27, 18], [.30, .34, .42]], more: [.56, 0, 0, .75] },
  // Night on the ice: moon, stars and northern lights.
  night: { ...SUNSET, up: 27, side: 20, sun: 0xa9c4ff, power: 1.15, warm: [.10, .26, .95], dim: [.34, .48, .72], hemi: [0x5f8fe0, 0x33456e, .42], env: 1.1, haze: .0016, shafts: .5, expose: 1.45, shadows: [-.004, .004, .016], lights: [.97, 1, 1.04], beams: 1.7, lamps: 1.6,
    fog: [[.045, .085, .150], [.085, .130, .220], [.05, .07, .11]], sky: [[.030, .062, .130], [.055, .095, .180], [.006, .014, .045], [.018, .030, .060], [.040, .060, .100], [.060, .085, .140], [.20, .26, .38], [.12, .16, .24], [5, 5.6, 6.6], [.04, .055, .085]], more: [.58, 1, 1, .7] },
  // Mist over the hills just after sunrise.
  mist: { ...SUNSET, up: 15, side: 28, sun: 0xffe0b4, power: 3.1, warm: [.62, .98, 1.7], dim: [1.25, 1.4, 1.25], hemi: [0xb9c9d8, 0x59604a, .85], env: .95, haze: .0052, shafts: 1.25, expose: 1.02, shadows: [-.004, .004, .010], lights: [1.02, 1.005, .96], beams: .8, lamps: .8,
    fog: [[.44, .52, .56], [1.02, .88, .66], [.60, .42, .20]], sky: [[.40, .48, .56], [.88, .78, .64], [.17, .27, .40], [.38, .43, .48], [.60, .56, .50], [.80, .82, .82], [1.7, 1.45, 1.1], [1.3, 1.0, .6], [20, 17, 12], [.20, .22, .18]], more: [.44, 0, 0, .8] },
};
MOODS.dusk = { ...SUNSET, up: 9, side: 40, sun: 0xff8a6a, power: 3, warm: [.60, .56, .85], dim: [.85, .98, 1.3], hemi: [0x8f9ff0, 0x5a5068, 1], env: 1.15, haze: .0017, shafts: .7, expose: 1.4, shadows: [-.004, .001, .020], lights: [1.02, 1, .98], beams: 1.4, lamps: 1.5,
  fog: [[.17, .19, .36], [.72, .34, .34], [.50, .20, .10]], sky: [[.16, .19, .42], [.50, .27, .42], [.030, .060, .20], [.10, .10, .21], [.30, .15, .24], [.42, .27, .42], [1.5, .62, .48], [.90, .38, .22], [16, 8, 4.5], [.075, .075, .10]], more: [.50, .55, 0, .85] };
// A clear blue evening for the start screen.
MOODS.home = { ...MOODS.night, up: 34, side: 112, sun: 0xb9cdf5, power: 1.5, hemi: [0x6f93c8, 0x4a4038, .5], env: 1.25, haze: .0018, shafts: 0, expose: 1.3, beams: .35, lamps: 1.25,
  fog: [[.115, .165, .225], [.15, .20, .26], [.02, .03, .04]], sky: [[.095, .145, .205], [.12, .17, .23], [.022, .040, .072], [.05, .075, .11], [.07, .10, .14], [.10, .135, .18], [.18, .22, .28], [.10, .13, .18], [4, 4.5, 5], [.05, .06, .08]], more: [.60, .55, 0, .6] };
// A clear night over a road: a high moon, bright enough to see where the track goes, and no northern lights.
MOODS.dark = { ...MOODS.night, up: 38, side: 24, sun: 0xb4c8f5, power: 1.25, hemi: [0x6a86c4, 0x2c3040, .5], env: 1.15, haze: .0015, shafts: .35, expose: 1.4, beams: 1.7, lamps: 1.6,
  fog: [[.060, .078, .125], [.085, .105, .160], [.04, .05, .08]], sky: [[.036, .054, .105], [.055, .078, .140], [.007, .012, .036], [.024, .030, .052], [.045, .056, .086], [.060, .076, .118], [.20, .24, .34], [.11, .14, .21], [5, 5.5, 6.4], [.030, .036, .050]], more: [.54, .9, 0, .7] };
// The same over a town, with the glow of its lamps in the haze.
MOODS.town = { ...MOODS.dark, hemi: [0x7484b8, 0x4a3c34, .6], lamps: 1.15,
  fog: [[.105, .092, .110], [.125, .112, .135], [.04, .04, .05]], sky: [[.055, .058, .092], [.070, .074, .112], [.008, .012, .034], [.042, .038, .050], [.058, .054, .072], [.082, .078, .102], [.20, .22, .30], [.10, .12, .18], [5, 5.5, 6.4], [.040, .038, .046]] };

// ---------- The time of day ----------
export const TIMES = ['day', 'evening', 'night'];
const LIGHT = { city: ['day', 'sunset', 'town'], riga: ['day', 'sunset', 'town'], forest: ['frost', 'dusk', 'night'], lake: ['frost', 'dusk', 'night'], cauldron: ['mist', 'sunset', 'dark'], jumps: ['day', 'dusk', 'dark'], derby: ['day', 'dusk', 'dark'] };
export const moodOf = (map, time) => (LIGHT[map] ?? ['day', 'sunset', 'dark'])[Math.max(0, TIMES.indexOf(time))];
// One of the three at random, but never the same twice in a row.
export function otherTime(last) { const l = TIMES.filter(t => t !== last); return l[Math.floor(Math.random() * l.length)]; }
export function setMood(name) {
  const m = MOODS[name] ?? SUNSET, a = m.up * Math.PI / 180, b = m.side * Math.PI / 180; SUN.set(Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b));
  skyUniforms.skyWarm.value.fromArray(m.warm); skyUniforms.skyDim.value.fromArray(m.dim); m.fog.forEach((c, i) => skyUniforms.skyFog.value[i].fromArray(c)); m.sky.forEach((c, i) => skyUniforms.skyC.value[i].fromArray(c)); skyUniforms.skyMore.value.fromArray(m.more); skyUniforms.skyNight.value = Math.min(1, m.beams / 1.7); return m;
}
setMood('sunset');

export function createSky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { noiseTex: { value: noiseTex }, disc: { value: 1 }, plain: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D noiseTex; uniform float disc, plain; ${HORIZON}
      float cloud(vec2 p){ return texture2D(noiseTex, p * .11).r * .55 + texture2D(noiseTex, p * .31 + .2).g * .3 + texture2D(noiseTex, p * .9 + .6).b * .15; }
      float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main(){ vec3 n = normalize(d); float y = max(n.y, 0.), s = max(dot(n, skySun), 0.);
      vec3 c = mix(horizon(n), mix(skyC[0], skyC[1], pow(s, 4.)), smoothstep(.0, .28, y));
      c = mix(c, skyC[2], smoothstep(.16, .85, y));
      vec2 p = n.xz / (y + .16) * 2.1 + skyTime * .004, q = p * vec2(.55, 1.); vec2 toSun = normalize(skySun.xz) * .22;
      float k = cloud(q), a = smoothstep(skyMore.x, skyMore.x + .21, k) * smoothstep(.02, .16, y);
      if (skyMore.y > 0.) {   // stars: one in some of the cells of a grid around the eye
        vec3 g = n * 170., id = floor(g), o = fract(g) - .5; float r = h3(id), bright = pow(fract(r * 57.), 6.); vec3 at = vec3(h3(id + 3.), h3(id + 7.), h3(id + 13.)) * .5 - .25;
        c += skyMore.y * disc * step(.88, r) * (.10 + 1.3 * bright) * smoothstep(.20, .02, length(o - at)) * smoothstep(.03, .22, y) * mix(vec3(1., .86, .7), vec3(.75, .87, 1.), fract(r * 91.)); }
      if (skyMore.z > 0.) {   // northern lights: folded curtains with fine rays, green below and violet above
        vec2 e = n.xz / (y + .22); vec3 au = vec3(0.);
        for (float i = 0.; i < 3.; i++) { float w = texture2D(noiseTex, e * .055 + vec2(skyTime * .0016, i * .37)).r, line = e.x * .42 - e.y * .30 + i * .9 + (w - .5) * 3.4, f = abs(fract(line * .42) - .5) * 2., ray = texture2D(noiseTex, vec2(line * .02 + e.x * .23 + skyTime * .002, e.y * .017 + i * .3)).b;
          float curtain = pow(1. - f, 5.) * (.35 + 1.1 * ray) * smoothstep(.35, .62, texture2D(noiseTex, e * .031 + i * .21 + skyTime * .0008).g); au += curtain * mix(vec3(.05, .95, .42), vec3(.42, .16, .80), smoothstep(.25, .75, y + .25 * ray)) * (1. - .22 * i); }
        c += au * skyMore.z * .62 * smoothstep(.03, .22, y) * (1. - .55 * smoothstep(.6, 1., y)); }
      float lit = clamp((k - cloud(q + toSun)) * 5. + .5, 0., 1.);
      vec3 shade = mix(skyC[3], skyC[4], pow(s, 3.)), bright = mix(skyC[5], skyC[6], pow(s, 5.));
      c = mix(c, mix(shade, bright, lit * (1. - .45 * smoothstep(.62, .85, k))), a * skyMore.w);
      c += (skyC[7] * pow(s, 90.) + skyC[8] * smoothstep(.99955, .99975, s) * (1. - a * .8)) * disc;
      c = mix(c, skyC[9], smoothstep(.0, -.05, n.y));
      c = mix(c, mix(vec3(.42, .62, .86), vec3(.20, .40, .75), y), plain);
      gl_FragColor = vec4(c, 1.); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  return mesh;
}
