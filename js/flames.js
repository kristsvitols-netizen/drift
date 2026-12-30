// Exhaust flames. Each pop lights a short jet at the pipe tips, blue-white at the pipe and orange at the end.
import * as THREE from 'three';

const VERTEX = `varying vec2 q; varying float along; attribute float disc; varying float flat_, face; uniform float len, heat;
  void main(){ q = uv * 2. - 1.; flat_ = disc; vec3 p = position; along = disc > .5 ? -p.z : uv.x;
  if (disc > .5) p.xy *= .6 + .5 * heat; p.z *= len;
  // Sheets fade when seen from the end, discs when seen from the side.
  vec4 eye = modelViewMatrix * vec4(p, 1.); vec3 axis = normalize(mat3(modelViewMatrix) * vec3(0., 0., 1.)); float d = abs(dot(normalize(eye.xyz), axis));
  face = disc > .5 ? smoothstep(.25, .85, d) : 1. - .8 * smoothstep(.75, 1., d); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const FRAGMENT = `varying vec2 q; varying float along, flat_, face; uniform float heat, seed, age;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
  void main(){
    float a;
    if (flat_ > .5) { float r = length(q) + (n(q * 3. + age * 9.) - .5) * .5; a = smoothstep(.95, .0, r); a *= a * mix(.9, .35, along); }
    else { float wob = (n(vec2(along * 5. - age * 14., 2.)) - .5) * .7 * along, w = mix(.34, .82, sin(min(along * 1.5, 1.) * 1.57)) * (1. - along * along * .8);
      a = smoothstep(w, w * .15, abs(q.y + wob)) * smoothstep(1., .55, along + (n(vec2(along * 7. - age * 20., q.y * 3.)) - .5) * .5) * smoothstep(0., .04, along); }
    float core = a * smoothstep(.55, 0., along) * heat;
    vec3 c = mix(vec3(4.2, .85, .08), vec3(6.5, 2.6, .5), a) * a + vec3(3., 4.6, 8.) * core * core * .9;
    gl_FragColor = vec4(min(c * .62, vec3(8.)) * heat * face, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Two crossed sheets for the side view and a stack of discs for the view from behind, 1 m long towards -z.
function jetGeometry() {
  const pos = [], uv = [], disc = [], idx = [];
  const quad = (pts, isDisc) => { const b = pos.length / 3; pts.forEach(p => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); disc.push(isDisc); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const W = 0.085;
  for (const [x, y] of [[W, 0], [0, W]]) quad([[-x, -y, 0, 0, 0], [-x, -y, -1, 1, 0], [x, y, -1, 1, 1], [x, y, 0, 0, 1]], 0);
  for (const z of [0.06, 0.25, 0.48, 0.72]) { const r = 0.05 + 0.13 * Math.sin(Math.min(1, z * 1.6) * 1.57) * (1 - z * 0.45); quad([[-r, -r, -z, 0, 0], [r, -r, -z, 1, 0], [r, r, -z, 1, 1], [-r, r, -z, 0, 1]], 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('disc', new THREE.Float32BufferAttribute(disc, 1)); g.setIndex(idx);
  return g;
}

export function createFlames(parent, pipes) {
  const geo = jetGeometry();
  const jets = pipes.map(p => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { heat: { value: 0 }, len: { value: 0.4 }, seed: { value: 0 }, age: { value: 0 } },
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.position.copy(p); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6; parent.add(mesh);
    return { mesh, u: mat.uniforms, age: 1, span: 0.1, power: 0 };
  });
  // One light that is always in the scene and is dark between pops, so no material has to be rebuilt.
  const light = new THREE.PointLight(0xff8a3c, 0, 7, 2); light.castShadow = false;
  if (pipes.length) light.position.copy(pipes[0]).add(new THREE.Vector3(0, 0.12, -0.35)); parent.add(light);
  let glow = 0;
  return {
    pop(strength) {
      const s = Math.min(1, Math.max(0, strength)); if (s < 0.12) return;
      jets.forEach(j => {
        if (jets.length > 1 && s < 0.5 && Math.random() < 0.4) return;   // small pops often light one pipe only
        j.age = 0; j.span = 0.055 + 0.07 * s + Math.random() * 0.03; j.power = (0.45 + 0.55 * s) * (0.8 + Math.random() * 0.2);
        j.u.len.value = 0.16 + 0.62 * s * (0.75 + Math.random() * 0.5); j.u.seed.value = Math.random() * 100; j.mesh.rotation.z = Math.random() * 3; j.mesh.visible = true;
      });
      glow = Math.max(glow, s);
    },
    update(dt) {
      for (const j of jets) {
        if (!j.mesh.visible) continue;
        const t = j.age / j.span; if (t >= 1) { j.mesh.visible = false; continue; }
        j.u.heat.value = j.power * (1 - t) ** 0.8; j.u.age.value = j.age; j.mesh.scale.z = 0.75 + 0.35 * t; j.age += dt;   // drawn at full heat for its first frame
      }
      light.intensity = glow * 9; glow = glow < 0.01 ? 0 : glow * Math.exp(-dt / 0.035);
    },
  };
}
