// Four giant Kalerm X460 coffee machines in the derby arena. Drive into one and it blows up: a ball of fire, black smoke, flying panels, and a push for everything near it.
// After a while a new one stands in its place.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { paint as picture } from './brand.js';
import { noiseTex } from './surfaces.js';
import { SUN_GLSL, WARM, DIM } from './sky.js';
import { clamp } from './maths.js';

const W = 1.9, D = 2.7, H = 2.8, REACH = 10, BURN = 8, BACK = 20;       // five times the real one: 38 by 54 by 56 cm
const FONT = 'Saira, "Arial Narrow", Arial, sans-serif', rand = (a, b) => a + (b - a) * Math.random();

function machine() {
  const p = new Pile(), black = rgb(0x121316), soft = rgb(0x26282d), steel = rgb(0xa9adb3), M = new THREE.Matrix4();
  p.box(-W / 2 - .12, W / 2 + .12, 0, .16, -D / 2 - .12, D / 2 + .12, rgb(0x7d5b36)); p.box(-W / 2, W / 2, .2, .62, -D / 2, D / 2, black, { bottom: true }); p.box(-W / 2 + .1, W / 2 - .1, .62, .68, D / 2 - 1.05, D / 2 - .06, steel);   // pallet, foot and drip tray
  p.box(-W / 2, W / 2, .62, H, -D / 2, D / 2 - 1.1, black); p.box(-W / 2, W / 2, 1.5, H, D / 2 - 1.1, D / 2 - .25, black, { bottom: true }); for (const s of [-1, 1]) { p.box(s * (W / 2 - .06) - .07, s * (W / 2 - .06) + .07, .62, H, D / 2 - 1.1, D / 2 - .22, soft); }
  p.box(-.34, .34, 1.12, 1.52, D / 2 - .85, D / 2 - .45, steel, { bottom: true }); for (const x of [-.12, .12]) p.at(new THREE.CylinderGeometry(.045, .035, .16, 10), x, 1.06, D / 2 - .65, soft);
  p.at(new THREE.CylinderGeometry(.24, .17, .46, 20), 0, .92, D / 2 - .62, rgb(0xf4efe6)); p.at(new THREE.CylinderGeometry(.215, .215, .02, 20), 0, 1.13, D / 2 - .62, rgb(0x3a1c0c));      // a cup under the spout
  for (const x of [-.46, .46]) { p.box(x - .38, x + .38, H, H + .48, -D / 2 + .3, D / 2 - 1.2, rgb(0x5a3318)); p.box(x - .42, x + .42, H + .48, H + .58, -D / 2 + .26, D / 2 - 1.16, soft); } M.identity(); return p.geometry();
}
const side = () => picture(1024, 1024 * H / D | 0, (g, w, h) => { g.fillStyle = '#121316'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f1'; g.font = `800 250px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kalerm', w / 2, h * .40, w * .92); g.fillStyle = '#cf734f'; g.fillRect(w * .06, h * .56, w * .88, 10); g.fillStyle = '#c9ccd0'; g.font = `700 130px ${FONT}`; g.fillText('X460', w / 2, h * .68); });
const screen = () => picture(640, 460, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#1b2430'); q.addColorStop(1, '#3a2416'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.fillText('Kalerm', w / 2, 54); ['Espresso', 'Latte', 'Flat white', 'Mocha', 'Lungo', 'Hot water'].forEach((t, i) => { const x = w * (.18 + (i % 3) * .32), y = h * (.36 + (i / 3 | 0) * .40); g.fillStyle = ['#6b3a1c', '#c89560', '#e6d2b4', '#4a2614', '#8a5228', '#9fc3d8'][i]; g.beginPath(); g.moveTo(x - 46, y - 40); g.lineTo(x + 46, y - 40); g.lineTo(x + 34, y + 36); g.lineTo(x - 34, y + 36); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.beginPath(); g.arc(x + 48, y - 8, 17, -1.4, 1.4); g.stroke(); g.fillStyle = '#fff'; g.font = `600 26px ${FONT}`; g.fillText(t, x, y + 72); }); });

// Fire and black smoke in one cloud of points: fire adds light, smoke covers.
function createBlaze(max = 760) {
  const pos = new Float32Array(max * 3), look = new Float32Array(max * 4), vel = new Float32Array(max * 3), life = new Float32Array(max), span = new Float32Array(max).fill(1), from = new Float32Array(max), to = new Float32Array(max), kind = new Uint8Array(max), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 4));        // size, age 0..1 (2 = off), seed, kind
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { scale: { value: 800 }, noiseTex: { value: noiseTex } },
    vertexShader: `attribute vec4 look; uniform float scale; varying vec4 v; void main(){ v = look; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = look.y > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * p; gl_PointSize = min(look.x * scale / max(.3, -p.z), 1000.); }`,
    fragmentShader: `uniform sampler2D noiseTex; varying vec4 v; void main(){ vec2 q = gl_PointCoord - .5; q.y = -q.y; float r = length(q) * 2.; if (r > 1.) discard; float t = v.y;
      if (v.w > 1.5) { float a = (1. - r) * (1. - t); gl_FragColor = vec4(vec3(9., 3.6, .7) * a, 0.); return; }                       // sparks
      float an = v.z * 6.283 + (v.z - .5) * 2.4 * t, cs = cos(an), sn = sin(an); vec2 w = mat2(cs, -sn, sn, cs) * q; float n = texture2D(noiseTex, w * .5 + v.z + vec2(0., -t * .22)).r * .6 + texture2D(noiseTex, w * 1.3 + v.z * 1.7).g * .4, body = smoothstep(1., .1, r + (n - .5) * 1.3);
      if (v.w < .5) { float heat = body * (1. - t) * (1. - t); vec3 c = mix(vec3(1.6, .16, .01), mix(vec3(6., 1.7, .16), vec3(10., 6., 2.2), smoothstep(.55, 1., heat)), smoothstep(.08, .5, heat)); float a = body * smoothstep(1., .55, t); gl_FragColor = vec4(c * a * (.35 + n), a * .35 * t); return; }
      vec3 sunV = normalize((viewMatrix * vec4(${SUN_GLSL}, 0.)).xyz), nrm = normalize(vec3(q * 2. + (n - .5), .6)); float lit = clamp(dot(nrm, sunV) * .5 + .5, 0., 1.), a = body * smoothstep(0., .08, t) * pow(1. - t, 1.3) * .82;
      vec3 c = vec3(.035, .033, .036) * ${DIM} * (.6 + n) + vec3(.085, .066, .052) * ${WARM} * lit + vec3(1.5, .38, .04) * smoothstep(.22, 0., t) * n; gl_FragColor = vec4(c * a, a); }` });
  const points = new THREE.Points(g, mat), size = new THREE.Vector2(); points.frustumCulled = false; points.renderOrder = 6; for (let i = 0; i < max; i++) look[i * 4 + 1] = 2;
  points.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.getDrawingBufferSize(size).y; mat.uniforms.scale.value = h * cam.projectionMatrix.elements[5] / 2; mat.uniformsNeedUpdate = true; };
  let next = 0, alive = 0; const add = (k, x, y, z, vx, vy, vz, secs, a, b) => { const i = next; next = (next + 1) % max; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = span[i] = secs; from[i] = a; to[i] = b; kind[i] = k; look.set([a, 0, Math.random(), k], i * 4); alive = Math.max(alive, secs); };
  return { points,
    fire: (x, y, z, vx, vy, vz, secs, a, b) => add(0, x, y, z, vx, vy, vz, secs, a, b), smoke: (x, y, z, vx, vy, vz, secs, a, b) => add(1, x, y, z, vx, vy, vz, secs, a, b), spark: (x, y, z, vx, vy, vz, secs) => add(2, x, y, z, vx, vy, vz, secs, .16, .05),
    clear() { life.fill(0); for (let i = 0; i < max; i++) look[i * 4 + 1] = 2; alive = .01; },
    update(dt) { if (alive <= 0 || !(dt > 0)) return; alive -= dt; for (let i = 0; i < max; i++) { if (life[i] <= 0) { look[i * 4 + 1] = 2; continue; } life[i] -= dt; const k = kind[i], t = 1 - Math.max(0, life[i]) / span[i], slow = Math.exp(-(k === 2 ? .5 : k ? 1.1 : 2.6) * dt), j = i * 3; vel[j] *= slow; vel[j + 2] *= slow; vel[j + 1] = k === 2 ? vel[j + 1] - 11 * dt : vel[j + 1] * slow + (k ? 1.5 : 2.6) * dt; pos[j] += vel[j] * dt + (k === 1 ? .5 * t * dt : 0); pos[j + 1] = Math.max(.05, pos[j + 1] + vel[j + 1] * dt); pos[j + 2] += vel[j + 2] * dt; look[i * 4] = from[i] + (to[i] - from[i]) * Math.sqrt(t); look[i * 4 + 1] = life[i] <= 0 ? 2 : t; }
      g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true; } };
}

// places: [x, z, turn]. fight: the derby they stand in. env.shock(x, z, dx, dz) pushes the player's car.
export function createMachines(group, env, fight, places) {
  const geo = machine(), body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .15 }), burnt = new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: 1 }), S = side(), label = new THREE.MeshStandardMaterial({ map: S, emissive: 0xffffff, emissiveMap: S, emissiveIntensity: .4, roughness: .35 }), Q = screen(), shine = new THREE.MeshStandardMaterial({ map: Q, emissive: 0xffffff, emissiveMap: Q, emissiveIntensity: 1.3, roughness: .2 });
  const blaze = createBlaze(); group.add(blaze.points); env.hide.push(blaze.points);
  const round = (inner, outer) => picture(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), light = round('#ffffff', '#000000'), soot = round('rgba(0,0,0,.95)', 'rgba(0,0,0,0)'), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const all = places.map(([x, z, turn]) => {
    const car = new THREE.Group(), whole = new THREE.Group(), wreck = new THREE.Group(); car.position.set(x, 0, z); car.rotation.y = turn; car.add(whole, wreck); group.add(car); const add = (g, m, to) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    add(geo, body, whole); for (const s of [-1, 1]) { const o = add(new THREE.PlaneGeometry(D - 1.1, H - .72), label, whole); o.rotation.y = s * Math.PI / 2; o.scale.x = (D - .12) / (D - 1.1); o.position.set(s * (W / 2 + .035), .66 + (H - .72) / 2, 0); } { const o = add(new THREE.PlaneGeometry(W - .1, (W - .1) * (H - .72) / (D - .1)), label, whole); o.rotation.y = Math.PI; o.position.set(0, 1.75, -D / 2 - .02); const q = add(new THREE.PlaneGeometry(1.5, 1.08), shine, whole); q.position.set(0, 2.12, D / 2 - .22); }
    const o = add(geo, burnt, wreck); o.scale.set(1.08, .42, 1.05); o.rotation.set(.07, .2, -.09); wreck.visible = false;
    const glow = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: light, color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })), mark = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: soot, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); glow.scale.set(26, 1, 26); mark.scale.set(8.5, 1, 8.5); glow.position.set(x, .03, z); mark.position.set(x, .02, z); mark.renderOrder = 1; glow.renderOrder = 2; group.add(mark, glow);
    return { x, z, whole, wreck, glow, mark, since: -1, flash: 0, puff: 0 };
  });
  // Panels, cups and hoppers that fly off.
  const bits = [], plates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .05, 1), new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: .5, metalness: .3 }), 36), A = new THREE.Object3D(); plates.castShadow = true; plates.frustumCulled = false; plates.count = 0; group.add(plates); let slot = 0, me = { x: 0, z: 0, h: 0 };

  function explode(m, mine) {
    m.since = 0; m.flash = 1; m.whole.visible = false; m.wreck.visible = true; const { x, z } = m, near = clamp(1.15 - Math.hypot(x - me.x, z - me.z) / 130, .12, 1); env.sound()?.blast(near, clamp(((x - me.x) * Math.cos(me.h) - (z - me.z) * Math.sin(me.h)) / -18, -.7, .7));
    for (let i = 0; i < 74; i++) { const a = rand(0, 6.28), r = rand(0, 1.3), v = rand(2, 11) * (i % 3 ? 1 : .4); blaze.fire(x + Math.cos(a) * r, rand(.3, 2.6), z + Math.sin(a) * r, Math.cos(a) * v, rand(1, 10), Math.sin(a) * v, rand(.45, 1.25), rand(1, 2), rand(3.4, 6.2)); }
    for (let i = 0; i < 40; i++) { const a = rand(0, 6.28), v = rand(.6, 5); blaze.smoke(x + Math.cos(a), rand(.6, 3.4), z + Math.sin(a), Math.cos(a) * v, rand(1.5, 7), Math.sin(a) * v, rand(2.4, 5.6), rand(1.2, 2.2), rand(5, 9)); }
    for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), v = rand(4, 17); blaze.spark(x, rand(.5, 2), z, Math.cos(a) * v, rand(4, 15), Math.sin(a) * v, rand(.7, 2)); }
    for (let i = 0; i < 9; i++) { const a = rand(0, 6.28), v = rand(3, 10); bits[slot] = { x: x + Math.cos(a) * .7, y: rand(.6, 2.6), z: z + Math.sin(a) * .7, vx: Math.cos(a) * v, vy: rand(5, 13), vz: Math.sin(a) * v, a: rand(0, 6), b: rand(0, 6), w: rand(-11, 11), sx: rand(.4, 1.5), sz: rand(.3, 1.1), life: rand(12, 17) }; slot = (slot + 1) % 36; }
    env.chips.burst(x, 1.4, z, 0, 0, 22); const n = fight.blast(x, z, REACH, mine); if (mine) env.flow.blast(n);
    const dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz) || 1; if (d < REACH && !env.held()) { const v = 1.2 + 4.6 * (1 - d / REACH); env.shock(me.x - dx / d * Math.min(d, 1.9), me.z - dz / d * Math.min(d, 1.9), dx / d * v, dz / d * v); } env.quake?.(near);
  }
  // Does this car touch the machine? The nearest point of its outline to the middle.
  const touch = (m, c) => { const dx = m.x - c.x, dz = m.z - c.z; if (dx * dx + dz * dz > 22) return false; const s = Math.sin(c.h), k = Math.cos(c.h), l = dx * k - dz * s, f = dx * s + dz * k; return Math.hypot(l - clamp(l, -c.half, c.half), f - clamp(f, c.back, c.front)) < 1.28; };
  return {
    all, explode,
    reset() { blaze.clear(); bits.length = 0; for (const m of all) { m.since = -1; m.flash = 0; m.whole.visible = true; m.wreck.visible = false; m.whole.position.y = 0; } },
    step(car, size) { me = { x: car.x, z: car.z, h: car.h, ...size }; for (const m of all) { if (m.since >= 0) continue; if (touch(m, me)) explode(m, true); else for (const b of fight.solids()) if (touch(m, b)) { explode(m, false); break; } } },
    dots: () => all.filter(m => m.since < 0).map(m => [m.x, m.z, '#ff8a1e']),
    update(dt) {
      for (const m of all) { m.flash *= Math.exp(-dt * 3.2); const hot = m.since >= 0 && m.since < BURN ? clamp((BURN - m.since) / 3) : 0; m.glow.material.color.setRGB(1, .42, .1).multiplyScalar(m.flash * 5 + hot * (.42 + .12 * Math.sin(m.since * 23) + .08 * Math.sin(m.since * 41))); m.glow.visible = m.flash > .01 || hot > 0; m.mark.material.opacity = m.since < 0 ? 0 : clamp((BACK + 1 - m.since) / 2) * .85; m.mark.visible = m.since >= 0;
        if (m.whole.visible && m.whole.position.y > 0) { m.whole.position.y = Math.max(0, m.whole.position.y - dt * 9); if (m.whole.position.y === 0) for (let i = 0; i < 16; i++) env.smoke.dust(m.x + rand(-1.4, 1.4), .2, m.z + rand(-1.4, 1.4), rand(-3, 3), .8, rand(-3, 3), .18); }
        if (m.since < 0 || !(dt > 0)) continue; m.since += dt; m.puff += dt * (m.since < BURN ? 26 * Math.max(.3, hot) : m.since < BURN + 6 ? 5 : 0);
        while (m.puff > 1) { m.puff--; const x = m.x + rand(-.8, .8), z = m.z + rand(-1, 1); if (m.since < BURN && Math.random() < .68) blaze.fire(x, rand(.5, 1.1), z, rand(-.4, .4), rand(1.2, 3.2), rand(-.4, .4), rand(.4, .95), rand(.7, 1.2), rand(.9, 2)); else blaze.smoke(x, rand(1.1, 1.9), z, rand(-.5, .5), rand(1.8, 3.4), rand(-.5, .5), rand(2.5, 5), rand(.7, 1.2), rand(3, 5.2)); }
        if (m.since > BACK && Math.hypot(m.x - me.x, m.z - me.z) > 9) { m.since = -1; m.whole.visible = true; m.wreck.visible = false; m.whole.position.y = 7; } }
      blaze.update(dt); let n = 0; for (const b of bits) { if (!b || b.life <= 0) continue; b.life -= dt; if (b.vy !== 0 || b.y > .05) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; if (Math.random() < dt * 9 && b.y > .3) blaze.smoke(b.x, b.y, b.z, 0, .5, 0, .9, .25, .9); if (b.y < .04) { b.y = .04; b.vx *= .5; b.vz *= .5; b.w *= .35; b.vy = b.vy < -2 ? -b.vy * .28 : 0; if (b.vy === 0) b.a = Math.round(b.a / Math.PI) * Math.PI; } } A.position.set(b.x, b.y, b.z); A.rotation.set(b.a, b.b, 0); A.scale.set(b.sx, 1, b.sz).multiplyScalar(clamp(b.life)); A.updateMatrix(); plates.setMatrixAt(n++, A.matrix); } plates.count = n; plates.instanceMatrix.needsUpdate = true;
    },
  };
}
