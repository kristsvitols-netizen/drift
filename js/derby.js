// The derby arena: packed clay inside a ring of concrete, stands all round, and in the middle the brick roastery with gates to drive through.
import * as THREE from 'three';
import { surface, noiseTex } from './surfaces.js';
import { Pile, rgb } from './city-mesh.js';
import { buildTrees, trafficCones } from './city.js';
import { rnd } from './maths.js';
import { railBoards, logoLine, paint as picture, BLACK, COPPER, CREAM } from './brand.js';
import { stacker } from './derby-boxes.js';
import { createFight, wayfinder } from './derby-fight.js';
import { buildStation } from './stations.js';
import { createMachines } from './kalerm.js';
import { buildHall, hallBoxes, hallPosts, hallNodes, inHall, HALL } from './derby-hall.js';

const HW = 82, HD = 58, CR = 34, GL = v => v.toFixed(3);     // half the width, half the depth, and the round corners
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
    vec3 grass = mix(vec3(.050, .078, .020), vec3(.110, .112, .036), big.g * .55 + mid.r * .45) * (.55 + .9 * sm1.b); float worn = 1. - smoothstep(108., 128., length(w * vec2(.86, 1.12)) + (mid.g - .5) * 18.); diffuseColor.rgb *= mix(grass, vec3(.19, .150, .105) * (.6 + .7 * sm1.r), worn);`, '', 'roughnessFactor = .95;', 'outgoingLight += lampLight(vW) * diffuseColor.rgb;');
}

function build(group, lamps) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .75, ...o }), paint = std({ vertexColors: true, side: THREE.DoubleSide }), R = rnd(77), M = new THREE.Matrix4(), c = new THREE.Color();
  const put = (g, m, { cast = true } = {}) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  { const o = put(new THREE.PlaneGeometry(2 * HW + 6, 2 * HD + 6, 32, 24).rotateX(-Math.PI / 2), clay(), { cast: false }); o.userData.ground = true; const g = put(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), meadow(), { cast: false }); g.position.y = -.05; g.userData.ground = true; }
  // The wall: concrete blocks with gaps, scraped and painted, Rocket Bean boards on every other one, and tyres on top here and there.
  { const W = ring(.42), n = Math.round(W.LEN / 3.02), wall = new Pile(), tones = [rgb(0x9b958a), rgb(0xa8a196), rgb(0x8d877d)], shape = new THREE.ExtrudeGeometry(new THREE.Shape([[-.42, 0], [-.42, .16], [-.20, .46], [-.14, 1.12], [.14, 1.12], [.20, .46], [.42, .16], [.42, 0]].map(p => new THREE.Vector2(...p))), { depth: 2.94, bevelEnabled: false }).translate(0, 0, -1.47);
    const boards = railBoards(1024, 256), hung = boards.map(() => []), tyre = new THREE.TorusGeometry(.29, .13, 8, 16).rotateX(Math.PI / 2), piles = [];
    for (let i = 0; i < n; i++) { const s = (i + .5) * W.LEN / n, [x, z, nx, nz] = W.at(s), turn = Math.atan2(-nz, nx); M.makeRotationY(turn).setPosition(x, 0, z); wall.add(shape, M, i % 6 === 0 ? rgb(0xcf734f, .8) : i % 6 === 3 ? rgb(0xe9e0d3, .75) : tones[Math.floor(R() * 3)]);
      if (i % 2) hung[(i >> 1) % 3].push(new THREE.Matrix4().makeRotationY(Math.atan2(-nx, -nz)).setPosition(x - nx * .235, .77, z - nz * .235)); if (i % 5 === 2) for (let k = 0; k < 3; k++) { const a = (k - 1) * .74; piles.push([x - nz * a + nx * .95, .13, z + nx * a + nz * .95], [x - nz * a + nx * .95, .39, z + nx * a + nz * .95], [x - nz * a + nx * .95, .65, z + nx * a + nz * .95]); } }
    put(wall.geometry(), paint); hung.forEach((list, k) => { const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.7, .60).rotateX(-.09), std({ map: boards[k], emissive: 0xffffff, emissiveMap: boards[k], emissiveIntensity: .12 }), list.length); list.forEach((m, i) => o.setMatrixAt(i, m)); o.frustumCulled = false; o.receiveShadow = true; group.add(o); });
    const o = new THREE.InstancedMesh(tyre, std({ color: 0x101012, roughness: .9 }), piles.length); piles.forEach((p, i) => o.setMatrixAt(i, M.makeTranslation(...p))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); }
  // Stands all round, in blocks with stairs between them, full of people.
  { const rows = 8, body = new THREE.CapsuleGeometry(.17, .38, 1, 6), head = new THREE.SphereGeometry(.115, 6, 4), who = [], p = new Pile(), grey = rgb(0x77736c), seats = [rgb(0x8e3a1c), rgb(0x2b2d33), rgb(0xb9aa92)], F = ring(4);
    const cut = Math.round(F.LEN / 2.1); for (let i = 0; i < cut; i++) { const mid = (i + .5) / cut, [mx, mz] = F.at(mid * F.LEN); if (Math.abs(mx) < 6.5 && mz > 0 || Math.abs(mz) < 25 && Math.abs(mx) > HW) continue;      // the gate the cars come in by, and the view of the two filling stations
      const block = Math.floor(i / 6), stairs = i % 6 === 5; for (let r = 0; r < rows; r++) { const a = ring(4 + r * .95), b = ring(4 + (r + 1) * .95), y = .9 + r * .52, corner = (q, u) => { const [x, z] = q.at(u * q.LEN); return [x, z]; }, u0 = i / cut, u1 = (i + 1) / cut; const A0 = corner(a, u0), A1 = corner(a, u1), B0 = corner(b, u0), B1 = corner(b, u1);
        p.quad([A0[0], y, A0[1]], [A1[0], y, A1[1]], [B1[0], y, B1[1]], [B0[0], y, B0[1]], stairs ? rgb(0xa09a8e) : seats[(block + (r >> 2)) % 3]); p.quad([A0[0], r ? y - .52 : 0, A0[1]], [A1[0], r ? y - .52 : 0, A1[1]], [A1[0], y, A1[1]], [A0[0], y, A0[1]], grey);
        if (!stairs) for (const t of [.2, .5, .8]) if (R() < .66) { const m = ring(4 + r * .95 + .5), [x, z] = m.at((i + t + (R() - .5) * .1) / cut * m.LEN); who.push([x, y, z, R()]); } }
      const T = ring(4 + rows * .95), [x0, z0] = T.at(i / cut * T.LEN), [x1, z1] = T.at((i + 1) / cut * T.LEN); p.quad([x0, 0, z0], [x1, 0, z1], [x1, 5.6, z1], [x0, 5.6, z0], rgb(i % 4 ? 0x5d5a55 : 0xb5613f)); }
    put(p.geometry(), paint);
    const A = new THREE.InstancedMesh(body, std({ color: 0xffffff }), who.length), B = new THREE.InstancedMesh(head, std({ color: 0xffffff }), who.length); who.forEach(([x, y, z, r], i) => { A.setMatrixAt(i, M.makeTranslation(x, y + .33, z)); A.setColorAt(i, c.setHSL((r * 13) % 1, (r * 29) % 1 < .5 ? .08 : .55, .06 + .30 * ((r * 47) % 1))); B.setMatrixAt(i, M.makeTranslation(x, y + .83, z)); B.setColorAt(i, c.setHSL(.06, .4, .18 + .32 * ((r * 71) % 1))); }); for (const o of [A, B]) { o.frustumCulled = false; o.receiveShadow = true; group.add(o); } }
  // Light masts, and a big sign over the gate.
  { const mast = new Pile(), bulbs = new Pile(); mast.at(new THREE.CylinderGeometry(.12, .24, 17, 8), 0, 8.5, 0, rgb(0x54575c)); mast.box(-2, 2, 16, 18, -.1, .1, rgb(0x2a2d33)); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) bulbs.box(-1.85 + i * .76, -1.25 + i * .76, 16.1 + j * .63, 16.6 + j * .63, .1, .16, [1, 1, 1]);
    const F = ring(13.5), at = [.05, .15, .25, .39, .47, .55, .65, .75, .89, .95].map(k => F.at(k * F.LEN)), A = new THREE.InstancedMesh(mast.geometry(), paint, at.length), B = new THREE.InstancedMesh(bulbs.geometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.9, 3.4) }), at.length);
    at.forEach(([x, z, nx, nz], i) => { M.makeRotationY(Math.atan2(-nx, -nz)).setPosition(x, 0, z); A.setMatrixAt(i, M); B.setMatrixAt(i, M); lamps.push({ x: x * .62, y: 12, z: z * .62 }); }); for (const x of [-22, 22]) lamps.push({ x, y: 12, z: 26 }); A.castShadow = true; A.frustumCulled = B.frustumCulled = false; group.add(A, B);
    const gate = new Pile(), black = rgb(0x161414), X = HD + 3.4, south = new THREE.Group(); south.rotation.y = -Math.PI / 2; group.add(south); for (const k of [-1, 1]) gate.box(X - .4, X + .4, 0, 8.4, k * 7 - .4, k * 7 + .4, black); gate.box(X - .3, X + .3, 5.2, 8.4, -7, 7, black, { bottom: true }); for (let z = -6; z <= 6; z += 1.5) gate.box(X - .06, X + .06, 1.15, 3, z - .04, z + .04, rgb(0x8d9096)); gate.box(X - .06, X + .06, 2.9, 3.05, -6.6, 6.6, rgb(0x8d9096)); south.add(put(gate.geometry(), paint));
    const t = picture(2048, 440, (g, w, h) => { g.fillStyle = BLACK; g.fillRect(0, 0, w, h); logoLine(g, w / 2, h * .33, h * .40, COPPER, CREAM); g.fillStyle = COPPER; g.font = 'italic 800 170px Saira, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DERBY', w / 2, h * .76); }), o = put(new THREE.PlaneGeometry(14, 3), std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .35 }), { cast: false }); o.position.set(X - .33, 6.8, 0); o.rotation.y = -Math.PI / 2; south.add(o); }
  buildStation(group, lamps, { x: -HW - 21, z: 0, turn: Math.PI / 2, name: 'VIRŠI-A', main: '#5b2a86', second: '#7ab648', ink: '#ffffff', pylon: -19.5 }); buildStation(group, lamps, { x: HW + 21, z: 0, turn: -Math.PI / 2, name: 'CIRCLE K', main: '#d8261c', second: '#f58220', ink: '#ffffff', pylon: 19.5 });
  { const list = [], F = ring(22); for (let i = 0; i < 290; i++) { const [x, z, nx, nz] = F.at(R() * F.LEN), d = R() ** 1.4 * 75; if (Math.abs(x + nx * d) > HW && Math.abs(x + nx * d) < HW + 46 && Math.abs(z + nz * d) < 31) continue; list.push([x + nx * d, z + nz * d, 1.8 + R() * 1.5, R() * 6.28]); } buildTrees(group, list, { shared: {}, random: rnd(99), ground: () => -.1, hue: [.17, .12, .42, .15] }); }
}

// ---------- The derby in it ----------
const POSTS = [[-58, -34, 1.0], [60, 34, -2.0], [58, -34, -.9]], AGAIN = [...POSTS, [-60, 32, 2.2], [0, 48, 3.1], [0, -46, 0]];
// Metres into something solid: the ring, or the hall.
function solid(x, z) {
  let d = outside(x, z); if (x < HALL.x - HALL.wing - 14 || x > HALL.x + HALL.w + 14 || z < HALL.z - HALL.d - 14 || z > HALL.z + 14) return d;
  for (const b of hallBoxes) { const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1), out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); d = Math.max(d, -out); } for (const p of hallPosts) d = Math.max(d, p.r - Math.hypot(x - p.x, z - p.z)); return d;
}
function layout() {
  const L = stacker(77); L.pyramid(0, 27, 6); L.wall(-34, 22, .5, 9, 4); L.wall(34, 22, -.5, 9, 4); L.wall(-46, -6, 1.4, 8, 4); L.wall(46, -6, -1.4, 8, 4); L.wall(-30, -40, -.2, 7, 3); L.wall(30, -40, .2, 7, 3);
  for (const [x, z] of [[-20, 44], [20, 44], [-66, 6], [66, 6], [0, -44]]) L.tower(x, z, 4); const at = (x, z) => [HALL.x + x, HALL.z + z];      // and in the hall
  L.wall(...at(12.6, -13), 0, 6, 4); L.tower(...at(12.6, -20), 4); L.tower(...at(6.6, -27), 3); L.tower(...at(18.6, -12.6), 3); L.wall(...at(17.6, -29.6), 0, 3, 3); L.wall(...at(12.6, -3), 0, 4, 3); return L.list;
}
export async function buildDerby(group, env) {
  const lamps = [], pause = () => new Promise(r => setTimeout(r)); buildHall(group, lamps); await pause(); build(group, lamps); await pause();
  const route = wayfinder([...hallNodes, [-60, 0], [60, 0], [-40, 40], [40, 40], [-40, -42], [40, -42], [0, 40]], solid), boxes = layout();
  const fight = createFight(group, env, { outside: solid, ground: () => 0, posts: POSTS, layout: boxes, wide: true, aim: route, again(b, me) { const free = AGAIN.filter(([x, z]) => Math.hypot(x - me.x, z - me.z) > 25); return free[Math.random() * free.length | 0] ?? null; } });
  const cones = [[-77, -9], [-77, 9], [77, -11], [77, 11], [-16, -55], [16, -55], [-16, 55], [16, 55], [-11, 7.5], [-1.6, 7.5], [2, 7.5], [11, 7.5]], coneMesh = trafficCones(cones.length); group.add(coneMesh); fight.cast('e46');
  const machines = createMachines(group, env, fight, [[-15, 38, .9], [25, 10, -.7], [-50, -26, 2.2], [36, -28, -2.4]]);
  const derby = { ...fight, machines, step(...a) { const took = fight.step(...a); machines.step(a[1], a[2]); return took; }, reset(...a) { fight.reset(...a); machines.reset(); }, dots: () => [...machines.dots(), ...fight.dots()] };
  // A wall behind the car, so that the camera doesn't look through it.
  const walls = (x, z) => { let d = -99; for (const b of hallBoxes) { const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1); d = Math.max(d, -Math.max(dx, dz)); } return d; };
  return {
    boxes: hallBoxes, circles: hallPosts, cones: cones.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY: () => 0, bounds: { x0: -HW - 2, x1: HW + 2, z0: -HD - 2, z1: HD + 2 }, spawn: { x: -62, z: 30, h: 1.75 }, gridWidth: -6, noGrid: true,
    dry: true, crowds: [[0, 0]], under: (x, z) => inHall(x, z) ? 0 : 3, outside, walls, derby, mirrorNear: () => false, count: boxes.length,
    minimap(ctx, size) {
      const scale = size / (2 * HW + 14), o = size / 2, box = b => ctx.fillRect(o + b.x0 * scale, o + b.z0 * scale, (b.x1 - b.x0) * scale, (b.z1 - b.z0) * scale); ctx.beginPath(); ctx.roundRect(o - HW * scale, o - HD * scale, 2 * HW * scale, 2 * HD * scale, CR * scale); ctx.fillStyle = '#6b4a30cc'; ctx.fill(); ctx.strokeStyle = '#1c1424'; ctx.lineWidth = 13; ctx.stroke(); ctx.strokeStyle = '#d9d6d2'; ctx.lineWidth = 7; ctx.stroke();
      ctx.fillStyle = '#4a4650'; box({ x0: HALL.x, x1: HALL.x + HALL.w, z0: HALL.z - HALL.d, z1: HALL.z }); ctx.fillStyle = '#e08a5c'; const least = 3 / scale; for (const b of hallBoxes) { const px = Math.max(0, least - (b.x1 - b.x0)) / 2, pz = Math.max(0, least - (b.z1 - b.z0)) / 2; box({ x0: b.x0 - px, x1: b.x1 + px, z0: b.z0 - pz, z1: b.z1 + pz }); } return { scale, ox: o, oy: o };
    },
    update(dt) { fight.update(dt); machines.update(dt); },
  };
}
