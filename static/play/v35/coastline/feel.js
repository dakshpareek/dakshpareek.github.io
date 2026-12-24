import {IDLE, REDLINE} from './gearbox.js';

// Every loop has the same average level (see tools/make-sounds.py), so these numbers compare directly.
export const VOLUME = {master: .9, engine: .9, start: .3, clutch: .05, road: .35, scrub: .4, gravel: .6, wind: .4,
  waves: .5, birds: .25, crickets: .2, town: .3, water: .3, waterfall: .35, simmer: .3, chai: .35, traffic: .5, horn: .3};
export const COCKPIT = {engineCutoff: 1300, wind: .45};
export const viewMix = cockpit => cockpit ? COCKPIT : {engineCutoff: 16000, wind: 1};

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// The engine speed in each recording, measured from its firing frequency.
export const RECORDED_RPM = {idle: 720, low: 2230, high: 2942};
const TO_LOW = [1000, 1700], TO_HIGH = [2230, 2942];

// One recording fades into the next as the revs rise, and each one is sped up or slowed down to match the revs.
export function engineLayers(rpm){
  const low = smooth(...TO_LOW, rpm), high = smooth(...TO_HIGH, rpm);
  const mix = {idle: 1 - low, low: low * (1 - high), high};
  return Object.fromEntries(Object.entries(mix).map(([name, share]) => [name, {gain: Math.sqrt(share), rate: rpm / RECORDED_RPM[name]}]));
}

export function engineSound({rpm, throttle, shifting}){
  const load = shifting ? throttle * .25 : throttle, rev = (rpm - IDLE) / (REDLINE - IDLE);
  return {
    layers: engineLayers(rpm),
    gain: VOLUME.engine * (.45 + .35 * load + .2 * rev),
    cutoff: 900 + 1200 * rev + 6000 * load,
  };
}

export const SCRUB_FROM = .4;
export function tyreSound({speed, load, offRoad}){
  const v = Math.abs(speed);
  return {
    road: offRoad ? 0 : VOLUME.road * smooth(0, 28, v),
    roadRate: .7 + .012 * v,
    scrub: offRoad ? 0 : VOLUME.scrub * smooth(SCRUB_FROM, .95, load) * smooth(2, 8, v),
    gravel: offRoad ? VOLUME.gravel * smooth(.5, 15, v) : 0,
    gravelRate: .75 + .02 * v,
  };
}

export const windSound = speed => {
  const v = Math.abs(speed);
  return {gain: VOLUME.wind * clamp01(v / 30) ** 2, cutoff: 250 + 60 * v};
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
    town: VOLUME.town * Math.max(blend('town'), .6 * (1 - smooth(0, TOWN_REACH, townDistance))),
    water: VOLUME.water * shape.lagoon,
    waterfall: VOLUME.waterfall * blend('waterfall'),
  };
}

export const stallSound = distance => VOLUME.simmer * (1 - smooth(4, 30, distance));

// The nearest vehicle, heard through one engine recording: slow for a truck, fast for a scooter.
const TRAFFIC_RATE = {truck: .55, bus: .6, rickshaw: 1.35, scooter: 1.6}, TRAFFIC_REACH = 60;
export function trafficSound(things, car){
  let near = null, metres = TRAFFIC_REACH;
  for (const t of things) {
    const d = Math.hypot(t.s - car.s, t.lateral - car.lateral);
    if (TRAFFIC_RATE[t.kind] && d < metres) { near = t; metres = d; }
  }
  return near ? {gain: VOLUME.traffic * (1 - metres / TRAFFIC_REACH) ** 2, rate: TRAFFIC_RATE[near.kind] * (.7 + .3 * near.speed / near.cruise)} : {gain: 0, rate: 1};
}

export function rumbleFor({load, offRoad, speed}){
  const v = Math.abs(speed);
  if (offRoad) return {strong: .22 * smooth(2, 15, v), weak: .1 * smooth(1, 3, v)};
  return {strong: 0, weak: .3 * smooth(.35, .95, load) * smooth(4, 10, v)};
}
