// The winter forest: snowed-in road, spruces, frozen lake, boulders, snow sticks and falling snow.
// Trees, snow, ice and rock pictures come from the winter rally game; the track itself is new.
import { billboards } from './brand.js';
import * as THREE from 'three';
import { surface, noiseTex } from './surfaces.js';
import { SUN_GLSL, WARM, DIM } from './sky.js';
import { particleUniforms } from './effects.js';
import { clamp, lerp, sm, fbm, rnd } from './maths.js';

// `F` is the plan of a winter track: the forest or the frozen lake. With F.OPEN the whole road is on the ice.
export function winterBuilder(F) {
const { locate, ground, groundY, inLake, beside, dirAt, pathAt, bendAt, zone, LEN, DS, N, HALF, LAKE } = F;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const TEX = ['snow', 'ice', 'track_n', 'track_m', 'rock_c', 'rock_n', 'branch_c', 'branch_n'];
async function pictures() {
  const loader = new THREE.TextureLoader(), T = {};
  await Promise.all(TEX.map(async n => {
    const t = await loader.loadAsync(new URL(`../tex/${n}.webp`, import.meta.url).href);
    t.colorSpace = n.endsWith('_c') ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
    if (!n.startsWith('branch')) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    T[n] = t;
  }));
  return T;
}

// How thick the forest is at a point, 0..1. The dark stretch and the lake shore are set by hand.
function thickness(x, z, at) {
  const a = Math.abs(at.d), dark = zone(at.s, ...F.DARK, 22) * (1 - sm(a, 45, 70));
  let t = sm(fbm(x * 0.021 + 9, z * 0.021, 3), 0.36, 0.56) * sm(a, HALF + 1.6, HALF + 9.6) + sm(a, 40, 80) * 0.5;
  t *= 1 - 0.85 * zone(at.s, F.START - 40, F.START + 55, 18) * (1 - sm(a, 22, 40));
  return clamp(Math.max(t, dark)) * (1 - sm(inLake(x, z), -9, -4));
}

// ---------- Ground: a fine strip along the road and coarse ground everywhere else ----------
function terrain(group, T) {
  const extra = {
    uniforms: { snowTex: { value: T.snow }, trackN: { value: T.track_n }, trackM: { value: T.track_m }, through: particleUniforms.through },
    vertHead: '\nattribute vec3 road; varying vec3 vR;', vert: 'vR = road;',
    fragHead: '\nvarying vec3 vR; uniform sampler2D snowTex, trackN, trackM; uniform float through;',
  };
  const make = coarse => surface(coarse ? 'snow-far' : 'snow', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 }), `
    ${coarse ? `if (abs(vR.x) < ${(HALF + 5.9).toFixed(1)}) discard;` : ''}
    vec2 w = vW.xz; float flatUp = smoothstep(.3, .8, normalize(vWN).y), d = vR.x, a = abs(d), s = vR.y, shade = vR.z;
    vec4 big = texture2D(noiseTex, w / 53.), mid = texture2D(noiseTex, w / 6.3), s1 = texture2D(snowTex, w / 2.5), s2 = texture2D(snowTex, w.yx / 9.1 + .37);
    float road = 1. - smoothstep(${(HALF - .5).toFixed(1)}, ${(HALF + .3).toFixed(1)}, a + .9 * (mid.g - .5)), dl = d - 2.6 * sin(s / 41.) - .5 * sin(s / 13.);
    vec2 uvR = vec2(dl / 6.4 + .5, s / 9.6), uvQ = vec2((dl + 3.4 * sin(s / 29. + 2.)) / 6.4 + .5, s / 9.6 + .43);
    vec4 tm = texture2D(trackM, uvR), tm2 = texture2D(trackM, uvQ), tn = texture2D(trackN, uvR);
    float press = max(tm.r, tm2.r * .6) * road, dirt = tm.g * road, icy = road * smoothstep(.54, .74, big.g * .6 + mid.r * .4);
    vec3 col = mix(vec3(.80, .85, .92), vec3(.62, .70, .82), (.55 * mid.r + .3 * (1. - s1.b)) * wNoise);
    col = mix(col, vec3(.55, .61, .69), .55 * road);
    col = mix(col, vec3(.30, .35, .42), (.25 + .35 * wNormal) * press * wNoise); col = mix(col, vec3(.17, .14, .12), .55 * dirt * wNoise);
    col = mix(col, vec3(.24, .33, .42), .7 * icy * wRough); col *= mix(1., .86 + .28 * big.r, wNoise);
    diffuseColor.rgb *= col;`, `
    { vec2 p = (s1.rg - .5) * .85 * (1. - .5 * road) + (s2.rg - .5) * .5 * (1. - road) + (tn.rg - .5) * 1.5 * road * (1. - .9 * icy);
      vec3 n = normalize(vec3(p.x, 1., p.y)), g = normalize(vWN); vec3 nW = normalize(g + (n - vec3(0., 1., 0.)) * wNormal);
      normal = normalize((viewMatrix * vec4(nW, 0.)).xyz); }`, `
    roughnessFactor = mix(.8, mix(mix(.82, .62, press), .20, icy), wRough);`, `
    { vec3 toEye = normalize(cameraPosition - vW), nW = normalize((vec4(normal, 0.) * viewMatrix).xyz); float back = pow(max(dot(-toEye, ${SUN_GLSL}), 0.), 3.), wrap = clamp((dot(nW, ${SUN_GLSL}) + .5) / 1.5, 0., 1.);
      // Snow lets light in and gives it back: warm towards the sun, blue in the shade. Single crystals flash.
      outgoingLight += through * diffuseColor.rgb * (vec3(1.1, .62, .34) * ${WARM} * (.10 + .75 * back) * wrap * smoothstep(${(HALF - .2).toFixed(1)}, ${(HALF + 1.2).toFixed(1)}, a) + vec3(.020, .045, .085) * ${DIM});
      vec2 cell = floor(w * 40.); float r1 = hash2(mod(cell, 517.)), far = length(vViewPosition); vec3 fl = normalize(vec3(hash2(mod(cell + 3.1, 517.)) - .5, .75, hash2(mod(cell + 7.7, 517.)) - .5));
      outgoingLight += wRough * vec3(9., 6., 4.) * ${WARM} * step(.88, r1) * pow(max(dot(fl, normalize(${SUN_GLSL} + toEye)), 0.), 180.) * (1. - smoothstep(7., 24., far));
      outgoingLight *= mix(1., .30, shade * wContact); outgoingLight += lampLight(vW) * diffuseColor.rgb; }`, extra);

  // The strip: one row a metre, columns close together where the banks are.
  const D = []; for (let x = -HALF - 6.6; x <= HALF + 6.61; x += Math.abs(x) > HALF + 3 ? 0.6 : Math.abs(x) > HALF - .7 ? 0.28 : 0.72) D.push(x);
  D.unshift(D[0] - .5); D.push(D.at(-1) + .5);             // the outermost columns hang down and close the joint
  const C = D.length, P = new Float32Array((N + 1) * C * 3), R = new Float32Array((N + 1) * C * 3), I = [];
  for (let i = 0, k = 0; i <= N; i++) for (let j = 0; j < C; j++, k++) {
    const s = i * DS, [x, z] = beside(s, D[j]), at = { s: s % LEN, d: D[j] };
    P.set([x, ground(x, z, at) - (j % (C - 1) ? 0 : 1.2), z], k * 3); R.set([D[j], s, thickness(x, z, at) * (Math.abs(D[j]) < HALF + 1.6 ? .55 * zone(s, ...F.DARK, 22) : .7)], k * 3);
  }
  const strip = new THREE.BufferGeometry(); strip.setAttribute('position', new THREE.BufferAttribute(P, 3)); strip.setAttribute('road', new THREE.BufferAttribute(R, 3));
  for (let i = 0; i < N; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j, b = a + C; I.push(a, b, a + 1, a + 1, b, b + 1); }
  strip.setIndex(I); strip.computeVertexNormals();
  const n = strip.attributes.normal; if (n.getY(C >> 1) < 0) { for (let q = 0; q < I.length; q += 3) [I[q], I[q + 1]] = [I[q + 1], I[q]]; strip.setIndex(I); strip.computeVertexNormals(); }
  for (let j = 0; j < C; j++) { const a = j, b = N * C + j, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  for (let i = 0; i <= N; i++) for (const [e, q] of [[0, 2], [1, 2], [C - 1, C - 3], [C - 2, C - 3]]) n.setXYZ(i * C + e, n.getX(i * C + q), n.getY(i * C + q), n.getZ(i * C + q));
  const fine = make(false), ROWS = 44, per = (C - 1) * 6;
  for (let i = 0; i < N; i += ROWS) {
    const g = new THREE.BufferGeometry(); for (const k in strip.attributes) g.setAttribute(k, strip.attributes[k]);
    const m = Math.min(ROWS, N - i); g.setIndex(I.slice(i * per, (i + m) * per)); const [x, z] = pathAt((i + m / 2) * DS); g.boundingSphere = new THREE.Sphere(V(x, 3, z), m * DS / 2 + 18);
    const o = new THREE.Mesh(g, fine); o.receiveShadow = true; o.userData.ground = true; group.add(o);
  }
  // Everything else.
  const S = 4, NX = 166, NZ = 146, p2 = new Float32Array(NX * NZ * 3), r2 = new Float32Array(NX * NZ * 3), i2 = [];
  for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k++) {
    const x = (i - (NX - 1) / 2) * S, z = (j - (NZ - 1) / 2) * S, at = locate(x, z), a = Math.abs(at.d); p2.set([x, ground(x, z, at) - (a < HALF + 7.6 ? .06 : 0), z], k * 3); r2.set([a, at.s, thickness(x, z, at) * .8], k * 3);
    if (i < NX - 1 && j < NZ - 1) i2.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1);
  }
  const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.BufferAttribute(p2, 3)); land.setAttribute('road', new THREE.BufferAttribute(r2, 3)); land.setIndex(i2); land.computeVertexNormals();
  const o = new THREE.Mesh(land, make(true)); o.receiveShadow = true; o.userData.ground = true; group.add(o);
}

// ---------- The frozen lake ----------
function lake(group, T) {
  const g = new THREE.PlaneGeometry(LAKE.rx * (F.OPEN ? 2.1 : 2.5), LAKE.rz * (F.OPEN ? 2.1 : 2.7), F.OPEN ? 140 : 1, F.OPEN ? 100 : 1).rotateX(-Math.PI / 2).translate(LAKE.x, 0, LAKE.z), q = g.attributes.position, off = new Float32Array(q.count);
  if (F.OPEN) for (let i = 0; i < q.count; i++) off[i] = sm(Math.abs(locate(q.getX(i), q.getZ(i)).d), HALF - 1, HALF + 6); g.setAttribute('off', new THREE.BufferAttribute(off, 1));   // the ice beside the ploughed road keeps its snow
  const m = surface('ice', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }), `
    vec2 w = vW.xz; float flatUp = 1.; vec4 t1 = texture2D(iceTex, w / 7.), t2 = texture2D(iceTex, w.yx / 23. + .3), big = texture2D(noiseTex, w / 61.), mid = texture2D(noiseTex, w / 9.);
    float drift = smoothstep(.56, .74, big.r * .72 + .16 * t1.g + .16 * mid.g + .13 * vOff) * wNoise, frost = smoothstep(.40, .75, mid.r * .7 + .3 * t1.g);
    float crack = clamp(max(t1.r * 1.5, 1.2 * t2.r) + .5 * texture2D(iceTex, w / 2.6 + .6).r, 0., 1.) * wNormal;
    vec3 col = mix(vec3(.030, .075, .100), vec3(.070, .150, .185), big.g); col = mix(col, vec3(.42, .56, .63), crack * .6); col = mix(col, vec3(.50, .58, .66), .30 * frost * wNoise); col = mix(col, vec3(.74, .80, .88), drift);
    diffuseColor.rgb *= col;`, `
    { vec2 sg = texture2D(snowTex, w / 2.5).rg - .5, ig = (texture2D(iceTex, w / 7. + vec2(.004, 0.)).bb - t1.bb) * vec2(1., -1.); vec3 n = normalize(vec3(ig.x * .15 + sg.x * .6 * drift, 1., ig.y * .15 + sg.y * .6 * drift)); normal = normalize((viewMatrix * vec4(mix(vec3(0., 1., 0.), n, wNormal), 0.)).xyz); }`, `
    roughnessFactor = mix(.5, mix(.10 + .22 * crack + .30 * frost, .85, drift), wRough);`, `
    { vec4 m = mirrorMatrix * vec4(vW, 1.); vec2 uv = m.xy / m.w; vec3 toEye = normalize(cameraPosition - vW), nW = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      float fr = .06 + .94 * pow(1. - max(toEye.y, 0.), 5.); fr = min(fr * 1.15 + .10, .94) * (1. - drift) * (1. - .55 * crack) * (1. - .35 * frost);
      outgoingLight = mix(outgoingLight, textureLod(mirrorTex, uv + nW.xz * .10, .4 + 3. * frost).rgb * .95, wMirror * fr); }
    outgoingLight += lampLight(vW) * diffuseColor.rgb;`, { uniforms: { iceTex: { value: T.ice }, snowTex: { value: T.snow } }, vertHead: '\nattribute float off; varying float vOff;', vert: 'vOff = off;', fragHead: '\nvarying float vOff; uniform sampler2D iceTex, snowTex;' });
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.ground = true; group.add(o);
}

// ---------- Spruces: a trunk and drooping branches, the same branch pictures bent in 3D ----------
function spruce(seed, H, slim, share, wide, seg) {
  const R = rnd(seed * 7919 + 13), P = [], Nn = [], UV = [], I = [], nb = Math.round((92 + H * 7.5) * share);
  for (let i = 0; i < nb; i++) {
    const f = 0.07 + 0.93 * (i / nb) ** 0.92, y = f * H * 0.985, L = (slim * H * (1 - f) ** 0.92 + 0.10 + 0.22 * (1 - f)) * (0.62 + 0.62 * R()), az = i * 2.39996 + 0.5 * R(), up = lerp(-0.10, 0.75, f ** 2.2) + 0.12 * (R() - 0.5), dr = lerp(0.62, 0.22, f) * (0.8 + 0.4 * R()), W = (L * 0.80 + 0.05) * wide, k = Math.floor(R() * 4), ca = Math.cos(az), sa = Math.sin(az);
    for (let t = 0; t < 2; t++) {
      const from = P.length / 3, roll = t ? 1.15 * (R() < 0.5 ? 1 : -1) : 0.15 * (R() - 0.5), LL = t ? L * 0.86 : L;
      for (let a = 0; a <= seg; a++) { const u = a / seg, r = u * LL, h = y + r * up * (1 - 0.35 * u) - dr * LL * u * u * 0.62; for (let b = -1; b <= 1; b++) { const w = b * W * 0.5, wx = w * Math.cos(roll), wy = w * Math.sin(roll) - Math.abs(b) * W * 0.16; P.push(ca * r - sa * wx, h + wy, sa * r + ca * wx); const nx = ca * 0.45 - sa * b * 0.35, nz = sa * 0.45 + ca * b * 0.35, l = Math.hypot(nx, 0.8, nz); Nn.push(nx / l, 0.8 / l, nz / l); UV.push((k + 0.5 + b * 0.49) / 4, u * 0.985 + 0.008); } }
      for (let a = 0; a < seg; a++) for (let b = 0; b < 2; b++) { const q = from + a * 3 + b; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    }
  }
  // The trunk is part of the same mesh; a texture coordinate below zero marks it.
  const from = P.length / 3; for (const [y, r] of [[-.4, .016 * H], [H * .97, .003 * H]]) for (let k = 0; k <= 7; k++) { const a = k / 7 * Math.PI * 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r); Nn.push(Math.cos(a), 0, Math.sin(a)); UV.push(-1, k / 7); }
  for (let k = 0; k < 7; k++) I.push(from + k, from + k + 8, from + k + 1, from + k + 1, from + k + 8, from + k + 9);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g;
}
const KIND = [[11, .25], [15.5, .185], [8, .28], [18, .165]];
function forest(group, T, renderer) {
  const needles = new THREE.MeshStandardMaterial({ map: T.branch_c, normalMap: T.branch_n, alphaTest: .42, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .8 }); needles.name = 'spruce';
  needles.onBeforeCompile = s => {
    Object.assign(s.uniforms, { through: particleUniforms.through, noiseTex: { value: noiseTex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n vH = transformed.y; vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vWp; uniform float through; uniform sampler2D noiseTex;')
      .replace('#include <alphatest_fragment>', `float trunk = step(vMapUv.x, -.5); vec2 dx = dFdx(vMapUv) * vec2(2048., 1024.), dy = dFdy(vMapUv) * vec2(2048., 1024.); float mip = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a = max(trunk, diffuseColor.a * (1. + mip * .34));
        #include <alphatest_fragment>
        vec3 col = diffuseColor.rgb; float sn = smoothstep(.35, .75, min(col.r, col.b)) * (1. - trunk), inn = vMapUv.y; col *= mix(.30, 1., smoothstep(0., .75, inn)); col = mix(col, col * vec3(.26, .62, .44), 1. - sn); col *= mix(.85, .92, sn);
        float bk = texture2D(noiseTex, vec2(vMapUv.y * 1.3, vH * .22)).b; col = mix(col, vec3(.075, .052, .038) * (.4 + 1.3 * bk), trunk); diffuseColor.rgb = col;`)
      .replace('#include <opaque_fragment>', `float occT = mix(.16, 1., smoothstep(.4, 9., vH)) * mix(mix(.45, 1., smoothstep(.10, .95, inn)), .6, trunk); outgoingLight *= occT;
        outgoingLight += through * vec3(4.6, 2.6, 1.4) * ${WARM} * pow(max(dot(normalize(vWp - cameraPosition), ${SUN_GLSL}), 0.), 4.) * occT * (sn * .045 + (1. - sn) * vec3(.003, .010, .004));
        #include <opaque_fragment>`);
  };
  const near = KIND.map(([H, w], i) => spruce(i + 1, H, w, .54, 1.34, 3)), middle = KIND.map(([H, w], i) => spruce(i + 1, H, w, .25, 1.9, 2));
  // Pictures of each tree for the distance, taken once.
  const W = 256, HH = 512, atlas = new THREE.WebGLRenderTarget(W * 4, HH, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  { const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-4.8, 4.8, 19, -.2, .1, 60); cam.position.set(0, 0, 30); const mat = new THREE.MeshBasicMaterial({ map: T.branch_c, alphaTest: .35, side: THREE.DoubleSide }), old = renderer.getRenderTarget(), was = renderer.getClearColor(new THREE.Color()).clone(), al = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.autoClear = false;
    mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if (vMapUv.x < -.5) diffuseColor = vec4(.045, .032, .024, 1.);\n#include <alphatest_fragment>'); };
    atlas.scissorTest = true; renderer.setClearColor(0x1c261d, 0);
    near.forEach((g, i) => { sc.clear(); sc.add(new THREE.Mesh(g, mat)); atlas.viewport.set(i * W, 0, W, HH); atlas.scissor.set(i * W, 0, W, HH); renderer.setRenderTarget(atlas); renderer.clear(); renderer.render(sc, cam); });
    atlas.scissorTest = false; atlas.viewport.set(0, 0, W * 4, HH); renderer.setRenderTarget(old); renderer.setClearColor(was, al); renderer.autoClear = auto; mat.dispose(); }
  // Flat pictures always turn to whoever looks: the eye, the mirror, or the sun for the shadow.
  const turn = toward => s => {
    s.uniforms.through = particleUniforms.through;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying vec3 vWp;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + kind) / 4.;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 foot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; vec2 look = normalize(${toward}); transformed = vec3(look.y * position.x, position.y, -look.x * position.x); vWp = foot + transformed;`);
  };
  const cardMat = new THREE.MeshStandardMaterial({ map: atlas.texture, alphaTest: .35, side: THREE.DoubleSide, roughness: .9 }), toEye = turn('cameraPosition.xz - foot.xz'), toSun = turn(`${SUN_GLSL}.xz`); cardMat.name = 'spruce-far';
  cardMat.onBeforeCompile = s => { toEye(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float through;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float sn = smoothstep(.35, .75, min(diffuseColor.r, diffuseColor.b)), sx = (fract(vMapUv.x * 4.) - .5) * 2.; vec3 e = normalize(vec3(cameraPosition.x - vWp.x, 0., cameraPosition.z - vWp.z)), side = vec3(e.z, 0., -e.x);
        normal = normalize((viewMatrix * vec4(normalize(side * sx * .8 + vec3(0., .55, 0.) + e * .45), 0.)).xyz); diffuseColor.rgb *= mix(vec3(.26, .54, .42), vec3(.80), sn);`)
      .replace('#include <opaque_fragment>', `outgoingLight *= mix(.18, 1., smoothstep(.02, .52, vMapUv.y)); outgoingLight += through * vec3(4.6, 2.6, 1.4) * ${WARM} * pow(max(dot(normalize(vWp - cameraPosition), ${SUN_GLSL}), 0.), 4.) * sn * .022;
        #include <opaque_fragment>`); };
  const castMat = new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: .35, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }); castMat.onBeforeCompile = toSun; castMat.name = 'spruce-cast';
  const depthMat = new THREE.MeshDepthMaterial({ map: atlas.texture, alphaTest: .35, side: THREE.DoubleSide }); depthMat.onBeforeCompile = toSun; depthMat.name = 'spruce-depth';

  // Where the trees stand.
  const R = rnd(4242), CELL = 38, cells = new Map(), circles = [];
  const put = (x, z, k, size) => { const id = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); if (!cells.has(id)) cells.set(id, { x: (Math.floor(x / CELL) + .5) * CELL, z: (Math.floor(z / CELL) + .5) * CELL, trees: [] }); cells.get(id).trees.push([x, groundY(x, z) - .15, z, k, size, R() * 6.28]); };
  let count = 0;
  for (let i = 0; i < 30000 && count < 6800; i++) {
    const x = (R() - .5) * 640, z = (R() - .5) * 560, p = R(), kr = R(), size = .62 + .62 * R(), at = locate(x, z), a = Math.abs(at.d), id = Math.floor(x / CELL) * 3 + Math.floor(z / CELL) * 7, k = (((kr < .6 ? id : id + 1) % 4) + 4) % 4;   // two kinds a cell keep the draw calls low
    if (a < HALF + 3.5 + KIND[k][0] * KIND[k][1] * size * .75 || inLake(x, z) > -5) continue;
    if (p > thickness(x, z, at) * (a < 45 ? .60 : .62)) continue;
    put(x, z, k, size); count++;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), S = V(1, 1, 1), plane = new THREE.PlaneGeometry(9.6, 19.2).translate(0, 9.4, 0);
  for (const c of cells.values()) {
    c.near = new THREE.Group(); c.middle = new THREE.Group(); c.far = new THREE.Group(); c.cast = new THREE.Group(); group.add(c.near, c.middle, c.far, c.cast);
    KIND.forEach((_, k) => {
      const L = c.trees.filter(t => t[3] === k); if (!L.length) return;
      const a = new THREE.InstancedMesh(near[k], needles, L.length), b = new THREE.InstancedMesh(middle[k], needles, L.length); b.instanceMatrix = a.instanceMatrix;
      L.forEach(([x, y, z, , size, r], i) => a.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromAxisAngle(Y, r), S.set(size, size * (.94 + .16 * Math.sin(r * 5)), size))));
      for (const o of [a, b]) { o.receiveShadow = true; o.computeBoundingSphere(); } c.near.add(a); c.middle.add(b);
    });
    const L = c.trees, g = plane.clone(), kind = new Float32Array(L.length), a = new THREE.InstancedMesh(g, cardMat, L.length), b = new THREE.InstancedMesh(g, castMat, L.length); Q.identity();
    L.forEach(([x, y, z, k, size, r], i) => { a.setMatrixAt(i, M.compose(V(x, y - .1, z), Q, S.set(size, size * (.94 + .16 * Math.sin(r * 5)), size))); kind[i] = k; }); g.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 1));
    b.instanceMatrix = a.instanceMatrix; for (const o of [a, b]) { o.computeBoundingSphere(); o.boundingSphere.radius += 6; } a.receiveShadow = true; b.castShadow = true; b.customDepthMaterial = depthMat; b.renderOrder = -5; c.far.add(a); c.cast.add(b);
  }
  return { count, near(x, z) {
    for (const c of cells.values()) { const d = Math.hypot(c.x - x, c.z - z), was = c.level ?? 9, q = d < 36 + (was === 0 ? 4 : 0) ? 0 : d < 76 + (was <= 1 ? 5 : 0) ? 1 : 2; if (q !== c.level) { c.level = q; c.near.visible = q === 0; c.middle.visible = q === 1; c.far.visible = q === 2; } c.cast.visible = d < 125; }
  }, flat(on) { for (const c of cells.values()) if (c.level < 2) { c.far.visible = on; c.near.visible = !on && c.level === 0; c.middle.visible = !on && c.level === 1; } } };
}

// ---------- Boulders with snow on their backs ----------
function rocks(group, T) {
  const m = surface('rock', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 }), `
    vec3 g = normalize(vWN), b = pow(abs(g), vec3(4.)); b /= b.x + b.y + b.z; vec3 q = vW * .32; float flatUp = 0.;
    vec3 cc = texture2D(rockC, q.zy).rgb * b.x + texture2D(rockC, q.xz).rgb * b.y + texture2D(rockC, q.xy).rgb * b.z, nn = texture2D(rockN, q.zy).rgb * b.x + texture2D(rockN, q.xz).rgb * b.y + texture2D(rockN, q.xy).rgb * b.z;
    float sn = smoothstep(.42, .62, g.y + .5 * (nn.b - .42) + .3 * (texture2D(noiseTex, vW.xz / 3.).r - .5)); diffuseColor.rgb *= mix(cc * .75, vec3(.78, .83, .90), sn);`, `
    normal = normalize(normal + vec3(nn.rg - .5, 0.) * 1.4 * wNormal * (1. - sn));`, 'roughnessFactor = .85;', '', { uniforms: { rockC: { value: T.rock_c }, rockN: { value: T.rock_n } }, fragHead: '\nuniform sampler2D rockC, rockN;' });
  const R = rnd(777), hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const shapes = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let r = 1; for (let c = 0; c < 9; c++) { const a = hash(k * 31 + c) * 6.28, z = hash(k * 57 + c * 3) * 2 - 1, q = Math.sqrt(1 - z * z), e = v.x * q * Math.cos(a) + v.y * z + v.z * q * Math.sin(a); r = Math.min(r, (.72 + .25 * hash(k * 91 + c * 7)) / Math.max(e, .35)); } v.multiplyScalar(r * (.94 + .16 * fbm(v.x * 2 + k * 9 + v.z, v.y * 2 + v.z * 1.3))); p.setXYZ(i, v.x, v.y * .82, v.z); } g.computeVertexNormals(); return g; });
  const L = [[], [], []]; for (let i = 0; i < 170; i++) { const s = R() * LEN, side = R() < .5 ? -1 : 1, d = side * (HALF + 4.2 + R() ** 2 * 22), z = .35 + 1.6 * R() ** 3, r = R(), [x, y] = beside(s, d); if (inLake(x, y) > -3 || Math.abs(locate(x, y).d) < HALF + 3.2 + z * 1.3) continue; L[i % 3].push([x, y, z, r]); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  L.forEach((l, k) => { const o = new THREE.InstancedMesh(shapes[k], m, l.length); l.forEach(([x, y, z, r], i) => o.setMatrixAt(i, M.compose(V(x, groundY(x, y) + z * .15, y), Q.setFromEuler(new THREE.Euler(r * .5, r * 6.28, r * .4)), V(z * (1 + .5 * r), z, z)))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); });
}

// ---------- Start arch, corner boards, a cabin ----------
function furniture(group, lamps, boxes, circles) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .8, ...o }), wood = std({ color: 0x4d3322 }), dark = std({ color: 0x2a1c14 }), snow = std({ color: 0xccd6e4, roughness: .9 }), red = std({ color: 0xa81f16 });
  const add = (g, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const place = (s, d) => { const o = new THREE.Group(), [x, z] = beside(s, d), [tx, tz] = dirAt(s); o.position.set(x, 0, z); o.rotation.y = Math.atan2(tx, tz); group.add(o); return o; };
  const board = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  { const g = place(F.START, 0), y = F.roadY(F.START); g.position.y = y;
    for (const k of [-1, 1]) { add(new THREE.CylinderGeometry(.17, .21, 6.4, 12), wood, g, k * (HALF + 3.3), 2.8, 0); add(new THREE.SphereGeometry(.25, 14, 8).scale(1, .5, 1), snow, g, k * (HALF + 3.3), 6.02, 0); const b = add(box(.16, 3.6, .16), wood, g, k * (HALF + 2.5), 4.6, 0); b.rotation.z = k * .75; }
    add(new THREE.CylinderGeometry(.16, .16, HALF * 2 + 8.2, 12).rotateZ(Math.PI / 2), wood, g, 0, 5.75, 0); add(new THREE.CapsuleGeometry(.15, HALF * 2 + 7.6, 6, 12).rotateZ(Math.PI / 2).scale(1, .55, 1), snow, g, 0, 5.92, 0);
    const t = board(1024, 128, (c, w, h) => { c.fillStyle = '#b3241a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff6ee'; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { c.fillRect(i * 32, j * 64, 32, 64); c.fillRect(w - 192 + i * 32, j * 64, 32, 64); } c.font = '800 84px Saira, Arial Narrow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START / FINISH', w / 2, h / 2 + 5); });
    const sign = std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12 }), back = std({ color: 0x7d1a13 }); const b = add(box(9.6, 1.2, .08), [back, back, back, back, sign, sign], g, 0, 4.95, 0); b.rotation.y = Math.PI;
    for (const k of [-1, 1]) { const [x, z] = beside(F.START, k * (HALF + 2.2)); lamps.push({ x, y: y + 5.3, z }); add(new THREE.SphereGeometry(.13, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4.2, 1.9) }), g, k * (HALF + 2.2), 5.35, 0).castShadow = false; } }
  // Arrow boards on the outside of the tight corners.
  const arrow = left => std({ map: board(256, 128, (c, w, h) => { c.fillStyle = '#f3ede2'; c.fillRect(0, 0, w, h); c.fillStyle = '#b3241a'; for (let i = 0; i < 3; i++) { const x = 28 + i * 72, f = q => (left ? w - q : q); c.beginPath(); c.moveTo(f(x), 14); c.lineTo(f(x + 30), 14); c.lineTo(f(x + 66), 64); c.lineTo(f(x + 30), 114); c.lineTo(f(x), 114); c.lineTo(f(x + 36), 64); c.fill(); } }) }), arrows = [arrow(false), arrow(true)], plate = box(2, 1, .05), post = new THREE.CylinderGeometry(.05, .05, 1.9, 8);
  for (let s = 20, last = -99; s < LEN - 10; s += 4) { const b = bendAt(s); if (Math.abs(b) < 1 / 34 || s - last < 13) continue; const [x, z] = beside(s, -Math.sign(b) * (HALF + 4.1)); if (!F.OPEN && inLake(x, z) > -3) continue; last = s; if (F.OPEN) circles.push({ x, z, r: .6 });
    const g = place(s, -Math.sign(b) * (HALF + 4.1)); g.position.y = groundY(x, z); g.rotation.y += Math.PI - Math.sign(b) * -.55; add(plate, arrows[b > 0 ? 1 : 0], g, 0, 1.55, 0); add(box(2.02, .09, .12), snow, g, 0, 2.09, 0); for (const k of [-.7, .7]) add(post, dark, g, k, .8, -.05); }
  // A log cabin with a light on.
  { const g = place(F.START - 14, 23), x = g.position.x, z = g.position.z; if (F.OPEN) boxes.push({ x0: x - 3.6, x1: x + 3.6, z0: z - 3, z1: z + 3 }); g.position.y = groundY(x, z) - .1; for (let i = 0; i < 9; i++) for (const k of [-1, 1]) { add(new THREE.CylinderGeometry(.16, .16, 7.6, 10).rotateX(Math.PI / 2), wood, g, k * 2.6, .2 + i * .3, 0); add(new THREE.CylinderGeometry(.16, .16, 6, 10).rotateZ(Math.PI / 2), wood, g, 0, .35 + i * .3, k * 3.3); }
    add(box(5.1, 2.7, 6.5), dark, g, 0, 1.35, 0); for (const k of [-1, 1]) { const r = add(box(4, .12, 8.6), dark, g, k * 1.62, 3.72, 0); r.rotation.z = -k * .62; const q = add(box(3.95, .34, 8.5), snow, g, k * 1.72, 3.93, 0); q.rotation.z = -k * .62; }
    const gable = new THREE.Shape([new THREE.Vector2(-2.6, 0), new THREE.Vector2(2.6, 0), new THREE.Vector2(0, 1.85)]); for (const k of [-1, 1]) add(new THREE.ExtrudeGeometry(gable, { depth: .1, bevelEnabled: false }), wood, g, 0, 2.8, k * 3.3 - .05);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.25, .42) }); for (const k of [-1.7, 1.7]) { add(box(.05, 1, 1.1), glow, g, -2.78, 1.6, k).castShadow = false; for (const q of [-.6, 0, .6]) add(box(.09, 1.15, .07), wood, g, -2.8, 1.6, k + q); add(box(.09, .07, 1.2), wood, g, -2.8, 1.6, k); }
    add(box(.08, 2, .95), std({ color: 0x6b1d14 }), g, -2.76, 1.1, 0); add(box(.7, 1.5, .7), std({ color: 0x5b5753 }), g, 1.2, 4.7, 1.6); add(box(.8, .16, .8), snow, g, 1.2, 5.5, 1.6);
    const [lx, lz] = beside(F.START - 14, 19); lamps.push({ x: lx, y: g.position.y + 2.7, z: lz }); }
  if (F.OPEN) {
    for (const k of [-1, 1]) { const [x, z] = beside(F.START, k * (HALF + 3.3)); circles.push({ x, z, r: .3 }); }
    // Tents of people fishing through the ice, each with a lamp inside, a stool and a hole.
    const R = rnd(31), shape = new THREE.ConeGeometry(1.75, 2.1, 6, 1), cloth = [0xcf734f, 0x1f4f7a, 0x8f1f1a].map(color => std({ color, emissive: color, emissiveIntensity: .35, flatShading: true })), hole = new THREE.MeshStandardMaterial({ color: 0x04080c, roughness: .1 }); let n = 0;
    for (let i = 0; i < 400 && n < 14; i++) { const x = LAKE.x + (R() - .5) * LAKE.rx * 1.8, z = LAKE.z + (R() - .5) * LAKE.rz * 1.8; if (inLake(x, z) < 12 || Math.abs(locate(x, z).d) < HALF + 9 || circles.some(c => Math.hypot(c.x - x, c.z - z) < 14)) continue;
      add(shape, cloth[n % 3], group, x, 1.03, z).rotation.y = R() * 6; add(new THREE.CylinderGeometry(.16, .16, .02, 14), hole, group, x + 2.6, .012, z + .4); add(box(.4, .4, .4), wood, group, x + 2.9, .2, z - .5); circles.push({ x, z, r: 1.6 }); n++; }
  }
}

// ---------- Snow falling around the camera ----------
function snowfall(group) {
  const n = 2600, p = new Float32Array(n * 3), R = rnd(99); for (let i = 0; i < n * 3; i++) p[i] = R(); const time = { value: 0 }, scale = { value: 500 };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time, scale, show: particleUniforms.show }, vertexShader: `uniform float time, scale, show; varying float a; varying vec3 ray;
      void main(){ vec3 box = vec3(44., 18., 44.), q = position * box; q.y -= time * (1.1 + position.x * .7); q.xz += vec2(sin(time * .7 + position.z * 40.), cos(time * .5 + position.x * 40.)) * .6 + time * vec2(.9, .3);
      vec3 c = cameraPosition; q = c + mod(q - c, box) - box * .5; vec4 v = viewMatrix * vec4(q, 1.); float d = -v.z; ray = normalize(q - c); gl_Position = projectionMatrix * v; float px = .022 * scale / max(d, .1); gl_PointSize = clamp(px, 1.4, 14.);
      a = show * min(1., px / 1.4) * smoothstep(.7, 2.5, d) * (1. - smoothstep(14., 22., d)); if (a <= 0.) gl_Position = vec4(2.); }`,
    fragmentShader: `varying float a; varying vec3 ray; void main(){ float r = length(gl_PointCoord - .5) * 2.; vec3 c = vec3(.45, .45, .55) * ${DIM} + vec3(2.4, 1.3, .7) * ${WARM} * pow(max(dot(ray, ${SUN_GLSL}), 0.), 4.); gl_FragColor = vec4(c, a * .8 * smoothstep(1., .35, r)); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.userData.ground = true; group.add(o); const size = new THREE.Vector2();
  o.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(); scale.value = (t ? t.height : r.getDrawingBufferSize(size).y) * cam.projectionMatrix.elements[5] / 2; m.uniformsNeedUpdate = true; };
  return dt => { time.value += dt; };
}

function minimap(ctx, size) {
  const B = F.BOUNDS, scale = size / (Math.max(B.x1 - B.x0, B.z1 - B.z0) + 10), ox = size / 2 - (B.x0 + B.x1) / 2 * scale, oy = size / 2 - (B.z0 + B.z1) / 2 * scale, line = () => { ctx.beginPath(); F.PATH.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + x * scale, oy + z * scale)); ctx.closePath(); };
  ctx.fillStyle = '#4b86ad'; ctx.beginPath(); for (let a = 0; a < 6.283; a += .05) { let r = .5; const c = Math.cos(a) * LAKE.rx, s = Math.sin(a) * LAKE.rz; while (r < 1.5 && inLake(LAKE.x + c * r, LAKE.z + s * r) > 0) r += .02; ctx.lineTo(ox + (LAKE.x + c * r) * scale, oy + (LAKE.z + s * r) * scale); } ctx.fill();
  ctx.lineJoin = 'round'; line(); ctx.strokeStyle = '#1c1424'; ctx.lineWidth = 20; ctx.stroke(); line(); ctx.strokeStyle = '#f2f5fa'; ctx.lineWidth = 13; ctx.stroke();
  const a = beside(F.START, 9), b = beside(F.START, -9); ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ox + a[0] * scale, oy + a[1] * scale); ctx.lineTo(ox + b[0] * scale, oy + b[1] * scale); ctx.stroke();
  return { scale, ox, oy };
}

return async function build(group, renderer) {
  const T = await pictures(), lamps = [];
  terrain(group, T); lake(group, T); const trees = forest(group, T, renderer); rocks(group, T); const boxes = [], circles = []; furniture(group, lamps, boxes, circles); const fall = snowfall(group);
  // Rocket Bean billboards beside the road, turned towards the cars that come up to them.
  billboards(group, [[95, 1], [LEN * .17, -1], [LEN * .33, 1], [LEN * .60, -1], [LEN * .76, 1], [LEN * .93, -1]].map(([s, k]) => { const [x, z] = beside(s, k * (F.EDGE + 3.2)), [tx, tz] = dirAt(s); return [x, groundY(x, z), z, Math.atan2(tx, tz) + Math.PI + k * .3]; }), { w: 5.6, h: 2.9, foot: 1.7, boxes: F.OPEN ? boxes : null });
  // Orange plough sticks along the road and round the ice. They fly when hit, like the city's cones.
  const at = []; for (let s = 4; s < LEN - 4; s += 11) for (const k of [-1, 1]) { const [x, z] = beside(s, k * (HALF + .95)); if (inLake(x, z) < -4) at.push([x, z]); else if (k > 0 ? (s / 11 | 0) % 2 : (s / 11 | 0) % 2 === 0) at.push(beside(s, k * (HALF + 2.1))); }
  const stick = new THREE.CylinderGeometry(.022, .028, 1.9, 7, 6).translate(0, .85, 0), col = new Float32Array(stick.attributes.position.count * 3); for (let i = 0; i < col.length / 3; i++) { const y = stick.attributes.position.getY(i); col.set(y > 1.2 && y < 1.6 ? [.9, .9, .85] : [.95, .22, .03], i * 3); } stick.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const coneMesh = new THREE.InstancedMesh(stick, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), at.length); coneMesh.castShadow = true; coneMesh.frustumCulled = false; group.add(coneMesh);
  return { boxes, circles, cones: at.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY, bounds: F.BOUNDS, minimap, spawn: F.SPAWN, trees: trees.count,
    snow: true, outside: F.outside, deepSnow: F.deepSnow, onIce: F.onIce, track: F,
    mirrorNear: (x, z) => F.OPEN || inLake(x, z) > -34 || Math.hypot((x - LAKE.x) / (LAKE.rx + 60), (z - LAKE.z) / (LAKE.rz + 60)) < 1,
    onMirror: trees.flat,                              // reflections make do with the flat trees
    update(dt, x, z) { trees.near(x, z); fall(dt); } };
}
}
