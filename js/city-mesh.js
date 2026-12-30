// Collects many small shapes into one mesh, with a colour per point.
import * as THREE from 'three';

export class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // Four corners, anticlockwise from the front.
  quad(a, b, c, d, col) {
    const k = this.count, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(...n); this.c.push(...col); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // A box by its limits. `taper` pulls the top in on every side.
  box(x0, x1, y0, y1, z0, z1, col, { taper = 0, bottom = false, top = true, roof = col } = {}) {
    const t = taper, X0 = x0 + t, X1 = x1 - t, Z0 = z0 + t, Z1 = z1 - t;
    this.quad([x0, y0, z1], [x1, y0, z1], [X1, y1, Z1], [X0, y1, Z1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [X0, y1, Z0], [X1, y1, Z0], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [X1, y1, Z0], [X1, y1, Z1], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [X0, y1, Z1], [X0, y1, Z0], col);
    if (top) this.quad([X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0], roof);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  }
  // Any three.js geometry, moved into place.
  add(geo, matrix, col) {
    const k = this.count, g = geo.attributes, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let j = 0; j < g.position.count; j++) {
      v.fromBufferAttribute(g.position, j).applyMatrix4(matrix); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.normal, j).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...col);
    }
    if (geo.index) for (const j of geo.index.array) this.i.push(k + j); else for (let j = 0; j < g.position.count; j++) this.i.push(k + j);
  }
  at(geo, x, y, z, col, ry = 0) { this.add(geo, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), col); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
}
export const rgb = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
