// Lap clock and a see-through copy of the car that repeats your best lap.
import * as THREE from 'three';

const STEP = 0.05, KEYS = 'drift-best-';
export const clockText = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export function createLaps(scene, car, track, name) {
  const KEY = KEYS + name;
  const { LEN, START } = track, marks = [.2, .4, .6, .8];         // the lap counts only if these are passed in order
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: 'varying float rim; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); rim = 1. - abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float rim; uniform float show; void main(){ gl_FragColor = vec4(vec3(.25, .85, 1.5) * (.3 + 1.3 * rim * rim), show * (.22 + .7 * rim * rim)); }', uniforms: { show: { value: 1 } } });
  const ghost = car.clone(true); ghost.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 4; } if (o.isLight || o.isPoints || o.isSprite || o.userData.inner) o.visible = false; }); ghost.visible = false; scene.add(ghost);
  let guide = null, gain = null, pace = 0, paceAt = 0, best = null, time = 0, running = false, next = 0, last = null, rec = [], since = 0, before = 0;
  try { const b = JSON.parse(localStorage.getItem(KEY)); if (b?.time > 20 && Array.isArray(b.path) && b.path.length > 100 && b.path.every(Number.isFinite)) best = b; } catch { /* first visit */ }
  // `guide` is the car that shows the way while there is no best lap to chase; the map sets it.
  const place = (px, py, pz, h, x, z) => { ghost.position.set(px, py, pz); ghost.rotation.set(0, h, 0); const d = Math.hypot(px - x, pz - z); mat.uniforms.show.value = Math.min(1, Math.max(0, (d - 1.5) / 5)); ghost.visible = d > 1.5; };
  // Where a street is driven both ways, one place is two places on the lap; `was`, the progress a moment ago, tells which.
  const progress = (x, z, was) => (((track.follow ? track.follow(x, z, START + was * LEN) : track.locate(x, z)).s - START) % LEN + LEN) % LEN / LEN;
  return {
    ghost, get best() { return best?.time ?? null; }, get at() { return START + before * LEN; }, get time() { return running ? time : null; }, get last() { return last; }, on: true, set guide(f) { guide = f; },
    // Seconds behind (+) or ahead (−) of the best lap at this same place on the track.
    get gain() { return running && best ? gain : null; },
    stop() { running = false; time = 0; rec = []; gain = null; ghost.visible = false; },
    forget() { best = null; last = null; try { localStorage.removeItem(KEY); } catch { /* storage is optional */ } this.stop(); },
    // Returns 'start', 'lap', 'best' or nothing.
    update(dt, x, y, z, h, first) {
      const p = progress(x, z, before); let event = null;
      if (first) { before = p; return null; }
      if (running) {
        time += dt; since += dt; if (since >= STEP) { since -= STEP; rec.push(x, y, z, h); }
        if (next < marks.length && p > marks[next] && p < marks[next] + .1) next++;
      }
      if (before > .9 && p < .1) {
        event = 'start';
        if (running && next === marks.length) { last = time; event = 'lap'; if (!best || time < best.time) { event = 'best'; best = { time, path: rec.map(v => Math.round(v * 100) / 100) }; try { localStorage.setItem(KEY, JSON.stringify(best)); } catch { /* storage is optional */ } } }
        running = true; time = 0; rec = [x, y, z, h]; since = 0; next = 0; pace = 0; paceAt = 0; gain = null;
      } else if (before < .1 && p > .9) { running = false; }       // backwards over the line
      before = p;
      const f = time / STEP, i = Math.floor(f) * 4, k = f - Math.floor(f); ghost.visible = false;
      if (running && best && this.on && i + 7 < best.path.length) {
        const g = j => best.path[i + j] + (best.path[i + 4 + j] - best.path[i + j]) * k, turn = Math.atan2(Math.sin(best.path[i + 7] - best.path[i + 3]), Math.cos(best.path[i + 7] - best.path[i + 3]));
        place(g(0), g(1), g(2), best.path[i + 3] + turn * k, x, z);
      } else if (!best && this.on && guide) { const q = guide(dt); place(q.x, q.y, q.z, q.h, x, z); }
      if (running && best) {   // where was the best lap when it was here?
        while ((pace + 1) * 4 < best.path.length && (paceAt = progress(best.path[pace * 4], best.path[pace * 4 + 2], paceAt)) < p && (pace < 40 || p > .02)) pace++;
        gain = time > 2 ? time - pace * STEP : null;
      }
      return event;
    },
  };
}
