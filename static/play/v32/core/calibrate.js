import {input, usePad, learnPad, axisMoved, rumble} from './input.js';
import {sfx} from './audio.js';
import {FAMILIES, buttonLabels, padSVG, ping, paintPad, setClass, chipsHTML} from './pad.js';
import {$, showScreen, flash} from './ui.js';
import {hideHud} from './coach.js';
import {app} from './app.js';
import {loadProfile, saveProfile, newProfile, gameEntry} from './profile.js';

export function connectTick(){
  for (const gp of navigator.getGamepads()) {
    if (gp && gp.buttons.some(b => b.pressed)) { choose(gp); return; }
  }
}
function choose(gp){
  const resuming = app.pausedMode && input.info && input.info.id === gp.id;
  usePad(gp);
  sfx(440, .25, 'sine', .06, 2); rumble(120, .4);
  if (resuming) { app.mode = app.pausedMode; app.pausedMode = null; showScreen(app.mode === 'play' ? 'none' : app.mode); return; }
  app.pausedMode = null;
  learnPad(gp);
  const {info} = input;
  $('tag').innerHTML = `<i></i>${info.std ? FAMILIES[info.family].name : 'Controller · custom layout'} connected`;
  app.profile = loadProfile(gp.id) || newProfile(info);
  app.entry = gameEntry(app.profile, app.game.id);
  if (app.entry.complete) app.game.start(true);
  else if (app.game.asks || app.profile.found.length) app.game.start(false);
  else startDiscover();
}
addEventListener('gamepaddisconnected', e => {
  if (e.gamepad.index !== input.index) return;
  input.index = null; app.pausedMode = app.mode; app.mode = 'connect';
  $('connect-title').textContent = 'Controller lost.';
  $('connect-text').textContent = 'Reconnect it to carry on where you left off.';
  $('tag').innerHTML = '';
  hideHud();
  showScreen('connect');
});

let found, holdIdx = -1, holdT = 0, discDoneT = 0;
const REQUIRED = [...Array(16).keys()].map(i => 'b'+i).concat(['ls','rs']);
export function startDiscover(){
  const {info} = input;
  app.mode = 'discover'; found = new Set(); holdIdx = -1; holdT = 0; discDoneT = 0;
  const padEl = $('disc-pad');
  padEl.innerHTML = info.std ? padSVG(info.family) : '';
  padEl.className = info.std ? 'stage' : '';
  $('segs').innerHTML = info.std ? REQUIRED.map(() => '<i></i>').join('') : '';
  $('disc-text').textContent = info.std
    ? 'Press every button. Move both sticks. Each one lights up when the game finds it.'
    : 'This controller has no standard layout, so the game learns it from you. Press every button and move every stick.';
  renderDiscover();
  showScreen('discover');
}
function renderDiscover(){
  const {info} = input, padEl = $('disc-pad');
  if (info.std) {
    setClass(padEl, 'found', [...found]);
    const n = REQUIRED.filter(id => found.has(id)).length;
    $('count').textContent = n;
    $('count-of').textContent = n === REQUIRED.length ? 'of 18 · all found' : 'of 18 found';
    document.querySelectorAll('#segs i').forEach((s, i) => s.classList.toggle('on', i < n));
    const L = buttonLabels(info.family);
    const left = REQUIRED.filter(id => !found.has(id)).map(id => id === 'ls' ? 'Left stick' : id === 'rs' ? 'Right stick' : L[+id.slice(1)]);
    $('missing').innerHTML = left.length && left.length <= 8
      ? left.map(l => `<span>${l}</span>`).join('')
      : left.length ? '' : `<div class="note">${FAMILIES[info.family].home} button is optional. Skip it if it opens something on your computer.</div>`;
  } else {
    padEl.innerHTML = chipsHTML([...found]);
    const nb = [...found].filter(id => id[0]==='b').length;
    $('count').textContent = found.size;
    $('count-of').textContent = `inputs · ${nb} buttons, ${found.size - nb} axes`;
    $('missing').innerHTML = '';
  }
}
export function discoverTick(dt){
  const {info, cur} = input;
  const fresh = [];
  cur.b.forEach((p, i) => { if (p && !found.has('b'+i)) fresh.push('b'+i); });
  if (info.std) {
    if (Math.hypot(cur.a[0]||0, cur.a[1]||0) > .6 && !found.has('ls')) fresh.push('ls');
    if (Math.hypot(cur.a[2]||0, cur.a[3]||0) > .6 && !found.has('rs')) fresh.push('rs');
  } else {
    cur.a.forEach((_, i) => { if (axisMoved(i) && !found.has('a'+i)) fresh.push('a'+i); });
  }
  if (fresh.length) {
    fresh.forEach(id => found.add(id));
    rumble(40, .3); sfx(520 + found.size * 40, .12, 'sine', .05);
    renderDiscover();
    const padEl = $('disc-pad');
    fresh.forEach(id => ping(padEl, id));
  }
  paintPad($('disc-pad'));

  if (info.std && REQUIRED.every(id => found.has(id))) {
    if (discDoneT === 0) { sfx(523, .5, 'sine', .06, 2); flash(); }
    discDoneT += dt;
    if (discDoneT > 1.1) return finishDiscover();
  }
  const held = cur.b.findIndex(Boolean);
  if (held >= 0 && held === holdIdx) holdT += dt; else { holdIdx = held; holdT = 0; }
  const ring = holdT > .35 ? Math.min(1, holdT / 2) : 0;
  $('disc-ring').setAttribute('stroke-dashoffset', 100.5 * (1 - ring));
  if (holdT >= 2 && found.size >= 4) finishDiscover();
}
function finishDiscover(){
  app.profile.found = [...found];
  app.entry = app.profile.games[app.game.id] = {bindings: {}, complete: false};
  saveProfile(app.profile);
  rumble(150, .6);
  app.game.start(false);
}
