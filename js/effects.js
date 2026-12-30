// Tyre smoke, puddle spray, grit and skid marks.
import * as THREE from 'three';
import { noiseTex } from './surfaces.js';
import { SUN_GLSL, WARM, DIM } from './sky.js';

// Switches shared with graphics.js: particles on or off, and light shining through the smoke.
export const particleUniforms = { show: { value: 1 }, through: { value: 1 }, noiseTex: { value: noiseTex } };
const SMOKE = 0, SPRAY = 1, GRIT = 2, SNOW = 3, DUST = 4;

export function createSmoke(scene, max = 1400) {
  const pos = new Float32Array(max * 3), look = new Float32Array(max * 4), vel = new Float32Array(max * 3);
  const life = new Float32Array(max), span = new Float32Array(max).fill(1), thick = new Float32Array(max), floor = new Float32Array(max), kind = new Uint8Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('look', new THREE.BufferAttribute(look, 4));          // size, opacity, seed, kind
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { scale: { value: 800 }, ...particleUniforms },
    vertexShader: `attribute vec4 look; uniform float scale, show; varying vec4 v; varying vec3 ray;
      void main(){ v = look; vec4 p = modelViewMatrix * vec4(position, 1.); ray = normalize((modelMatrix * vec4(position, 1.)).xyz - cameraPosition);
      gl_Position = projectionMatrix * p; gl_PointSize = look.y * show > 0. ? min(look.x * scale / -p.z, 900.) : 0.;
      if (look.w < .5 || look.w > 2.5) v.y *= smoothstep(.6, 3., -p.z); if (look.y * show <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform sampler2D noiseTex; uniform float through; varying vec4 v; varying vec3 ray;
      void main(){ vec2 q = gl_PointCoord - .5; q.y = -q.y; float r = length(q) * 2.; if (r > 1.) discard;
      vec3 sunV = normalize((viewMatrix * vec4(${SUN_GLSL}, 0.)).xyz); float look2sun = max(dot(ray, ${SUN_GLSL}), 0.);
      if (v.w > 1.5 && v.w < 2.5) { gl_FragColor = vec4(vec3(.05, .045, .045) * ${DIM}, v.y); return; }
      if (v.w > .5 && v.w < 2.5) { float a = v.y * (1. - r * r); gl_FragColor = vec4(vec3(.34, .33, .40) * ${DIM} + vec3(1.6, .85, .42) * ${WARM} * pow(look2sun, 3.) * through, a); return; }
      float an = v.z * 6.283 + v.z * 3. * v.x, cs = cos(an), sn = sin(an); vec2 t = mat2(cs, -sn, sn, cs) * q;
      float n = texture2D(noiseTex, t * .42 + v.z).r * .6 + texture2D(noiseTex, t * 1.1 + v.z * 1.7).g * .4;
      float body = smoothstep(1., .15, r + (n - .5) * 1.1), a = v.y * body;
      vec3 nrm = normalize(vec3(q * 2. + (n - .5) * .9, .65)); float lit = clamp(dot(nrm, sunV) * .5 + .5, 0., 1.);
      vec3 c = vec3(.30, .27, .33) * ${DIM} * (.75 + .5 * n) + vec3(.30, .18, .13) * ${WARM} * lit;
      if (v.w > 3.5) c = vec3(.26, .20, .14) * ${DIM} * (.7 + .5 * n) + vec3(.34, .23, .13) * ${WARM} * lit; else if (v.w > 2.5) c = vec3(.42, .47, .58) * ${DIM} * (.7 + .5 * n) + vec3(.62, .40, .26) * ${WARM} * lit;
      float thin = 1. - body * .75; c += vec3(1.9, .92, .40) * ${WARM} * through * (pow(look2sun, 5.) * (.6 + thin) + .30 * lit * lit);
      gl_FragColor = vec4(c, a); }`,
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
  // Point sizes follow whatever picture is being drawn (screen, mirror, reduced quality).
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer, _s, cam) => {
    const t = renderer.getRenderTarget(), h = t ? t.height : renderer.getDrawingBufferSize(size).y;
    mat.uniforms.scale.value = h * cam.projectionMatrix.elements[5] / 2; mat.uniformsNeedUpdate = true;
  };
  let next = 0;
  function add(k, x, y, z, vx, vy, vz, seconds, strength) {
    const i = next; next = (next + 1) % max;
    pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = span[i] = seconds; thick[i] = strength; kind[i] = k; floor[i] = k === GRIT ? Math.max(0, y - .06) : 0; look.set([0, 0, Math.random(), k], i * 4);
  }
  const j = s => (Math.random() - 0.5) * s;
  return {
    points,
    resize() { /* sizes are read from the picture being drawn */ },
    puff(x, y, z, vx, vz, strength) { add(SMOKE, x, y, z, vx + j(1.4), 0.5 + Math.random() * 0.9, vz + j(1.4), 1.3 + Math.random() * 1.6, strength); },
    // Loose snow thrown up by the tyres: rises fast, then hangs and settles.
    powder(x, y, z, vx, vy, vz, strength) { add(SNOW, x, y, z, vx + j(1.8), vy * (.5 + Math.random()), vz + j(1.8), 0.7 + Math.random() * 1.3, strength); },
    // Dry earth from grass and gravel.
    dust(x, y, z, vx, vy, vz, strength) { add(DUST, x, y, z, vx + j(1.6), vy * (.5 + Math.random()), vz + j(1.6), 0.9 + Math.random() * 1.5, strength); },
    // Water thrown up by a wheel in a puddle, and small stones scraped loose by a sliding tyre.
    spray(x, y, z, vx, vz, strength) { add(SPRAY, x, y, z, vx + j(2.6), 1.6 + Math.random() * 2.8, vz + j(2.6), 0.45 + Math.random() * 0.45, strength); },
    grit(x, y, z, vx, vz) { add(GRIT, x, y, z, vx + j(3), 0.8 + Math.random() * 2.2, vz + j(3), 0.5 + Math.random() * 0.5, 0.9); },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { look[i * 4 + 1] = 0; continue; }
        life[i] -= dt;
        const k = kind[i], age = 1 - Math.max(0, life[i]) / span[i], slow = Math.exp(-(k === SMOKE ? 1.7 : k >= SNOW ? 1.9 : 0.8) * dt);
        vel[i * 3] *= slow; vel[i * 3 + 2] *= slow; if (k >= SNOW) vel[i * 3 + 1] = vel[i * 3 + 1] * slow - 1.5 * dt; else if (k !== SMOKE) vel[i * 3 + 1] -= 9.8 * dt;
        for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt;
        if ((k === SPRAY || k === GRIT) && pos[i * 3 + 1] < floor[i] + 0.02) { pos[i * 3 + 1] = floor[i] + 0.02; vel[i * 3 + 1] *= -0.3; if (k === SPRAY) life[i] = 0; }
        look[i * 4] = k === SMOKE ? 0.6 + age * 3.6 : k >= SNOW ? 0.35 + age * 2.7 : k === SPRAY ? 0.05 + age * 0.22 : 0.028;
        look[i * 4 + 1] = k === GRIT ? thick[i] : thick[i] * Math.min(1, age * 9) * (1 - age) ** 1.4;
      }
      g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true;
    },
  };
}

export function createSkids(scene, max = 5000) {
  const pos = new Float32Array(max * 12), col = new Float32Array(max * 16), index = new Uint32Array(max * 6);
  for (let i = 0; i < max; i++) index.set([0, 1, 2, 2, 1, 3].map(k => i * 4 + k), i * 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    color: 0x0a0a0c, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.ground = true; scene.add(mesh);
  const last = [null, null, null, null];
  let n = 0;
  return {
    tint(hex) { mesh.material.color.set(hex); },
    mark(w, x, z, strength, y = 0) {
      const p = last[w];
      if (strength < 0.04) { last[w] = null; return; }
      if (!p) { last[w] = { x, y, z, strength, l: null }; return; }
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.22) return;
      if (d > 4) { last[w] = null; return; }
      const nx = -dz / d * 0.1, nz = dx / d * 0.1;
      const a = p.l ?? [p.x + nx, p.z + nz, p.x - nx, p.z - nz], b = [x + nx, z + nz, x - nx, z - nz];
      const ya = p.y + .012, yb = y + .012; pos.set([a[0], ya, a[1], a[2], ya, a[3], b[0], yb, b[1], b[2], yb, b[3]], n * 12);
      for (let k = 0; k < 4; k++) col.set([1, 1, 1, k < 2 ? p.strength : strength], n * 16 + k * 4);
      const P = g.attributes.position, C = g.attributes.color;
      P.addUpdateRange(n * 12, 12); C.addUpdateRange(n * 16, 16); P.needsUpdate = C.needsUpdate = true;
      last[w] = { x, y, z, strength, l: b }; n = (n + 1) % max;
    },
    flushed() { g.attributes.position.clearUpdateRanges(); g.attributes.color.clearUpdateRanges(); },
    clear() { col.fill(0); g.attributes.color.clearUpdateRanges(); g.attributes.color.needsUpdate = true; last.fill(null); },
  };
}
