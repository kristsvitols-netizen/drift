// Makes js/tree-shapes.js: the skeletons of a few leafy trees, grown by EZ-Tree (MIT, github.com/dgreenheck/ez-tree) and then slimmed down for phones.
// Only where the limbs and leaves are is kept. The bark and the leaves are the game's own. It needs three and @dgreenheck/ez-tree, which the game itself does not:
//   npm install --prefix /tmp/trees three @dgreenheck/ez-tree && node tools/make-tree-shapes.mjs /tmp/trees > js/tree-shapes.js
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rnd } from '../js/maths.js';

// EZ-Tree loads its pictures on import. They are not used here.
const picture = () => ({ addEventListener() {}, removeEventListener() {}, style: {} }); globalThis.document ??= { createElementNS: picture, createElement: picture };
const { Tree } = await import(pathToFileURL(resolve(process.argv[2], 'node_modules/@dgreenheck/ez-tree/build/ez-tree.es.js')));

const TOP = 6.5, LOW = 2.3;                          // height of a tree, and how low its leaves may hang
const KINDS = [
  { name: 'ash', preset: 'Ash Medium', twigs: 105, limbs: 24, wide: 2.7, size: 1.15 },
  { name: 'oak', preset: 'Oak Medium', twigs: 120, limbs: 24, wide: 2.9, size: 1.2 },
  { name: 'birch', preset: 'Aspen Medium', twigs: 90, limbs: 20, wide: 1.9, size: .95 },
];
const round = a => a.map(v => +v.toFixed(2)), mean = l => l[0].map((_, i) => l.reduce((a, p) => a + p[i], 0) / l.length), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function shape({ preset, twigs, limbs, wide, size }) {
  const tree = new Tree(), lines = [], indices = tree.generateBranchIndices;
  // A branch is rows of points around its middle; the first point of a row is there twice.
  tree.generateBranchIndices = function (o, b) {
    const n = b.segmentCount + 1, V = this.branches.verts, line = [];
    for (let k = 0; k <= b.sectionCount; k++) { const row = []; for (let j = 0; j < n - 1; j++) { const q = (o + k * n + j) * 3; row.push([V[q], V[q + 1], V[q + 2]]); } const c = mean(row); line.push([...c, far(c, row[0])]); }
    lines.push({ level: b.level, line }); indices.call(this, o, b);
  };
  tree.loadPreset(preset); lines.length = 0; tree.generate();
  const L = tree.leaves.verts, leaves = []; for (let i = 0; i < L.length; i += 12) { const p = k => [L[i + k * 3], L[i + k * 3 + 1], L[i + k * 3 + 2]]; leaves.push({ foot: mean([p(1), p(2)]), at: mean([p(0), p(1), p(2), p(3)]), tip: mean([p(0), p(3)]) }); }
  // To the size of the game's trees.
  const ys = leaves.map(l => l.at[1]), rs = leaves.map(l => Math.hypot(l.at[0], l.at[2])).sort((a, b) => a - b), up = TOP / Math.max(...ys), out = Math.min(up, wide / rs[Math.floor(rs.length * .97)]), fit = ([x, y, z]) => [x * out, y * up, z * out];
  const kept = leaves.map(l => ({ at: fit(l.at), foot: fit(l.foot), tip: fit(l.tip) })).filter(l => l.at[1] > LOW);
  // Leaves that are near each other become one twig. Farthest-first picks the places, a few rounds settle them.
  const R = rnd(7); let mid = [kept[Math.floor(R() * kept.length)].at]; const near = kept.map(() => 1e9);
  while (mid.length < twigs) { let best = 0; kept.forEach((l, i) => { near[i] = Math.min(near[i], far(l.at, mid.at(-1))); if (near[i] > near[best]) best = i; }); mid.push(kept[best].at); }
  let groups; for (let round = 0; round < 12; round++) { groups = mid.map(() => []); for (const l of kept) { let b = 0, d = 1e9; mid.forEach((m, i) => { const e = far(l.at, m); if (e < d) { d = e; b = i; } }); groups[b].push(l); } mid = mid.map((m, i) => groups[i].length ? mean(groups[i].map(l => l.at)) : m); }
  const T = groups.map((g, i) => { if (!g.length) return null; const a = mean(g.map(l => l.foot)), b = mean(g.map(l => l.tip)), wideness = Math.sqrt(g.reduce((s, l) => s + far(l.at, mid[i]) ** 2, 0) / g.length); let d = [b[0] - a[0] + mid[i][0] * .12, b[1] - a[1] + .05, b[2] - a[2] + mid[i][2] * .12]; const h = Math.hypot(...d) || 1; return [...round0(mid[i]), ...round0(d.map(v => v / h)), +(size * Math.min(1.25, Math.max(.8, .55 + wideness))).toFixed(2)]; }).filter(Boolean);
  // The trunk, and the thickest limbs that end in leaves, with fewer bends.
  const thin = (line, n) => Array.from({ length: n }, (_, i) => line[Math.round(i * (line.length - 1) / (n - 1))]), W = lines.map(({ level, line }, i) => ({ level, main: !i, line: line.map(p => [...fit(p), p[3] * out]) })).filter(({ main, line }) => main || line.at(-1)[1] > LOW && mid.some(m => far(m, line.at(-1)) < .6)).sort((a, b) => b.main - a.main || b.line[0][3] - a.line[0][3]).slice(0, limbs + 1);
  return { wood: W.map(({ main, line }) => thin(line, main ? 4 : 3).flatMap(p => [...round0(p.slice(0, 3)), +Math.max(.012, p[3]).toFixed(3)])), twigs: T.flat() };
}
function round0(a) { return round(a).map(v => v || 0); }

console.log(`// Made by tools/make-tree-shapes.mjs with EZ-Tree, Copyright (c) 2024 Daniel Greenheck, MIT License. Don't edit by hand.
// wood: limbs from the trunk on, as rows of x, y, z and radius. twigs: the middle x, y, z, the direction x, y, z and the size of each.
export const SHAPES = {`);
for (const k of KINDS) { const s = shape(k); console.log(`  ${k.name}: { wood: ${JSON.stringify(s.wood)},\n    twigs: ${JSON.stringify(s.twigs)} },`); }
console.log('};');
