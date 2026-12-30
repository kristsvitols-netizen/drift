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
  fwd: false,                              // true when the engine turns the front wheels
  half: 0.86, front: 2.05, back: -2.17,    // outline of the body, for collisions
};
// The other car is taller, heavier and longer, and its front wheels pull it along: the handbrake starts a slide and the gas straightens it.
const E46 = { ...CAR }, SPECS = {
  e46: E46,
  tourneo: { ...E46, mass: 1610, inertia: 2650, a: 1.31, b: 1.445, cgHeight: 0.6, wheelR: 0.33, track: 1.56, engine: 1.05, fwd: true, gripF: 1.06, gripR: 0.98, slideR: 0.72, calm: 3200, catchPull: 22000, half: 0.92, front: 2.2, back: -2.3 },
  e36: { ...E46, mass: 1430, inertia: 2300, a: 1.31, b: 1.39, cgHeight: 0.52, wheelR: 0.317, track: 1.43, engine: 1.06, gripR: 1.02, calm: 3300, catchPull: 18000, half: 0.85, front: 2.11, back: -2.32 },
  t2: { ...E46, mass: 1480, inertia: 2550, a: 1.17, b: 1.23, cgHeight: 0.64, wheelR: 0.33, track: 1.41, engine: 0.95, gripF: 0.96, gripR: 0.9, calm: 3700, catchPull: 15000, half: 0.87, front: 2.22, back: -2.25 },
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

// Engine torque in Nm at full throttle (roughly a 2.5 litre straight six).
function torque(rpm) {
  const t = clamp((rpm - 800) / 2900, 0, 1);
  const fade = clamp((rpm - 5200) / 1600, 0, 1);
  return 165 + 80 * t * (2 - t) - 60 * fade;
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
  const P = CAR, L = P.a + P.b, speed = Math.hypot(c.u, c.v);

  // The brake key becomes reverse once the car has stopped.
  if (input.brake > 0 && input.gas === 0 && c.u < 0.4 && speed < 1.5) c.reversing = true;
  if (input.gas > 0 && c.u > -0.4) c.reversing = false;
  const gas = c.reversing ? input.brake * 0.6 : input.gas;
  const brake = c.reversing ? input.gas : input.brake;
  c.throttle += clamp(gas - c.throttle, -8 * dt, 5 * dt);

  // Steering. The help turns the front wheels towards where the car is travelling, like
  // a real steering wheel spinning through your hands, so keys ask for more or less than that.
  const along = Math.max(Math.abs(c.u), 2), dir = c.u < -0.5 ? -1 : 1;
  const frontAngle = Math.atan2(c.v + P.a * c.r, along);
  const reach = (P.reachHigh + P.reachLow / (1 + (speed / 9) ** 2)) * DEG * tune.steer;
  const helpOn = dir > 0 ? clamp((speed - 3) / 5, 0, 1) * tune.help : 0;
  const want = clamp(input.steer * reach + frontAngle * helpOn, -44 * DEG, 44 * DEG);
  c.steer += clamp(want - c.steer, -5.5 * dt, 5.5 * dt);

  // Weight moves to the back under power and to the front under braking.
  const shift = P.mass * c.ax * P.cgHeight / L;
  const loadF = Math.max(500, P.mass * G * P.b / L - shift);
  const loadR = Math.max(500, P.mass * G * P.a / L + shift);

  // Gearbox: automatic, with a short power cut on each change.
  const ratio = (c.reversing ? -P.reverse : P.gears[c.gear]) * P.finalDrive;
  const rawRpm = Math.abs(c.wheel * ratio) * 60 / (2 * Math.PI);
  c.shift = Math.max(0, c.shift - dt);
  c.sinceShift += dt; c.slid = speed > 7 && Math.abs(c.v) > 0.17 * Math.abs(c.u) ? 0 : c.slid + dt;
  if (!c.reversing && !(input.hand && !P.fwd) && !input.clutch && c.kick === 0 && c.sinceShift > 0.45) {
    const roadRpm = Math.abs(c.u / P.wheelR * ratio) * 60 / (2 * Math.PI);
    // A spinning wheel alone doesn't earn the next gear: the car must be fast enough to pull it, or the box hunts up and down.
    const nextRpm = c.gear < P.gears.length - 1 ? roadRpm * P.gears[c.gear + 1] / P.gears[c.gear] : 0;
    const sliding = c.slid < 1.2;          // mid-drift the wheels may spin up through the gears
    if (c.gear < P.gears.length - 1 && rawRpm > (sliding ? 6350 : 6250) && (sliding || nextRpm > 2900)) { c.gear++; c.shift = 0.13; c.sinceShift = 0; }
    else if (c.gear > 0 && Math.max(rawRpm, roadRpm) * P.gears[c.gear - 1] / P.gears[c.gear] < (sliding ? 5000 : 4700) && rawRpm < (sliding ? 3300 : 3100) && (sliding || c.sinceShift > 1.1 || rawRpm < 1700)) {
      c.gear--; c.shift = 0.1; c.sinceShift = 0;
    }
  }
  if (c.reversing) c.gear = 0;

  // The clutch pedal lets the engine rev freely. Let go with high revs and the flywheel hits the driven wheels: a clutch kick.
  const clutch = !(input.hand && !P.fwd) && !input.clutch && c.shift === 0;
  if (input.clutch) c.kick = 0.45; else c.kick = Math.max(0, c.kick - dt);
  const slipping = clutch && c.kick > 0 && c.rpm > rawRpm + 250;
  if (clutch && !slipping) c.kick = 0;
  c.loose = slipping && speed > 5 ? 0.5 : Math.max(0, c.loose - dt);         // the shock breaks the driven tyres loose for a moment
  const freeRpm = P.idle + c.throttle * 5400;
  const rpmTarget = clutch ? Math.max(rawRpm, P.idle + c.throttle * 1900) : freeRpm;
  if (slipping) c.rpm -= (15500 - 5000 * c.throttle) * dt; else c.rpm += (Math.min(rpmTarget, P.redline + 100) - c.rpm) * Math.min(1, dt * (clutch ? 30 : 9));
  c.cut = rawRpm > P.redline;

  let drive = 0;
  if (clutch) {
    if (slipping) drive = 640 * P.engine * tune.power * ratio * 0.9;
    else if (!c.cut) drive = torque(c.rpm) * P.engine * c.throttle * tune.power * ratio * 0.9;
    // Pulling away straight, the driver feeds the power in: the tyres chirp and the revs climb with the car.
    const spin = c.wheel * P.wheelR - c.u, straight = P.fwd ? 0.8 : clamp(1 - Math.abs(input.steer) * 4, 0, 1) * clamp(1 - Math.abs(c.v) / 1.5, 0, 1) * clamp((c.slid - 1) / 0.5, 0, 1) * clamp((22 - c.u) / 5, 0, 1);
    if (!c.reversing && !slipping && drive > 0 && spin > 1.2) drive *= 1 - straight * 0.92 * clamp((spin - 1.2) / 3, 0, 1);
    // Engine braking off the throttle.
    if (!slipping) drive -= Math.sign(c.wheel) * (1 - c.throttle) * Math.min(75, rawRpm / 45) * Math.abs(ratio) * 0.75;
  }

  // Rear tyres: grip is shared between driving forward and holding the car sideways.
  const hold4 = tune.surface ?? 1, muR = P.gripR * tune.grip * hold4 * (P.fwd ? 1 : 1 - 0.5 * c.loose), muF = P.gripF * hold4 * (P.fwd ? 1 - 0.3 * c.loose : 1);
  const ref = Math.max(Math.abs(c.u), 3);
  const back = P.fwd ? c.back : c.wheel, sx = (back * P.wheelR - c.u) / ref;
  const sy = -(c.v - P.b * c.r) / ref;
  const s = Math.hypot(sx, sy) + 1e-6;
  const rear = muR * loadR * tyre(s, 0.15, P.slideR);
  const fxR = rear * sx / s, fyR = rear * sy / s;

  // Rear wheel speed. Brakes can hold the wheel still but never spin it backwards.
  // The rear brakes ease off as the back gets light, so braking in a corner gives a slide and not a spin.
  const inertia = 4 + (clutch ? 0.1 * ratio * ratio : 0), backInertia = P.fwd ? 4 : inertia;
  let turned = back + ((P.fwd ? 0 : drive) - fxR * P.wheelR) / backInertia * dt;
  const hold = ((input.hand ? 5200 : 0) + brake * Math.min(1100, muR * loadR * P.wheelR * 0.7)) / backInertia * dt;
  turned -= clamp(turned, -hold, hold); if (P.fwd) c.back = turned; else c.wheel = turned;

  // Front tyres: steering plus most of the braking.
  const fs = c.steer * dir - frontAngle;
  const maxF = muF * loadF;
  const maxB = maxF * 1.4;                                               // tyres hold more in line than sideways, so braking hard leaves some steering
  const fbx = -Math.tanh(c.u / 0.4) * Math.min(brake * 12000, maxB * 0.85);
  const cs = Math.cos(c.steer), sn = Math.sin(c.steer), side = Math.tan(clamp(fs, -1.4, 1.4)), rolling = c.u * cs + (c.v + P.a * c.r) * sn;
  const pull = P.fwd ? (c.wheel * P.wheelR - rolling) / Math.max(Math.abs(rolling), 3) : 0, sf = Math.hypot(side, pull) + 1e-6;   // front-wheel drive: the same tyres steer and pull
  const front = maxF * tyre(sf, 0.16, 0.88) * Math.sqrt(1 - (fbx / maxB) ** 2), fxF = fbx + front * pull / sf;
  const latF = front * side / sf * clamp(speed / 1.5, 0, 1);
  if (P.fwd) c.wheel += (drive - front * pull / sf * P.wheelR) / inertia * dt;

  const drag = 0.42 * speed + 150 * Math.sign(c.u) * Math.min(1, Math.abs(c.u));
  const fx = fxR + fxF * cs - latF * sn - drag * c.u / Math.max(speed, 1);
  const fy = fyR + fxF * sn + latF * cs - 0.42 * speed * c.v;

  const beta = speed > 2 ? Math.atan2(c.v, Math.abs(c.u)) : 0;
  let turn = P.a * (latF * cs + fxF * sn) - P.b * fyR;
  turn -= c.r * P.calm * (tune.calm ?? 1) * (0.4 + 0.7 * tune.help);                  // calm the rotation a little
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

  c.h += c.r * dt;
  c.x += (Math.sin(c.h) * c.u + Math.cos(c.h) * c.v) * dt;
  c.z += (Math.cos(c.h) * c.u - Math.sin(c.h) * c.v) * dt;

  c.rearSlip = Math.hypot((P.fwd ? c.back : c.wheel) * P.wheelR - c.u, c.v - P.b * c.r);  // m/s of rubber sliding
  c.frontSlip = Math.hypot(Math.sin(fs) * speed, P.fwd ? c.wheel * P.wheelR - rolling : 0);
  c.slipAngle = beta;
}
