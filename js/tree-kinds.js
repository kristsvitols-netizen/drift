// Ash, oak and birch: grown from the skeletons in js/tree-shapes.js, with the same twigs and wind as the city's other trees.
import * as THREE from 'three';
import { Pile, rgb } from './city-mesh.js';
import { Greenery, leafMaterial, leafTwigs, windy } from './foliage.js';
import { SHAPES } from './tree-shapes.js';
import { rnd } from './maths.js';

const TALL = 6.5;                                    // the height of each, in its own units
// hue, its spread, saturation and lightness of the leaves; the colour of the bark; for a birch, how much thicker its trunk is drawn, which also gets dark marks
const LOOK = { ash: [[.19, .07, .42, .22], 0x5a5248], oak: [[.22, .06, .40, .16], 0x43372b], birch: [[.155, .07, .50, .27], 0xb4afa4, 1.35] };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// A tube through points [x, y, z, radius], without ends. Each ring is square to the limb there.
function tube(pile, p, sides, col) {
  const n = p.length / 4, at = k => V(p[k * 4], p[k * 4 + 1], p[k * 4 + 2]), first = pile.count, a = V(), b = V(), q = V();
  for (let k = 0; k < n; k++) {
    const dir = at(Math.min(n - 1, k + 1)).sub(at(Math.max(0, k - 1))).normalize(), c = at(k); a.set(0, 0, 1).cross(dir); if (a.lengthSq() < .01) a.set(1, 0, 0).cross(dir); a.normalize(); b.crossVectors(dir, a);
    for (let i = 0; i < sides; i++) { const t = i / sides * Math.PI * 2; q.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); pile.p.push(...c.clone().addScaledVector(q, p[k * 4 + 3]).toArray()); pile.n.push(q.x, q.y, q.z); pile.c.push(...col); }
  }
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < sides; i++) { const o = first + k * sides, j = (i + 1) % sides; pile.i.push(o + i, o + j, o + i + sides, o + j, o + j + sides, o + i + sides); }
}

// The trunk again with many more rings, so that dark marks fit between them.
function birchTrunk(pile, p, thick, colour, R) {
  const rings = 22, line = [], first = pile.count, sides = 6, last = p.length / 4 - 1;
  for (let k = 0; k < rings; k++) { const f = k / (rings - 1) * last, i = Math.min(last - 1, Math.floor(f)), t = f - i; for (let j = 0; j < 4; j++) line.push((p[i * 4 + j] * (1 - t) + p[i * 4 + 4 + j] * t) * (j === 3 ? thick : 1)); }
  tube(pile, line, sides, colour);
  for (let k = 0; k < rings; k++) for (let i = 0; i < sides; i++) { const dark = R() < (k < 3 ? .7 : .3) ? .12 + R() * .2 : .85 + R() * .2, o = (first + k * sides + i) * 3; for (let j = 0; j < 3; j++) pile.c[o + j] *= dark; }
}

function grow({ wood, twigs }, colour, seed, birch) {
  const R = rnd(seed), G = new Greenery(), W = new Pile(), centre = V(0, 4.4, 0), dir = V(), foot = V();
  wood.forEach((p, i) => birch && !i ? birchTrunk(W, p, birch, rgb(colour), R) : tube(W, p, i ? 3 : 7, rgb(colour)));
  let far = 0; for (let i = 0; i < twigs.length; i += 7) far = Math.max(far, Math.hypot(twigs[i], twigs[i + 1] - 4.4, twigs[i + 2]));
  for (let i = 0, k = 0; i < twigs.length; i += 7, k++) {
    const [x, y, z, a, b, c, s] = twigs.slice(i, i + 7), out = Math.min(1, Math.hypot(x, y - 4.4, z) / far * 1.25), l = (.55 + .45 * out) * (.95 + .05 * (y - 3.6)), big = s * (1.15 + R() * .4);
    dir.set(a, b, c).normalize(); foot.set(x, y, z).addScaledVector(dir, -big * .5); G.twig(foot, dir, big, big, R() * 3.14, k % 4, centre, [l, l, l * .92], { fold: k % 3 ? 0 : .35, flex: 1, lift: .6 });
  }
  return { crown: G.geometry(), wood: W.geometry() };
}

export function treeKinds() {
  const leaves = leafMaterial(leafTwigs(), TALL, .25), bark = windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), TALL);
  return Object.entries(LOOK).map(([name, [hue, colour, birch]], i) => ({ name, hue, bark, ...leaves, ...grow(SHAPES[name], colour, 31 + i, birch) }));
}
