import {FAMILIES, familyOf, buttonLabels} from './pad.js';
import {BTN, buttonsOf} from './profile.js';

// connecting: true while the press that connected the controller is still held, so it does not count as an answer.
export const input = {connecting:false, index:null, info:null, base:[], cur:{b:[], v:[], a:[]}, prevB:[]};

export function poll(){
  input.prevB = input.cur.b;
  const gp = input.index == null ? null : navigator.getGamepads()[input.index];
  input.cur = gp
    ? {b: gp.buttons.map(b => b.pressed || b.value > 0.45), v: gp.buttons.map(b => b.value), a: [...gp.axes]}
    : {b:[], v:[], a:[]};
  if (!input.cur.b.some(Boolean)) input.connecting = false;
  return gp;
}
export const down = i => !!input.cur.b[i];
export const just = i => !!input.cur.b[i] && !input.prevB[i];
export const axisMoved = i => Math.abs((input.cur.a[i] ?? 0) - (input.base[i] ?? 0)) > 0.5;

export function usePad(gp){
  input.index = gp.index; input.connecting = true;
  input.cur = {b: gp.buttons.map(b => b.pressed), v: gp.buttons.map(b => b.value), a: [...gp.axes]};
}
export function learnPad(gp){
  input.info = {id: gp.id, std: gp.mapping === 'standard', family: familyOf(gp.id)};
  input.base = [...gp.axes];
}

export function inputLabel(bind){
  if (!bind) return '?';
  if (bind.t === 'a') return input.info.std ? FAMILIES[input.info.family].stick[bind.i < 2 ? 0 : 1] : `Axis ${bind.i}`;
  if (bind.t === 'pair') return buttonsOf(bind).map(i => inputLabel({t:'b', i})).join(' ');
  return input.info.std ? buttonLabels(input.info.family)[bind.i] : `Btn ${bind.i}`;
}
export function glyph(bind){
  if (bind?.t === 'pair') return buttonsOf(bind).map(i => glyph({t:'b', i})).join('');
  let color = '';
  if (input.info.std && bind.t === 'b' && bind.i < 4) color = FAMILIES[input.info.family].faceColor[bind.i] || '';
  return `<span class="glyph"${color ? ` style="--c:${color}"` : ''}>${inputLabel(bind)}</span>`;
}
// With no binding, a standard layout moves with the left stick.
export const LEFT_STICK = {t: 'a', i: 0, s: 1};
export const axisGlyph = bind => glyph(bind || (input.info.std ? LEFT_STICK : bind));

export function axisValue(bind, dead = .25){
  const {cur, base} = input;
  if (input.info.std && !bind) {
    let x = outsideDeadZone(cur.a[0] || 0, dead);
    if (down(BTN.right)) x = 1; if (down(BTN.left)) x = -1;
    return x;
  }
  if (!bind) return 0;
  if (bind.t === 'b') return down(bind.i) ? 1 : 0;
  if (bind.t === 'pair') return (down(bind.r) ? 1 : 0) - (down(bind.l) ? 1 : 0);
  const v = ((cur.a[bind.i] || 0) - (input.info.std ? 0 : base[bind.i] || 0)) * bind.s;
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

export function rumble(ms = 60, strong = .5, weak = strong){
  const gp = navigator.getGamepads()[input.index];
  gp?.vibrationActuator?.playEffect('dual-rumble', {duration:ms, strongMagnitude:strong, weakMagnitude:weak}).catch(() => {});
}
