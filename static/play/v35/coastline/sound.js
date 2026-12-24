import {loadSound, playBuffer} from '../core/audio.js';
import {engineSound, tyreSound, windSound, ambience, stallSound, trafficSound, viewMix, VOLUME} from './feel.js';

const SMOOTH = .05, PITCH_SMOOTH = .035, START_FADE = 1.6, STOP_FADE = .7, PARKED_AMBIENCE = 1.5, LOOP_MARGIN = .1;
const ENGINE = ['idle', 'low', 'high'], PLACES = ['waves', 'birds', 'crickets', 'water', 'town', 'waterfall', 'simmer'];
const load = name => loadSound(new URL(`./sounds/${name}.ogg`, import.meta.url));

export function createSound(ctx, out){
  const gain = (value, into) => { const n = ctx.createGain(); n.gain.value = value; n.connect(into); return n; };
  const lowpass = (frequency, into) => { const n = ctx.createBiquadFilter(); n.frequency.value = frequency; n.connect(into); return n; };
  const set = (param, value, tc = SMOOTH) => param.setTargetAtTime(value, ctx.currentTime, tc);

  // Each loop file has LOOP_MARGIN seconds to spare at both ends (see tools/make-sounds.py).
  // The source exists before its recording has loaded, so update() can set its level and rate from the first frame.
  function loop(name, into){
    const level = gain(0, into), source = ctx.createBufferSource();
    source.loop = true;
    source.connect(level);
    load(name).then(buffer => {
      source.buffer = buffer;
      source.loopStart = LOOP_MARGIN; source.loopEnd = buffer.duration - LOOP_MARGIN;
      source.start(0, LOOP_MARGIN + Math.random() * (source.loopEnd - LOOP_MARGIN));
    });
    return {level: level.gain, rate: source.playbackRate};
  }

  const mixBus = gain(VOLUME.master, out), carBus = gain(1, mixBus), ambBus = gain(1, mixBus);
  const engineView = lowpass(16000, carBus), accent = gain(1, engineView), engineLevel = gain(0, accent), engineTone = lowpass(900, engineLevel);
  const engine = Object.fromEntries(ENGINE.map(name => [name, loop(`engine-${name}`, engineTone)]));
  const windTone = lowpass(300, carBus), wind = loop('wind', windTone);
  const road = loop('road', carBus), gravel = loop('gravel', carBus), scrub = loop('scrub', carBus), traffic = loop('engine-low', carBus);
  const places = Object.fromEntries(PLACES.map(name => [name, loop(name, ambBus)]));

  const shots = {};
  for (const name of ['engine-start', 'clutch', 'pour', 'clink', 'horn']) load(name).then(buffer => { shots[name] = buffer; });
  const shot = (name, volume, into, delay = 0, rate = 1) => { if (shots[name]) playBuffer(shots[name], {volume, delay, rate, into}); };

  function accentTo(peak, back){
    const t = ctx.currentTime;
    accent.gain.cancelScheduledValues(t);
    accent.gain.setTargetAtTime(peak, t, .02);
    accent.gain.setTargetAtTime(1, t + back, .08);
  }

  let gear = 1, running = 0;
  const levels = {};
  function update(state, dt){
    if (running === 0 && state.active) shot('engine-start', VOLUME.start, engineView);
    if (state.parked) running = Math.max(0, running - dt / STOP_FADE);
    else if (running > 0 || state.active) running = Math.min(1, running + dt / START_FADE);

    const e = levels.engine = engineSound(state), wobble = state.rpm < 1100 ? 1 + (Math.random() - .5) * .02 : 1;
    for (const name of ENGINE) {
      set(engine[name].level, e.layers[name].gain);
      set(engine[name].rate, e.layers[name].rate * wobble, PITCH_SMOOTH);
    }
    set(engineTone.frequency, e.cutoff);
    set(engineLevel.gain, e.gain * running ** 2);
    if (state.gear > gear) { accentTo(.7, .12); shot('clutch', VOLUME.clutch, carBus); }
    else if (state.gear < gear && state.throttle > .5) accentTo(1.3, .15);
    gear = state.gear;

    const tyres = levels.tyres = tyreSound(state);
    set(road.level, tyres.road, .15);
    set(road.rate, tyres.roadRate, .15);
    set(scrub.level, tyres.scrub, .08);
    set(gravel.level, tyres.gravel, .08);
    set(gravel.rate, tyres.gravelRate, .15);
    const air = levels.wind = windSound(state.speed), view = levels.view = viewMix(state.cockpit);
    set(engineView.frequency, view.engineCutoff, .15);
    set(wind.level, air.gain * view.wind, .2);
    set(windTone.frequency, air.cutoff, .2);

    const others = levels.traffic = trafficSound(state.things, state.car);
    set(traffic.level, others.gain * view.wind, .15);
    set(traffic.rate, others.rate, .15);

    const around = levels.places = {...ambience(state), simmer: stallSound(state.stallDistance)};
    for (const name of PLACES) set(places[name].level, around[name], .5);
    set(carBus.gain, state.active ? 1 : .25, .2);
    set(ambBus.gain, state.parked ? PARKED_AMBIENCE : 1, .8);
  }

  function chai(){
    shot('pour', VOLUME.chai, ambBus, .2);
    shot('clink', VOLUME.chai * .6, ambBus, 3.4);
  }
  // answeredBy: the vehicle in front that heard the horn and honks back.
  function horn(answeredBy){
    shot('horn', VOLUME.horn, carBus);
    if (answeredBy) shot('horn', VOLUME.horn * .3, carBus, 1, answeredBy.kind === 'truck' || answeredBy.kind === 'bus' ? .72 : 1.25);
  }
  return {update, chai, horn, levels};
}
