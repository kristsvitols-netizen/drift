// Sunset sky in high dynamic range, made in the shader: glow, layered clouds lit from the sun's side, sun disc.
import * as THREE from 'three';
import { noiseTex } from './surfaces.js';

const UP = 12 * Math.PI / 180, SIDE = 15 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.cos(UP) * Math.cos(SIDE), Math.sin(UP), Math.cos(UP) * Math.sin(SIDE));
export const SUN_GLSL = `vec3(${SUN.toArray().map(v => v.toFixed(5)).join(', ')})`;
// Colour of the air just above the horizon. The haze uses the same function, so far things melt into the sky.
export const HORIZON = `vec3 horizon(vec3 n){ float s = max(dot(normalize(vec3(n.x, .12, n.z)), ${SUN_GLSL}), 0.);
  return mix(vec3(.36, .27, .36), vec3(1.05, .50, .25), pow(s, 3.)) + vec3(.75, .32, .10) * pow(s, 24.); }`;

export function createSky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { noiseTex: { value: noiseTex }, disc: { value: 1 }, plain: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D noiseTex; uniform float disc, plain; ${HORIZON}
      float cloud(vec2 p){ return texture2D(noiseTex, p * .11).r * .55 + texture2D(noiseTex, p * .31 + .2).g * .3 + texture2D(noiseTex, p * .9 + .6).b * .15; }
      void main(){ vec3 n = normalize(d); float y = max(n.y, 0.), s = max(dot(n, ${SUN_GLSL}), 0.);
      vec3 c = mix(horizon(n), mix(vec3(.30, .24, .42), vec3(.62, .34, .34), pow(s, 4.)), smoothstep(.0, .28, y));
      c = mix(c, vec3(.075, .13, .33), smoothstep(.16, .85, y));
      vec2 p = n.xz / (y + .16) * 2.1, q = p * vec2(.55, 1.); vec2 toSun = normalize(${SUN_GLSL}.xz) * .22;
      float k = cloud(q), a = smoothstep(.47, .68, k) * smoothstep(.02, .16, y);
      float lit = clamp((k - cloud(q + toSun)) * 5. + .5, 0., 1.);
      vec3 shade = mix(vec3(.17, .14, .24), vec3(.42, .22, .24), pow(s, 3.)), bright = mix(vec3(.80, .42, .40), vec3(2.6, 1.25, .55), pow(s, 5.));
      c = mix(c, mix(shade, bright, lit * (1. - .45 * smoothstep(.62, .85, k))), a * .88);
      c += (vec3(1.8, .85, .33) * pow(s, 90.) * .8 + vec3(30., 19., 9.) * smoothstep(.99955, .99975, s) * (1. - a * .8)) * disc;
      c = mix(c, vec3(.11, .095, .10), smoothstep(.0, -.05, n.y));
      c = mix(c, mix(vec3(.42, .62, .86), vec3(.20, .40, .75), y), plain);
      gl_FragColor = vec4(c, 1.); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  return mesh;
}
