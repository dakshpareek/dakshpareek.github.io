import {FAMILIES, familyOf, buttonLabels} from './pad.js';
import {BTN} from './profile.js';

export const input = {index:null, info:null, base:[], cur:{b:[], v:[], a:[]}, prevB:[]};

export function poll(){
  input.prevB = input.cur.b;
  const gp = input.index == null ? null : navigator.getGamepads()[input.index];
  input.cur = gp
    ? {b: gp.buttons.map(b => b.pressed || b.value > 0.45), v: gp.buttons.map(b => b.value), a: [...gp.axes]}
    : {b:[], v:[], a:[]};
  return gp;
}
export const down = i => !!input.cur.b[i];
export const just = i => !!input.cur.b[i] && !input.prevB[i];
export const axisMoved = i => Math.abs((input.cur.a[i] ?? 0) - (input.base[i] ?? 0)) > 0.5;

export function usePad(gp){
  input.index = gp.index;
  input.cur = {b: gp.buttons.map(b => b.pressed), v: gp.buttons.map(b => b.value), a: [...gp.axes]};
}
export function learnPad(gp){
  input.info = {id: gp.id, std: gp.mapping === 'standard', family: familyOf(gp.id)};
  input.base = [...gp.axes];
}

export function inputLabel(bind){
  if (!bind) return '?';
  if (bind.t === 'a') return `Axis ${bind.i}`;
  return input.info.std ? buttonLabels(input.info.family)[bind.i] : `Btn ${bind.i}`;
}
export function glyph(bind){
  let color = '';
  if (input.info.std && bind.t === 'b' && bind.i < 4) color = FAMILIES[input.info.family].faceColor[bind.i] || '';
  return `<span class="glyph"${color ? ` style="--c:${color}"` : ''}>${inputLabel(bind)}</span>`;
}
export const axisGlyph = bind => input.info.std ? `<span class="glyph">${FAMILIES[input.info.family].stick[0]}</span>` : glyph(bind);

export function axisValue(bind, dead = .25){
  const {cur, base} = input;
  if (input.info.std) {
    let x = outsideDeadZone(cur.a[0] || 0, dead);
    if (down(BTN.right)) x = 1; if (down(BTN.left)) x = -1;
    return x;
  }
  if (!bind) return 0;
  if (bind.t === 'b') return down(bind.i) ? 1 : 0;
  const v = ((cur.a[bind.i] || 0) - (base[bind.i] || 0)) * bind.s;
  return outsideDeadZone(v, dead);
}
const outsideDeadZone = (v, dead) => Math.abs(v) < dead ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - dead) / (1 - dead));
const TRIGGER_FLOOR = .04;
export function heldValue(bind){
  if (!bind || bind.t !== 'b') return 0;
  const v = input.cur.v[bind.i] || 0;
  if (v > TRIGGER_FLOOR) return Math.min(1, (v - TRIGGER_FLOOR) / (1 - TRIGGER_FLOOR));
  return down(bind.i) ? 1 : 0;
}

export function rumble(ms = 60, strength = .5){
  const gp = navigator.getGamepads()[input.index];
  try { gp?.vibrationActuator?.playEffect('dual-rumble', {duration:ms, strongMagnitude:strength, weakMagnitude:strength}); } catch {}
}

let AC;
export function sfx(freq = 660, dur = .09, type = 'sine', vol = .05, slide = 0){
  try {
    AC ||= new AudioContext();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
