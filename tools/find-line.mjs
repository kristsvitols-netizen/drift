// Finds the fastest line round a track by trying small changes and keeping those that save time.
// Run it again after changing a track's shape or width: node tools/find-line.mjs circuit > js/line-circuit.js   (or: forest, lake, ring, cauldron, jumps, bikernieki)
import fs from 'fs'; import os from 'os'; import path from 'path'; import { pathToFileURL } from 'url';
const root = path.resolve(import.meta.dirname, '..'), name = process.argv[2], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'line-'));
fs.cpSync(path.join(root, 'js'), path.join(dir, 'js'), { recursive: true }); fs.copyFileSync(path.join(root, 'package.json'), path.join(dir, 'package.json'));
const file = path.join(dir, 'js/racing-line.js'); fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace("import * as THREE from 'three';", '').split('// ---------- Drawing')[0]);
const load = f => import(pathToFileURL(path.join(dir, 'js', f)).href), { planLine, SKILL } = await load('racing-line.js'), plan = await load(name + '-plan.js'), track = plan.default ?? plan, o = SKILL[name](track);
const M = Math.round(track.LEN / 18), k = new Array(M).fill(0), room = track.HALF - 1.5; let best = planLine(track, k, o).time; const first = best;
for (let step = 4; step > .1; step *= .66) for (let r = 0; r < 5; r++) { const was = best; for (const wide of [3, 2, 1, 0]) for (let i = 0; i < M; i++) for (const d of [step, -step]) { const t = k.slice(); for (let q = -wide; q <= wide; q++) { const j = (i + q + M) % M; t[j] = Math.max(-room - 1, Math.min(room + 1, t[j] + d * (1 - Math.abs(q) / (wide + 1)))); } const v = planLine(track, t, o).time; if (v < best - 1e-5) { best = v; k.splice(0, M, ...t); } } if (was - best < .01) break; }
console.log(`// The fastest line round the ${name} track: metres left of the middle, every ${(track.LEN / M).toFixed(1)} m. Made by tools/find-line.mjs.\nexport default [${k.map(v => +v.toFixed(2)).join(', ')}];`);
console.error(name, 'middle of the road', first.toFixed(1), 's, best line', best.toFixed(1), 's'); fs.rmSync(dir, { recursive: true });
