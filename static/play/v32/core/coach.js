import {input, glyph, axisGlyph, axisValue, rumble} from './input.js';
import {sfx} from './audio.js';
import {padSVG, ping, setClass, chipsHTML} from './pad.js';
import {$, hud, toast, flash} from './ui.js';
import {app} from './app.js';
import {needsBinding, pickBinding, saveProfile, controlIds} from './profile.js';

const {lesson: lessonEl, mini: miniEl, prompt: promptEl, miniWrap} = hud;
let coachToken = 0, promptOn = false;
export function hideHud(){ coachToken++; miniWrap.querySelectorAll('.ping.loop').forEach(p => p.remove()); lessonEl.classList.remove('show'); miniEl.classList.remove('show'); promptEl.classList.remove('show'); promptOn = false; }
export function showMini(targets, hintStick = false){
  if (input.info.std) {
    if (!miniWrap.querySelector('svg')) miniWrap.innerHTML = padSVG(input.info.family);
    miniWrap.querySelector('svg').classList.add('focus');
  } else {
    miniWrap.innerHTML = chipsHTML([...new Set([...app.profile.found, ...targets])]);
  }
  miniWrap.querySelectorAll('.ping.loop').forEach(p => p.remove());
  setClass(miniWrap, 'target', targets);
  const token = coachToken;
  requestAnimationFrame(() => { if (token === coachToken) targets.forEach(id => ping(miniWrap, id, true)); });
  miniWrap.querySelectorAll('.cap').forEach(c => c.classList.toggle('hint', hintStick && c.dataset.cap === 'ls'));
  miniEl.classList.add('show');
}
export function showPrompt(glyphs, word){
  promptEl.innerHTML = `${glyphs}<span>${word}</span>`;
  promptOn = true; promptEl.classList.add('show');
}
export function placePrompt(x, y){
  if (!promptOn) return;
  promptEl.style.transform = `translate(${x - promptEl.offsetWidth / 2}px, ${y - promptEl.offsetHeight}px)`;
}
export const setLessonLine = html => { lessonEl.querySelector('.line').innerHTML = html; };

export const bindingFor = id => app.entry.bindings[id];

function tryBind(def){
  const {cur, prevB, base, info} = input;
  const b = pickBinding(def, app.entry.bindings, {justPressed: cur.b.map((p, i) => p && !prevB[i]), axes: cur.a, base, std: info.std});
  if (!b) return false;
  app.entry.bindings[def.id] = b;
  saveProfile(app.profile);
  if (def.kind === 'axis') { toast(`${def.word} <span style="color:var(--dim)">→</span> ${glyph(b)}`); rumble(80,.5); return true; }
  toast(`${def.word} <span style="color:var(--dim)">→</span> ${glyph(b)} <span style="color:var(--lime)">saved</span>`);
  rumble(90, .6); sfx(660, .18, 'sine', .06, 1.5); flash();
  return true;
}

function coachShow(defs, def, state, reminding){
  coachToken++;
  const k = defs.indexOf(def), {std} = input.info;
  lessonEl.classList.remove('done');
  $('lesson-n').textContent = reminding ? `Reminder · ${def.word}` : `Lesson 0${k + 1} / 0${defs.length}`;
  lessonEl.querySelector('.title').textContent = def.title;
  const line = lessonEl.querySelector('.line');
  let targets = [], hintStick = false, promptGlyph = '';
  if (def.kind === 'axis') {
    const b = bindingFor(def.id);
    if (std) { line.innerHTML = def.stickText.replace('{g}', axisGlyph()); targets = ['ls']; hintStick = true; promptGlyph = axisGlyph() + def.arrow; }
    else if (state === 'bind') line.textContent = def.bindText;
    else { line.innerHTML = def.useText.replace('{g}', axisGlyph(b)); targets = controlIds(b, std); promptGlyph = axisGlyph(b); }
  } else if (state === 'bind') {
    if (std) {
      line.innerHTML = `${def.verb} ${glyph({t:'b', i:def.suggest})} ${def.what}.<br><span style="color:var(--dim);font-size:16px">Or press any button you prefer. It becomes your ${def.word.toLowerCase()}.</span>`;
      targets = ['b' + def.suggest]; promptGlyph = glyph({t:'b', i:def.suggest});
    } else {
      line.textContent = `Press the button you want for ${def.word.toLowerCase()}.`;
      promptGlyph = '<span class="glyph">?</span>';
    }
  } else {
    const b = bindingFor(def.id);
    line.innerHTML = `${def.verb} ${glyph(b)} ${def.what}.`;
    targets = ['b' + b.i]; promptGlyph = glyph(b);
  }
  showMini(targets, hintStick);
  showPrompt(promptGlyph, def.word);
  lessonEl.classList.add('show');
}
export function coachDone(){
  const token = ++coachToken;
  lessonEl.classList.add('done');
  lessonEl.querySelector('.title').textContent = 'Nice.';
  lessonEl.querySelector('.line').textContent = '';
  miniWrap.querySelectorAll('.cap').forEach(c => c.classList.remove('hint'));
  miniWrap.querySelectorAll('.ping.loop').forEach(p => p.remove());
  promptEl.classList.remove('show'); promptOn = false;
  sfx(784, .22, 'sine', .05, 1.33);
  setTimeout(() => { if (token === coachToken) { lessonEl.classList.remove('show'); miniEl.classList.remove('show'); } }, 1100);
}
export function showReminder({eyebrow, title, html, need}){
  coachToken++;
  lessonEl.classList.remove('done');
  $('lesson-n').textContent = eyebrow;
  lessonEl.querySelector('.title').textContent = title;
  lessonEl.querySelector('.line').innerHTML = html;
  lessonEl.classList.add('show');
  showMini(need.flatMap(id => controlIds(bindingFor(id), input.info.std)));
  showPrompt(need.map(id => glyph(bindingFor(id))).join('<span style="color:var(--dim)">+</span>'), need.join(' '));
}

export function lessons(defs, reminding = false){
  const states = defs.map(() => 'idle');
  return {
    tick(){
      const k = states.findIndex(s => s !== 'done');
      if (k < 0) return null;
      const def = defs[k];
      if (states[k] === 'idle') {
        if (!def.ready()) return def;
        states[k] = needsBinding(def, app.entry.bindings, input.info.std) ? 'bind' : 'use';
        coachShow(defs, def, states[k], reminding);
      }
      if (states[k] === 'bind' && tryBind(def)) { states[k] = 'use'; coachShow(defs, def, 'use', reminding); }
      if (def.kind === 'axis' && states[k] === 'use' && axisValue(bindingFor(def.id)) > 0) miniWrap.querySelectorAll('.cap').forEach(c => c.classList.remove('hint'));
      if (states[k] === 'use' && def.success()) { states[k] = 'done'; coachDone(); rumble(60,.3); }
      return def;
    },
  };
}
