// The fast way round a track: where to drive, how fast, and where to start braking.
// The first half is numbers only and can be checked in Node; the second half draws it on the road.
import * as THREE from 'three';
import { clamp } from './maths.js';

// What a careful driver gets out of the car on each track, in m/s²: `grip(s)` in corners, `brake(s)` when slowing down, `launch` when speeding up.
export const SKILL = {
  // The line is laid in the room between the kerbs, not on the pavements.
  riga: () => ({ grip: () => 7.4, brake: () => 6, launch: 5.4, room: 4.6 }),
  circuit: () => ({ grip: () => 8.8, brake: () => 7.6, launch: 6 }),
  bikernieki: () => ({ grip: () => 8.2, brake: () => 6.9, launch: 6 }),
  // Less grip on the gravel, and no braking in the air.
  bikerx: track => ({ grip: s => track.onRamp(s, 4) ? 4.5 : 8.6 - 2.6 * track.looseAt(s), brake: s => track.inFlight(s) ? .6 : 7.2 - 2.4 * track.looseAt(s), launch: 6 }),
  ring: () => ({ grip: () => 8.2, brake: () => 6.9, launch: 6 }),
  // Slower over the ramp: about 90 km/h is enough for a long jump and still lands on the road.
  cauldron: track => ({ grip: s => track.onRamp(s, 4) ? 6 : 8, brake: () => 6.5, launch: 6 }),
  // In the air a car can't brake, so the braking has to be done before the ramp or after the landing.
  jumps: track => ({ grip: s => track.onRamp(s, 4) || track.inFlight(s) ? 5.5 : 8, brake: s => track.inFlight(s) ? .4 : 6.5, launch: 6 }),
  lake: () => ({ grip: () => 3, brake: () => 2.7, launch: 3, power: 60 }),
  forest: track => { const ice = s => track.onIce(...track.pathAt(s)); return { grip: s => 5.6 - 2 * ice(s), brake: s => 5 - 1.8 * ice(s), launch: 3.8, power: 72 }; },
};
// The two vans corner, brake and pull less than the cars those numbers are for. Shares of `grip` and `brake`; `launch` and `power` as above, per kilogram; `air` and `roll` hold the van back.
export const VANS = {
  tourneo: { grip: .91, brake: 1, launch: 3.8, power: 50, air: .45 / 1542, roll: .11 },
  buzz: { grip: .93, brake: .95, launch: 5, power: 82, air: .52 / 2380, roll: .10 },
  t2: { grip: .72, brake: .95, launch: 3.6, power: 31.5, air: .72 / 1454, roll: .14 },
};
export function skillOf(name, track, car) {
  const S = SKILL[name](track), V = VANS[car]; if (!V) return S;
  return { ...S, grip: s => S.grip(s) * V.grip, brake: s => S.brake(s) * V.brake, launch: Math.min(V.launch, S.launch), power: V.power, air: V.air, roll: V.roll };
}
const roads = new Map();                               // the road worked out once for each track
// `room` is how far the line may go from the middle.
export function planLine(track, knots, { grip, brake, power = 95, launch = 6, air = 0, roll = 0, room = track.HALF - 1.5 }) {
  // `knots` are distances from the middle of the road at even steps, found by tools/find-line.mjs; the line is a smooth curve through them.
  const M = knots.length, w = i => ((i % M) + M) % M, N = Math.round(track.LEN / 2), n = i => ((i % N) + N) % N;
  const at = Array.from({ length: N }, (_, j) => { const f = j / N * M, i = Math.floor(f), t = f - i, [a, b, c, d] = [-1, 0, 1, 2].map(k => knots[w(i + k)]); return clamp(((1 - t) ** 3 * a + (3 * t ** 3 - 6 * t * t + 4) * b + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c + t ** 3 * d) / 6, -room, room); })
    .map((d, j) => { const r = roads.get(track) ?? roads.set(track, Array.from({ length: N }, (_, q) => { const l = q / N * track.LEN, [x, z] = track.pathAt(l), [tx, tz] = track.dirAt(l); return [x, z, tz, -tx]; })).get(track), q = r[j]; return [q[0] + q[2] * d, q[1] + q[3] * d]; });
  const gap = at.map((p, i) => Math.hypot(at[n(i + 1)][0] - p[0], at[n(i + 1)][1] - p[1]));
  const turn = at.map((p, i) => { const a = at[n(i - 4)], b = at[n(i + 4)], ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1]; return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) / (Math.hypot(ux, uz) + Math.hypot(vx, vz)) * 2; });
  // Corner speed first, then what the engine can reach, then what the brakes can still get rid of.
  const s = i => i / N * track.LEN, v = turn.map((k, i) => Math.min(60, Math.sqrt(grip(s(i)) / Math.max(k, 1e-4)))), top = [...v];
  const spare = i => Math.sqrt(Math.max(.05, 1 - (v[i] ** 2 / top[i] ** 2) ** 2));        // grip used for cornering can't be used for braking or gas
  for (let j = 0; j < 2 * N; j++) { const i = n(j), k = n(j + 1); v[k] = Math.min(v[k], Math.sqrt(v[i] ** 2 + 2 * gap[i] * Math.min(launch, grip(s(i)) * .8, power / v[i] - air * v[i] ** 2 - roll) * spare(i))); }
  for (let j = 2 * N; j > 0; j--) { const i = n(j), k = n(j - 1); v[k] = Math.min(v[k], Math.sqrt(v[i] ** 2 + 2 * gap[k] * brake(s(k)) * spare(i))); }
  // Braking points: where a real slowing down begins.
  const marks = []; for (let i = 0; i < N; i++) if (v[n(i + 1)] < v[i] - .05 && v[i] >= v[n(i - 1)] - .05) { let k = i; while (v[n(k + 1)] < v[n(k)] && k < i + N) k++; if (v[i] - v[n(k)] > 3) marks.push({ i, s: s(i), from: v[i], to: v[n(k)] }); }
  return { points: at, speed: v, marks, time: gap.reduce((q, g, i) => q + g / v[i], 0) };
}
// ---------- Drawing ----------
// A band on the road that shows the line. Its colour compares your speed with the best speed at each place:
// blue means gas, yellow ease off, red brake. So the red always begins where you have to start braking.
const SEE = 125;
export function createRacingLine(track, knots, name, groundY, car) {
  const plan = planLine(track, knots, skillOf(name, track, car)), { points, speed, marks } = plan, N = points.length, group = new THREE.Group();
  const side = points.map((_, i) => { const a = points[(i + N - 1) % N], b = points[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const along = [0]; for (let i = 0; i < N; i++) along.push(along[i] + Math.hypot(points[(i + 1) % N][0] - points[i][0], points[(i + 1) % N][1] - points[i][1]));
  const total = along[N], pos = [], info = [], index = [], W = .6;
  for (let i = 0; i <= N; i++) { const [x, z] = points[i % N], [nx, nz] = side[i % N]; for (const k of [1, -1]) { const px = x + nx * W * k, pz = z + nz * W * k; pos.push(px, groundY(px, pz) + .045, pz); info.push(k, along[i], speed[i % N]); } if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const uniforms = { at: { value: 0 }, going: { value: 0 }, total: { value: total }, words: { value: null } };
  const common = { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms };
  const vertexShader = 'attribute vec3 info; varying vec3 v; void main(){ v = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const fade = `varying vec3 v; uniform float at, going, total; float seen(float s){ float d = mod(s - at + 20., total) - 20.; return smoothstep(2., 7., d) * (1. - smoothstep(${SEE - 45}., ${SEE}., d)); }`;
  const band = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...common, vertexShader, fragmentShader: fade + `
    void main(){ float over = going - v.z; vec3 c = mix(vec3(.02, .3, 1.), vec3(1., .62, .02), smoothstep(-.7, -.3, over)); c = mix(c, vec3(1., .035, .02), smoothstep(1., 2.8, over));
      float arrow = smoothstep(.42, .5, abs(fract((v.y + abs(v.x) * .55) / 2.6) - .5) * 1.9), edge = 1. - smoothstep(.82, 1., abs(v.x));
      gl_FragColor = vec4(c, seen(v.y) * edge * (.42 + .45 * arrow)); }` }));
  band.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); band.geometry.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); band.geometry.setIndex(index);
  // The braking points for a car at full speed: a white bar and the word BRAKE, painted across the line.
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 256; g.fillStyle = '#fff'; g.fillRect(0, 214, 256, 30); g.font = '800 82px Saira, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(128, 104); g.scale(.86, 2); g.fillText('BRAKE', 0, 4, 280); g.restore();
  uniforms.words.value = new THREE.CanvasTexture(c); uniforms.words.value.anisotropy = 8;
  const mp = [], mi = [], mx = [], LONG = 5, WIDE = 3.4, cut = 5;
  for (const m of marks) {
    const [x, z] = points[m.i], [nx, nz] = side[m.i], base = mp.length / 3;
    for (let r = 0; r <= cut; r++) for (let q = 0; q <= cut; q++) { const a = (r / cut) * LONG, d = (.5 - q / cut) * WIDE, px = x + nx * d - nz * a, pz = z + nz * d + nx * a; mp.push(px, groundY(px, pz) + .05, pz); mi.push(q / cut, along[m.i], r / cut); if (r < cut && q < cut) { const o = base + r * (cut + 1) + q; mx.push(o, o + 1, o + cut + 1, o + 1, o + cut + 2, o + cut + 1); } }
  }
  const paint = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...common, vertexShader, fragmentShader: fade + ' uniform sampler2D words; void main(){ gl_FragColor = vec4(vec3(.95), texture2D(words, v.xz).a * .85 * seen(v.y)); }' }));
  paint.geometry.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); paint.geometry.setAttribute('info', new THREE.Float32BufferAttribute(mi, 3)); paint.geometry.setIndex(mx);
  band.frustumCulled = paint.frustumCulled = false; band.renderOrder = 2; paint.renderOrder = 3; group.add(band, paint);
  // The place on the line nearest to the car, as a distance along it.
  let near = 0;
  const locate = (x, z, everywhere) => { let best = Infinity, k = near; const reach = everywhere ? N / 2 : 12; for (let j = -reach; j <= reach; j++) { const i = ((near + Math.round(j)) % N + N) % N, d = (points[i][0] - x) ** 2 + (points[i][1] - z) ** 2; if (d < best) { best = d; k = i; } } near = k; return best; };
  // Position, direction and best speed anywhere along the line.
  const where = s => { s = (s % total + total) % total; let i = Math.min(N - 1, Math.floor(s / total * N)); while (along[i] > s) i--; while (along[i + 1] <= s) i++; const k = (s - along[i]) / (along[i + 1] - along[i]), a = points[i], b = points[(i + 1) % N], v = speed[i] + (speed[(i + 1) % N] - speed[i]) * k;
    const p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], n0 = side[i], n1 = side[(i + 1) % N], nx = n0[0] + (n1[0] - n0[0]) * k, nz = n0[1] + (n1[1] - n0[1]) * k; return { x: p[0], z: p[1], h: Math.atan2(-nz, nx), v }; };
  // The guide: a see-through car that drives the line in front of you and waits when you fall behind.
  let guide = null;
  return { group, plan, total, where, get at() { return along[near]; },
    update(x, z, going) { if (locate(x, z) > 900) locate(x, z, true); uniforms.at.value = along[near]; uniforms.going.value = going; },
    restart() { guide = null; },
    guide(dt, going) { const me = along[near]; if (guide === null) guide = me + 14; let gap = (guide - me) % total; if (gap < -total / 2) gap += total; if (gap > total / 2) gap -= total;
      const want = where(guide).v * .96, wait = Math.min(1, Math.max(0, (gap - 22) / 26)), v = gap < 9 ? Math.max(want, going + 3) : want + (Math.min(want, going) - want) * wait;
      guide = me + gap + v * dt; return where(guide); },
  };
}
