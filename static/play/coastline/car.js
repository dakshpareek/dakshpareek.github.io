import {LANE, EDGE} from './road.js';

// The car lives in road space: {s, lateral, yaw, speed, steer}. yaw is the heading relative to the road (positive = right),
// lateral the offset from the centreline in metres (positive = right), speed in m/s (negative = reversing).
export const GRASS_SPEED = 11, CRUISE = 23, REVERSE = -6;
const TOP_SPEED = 34, WHEELBASE = 2.6, LIMIT = 12, START_S = 30, SUBSTEP = 1 / 120;

export const newCar = () => ({s: START_S, lateral: LANE / 2, yaw: 0, speed: 0, steer: 0});
export const onRoad = car => Math.abs(car.lateral) <= EDGE;

export function autopilot(car, road){
  const v = Math.max(car.speed, 4), ahead = Math.max(10, v * 1.1);
  const want = Math.atan2(LANE / 2 - car.lateral, ahead);
  const turn = road.curvature(car.s) * v + 2.4 * (want - car.yaw);
  let bend = 0;
  for (let d = 0; d <= 120; d += 20) bend = Math.max(bend, Math.abs(road.curvature(car.s + d)));
  const target = Math.min(CRUISE, Math.sqrt(2.4 / Math.max(bend, 1e-4)));
  return {
    steer: Math.max(-1, Math.min(1, turn / (v * steerRate(v)))),
    throttle: Math.max(0, Math.min(1, (target - car.speed) * .6)),
    brake: Math.max(0, Math.min(1, (car.speed - target - 1) * .3)),
  };
}
const steerRate = v => Math.tan(.5 / (1 + Math.abs(v) / 12)) / WHEELBASE;

// controls: {steer -1..1, throttle 0..1, brake 0..1}.
export function stepCar(car, road, controls, dt){
  for (let left = dt; left > 1e-6; left -= SUBSTEP) step(car, road, controls, Math.min(left, SUBSTEP));
}
function step(car, road, {steer, throttle, brake}, dt){
  car.steer += (steer - car.steer) * Math.min(1, dt * 6);
  const grass = !onRoad(car), top = grass ? GRASS_SPEED : TOP_SPEED;
  let v = car.speed;
  const drive = throttle * 6 * Math.max(0, 1 - Math.max(v, 0) / top);
  if (v > .4) v = Math.max(0, v + (drive - brake * 9) * dt);
  else if (v < -.4) v = Math.min(0, v + (throttle * 9 - brake * 3) * dt);
  else v += (drive - brake * 3) * dt;
  v -= (Math.sign(v) * (.15 + .0009 * v * v + (grass ? .35 * Math.abs(v) : 0)) + road.slope(car.s) * 3.5) * dt;
  if (!throttle && !brake && Math.abs(v) < .3) v = 0;
  car.speed = Math.max(REVERSE, v);

  const k = road.curvature(car.s);
  const ds = v * Math.cos(car.yaw) / (1 - k * car.lateral);
  car.s += ds * dt;
  car.lateral += v * Math.sin(car.yaw) * dt;
  car.yaw += (v * car.steer * steerRate(v) - k * ds) * dt;
  car.yaw = Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw));
  if (Math.abs(car.lateral) > LIMIT) { car.lateral = Math.sign(car.lateral) * LIMIT; car.yaw *= .9; car.speed *= .98; }
  if (car.s < START_S / 2) { car.s = START_S / 2; car.speed = Math.max(0, car.speed); }
}
