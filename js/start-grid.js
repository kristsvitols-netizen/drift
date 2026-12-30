// The four painted starting boxes, and which spot belongs to which player.
import * as THREE from 'three';

export const BOX_COLORS = ['#ff5a3c', '#4fc3ff', '#ffd54a', '#7ff0a4'];
const ROW = 8, NOSE = 2.9, SIDE = 3.6;               // metres from one row to the next, from the front of a box to the middle of its car, and from the middle of the road

// Where car `n` starts. On a track the boxes stand one behind the other on alternate sides; in the city two and two.
export function gridPlace(city, n) {
  const T = city.track; if (!T) { const { x, z, h } = city.spawn, s = Math.sin(h), c = Math.cos(h), back = ROW * (n >> 1), side = n % 2 ? city.gridWidth ?? 0 : 0; return { x: x - s * back + c * side, z: z - c * back - s * side, h }; }
  const P = T.GRID?.plan ?? T, s = (T.GRID?.s ?? T.START) - n * ROW - NOSE, d = n % 2 ? SIDE : -SIDE, [x, z] = P.beside(s, d), [tx, tz] = P.dirAt(s); return { x, z, h: Math.atan2(tx, tz) };
}
function picture(n) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.globalAlpha = .62; g.fillStyle = BOX_COLORS[n]; g.fillRect(14, 14, 228, 484); g.globalAlpha = 1; g.fillStyle = '#f4efe6'; g.fillRect(0, 0, 256, 22); g.fillRect(0, 0, 14, 512); g.fillRect(242, 0, 14, 512);
  g.font = '800 190px Saira, Arial Narrow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), 128, 400);
  g.globalCompositeOperation = 'destination-out'; let r = 7 + n; const R = () => (r = r * 16807 % 2147483647) / 2147483647;   // worn by tyres
  for (let i = 0; i < 1500; i++) { g.globalAlpha = R() * .5; const w = 1 + R() * 5; g.fillRect(R() * 256, R() * 512, w, w * (1 + R() * 3)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function startGrid(city) {
  const group = new THREE.Group(); group.userData.ground = true;
  for (let n = 0; n < 4; n++) {
    const p = gridPlace(city, n), s = Math.sin(p.h), c = Math.cos(p.h), P = [], U = [], I = [], M = 10;
    for (let i = 0; i <= M; i++) for (let j = 0; j <= 4; j++) { const f = NOSE - .4 - 5.4 * i / M, l = (j / 4 - .5) * 2.5, x = p.x + f * s + l * c, z = p.z + f * c - l * s; P.push(x, city.groundY(x, z) + .025, z); U.push(1 - j / 4, 1 - i / M); if (i < M && j < 4) { const k = i * 5 + j; I.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: picture(n), transparent: true, depthWrite: false, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; m.renderOrder = 1; group.add(m);
  }
  return group;
}
