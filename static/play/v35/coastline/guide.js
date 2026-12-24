import {autopilot} from './car.js';

// Drives the car while the game asks for its controls: it keeps rolling, stays in its lane and pulls up at the chai stall.
// Whatever the player presses is mixed in, so the car answers the button being chosen.
export const ROLL = 9, STALL_AHEAD = 120, STALL_SIDE = -7.4, STOP_BEFORE_STALL = 5;
const PULL_UP = 2.6, APPROACH_SPEED = 13, STEER_REACH = 2.4;

export const newGuide = () => ({offset: 0});

// asking: 'accel' | 'steer' | 'brake' | 'stop'. own: the player's {steer, throttle, brake}. stick: raw -1..1 from the control being chosen.
export function guideCar(guide, asking, car, road, {own, stick = 0, steers = false, stallS = null}, dt){
  guide.offset += ((asking === 'steer' ? stick * STEER_REACH : 0) - guide.offset) * Math.min(1, dt * 3);
  const steer = steers && own.steer ? own.steer : autopilot({...car, lateral: car.lateral - guide.offset}, road).steer;
  const roll = Math.max(0, Math.min(1, (ROLL - car.speed) * .35));
  if (asking === 'accel') return {steer, throttle: car.speed < 16 ? own.throttle : 0, brake: 0};
  if (asking === 'steer') return {steer, throttle: Math.max(car.speed < 16 ? own.throttle : 0, roll), brake: 0};
  if (asking === 'brake') return {steer, throttle: own.brake ? 0 : roll, brake: own.brake * (car.speed < 3 ? .05 : .45)};
  const left = stallS - STOP_BEFORE_STALL - car.s, want = Math.min(APPROACH_SPEED, Math.sqrt(Math.max(0, 2 * PULL_UP * left)));
  return {steer, throttle: Math.max(0, Math.min(1, (want - car.speed) * .5)), brake: left < .4 ? 1 : Math.max(0, Math.min(1, (car.speed - want - .3) * .5))};
}
export const atStall = (car, stallS) => stallS - car.s < STOP_BEFORE_STALL + 2 && car.speed < .3;
