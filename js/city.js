// A few city blocks at sunset: 3 x 3 blocks with a roundabout, a car park for donuts and a quay on the sunny side.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { billboards } from './brand.js';
import { Walls, facadeMaterial, STYLE, FLOOR, GROUND, baysOf } from './city-facade.js';
import { XS, ZS, HALF, KERB, EDGE, ROUND, PLAZA, SPAWN, blocks, strips, raised, outline, outerOutline, groundY, groundY as cityGround, rnd, rnd as cityRandom, range, pick } from './city-plan.js';
import { SPOTS } from './city-spots.js';
export { SPAWN };

const INSET = 5.6, DEPTH = 14;                        // pavement width and building depth
export const SIGNS = [['Mokka & Milk', '#ffb45c'], ['LUMINA BAR', '#ff4f6d'], ['Vinyl 46', '#62d2ff'], ['Pasta Vento', '#ffd36b'], ['Hotel Aurelia', '#ffe9c4'], ['NOODLE HAUS', '#ff6a3a'],
  ['Kiosk 24', '#7dffb0'], ['Studio Nord', '#cfe4ff'], ['Bakery Zelta', '#ffc27a'], ['Garage Sixline', '#ff5038'], ['Book Fox', '#9fe0c8'], ['TANGO', '#ff5fb0'],
  ['Optika Lunet', '#8ec5ff'], ['Bloom & Stem', '#a8f08a'], ['Pixel Arcade', '#b58bff'], ['Apteka Verde', '#58f29a']];
const STONE = [0xb9a27e, 0xc9b48f, 0x9c8a78, 0xb38a62, 0xa8a49a, 0xc2a79a, 0x8e9a94], BRICK = [0x7a3a28, 0x8a4a32, 0x6b3a30], PANEL = [0x8d8f92, 0x5d6268, 0xa39d92], ROOF = [0x5a2d22, 0x2f3338, 0x4a2a24, 0x3a3d42];

export function buildCity(scene, { groundMaterial, pavementMaterial }) {
  const solid = new Pile(), glow = new Pile(), flat = new Pile(), walls = new Walls();
  const boxes = [], circles = [], lamps = [], trees = [], parked = [], balconies = [], signs = [];
  const mesh = (geo, mat, { cast = false, receive = true, ground = false } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; if (ground) m.userData.ground = true; m.matrixAutoUpdate = false; scene.add(m); return m;
  };

  // ---------- Ground ----------
  const plane = new THREE.PlaneGeometry(EDGE.x1 - EDGE.x0, EDGE.z1 - EDGE.z0, 8, 8).rotateX(-Math.PI / 2);
  mesh(plane, groundMaterial, { ground: true });
  const topShape = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const tops = new Pile(), up = [1, 1, 1], M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, KERB, 0);
  const kerbCol = rgb(0x9a958c);
  const kerb = (pts, sign) => pts.forEach((a, k) => {                 // vertical face plus a light strip on top
    const b = pts[(k + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) return;
    const face = [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], KERB, b[1]], [a[0], KERB, a[1]]]; if (sign > 0) face.reverse(); flat.quad(...face, kerbCol);
    const nx = (b[1] - a[1]) / l * .16 * sign, nz = -(b[0] - a[0]) / l * .16 * sign, y = KERB + .004;
    const strip = [[a[0], y, a[1]], [b[0], y, b[1]], [b[0] - nx, y, b[1] - nz], [a[0] - nx, y, a[1] - nz]]; if (sign > 0) strip.reverse(); flat.quad(...strip, kerbCol);
  });
  for (const b of raised) { const pts = outline(b); tops.add(new THREE.ShapeGeometry(topShape(pts)), M, up); kerb(pts, 1); }
  {
    const outer = topShape([[EDGE.x1, EDGE.z1], [EDGE.x0, EDGE.z1], [EDGE.x0, EDGE.z0], [EDGE.x1, EDGE.z0]]), hole = outerOutline();
    outer.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z)))); tops.add(new THREE.ShapeGeometry(outer), M, up); kerb(hole, -1);
  }
  mesh(tops.geometry(), pavementMaterial, { ground: true });

  // ---------- Road paint ----------
  const white = rgb(0xcfcbbf), yellow = rgb(0xd09a2c);
  const stripe = (x0, x1, z0, z1, col = white) => flat.quad([x0, .012, z1], [x1, .012, z1], [x1, .012, z0], [x0, .012, z0], col);
  const isRound = (x, z) => x === ROUND.x && z === ROUND.z;
  const reach = (x, z) => isRound(x, z) ? 27 : 19.5;                    // where the straight kerb begins
  const arrow = (x, z, dx, dz) => {                                     // straight-ahead arrow pointing along (dx, dz)
    const P = (f, s) => [x + dx * f - dz * s, .013, z + dz * f + dx * s];
    flat.quad(P(-1.6, -.09), P(.4, -.09), P(.4, .09), P(-1.6, .09), white); flat.quad(P(.3, -.42), P(1.6, 0), P(1.6, 0), P(.3, .42), white);
  };
  const road = (ax, az, bx, bz) => {                                    // one stretch between two junctions
    const alongX = az === bz, a = (alongX ? ax : az) + reach(ax, az), b = (alongX ? bx : bz) - reach(bx, bz), c = alongX ? az : ax;
    const put = (p0, p1, q0, q1, col) => alongX ? stripe(p0, p1, c + q0, c + q1, col) : stripe(c + q0, c + q1, p0, p1, col);
    for (const [end, dir] of [[a, 1], [b, -1]]) {
      const s = (p, q) => dir > 0 ? [end + p, end + q] : [end - q, end - p];
      for (let q = -HALF + .7; q < HALF - .5; q += 1.02) put(...s(0, 3.2), q, q + .5);
      const right = alongX ? dir : -dir;                                // traffic keeps right and stops before the crossing
      put(...s(4.4, 4.8), right > 0 ? -HALF + .3 : .1, right > 0 ? -.1 : HALF - .3);
      const lane = (right > 0 ? -1 : 1); for (const q of [2.3, 6.6]) alongX ? arrow(end + dir * 9, c + lane * q, -dir, 0) : arrow(c + lane * q, end + dir * 9, 0, -dir);
      put(...s(4.4, 14), -.06, .06);
    }
    for (let p = a + 15; p < b - 16; p += 6) put(p, p + 3, -.06, .06);
    for (let p = a + 5; p < b - 6; p += 4.5) for (const q of [-4.5, 4.5]) put(p, p + 1.6, q - .05, q + .05);
    put(a + 4, b - 4, -HALF + .28, -HALF + .38, yellow); put(a + 4, b - 4, HALF - .38, HALF - .28, yellow);
  };
  for (const z of ZS) for (let i = 0; i < 3; i++) road(XS[i], z, XS[i + 1], z);
  for (const x of XS) for (let j = 0; j < 3; j++) road(x, ZS[j], x, ZS[j + 1]);
  const ring = (x, z, r, w, dash, col = white) => { const n = Math.round(r * 7); for (let k = 0; k < n; k++) if (!dash || k % 8 < 4) { const a = k / n * 2 * Math.PI, b = (k + 1) / n * 2 * Math.PI, P = (t, R) => [x + Math.cos(t) * R, .013, z + Math.sin(t) * R]; flat.quad(P(b, r), P(b, r + w), P(a, r + w), P(a, r), col); } };
  ring(ROUND.x, ROUND.z, ROUND.inner + .5, .14, false); ring(ROUND.x, ROUND.z, 16.4, .12, true);

  // ---------- Car park ----------
  const P = PLAZA, bayLines = (x0, x1, z, d) => { for (let x = x0; x <= x1 + .01; x += 2.7) stripe(x - .05, x + .05, Math.min(z, z + d), Math.max(z, z + d)); };
  bayLines(70, 134.8, P.z0 + 1, 5.2); stripe(70, 134.8, P.z0 + .95, P.z0 + 1.05); bayLines(80.8, 134.8, P.z1 - 1, -5.2); stripe(80.8, 134.8, P.z1 - 1.05, P.z1 - .95);
  ring(100, 0, 16, .16, false); ring(100, 0, 6.5, .16, true);
  const cones = []; for (let k = 0; k < 8; k++) cones.push([100 + Math.cos(k * Math.PI / 4) * 2.1, Math.sin(k * Math.PI / 4) * 2.1]);
  for (let k = 0; k < 6; k++) cones.push([124, -20 + k * 8]);

  // ---------- Street furniture ----------
  const pole = new THREE.CylinderGeometry(.055, .1, 1, 8).translate(0, .5, 0), IRON = rgb(0x23282b), at = new THREE.Matrix4();
  const post = (x, z, h, thick = 1, col = IRON, y = KERB) => solid.add(pole, at.makeScale(thick, h, thick).setPosition(x, y, z), col);
  const LAMP = [3.6, 2.35, 1.25];
  const lamp = (x, z, dx, dz, y = KERB) => {                               // dx, dz: which way the arm points
    post(x, z, 7.6, 1, IRON, y); solid.box(x - .2, x + .2, y, y + .7, z - .2, z + .2, IRON, { taper: .06 });
    const ex = x + dx * 2, ez = z + dz * 2; solid.box(Math.min(x, ex) - .04, Math.max(x, ex) + .04, y + 7.5, y + 7.6, Math.min(z, ez) - .04, Math.max(z, ez) + .04, IRON);
    solid.box(ex - .2 - Math.abs(dx) * .22, ex + .2 + Math.abs(dx) * .22, y + 7.42, y + 7.56, ez - .2 - Math.abs(dz) * .22, ez + .2 + Math.abs(dz) * .22, IRON);
    glow.box(ex - .15 - Math.abs(dx) * .2, ex + .15 + Math.abs(dx) * .2, y + 7.36, y + 7.42, ez - .15 - Math.abs(dz) * .2, ez + .15 + Math.abs(dz) * .2, LAMP, { bottom: true, top: false });
    lamps.push({ x: ex, y: y + 7.35, z: ez }); circles.push({ x, z, r: .16 });
  };
  const tree = (x, z, s = 1, grate = true) => { trees.push([x, z, s * range(.85, 1.15), rnd() * 6.3]); circles.push({ x, z, r: .24, on: 'tree' }); if (grate) flat.quad([x - .7, KERB + .008, z + .7], [x + .7, KERB + .008, z + .7], [x + .7, KERB + .008, z - .7], [x - .7, KERB + .008, z - .7], rgb(0x2b2119)); };
  const WOOD = rgb(0x6b4327);
  const bench = (x, z, alongX, face) => {
    const B = (u0, u1, y0, y1, v0, v1, c) => { const [a, b] = [v0 * face, v1 * face].sort((p, q) => p - q); alongX ? solid.box(x + u0, x + u1, y0, y1, z + a, z + b, c) : solid.box(x + a, x + b, y0, y1, z + u0, z + u1, c); };
    for (const v of [-.18, 0, .18]) B(-.85, .85, .52, .56, v - .07, v + .07, WOOD); for (const y of [.7, .86]) B(-.85, .85, y, y + .11, -.32, -.28, WOOD);
    for (const u of [-.65, .65]) B(u - .04, u + .04, KERB, .98, -.3, -.22, IRON), B(u - .04, u + .04, KERB, .52, .12, .2, IRON);
    boxes.push(alongX ? { x0: x - .85, x1: x + .85, z0: z - .32, z1: z + .32 } : { x0: x - .32, x1: x + .32, z0: z - .85, z1: z + .85 });
  };
  const bin = (x, z) => { solid.at(new THREE.CylinderGeometry(.24, .2, .85, 10), x, KERB + .43, z, rgb(0x1f3a30)); solid.at(new THREE.CylinderGeometry(.26, .26, .07, 10), x, KERB + .9, z, IRON); };
  const CAR = [0x9b1c1c, 0xd8d8d4, 0x20242a, 0x5f6e7a, 0x1d4a3a, 0xb8b2a4, 0x274a80, 0x7a7f84];
  // One kerb side of a block: slots every 5.6 m that hold a lamp, a tree, a parked car or a bench.
  const kerbSide = (x0, z0, x1, z1, inX, inZ, busy) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, n = Math.floor(len / 5.6), gap = len / n;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) * gap, X = d => x0 + ux * t + inX * d, Z = d => z0 + uz * t + inZ * d;
      if (k % 5 === 2) lamp(X(.75), Z(.75), -inX, -inZ);
      else if (busy && rnd() < .62) { parked.push([X(1.3), Z(1.3), Math.atan2(ux, uz) + (rnd() < .5 ? Math.PI : 0), pick(CAR)]); const l = 2.12, w = .9; boxes.push({ x0: X(1.3) - (ux ? l : w), x1: X(1.3) + (ux ? l : w), z0: Z(1.3) - (ux ? w : l), z1: Z(1.3) + (ux ? w : l) }); }
      else if (k % 5 === 0 || k % 5 === 4 || rnd() < .4) tree(X(1.5), Z(1.5));
      else if (rnd() < .6) { bench(X(1.1), Z(1.1), ux !== 0, (ux ? inZ : inX)); if (rnd() < .6) bin(X(1.1) + ux * 1.7, Z(1.1) + uz * 1.7); }
    }
  };

  // ---------- Buildings ----------
  const awning = (x0, x1, z0, z1, side, col) => {                          // striped cloth over a shop window
    const n = 9, white = rgb(0xd8d2c4), out = 1.35, y1 = 3.45, y0 = 2.85;
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n, c = k % 2 ? white : col;
      const L = (t, o) => side === 0 ? [x0 + (x1 - x0) * t, z1 + o] : side === 2 ? [x1 - (x1 - x0) * t, z0 - o] : side === 1 ? [x1 + o, z1 - (z1 - z0) * t] : [x0 - o, z0 + (z1 - z0) * t];
      const [ax, az] = L(a, .02), [bx, bz] = L(b, .02), [cx, cz] = L(b, out), [dx, dz] = L(a, out);
      solid.quad([dx, y0, dz], [cx, y0, cz], [bx, y1, bz], [ax, y1, az], c); solid.quad([ax, y1 - .02, az], [bx, y1 - .02, bz], [cx, y0 - .02, cz], [dx, y0 - .02, dz], c.map(v => v * .6)); solid.quad([dx, y0 - .22, dz], [cx, y0 - .22, cz], [cx, y0, cz], [dx, y0, dz], c);
    }
  };
  const building = (x0, x1, z0, z1, floors, style, shops, solidBase = true) => {
    const seed = rnd(), base = style === STYLE.brick ? pick(BRICK) : style >= STYLE.modern ? pick(PANEL) : pick(STONE), col = rgb(base), y1 = GROUND + floors * FLOOR + .5;
    walls.box(x0, x1, z0, z1, 0, y1, style, seed, col, shops); if (solidBase) boxes.push({ x0, x1, z0, z1 });
    const trimCol = style >= STYLE.modern ? rgb(0x3a3d40) : rgb(base, 1.25), w = x1 - x0, d = z1 - z0;
    const band = (y, h, o, c = trimCol) => solid.box(x0 - o, x1 + o, y, y + h, z0 - o, z1 + o, c, { bottom: true });
    if (style <= STYLE.brick) { band(GROUND - .3, .22, .16); band(y1 - .28, .16, .22); band(y1 - .12, .22, .42); } else band(y1 - .2, .5, .06);
    const kind = style >= STYLE.modern ? 'flat' : pick(['mansard', 'mansard', 'hip', 'flat']);
    const rc = rgb(pick(ROOF));
    if (kind === 'mansard') {
      const h = 3, t = 1.5; solid.box(x0, x1, y1 + .1, y1 + h, z0, z1, rc, { taper: t, roof: rgb(0x35363a) });
      const dormer = (cx, cz, dx, dz) => { const W = .75; solid.box(cx - (dz ? W : .9), cx + (dz ? W : .9), y1 + .7, y1 + 2.5, cz - (dx ? W : .9), cz + (dx ? W : .9), col, { roof: rc }); const lit = rnd() > .5 ? rgb(0xffb066, 1.3) : rgb(0x0c1216), f = .92, P = (s, y) => [cx + dx * f + dz * s, y, cz + dz * f - dx * s]; glow.quad(P(-.5, y1 + .95), P(.5, y1 + .95), P(.5, y1 + 2.2), P(-.5, y1 + 2.2), lit); };
      for (let k = 0, n = baysOf(style, w); k < n; k += 2) { const x = x0 + (k + .5) * w / n; if (x - x0 > 1.6 && x1 - x > 1.6) { dormer(x, z1 - 1.1, 0, 1); dormer(x, z0 + 1.1, 0, -1); } }
    } else if (kind === 'hip') {
      const t = Math.min(w, d) / 2 - .05; const h = t * .62; solid.box(x0 - .3, x1 + .3, y1 + .1, y1 + h, z0 - .3, z1 + .3, rc, { taper: t + .3 });
    } else {
      for (const [a, b, c, e] of [[x0, x1, z0, z0 + .25], [x0, x1, z1 - .25, z1], [x0, x0 + .25, z0, z1], [x1 - .25, x1, z0, z1]]) solid.box(a, b, y1, y1 + .75, c, e, trimCol);
      for (let k = 0; k < 3; k++) { const s = range(.6, 1.5), x = range(x0 + 2.2, x1 - 2.2), z = range(z0 + 2.2, z1 - 2.2); solid.box(x - s, x + s, y1, y1 + range(.8, 2), z - s * .7, z + s * .7, rgb(0x6d7072)); }
      if (style === STYLE.tower) { post((x0 + x1) / 2, (z0 + z1) / 2, 9, 1.4, IRON, y1); glow.at(new THREE.SphereGeometry(.22, 8, 6), (x0 + x1) / 2, y1 + 9.1, (z0 + z1) / 2, [4, .2, .1]); }
    }
    if (kind !== 'flat') for (let k = 0; k < 2; k++) { const x = range(x0 + 2, x1 - 2), z = (z0 + z1) / 2 + range(-1.5, 1.5); solid.box(x - .45, x + .45, y1 + 1, y1 + 5, z - .3, z + .3, rgb(0x6e4030)); }
    // Signs, awnings and balconies on the street sides.
    shops.forEach((on, side) => {
      if (!on) return;
      const len = side % 2 ? d : w, n = Math.max(1, Math.round(len / 4.6)), step = len / n;
      const spot = (t, o) => side === 0 ? [x0 + t, z1 + o] : side === 2 ? [x1 - t, z0 - o] : side === 1 ? [x1 + o, z1 - t] : [x0 - o, z0 + t];
      const [nx, nz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][side];
      for (let k = 0; k + 1 <= n; k += 2) {
        const span = Math.min(2, n - k) * step, id = rnd() * SIGNS.length | 0; if (rnd() < .12) continue;
        const [x, z] = spot(k * step + span / 2, .14); signs.push([x, 3.72, z, Math.atan2(nx, nz), Math.min(span - .8, 4.4), id]);
        if (rnd() < .42) { const [ax, az] = spot(k * step + .3, 0), [bx, bz] = spot(k * step + span - .3, 0); awning(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), side, rgb(pick([0x8c1f1f, 0x1f4f3f, 0x20406e, 0x9a6a1c]))); }
        else if (rnd() < .5) { const [bx, bz] = spot(k * step + .15, .85); for (const r of [Math.PI / 2, -Math.PI / 2]) signs.push([bx + Math.sin(Math.atan2(nx, nz) + r) * .05, 5.1, bz + Math.cos(Math.atan2(nx, nz) + r) * .05, Math.atan2(nx, nz) + r, 1.5, id]); }
      }
      if (style <= STYLE.shutters && rnd() < .75) {
        const bays = baysOf(style, len), odd = rnd() * 2 | 0;
        for (let f = 1; f < floors; f++) for (let b = 1; b + 1 < bays; b++) if ((b + odd) % 3 === 0) { const [x, z] = spot((b + .5) * len / bays, 0); balconies.push([x, GROUND + f * FLOOR + .72, z, Math.atan2(nx, nz)]); }
      }
    });
  };
  const chooseStyle = () => pick([STYLE.plaster, STYLE.plaster, STYLE.shutters, STYLE.shutters, STYLE.brick, STYLE.modern]);
  const nearRound = (x0, x1, z0, z1) => Math.hypot(Math.max(x0 - ROUND.x, ROUND.x - x1, 0), Math.max(z0 - ROUND.z, ROUND.z - z1, 0)) < 29;
  const lots = (a, b) => { const n = Math.max(1, Math.round((b - a) / 18)), cut = [a]; for (let k = 1; k < n; k++) cut.push(a + (b - a) * k / n + range(-2, 2)); cut.push(b); return cut; };
  for (const b of blocks) {
    if (b.plaza) continue;
    const X0 = b.x0 + INSET, X1 = b.x1 - INSET, Z0 = b.z0 + INSET, Z1 = b.z1 - INSET, H = () => 3 + (rnd() * 5 | 0);
    for (const [z0, z1, front] of [[Z0, Z0 + DEPTH, 2], [Z1 - DEPTH, Z1, 0]]) {
      const cut = lots(X0, X1);
      for (let k = 0; k + 1 < cut.length; k++) {
        if (nearRound(cut[k], cut[k + 1], z0, z1)) continue;
        const first = k === 0, last = k + 2 === cut.length, shops = [+(front === 0), +last, +(front === 2), +first];
        const tower = (b.i + b.j * 2) % 4 === 1 && front === 0 && k === 1;
        building(cut[k], cut[k + 1], z0, z1, tower ? 15 : H(), tower ? STYLE.tower : chooseStyle(), shops);
      }
    }
    for (const [x0, x1, front] of [[X0, X0 + DEPTH, 3], [X1 - DEPTH, X1, 1]]) {
      const cut = lots(Z0 + DEPTH, Z1 - DEPTH);
      for (let k = 0; k + 1 < cut.length; k++) if (!nearRound(x0, x1, cut[k], cut[k + 1])) building(x0, x1, cut[k], cut[k + 1], H(), chooseStyle(), [0, +(front === 1), 0, +(front === 3)]);
    }
    // Kerb sides: x-running ones face -z and +z, then the two along z. Cars park on some of them.
    const r = 14, cutAt = (x, z) => Math.hypot(x - ROUND.x, z - ROUND.z) < 14 ? 26 : r;
    kerbSide(b.x0 + cutAt(b.x0, b.z0), b.z0, b.x1 - cutAt(b.x1, b.z0), b.z0, 0, 1, b.j !== 1); kerbSide(b.x0 + cutAt(b.x0, b.z1), b.z1, b.x1 - cutAt(b.x1, b.z1), b.z1, 0, -1, b.j !== 0);
    kerbSide(b.x0, b.z0 + cutAt(b.x0, b.z0), b.x0, b.z1 - cutAt(b.x0, b.z1), 1, 0, b.i === 1); kerbSide(b.x1, b.z0 + cutAt(b.x1, b.z0), b.x1, b.z1 - cutAt(b.x1, b.z1), -1, 0, b.i === 0);
    // Pocket park where a block meets the roundabout.
    for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) if (Math.hypot(x - ROUND.x, z - ROUND.z) < 14) {
      const sx = Math.sign(x - ROUND.x), sz = Math.sign(z - ROUND.z), Q = (u, v) => [ROUND.x + sx * u, ROUND.z + sz * v];
      for (const [u, v] of [[22, 22], [29, 19], [19, 29]]) tree(...Q(u, v), 1.15);
      const [bx, bz] = Q(25.5, 25.5); bench(bx, bz, true, -sz); lamp(...Q(20.5, 20.5), 0, 0);
    }
  }
  // Traffic lights at the inner junctions, on the pavement corners.
  const signal = (x, z, dx, dz, green) => {
    post(x, z, 3.4, 1.1); circles.push({ x, z, r: .16 }); solid.box(x - .17, x + .17, 2.6, 3.65, z - .17, z + .17, rgb(0x101214));
    const o = .18, P = (s, y) => [x + dx * o + dz * s, y, z + dz * o - dx * s];
    [[3.4, green ? [.05, .008, .005] : [4, .16, .08]], [3.12, [.05, .03, .004]], [2.84, green ? [.12, 3.2, 1.1] : [.004, .04, .015]]].forEach(([y, c]) => glow.quad(P(-.1, y - .1), P(.1, y - .1), P(.1, y + .1), P(-.1, y + .1), c));
  };
  for (const x of [-50, 50]) for (const z of [-46, 46]) if (!isRound(x, z)) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const o = HALF + 1, f = HALF + 7.2;                                    // facing the traffic that comes towards the junction
    signal(x + sx * (sx === sz ? f : o), z + sz * (sx === sz ? o : f), sx === sz ? sx : 0, sx === sz ? 0 : sz, sx === sz);
  }

  // Roundabout centre: hedge, lawn, trees and a lit obelisk.
  { const { x, z } = ROUND, G = rgb(0x2c4220), g = new THREE.CylinderGeometry(6.1, 6.3, .5, 48, 1); solid.at(g, x, .3, z, rgb(0x8b857a));
    solid.at(new THREE.SphereGeometry(5.8, 40, 8, 0, 6.2832, 0, .5).scale(2.05, 1.2, 2.05).translate(0, -5.85, 0), x, 1.0, z, G);
    solid.at(new THREE.TorusGeometry(5.4, .42, 7, 48).rotateX(Math.PI / 2), x, .75, z, rgb(0x1f3316));
    solid.box(x - .95, x + .95, .6, 1.9, z - .95, z + .95, rgb(0xb3a68f)); solid.box(x - .6, x + .6, 1.9, 9, z - .6, z + .6, rgb(0xc2b49a), { taper: .22 }); solid.box(x - .38, x + .38, 9, 9.9, z - .38, z + .38, rgb(0xd09a3c), { taper: .37 });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .785; trees.push([x + Math.cos(a) * 3.8, z + Math.sin(a) * 3.8, .62, a]); glow.box(x + Math.cos(a) * 1.7 - .13, x + Math.cos(a) * 1.7 + .13, .95, 1.1, z + Math.sin(a) * 1.7 - .13, z + Math.sin(a) * 1.7 + .13, LAMP); }
    circles.push({ x, z, r: 6.4 }); }
  // Car park: planted strips, tall lamps on concrete feet, parked cars in the bays and a parking sign.
  for (const s of strips) for (let z = s.z0 + 4; z < s.z1 - 2; z += 7.5) tree((s.x0 + s.x1) / 2, z, .95);
  for (const [x, z] of [[78, -26], [122, -26], [78, 26], [122, 26]]) { solid.at(new THREE.CylinderGeometry(.5, .55, .85, 16), x, .42, z, yellow); circles.push({ x, z, r: .55 }); lamp(x, z, 1, 0, 0); circles.pop(); lamp(x, z, -1, 0, 0); circles.pop(); }
  for (const [n, z, h] of [[0, P.z0 + 3.6, 0], [1, P.z0 + 3.6, 0], [4, P.z0 + 3.6, 1], [20, P.z0 + 3.6, 0], [21, P.z0 + 3.6, 1], [23, P.z0 + 3.6, 0], [6, P.z1 - 3.6, 1], [17, P.z1 - 3.6, 0], [22, P.z1 - 3.6, 1], [23, P.z1 - 3.6, 1]]) { const x = 71.35 + n * 2.7; parked.push([x, z, h * Math.PI, pick(CAR)]); boxes.push({ x0: x - .9, x1: x + .9, z0: z - 2.12, z1: z + 2.12 }); }

  // ---------- Edges ----------
  const conc = rgb(0x8f8b84), red = rgb(0x9c2a22), wallRun = (x0, x1, z0, z1) => { const alongX = x1 - x0 > z1 - z0, a = alongX ? x0 : z0, b = alongX ? x1 : z1, n = Math.round((b - a) / 4), s = (b - a) / n; for (let k = 0; k < n; k++) { const p = a + k * s + .04, q = p + s - .08, c = k % 6 === 0 ? red : conc; alongX ? solid.box(p, q, 0, .95, z0, z1, c, { taper: .1 }) : solid.box(x0, x1, 0, .95, p, q, c, { taper: .1 }); } boxes.push({ x0, x1, z0, z1 }); };
  wallRun(EDGE.x0 - .6, EDGE.x0, EDGE.z0, EDGE.z1); wallRun(EDGE.x0, EDGE.x1, EDGE.z0 - .6, EDGE.z0); wallRun(EDGE.x0, EDGE.x1, EDGE.z1, EDGE.z1 + .6);
  // The sunny side is a quay: a stone parapet with railings, then water.
  solid.box(EDGE.x1, EDGE.x1 + .5, 0, .55, EDGE.z0 - .6, EDGE.z1 + .6, rgb(0x9a9184)); for (const y of [.8, 1.05]) solid.box(EDGE.x1 + .2, EDGE.x1 + .27, y, y + .06, EDGE.z0, EDGE.z1, IRON);
  for (let z = EDGE.z0; z <= EDGE.z1; z += 3) solid.box(EDGE.x1 + .18, EDGE.x1 + .3, .5, 1.12, z - .06, z + .06, IRON); boxes.push({ x0: EDGE.x1, x1: EDGE.x1 + .6, z0: EDGE.z0, z1: EDGE.z1 });
  for (let z = -120; z <= 125; z += 35) lamp(EDGE.x1 - .8, z, -1, 0);
  for (let x = -125; x <= 130; x += 34) { lamp(x, EDGE.z0 + .8, 0, 1); lamp(x, EDGE.z1 - .8, 0, -1); tree(x + 17, EDGE.z0 + 1.4); tree(x + 17, EDGE.z1 - 1.4); }
  for (let z = -112; z <= 120; z += 34) { lamp(EDGE.x0 + .8, z, 1, 0); tree(EDGE.x0 + 1.4, z + 17); }

  // Rows of houses behind the barriers, and a skyline further out. They need no colliders.
  for (const [z0, z1, side] of [[EDGE.z0 - 17, EDGE.z0 - 3, 0], [EDGE.z1 + 3, EDGE.z1 + 17, 2]]) { const cut = lots(-184, 150); for (let k = 0; k + 1 < cut.length; k++) building(cut[k], cut[k + 1], z0, z1, 3 + (rnd() * 5 | 0), chooseStyle(), [+(side === 0), 0, +(side === 2), 0], false); }
  { const cut = lots(-150, 150); for (let k = 0; k + 1 < cut.length; k++) building(EDGE.x0 - 17, EDGE.x0 - 3, cut[k], cut[k + 1], 3 + (rnd() * 5 | 0), chooseStyle(), [0, 1, 0, 0], false); }
  for (let k = 0; k < 95; k++) {
    const a = .5 + k / 95 * 5.3 + rnd() * .04, d = range(270, 480), x = Math.cos(a) * d, z = Math.sin(a) * d, h = 18 + rnd() ** 2.6 * 85, w = range(9, 16);
    if (Math.abs(x) < 200 && Math.abs(z) < 185) continue; walls.box(x - w, x + w, z - w * .8, z + w * .8, 0, h, h > 45 ? STYLE.tower : STYLE.modern, rnd(), rgb(pick(PANEL), .7)); solid.box(x - w, x + w, h, h + 1, z - w * .8, z + w * .8, rgb(0x35363a));
  }
  for (let k = 0; k < 34; k++) {                                            // far shore, low where the sun sits
    const z = -420 + k * 27 + range(-8, 8), x = 640 + range(0, 90), h = Math.abs(z - 170) < 70 ? range(9, 16) : 14 + rnd() ** 2 * 70, w = range(9, 15);
    walls.box(x - w, x + w, z - w, z + w, -1, h, h > 45 ? STYLE.tower : STYLE.modern, rnd(), rgb(pick(PANEL), .6)); solid.box(x - w, x + w, h, h + 1, z - w, z + w, rgb(0x35363a));
  }

  // ---------- Meshes ----------
  mesh(walls.geometry(), facadeMaterial(), { cast: true });
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 });
  mesh(solid.geometry(), solidMat, { cast: true });
  mesh(flat.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { ground: true });
  mesh(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), { receive: false });
  mesh(signGeometry(signs), signMaterial(), { receive: false });
  buildWater(scene); buildTrees(scene, trees); buildParked(scene, parked); buildBalconies(scene, balconies);

  // Cones, animated by the game.
  const coneMesh = trafficCones(cones.length);
  cones.forEach(([x, z], i) => coneMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z))); scene.add(coneMesh);

  // Rocket Bean billboards on the two planted strips by the car park, one looking each way.
  billboards(scene, [[61.4, KERB, -4, Math.PI / 2], [61.1, KERB, -4, -Math.PI / 2], [138.6, KERB, 0, -Math.PI / 2], [138.9, KERB, 0, Math.PI / 2]], { w: 6.4, h: 3.2, foot: 2.2, boxes });
  return { boxes, circles, cones: cones.map(([x, z]) => ({ x, z, home: [x, z] })), coneMesh, lamps, groundY, signs, bounds: { ...EDGE }, minimap };
}

// Draws the street map to fill a square canvas of `size`. Returns the scale and offsets: map x = ox + x * scale, map y = oy + z * scale.
function minimap(ctx, size) {
  const w = EDGE.x1 - EDGE.x0, h = EDGE.z1 - EDGE.z0, scale = size / Math.max(w, h), ox = size / 2, oy = size / 2, X = x => ox + x * scale, Z = z => oy + z * scale;
  ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#8d8792'; ctx.beginPath(); outerOutline().forEach(([x, z], k) => k ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2c44'; for (const b of raised) { ctx.beginPath(); outline(b).forEach(([x, z], k) => k ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#5c7a4a'; ctx.beginPath(); ctx.arc(X(ROUND.x), Z(ROUND.z), ROUND.inner * scale, 0, 7); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${size * .085}px sans-serif`; ctx.fillStyle = '#5fe0d8'; for (const s of SPOTS) ctx.fillText('★', X(s.at[0]), Z(s.at[1]));
  return { scale, ox, oy };
}

function buildWater(scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1800, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: .16, metalness: 0 }));
  m.material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <normal_fragment_maps>', `
      { vec2 p = vXZ; vec2 g = vec2(0.); float a = .035; for (int i = 0; i < 6; i++) { float t = float(i) * 2.4; vec2 d = vec2(cos(t), sin(t)); float f = .25 * exp2(float(i) * .75); g += d * cos(dot(p, d) * f + sin(p.y * f * .37 + t) * 1.7) * a / (1. + fwidth(dot(p, d) * f) * 2.); }
        normal = normalize(normal + (viewMatrix * vec4(-g.x, 0., -g.y, 0.)).xyz); }`);
  };
  m.position.set(EDGE.x1 + .5 + 700, -1.6, 0); scene.add(m);
  const land = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1800).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2b2a2d, roughness: 1 })); land.position.set(EDGE.x1 - 600, -.12, 0); land.userData.ground = true; scene.add(land);
  const quay = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1.8).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a443e, roughness: 1 })); quay.position.set(EDGE.x1 + .52, -.85, 0); scene.add(quay);
}

export function signGeometry(signs) {
  const p = [], n = [], uv = [], idx = [];
  signs.forEach(([x, y, z, ry, w, id], k) => {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hh = Math.min(.36, w / 8 * 1.05), u0 = (id % 2) / 2, v1 = 1 - (id >> 1) / 8;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + c * a * hw, y + b * hh, z - s * a * hw); n.push(s, 0, c); uv.push(u0 + (a + 1) / 4, v1 - (1 - b) / 16); }
    idx.push(...[0, 1, 2, 0, 2, 3].map(i => i + k * 4));
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export function signMaterial() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  SIGNS.forEach(([name, col], i) => {
    const x = (i % 2) * 512, y = (i >> 1) * 128; g.fillStyle = i % 3 === 1 ? '#1a1012' : '#0c0f12'; g.fillRect(x, y, 512, 128);
    g.strokeStyle = col; g.globalAlpha = .5; g.lineWidth = 3; g.strokeRect(x + 7, y + 7, 498, 114); g.globalAlpha = 1;
    g.font = `${i % 2 ? 'italic 600' : '700'} 74px ${['Georgia, serif', 'Arial, sans-serif', '"Trebuchet MS", sans-serif'][i % 3]}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = col; g.shadowBlur = 16; g.fillStyle = col; g.fillText(name, x + 256, y + 68, 460); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.45)'; g.fillText(name, x + 256, y + 68, 460);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(2.4, 2.4, 2.4) });
}

// Orange cones with white bands, `count` of them in one mesh.
export function trafficCones(count) {
  const prof = [[0, 0], [.24, 0], [.24, .04], [.165, .04], [.12, .25], [.075, .48], [.035, .7], [0, .7]].map(p => new THREE.Vector2(...p)), coneGeo = new THREE.LatheGeometry(prof, 18);
  { const c = [], q = coneGeo.attributes.position; for (let i = 0; i < q.count; i++) c.push(...(q.getY(i) > .45 && q.getY(i) < .5 || q.getY(i) > .24 && q.getY(i) < .26 ? [.95, .93, .9] : [1, .2, .035])); coneGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  const coneMesh = new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }), count); coneMesh.castShadow = true; coneMesh.frustumCulled = false;
  return coneMesh;
}

export function buildTrees(scene, trees, { random: rnd = cityRandom, ground = groundY, hue = [.08, .15, .55, .30], shared = {} } = {}) {
  const { leaf, mat, trunkGeo, bark } = shared.made ??= treeParts(rnd), at = new THREE.Object3D(), col = new THREE.Color(), crown = new THREE.InstancedMesh(leaf, mat, trees.length), trunk = new THREE.InstancedMesh(trunkGeo, bark, trees.length);
  trees.forEach(([x, z, s, r], i) => { at.position.set(x, ground(x, z), z); at.rotation.set(0, r, 0); at.scale.set(s, s * 1.12, s); at.updateMatrix(); crown.setMatrixAt(i, at.matrix); trunk.setMatrixAt(i, at.matrix); crown.setColorAt(i, col.setHSL(hue[0] + ((r * 7) % 1) * hue[1], hue[2], hue[3])); });
  for (const m of [crown, trunk]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
}
// The crown and trunk all trees of one map share.
function treeParts(rnd) {
  // Crowns are cards of leaves around a few clumps, shaded as if each clump were round.
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 230; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 50, v = 120 + rnd() * 110 | 0; g.save(); g.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.rotate(rnd() * 6.28); g.fillStyle = `rgb(${v},${v},${v * .8 | 0})`; g.beginPath(); g.ellipse(0, 0, 5.6, 2.9, 0, 0, 7); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const p = [], n = [], uv = [], idx = [], clumps = [[0, 4.6, 0, 1.65], [1.05, 4.0, .5, 1.15], [-.95, 4.1, .7, 1.2], [.2, 3.9, -1.1, 1.2], [-.3, 5.7, -.1, 1.1]], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const [cx, cy, cz, r] of clumps) for (let k = 0; k < 13; k++) {
    v.set(rnd() - .5, rnd() - .5, rnd() - .5).normalize(); const d = r * (.55 + rnd() * .4), s = .76 + rnd() * .34, o = p.length / 3;
    a.set(rnd() - .5, rnd() - .5, rnd() - .5).cross(v).normalize(); b.crossVectors(v, a).lerp(v, (rnd() - .5) * .9).normalize();
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(cx + v.x * d + (a.x * i + b.x * j) * s, cy + v.y * d + (a.y * i + b.y * j) * s, cz + v.z * d + (a.z * i + b.z * j) * s); n.push(v.x, v.y * .8 + .25, v.z); uv.push((i + 1) / 2, (j + 1) / 2); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); leaf.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); leaf.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: .4, roughness: .8, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };   // same shading on both sides of a leaf card
  const wood = new Pile();
  wood.at(new THREE.CylinderGeometry(.085, .15, 3.2, 7, 1, true), 0, 1.6, 0, [1, 1, 1]); for (let k = 0; k < 4; k++) wood.add(new THREE.CylinderGeometry(.025, .065, 1.9, 4, 1, true).translate(0, .95, 0), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.62, k * 1.57 + .4, 0, 'YXZ')).setPosition(0, 2.8, 0), [1, 1, 1]);
  return { leaf, mat, trunkGeo: wood.geometry(), bark: new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 1 }) };
}

export function buildParked(scene, cars, groundY = cityGround) {
  const shape = pts => new THREE.Shape(pts.map(q => new THREE.Vector2(...q)));
  const slab = (pts, w, b) => { const g = new THREE.ExtrudeGeometry(shape(pts), { depth: w - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, b - w / 2); g.rotateY(-Math.PI / 2); return g; };
  const I = new THREE.Matrix4(), paint = new Pile(), dark = new Pile(), lean = g => { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { q.setX(i, q.getX(i) * (1 - Math.max(0, q.getY(i) - .85) * .34) * (1 - .12 * Math.max(0, (Math.abs(q.getZ(i)) - 1.5) / .6) ** 2)); } g.computeVertexNormals(); return g; };
  paint.add(lean(slab([[-2.05, .3], [2.0, .27], [2.07, .5], [2.0, .7], [1.0, .9], [-1.9, .95], [-2.08, .8]], 1.76, .06)), I, [1, 1, 1]);
  paint.add(lean(slab([[.55, 1.2], [.1, 1.4], [-1.1, 1.42], [-1.5, 1.28], [-1.1, 1.34], [.05, 1.33]], 1.56, .03)), I, [1, 1, 1]);
  dark.add(lean(slab([[1.05, .86], [.15, 1.36], [-1.15, 1.37], [-1.85, .92]], 1.55, .02)), I, rgb(0x0a0e12));
  for (const z of [1.28, -1.3]) for (const x of [-.76, .76]) { dark.at(new THREE.CylinderGeometry(.32, .32, .22, 18).rotateZ(Math.PI / 2), x, .32, z, rgb(0x0b0b0c)); dark.at(new THREE.CylinderGeometry(.2, .2, .235, 12).rotateZ(Math.PI / 2), x, .32, z, rgb(0x8d9095)); }
  for (const x of [-.58, .58]) { dark.box(x - .2, x + .2, .56, .7, 1.9, 2.045, rgb(0xd8dcdc)); dark.box(x - .19, x + .19, .64, .8, -2.1, -1.95, rgb(0x8a0f10)); }
  dark.box(-.75, .75, .27, .4, 1.9, 2.1, rgb(0x101113)); dark.box(-.75, .75, .3, .42, -2.13, -1.95, rgb(0x101113)); dark.box(-.26, .26, .46, .56, -2.14, -2, rgb(0xd8d8d2)); dark.box(-.26, .26, .42, .52, 2, 2.11, rgb(0xd8d8d2));
  const a = new THREE.InstancedMesh(paint.geometry(), new THREE.MeshPhysicalMaterial({ metalness: .35, roughness: .35, clearcoat: 1, clearcoatRoughness: .08 }), cars.length), b = new THREE.InstancedMesh(dark.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .2 }), cars.length), at = new THREE.Object3D(), c = new THREE.Color();
  cars.forEach(([x, z, r, col], i) => { at.position.set(x, groundY(x, z), z); at.rotation.y = r; at.updateMatrix(); a.setMatrixAt(i, at.matrix); b.setMatrixAt(i, at.matrix); a.setColorAt(i, c.set(col)); });
  for (const m of [a, b]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
}

export function buildBalconies(scene, list) {
  const g = new Pile(), stone = rgb(0x9c9284), iron = rgb(0x1a1c1e); g.box(-.95, .95, -.12, 0, 0, .95, stone, { bottom: true }); for (const x of [-.7, .7]) g.box(x - .07, x + .07, -.42, -.12, 0, .5, stone);
  g.box(-.95, .95, .95, 1, .89, .94, iron, { bottom: true }); for (const x of [-.95, .9]) g.box(x, x + .05, .95, 1, 0, .94, iron, { bottom: true });
  const bar = (x, z) => { g.quad([x - .014, 0, z], [x + .014, 0, z], [x + .014, .95, z], [x - .014, .95, z], iron); g.quad([x, 0, z + .014], [x, 0, z - .014], [x, .95, z - .014], [x, .95, z + .014], iron); };
  for (let k = 0; k <= 13; k++) bar(-.92 + k * .1415, .915); for (let k = 1; k < 6; k++) { bar(-.925, k * .15); bar(.925, k * .15); }
  const m = new THREE.InstancedMesh(g.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }), list.length), at = new THREE.Object3D();
  list.forEach(([x, y, z, r], i) => { at.position.set(x, y, z); at.rotation.y = r; at.updateMatrix(); m.setMatrixAt(i, at.matrix); }); m.castShadow = m.receiveShadow = true; scene.add(m);
}
