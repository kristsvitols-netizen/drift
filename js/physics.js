// Car physics for the drift prototype. No rendering in here, so it can be tested in Node.
// Axes: heading h, forward = (sin h, cos h) in (x, z), left = (cos h, -sin h).
// u = forward speed, v = speed to the left, r = yaw rate (positive turns left). SI units.

export const DEFAULT_TUNE = { power: 1.7, grip: 1.0, steer: 1.0, help: 0.7 };

export const CAR = {
  mass: 1350, inertia: 1950,
  a: 1.28, b: 1.445,            // centre of mass to front / rear axle (E46 wheelbase 2.725 m)
  cgHeight: 0.5, wheelR: 0.31, track: 1.48,
  gears: [4.23, 2.52, 1.66, 1.22, 1.0], reverse: 3.8, finalDrive: 3.46,
  idle: 850, redline: 6600,
  gripF: 1.0, gripR: 1.05, slideR: 0.8,   // tyre grip front and rear, and what is left when the rear slides
  calm: 3000, reachLow: 23, reachHigh: 6, // rotation damping, and how far the keys turn the wheels (degrees)
  catchAt: 48, catchPull: 16000,           // slide angle where spin help starts, and how hard it pulls
  engine: 1,                               // engine strength
  curve: [[800, 165], [1525, 201], [2250, 227], [2975, 242], [3700, 245], [5200, 245], [6800, 185]],   // the engine at full throttle: [rpm, Nm]. Roughly a 2.5 litre straight six
  loss: 0.9, braking: 1, snap: 640,        // what the gearbox lets through, how hard the engine holds back off the gas, and the shock of a clutch kick (Nm)
  shiftTime: 0.13,                         // seconds without power on each change up
  air: 0.42, roll: 150,                    // drag: N per (m/s)², and the rolling of the tyres (N)
  peakF: 0.16, peakR: 0.15, inline: 1.4,   // how far the tyres slip before they hold most, and how much more they hold in line than sideways
  hurry: 5.5,                              // how fast the front wheels turn (radians a second)
  cg: 0,                                   // how far the centre of mass is in front of the point `a` and `b` are measured from, which is the middle of the drawn car
  sway: 1,                                 // how far the body leans on its springs, for the picture
  fwd: false,                              // true when the engine turns the front wheels
  awd: false,                              // true when it turns all four: `wheel` is then the rear axle and `back` the front one
  rearShare: 0.6, centre: 160,             // four-wheel drive: the rear axle's share of the engine, and how firmly the centre differential ties the axles (Nm per rad/s)
  vector: 0,                               // four-wheel drive: how hard the differentials turn the car to where the driver steers
  half: 0.86, front: 2.05, back: -2.17,    // outline of the body, for collisions
};
// The other car is taller, heavier and longer, and its front wheels pull it along: the handbrake starts a slide and the gas straightens it.
const E46 = { ...CAR }, SPECS = {
  e46: E46,
  // The two vans follow the real ones; `engine` undoes the extra power the other cars get. Measured figures are noted, the rest is estimated to fit them.
  // Ford Tourneo Connect 1.5 EcoBoost, 114 PS, 6 gears, front-wheel drive. ADAC: 1542 kg, 220 Nm from 1750 rpm, 0-100 km/h in 11.9 s, 182 km/h.
  tourneo: { ...E46, mass: 1542, inertia: 2800, a: 1.31, b: 1.445, cg: 0.12, cgHeight: 0.66, wheelR: 0.325, track: 1.58, fwd: true, engine: 1 / DEFAULT_TUNE.power,
    curve: [[800, 95], [1200, 150], [1750, 220], [3650, 220], [4500, 178], [6000, 134], [6600, 100]], idle: 800, redline: 6200, gears: [3.77, 2.0, 1.32, 0.97, 0.78, 0.64], reverse: 3.6, finalDrive: 4.35, loss: 0.92, braking: 0.6, snap: 330, shiftTime: 0.3,
    air: 0.45, roll: 170, gripF: 0.88, gripR: 1.0, slideR: 0.8, peakF: 0.15, peakR: 0.11, inline: 1.95, calm: 2400, reachLow: 24, reachHigh: 6, hurry: 4.5, catchPull: 15000, sway: 1.35, half: 0.92, front: 2.2, back: -2.3 },
  e36: { ...E46, mass: 1430, inertia: 2300, a: 1.31, b: 1.39, cgHeight: 0.52, wheelR: 0.317, track: 1.43, engine: 1.06, gripR: 1.02, calm: 3300, catchPull: 18000, half: 0.85, front: 2.11, back: -2.32 },
  // A rallycross car: 600 horsepower, four driven wheels, short gears and tyres for asphalt and gravel.
  rx: { ...E46, mass: 1300, inertia: 1900, a: 1.2, b: 1.33, cgHeight: 0.44, wheelR: 0.325, track: 1.66, engine: 2.05, awd: true, rearShare: 0.66, vector: 10000, gears: [3.3, 2.35, 1.78, 1.4, 1.12], finalDrive: 4.1, gripF: 1.3, gripR: 1.25, slideR: 0.88, calm: 2600, reachLow: 27, reachHigh: 8.5, catchAt: 40, catchPull: 24000, half: 0.93, front: 1.98, back: -2.02 },
// Volkswagen ID. Buzz Cargo Pro, electric: 286 PS and 560 Nm at the rear wheels, one gear. Volkswagen: 0-100 km/h in 7.0 s, 160 km/h. The battery in the floor keeps its weight low.
  buzz: { ...E46, mass: 2380, inertia: 4300, a: 1.485, b: 1.485, cg: -0.05, cgHeight: 0.56, wheelR: 0.365, track: 1.67, engine: 1 / DEFAULT_TUNE.power, electric: true, slip: 0,
    curve: [[0, 560], [3550, 560], [4500, 440], [6000, 330], [8000, 246], [10000, 196], [11700, 160]], idle: 0, redline: 11700, gears: [10], reverse: 10, finalDrive: 1, loss: 0.93, braking: 1.3, snap: 620, shiftTime: 0.1,
    air: 0.52, roll: 240, gripF: 0.94, gripR: 0.98, slideR: 0.8, peakF: 0.15, peakR: 0.13, inline: 1.5, calm: 3600, reachLow: 23, reachHigh: 6, hurry: 4.6, catchPull: 26000, sway: 1.15, half: 0.98, front: 2.3, back: -2.39 },
// Volkswagen T2 with the 2 litre engine in the tail, 70 PS, 4 gears. auto motor und sport: 573 kg on the front wheels and 806 on the back ones, 140 Nm at 2800 rpm,
  // 0-100 km/h in 22.3 s, 127 km/h, 47.5 m to stop from 100, gears 3.78, 2.06, 1.26, 0.88 and 4.57. A driver of 75 kg is added.
  t2: { ...E46, mass: 1454, inertia: 2600, a: 1.13, b: 1.27, cg: -0.27, cgHeight: 0.72, wheelR: 0.325, track: 1.405, engine: 1 / DEFAULT_TUNE.power,
    curve: [[800, 95], [1400, 120], [2000, 134], [2800, 140], [3500, 133], [4200, 118], [4800, 92], [5400, 60]], redline: 4900, gears: [3.78, 2.06, 1.26, 0.88], reverse: 3.28, finalDrive: 4.57, loss: 0.89, braking: 0.65, snap: 260, shiftTime: 0.45,
    air: 0.72, roll: 200, gripF: 0.72, gripR: 0.77, slideR: 0.84, peakF: 0.19, peakR: 0.16, inline: 1.6, calm: 2200, reachLow: 21, reachHigh: 6, hurry: 3, catchPull: 14000, sway: 2.1, half: 0.87, front: 2.22, back: -2.25 },
};
export const useSpec = id => Object.assign(CAR, SPECS[id]);

const G = 9.81, DEG = Math.PI / 180;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// Tyre force as a share of maximum grip: rises to 1 at peak slip, then fades as it slides.
function tyre(s, peak, slide) {
  const x = s / peak;
  if (x < 1) return x * (1.5 - 0.5 * x * x);
  return slide + (1 - slide) / (1 + 0.35 * (x - 1));
}

// Engine torque in Nm at full throttle, from the car's own curve.
function torque(rpm, C) {
  let i = 0; while (i < C.length - 2 && rpm > C[i + 1][0]) i++;
  return C[i][1] + (C[i + 1][1] - C[i][1]) * clamp((rpm - C[i][0]) / (C[i + 1][0] - C[i][0]), 0, 1);
}

export function createCar(x = 0, z = 0, h = 0) {
  return {
    x, z, h, u: 0, v: 0, r: 0, wheel: 0, back: 0, steer: 0,         // `wheel` is the driven axle, `back` the rear axle of a front-wheel-drive car
    gear: 0, rpm: CAR.idle,
    throttle: 0, shift: 0, sinceShift: 1, slid: 9, reversing: false,
    ax: 0, ay: 0, rearSlip: 0, frontSlip: 0, slipAngle: 0, cut: false, kick: 0, loose: 0,
  };
}

// tune.surface scales the grip of all four tyres: 1 on tarmac, less on snow and ice, almost 0 in the air.
// tune.calm: how strongly rotation is damped; 1 when left out.
// input: { steer: -1..1 (positive = left), gas: 0..1, brake: 0..1, hand: bool, clutch: bool }
export function step(c, input, dt, tune = DEFAULT_TUNE) {
  const P = CAR, L = P.a + P.b, A = P.a - P.cg, B = P.b + P.cg, speed = Math.hypot(c.u, c.v);

  // In here `v` is the sideways speed of the centre of mass.
  c.v += c.r * P.cg;

  // The brake key becomes reverse once the car has stopped.
  if (input.brake > 0 && input.gas === 0 && c.u < 0.4 && speed < 1.5) c.reversing = true;
  if (input.gas > 0 && c.u > -0.4) c.reversing = false;
  const gas = c.reversing ? input.brake * 0.6 : input.gas;
  const brake = c.reversing ? input.gas : input.brake;
  c.throttle += clamp(gas - c.throttle, -8 * dt, 5 * dt);

  // Steering. The help turns the front wheels towards where the car is travelling, like
  // a real steering wheel spinning through your hands, so keys ask for more or less than that.
  const along = Math.max(Math.abs(c.u), 2), dir = c.u < -0.5 ? -1 : 1;
  const frontAngle = Math.atan2(c.v + A * c.r, along);
  const reach = (P.reachHigh + P.reachLow / (1 + (speed / 9) ** 2)) * DEG * tune.steer;
  const helpOn = dir > 0 ? clamp((speed - 3) / 5, 0, 1) * tune.help : 0;
  const want = clamp(input.steer * reach + frontAngle * helpOn, -44 * DEG, 44 * DEG);
  c.steer += clamp(want - c.steer, -P.hurry * dt, P.hurry * dt);

  // Weight moves to the back under power and to the front under braking.
  const shift = P.mass * c.ax * P.cgHeight / L;
  const loadF = Math.max(500, P.mass * G * B / L - shift);
  const loadR = Math.max(500, P.mass * G * A / L + shift);

  // Gearbox: automatic, with a short power cut on each change.
  const ratio = (c.reversing ? -P.reverse : P.gears[c.gear]) * P.finalDrive;
  const rawRpm = Math.abs(c.wheel * ratio) * 60 / (2 * Math.PI);
  c.shift = Math.max(0, c.shift - dt);
  c.sinceShift += dt; c.slid = speed > 7 && Math.abs(c.v) > 0.17 * Math.abs(c.u) ? 0 : c.slid + dt;
  if (!c.reversing && !(input.hand && !P.fwd) && !input.clutch && c.kick === 0 && c.sinceShift > 0.45) {
    const roadRpm = Math.abs(c.u / P.wheelR * ratio) * 60 / (2 * Math.PI);
    // A spinning wheel alone doesn't earn the next gear: the car must be fast enough to pull it, or the box hunts up and down.
    const nextRpm = c.gear < P.gears.length - 1 ? roadRpm * P.gears[c.gear + 1] / P.gears[c.gear] : 0;
    const sliding = c.slid < 1.2, R = P.redline / 6600;          // mid-drift the wheels may spin up through the gears
    if (c.gear < P.gears.length - 1 && rawRpm > (sliding ? 6350 : 6250) * R && (sliding || nextRpm > 2900 * R)) { c.gear++; c.shift = P.shiftTime; c.sinceShift = 0; }
    else if (c.gear > 0 && Math.max(rawRpm, roadRpm) * P.gears[c.gear - 1] / P.gears[c.gear] < (sliding ? 5000 : 4700) * R && rawRpm < (sliding ? 3300 : 3100) * R && (sliding || c.sinceShift > 1.1 || rawRpm < 1700 * R)) {
      c.gear--; c.shift = P.shiftTime * .77; c.sinceShift = 0;
    }
  }
  if (c.reversing) c.gear = 0;

  // The clutch pedal lets the engine rev freely. Let go with high revs and the flywheel hits the driven wheels: a clutch kick.
  const clutch = !(input.hand && !P.fwd) && !input.clutch && c.shift === 0;
  if (input.clutch) c.kick = 0.45; else c.kick = Math.max(0, c.kick - dt);
  const slipping = clutch && c.kick > 0 && c.rpm > rawRpm + 250;
  if (clutch && !slipping) c.kick = 0;
  c.loose = slipping && speed > 5 ? 0.5 : Math.max(0, c.loose - dt);         // the shock breaks the driven tyres loose for a moment
  const freeRpm = P.idle + c.throttle * (P.redline - P.idle - 350);
  const rpmTarget = clutch ? Math.max(rawRpm, P.idle + c.throttle * (P.slip ?? 1900)) : c.shift > 0 && !input.clutch && !input.hand ? Math.max(rawRpm, P.idle) : freeRpm;     // between gears the driver matches the revs
  if (slipping) c.rpm -= (15500 - 5000 * c.throttle) * dt; else c.rpm += (Math.min(rpmTarget, P.redline + 100) - c.rpm) * Math.min(1, dt * (clutch ? 30 : 9));
  c.cut = rawRpm > P.redline;

  let drive = 0;
  if (clutch) {
    if (slipping) drive = P.snap * P.engine * tune.power * ratio * P.loss;
    else if (!c.cut) drive = torque(c.rpm, P.curve) * P.engine * c.throttle * tune.power * ratio * P.loss;
    // Pulling away straight, the driver feeds the power in: the tyres chirp and the revs climb with the car.
    const spin = c.wheel * P.wheelR - c.u, straight = P.fwd ? 0.8 : clamp(1 - Math.abs(input.steer) * 4, 0, 1) * clamp(1 - Math.abs(c.v) / 1.5, 0, 1) * clamp((c.slid - 1) / 0.5, 0, 1) * clamp((22 - c.u) / 5, 0, 1);
    if (!c.reversing && !slipping && drive > 0 && spin > 1.2) drive *= 1 - straight * 0.92 * clamp((spin - 1.2) / 3, 0, 1);
    // Engine braking off the throttle.
    if (!slipping) drive -= Math.sign(c.wheel) * (1 - c.throttle) * Math.min(75, rawRpm / 45) * Math.abs(ratio) * 0.75 * P.braking;
  }

  // Four-wheel drive: each axle gets its share, and as much of it as its tyres can use. Steering or sliding leaves more of the grip for holding the line,
  // so the gas never pushes the car straight on. The centre differential evens the axles out; the handbrake lets the front one go.
  let driveF = 0;
  if (P.awd) {
    const base = Math.max(Math.abs(c.u), 3), busy = clamp(Math.abs(c.steer - Math.atan2(c.v, along)) / 0.16, 0, 1), sideways = clamp(Math.abs(c.v) / along / 0.35, 0, 1), rollingF = c.u * Math.cos(c.steer) + (c.v + A * c.r) * Math.sin(c.steer);
    const limit = (spin, from, to) => clamp((to - spin / base) / (to - from), 0, 1), free = input.hand;
    // Asked for a tighter turn than the tyres can hold at this speed, the driver eases off the gas, unless the car is already sliding.
    const asked = Math.abs(c.u * Math.tan(input.steer * reach) / L) * Math.max(c.u, 6) / (9 * P.gripF * (tune.surface ?? 1) + 1e-6);
    if (drive > 0 && !c.reversing) drive *= 1 - .75 * clamp((asked - 1) / 1.2, 0, 1) * clamp(1 - (Math.abs(c.slipAngle) - .14) / .16, 0, 1);
    const front = drive * (1 - P.rearShare), rear = drive * P.rearShare, slipF = c.back * P.wheelR - rollingF, slipR = c.wheel * P.wheelR - c.u;
    const tie = free ? 0 : clamp((c.wheel - c.back) * P.centre, -900, 900);
    driveF = (free ? 0 : front > 0 && !c.reversing ? front * limit(slipF, .10 - .07 * busy, .17 - .10 * busy) : front) + tie;
    drive = (rear > 0 && !c.reversing && !slipping ? rear * limit(slipR, .11 + .30 * busy, .21 + .60 * busy - .20 * sideways) : rear) - tie;
  }

  // Rear tyres: grip is shared between driving forward and holding the car sideways.
  const hold4 = tune.surface ?? 1, muR = P.gripR * tune.grip * hold4 * (P.fwd ? 1 : 1 - 0.5 * c.loose), muF = P.gripF * hold4 * (P.fwd ? 1 - 0.3 * c.loose : 1);
  const ref = Math.max(Math.abs(c.u), 3);
  const back = P.fwd ? c.back : c.wheel, sx = (back * P.wheelR - c.u) / ref;
  const sy = -(c.v - B * c.r) / ref;
  const s = Math.hypot(sx, sy) + 1e-6;
  const rear = muR * loadR * tyre(s, P.peakR, P.slideR);
  const fxR = rear * sx / s, fyR = rear * sy / s;

  // Rear wheel speed. Brakes can hold the wheel still but never spin it backwards.
  // The rear brakes ease off as the back gets light, so braking in a corner gives a slide and not a spin.
  const inertia = 4 + (clutch ? (P.awd ? 0.05 : 0.1) * ratio * ratio : 0), backInertia = P.fwd ? 4 : inertia;
  let turned = back + ((P.fwd ? 0 : drive) - fxR * P.wheelR) / backInertia * dt;
  const hold = ((input.hand ? 5200 : 0) + brake * Math.min(1100, muR * loadR * P.wheelR * 0.7)) / backInertia * dt;
  turned -= clamp(turned, -hold, hold); if (P.fwd) c.back = turned; else c.wheel = turned;

  // Front tyres: steering plus most of the braking.
  const fs = c.steer * dir - frontAngle;
  const maxF = muF * loadF;
  const maxB = maxF * P.inline;                                             // tyres hold more in line than sideways, so braking hard leaves some steering
  const fbx = -Math.tanh(c.u / 0.4) * Math.min(brake * Math.max(12000, 9 * P.mass), maxB * 0.85);
  const cs = Math.cos(c.steer), sn = Math.sin(c.steer), side = Math.tan(clamp(fs, -1.4, 1.4)), rolling = c.u * cs + (c.v + A * c.r) * sn;
  const drawn = P.fwd || P.awd, axle = P.awd ? c.back : c.wheel, pull = drawn ? (axle * P.wheelR - rolling) / Math.max(Math.abs(rolling), 3) : 0, sf = Math.hypot(side, pull) + 1e-6;   // front-wheel drive: the same tyres steer and pull
  const front = maxF * tyre(sf, P.peakF, 0.88) * Math.sqrt(1 - (fbx / maxB) ** 2), fxF = fbx + front * pull / sf;
  const latF = front * side / sf * clamp(speed / 1.5, 0, 1);
  if (P.fwd) c.wheel += (drive - front * pull / sf * P.wheelR) / inertia * dt; else if (P.awd) c.back += (driveF - front * pull / sf * P.wheelR) / inertia * dt;

  const drag = P.air * speed + P.roll / Math.max(speed, 1);           // the air holds back with the square of the speed, the tyres always the same
  const fx = fxR + fxF * cs - latF * sn - drag * c.u;
  const fy = fyR + fxF * sn + latF * cs - drag * c.v;

  const beta = speed > 2 ? Math.atan2(c.v, Math.abs(c.u)) : 0;
  let turn = A * (latF * cs + fxF * sn) - B * fyR;
  turn -= c.r * P.calm * (tune.calm ?? 1) * (0.4 + 0.7 * tune.help);                  // calm the rotation a little
  // The differentials send more to the outer wheels until the car turns as fast as the tyres allow at this speed.
  if (P.vector && c.u > 3) { const most = 0.92 * 9.81 * muF / Math.max(c.u, 6), goal = clamp(c.u * Math.tan(clamp(input.steer * reach, -.6, .6)) / L, -most, most); turn += P.vector * hold4 * clamp(goal - c.r, -1, 1) * clamp((c.u - 3) / 5, 0, 1) * (input.hand ? .5 : 1); }
  const over = Math.abs(beta) - P.catchAt * DEG;                       // help catch a spin
  if (over > 0 && c.u > 0) turn += Math.sign(beta) * over * P.catchPull * tune.help * clamp(speed / 8, 0, 1);

  const ax = fx / P.mass, ay = fy / P.mass;
  c.u += (ax + c.r * c.v) * dt;
  c.v += (ay - c.r * c.u) * dt;
  c.r += turn / P.inertia * dt;
  c.ax += (ax - c.ax) * Math.min(1, dt * 9);
  c.ay += (ay - c.ay) * Math.min(1, dt * 9);

  // Come to a real stop instead of creeping.
  if (gas === 0 && speed < 0.25) { c.u *= 0.97; c.v *= 0.97; c.r *= 0.97; }

  c.v -= c.r * P.cg;
  c.h += c.r * dt;
  c.x += (Math.sin(c.h) * c.u + Math.cos(c.h) * c.v) * dt;
  c.z += (Math.cos(c.h) * c.u - Math.sin(c.h) * c.v) * dt;

  c.rearSlip = Math.hypot((P.fwd ? c.back : c.wheel) * P.wheelR - c.u, c.v - P.b * c.r);  // m/s of rubber sliding
  c.frontSlip = Math.hypot(Math.sin(fs) * speed, drawn ? axle * P.wheelR - rolling : 0);
  c.slipAngle = beta;
}
