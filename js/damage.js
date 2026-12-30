// Crash damage: the bodywork is pushed in where the car was hit, the paint is scraped, glass cracks and lamps go out.
// The paint shaders draw windows, lamps and gaps by where a point was before the crash (`rest`), so they bend with the metal.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lump = (x, y, z) => .5 + .2 * (Math.sin(x * 9.3 + y * 14 + z * 5) + Math.sin(z * 8.1 - y * 6.7 + x * 4 + 2) + .5 * Math.sin(y * 27 + x * 19 - z * 23));
export const LEAST = 2.6;                              // softer knocks, in m/s, leave no mark

// Makes a body shell material show scrapes and cracks.
export function battered(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float scuff; varying float vScuff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvScuff = scuff;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vScuff; float wearHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cracks(vec2 q){ vec2 c = floor(q), f = fract(q); float a = 9., b = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = vec2(wearHash(c + g), wearHash(c + g + 41.)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return b - a; }`)
      .replace('#include <roughnessmap_fragment>', `float wear = 0.;
      if (vScuff > .02) {
        float scratch = wearHash(floor(vec2(vP.z * 7. + vP.x * 9. + vP.y * 5., vP.y * 230. + vP.z * 14.))), blot = wearHash(floor(vP.zy * 38. + vP.x * 17.));
        wear = smoothstep(.22, .85, vScuff + .5 * (scratch * .35 + blot * .65 - .55));
        #if PART == 0
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.026), vec3(.17, .165, .16), step(.74, scratch) * step(.35, blot)), wear * .8);
        #elif PART == 1
        diffuseColor.rgb += (1. - smoothstep(.02, .07, cracks(vec2(vP.z + vP.x, vP.y) * 15.))) * smoothstep(.12, .4, vScuff) * .5;
        #endif
      }
      #include <roughnessmap_fragment>`)
      .replace('#include <lights_physical_fragment>', `roughnessFactor = mix(roughnessFactor, .62, wear); totalEmissiveRadiance *= 1. - smoothstep(.3, .55, vScuff);
      #include <lights_physical_fragment>
      #if defined(USE_CLEARCOAT) && PART == 0
      material.clearcoat *= 1. - wear;
      #endif`);
  };
  return m;
}

// `model` is what a car builder returns. Points and directions are in the car's own space: x left, y up, z forward.
export function createDamage(model, size) {
  let parts = null, log = [], count = 0, repairs = 0; const hurt = { front: 0, back: 0, left: 0, right: 0, all: 0, pull: 0 };
  // The first knock gives the body its own copy of its points, so the ghost car and later repairs keep the good ones.
  function open() {
    const twins = new Map(), own = a => { if (!twins.has(a)) twins.set(a, a.clone()); return twins.get(a); }; parts = [];
    model.body.traverse(o => {
      if (!o.isMesh || !o.material.isMeshStandardMaterial && !o.material.isMeshBasicMaterial || o.parent !== model.body) return;
      const was = o.geometry, g = new THREE.BufferGeometry(); for (const k in was.attributes) g.setAttribute(k, k === 'position' || k === 'normal' ? own(was.attributes[k]) : was.attributes[k]); g.setIndex(was.index); g.boundingSphere = was.boundingSphere?.clone() ?? null;
      const shell = !!was.attributes.rest; if (shell) { let sc = twins.get('scuff'); if (!sc) twins.set('scuff', sc = new THREE.BufferAttribute(new Float32Array(was.attributes.position.count), 1)); g.setAttribute('scuff', sc); }
      o.geometry = g; parts.push({ o, was, g, shell });
    });
  }
  function dent([x, y, z, dx, dz, v]) {
    if (!parts) open(); const deep = clamp((v - LEAST) * .021 + .03, .03, .27), R = .42 + Math.min(.42, v * .028), done = new Set(), end = Math.abs(dz) > .7;
    for (const { g, was, shell } of parts) {
      const p = g.attributes.position, from = was.attributes.position; if (done.has(p)) continue; done.add(p); const A = p.array, B = from.array, S = shell ? g.attributes.scuff : null, moved = shell ? new Uint8Array(p.count) : null; let any = false;
      for (let i = 0, k = 0; i < p.count; i++, k += 3) {
        const ax = B[k] - x, ay = (B[k + 1] - y) * .62, az = B[k + 2] - z, d2 = ax * ax + ay * ay + az * az; if (d2 > R * R) continue;
        const f = (1 - d2 / (R * R)) ** 1.5, n = lump(B[k], B[k + 1], B[k + 2]), push = deep * f * (.72 + .56 * n), most = end ? .34 : .17; any = true;
        const ox = A[k] - B[k] + dx * push, oz = A[k + 2] - B[k + 2] + dz * push, l = Math.hypot(ox, oz), q = l > most ? most / l : 1;
        A[k] = B[k] + ox * q; A[k + 2] = B[k + 2] + oz * q; A[k + 1] = clamp(A[k + 1] + (n - .5) * push * .5, B[k + 1] - .09, B[k + 1] + .06);
        if (S) { S.array[i] = Math.min(1, S.array[i] + f * clamp(v / 11, .16, .9)); moved[i] = 1; }
      }
      if (!any) continue; p.needsUpdate = true; if (S) { S.needsUpdate = true; smooth(g, moved); }
    }
    const h = clamp((v - LEAST) * .028, .01, .5), mid = z / (z > 0 ? size.front : -size.back);
    if (Math.abs(mid) > .55) hurt[z > 0 ? 'front' : 'back'] = Math.min(1, hurt[z > 0 ? 'front' : 'back'] + h); hurt[x > 0 ? 'left' : 'right'] = Math.min(1, hurt[x > 0 ? 'left' : 'right'] + h * Math.min(1, Math.abs(x) / size.half));
    hurt.all = Math.min(1, hurt.all + h * .8); if (z > .3) hurt.pull = clamp(hurt.pull + h * .22 * clamp(x / size.half, -1, 1), -.13, .13);
    // Bent wheels lean, and a smashed corner has no light.
    model.wheels.forEach((w, i) => { const a = w.pivot.position, d = Math.hypot(a.x - x, a.z - z); if (d < 1) w.pivot.rotation.z = clamp(w.pivot.rotation.z - Math.sign(a.x) * (1 - d) * h * .5, -.13, .13); });
    const lit = model.car.userData.lit ??= [1, 1]; if (z > size.front - .7 && v > 5) { if (x > -.25) lit[1] = Math.max(0, lit[1] - h * 3); if (x < .25) lit[0] = Math.max(0, lit[0] - h * 3); }
  }
  // New normals for the moved part of the shell only.
  function smooth(g, moved) {
    const P = g.attributes.position.array, I = g.index.array, N = g.attributes.normal, n = N.array; for (let i = 0; i < moved.length; i++) if (moved[i]) n[i * 3] = n[i * 3 + 1] = n[i * 3 + 2] = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2]; if (!(moved[a] | moved[b] | moved[c])) continue; const A = a * 3, B = b * 3, C = c * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const [m, k] of [[a, A], [b, B], [c, C]]) if (moved[m]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
    }
    for (let i = 0, k = 0; i < moved.length; i++, k += 3) if (moved[i]) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } N.needsUpdate = true;
  }
  const short = v => Math.round(v * 100) / 100;
  const api = {
    hurt, get log() { return log; }, get count() { return count; }, get repairs() { return repairs; },
    hit(x, y, z, dx, dz, v) { const h = [clamp(x, -size.half, size.half), y, clamp(z, size.back, size.front), dx, dz, Math.min(v, 25)].map(short); count++; log.push(h); if (log.length > 10) log.shift(); dent(h); },
    repair() {
      if (!count) return; if (parts) for (const p of parts) { p.g.dispose(); p.o.geometry = p.was; } parts = null; log = []; count = 0; repairs++; for (const k in hurt) hurt[k] = 0; model.wheels.forEach(w => { w.pivot.rotation.z = 0; }); model.car.userData.lit = [1, 1];
    },
    // Makes this car look like the other player's: `n` knocks since repair number `id`, the last ones in `list`.
    follow(id, n, list) { if (api.id !== id || n < count) { api.repair(); api.id = id; } while (count < n) { const k = list.length - (n - count); if (k >= 0) { const h = list[k]; count++; log.push(h); dent(h); } else count++; } },
  };
  return api;
}

// Bits that fly off in a crash.
export function createChips(scene, max = 48) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, .012, .07), new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .5 }), max), list = [], at = new THREE.Object3D(); mesh.frustumCulled = false; mesh.castShadow = false; mesh.count = 0; scene.add(mesh);
  return { mesh,
    burst(x, y, z, vx, vz, n) { for (let i = 0; i < n; i++) { if (list.length >= max) list.shift(); const r = () => Math.random() - .5; list.push({ x, y: y + r() * .3, z, vx: vx + r() * 5, vy: 1.5 + Math.random() * 3, vz: vz + r() * 5, a: Math.random() * 6, b: Math.random() * 6, w: r() * 22, s: .4 + Math.random(), life: 7 }); } },
    clear() { list.length = 0; mesh.count = 0; },
    update(dt, ground) {
      if (!list.length) return; for (const c of list) { c.life -= dt; if (c.vy === 0 && c.vx === 0) continue; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.w * dt; const g = ground(c.x, c.z) + .012; if (c.y < g) { c.y = g; c.vx *= .5; c.vz *= .5; c.w *= .4; c.vy = c.vy < -1 ? -c.vy * .3 : 0; if (Math.hypot(c.vx, c.vz) < .2 && c.vy === 0) { c.vx = c.vz = 0; c.a = 0; } } }
      while (list.length && list[0].life <= 0) list.shift(); mesh.count = list.length;
      list.forEach((c, i) => { at.position.set(c.x, c.y, c.z); at.rotation.set(c.a, c.b, 0); at.scale.setScalar(c.s * Math.min(1, Math.max(0, c.life))); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix); }); mesh.instanceMatrix.needsUpdate = true;
    } };
}
