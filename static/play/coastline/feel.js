import {IDLE, REDLINE} from './gearbox.js';

export const VOLUME = {master: .9, engine: .3, intake: .12, scrub: .16, gravel: .2, squeal: .025, wind: .22,
  waves: .1, birds: .05, crickets: .018, hum: .07, water: .08};
export const COCKPIT = {engineCutoff: 1300, wind: .45};
export const viewMix = cockpit => cockpit ? COCKPIT : {engineCutoff: 16000, wind: 1};

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const CYLINDERS = 4;
export const firingHz = rpm => rpm / 60 * CYLINDERS / 2;

export function engineSound({rpm, throttle, shifting}){
  const load = shifting ? throttle * .25 : throttle, rev = (rpm - IDLE) / (REDLINE - IDLE);
  return {
    freq: firingHz(rpm),
    gain: VOLUME.engine * (.45 + .35 * load + .2 * rev),
    cutoff: 250 + 900 * rev + 2600 * load,
    intake: VOLUME.intake * load * (.3 + .7 * rev),
  };
}

export const SCRUB_FROM = .4;
export function tyreSound({speed, load, offRoad, brake}){
  const v = Math.abs(speed);
  return {
    scrub: offRoad ? 0 : VOLUME.scrub * smooth(SCRUB_FROM, .95, load) * smooth(2, 8, v),
    gravel: offRoad ? VOLUME.gravel * smooth(.5, 15, v) : 0,
    squeal: !offRoad && brake > .7 ? VOLUME.squeal * smooth(10, 20, v) * smooth(.7, 1, brake) : 0,
  };
}

export const windSound = speed => {
  const v = Math.abs(speed);
  return {gain: VOLUME.wind * clamp01(v / 30) ** 2, cutoff: 250 + 45 * v};
};

const SEA_REACH = 150, TOWN_REACH = 700;
export const nightAmount = day => smooth(.3, .46, day) * (1 - smooth(.74, .86, day));

export function ambience({mix, shape, lateral, day, townDistance}){
  const blend = key => mix.a.sound[key] + (mix.b.sound[key] - mix.a.sound[key]) * mix.t;
  const seaAway = shape.coast * 70 - lateral, night = nightAmount(day);
  return {
    waves: VOLUME.waves * clamp01(1 - seaAway / SEA_REACH),
    birds: VOLUME.birds * blend('birds') * (1 - night),
    crickets: VOLUME.crickets * night,
    hum: VOLUME.hum * Math.max(blend('hum'), .6 * (1 - smooth(0, TOWN_REACH, townDistance))),
    water: VOLUME.water * shape.lagoon,
  };
}

export function rumbleFor({load, offRoad, speed}){
  const v = Math.abs(speed);
  if (offRoad) return {strong: .22 * smooth(2, 15, v), weak: .1 * smooth(1, 3, v)};
  return {strong: 0, weak: .3 * smooth(.35, .95, load) * smooth(4, 10, v)};
}
