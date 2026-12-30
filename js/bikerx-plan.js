// The rallycross track in Biķernieki: asphalt of the big track and the paddock, packed gravel through the pines, a joker lap beside the usual way
// from corner 8 to corner 12, and a start straight behind corner 12.
import { makePlan, withBranch } from './circuit-kit.js';
import { trackLine } from './track-line.js';
import { ROAD, JOKER, STARTS, KART, OLD } from './bikerx-data.js';
const AREA = 330, both = { area: AREA, half: 6, pines: true, bounds: { x0: -190, x1: 215, z0: -210, z1: 235 } };
// Where the surface changes and where the lips of the jumps are, as places on the map, turned into metres along each road.
const along = road => { const T = trackLine(road, 60, AREA); return (x, z) => T.locate(x, z).s; }, A = along(ROAD), B = along(JOKER), S = along(STARTS);
const big = at => ({ s: at(-111.6, 90), up: 24, down: 27, h: 1.7, fly: 26, dirt: true, open: true });              // the biggest one, on the long gravel straight before corner 8
const FINISH = [115, 43];
const usual = makePlan({ ...both, name: 'bikerx', points: ROAD, start: A(...FINISH), loose: [[A(-143, -111), A(-58, 70)], [A(-19.6, 64.6), A(52.3, 83)]],
  jumps: [big(A), { s: A(20, 75.6), up: 24, down: 25, h: 1.3, fly: 18, dirt: true }] });
const joker = makePlan({ ...both, name: 'bikerx-joker', points: JOKER, start: B(...FINISH), loose: [[B(-143, -111), B(-75.4, 46)], [B(-21.2, 37.2), B(38, 51.3)]],
  jumps: [big(B), { s: B(12, 44.9), up: 24, down: 24, h: 1.3, fly: 18, dirt: true, sign: 'JOKER LAP' }] });
const starts = makePlan({ ...both, name: 'bikerx-start', points: STARTS, start: S(...FINISH) });
const withJoker = withBranch(usual, joker, { from: B(-66, 122), to: B(114, 167), at: A(-66, 122), back: A(114, 167), joker: true });
const line = S(170, 160.5), end = S(147, 112), length = end - S(192, 205);
export default { ...withBranch(withJoker, starts, { from: S(192, 205), to: end, at: A(147, 112) - length, back: A(147, 112) }),
  KART, OLD, SPLIT: A(-66, 122), GRID: { plan: starts, s: line }, PITS: false, STANDS: [A(120, 53)], STAND_AT: -15.5 };
