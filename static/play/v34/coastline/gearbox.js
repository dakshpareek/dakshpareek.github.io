export const RATIOS = [3.5, 2.1, 1.45, 1.1, .85];
export const IDLE = 900, REDLINE = 6200;
const RPM_PER_MS = 126.3, PULL_MS2 = 1.5, SHIFT_TIME = .25, SHIFT_DIP = .35, SETTLE = .6;

export const newGearbox = () => ({gear: 1, rpm: IDLE, shifting: 0, sinceShift: SETTLE});

const wheelRpm = (gear, speed) => Math.abs(speed) * RATIOS[gear - 1] * RPM_PER_MS;
const torque = rpm => Math.max(.55, 1 - ((rpm - 4000) / 4500) ** 2);
const upAt = throttle => 2400 + 2600 * throttle;
const downAt = throttle => 1300 + 1700 * throttle;

export function stepGearbox(box, speed, throttle, dt){
  box.sinceShift += dt;
  box.shifting = Math.max(0, box.shifting - dt);
  const top = RATIOS.length;
  if (box.sinceShift > SETTLE && speed > 0) {
    const next = wheelRpm(box.gear, speed) > upAt(throttle) && box.gear < top ? box.gear + 1
      : wheelRpm(box.gear, speed) < downAt(throttle) && box.gear > 1 ? box.gear - 1 : box.gear;
    if (next !== box.gear) {
      if (next > box.gear) box.shifting = SHIFT_TIME;
      box.gear = next; box.sinceShift = 0;
    }
  }
  if (speed <= 0) box.gear = 1;
  box.rpm = Math.min(REDLINE, Math.max(wheelRpm(box.gear, speed), IDLE + 1800 * throttle));
  const limiter = box.rpm >= REDLINE ? 0 : 1;
  return PULL_MS2 * RATIOS[box.gear - 1] * torque(box.rpm) * limiter * (box.shifting > 0 ? SHIFT_DIP : 1);
}
