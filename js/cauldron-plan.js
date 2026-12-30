// Raganas katls, the Witch's Cauldron: the road drops from the rim into a bowl in the forest, winds about at the bottom,
// climbs out again and jumps off a ramp on the back straight. A free take on the famous part of the Biķernieki track in Riga.
import { makePlan } from './circuit-kit.js';
import { sm, fbm } from './maths.js';
const DEEP = 11, MID = [45, 30];
export default makePlan({
  name: 'cauldron', area: 420,
  points: [[-190, -196], [-90, -204], [20, -204], [130, -200], [214, -180], [248, -122], [214, -72], [146, -78], [84, -112], [16, -118], [-38, -84], [-30, -30], [28, -14], [92, -28], [146, -2], [140, 50], [84, 62], [26, 48], [-28, 62], [-36, 112], [16, 132], [84, 122], [156, 118], [204, 152], [182, 206], [110, 222], [20, 206], [-70, 214], [-160, 226], [-226, 200], [-250, 140], [-248, 60], [-246, -30], [-246, -110], [-232, -170]],
  start: 105,
  bounds: { x0: -285, x1: 285, z0: -240, z1: 262 },
  terrain: (x, z) => DEEP * sm(Math.hypot((x - MID[0]) * .92, z - MID[1]), 30, 178) + 1.6 * fbm(x * .008 + 7, z * .008, 2) * sm(Math.abs(z + 200), 20, 90),
  jump: { s: 2205, up: 17, down: 15, h: 1.5, sign: 'RAGANAS KATLS' },
});
