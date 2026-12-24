import {LANE, EDGE} from './road.js';
import {newGearbox, stepGearbox} from './gearbox.js';

// The car lives in road space: {s, lateral, yaw, speed, steer}. yaw is the heading relative to the road (positive = right),
// lateral the offset from the centreline in metres (positive = right), speed in m/s (negative = reversing).
export const GRASS_SPEED = 11, CRUISE = 23, REVERSE = -6, KEEP_LEFT = -LANE / 2;
const WHEELBASE = 2.6, LIMIT = 12, START_S = 30, SUBSTEP = 1 / 120;
const GRAVITY = 9.8, ROLLING = .08, AIR = .0009, GRASS_DRAG = .35, ENGINE_BRAKE = .25;
const PITCH_CAP = 2 * Math.PI / 180, ROLL_CAP = 3 * Math.PI / 180, PITCH_PER_ACCEL = PITCH_CAP / 6, ROLL_PER_ACCEL = ROLL_CAP / 5;
const GRIP = 7.5, GRASS_GRIP = 4, YAW_LAG = .1;
const BODY_FREQ = 2 * Math.PI * 1.3, BODY_DAMPING = .5;

export const newCar = (s = START_S) => ({s, lateral: KEEP_LEFT, yaw: 0, speed: 0, steer: 0, reverse: false, braking: false, gearbox: newGearbox(), yawRate: 0,
  body: {noseUp: 0, noseUpRate: 0, leanRight: 0, leanRightRate: 0}});
export const onRoad = car => Math.abs(car.lateral) <= EDGE;
export const gripLoad = car => Math.abs(car.speed * car.yawRate) / (onRoad(car) ? GRIP : GRASS_GRIP);

export function autopilot(car, road, {lateral = KEEP_LEFT, maxSpeed = CRUISE} = {}){
  const v = Math.max(car.speed, 4), ahead = Math.max(10, v * 1.1);
  const want = Math.atan2(lateral - car.lateral, ahead);
  const turn = road.curvature(car.s) * v + 2.4 * (want - car.yaw);
  let bend = 0;
  for (let d = 0; d <= 120; d += 20) bend = Math.max(bend, Math.abs(road.curvature(car.s + d)));
  const target = Math.min(maxSpeed, Math.sqrt(2.4 / Math.max(bend, 1e-4)));
  return {
    steer: Math.max(-1, Math.min(1, turn / (v * steerRate(v)))),
    throttle: Math.max(0, Math.min(1, (target - car.speed) * .6)),
    brake: Math.max(0, Math.min(1, (car.speed - target - 1) * .3)),
  };
}
const steerRate = v => Math.tan(.5 / (1 + (v / 9) ** 2)) / WHEELBASE;
export const frontWheelRight = car => Math.atan(car.steer * steerRate(car.speed) * WHEELBASE);

const STEER_LINEAR = .35, BRAKE_PROGRESSION = 1.8;
const gentleNearCentre = x => x * (STEER_LINEAR + (1 - STEER_LINEAR) * x * x);
export const driverControls = ({stick, throttle, brake}) => ({steer: gentleNearCentre(stick), throttle, brake: brake ** BRAKE_PROGRESSION});

// controls: {steer -1..1, throttle 0..1, brake 0..1}.
export function stepCar(car, road, controls, dt){
  for (let left = dt; left > 1e-6; left -= SUBSTEP) step(car, road, controls, Math.min(left, SUBSTEP));
}
function step(car, road, {steer, throttle, brake}, dt){
  const centring = steer * car.steer < 0 || Math.abs(steer) < Math.abs(car.steer);
  car.steer += (steer - car.steer) * Math.min(1, dt * (centring ? 9 : 6));
  const grass = !onRoad(car);
  let v = car.speed;
  if (throttle > 0) car.reverse = false;
  else if (brake > 0 && !car.braking && Math.abs(v) < .5) car.reverse = true;
  car.braking = brake > 0;
  const pullPerThrottle = stepGearbox(car.gearbox, v, throttle, dt);
  const drive = throttle * pullPerThrottle * (grass ? Math.max(0, 1 - Math.max(v, 0) / GRASS_SPEED) : 1);
  if (car.reverse) v = v > 0 ? Math.max(0, v - brake * 9 * dt) : v - brake * 3 * dt;
  else if (v < -.4) v = Math.min(0, v + (throttle + brake) * 9 * dt);
  else v = Math.max(0, v + (drive - brake * 9) * dt);
  const engineBrake = v > 1 && !car.reverse ? ENGINE_BRAKE * (1 - throttle) * car.gearbox.rpm / 3000 : 0;
  v -= (Math.sign(v) * (ROLLING + AIR * v * v + (grass ? GRASS_DRAG * Math.abs(v) : 0)) + engineBrake + road.slope(car.s) * GRAVITY) * dt;
  if (!throttle && !brake && Math.abs(v) < .3) v = 0;
  v = Math.max(REVERSE, v);
  const asked = v * car.steer * steerRate(v), grip = grass ? GRASS_GRIP : GRIP;
  const allowed = Math.abs(v) > .5 ? grip * Math.tanh(v * asked / grip) / v : asked;
  car.yawRate += (allowed - car.yawRate) * Math.min(1, dt / YAW_LAG);
  settleBody(car.body, (v - car.speed) / dt + road.slope(car.s) * GRAVITY, v * car.yawRate, dt);
  car.speed = v;

  const k = road.curvature(car.s);
  const ds = v * Math.cos(car.yaw) / (1 - k * car.lateral);
  car.s += ds * dt;
  car.lateral += v * Math.sin(car.yaw) * dt;
  car.yaw += (car.yawRate - k * ds) * dt;
  car.yaw = Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw));
  if (Math.abs(car.lateral) > LIMIT) { car.lateral = Math.sign(car.lateral) * LIMIT; car.yaw *= .9; car.speed *= .98; }
  if (car.s < START_S / 2) { car.s = START_S / 2; car.speed = Math.max(0, car.speed); }
}

function settleBody(body, forwardAccel, rightAccel, dt){
  const spring = (angle, rate, target) => rate + (BODY_FREQ * BODY_FREQ * (target - angle) - 2 * BODY_DAMPING * BODY_FREQ * rate) * dt;
  const soft = (x, cap) => cap * Math.tanh(x / cap);
  body.noseUpRate = spring(body.noseUp, body.noseUpRate, soft(forwardAccel * PITCH_PER_ACCEL, PITCH_CAP));
  body.leanRightRate = spring(body.leanRight, body.leanRightRate, soft(-rightAccel * ROLL_PER_ACCEL, ROLL_CAP));
  body.noseUp += body.noseUpRate * dt;
  body.leanRight += body.leanRightRate * dt;
}
