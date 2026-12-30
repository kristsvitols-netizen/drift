// Light, haze, puddle mirror and the passes that run after the 3D picture.
// Twelve techniques, each with a live switch in `words`.
import * as THREE from 'three';
import { surfaceUniforms as S, noiseTex } from './surfaces.js';
import { SUN, SUN_GLSL, HORIZON, skyUniforms, setMood } from './sky.js';
import { particleUniforms } from './effects.js';
import { finishUniforms } from './finish.js';

// Haze takes the colour of the sky behind it. Patched here, before any material is compiled.
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogView;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogView = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; varying vec3 vFogView; ${HORIZON}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  { vec3 fd = (vec4(vFogView, 0.) * viewMatrix).xyz; float fl = length(vFogView), ff = 1. - exp(-fogDensity * fl);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, horizon(fd / fl) * .85, ff); }
#endif`;

const VERT = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = `precision highp float; varying vec2 uv0;
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  vec3 unproject(vec2 uv, float z, mat4 inv){ vec4 p = inv * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; }`;
const pass = (uniforms, code) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: COMMON + code, depthTest: false, depthWrite: false, toneMapped: false });
const u = value => ({ value });

export function createGraphics(renderer, scene, camera, { sky, lamps = [] }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.setPixelRatio(1);
  if (!sky.parent) scene.add(sky);

  // ---------- Lights ----------
  const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
  sun.castShadow = true; sun.shadow.mapSize.set(3072, 1536); sun.shadow.radius = 2; sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 46, bottom: -26, near: 1, far: 520 });
  scene.add(sun, sun.target, hemi);
  const heads = [-1, 1].map(() => { const l = new THREE.SpotLight(0xfff0d8, 0, 70, 0.46, 0.75, 1.7); scene.add(l, l.target); return l; });
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = sky.clone(); envSky.material = sky.material.clone(); envSky.material.uniforms.noiseTex.value = noiseTex; envScene.add(envSky);
  const bake = plain => { envSky.material.uniforms.disc.value = 0.1; envSky.material.uniforms.plain.value = plain; return pmrem.fromScene(envScene, 0, 0.1, 10).texture; };
  let light = setMood('sunset'), skyOn = true, mood = ''; const envs = new Map([['plain', bake(1)]]);      // the light each sky throws on things, made when first needed
  scene.fog = new THREE.FogExp2(0xffffff, 0.0024);
  const sunDir = new THREE.Vector3(), sunColor = new THREE.Color();
  function setSky(on) {
    skyOn = on; const L = light;
    sky.material.uniforms.plain.value = on ? 0 : 1; scene.environment = envs.get(on ? mood : 'plain'); scene.environmentIntensity = on ? L.env : 0.6;
    scene.fog.density = on ? L.haze : 0;
    sunDir.copy(on ? SUN : new THREE.Vector3(0.25, 1, 0.2).normalize()); sun.color.set(on ? L.sun : 0xffffff); sun.intensity = on ? L.power : 2; sunColor.copy(sun.color).multiplyScalar(L.power / 4.6 * L.shafts);
    hemi.color.set(on ? L.hemi[0] : 0xffffff); hemi.groundColor.set(on ? L.hemi[1] : 0x888888); hemi.intensity = on ? L.hemi[2] : 1;
    const g = gradePass.uniforms; g.exposure.value = on ? L.expose : 1; g.lowTint.value.fromArray(L.shadows); g.highTint.value.fromArray(L.lights);
  }
  // Each map has its own time of day.
  function useMood(name) { if (name === mood) return; light = setMood(mood = name); finishUniforms.night.value = Math.min(1, light.beams / 1.7); if (!envs.has(name)) envs.set(name, bake(0)); setSky(skyOn); }

  // ---------- Pictures to draw into ----------
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4);
  const mirror = rt({ depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const aoA = rt({ type: THREE.UnsignedByteType }), aoB = aoA.clone(), volA = rt(), volB = rt(), joined = rt(), moved = rt();
  const LEVELS = 5, down = Array.from({ length: LEVELS }, () => rt()), up = Array.from({ length: LEVELS - 1 }, () => rt());
  S.mirrorTex.value = mirror.texture;

  // ---------- Passes ----------
  const depth = u(main.depthTexture), proj = u(new THREE.Matrix4()), projInv = u(new THREE.Matrix4()), camInv = u(new THREE.Matrix4()), eye = u(new THREE.Vector3());
  const vpInv = u(new THREE.Matrix4()), carInv = u(new THREE.Matrix4()), vpOld = u(new THREE.Matrix4()), carOld = u(new THREE.Matrix4()), time = u(0);
  const carBox = u(new THREE.Vector4(1, 1.5, -2.32, 2.12)), IN_CAR = 'uniform vec4 carBox; bool inCar(vec3 p){ return abs(p.x) < carBox.x && p.y > .05 && p.y < carBox.y && p.z > carBox.z && p.z < carBox.w; }';
  const LIN = `uniform mat4 projInv; float dist(float z){ vec4 p = projInv * vec4(0., 0., z * 2. - 1., 1.); return -p.z / p.w; }`;
  const aoPass = pass({ depth, proj, projInv }, `uniform sampler2D depth; uniform mat4 proj, projInv;
    // A half-size pixel lies exactly between two depth pixels. Always the same one is read, or rounding makes whole rows dark.
    vec2 snap(vec2 uv){ vec2 s = vec2(textureSize(depth, 0)); return (floor(uv * s + .25) + .5) / s; }
    vec3 at(vec2 uv){ uv = snap(uv); return unproject(uv, texture2D(depth, uv).x, projInv); }
    void main(){ vec2 here = snap(uv0); float z = texture2D(depth, here).x; vec3 p = unproject(here, z, projInv); if (z > .99999 || p.z < -85.) { gl_FragColor = vec4(1.); return; }
      vec2 t = 1. / vec2(textureSize(depth, 0));
      vec3 r = at(here + vec2(t.x, 0.)) - p, l = p - at(here - vec2(t.x, 0.)), a = at(here + vec2(0., t.y)) - p, b = p - at(here - vec2(0., t.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(a.z) < abs(b.z) ? a : b)); if (dot(n, p) > 0.) n = -n;
      float R = 1.4, spin = ign(gl_FragCoord.xy) * 6.283, sum = 0.; vec2 rad = min(R * vec2(proj[0][0], proj[1][1]) * .5 / -p.z, vec2(.22));
      for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14.; float a2 = spin + float(i) * 2.39996; vec2 q = uv0 + vec2(cos(a2), sin(a2)) * f * f * rad; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
        vec3 v = at(q) - p; float d2 = dot(v, v); sum += max(dot(v, n) - .012 + .0015 * p.z, 0.) / (d2 + .02) * max(0., 1. - d2 / (R * R)); }
      float o = clamp(1. - sum * 1.9 / 14. * 1.6, 0., 1.); gl_FragColor = vec4(mix(o * o, 1., smoothstep(55., 80., -p.z))); }`);
  const blurPass = pass({ map: u(null), depth, projInv, dir: u(new THREE.Vector2()) }, `uniform sampler2D map, depth; uniform vec2 dir; ${LIN}
    void main(){ float z = dist(texture2D(depth, uv0).x), w = 0.; vec4 s = vec4(0.);
      for (int i = -3; i <= 3; i++) { vec2 q = uv0 + dir * float(i); float k = exp(-float(i * i) * .16) * max(.0005, 1. - abs(dist(texture2D(depth, q).x) - z) / (.04 * z + .1)); s += texture2D(map, q) * k; w += k; }
      gl_FragColor = s / w; }`);
  const headPos = u([new THREE.Vector3(), new THREE.Vector3()]), headDir = u(new THREE.Vector3()), headOn = u(0), steps = u(20);
  const volPass = pass({ depth, vpInv, eye, noiseTex: u(noiseTex), lampPos: S.lampPos, lampColor: S.lampColor, headPos, headDir, headOn, steps, shadow: u(null), shadowMatrix: u(sun.shadow.matrix), sunColor: u(sunColor), sunOn: u(1) }, `
    uniform sampler2D depth, noiseTex; uniform highp sampler2DShadow shadow; uniform mat4 vpInv, shadowMatrix; uniform vec3 eye, headPos[2], headDir, lampColor, sunColor; uniform vec4 lampPos[8]; uniform float headOn, steps, sunOn;
    float sunlit(vec3 p){ vec4 q = shadowMatrix * vec4(p, 1.); vec3 s = q.xyz / q.w; if (any(lessThan(s, vec3(0.))) || any(greaterThan(s, vec3(1.)))) return .5; return texture(shadow, vec3(s.xy, s.z - .001)); }
    void main(){ vec3 end = unproject(uv0, texture2D(depth, uv0).x, vpInv), ray = end - eye; float len = length(ray), far = min(len, 75.); ray /= len;
      float phase = .05 + .55 * pow(max(dot(ray, ${SUN_GLSL}), 0.), 10.) + .16 * pow(max(dot(ray, ${SUN_GLSL}), 0.), 3.), jitter = ign(gl_FragCoord.xy), before = 0.; vec3 sum = vec3(0.);
      for (float i = 0.; i < steps; i += 1.) { float t = (i + jitter) / steps; t = t * t * far; float dt = 2. * sqrt(t / far) * far / steps; vec3 p = eye + ray * t;
        float thick = exp(-max(p.y, 0.) * .22) * (.35 + 1.5 * smoothstep(.3, .75, texture2D(noiseTex, p.xz / 38. + p.y * .02).r));
        vec3 light = sunColor * sunlit(p) * phase * sunOn * .75;
        for (int k = 0; k < 2; k++) { vec3 v = p - headPos[k]; float d = length(v), c = dot(v / d, headDir); light += headOn * vec3(1., .90, .74) * 3.4 * smoothstep(.88, .985, c) / (1. + d * d * .06); }
        for (int k = 0; k < 8; k++) { vec3 v = lampPos[k].xyz - p; float d2 = dot(v, v), c = v.y / sqrt(d2); light += lampPos[k].w * .022 * lampColor * smoothstep(.62, .95, c) / (.4 + d2 * .06); }
        sum += light * thick * dt; }
      sum *= .0165; gl_FragColor = vec4(sum / (1. + .8 * max(sum.r, max(sum.g, sum.b))), 1.); }`);
  const joinPass = pass({ map: u(main.texture), ao: u(aoA.texture), vol: u(volA.texture), depth, vpInv, projInv, carInv, carBox, wAo: u(1), wVol: u(1) }, `uniform sampler2D map, ao, vol, depth; uniform mat4 vpInv, carInv; uniform float wAo, wVol; uniform mat4 projInv; ${IN_CAR}
    float deep(vec2 uv){ return -unproject(uv, texture2D(depth, uv).x, projInv).z; }
    void main(){ vec3 c = min(texture2D(map, uv0).rgb, vec3(60.)); float z = texture2D(depth, uv0).x; vec3 l = (carInv * vec4(unproject(uv0, z, vpInv), 1.)).xyz;
      c *= mix(1., texture2D(ao, uv0).r, wAo * .92);
      if (z < 1. && inCar(l)) {
        // The car only: small corners and joints between its parts go dark, and its picture is sharpened a little.
        vec2 t = 1. / vec2(textureSize(depth, 0)), o = t * max(1., t.y > 0. ? .0016 / t.y : 1.); float me = deep(uv0), pit = 0.;
        vec2 D[4]; D[0] = vec2(o.x, 0.); D[1] = vec2(0., o.y); D[2] = o * .71; D[3] = vec2(o.x, -o.y) * .71;
        for (int i = 0; i < 4; i++) { float a = me - deep(uv0 + D[i]), b = me - deep(uv0 - D[i]); pit += clamp((a + b) / (.0035 * me) - .35, 0., 1.) * step(max(a, b), .6); }
        c *= 1. - .38 * wAo * smoothstep(.3, 2.6, pit);
        vec3 av = (texture2D(map, uv0 + vec2(t.x, 0.)).rgb + texture2D(map, uv0 - vec2(t.x, 0.)).rgb + texture2D(map, uv0 + vec2(0., t.y)).rgb + texture2D(map, uv0 - vec2(0., t.y)).rgb) * .25;
        c *= clamp(1. + .55 * (dot(c, vec3(.33)) - dot(av, vec3(.33))) / (dot(c + av, vec3(.33)) * .5 + .02), .72, 1.25);
      }
      c += texture2D(vol, uv0).rgb * wVol; gl_FragColor = vec4(c, z < 1. && inCar(l) ? 1. : 0.); }`);
  const movePass = pass({ map: u(joined.texture), depth, vpInv, carInv, vpOld, carOld, shutter: u(1) }, `uniform sampler2D map, depth; uniform mat4 vpInv, carInv, vpOld, carOld; uniform float shutter;
    void main(){ vec4 c = texture2D(map, uv0); vec3 p = unproject(uv0, texture2D(depth, uv0).x, vpInv); if (c.a > .5) p = (carOld * carInv * vec4(p, 1.)).xyz;
      vec4 o = vpOld * vec4(p, 1.); vec2 v = (uv0 - (o.xy / o.w * .5 + .5)) * shutter; if (o.w <= 0.) v = vec2(0.); float l = length(v); v *= min(1., .12 / max(l, 1e-5));
      if (l < .0004) { gl_FragColor = c; return; }
      float j = ign(gl_FragCoord.xy) - .5, w = 1.; vec3 s = c.rgb;
      for (int i = 0; i < 16; i++) { vec2 q = uv0 + v * ((float(i) + .5 + j) / 16. - .5); vec4 k = texture2D(map, clamp(q, .001, .999)); float ok = abs(k.a - c.a) < .1 ? 1. : 0.; s += min(k.rgb, vec3(8.)) * ok; w += ok; }
      gl_FragColor = vec4(s / w, c.a); }`);
  const downPass = pass({ map: u(null), px: u(new THREE.Vector2()), first: u(0) }, `uniform sampler2D map; uniform vec2 px; uniform float first;
    vec3 g(vec2 o){ vec3 c = texture2D(map, uv0 + o * px).rgb; if (first > .5) { float m = max(c.r, max(c.g, c.b)); c = min(c * max(m - 1.15, 0.) / max(m, 1e-4), vec3(12.)); c /= 1. + max(c.r, max(c.g, c.b)) * .12; } return c; }
    void main(){ gl_FragColor = vec4(g(vec2(0.)) * .25 + (g(vec2(1.5)) + g(vec2(-1.5)) + g(vec2(1.5, -1.5)) + g(vec2(-1.5, 1.5))) * .1875, 1.); }`);
  const upPass = pass({ map: u(null), base: u(null), px: u(new THREE.Vector2()) }, `uniform sampler2D map, base; uniform vec2 px;
    void main(){ vec3 s = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture2D(map, uv0 + vec2(x, y) * px).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.; gl_FragColor = vec4(texture2D(base, uv0).rgb + s * .85, 1.); }`);
  const gradePass = pass({ map: u(null), bloom: u(up[0].texture), film: u(1), time, exposure: u(1), lowTint: u(new THREE.Vector3()), highTint: u(new THREE.Vector3(1, 1, 1)) }, `uniform sampler2D map, bloom; uniform float film, time, exposure; uniform vec3 lowTint, highTint;
    vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    void main(){ vec2 d = uv0 - .5; float r2 = dot(d, d); vec3 c = texture2D(map, uv0).rgb;
      if (film > .5) { c.r = texture2D(map, uv0 - d * r2 * .007).r; c.b = texture2D(map, uv0 + d * r2 * .007).b;
        c = (c + texture2D(bloom, uv0).rgb * .11) * exposure * .64; c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.14);
        c += lowTint * (1. - smoothstep(0., .30, l)); c *= mix(vec3(1.), highTint, smoothstep(.25, .8, l));
        c *= 1. - .85 * r2 * smoothstep(.1, .7, r2 + .15); }
      c = srgb(clamp(c, 0., 1.));
      if (film > .5) c += (fract(sin(dot(gl_FragCoord.xy + fract(time * 7.13) * 311., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .024;
      gl_FragColor = vec4(c, 1.); }`);

  const flat = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.Mesh(new THREE.BufferGeometry(), gradePass);
  tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); tri.frustumCulled = false; flat.add(tri);
  const run = (material, target) => { tri.material = material; renderer.setRenderTarget(target); renderer.render(flat, flatCam); };
  const blur = (a, b, w, h) => {
    for (const [from, to, x, y] of [[a, b, 1 / w, 0], [b, a, 0, 1 / h]]) { blurPass.uniforms.map.value = from.texture; blurPass.uniforms.dir.value.set(x, y); run(blurPass, to); }
  };

  // ---------- Switches ----------
  const on = {};
  const words = [
    ['Procedural noise', v => { S.wNoise.value = v; }], ['Normal maps', v => { S.wNormal.value = v; }], ['Roughness map', v => { S.wRough.value = v; }],
    ['Ambient occlusion', v => { S.wContact.value = joinPass.uniforms.wAo.value = v; }], ['Sunset sky', v => setSky(!!v)], ['Soft shadows', v => { sun.shadow.intensity = v; }],
    ['Planar reflection', v => { S.wMirror.value = v; }], ['Light through smoke', v => { particleUniforms.through.value = v; }], ['Particles', v => { particleUniforms.show.value = v; }],
    ['Volumetric light', v => { joinPass.uniforms.wVol.value = v; }], ['Motion blur', () => {}], ['Color grade', v => { gradePass.uniforms.film.value = v; }],
  ].map(([name, apply], i) => ({ name, on: true, set(v) { this.on = on[i + 1] = !!v; apply(v ? 1 : 0); } }));
  useMood('sunset'); words.forEach((w, i) => w.set(i !== 10 || !calm));

  // ---------- Size and automatic quality ----------
  let W = 4, H = 4, w = 4, h = 4;
  const quality = { scale: 1, auto: true, set(v) { this.scale = Math.min(1, Math.max(0.5, v)); resize(W, H); } };
  // `wide` is the picture's own width in pixels, for a photo; without it the size follows the screen.
  function resize(cw, ch, wide = 0) {
    W = cw; H = ch; const r = wide ? wide / cw : Math.min(devicePixelRatio || 1, 1.25) * quality.scale;
    w = Math.max(8, Math.round(cw * r)); h = Math.max(8, Math.round(ch * r)); renderer.setSize(w, h, false);
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), low = quality.scale < 0.75;
    if (main.samples !== (low ? 2 : 4)) { main.samples = low ? 2 : 4; main.dispose(); }
    // A smaller shadow picture on slow computers.
    if (sun.shadow.mapSize.x !== (low ? 2048 : 3072)) { sun.shadow.mapSize.set(low ? 2048 : 3072, low ? 1024 : 1536); sun.shadow.map?.dispose(); sun.shadow.map = null; renderer.shadowMap.needsUpdate = true; }
    for (const t of [main, joined, moved]) t.setSize(w, h); for (const t of [mirror, aoA, aoB]) t.setSize(hw, hh); for (const t of [volA, volB]) t.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
    down.forEach((t, i) => t.setSize(Math.max(2, hw >> i), Math.max(2, hh >> i))); up.forEach((t, i) => t.setSize(Math.max(2, hw >> i), Math.max(2, hh >> i)));
    steps.value = low ? 14 : 20; camera.aspect = cw / ch; camera.updateProjectionMatrix();
  }
  let lastTime = 0, slow = 0, frames = 0;
  function watch() {
    const now = performance.now(), ms = now - lastTime; lastTime = now; if (ms > 250 || !quality.auto) return;
    slow += ms; if (++frames < 30) return;
    const mean = slow / frames; if (mean > 21 && quality.scale > 0.5) quality.set(quality.scale * (mean > 32 ? 0.72 : 0.86)); slow = frames = 0;
  }

  // ---------- Every frame ----------
  const eyeCam = new THREE.PerspectiveCamera(), dirV = new THREE.Vector3(), tmp = new THREE.Vector3(), rightV = new THREE.Vector3(), upV = new THREE.Vector3(), lookBack = new THREE.Matrix4(), ZERO = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const vp = new THREE.Matrix4(), lastEye = new THREE.Vector3(1e6, 0, 0), size = new THREE.Vector2();
  let hidden = [], tick = 0, stale = true;
  function followSun(x, z) {
    // The shadow picture moves in whole texels, so its edges don't shimmer.
    lookBack.lookAt(sunDir, ZERO, Y); rightV.setFromMatrixColumn(lookBack, 0); upV.setFromMatrixColumn(lookBack, 1); const c = sun.shadow.camera;
    tmp.set(x, 0, z); const a = tmp.dot(rightV), b = tmp.dot(upV), ta = (c.right - c.left) / sun.shadow.mapSize.x, tb = (c.top - c.bottom) / sun.shadow.mapSize.y;
    tmp.addScaledVector(rightV, Math.round(a / ta) * ta - a).addScaledVector(upV, Math.round(b / tb) * tb - b);
    sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(sunDir, 300);
  }
  function lampsNear(x, z) {
    const near = lamps.map(l => [Math.hypot(l.x - x, l.z - z), l]).sort((a, b) => a[0] - b[0]).slice(0, 9), edge = near[8]?.[0] ?? 90;
    S.lampPos.value.forEach((v, i) => { const n = near[i]; if (!n) return v.set(0, 9, 0, 0); v.set(n[1].x, n[1].y ?? 9, n[1].z, 95 * light.lamps * Math.min(1, Math.max(0, (Math.min(edge, 90) - n[0]) / 12))); });
  }
  function drawMirror() {
    if (tick % 90 === 0 || stale) { stale = false; hidden = []; scene.traverse(o => { if (o.userData.ground) hidden.push(o); }); }
    camera.getWorldDirection(dirV); eyeCam.position.set(camera.position.x, -camera.position.y, camera.position.z); eyeCam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eyeCam.up.y *= -1;
    tmp.set(dirV.x, -dirV.y, dirV.z).add(eyeCam.position); eyeCam.lookAt(tmp); eyeCam.updateMatrixWorld(); eyeCam.projectionMatrix.copy(camera.projectionMatrix); eyeCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    S.mirrorMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(eyeCam.projectionMatrix).multiply(eyeCam.matrixWorldInverse);
    const was = hidden.map(o => o.visible); hidden.forEach(o => { o.visible = false; });
    renderer.setRenderTarget(mirror); renderer.render(scene, eyeCam); hidden.forEach((o, i) => { o.visible = was[i]; });
  }
  // `pan` is how far the car and the camera moved together during the exposure of a photo, in metres [x, y, z].
  const back = new THREE.Matrix4();
  function render(dt, { car, carObject, box = null, lights = 1, mirrored = true, onMirror = null, pan = null }) {
    renderer.getSize(size); if (w === 4 && h === 4) resize(size.x, size.y);
    if (dt > 0) watch(); else lastTime = 0;            // a paused picture is drawn seldom, which doesn't mean that the computer is slow
    time.value = (time.value + dt) % 100; skyUniforms.skyTime.value = (skyUniforms.skyTime.value + dt) % 3600;
    camera.updateMatrixWorld(); carObject.updateMatrixWorld();
    const level = Number(lights) * light.beams, x = carObject.position.x, z = carObject.position.z;
    S.carPose.value.set(x, z, Math.sin(car.h), Math.cos(car.h)); followSun(x, z); lampsNear(x, z);
    heads.forEach((l, i) => { const [lx, ly, lz] = carObject.userData.lamps ?? [0.62, 0.64, 2.12], sx = i ? lx : -lx; l.position.set(sx, ly, lz).applyMatrix4(carObject.matrixWorld); l.target.position.set(sx * 1.25, -0.25, 14).applyMatrix4(carObject.matrixWorld); l.distance = 70 + 55 * Math.max(0, light.beams - 1); l.intensity = 210 * level * (carObject.userData.lit?.[i] ?? 1); headPos.value[i].copy(l.position); });
    headDir.value.set(0, -0.045, 1).transformDirection(carObject.matrixWorld); headOn.value = level;

    if (on[7] && mirrored) { onMirror?.(true); drawMirror(); onMirror?.(false); renderer.shadowMap.autoUpdate = false; }
    renderer.setRenderTarget(main); renderer.render(scene, camera); renderer.shadowMap.autoUpdate = true; tick++;

    proj.value.copy(camera.projectionMatrix); projInv.value.copy(camera.projectionMatrixInverse); camInv.value.copy(camera.matrixWorld); eye.value.copy(camera.position);
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); vpInv.value.copy(vp).invert(); carInv.value.copy(carObject.matrixWorld).invert();
    if (box) carBox.value.fromArray(box);
    const hw = aoA.width, hh = aoA.height;
    if (on[4]) { run(aoPass, aoA); blur(aoA, aoB, hw, hh); }
    if (on[10] && sun.shadow.map) { volPass.uniforms.shadow.value = sun.shadow.map.depthTexture; volPass.uniforms.sunOn.value = on[5] ? 1 : 0; run(volPass, volA); blur(volA, volB, volA.width, volA.height); }
    run(joinPass, joined);
    let last = joined;
    const jumped = lastEye.distanceTo(camera.position) > 8;
    if (pan) { back.makeTranslation(...pan); vpOld.value.multiplyMatrices(vp, back); carOld.value.copy(carObject.matrixWorld).premultiply(back.invert()); movePass.uniforms.shutter.value = 1; run(movePass, moved); last = moved; }
    else if (on[11] && !jumped && dt > 0) { movePass.uniforms.shutter.value = Math.min(1.5, 0.68 / 60 / dt); run(movePass, moved); last = moved; }
    vpOld.value.copy(vp); carOld.value.copy(carObject.matrixWorld); lastEye.copy(camera.position);
    if (on[12]) {
      down.forEach((t, i) => { const from = i ? down[i - 1] : last; downPass.uniforms.map.value = from.texture; downPass.uniforms.px.value.set(1 / from.width, 1 / from.height); downPass.uniforms.first.value = i ? 0 : 1; run(downPass, t); });
      for (let i = LEVELS - 2; i >= 0; i--) { const from = i === LEVELS - 2 ? down[LEVELS - 1] : up[i + 1]; upPass.uniforms.map.value = from.texture; upPass.uniforms.base.value = down[i].texture; upPass.uniforms.px.value.set(1 / from.width, 1 / from.height); run(upPass, up[i]); }
    }
    gradePass.uniforms.map.value = last.texture; run(gradePass, null);
  }
  // One picture at its own size, for saving. The screen gets its own size back, and has to be drawn again.
  function shoot(wide, options) {
    const c = document.createElement('canvas'); resize(W, H, Math.min(wide, renderer.capabilities.maxTextureSize));
    try { render(0, options); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0); } finally { resize(W, H); }
    render(0, options); return c;
  }
  return { render, resize, shoot, cut() { lastEye.set(1e6, 0, 0); }, words, sun, quality, useMood, get mood() { return mood; }, refresh() { stale = true; } };
}
