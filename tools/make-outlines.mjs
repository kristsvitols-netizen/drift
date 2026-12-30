// Writes what the menu shows about each track: length, the fastest possible lap and the outline.
// Run it again after changing a track or its line: node tools/make-outlines.mjs > js/maps-info.js
import fs from 'fs'; import os from 'os'; import path from 'path'; import { pathToFileURL } from 'url';
const root = path.resolve(import.meta.dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'outline-'));
fs.cpSync(path.join(root, 'js'), path.join(dir, 'js'), { recursive: true }); fs.copyFileSync(path.join(root, 'package.json'), path.join(dir, 'package.json'));
const file = path.join(dir, 'js/racing-line.js'); fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace("import * as THREE from 'three';", '').split('// ---------- Drawing')[0]);
const load = f => import(pathToFileURL(path.join(dir, 'js', f)).href), { planLine, SKILL } = await load('racing-line.js'), out = {};
for (const id of ['forest', 'lake', 'circuit', 'ring', 'cauldron', 'jumps', 'bikernieki', 'riga']) {
  const plan = await load(id + '-plan.js'), t = plan.default ?? plan, knots = (await load(`line-${id}.js`)).default, n = 90, p = Array.from({ length: n }, (_, i) => t.pathAt(i / n * t.LEN));
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min(108 / (x1 - x0), 62 / (z1 - z0)), at = ([x, z]) => `${(60 + (x - (x0 + x1) / 2) * k).toFixed(1)} ${(36 + (z - (z0 + z1) / 2) * k).toFixed(1)}`;
  const [a, b] = [5, -5].map(d => t.beside(t.START, d / k));
  out[id] = { km: +(t.LEN / 1000).toFixed(2), ideal: +planLine(t, knots, SKILL[id](t)).time.toFixed(1), path: 'M' + p.map(at).join('L') + 'Z', start: `M${at(a)}L${at(b)}` };
}
console.log('// Made by tools/make-outlines.mjs: length, fastest possible lap in seconds, and outline of each track (120 by 72).\nexport default ' + JSON.stringify(out, null, 1) + ';');
fs.rmSync(dir, { recursive: true });
