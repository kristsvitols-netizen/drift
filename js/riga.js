// Riga: the real streets from the Origo station square along Valmieras iela to Tallinas iela and back by Matīsa, Čaka and Marijas iela.
// Streets, houses and heights come from map data (js/riga-data.js); fronts, roofs, signs and colours are made up here.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { Walls, facadeMaterial, STYLE, FLOOR, GROUND, baysOf } from './city-facade.js';
import { SIGNS, signGeometry, signMaterial, buildParked, buildBalconies, buildTrees, trafficCones } from './city.js';
import { paint, logoLine, COPPER, BLACK, CREAM } from './brand.js';
import { ROAD, PAVE, GREEN, RAIL, RAILBED, FAR, STREETS } from './riga-data.js';
import * as plan from './riga-plan.js';
import { rnd } from './maths.js';

const { HALF, KERB, OPEN, LEN, START, N, DS, PATH, SPAWN, BOUNDS, houses, sides, pathAt, dirAt, beside, bendAt, edgeAt, housedAt, outside, offRoad, groundY, twin } = plan;
const PLASTER = [0xc9b18a, 0xb8a27c, 0xa9a69c, 0xc3a88f, 0x9fa694, 0xb79a86, 0x8f9aa0, 0xcbbf9f, 0xa88f74, 0xb4b0a2], WOOD = [0x6f6a4c, 0x7d5a3c, 0x5c6b5a, 0x8a7650, 0x6a5648], BRICKS = [0x7a3a28, 0x8a4a32, 0x6b3a30], PANEL = [0x8d8f92, 0x6d7278, 0xa39d92];
const ROOFS = [0x6b2f22, 0x7a3b2a, 0x3b3f45, 0x4a4d50, 0x5a3126], CARS = [0x9b1c1c, 0xd8d8d4, 0x20242a, 0x5f6e7a, 0x1d4a3a, 0xb8b2a4, 0x274a80, 0x7a7f84];
const points = l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push([l[i] / 10, l[i + 1] / 10]); return o; };

export async function buildRiga(group, { groundMaterial, pavementMaterial }) {
  const R = rnd(1201), pick = a => a[Math.floor(R() * a.length)], range = (a, b) => a + (b - a) * R(), pause = () => new Promise(r => setTimeout(r));
  const lamps = [], signs = [], balconies = [], IRON = rgb(0x23282b);
  // Everything is collected in squares, so that what is out of sight is not drawn.
  const TILE = 260, tiles = new Map(), tile = (x, z) => { const id = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); if (!tiles.has(id)) tiles.set(id, { walls: new Walls(), solid: new Pile(), flat: new Pile(), glow: new Pile(), trees: [], cars: [] }); return tiles.get(id); };
  const mesh = (geo, mat, { cast = false, receive = true, ground = false } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; if (ground) m.userData.ground = true; m.matrixAutoUpdate = false; group.add(m); return m; };
  // A flat shape with holes, looking up.
  const cap = (pile, ring, holes, y, col) => {
    const V = l => l.map(([x, z]) => new THREE.Vector2(x, z)), all = [ring, ...holes].flat(), k = pile.count;
    for (const [x, z] of all) { pile.p.push(x, y, z); pile.n.push(0, 1, 0); pile.c.push(...col); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V))) { const [p, q, r] = [all[a], all[b], all[c]], up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0; pile.i.push(k + a, k + (up ? b : c), k + (up ? c : b)); }
  };

  // ---------- Ground, pavements and kerbs ----------
  mesh(new THREE.PlaneGeometry(2700, 1900, 12, 9).rotateX(-Math.PI / 2).translate(240, 0, -40), groundMaterial, { ground: true });
  const tops = new Pile(), lanes = new Pile(), up = [1, 1, 1], stone = rgb(0x9a958c);
  for (const [a, ...holes] of PAVE) cap(tops, points(a), holes.map(points), KERB, up);
  for (const ring of ROAD.flat()) { const p = points(ring); p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) return; const F = tile(...a).flat;
    let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], side = offRoad(m[0] + nx * .5, m[1] + nz * .5) < offRoad(m[0] - nx * .5, m[1] - nz * .5) ? 1 : -1; nx *= side; nz *= side;   // towards the road
    const [c, d] = side > 0 ? [a, b] : [b, a], y = KERB + .004; F.quad([c[0], 0, c[1]], [d[0], 0, d[1]], [d[0], KERB, d[1]], [c[0], KERB, c[1]], stone);
    F.quad([c[0], y, c[1]], [d[0], y, d[1]], [d[0] - nx * .2, y, d[1] - nz * .2], [c[0] - nx * .2, y, c[1] - nz * .2], stone);
  }); }
  for (const [a, ...holes] of GREEN) { const p = points(a); cap(tile(...p[0]).flat, p, holes.map(points), .06, rgb(0x4d6130)); }
  // Side streets: a strip of tarmac that crosses the pavement.
  const inHouse = (() => {
    const C = 30, grid = new Map(); houses.forEach((h, i) => { const xs = h.p.map(q => q[0]), zs = h.p.map(q => q[1]); h.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; for (let a = Math.floor(h.box[0] / C); a <= Math.floor(h.box[1] / C); a++) for (let b = Math.floor(h.box[2] / C); b <= Math.floor(h.box[3] / C); b++) { const id = a + ',' + b; if (!grid.has(id)) grid.set(id, []); grid.get(id).push(i); } });
    return (x, z, but = -1) => { for (const i of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? []) { if (i === but) continue; const p = houses[i].p; let on = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < (p[b][0] - p[a][0]) * (z - p[a][1]) / (p[b][1] - p[a][1]) + p[a][0]) on = !on; if (on) return houses[i]; } return null; };
  })();
  for (const l of sides) for (let i = 0; i + 1 < l.length; i++) {
    const [ax, az] = l[i], [bx, bz] = l[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3)), ux = (bx - ax) / len, uz = (bz - az) / len, W = 3.4;
    for (let k = i ? 0 : -4; k < n; k++) {
      const q = [[k, 1], [k, -1], [k + 1, -1], [k + 1, 1]].map(([t, w]) => [ax + ux * t * len / n - uz * w * W, az + uz * t * len / n + ux * w * W]); if (q.some(([x, z]) => offRoad(x, z) < .25)) continue;
      const y = q.some(([x, z]) => offRoad(x, z) < 13) ? KERB + .02 : .02; lanes.quad(...q.map(([x, z]) => [x, y, z]), up);
      if (k > 2 && k % 2 === 0) for (const w of [-1, 1]) { const x = q[0][0] + uz * W - uz * w * 2.5, z = q[0][1] - ux * W + ux * w * 2.5; if (offRoad(x, z) > 9 && !inHouse(x, z) && R() < .5) tile(x, z).cars.push([x, z, Math.atan2(ux, uz) + (w > 0 ? Math.PI : 0), pick(CARS)]); }
    }
  }
  mesh(tops.geometry(), pavementMaterial, { ground: true }); mesh(lanes.geometry(), groundMaterial, { ground: true }); await pause();

  // ---------- Paint on the road ----------
  const white = rgb(0xcfcbbf), later = (x, z, s) => { const t = twin(x, z, s); return !!t && t.s < s && Math.abs(t.d) < 14; };       // the second time along a street that is driven both ways
  const strip = (s0, s1, d0, d1, col, y = .012) => { const [a, b, c, d] = [beside(s0, d1), beside(s0, d0), beside(s1, d0), beside(s1, d1)]; tile(...a).flat.quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]].slice(), col); };
  const zebra = s => { for (let d = -HALF + .5; d < HALF - .5; d += 1.05) strip(s, s + 3.4, d, d + .52, white); for (const [a, k] of [[s - 1.6, -1], [s + 4.6, 1]]) strip(a, a + .4, k < 0 ? -HALF + .3 : .1, k < 0 ? -.1 : HALF - .3, white); };
  const crossings = [], calm = s => [-8, 0, 8].every(k => Math.abs(bendAt(s + k)) < .012);
  for (const [s0] of STREETS) for (const dir of [1, -1]) { let s = s0 + dir * 8; while (!calm(s) && Math.abs(s - s0) < 70) s += dir * 2; if (Math.abs(s - s0) < 70 && Math.abs(s - START) > 60) crossings.push(s); }
  for (let s = 420; s < LEN - 150; s += 260) if (calm(s) && crossings.every(c => Math.abs(c - s) > 90)) crossings.push(s);
  for (const s of crossings) if (!later(...pathAt(s), s)) zebra(s);
  for (let s = 0; s < LEN - 3; s += 8) if (Math.abs(bendAt(s)) < .02 && Math.abs(s - START) > 5 && crossings.every(c => Math.abs(c + 1.5 - s) > 8) && !later(...pathAt(s), s)) strip(s, s + 3, -.06, .06, white);
  for (let k = 0; k < 2; k++) for (let d = 0; d < 14; d++) strip(START + k * .5, START + k * .5 + .5, -HALF + .1 + d * .886, -HALF + .1 + (d + 1) * .886, (d + k) % 2 ? white : rgb(0x101012), .014);

  // ---------- Houses ----------
  const insetOf = (p, t) => {                                              // the same outline drawn t metres further in, or null
    const n = p.length, e = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; });
    const q = p.map((a, i) => { const [ux, uz] = e[(i + n - 1) % n], [vx, vz] = e[i], c = ux * vz - uz * vx, k = 1 + ux * vx + uz * vz; if (Math.abs(c) < .05 && k > 1) return [a[0] + vz * t, a[1] - vx * t]; if (k < .25) return null; return [a[0] + (uz + vz) / k * t, a[1] - (ux + vx) / k * t]; });
    if (q.includes(null)) return null; let area = 0; for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n]; area -= a[0] * b[1] - b[0] * a[1]; if ((b[0] - a[0]) * e[i][0] + (b[1] - a[1]) * e[i][1] < -.01) return null; } return area > 3 ? q : null;
  };
  const front = (T, a, b, y0, y1, out, col) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * out, nz = (b[0] - a[0]) / l * out, A = [a[0] + nx, a[1] + nz], B = [b[0] + nx, b[1] + nz]; T.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], col); T.quad([A[0], y1, A[1]], [B[0], y1, B[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col); T.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [B[0], y0, B[1]], [A[0], y0, A[1]], col); };
  const words = (text, w, h, back, colour, font) => new THREE.MeshStandardMaterial({ map: paint(1024, Math.round(1024 * h / w), (g, W, H) => { g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${font} ${H * .72}px Arial, sans-serif`; g.fillText(text, W / 2, H * .54, W * .94); }), roughness: .5 });
  const plate = (mat, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; m.updateMatrix(); m.matrixAutoUpdate = false; group.add(m); return m; };
  const origo = inHouse(-634, 407); let done = 0;
  for (let n = 0; n < houses.length; n++) {
    if (++done % 60 === 0) await pause();
    const o = houses[n], { p, area } = o, T = tile(...p[0]), h = o.h || (area > 1500 ? range(16, 22) : area > 250 ? range(13, 20) : range(6.5, 9.5)), low = h < 9.5, big = area > 1500;
    const style = o === origo ? STYLE.modern : low ? (R() < .7 ? STYLE.shutters : STYLE.plaster) : big && R() < .6 || h > 26 ? STYLE.modern : pick([STYLE.plaster, STYLE.plaster, STYLE.plaster, STYLE.shutters, STYLE.brick]);
    const base = style === STYLE.modern ? pick(PANEL) : style === STYLE.brick ? pick(BRICKS) : low && R() < .6 ? pick(WOOD) : pick(PLASTER), col = rgb(base), trim = style === STYLE.modern ? rgb(0x3a3d40) : rgb(base, 1.3), seed = R(), bare = rgb(style === STYLE.brick || R() < .6 ? 0x7d4a38 : 0x8d877c, .9);
    const shops = low ? R() < .35 : R() < .8; let best = null;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return;
      const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, road = offRoad(mx, mz), faces = road < 24 && offRoad(mx + nx * 3, mz + nz * 3) < road - 1.6, wall = (y0, c) => T.solid.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], c);
      if (l < 1.7) return wall(0, col);
      if (!faces && [.25, .5, .75].filter(t => inHouse(a[0] + (b[0] - a[0]) * t + nx * 1.4, a[1] + (b[1] - a[1]) * t + nz * 1.4, n)).length > 1) return wall(0, bare);       // a plain gable wall against the next house
      const shop = +(faces && shops && l > 4); T.walls.wall(a[0], a[1], b[0], b[1], 0, h, style, seed + i * .013, col, shop); if (!faces) return; if (!best || l > best.l) best = { a, b, l, nx, nz };
      if (style !== STYLE.modern) { front(T.solid, a, b, h - .42, h + .02, .38, trim); front(T.solid, a, b, h - .7, h - .42, .16, trim); if (!low) front(T.solid, a, b, GROUND - .28, GROUND - .06, .13, trim); } else front(T.solid, a, b, h - .3, h + .3, .08, trim);
      const turn = Math.atan2(nx, nz), at = (t, out) => [a[0] + (b[0] - a[0]) * t / l + nx * out, a[1] + (b[1] - a[1]) * t / l + nz * out];
      if (shop && o !== origo) { const m = Math.max(1, Math.round(l / 4.6)), step = l / m; for (let k = 0; k < m; k += 2) { const span = Math.min(2, m - k) * step; if (span < 3 || R() < .45) continue; const [x, z] = at(k * step + span / 2, .16); signs.push([x, 3.74, z, turn, Math.min(span - .8, 4.4), Math.floor(R() * SIGNS.length)]);
        if (R() < .3) { const w = span / 2 - .4, [ex, ez] = at(k * step + span / 2, .03), c = rgb(pick([0x8c1f1f, 0x1f4f3f, 0x20406e, 0x9a6a1c])), Q = (u, v, y) => [ex + (b[0] - a[0]) / l * u + nx * v, y, ez + (b[1] - a[1]) / l * u + nz * v]; T.solid.quad(Q(-w, 1.1, 2.75), Q(w, 1.1, 2.75), Q(w, 0, 3.3), Q(-w, 0, 3.3), c); T.solid.quad(Q(-w, 1.1, 2.55), Q(w, 1.1, 2.55), Q(w, 1.1, 2.75), Q(-w, 1.1, 2.75), c); T.solid.quad(Q(-w, 0, 3.28), Q(w, 0, 3.28), Q(w, 1.1, 2.73), Q(-w, 1.1, 2.73), c.map(v => v * .5)); } } }
      if (!low && style <= STYLE.shutters && R() < .45) { const bays = baysOf(style, l), first = shop ? GROUND : 1, floors = Math.floor((h - first - .4) / FLOOR), odd = Math.floor(R() * 3); for (let f = 1; f < floors; f++) for (let k = 1; k + 1 < bays; k++) if ((k + odd) % 4 === 0) { const [x, z] = at((k + .5) * l / bays, 0); balconies.push([x, first + f * FLOOR + .72, z, turn]); } }
    });
    // Roof: steep sides with a flat top where the outline allows it, otherwise flat.
    const rc = rgb(pick(ROOFS)), t = Math.min(3.4, Math.sqrt(area) * .2), top = style === STYLE.modern ? null : insetOf(p, t) ?? insetOf(p, t * .55), y = h + t * (low ? .75 : .95);
    if (top) { p.forEach((a, i) => { const j = (i + 1) % p.length, b = p[j], c = top[j], d = top[i]; T.solid.quad([a[0], h, a[1]], [b[0], h, b[1]], [c[0], y, c[1]], [d[0], y, d[1]], rc); }); cap(T.solid, top, [], y, rc.map(v => v * .8)); }
    else cap(T.solid, p, [], h, rgb(0x4a4b4d));
    for (let k = 0; k < (big ? 5 : 2); k++) { const c = p[Math.floor(R() * p.length)], m = [(o.box[0] + o.box[1]) / 2, (o.box[2] + o.box[3]) / 2], x = c[0] + (m[0] - c[0]) * range(.45, .8), z = c[1] + (m[1] - c[1]) * range(.45, .8); if (inHouse(x, z) === o) big && style === STYLE.modern ? T.solid.box(x - 1.6, x + 1.6, h, h + 1.7, z - 1.2, z + 1.2, rgb(0x6d7072)) : T.solid.box(x - .4, x + .4, h, y + 1.3, z - .3, z + .3, rgb(0x6e4030)); }
    if (o === origo && best) plate(words('ORIGO', 20, 4.6, '#b5121f', '#ffffff', '800'), 20, 4.6, (best.a[0] + best.b[0]) / 2 + best.nx * .3, h - 3.9, (best.a[1] + best.b[1]) / 2 + best.nz * .3, Math.atan2(best.nx, best.nz));
  }
  // Houses further away, plain boxes with windows.
  for (const [x, z, w, l, a, h] of FAR) {
    const T = tile(x, z), c = Math.cos(a), s = Math.sin(a), q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => [x + (c * i * w - s * j * l) / 2, z + (s * i * w + c * j * l) / 2]), col = rgb(pick(h > 22 ? PANEL : PLASTER), .85), seed = R(), style = h > 22 ? STYLE.modern : STYLE.plaster;
    q.forEach((p, i) => { const r = q[(i + 1) % 4]; T.walls.wall(p[0], p[1], r[0], r[1], 0, h, style, seed + i * .1, col, 0); }); cap(T.solid, q, [], h, rgb(pick(ROOFS), .9));
  }
  await pause();

  // ---------- Railway, station tower ----------
  for (const [a, ...holes] of RAILBED) for (const [k, r] of [a, ...holes].entries()) { const p = points(r), T = tile(...p[0]).solid; if (!k) cap(T, p, holes.map(points), 4.6, rgb(0x6b655c)); p.forEach((a, i) => { const b = p[(i + 1) % p.length]; T.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 4.6, b[1]], [a[0], 4.6, a[1]], rgb(0x857c6e)); T.quad([b[0], 0, b[1]], [a[0], 0, a[1]], [a[0], 4.6, a[1]], [b[0], 4.6, b[1]], rgb(0x857c6e)); }); }
  { const T = tile(-733, 533), c = rgb(0xb9b4a8), x = -733, z = 533; T.solid.box(x - 4.5, x + 4.5, 0, 43, z - 4.5, z + 4.5, c); T.solid.box(x - 5, x + 5, 36, 42, z - 5, z + 5, rgb(0x2e3338));
    const face = new THREE.MeshStandardMaterial({ map: paint(256, 256, g => { g.fillStyle = '#23272b'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f4efe6'; g.lineWidth = 8; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); g.stroke(); } g.lineWidth = 12; g.beginPath(); g.moveTo(80, 100); g.lineTo(128, 128); g.lineTo(168, 62); g.stroke(); }) });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) plate(face, 5.6, 5.6, x + dx * 5.06, 39, z + dz * 5.06, Math.atan2(dx, dz)); const name = words('RĪGA', 8, 2.6, '#1d3a6e', '#ffffff', '800'); for (const [dx, dz] of [[1, 0], [0, -1], [-1, 0]]) plate(name, 8, 2.6, x + dx * 4.6, 32.5, z + dz * 4.6, Math.atan2(dx, dz)); }

  // ---------- Barriers where there is no house ----------
  const conc = rgb(0x9a968e), red = rgb(0xa32a22), light = rgb(0xd9d4ca);
  for (const k of [1, -1]) for (let s = 0, c = 0; s < LEN - 1; s += 2.4, c++) {
    if (housedAt(s, k) && housedAt(s + 2.4, k)) continue; const e0 = edgeAt(s, k), e1 = edgeAt(s + 2.4, k), m = beside(s + 1.2, k * ((e0 + e1) / 2 + .3)), t = twin(...m, s); if (outside(...m) < -.4 || t && t.s < s && Math.abs(Math.abs(t.d) - edgeAt(t.s, t.d) - .3) < .5) continue;
    const g = s + 1.2, open = sides.some(l => Math.hypot(l[0][0] - m[0], l[0][1] - m[1]) < 6), col = open ? c % 2 ? red : light : c % 9 === 0 ? red : conc, F = tile(...m).solid, y = KERB + .92;
    const P = [beside(s, k * (e0 + .04)), beside(s + 2.38, k * (e1 + .04)), beside(s + 2.38, k * (e1 + .3)), beside(s, k * (e0 + .3))], q = (a, b, y0, y1) => k > 0 ? F.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col) : F.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], col);
    q(P[0], P[1], 0, y); q(P[2], P[3], 0, y); q(P[1], P[2], 0, y); q(P[3], P[0], 0, y); const l = P.map(p => [p[0], y, p[1]]); if (k > 0) l.reverse(); F.quad(...l.reverse(), col.map(v => v * 1.05));
  }

  // ---------- Lamps on cables, plates with street names, trees ----------
  const cable = (a, b, y0, y1, T) => { T.solid.quad([a[0], y0 - .02, a[1]], [b[0], y1 - .02, b[1]], [b[0], y1 + .02, b[1]], [a[0], y0 + .02, a[1]], IRON); T.solid.quad([b[0], y1 - .02, b[1]], [a[0], y0 - .02, a[1]], [a[0], y0 + .02, a[1]], [b[0], y1 + .02, b[1]], IRON); };
  const lantern = (x, y, z, T) => { T.solid.box(x - .3, x + .3, y - .02, y + .16, z - .3, z + .3, IRON); T.glow.box(x - .22, x + .22, y - .1, y - .02, z - .22, z + .22, [2.2, 2, 1.7], { bottom: true, top: false }); lamps.push({ x, y: y - .1, z }); };
  const pole = new THREE.CylinderGeometry(.06, .11, 1, 8).translate(0, .5, 0), M = new THREE.Matrix4(), post = (x, z, h, T) => T.solid.add(pole, M.makeScale(1, h, 1).setPosition(x, 0, z), IRON);
  for (let s = 12; s < LEN - 10; s += 32) {
    const [x, z] = pathAt(s), T = tile(x, z); if (later(x, z, s) || Math.abs(s - START) < 8) continue; const L = housedAt(s, 1), Q = housedAt(s, -1);
    if (L && Q) { const a = beside(s, L), b = beside(s, -Q); cable(a, [x, z], 9.3, 8.7, T); cable([x, z], b, 8.7, 9.3, T); lantern(x, 8.6, z, T); }
    else { const k = !L ? 1 : -1, e = edgeAt(s, k), a = beside(s, k * (e + .7)), b = beside(s, k * (e - 3)); if (outside(...a) < .2) continue; post(...a, 8.8, T); cable(a, b, 8.6, 8.75, T); lantern(b[0], 8.6, b[1], T); }
  }
  const plates = new Map(), nameplate = name => { if (!plates.has(name)) plates.set(name, new THREE.MeshStandardMaterial({ map: paint(1024, 230, (g, W, H) => { g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H); g.fillStyle = '#143c8c'; g.fillRect(14, 14, W - 28, H - 28); g.fillStyle = '#fff'; g.font = '600 124px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, H / 2 + 6, W - 90); }), roughness: .4 })); return plates.get(name); };
  STREETS.forEach(([s0, name], i) => { const s1 = STREETS[i + 1]?.[0] ?? LEN; for (let s = s0 + 24; s < s1 - 12; s += 190) for (const k of [1, -1]) { const e = edgeAt(s, k), [x, z] = beside(s, k * (e + (housedAt(s, k) ? -.1 : .5))), [tx, tz] = dirAt(s); if (outside(x, z) < -.4) continue; plate(nameplate(name), 2.5, .56, x, 3.0, z, Math.atan2(-tz * k, tx * k) + (housedAt(s, k) ? 0 : k * .6)); if (!housedAt(s, k)) post(...beside(s, k * (e + .56)), 3.3, tile(x, z)); } });
  const free = (x, z) => offRoad(x, z) > OPEN - HALF + 1 && outside(x, z) > 1 && !inHouse(x, z) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inHouse(x + a * 2.2, z + b * 2.2)), onSide = (x, z) => sides.some(l => l.some((a, i) => { const b = l[i + 1]; if (!b) return false; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(-.4, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < 5; }));
  const tree = (x, z, size) => { if (free(x, z) && !onSide(x, z)) tile(x, z).trees.push([x, z, size, R() * 6.28]); };
  for (const [a] of GREEN) { const p = points(a), xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), on = (x, z) => { let w = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < (p[b][0] - p[a][0]) * (z - p[a][1]) / (p[b][1] - p[a][1]) + p[a][0]) w = !w; return w; };
    for (let x = x0 + 3; x < x1; x += 8.5) for (let z = z0 + 3; z < z1; z += 8.5) { const px = x + range(-2.6, 2.6), pz = z + range(-2.6, 2.6); if (on(px, pz) && R() < .8) tree(px, pz, range(1.1, 1.8)); } }
  for (const k of [1, -1]) for (let s = 5; s < LEN; s += 11) { if (housedAt(s, k)) continue; const q = beside(s, k * (edgeAt(s, k) + 2.4 + R())); if (R() < .55) tree(...q, range(1, 1.5)); else if (R() < .6 && free(...q) && !onSide(...q)) { const [tx, tz] = dirAt(s); tile(...q).cars.push([...q, Math.atan2(tx, tz) + (k > 0 ? Math.PI : 0), pick(CARS)]); } }

  // ---------- Start banner ----------
  { const [x, z] = pathAt(START), [tx, tz] = dirAt(START), e1 = edgeAt(START, 1) + .6, e2 = edgeAt(START, -1) + .6, T = tile(x, z), a = beside(START, e1), b = beside(START, -e2); post(...a, 7.4, T); post(...b, 7.4, T); cable(a, b, 7.3, 7.3, T); cable(a, b, 5.7, 5.7, T);
    const cloth = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, map: paint(2048, 288, (g, W, H) => { g.fillStyle = BLACK; g.fillRect(0, 0, W, H); logoLine(g, W * .27, H / 2, H * .62, COPPER, CREAM); g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${H * .6}px Saira, Arial, sans-serif`; g.fillText('RĪGA', W * .74, H * .54, W * .4); }) }), h = Math.atan2(tx, tz) + Math.PI;
    plate(cloth, 11, 1.55, x, 6.5, z, h); const back = plate(cloth, 11, 1.55, x + tx * .04, 6.5, z + tz * .04, h + Math.PI); back.castShadow = false; }

  // ---------- Meshes ----------
  const facade = facadeMaterial(), solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true }), shared = {}, treeRandom = rnd(77);
  for (const T of tiles.values()) {
    if (T.walls.p.length) mesh(T.walls.geometry(), facade, { cast: true }); if (T.solid.count) mesh(T.solid.geometry(), solidMat, { cast: true }); if (T.flat.count) mesh(T.flat.geometry(), flatMat, { ground: true }); if (T.glow.count) mesh(T.glow.geometry(), glowMat, { receive: false });
    if (T.trees.length) buildTrees(group, T.trees, { random: treeRandom, ground: groundY, hue: [.17, .10, .42, .20], shared }); if (T.cars.length) buildParked(group, T.cars, groundY); await pause();
  }
  mesh(signGeometry(signs), signMaterial(), { receive: false }); if (balconies.length) buildBalconies(group, balconies);
  // Cones on the outside of the sharp corners.
  const at = []; for (let i = 0, was = -99; i < N; i++) if (Math.abs(bendAt(i * DS)) > 1 / 32 && i - was > 60) { was = i; for (let k = 0; k < 4; k++) { const s = i * DS + 2 + k * 3.2, d = -Math.sign(bendAt(i * DS)) * (HALF + 1.4), q = beside(s, d); if (outside(...q) < -.5 && offRoad(...q) > .5) at.push(q); } }
  const coneMesh = trafficCones(at.length); group.add(coneMesh);
  return { boxes: [], circles: [], cones: at.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY, bounds: BOUNDS, minimap, spawn: SPAWN, outside, tight: true, track: { ...plan, kerbAt: () => 1 }, mirrorNear: () => false };
}

function minimap(ctx, size) {
  const B = BOUNDS, scale = size / (Math.max(B.x1 - B.x0, B.z1 - B.z0) - 40), ox = size / 2 - (B.x0 + B.x1) / 2 * scale, oy = size / 2 - (B.z0 + B.z1) / 2 * scale, line = () => { ctx.beginPath(); PATH.forEach(([x, z], i) => { if (i % 4 === 0) ctx[i ? 'lineTo' : 'moveTo'](ox + x * scale, oy + z * scale); }); ctx.closePath(); };
  ctx.lineJoin = 'round'; line(); ctx.strokeStyle = '#1c1424'; ctx.lineWidth = 19; ctx.stroke(); line(); ctx.strokeStyle = '#d9d6d2'; ctx.lineWidth = 12; ctx.stroke();
  const a = beside(START, 34), b = beside(START, -34); ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ox + a[0] * scale, oy + a[1] * scale); ctx.lineTo(ox + b[0] * scale, oy + b[1] * scale); ctx.stroke();
  return { scale, ox, oy };
}
