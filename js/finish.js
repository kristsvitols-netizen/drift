// The finish of the cars: flake in the paint, depth in the lamps, dirt that builds up, and brake discs that glow when they are hot.
// Each car builder hands its finished model to `finish`, so the cars of other players and of the derby get it too.
import * as THREE from 'three';
import { noiseTex } from './surfaces.js';

// night: 0 on a clear day, 1 at night. Lamps look brighter then.
export const finishUniforms = { night: { value: 0 } };

const HEAD = `
  varying vec3 vSpot, vLook; uniform sampler2D grimeTex; uniform float night, dirt, flakeAmount, heat, brakeLit; uniform vec3 dirtTint;
  float speck(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  // Where the eye meets a surface that lies \`deep\` metres behind the cover of a lamp, as (|x|, y).
  vec2 sink(float deep){ vec3 d = normalize(vLook); vec2 q = vSpot.xy + d.xy * deep / max(abs(d.z), .4); return vec2(q.x * sign(vSpot.x), q.y); }
  // Ribs in lamp glass, n to the metre. They melt into their mean before they get finer than a pixel.
  float ribs(float v, float n){ return .5 + .5 * cos(v * 6.2832 * n) * (1. - smoothstep(.2, .5, fwidth(v) * n)); }
  // The little pyramids of a reflector.
  float prisms(vec2 p, float n){ return ribs(p.x + p.y, n) * ribs(p.x - p.y, n); }
  // The bright cup behind a bulb: facets around the middle, r metres wide.
  float cup(vec2 p, float r){ float l = length(p); return (.35 + .65 * smoothstep(0., r, l)) * (.62 + .38 * mix(.5, ribs(atan(p.y, p.x) / 6.2832, 14.), smoothstep(.1, .35, l / r))); }
`;

// How much dirt lies at a point of the bodywork, from 0 to 1.
const grimeOf = (axles, wipe) => `
  float grime(vec3 p){ if (dirt < .004) return 0.;
    vec2 at = vec2(p.z + p.x * .9, p.y + p.x * .45 - p.z * .35); vec4 fine = texture2D(grimeTex, at * .9), big = texture2D(grimeTex, at * .21 + .37);
    float low = smoothstep(1.05, .18, p.y), back = smoothstep(-1.35, -2.1, p.z), side = smoothstep(.45, .75, abs(p.x)), fan = 0.;
    // Wheels throw it up behind them.
    vec2 f = p.zy - vec2(${(axles[0] - .52).toFixed(3)}, .30), r = p.zy - vec2(${(axles[1] - .50).toFixed(3)}, .32); fan = side * (exp(-dot(f * vec2(1.5, 2.4), f * vec2(1.5, 2.4)) * 1.3) + exp(-dot(r * vec2(1.7, 2.), r * vec2(1.7, 2.)) * 1.3));
    float amount = .16 + .50 * low * low + .24 * low + .34 * back * smoothstep(1.5, .5, p.y) + .42 * fan + .42 * (fine.g * .6 + fine.a * .4 - .5) + .50 * (big.r - .5);
    ${wipe ? `// The wipers keep two fans of the windscreen clean.
    float wz = ${wipe.up ? `p.y - ${wipe.at.toFixed(3)}` : `(${wipe.at.toFixed(3)} - p.z) * ${wipe.stretch.toFixed(2)}`}, w = 9.; ${wipe.x.map(x => `{ float l = length(vec2(p.x - ${x.toFixed(3)}, wz)); w = min(w, max(l - ${wipe.reach.toFixed(3)}, .07 - l)); }`).join(' ')}
    if (GLASSY == 1 && p.z > ${wipe.from.toFixed(2)}) return smoothstep(-.006, .012, w) * smoothstep(1.1 - dirt * .7, 1.9 - dirt * .7, amount + .75) * .55;` : ''}
    return smoothstep(1.08 - dirt * .66, 1.61 - dirt * .66, amount) * (.45 + .43 * dirt); }`;

const VERTEX = [['#include <common>', '#include <common>\nvarying vec3 vSpot, vLook;'], ['#include <begin_vertex>', `#include <begin_vertex>
  vSpot = SPOT; vLook = vSpot - transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);`]];

// kind: 'shell' (painted body with everything drawn on it), 'glass', 'body' (any other part of the body), 'wheel', 'disc'.
function dress(m, kind, U, o) {
  const before = m.onBeforeCompile, flake = (kind === 'shell' ? o.flake : m.userData.flake) ? 1 : 0, brake = m.userData.brake ? 1 : 0, key = `${m.customProgramCacheKey()}|finish-${o.id}-${kind}${flake}${brake}`, shell = kind === 'shell' || kind === 'lining' || o.shellGlass?.has(m);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, { grimeTex: { value: noiseTex }, night: finishUniforms.night, dirt: U.dirt, dirtTint: U.tint, flakeAmount: { value: kind === 'shell' ? o.flake ?? 0 : m.userData.flake ?? 0 }, heat: m.userData.heat ?? { value: 0 }, brakeLit: U.glow });
    for (const [a, b] of VERTEX) s.vertexShader = s.vertexShader.replace(a, b.replace('SPOT', shell ? 'rest' : 'position'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define GLASSY ${kind === 'glass' ? 1 : 0}\n${HEAD}${kind === 'wheel' || kind === 'disc' || kind === 'lining' ? '' : grimeOf(o.axles, o.wipe)}`)
      .replace('#include <lights_physical_fragment>', `float soil = 0.; float sparkle = 0.;
      ${kind === 'wheel' ? `{ float n = texture2D(grimeTex, vec2(atan(vSpot.z, vSpot.y) * .32, vSpot.x * 1.4)).g, r = length(vSpot.yz); soil = clamp(dirt * 1.25 - .35 + n * .55, 0., .85) * smoothstep(0., .25, dirt);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .015, .013), .30 * smoothstep(.215, .10, r) * step(abs(vSpot.x), .2));            // brake dust
          float glowing = smoothstep(.25, 1., heat); totalEmissiveRadiance += vec3(1., .16, .02) * glowing * .55 * smoothstep(.215, .15, r) * smoothstep(.05, .0, abs(vSpot.x)) * (diffuseColor.rgb + .05); }`
      : kind === 'disc' ? `{ float r = length(vSpot.yz), a = atan(vSpot.z, vSpot.y), f = fwidth(r) + 1e-5;
          float turn = a + (r - .1) * 5., hole = 0.; for (float i = 0.; i < 3.; i++) { float k = (turn + i * .13) * 18. / 6.2832, at = (fract(k) - .5) * 6.2832 / 18. * r; hole = max(hole, 1. - smoothstep(.0038 - f, .0038 + f, length(vec2(at, r - .105 - i * .017)))); }
          float track = smoothstep(.088, .094, r); diffuseColor.rgb = mix(vec3(.045), vec3(.44, .43, .42) * (.86 + .14 * ribs(r, 420.)), track) * (1. - .9 * hole * track); totalEmissiveRadiance += diffuseColor.rgb * .05 * (1. - .7 * night); roughnessFactor = mix(.8, .30, track); metalnessFactor = track * .55;
          // Steel shows a dull red first, then orange, and the middle of the swept ring is hottest.
          float h = heat * mix(.55, 1., exp(-pow((r - .128) / .024, 2.))) * track * (1. - .55 * hole), red = smoothstep(.20, .62, h), hot = smoothstep(.55, 1.05, h);
          totalEmissiveRadiance += (vec3(1., .055, .006) * red * 1.5 + vec3(1., .30, .035) * hot * 4.2) * (.8 + .5 * night); soil = dirt * .25; }`
      : kind === 'lining' ? '' : 'soil = grime(vSpot);'}
      ${kind === 'body' ? 'if (abs(vSpot.x) < .74 && vSpot.y > .33 && vSpot.z > -1.75 && vSpot.z < .98) soil = 0.;       // not in the cabin' : ''}
      ${flake ? `{ // Flakes: tiny mirrors under the lacquer, each lying a little differently. Far away they are drawn larger and weaker, never finer than a pixel.
        float px = max(length(fwidth(vSpot)) * .8, .0008), lv = log2(px / .0008), lo = floor(lv), mixed = lv - lo; vec3 J = vec3(0.); float shine = 0.;
        for (float i = 0.; i < 2.; i++) { vec3 c = floor(vSpot / (.0008 * exp2(lo + i))) + 40.; float w = i < .5 ? 1. - mixed : mixed; vec3 j = vec3(speck(c), speck(c + 7.7), speck(c + 19.3)) - .5; J += j * w; shine += step(.90, speck(c + 31.)) * w; }
        float bare = ${kind === 'shell' ? `clamp(1. - ${o.bare}, 0., 1.) * (1. - gap)` : '1.'}, far = 1. / (1. + px * 150.), k = flakeAmount * bare * (1. - soil) * far, nv = abs(dot(normal, normalize(vViewPosition)));
        // The colour turns with the angle: light and clear from the front, deep towards the edges.
        diffuseColor.rgb *= mix(1., mix(.50, 1.22, smoothstep(.05, .85, nv)), flakeAmount * bare); normal = normalize(normal + k * .15 * J); roughnessFactor = mix(roughnessFactor, .20, k * shine * .7); sparkle = k * shine; }` : ''}
      ${brake ? 'totalEmissiveRadiance *= .15 + .35 * night + 7. * brakeLit;' : ''}
      { float n = texture2D(grimeTex, vSpot.zy * 2.3 + vSpot.x).a; diffuseColor.rgb = mix(diffuseColor.rgb, dirtTint * (.72 + .55 * n), soil); roughnessFactor = mix(roughnessFactor, .93, soil); metalnessFactor *= 1. - soil; totalEmissiveRadiance *= 1. - .6 * soil * ${kind === 'disc' ? '0.' : '1.'}; }
      ${kind === 'glass' ? 'diffuseColor.a = max(diffuseColor.a, soil * .9);' : ''}
      #include <lights_physical_fragment>
      material.specularColor *= 1. + .8 * sparkle;
      #ifdef USE_CLEARCOAT
      material.clearcoat *= 1. - soil;
      #endif`);
    // The body glass sets its own see-through strength later on; dirt has to win there too.
    if (kind === 'glass' && shell) s.fragmentShader = s.fragmentShader.replace('outgoingLight /= diffuseColor.a;', 'diffuseColor.a = max(diffuseColor.a, soil * .92); outgoingLight /= mix(diffuseColor.a, 1., soil);');
  };
}

// `model` is what a car builder returns.
// o: { id, axles: [front z, rear z], flake: 0..1, bare: which parts of the shell are not painted (shader), wipe, disc: radius of the brake discs or 0, drums }
export function finish(model, o) {
  const U = { dirt: { value: 0 }, tint: { value: new THREE.Vector3(.12, .10, .08) }, glow: model.glow }, heat = [{ value: 0 }, { value: 0 }], done = new Set(); o.shellGlass = new Set();
  const inside = new Set(); model.helm.parent?.traverse(m => { if (m.parent === model.helm || m === model.helm) inside.add(m); });
  model.body.traverse(q => {
    const m = q.material; if (!q.isMesh || !m.isMeshStandardMaterial || inside.has(q) || done.has(m)) return; done.add(m); const shell = !!q.geometry.attributes.rest;
    if (shell && m.transparent) o.shellGlass.add(m);
    dress(m, shell ? m.side === THREE.BackSide ? 'lining' : m.transparent ? 'glass' : 'shell' : m.isMeshPhysicalMaterial && m.transparent ? 'glass' : 'body', U, o);
  });
  // Wheels turn, so their dirt lies evenly round them. They get materials of their own, one set for each axle because of the heat.
  const own = [new Map(), new Map()];
  model.wheels.forEach((w, i) => {
    const axle = i >> 1, twin = (m, kind) => { const set = own[axle]; if (!set.has(m)) { const c = m.clone(); c.userData.heat = heat[axle]; dress(c, kind, U, o); set.set(m, c); } return set.get(m); };
    w.pivot.traverse(q => { if (q.isMesh && q.material.isMeshStandardMaterial) q.material = twin(q.material, 'wheel'); });
    if (o.disc) { const m = new THREE.Mesh(finish.disc ??= new THREE.CylinderGeometry(1, 1, 1, 56).rotateZ(Math.PI / 2), twin(finish.steel ??= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, metalness: 1 }), 'disc')); const g = m.geometry = m.geometry.clone().scale(.027, o.disc + .002, o.disc + .002); g.computeBoundingSphere(); m.receiveShadow = true; m.userData.inner = true; w.spin.add(m); }
  });
  const want = new THREE.Vector3();
  model.finish = {
    get dirt() { return U.dirt.value; }, get heat() { return [heat[0].value, heat[1].value]; },
    // brake and hand from 0 to 1, speed in m/s; `soil` is how fast it gets dirty (1 fills the car in a second) and `tint` the colour of that dirt.
    update(dt, { brake = 0, hand = 0, speed = 0, soil = 0, tint = null }) {
      const work = speed / 28 * dt; [brake * .62, brake * .30 + hand * .60].forEach((w, i) => { const h = heat[i]; h.value = Math.min(1.1, h.value + w * work * (1.25 - h.value * .7)) * Math.exp(-(.055 + .0028 * speed) * dt); });
      if (soil > 0) { const add = Math.min(1 - U.dirt.value, soil * dt); if (tint && (add > 0 || U.dirt.value >= 1)) U.tint.value.lerp(want.fromArray(tint), Math.min(1, soil * dt * 1.6 / (U.dirt.value + .05))); U.dirt.value = Math.min(1, U.dirt.value + add); }
    },
    wash() { U.dirt.value = 0; }, cool() { heat[0].value = heat[1].value = 0; },
  };
  return model;
}
// Colours of dirt: film from wet streets, earth, gravel dust, snow.
export const SOIL = { road: [.105, .092, .078], earth: [.150, .092, .048], dust: [.30, .235, .160], snow: [.70, .77, .86] };
