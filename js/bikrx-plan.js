// The rallycross track in Biķernieki: asphalt of the big track and the paddock, packed gravel through the pines, and a joker lap beside the big jump.
import { makePlan, withBranch } from './circuit-kit.js';
import { trackLine } from './track-line.js';
import { ROAD, JOKER, KART } from './bikrx-data.js';
const AREA = 330, both = { area: AREA, half: 6, pines: true, bounds: { x0: -190, x1: 200, z0: -210, z1: 215 } };
// Where the surface changes and where the lips of the jumps are, as places on the map, turned into metres along each lap.
const along = road => { const T = trackLine(road, 60, AREA); return (x, z) => T.locate(x, z).s; }, A = along(ROAD), B = along(JOKER);
const dip = at => ({ s: at(-110.6, 97), up: 14, down: 16, h: .7, fly: 12, dirt: true, open: true });                            // the small one on the long gravel straight
const usual = makePlan({ ...both, name: 'bikrx', points: ROAD, start: A(108.3, 27.5), loose: [[A(-143, -111), A(-58, 70)], [A(-19.6, 64.6), A(52.3, 83)]],
  jumps: [dip(A), { s: A(20, 75.6), up: 26, down: 26, h: 1.75, fly: 24, dirt: true }] });
const joker = makePlan({ ...both, name: 'bikrx-joker', points: JOKER, start: B(108.3, 27.5), loose: [[B(-143, -111), B(-75.4, 46)], [B(-21.2, 37.2), B(38, 51.3)]],
  jumps: [dip(B), { s: B(12, 44.9), up: 24, down: 24, h: 1.6, fly: 22, dirt: true, sign: 'JOKER LAP' }] });
export default { ...withBranch(usual, joker, { from: B(-66, 122), to: B(86, 98), at: A(-66, 122), back: A(86, 98) }), KART, SPLIT: A(-66, 122) };
