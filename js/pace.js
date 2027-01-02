// The two vans drive like the real ones, so they need longer for a lap. How much longer than the E46 on dry roads and on snow,
// worked out with planLine in racing-line.js from their grip, power and air drag.
import INFO from './maps-info.js';
const PACE = { rx: [.86, .86], tourneo: [1.10, 1.05], t2: [1.27, 1.18], buzz: [1.05, 1.03] }, VANS = ['tourneo', 't2'], SLICK = ['forest', 'lake'];
export const pace = (car, map) => PACE[car]?.[SLICK.includes(map) ? 1 : 0] ?? 1;
// The quickest lap that can be true. Laps the vans drove when they had twice the power are quicker, and no longer count.
export const quickest = (car, map) => Math.max(20, (INFO[map]?.ideal ?? 0) * (VANS.includes(car) ? .9 * pace(car, map) : .5));
