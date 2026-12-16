import {engineSound, tyreSound, windSound, ambience, viewMix, VOLUME} from './feel.js';

const SMOOTH = .05, PITCH_SMOOTH = .035;

function noiseBuffer(ctx){
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createSound(ctx, out){
  const noise = noiseBuffer(ctx);
  const node = (make, params, ...into) => {
    const n = make.call(ctx);
    for (const k in params) {
      if (n[k] instanceof AudioParam) n[k].value = params[k];
      else n[k] = params[k];
    }
    for (const target of into) n.connect(target);
    return n;
  };
  const gain = (value, ...into) => node(ctx.createGain, {gain: value}, ...into);
  const filter = (type, frequency, Q, ...into) => node(ctx.createBiquadFilter, {type, frequency, Q}, ...into);
  const osc = (type, frequency, ...into) => { const o = node(ctx.createOscillator, {type, frequency}, ...into); o.start(); return o; };
  const noiseSource = offset => { const n = node(ctx.createBufferSource, {buffer: noise, loop: true}); n.start(0, offset); return n; };
  const set = (param, value, tc = SMOOTH) => param.setTargetAtTime(value, ctx.currentTime, tc);

  const mixBus = gain(VOLUME.master, out), carBus = gain(1, mixBus);
  const noiseA = noiseSource(0);

  const engineView = filter('lowpass', 16000, .7, carBus), accent = gain(1, engineView);
  const engineLevel = gain(0, accent);
  const engineTone = filter('lowpass', 400, 2.5, engineLevel);
  const firing = osc('sawtooth', 30, engineTone);
  const crank = osc('square', 15, gain(.45, engineTone));
  const harmonic = osc('sawtooth', 60, gain(.2, engineTone));
  harmonic.detune.value = 8;
  const intakeTone = filter('bandpass', 400, 1.2);
  const intake = gain(0, engineTone);
  noiseA.connect(intakeTone).connect(intake);

  const scrub = gain(0, carBus), gravel = gain(0, carBus);
  noiseA.connect(filter('bandpass', 900, 1.4, scrub));
  noiseA.connect(filter('bandpass', 2200, .6, gravel));
  const squeal = gain(0, carBus), squealTone = osc('sine', 2900, squeal);
  osc('sine', 7, gain(35, squealTone.frequency));

  const wind = gain(0, carBus), windTone = filter('lowpass', 300, .7, wind);
  noiseA.connect(windTone);

  const ambBus = gain(1, mixBus), noiseB = noiseSource(1);
  const pulse = (type, rate, depth, into) => { const g = gain(1 - depth, into); osc(type, rate, gain(depth, g.gain)); return g; };
  const waves = gain(0, ambBus), water = gain(0, ambBus), hum = gain(0, ambBus), crickets = gain(0, ambBus);
  noiseB.connect(filter('lowpass', 650, .5, pulse('sine', .09, .45, waves)));
  noiseB.connect(filter('bandpass', 380, 1.5, pulse('sine', .4, .5, water)));
  noiseB.connect(filter('lowpass', 160, .7, hum));
  osc('sine', 4600, pulse('square', 28, .5, pulse('square', .8, .5, crickets)));

  function chirp(level){
    const t = ctx.currentTime, notes = 2 + Math.floor(Math.random() * 3), base = 2400 + Math.random() * 2000;
    const env = gain(0, ambBus), o = node(ctx.createOscillator, {type: 'sine'}, env);
    for (let k = 0; k < notes; k++) {
      const at = t + k * .11;
      o.frequency.setValueAtTime(base * 1.15, at); o.frequency.linearRampToValueAtTime(base * .85, at + .07);
      env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(level, at + .01); env.gain.linearRampToValueAtTime(0, at + .08);
    }
    o.start(t); o.stop(t + notes * .11 + .05);
  }

  function pop(level){
    const t = ctx.currentTime, src = node(ctx.createBufferSource, {buffer: noise});
    const env = gain(0, carBus);
    src.connect(filter('bandpass', 160 + Math.random() * 140, 2, env));
    env.gain.setValueAtTime(level, t); env.gain.exponentialRampToValueAtTime(.0001, t + .06);
    src.start(t, Math.random() * 1.5, .07);
  }
  function accentTo(peak, back){
    const t = ctx.currentTime;
    accent.gain.cancelScheduledValues(t);
    accent.gain.setTargetAtTime(peak, t, .02);
    accent.gain.setTargetAtTime(1, t + back, .08);
  }

  let gear = 1, lastThrottle = 0;
  const levels = {};
  function update(state, dt){
    const e = levels.engine = engineSound(state), wobble = state.rpm < 1100 ? 1 + (Math.random() - .5) * .03 : 1;
    set(firing.frequency, e.freq * wobble, PITCH_SMOOTH);
    set(crank.frequency, e.freq / 2 * wobble, PITCH_SMOOTH);
    set(harmonic.frequency, e.freq * 2, PITCH_SMOOTH);
    set(intakeTone.frequency, e.freq * 6, PITCH_SMOOTH);
    set(engineTone.frequency, e.cutoff);
    set(engineLevel.gain, e.gain);
    set(intake.gain, e.intake);
    if (state.gear > gear) accentTo(.7, .12);
    else if (state.gear < gear && state.throttle > .5) accentTo(1.5, .15);
    const overrun = state.throttle < .05 && state.rpm > 1800 && state.speed > 5;
    if (overrun && Math.random() < dt * (lastThrottle > .3 ? 30 : 2.5)) pop(.12 * Math.random());
    gear = state.gear; lastThrottle = overrun ? lastThrottle * .9 : state.throttle;
    const tyres = levels.tyres = tyreSound(state);
    set(scrub.gain, tyres.scrub, .08);
    set(gravel.gain, tyres.gravel * (.5 + Math.random()), .015);
    set(squeal.gain, tyres.squeal, .1);
    const air = levels.wind = windSound(state.speed);
    const view = levels.view = viewMix(state.cockpit);
    set(engineView.frequency, view.engineCutoff, .15);
    set(wind.gain, air.gain * view.wind, .2);
    set(windTone.frequency, air.cutoff, .2);
    const around = levels.ambience = ambience(state);
    set(waves.gain, around.waves, .5);
    set(water.gain, around.water, .5);
    set(hum.gain, around.hum, .5);
    set(crickets.gain, around.crickets, .5);
    if (Math.random() < dt * 1.2 * around.birds / VOLUME.birds) chirp(around.birds * (.4 + .6 * Math.random()));
    set(carBus.gain, state.active ? 1 : .25, .2);
  }
  return {update, levels};
}
