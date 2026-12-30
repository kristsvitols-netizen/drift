// The Biķernieki race track in Riga, the big combined lap: the real shape of the road, a little wider than the real one, with gentle hills.
import { makePlan } from './circuit-kit.js';
import { ROAD, HEIGHTS } from './bikernieki-data.js';
export default makePlan({
  name: 'bikernieki', area: 880, half: 7, pines: true,
  points: ROAD,
  start: 240,                                          // on the straight between the paddock and the speedway stadium
  bounds: { x0: -585, x1: 585, z0: -740, z1: 740 },
  // The land takes its height from the nearest pieces of road.
  terrain: (x, z) => { let sum = 0, all = 0; for (const [a, b, y] of HEIGHTS) { const w = 1 / ((a - x) ** 2 + (b - z) ** 2 + 60) ** 2; sum += w * y; all += w; } return sum / all; },
});
