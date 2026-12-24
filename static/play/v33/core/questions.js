// The rules behind "How do you want to ...?". No DOM here, so Node can test them.
// Each question has tick({b, a, base, std}, dt), which returns {bars, idle, event}:
//   bars: progress of the two presses (or of right and left), idle: seconds since the player last tried something,
//   event: null | 'picked' | 'switched' | 'counted' | 'done' | 'taken'.
import {BTN} from './profile.js';

const RESERVED = [BTN.back, BTN.start, BTN.home];

// Two presses of one button, each held for `hold` seconds. A different button starts the count again.
export function buttonQuestion({hold, taken}){
  let presses = 0, fill = 0, idle = 0, waitForRelease = true, blocked = -1;
  const question = {binding: null, tick({b, std}, dt){
    const i = b.findIndex((p, i) => p && !taken.includes(i) && !(std && RESERVED.includes(i)));
    const wasBlocked = blocked;
    blocked = b.findIndex((p, i) => p && taken.includes(i));
    let event = null;
    if (i < 0) {
      waitForRelease = false; fill = 0;
      idle += dt;
      if (blocked >= 0 && blocked !== wasBlocked) event = 'taken';
    } else if (!waitForRelease) {
      idle = 0;
      if (question.binding?.i !== i) {
        event = question.binding ? 'switched' : 'picked';
        question.binding = {t: 'b', i}; presses = 0; fill = 0;
      }
      fill += dt / hold;
      if (fill >= 1) { presses++; fill = 0; waitForRelease = true; event = presses === 2 ? 'done' : 'counted'; }
    }
    return {bars: [presses ? 1 : fill, presses > 1 ? 1 : presses ? fill : 0], idle, event};
  }, get blocked(){ return blocked; }};
  return question;
}

const PUSHED = .5, SIDE_SECONDS = .6;
// Right, then left (or the other way round), on a stick, the d-pad or any two buttons.
export function steerQuestion({taken}){
  let held = {right: 0, left: 0}, idle = 0, waitForRelease = true;
  const question = {binding: null, tick(pad, dt){
    const free = pad.b.map((p, i) => p && !taken.includes(i) && !(pad.std && RESERVED.includes(i)));
    if (!free.some(Boolean)) waitForRelease = false;
    const pushed = findSteer(pad, waitForRelease ? [] : free, question.binding);
    let event = null;
    if (!pushed) idle += dt;
    else {
      idle = 0;
      if (!sameControl(pushed.binding, question.binding)) { event = question.binding ? 'switched' : 'picked'; held = {right: 0, left: 0}; }
      question.binding = pushed.binding;
      const before = held[pushed.side];
      held[pushed.side] = Math.min(1, before + dt / SIDE_SECONDS);
      if (before < 1 && held[pushed.side] === 1) event = held.right === 1 && held.left === 1 ? 'done' : 'counted';
    }
    return {bars: [held.right, held.left], idle, event};
  }, get missing(){ return held.right < 1 ? 'right' : 'left'; }};
  return question;
}
const sameControl = (x, y) => !!y && x.t === y.t && (x.t === 'a' ? x.i === y.i : x.r === y.r);

function findSteer({a, base, std}, free, current){
  for (const i of std ? [0, 2] : a.keys()) {
    const d = (a[i] || 0) - (base[i] || 0);
    if (Math.abs(d) <= PUSHED) continue;
    // A standard layout says which way is right. Any other controller is asked for right first.
    const s = std ? 1 : current?.t === 'a' && current.i === i ? current.s : Math.sign(d);
    return {binding: {t: 'a', i, s}, side: d * s > 0 ? 'right' : 'left'};
  }
  const i = free.indexOf(true);
  if (i < 0) return null;
  if (std && (i === BTN.left || i === BTN.right)) return {binding: {t: 'pair', l: BTN.left, r: BTN.right}, side: i === BTN.right ? 'right' : 'left'};
  if (current?.t === 'pair' && i !== current.r) return {binding: {...current, l: current.l ?? i}, side: 'left'};
  return {binding: current?.t === 'pair' ? current : {t: 'pair', l: null, r: i}, side: 'right'};
}

// The usual button for an action, or the next free one when that is taken.
export const suggestButton = (usual, taken) => [usual, 7, 6, 0, 2, 3, 1, 5, 4].find(i => !taken.includes(i));
