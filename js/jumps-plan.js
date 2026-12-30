// Jump park: two kickers on the start straight, a row of bumps in the infield, a big ramp over three dozen parked vans
// and, from the plateau, a drop where the road falls away under the car.
import { makePlan } from './circuit-kit.js';
import { lerp, sm, fbm } from './maths.js';
const HIGH = 9;
export default makePlan({
  name: 'jumps', area: 420,
  points: [[-200, -188], [-120, -196], [-20, -198], [90, -198], [180, -186], [236, -140], [230, -80], [170, -52], [96, -72], [34, -104], [-34, -112], [-98, -82], [-104, -24], [-46, 6], [30, 4], [110, 4], [186, 18], [234, 70], [240, 134], [204, 186], [130, 206], [30, 208], [-70, 208], [-166, 204], [-228, 170], [-250, 108], [-252, 30], [-252, -60], [-246, -138]],
  start: 70,
  stands: [1668],                        // a second grandstand, where the cars land behind the vans
  bounds: { x0: -285, x1: 280, z0: -240, z1: 250 },
  // The land rises to the plateau in the south: gently in the east, where the road climbs, and steeply in the west, where it drops.
  terrain: (x, z) => HIGH * lerp(sm(z, -50, 62), sm(z, 24, 150), sm(x, -195, -110)) + 1.2 * fbm(x * .008 + 3, z * .008, 2) * sm(z, 40, 120),
  jumps: [
    { s: 170, up: 15, down: 14, h: 1.25, fly: 50, sign: 'DOUBLE JUMP' }, { s: 262, up: 15, down: 14, h: 1.25, fly: 50 },
    { s: 1072, waves: 5, long: 17, h: .5, sign: 'BUMPS' },
    { s: 1615, up: 21, h: 2.5, gap: 15, roof: 1.96, land: 32, fly: 66, sign: 'VAN JUMP' },
    { s: 1999, up: 15, down: 12, h: 1.3, fly: 62, sign: 'THE DROP' },
  ],
});
