// The derby arena: packed clay inside a ring of concrete, stands all round, cardboard boxes to smash, and three old cars that want to ram you.
import * as THREE from 'three';
import { surface, noiseTex } from './surfaces.js';
import { Pile, rgb } from './city-mesh.js';
import { buildTrees, trafficCones } from './city.js';
import { SOIL } from './finish.js';
import { clamp, lerp, rnd } from './maths.js';
import { railBoards, logoLine, paint as picture, BLACK, COPPER, CREAM } from './brand.js';
import { createDamage } from './damage.js';
import { createBoxes } from './derby-boxes.js';

const HW = 46, HD = 32, CR = 22, GL = v => v.toFixed(3);     // half the width, half the depth, and the round corners
// Metres past the wall; below zero inside.
export const outside = (x, z) => { const a = Math.abs(x) - HW + CR, b = Math.abs(z) - HD + CR; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - CR; };
// Round the wall, `out` metres behind it: x, z and the direction outwards.
const FLATX = 2 * (HW - CR), FLATZ = 2 * (HD - CR);
function ring(out) {
  const R = CR + out, arc = R * Math.PI / 2, LEN = 2 * FLATX + 2 * FLATZ + 4 * arc;
  return { LEN, at(s) { s = (s % LEN + LEN) % LEN; for (const [x, z, a, l] of [[0, 1, 0, FLATX], [1, 0, 1, FLATZ], [0, -1, 2, FLATX], [-1, 0, 3, FLATZ]]) {
    if (s < l) { const u = s - l / 2; return x ? [x * (HW + out), -x * u, x, 0] : [z * u, z * (HD + out), 0, z]; } s -= l;
    if (s < arc) { const t = Math.PI / 2 - a * Math.PI / 2 - s / R, c = Math.cos(t), q = Math.sin(t), cx = (a === 0 || a === 1 ? 1 : -1) * (HW - CR), cz = (a === 0 || a === 3 ? 1 : -1) * (HD - CR), [ux, uz] = [c, q]; return [(a === 0 ? HW - CR : a === 1 ? HW - CR : cx) + ux * R, (a === 0 ? HD - CR : cz) + uz * R, ux, uz]; } s -= arc; } return [0, HD + out, 0, 1]; } };
}

function clay() {
  return surface('derby-clay', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), `
    vec2 w = vW.xz; float flatUp = 1.; vec2 qa = abs(w) - vec2(${GL(HW - CR)}, ${GL(HD - CR)}); float edge = length(max(qa, 0.)) + min(max(qa.x, qa.y), 0.) - ${GL(CR)};
    vec4 big = texture2D(noiseTex, w / 47.), mid = texture2D(noiseTex, w / 7.3), fine = texture2D(noiseTex, w / 1.9), stone = texture2D(stoneTex, w / 1.7); float near = exp(-length(vViewPosition) * .035);
    // Ruts go round the arena, and across it where the cars charge.
    float lane = edge + (mid.r - .5) * 3.4 + (big.g - .5) * 7., rut = smoothstep(.55, .95, abs(sin(lane * 1.05))) * smoothstep(-19., -13., edge) * smoothstep(-1., -3.5, edge);
    float wild = smoothstep(.5, .9, abs(sin(dot(w, vec2(.53, .85)) * .8 + mid.g * 5. + big.r * 9.))) * smoothstep(-9., -15., edge); rut = max(rut, wild * .75);
    vec3 soil = mix(vec3(.165, .098, .058), vec3(.285, .185, .112), clamp(big.r * .55 + mid.b * .5, 0., 1.)); soil *= mix(1., (.55 + .8 * stone.a) * (.75 + .5 * fine.r), wNoise * (.45 + .55 * near));
    soil *= 1. - .40 * rut * wNoise; soil = mix(soil, vec3(.36, .255, .165), smoothstep(-2.6, -.3, edge) * .6 * (.5 + mid.g)); 
    diffuseColor.rgb *= soil;`, `
    { vec2 e = ((stone.rg * 2. - 1.) * 1.2 * near + (fine.rg - .5) * 1.5 * near + (mid.rg - .5) * .7 + vec2(cos(lane * 1.05), sin(lane * 1.05)) * .16 * rut) * wNormal; vec3 n = normalize(normalize(vWN) + vec3(e.x, 0., e.y)); normal = normalize((viewMatrix * vec4(n, 0.)).xyz); }`,
  'roughnessFactor = mix(.95, .72, rut * wRough);', 'outgoingLight += lampLight(vW) * diffuseColor.rgb;');
}
function meadow() {
  return surface('derby-grass', new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), `
    vec2 w = vW.xz; float flatUp = 1.; vec4 big = texture2D(noiseTex, w / 61.), mid = texture2D(noiseTex, w / 8.3), sm1 = texture2D(noiseTex, w / 1.7);
    vec3 grass = mix(vec3(.050, .078, .020), vec3(.110, .112, .036), big.g * .55 + mid.r * .45) * (.55 + .9 * sm1.b); float worn = 1. - smoothstep(66., 84., length(w * vec2(.86, 1.12)) + (mid.g - .5) * 18.); diffuseColor.rgb *= mix(grass, vec3(.19, .150, .105) * (.6 + .7 * sm1.r), worn);`, '', 'roughnessFactor = .95;', 'outgoingLight += lampLight(vW) * diffuseColor.rgb;');
}

function build(group, lamps) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .75, ...o }), paint = std({ vertexColors: true, side: THREE.DoubleSide }), R = rnd(77), M = new THREE.Matrix4(), c = new THREE.Color();
  const put = (g, m, { cast = true } = {}) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  { const o = put(new THREE.PlaneGeometry(2 * HW + 6, 2 * HD + 6, 24, 16).rotateX(-Math.PI / 2), clay(), { cast: false }); o.userData.ground = true; const g = put(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), meadow(), { cast: false }); g.position.y = -.05; g.userData.ground = true; }
  // The wall: concrete blocks with gaps, scraped and painted, Rocket Bean boards on every other one, and tyres on top here and there.
  { const W = ring(.42), n = Math.round(W.LEN / 3.02), wall = new Pile(), tones = [rgb(0x9b958a), rgb(0xa8a196), rgb(0x8d877d)], shape = new THREE.ExtrudeGeometry(new THREE.Shape([[-.42, 0], [-.42, .16], [-.20, .46], [-.14, 1.12], [.14, 1.12], [.20, .46], [.42, .16], [.42, 0]].map(p => new THREE.Vector2(...p))), { depth: 2.94, bevelEnabled: false }).translate(0, 0, -1.47);
    const boards = railBoards(1024, 256), hung = boards.map(() => []), tyre = new THREE.TorusGeometry(.29, .13, 8, 16).rotateX(Math.PI / 2), piles = [];
    for (let i = 0; i < n; i++) { const s = (i + .5) * W.LEN / n, [x, z, nx, nz] = W.at(s), turn = Math.atan2(-nz, nx); M.makeRotationY(turn).setPosition(x, 0, z); wall.add(shape, M, i % 6 === 0 ? rgb(0xcf734f, .8) : i % 6 === 3 ? rgb(0xe9e0d3, .75) : tones[Math.floor(R() * 3)]);
      if (i % 2) hung[(i >> 1) % 3].push(new THREE.Matrix4().makeRotationY(Math.atan2(-nx, -nz)).setPosition(x - nx * .235, .77, z - nz * .235)); if (i % 5 === 2) for (let k = 0; k < 3; k++) { const a = (k - 1) * .74; piles.push([x - nz * a + nx * .95, .13, z + nx * a + nz * .95], [x - nz * a + nx * .95, .39, z + nx * a + nz * .95], [x - nz * a + nx * .95, .65, z + nx * a + nz * .95]); } }
    put(wall.geometry(), paint); hung.forEach((list, k) => { const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.7, .60).rotateX(-.09), std({ map: boards[k], emissive: 0xffffff, emissiveMap: boards[k], emissiveIntensity: .12 }), list.length); list.forEach((m, i) => o.setMatrixAt(i, m)); o.frustumCulled = false; o.receiveShadow = true; group.add(o); });
    const o = new THREE.InstancedMesh(tyre, std({ color: 0x101012, roughness: .9 }), piles.length); piles.forEach((p, i) => o.setMatrixAt(i, M.makeTranslation(...p))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); }
  // Stands all round, in blocks with stairs between them, full of people.
  { const rows = 8, body = new THREE.CapsuleGeometry(.17, .38, 1, 6), head = new THREE.SphereGeometry(.115, 6, 4), who = [], p = new Pile(), grey = rgb(0x77736c), seats = [rgb(0x8e3a1c), rgb(0x2b2d33), rgb(0xb9aa92)], F = ring(4);
    const cut = Math.round(F.LEN / 2.1); for (let i = 0; i < cut; i++) { const mid = (i + .5) / cut, [mx, mz] = F.at(mid * F.LEN); if (Math.abs(mz) < 6.5 && mx > 0) continue;                               // the gate the cars come in by
      const block = Math.floor(i / 6), stairs = i % 6 === 5; for (let r = 0; r < rows; r++) { const a = ring(4 + r * .95), b = ring(4 + (r + 1) * .95), y = .9 + r * .52, corner = (q, u) => { const [x, z] = q.at(u * q.LEN); return [x, z]; }, u0 = i / cut, u1 = (i + 1) / cut; const A0 = corner(a, u0), A1 = corner(a, u1), B0 = corner(b, u0), B1 = corner(b, u1);
        p.quad([A0[0], y, A0[1]], [A1[0], y, A1[1]], [B1[0], y, B1[1]], [B0[0], y, B0[1]], stairs ? rgb(0xa09a8e) : seats[(block + (r >> 2)) % 3]); p.quad([A0[0], r ? y - .52 : 0, A0[1]], [A1[0], r ? y - .52 : 0, A1[1]], [A1[0], y, A1[1]], [A0[0], y, A0[1]], grey);
        if (!stairs) for (const t of [.2, .5, .8]) if (R() < .66) { const m = ring(4 + r * .95 + .5), [x, z] = m.at((i + t + (R() - .5) * .1) / cut * m.LEN); who.push([x, y, z, R()]); } }
      const T = ring(4 + rows * .95), [x0, z0] = T.at(i / cut * T.LEN), [x1, z1] = T.at((i + 1) / cut * T.LEN); p.quad([x0, 0, z0], [x1, 0, z1], [x1, 5.6, z1], [x0, 5.6, z0], rgb(i % 4 ? 0x5d5a55 : 0xb5613f)); }
    put(p.geometry(), paint);
    const A = new THREE.InstancedMesh(body, std({ color: 0xffffff }), who.length), B = new THREE.InstancedMesh(head, std({ color: 0xffffff }), who.length); who.forEach(([x, y, z, r], i) => { A.setMatrixAt(i, M.makeTranslation(x, y + .33, z)); A.setColorAt(i, c.setHSL((r * 13) % 1, (r * 29) % 1 < .5 ? .08 : .55, .06 + .30 * ((r * 47) % 1))); B.setMatrixAt(i, M.makeTranslation(x, y + .83, z)); B.setColorAt(i, c.setHSL(.06, .4, .18 + .32 * ((r * 71) % 1))); }); for (const o of [A, B]) { o.frustumCulled = false; o.receiveShadow = true; group.add(o); } }
  // Light masts, and a big sign over the gate.
  { const mast = new Pile(), bulbs = new Pile(); mast.at(new THREE.CylinderGeometry(.12, .24, 17, 8), 0, 8.5, 0, rgb(0x54575c)); mast.box(-2, 2, 16, 18, -.1, .1, rgb(0x2a2d33)); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) bulbs.box(-1.85 + i * .76, -1.25 + i * .76, 16.1 + j * .63, 16.6 + j * .63, .1, .16, [1, 1, 1]);
    const F = ring(13.5), at = [.06, .19, .31, .44, .56, .69, .81, .94].map(k => F.at(k * F.LEN)), A = new THREE.InstancedMesh(mast.geometry(), paint, at.length), B = new THREE.InstancedMesh(bulbs.geometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.9, 3.4) }), at.length);
    at.forEach(([x, z, nx, nz], i) => { M.makeRotationY(Math.atan2(-nx, -nz)).setPosition(x, 0, z); A.setMatrixAt(i, M); B.setMatrixAt(i, M); lamps.push({ x: x * .52, y: 11, z: z * .52 }); }); lamps.push({ x: 0, y: 12, z: 0 }); A.castShadow = true; A.frustumCulled = B.frustumCulled = false; group.add(A, B);
    const gate = new Pile(), black = rgb(0x161414), X = HW + 3.4; for (const k of [-1, 1]) gate.box(X - .4, X + .4, 0, 8.4, k * 7 - .4, k * 7 + .4, black); gate.box(X - .3, X + .3, 5.2, 8.4, -7, 7, black, { bottom: true }); for (let z = -6; z <= 6; z += 1.5) gate.box(X - .06, X + .06, 1.15, 3, z - .04, z + .04, rgb(0x8d9096)); gate.box(X - .06, X + .06, 2.9, 3.05, -6.6, 6.6, rgb(0x8d9096)); put(gate.geometry(), paint);
    const t = picture(2048, 440, (g, w, h) => { g.fillStyle = BLACK; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h * .33, h * .40, COPPER, CREAM); g.fillStyle = COPPER; g.font = 'italic 800 170px Saira, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DERBY', w / 2, h * .76); }), o = put(new THREE.PlaneGeometry(14, 3), std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35 }), { cast: false }); o.position.set(X - .33, 6.8, 0); o.rotation.y = -Math.PI / 2; }
  { const list = [], F = ring(22); for (let i = 0; i < 230; i++) { const [x, z, nx, nz] = F.at(R() * F.LEN), d = R() ** 1.4 * 75; list.push([x + nx * d, z + nz * d, 1.8 + R() * 1.5, R() * 6.28]); } buildTrees(group, list, { shared: {}, random: rnd(99), ground: () => -.1, hue: [.17, .12, .42, .15] }); }
}

// ---------- The other cars ----------
const MU = 7.2, HEALTH = 100, NAMES = ['Red', 'Blue', 'Yellow'], DOTS = ['#ff5a4a', '#4fb4ff', '#ffd54a'], POSTS = [[-36, 18, 2.0], [36, 20, -2.2], [30, -21, -.9]], wrapped = a => Math.atan2(Math.sin(a), Math.cos(a));
// env: { scene, hide, cars, look(), sound(), smoke, chips, flow, held(), online() }
export async function buildDerby(group, env) {
  const lamps = [], pause = () => new Promise(r => setTimeout(r)); build(group, lamps); await pause();
  let me = { x: -38, z: -16, h: 1.2, vx: 0, vz: 0 }, clock = 0;
  const boxes = createBoxes(group, { sound: (v, x, z, soft) => env.sound()?.box(v * clamp(1.15 - Math.hypot(x - me.x, z - me.z) / 60), soft, clamp(((x - me.x) * Math.cos(me.h) - (z - me.z) * Math.sin(me.h)) / -14, -.7, .7)), dust: (...a) => env.smoke.dust(...a) }); boxes.outside = outside;
  const bots = POSTS.map(([x, z, h], i) => ({ i, id: `bot${i}`, home: [x, z, h], models: {}, wheel: 0 }));
  function dress(b, id) {
    for (const m of Object.values(b.models)) m.car.visible = false; b.kind = id;
    if (!b.models[id]) { const m = b.models[id] = env.cars[id].build(), all = new Set(); m.y = m.body.position.y; m.car.traverse(q => { if (q.isMesh && q.material.isMeshStandardMaterial) all.add(q.material); }); m.shiny = [...all]; m.damage = createDamage(m, env.cars[id].size);
      const t = picture(256, 256, (g, w, h) => { g.fillStyle = DOTS[b.i]; g.beginPath(); g.arc(w / 2, h / 2, 122, 0, 7); g.fill(); g.fillStyle = BLACK; g.font = 'italic 800 190px Saira, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.i + 1, w / 2 - 6, h / 2 + 12); }), top = (m.car.updateMatrixWorld(true), new THREE.Raycaster(new THREE.Vector3(0, 5, -.35), new THREE.Vector3(0, -1, 0)).intersectObject(m.body, true)[0]?.point.y ?? env.cars[id].box[1] - .1);      // a number board on the roof tells them apart
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .03, 28), [new THREE.MeshStandardMaterial({ color: DOTS[b.i] }), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 }), new THREE.MeshStandardMaterial({ color: 0x111111 })]); s.position.set(0, top - m.y + .012, -.35); s.rotation.y = Math.PI / 2; m.body.add(s);
      group.add(m.car); env.hide.push(m.car); }
    b.model = b.models[id];
  }
  function spawn(b, x = b.home[0], z = b.home[1], h = b.home[2]) { Object.assign(b, { x, z, h, vx: 0, vz: 0, r: 0, u: 0, v: 0, steer: 0, gas: 0, spun: 0, hp: HEALTH, out: 0, calm: 0, stuck: 0, backing: 0, side: 1, mood: 1 + Math.random() * 2, slip: 0, fume: 0, target: null, ...env.cars[b.kind].size }); b.model.damage.repair(); b.model.car.visible = true; }
  // The rivals drive the cars you don't.
  function cast(mine) { const ids = ['e36', 'tourneo', 't2', 'e46'].filter(id => id !== mine).slice(0, 3); bots.forEach((b, i) => { if (b.kind !== ids[i]) dress(b, ids[i]); spawn(b); }); }

  function hurt(b, x, z, nx, nz, v, mine) {              // (nx, nz) points into the car
    if (v < 2.2) return; const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z; b.model.damage.hit(dx * c - dz * s, .56, dx * s + dz * c, nx * c - nz * s, nx * s + nz * c, v); env.chips.burst(x, .55, z, nx * 2, nz * 2, Math.min(9, Math.round(v))); for (let i = 0; i < Math.min(14, v * 1.3); i++) env.smoke.grit(x, .5, z, nx * 2, nz * 2);
    if (b.out) return; b.hp -= (v - 2) * (mine ? 5.2 : 1.6); if (mine) env.flow.ram(v);
    if (b.hp <= 0) { b.out = 9; env.sound()?.cheer(.9); if (mine) env.flow.wreck(`${NAMES[b.i]} is out`); }
  }
  function push(b, x, z, dx, dz) { b.vx += dx; b.vz += dz; b.r = clamp(b.r + ((z - b.z) * dx - (x - b.x) * dz) * .62, -4.5, 4.5); b.spun = Math.min(1.2, b.spun + Math.hypot(dx, dz) * .10); }

  function think(b, dt) {
    if (b.out || env.held()) { b.gas = 0; b.steer *= .9; return; } const s = Math.sin(b.h), c = Math.cos(b.h);
    if ((b.mood -= dt) < 0 || !b.target) { b.mood = 3 + Math.random() * 3; const hunting = bots.filter(o => o !== b && o.target === 'you' && !o.out).length; b.target = hunting < (Math.random() < .3 ? 2 : 1) && Math.random() < .7 ? 'you' : Math.random() < .5 ? bots[(b.i + 1 + (Math.random() * 2 | 0)) % 3] : 'boxes'; if (b.target === 'boxes') { const left = boxes.all.filter(q => q.state !== 2 && q.y < 1), q = left[Math.random() * left.length | 0]; b.spot = q ? { x: q.x, z: q.z, vx: 0, vz: 0 } : null; } }
    const t = b.target === 'you' ? me : b.target === 'boxes' ? b.spot ?? me : b.target.out ? me : b.target, dist = Math.hypot(t.x - b.x, t.z - b.z), lead = clamp(dist / 16, 0, 1.1); let tx = t.x + t.vx * lead, tz = t.z + t.vz * lead; if (b.target === 'boxes' && dist < 3) b.target = null;
    if (outside(b.x + s * 8, b.z + c * 8) > -2.5 && dist > 7) { tx = b.x * .3; tz = b.z * .3; }
    const e = wrapped(Math.atan2(tx - b.x, tz - b.z) - b.h);
    if (b.backing > 0) { b.backing -= dt; b.gas = -1; b.steer = clamp(-e * 1.5, -1, 1); if (outside(b.x - s * 4, b.z - c * 4) > -1) b.backing = 0; return; }
    b.steer = clamp(e * 2.2, -1, 1); b.gas = Math.abs(e) > 1.9 && b.u > 5 ? .1 : 1; b.stuck = Math.abs(b.u) < 1 ? b.stuck + dt : 0; if (b.stuck > .7) { b.stuck = 0; b.backing = .9 + Math.random() * .8; }
  }
  function drive(b, dt) {
    const s = Math.sin(b.h), c = Math.cos(b.h); let u = b.vx * s + b.vz * c, v = b.vx * c - b.vz * s; b.spun = Math.max(0, b.spun - dt); b.calm = Math.max(0, b.calm - dt); const hold = 1 - .7 * clamp(b.spun), top = b.gas < 0 ? 7 : 15.5;
    if (b.gas) u += b.gas * 6.4 * (.55 + .45 * clamp(b.hp / HEALTH)) * clamp(1 - Math.abs(u) / top * (Math.sign(u) === Math.sign(b.gas) ? 1 : 0)) * dt * (1 + (Math.sign(u) !== Math.sign(b.gas) ? .6 : 0)); u *= Math.exp(-(b.out ? 2.2 : .10) * dt); const stop = Math.min(Math.abs(v), MU * hold * dt); b.slip = Math.abs(v); v -= Math.sign(v) * stop;
    const want = clamp(u * Math.tan(b.steer * .52) / 2.55, -1, 1) * Math.min(Math.abs(u * Math.tan(b.steer * .52) / 2.55), MU / Math.max(2, Math.abs(u))) || 0, goal = Math.sign(u * b.steer) * Math.min(Math.abs(u * Math.tan(b.steer * .52) / 2.55), MU / Math.max(2, Math.abs(u))); b.r += ((want === 0 && !b.steer ? 0 : goal) - b.r) * Math.min(1, dt * (b.out ? 2.5 : 6 * hold)); b.u = u; b.v = v;
    b.vx = s * u + c * v; b.vz = c * u - s * v; b.x += b.vx * dt; b.z += b.vz * dt; b.h += b.r * dt;
    // Against the wall: the corner that is in deepest.
    let most = 0, hit = null; const S = Math.sin(b.h), C = Math.cos(b.h); for (const l of [-b.half, b.half]) for (const f of [b.front, b.back]) { const x = b.x + f * S + l * C, z = b.z + f * C - l * S, d = outside(x, z); if (d > most) { most = d; hit = [x, z]; } }
    if (hit) { const [x, z] = hit, gx = outside(x + .3, z) - outside(x - .3, z), gz = outside(x, z + .3) - outside(x, z - .3), g = Math.hypot(gx, gz) || 1, nx = -gx / g, nz = -gz / g; b.x += nx * most; b.z += nz * most; const into = -(b.vx * nx + b.vz * nz); if (into > 0) { b.vx += nx * into * 1.25; b.vz += nz * into * 1.25; b.r *= .7; if (into > 4) { hurt(b, x, z, nx, nz, into * .7, false); loud(into, x, z, 'wall'); } } }
  }
  const loud = (v, x, z, on) => env.sound()?.hit(clamp(v / 15) * clamp(1.1 - Math.hypot(x - me.x, z - me.z) / 55), on);
  function clash(a, b) {                                 // two rivals: three circles along each car
    if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) return; let most = 0, hit = null; const rows = o => [o.front - o.half, (o.front + o.back) / 2, o.back + o.half].map(f => [o.x + f * Math.sin(o.h), o.z + f * Math.cos(o.h)]);
    for (const [ax, az] of rows(a)) for (const [bx, bz] of rows(b)) { const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 1e-3, deep = a.half + b.half - d; if (deep > most) { most = deep; hit = [ax - dx / d * a.half, az - dz / d * a.half, dx / d, dz / d]; } } if (!hit) return;
    const [x, z, nx, nz] = hit; a.x += nx * most / 2; a.z += nz * most / 2; b.x -= nx * most / 2; b.z -= nz * most / 2; const into = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz); if (into <= 0) return; const j = into * .62; push(a, x, z, nx * j, nz * j); push(b, x, z, -nx * j, -nz * j); if (into > 3) { hurt(a, x, z, nx, nz, into, false); hurt(b, x, z, -nx, -nz, into, false); loud(into, x, z, 'car'); for (const q of [a, b]) if (!q.out && Math.random() < .5) q.backing = .8; }
  }
  const busy = () => !env.online();                      // with friends in the arena the rivals stay away
  const cones = [[-43, -6], [-43, 6], [43, -9], [43, 9], [-12, -29.5], [12, -29.5], [-12, 29.5], [12, 29.5]], coneMesh = trafficCones(cones.length); group.add(coneMesh);

  const derby = {
    boxes, bots, cast,
    reset(mine) { boxes.reset(); cast(mine); clock = 0; },
    // Outlines of the rivals for the player's own bumps, and the other half of such a bump.
    solids: () => busy() ? bots.map(b => ({ id: b.id, bot: b, shaken: b.calm > 0, x: b.x, y: 0, z: b.z, h: b.h, vx: b.vx, vz: b.vz, half: b.half, front: b.front, back: b.back })) : [],
    // A bump counts for points only when you drove into them.
    shove(id, [x, z, dx, dz]) { const b = bots.find(q => q.id === id), v = Math.hypot(dx, dz); if (!b || v < .01) return; b.calm = .22; push(b, x, z, dx, dz); hurt(b, x, z, dx / v, dz / v, v * 1.9, (me.vx * dx + me.vz * dz) / v > 2); if (b.target === 'you' && !b.out) b.backing = .7 + Math.random() * .7; else if (!b.out && Math.random() < .5) b.target = 'you'; },
    // Every 1/120 s. Gives back the share of the player's speed that the boxes took.
    step(dt, car, size) {
      clock += dt; const s = Math.sin(car.h), c = Math.cos(car.h); me = { x: car.x, z: car.z, h: car.h, vx: s * car.u + c * car.v, vz: c * car.u - s * car.v }; const hit = boxes.meet({ ...me, r: car.r, half: size.half, front: size.front, back: size.back }); if (hit.n) env.flow.smash(hit.n);
      if (busy()) { for (const b of bots) { think(b, dt); drive(b, dt); const q = boxes.meet(b); b.vx *= 1 - q.took; b.vz *= 1 - q.took; } clash(bots[0], bots[1]); clash(bots[1], bots[2]); clash(bots[0], bots[2]);
        for (const b of bots) if (b.out && (b.out -= dt) <= 0) { const spots = [...POSTS, [-36, -18, 1.1]].filter(([x, z]) => Math.hypot(x - me.x, z - me.z) > 18 && bots.every(o => o === b || Math.hypot(o.x - x, o.z - z) > 6)); if (spots.length) { const q = spots[Math.random() * spots.length | 0]; spawn(b, ...q); } else b.out = .5; } }
      boxes.step(dt); if (boxes.refill(dt)) env.flow.fresh(); return hit.took;
    },
    dots: () => busy() ? bots.map(b => [b.x, b.z, b.out ? '#777' : DOTS[b.i]]) : [],
    boxDots: () => boxes.all.filter(b => b.state !== 2).map(b => [b.x, b.z]),
  };
  cast('e46'); boxes.reset();
  return {
    boxes: [], circles: [], cones: cones.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY: () => 0, bounds: { x0: -HW - 2, x1: HW + 2, z0: -HD - 2, z1: HD + 2 }, spawn: { x: -38, z: -16, h: 1.17 }, gridWidth: -6, noGrid: true,
    dry: true, crowds: [[0, 0]], under: () => 3, outside, derby, mirrorNear: () => false,
    minimap(ctx, size) { const scale = size / (2 * HW + 14), o = size / 2; ctx.beginPath(); ctx.roundRect(o - HW * scale, o - HD * scale, 2 * HW * scale, 2 * HD * scale, CR * scale); ctx.fillStyle = '#6b4a30cc'; ctx.fill(); ctx.strokeStyle = '#1c1424'; ctx.lineWidth = 13; ctx.stroke(); ctx.strokeStyle = '#d9d6d2'; ctx.lineWidth = 7; ctx.stroke(); return { scale, ox: o, oy: o }; },
    update(dt) {
      boxes.draw(); const on = busy(), look = env.look();
      for (const b of bots) { const m = b.model; m.car.visible = on; if (!on) continue; m.car.position.set(b.x, 0, b.z); m.car.rotation.set(0, b.h, 0); m.body.rotation.z += (clamp(-b.v * .02 + b.r * b.u * .004, -.07, .07) - m.body.rotation.z) * Math.min(1, dt * 8); m.body.rotation.x += (clamp(-b.gas * .02, -.03, .03) - m.body.rotation.x) * Math.min(1, dt * 6);
        b.wheel += b.u / env.cars[b.kind].wheel * dt; m.wheels.forEach((w, i) => { w.spin.rotation.x = b.wheel; if (i < 2) w.pivot.rotation.y = b.steer * .5; }); m.helm.rotation.z = -b.steer * 1.6; m.glow.value += ((b.gas < 0 && b.u > 1 ? 1 : 0) - m.glow.value) * Math.min(1, dt * 20); m.finish.update(dt, { brake: b.gas < 0 && b.u > 1 ? 1 : 0, speed: Math.abs(b.u), soil: .02 * Math.min(1, Math.abs(b.u) / 18), tint: SOIL.dust });
        if (look) for (const q of m.shiny) if (q.envMap !== look) { q.envMap = look; q.needsUpdate = true; }
        if (!(dt > 0)) continue; const s = Math.sin(b.h), c = Math.cos(b.h); b.fume += (b.out ? 26 : b.hp < 45 ? 9 : 0) * dt; while (b.fume > 1) { b.fume--; env.smoke.puff(b.x + s * 1.5 + (Math.random() - .5) * .6, .95, b.z + c * 1.5 + (Math.random() - .5) * .6, b.vx * .4, b.vz * .4, b.out ? .30 : .14); }
        if (Math.random() < (Math.abs(b.u) + b.slip * 2) * dt * 1.3) env.smoke.dust(b.x - s * 1.4 + (Math.random() - .5) * 1.4, .15, b.z - c * 1.4 + (Math.random() - .5) * 1.4, b.vx * .35, .8, b.vz * .35, .10 + Math.min(.14, b.slip * .02)); }
    },
  };
}
