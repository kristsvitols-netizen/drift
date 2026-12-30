// Six places in the city where sliding is a task of its own, each with a record and up to three stars.
import * as THREE from 'three';
import { ROUND } from './city-plan.js';

const { atan2, hypot, abs, PI } = Math, TAU = 2 * PI, num = n => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const street = (x0, x1, z0, z1) => (x, z) => x > x0 && x < x1 && z > z0 && z < z1, round = (cx, cz, r) => (x, z) => hypot(x - cx, z - cz) < r;
const points = v => `${num(v)} points`, W = 30;       // a visit counts for at most this many seconds, so a record can't be made by never leaving
// `gates` are the painted signs on the road: [x, z, heading of a car that reads it].
export const SPOTS = [
  { id: 'round', kind: 'points', name: 'Roundabout', task: `Slide round it. ${W} seconds count.`, stars: [1500, 5000, 11000], say: points, in: round(ROUND.x, ROUND.z, 25), at: [ROUND.x, ROUND.z], gates: [[23, 46, PI / 2], [77, 46, -PI / 2], [50, 19, 0], [50, 73, PI]] },
  { id: 'donuts', kind: 'circles', name: 'Donuts', task: 'Slide round the ring of cones without hitting one.', stars: [1, 3, 6], say: v => `${v} ${v === 1 ? 'circle' : 'circles'}`, in: round(100, 0, 15), at: [100, 0], gates: [[79, 0, PI / 2], [121, 0, -PI / 2]] },
  { id: 'quay', kind: 'points', name: 'Waterfront', task: 'Slide along the quay, from end to end.', stars: [1500, 4500, 8500], say: points, in: street(141, 159, -112, 112), at: [150, 0], gates: [[150, -115, 0], [150, 115, PI]] },
  { id: 'pops', kind: 'pops', name: 'Popcorn street', task: 'Make the exhaust pop while the car is sliding.', stars: [8, 25, 50], say: v => `${v} ${v === 1 ? 'pop' : 'pops'}`, in: street(-32, 32, -55, -37), at: [0, -46], gates: [[-29, -46, PI / 2], [29, -46, -PI / 2]] },
  { id: 'corner', kind: 'slide', name: 'Old corner', task: 'Take the whole corner in one slide.', stars: [400, 1000, 1800], say: points, in: (x, z) => x < -108 && z > 96, at: [-150, 138], gates: [[-150, 93, 0], [-105, 138, -PI / 2]] },
  { id: 'turn', kind: 'turn', name: 'U-turn', task: 'Come in at 40 km/h or more and turn the car round. The quickest turn counts.', stars: [3, 2, 1.4], less: true, say: v => `${v.toFixed(2)} s`, in: street(68, 132, 123, 151), at: [100, 138], gates: [[65, 138, PI / 2], [135, 138, -PI / 2]] },
];
const better = (s, a, b) => b === undefined || (s.less ? a < b : a > b), starsOf = (s, v) => v === undefined ? 0 : s.stars.filter(q => s.less ? v <= q : v >= q).length;

// game: { read(), write(records), tell(spot, record, value, stars), done(spot, value, stars, isRecord) }
export function createSpots(game) {
  let list = SPOTS, now = null, best = {}, v = 0, time = 0, held = 0, still = 0, around = 0, last = 0, turn = null, was = 0, fast = 0;
  const clean = o => Object.fromEntries(SPOTS.filter(s => Number.isFinite(o?.[s.id]) && o[s.id] > 0).map(s => [s.id, o[s.id]]));
  function bank() {                                  // the end of a visit, or of a try
    const s = now, got = s.kind === 'circles' ? Math.floor(v) : s.kind === 'turn' || s.kind === 'pops' ? v : Math.round(v); clear(); if (!(got > 0)) return;
    const record = better(s, got, best[s.id]), n = starsOf(s, got); if (record && (n || best[s.id] === undefined)) { best[s.id] = got; game.write(best); } if (n || record && got > s.stars[0] * .4) game.done(s, got, n, record);
  }
  function clear() { v = time = held = still = around = 0; turn = null; }
  const show = () => game.tell(now, best[now?.id], now?.kind === 'circles' ? Math.floor(v) : v, now ? starsOf(now, best[now.id]) : 0);
  return {
    load() { const k = game.ease(); list = SPOTS.map(s => k < 1 && s.say === points ? { ...s, stars: s.stars.map(v => Math.round(v * k / 100) * 100) } : s); best = clean(game.read()); now = null; clear(); game.tell(null); },
    leave() { if (now) { now = null; clear(); game.tell(null); } },
    get total() { return list.reduce((a, s) => a + starsOf(s, best[s.id]), 0); }, get list() { return list.map(s => ({ ...s, best: best[s.id], got: starsOf(s, best[s.id]) })); }, get now() { return now; }, get value() { return v; },
    crash() { if (now && now.kind !== 'turn') clear(); turn = null; }, cone() { if (now?.kind === 'circles') { bank(); } },
    pop() { if (now?.kind === 'pops' && still < .4) v++; },
    // c: the car. `angle` in degrees; `sliding` true while it counts as a slide.
    update(dt, c, angle, sliding) {
      const s = list.find(q => q.in(c.x, c.z)) ?? null, speed = hypot(c.u, c.v); if (s !== now) { if (now) bank(); now = s; clear(); was = c.h; fast = 0; last = s ? atan2(c.x - s.at[0], c.z - s.at[1]) : 0; if (!s) return game.tell(null); }
      if (!s) return; still = sliding ? 0 : still + dt;
      if (s.kind === 'points' || s.kind === 'slide') {
        if (sliding) { held += dt; time += dt; v += Math.min(angle, 60) * Math.min(speed, 40) * .32 * Math.min(5, 1 + Math.floor(held / 1.8)) * dt; } else { if (time > 0) time += dt; if (still > 1.3) { held = 0; if (s.kind === 'slide' && v > 0) bank(); } }
        if (time > W || still > 5 && v > 0) bank();
      } else if (s.kind === 'pops') { if (v > 0) time += dt; if (time > W) bank(); }
      else if (s.kind === 'circles') {
        const a = atan2(c.x - s.at[0], c.z - s.at[1]); let d = a - last; d = atan2(Math.sin(d), Math.cos(d)); last = a;
        if (still < 1) { if (around && Math.sign(d) !== Math.sign(around) && abs(d) > .002) { bank(); } around += d; v = abs(around) / TAU; } else if (around) bank();
      } else {                                        // from the moment the nose leaves the way the car was going until it points back
        fast = speed > 40 / 3.6 && angle < 12 ? .8 : fast - dt; let d = turn ? c.h - turn.h : c.h - was; d = abs(atan2(Math.sin(d), Math.cos(d)));
        if (!turn) { if (angle < 6) was += Math.sin(atan2(Math.sin(c.h - was), Math.cos(c.h - was))) * Math.min(1, dt * 6); if (fast > 0 && d > .2) turn = { h: was, t: 0, d }; v = 0; }
        else if (abs(d - turn.d) > .8) { clear(); was = c.h; fast = 0; } else { turn.d = d; turn.t += dt; v = turn.t; if (d > 2.79) { bank(); was = c.h; fast = 0; } else if (turn.t > 6) { clear(); was = c.h; fast = 0; } }
      }
      show();
    },
  };
}

// The signs painted on the road, and the edge of the two round places.
export function paintSpots(groundY) {
  const group = new THREE.Group(); group.userData.ground = true;
  const mat = map => new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; group.add(o); };
  for (const s of SPOTS) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#0f8f8a'; g.globalAlpha = .82; g.fillRect(0, 0, 1024, 256); g.globalAlpha = 1; g.fillStyle = '#f4efe6'; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 242, 1024, 14);
    g.font = 'italic 800 168px Saira, Arial Narrow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.name.toUpperCase(), 512, 136, 940);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = mat(map);
    for (const [x, z, h] of s.gates) { const q = new THREE.PlaneGeometry(15.6, 4).rotateX(-PI / 2).rotateY(h + PI); q.translate(x, .02 + groundY(x, z), z); add(q, m); }
  }
  const ring = (x, z, r) => { const q = new THREE.RingGeometry(r - .35, r, 72).rotateX(-PI / 2); q.translate(x, .02, z); add(q, ringMat); }, ringMat = mat(null); ringMat.color.set('#0f8f8a'); ring(100, 0, 15);
  return group;
}
