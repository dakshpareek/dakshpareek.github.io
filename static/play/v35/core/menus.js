import {input, down, just, glyph, axisGlyph, inputLabel, LEFT_STICK} from './input.js';
import {playSound} from './audio.js';
import {FAMILIES, padSVG, paintPad, setClass} from './pad.js';
import {$, showScreen} from './ui.js';
import {hideHud} from './coach.js';
import {startDiscover} from './calibrate.js';
import {app} from './app.js';
import {BTN, controlIds} from './profile.js';

const note = text => text ? ` <span class="mono" style="color:var(--dim);font-size:13px">${text}</span>` : '';
export function buildLayout(padEl, listEl){
  const {info} = input, {bindings} = app.entry, F = FAMILIES[info.family];
  const actions = app.game.actions;
  if (!info.std) {
    padEl.innerHTML = '';
    const rows = actions.filter(a => bindings[a.id]).map(a => a.kind === 'axis'
      ? [axisGlyph(bindings[a.id]), a.word]
      : [glyph(bindings[a.id]), a.word + note(a.note)]);
    listEl.innerHTML = rows.map(([g, n]) => `<div>${g}</div><div>${n}</div>`).join('');
    return;
  }
  listEl.innerHTML = '';
  padEl.innerHTML = padSVG(info.family, '-230 -30 860 310');
  const svg = padEl.querySelector('svg');
  const items = [];
  actions.forEach(a => {
    const b = bindings[a.id] || (a.kind === 'axis' ? LEFT_STICK : null);
    if (b) items.push([controlIds(b, true).at(-1), a.word, inputLabel(b) + (a.note ? ' · ' + a.note : '')]);
  });
  items.push(['b' + BTN.start, 'Pause', F.mid[1] + ' · Shows this']);
  setClass(padEl, 'bound', items.map(c => c[0]).concat(actions.flatMap(a => bindings[a.id] ? controlIds(bindings[a.id], true) : [])));
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; svg.appendChild(e); return e; };
  const pts = items.map(([id, name, key]) => { const b = svg.querySelector(`[data-c="${id}"]`).getBBox(); const mid = b.x + b.width / 2; return {cx: mid < 200 ? b.x - 2 : b.x + b.width + 2, mid, cy:b.y + b.height / 2, name, key}; });
  for (const side of ['left', 'right']) {
    const group = pts.filter(p => (p.mid < 200) === (side === 'left')).sort((a, b) => a.cy - b.cy);
    let lastY = -Infinity;
    group.forEach(p => {
      const y = Math.max(p.cy, lastY + 58); lastY = y;
      const lx = side === 'left' ? -40 : 440, anchor = side === 'left' ? 'end' : 'start';
      mk('polyline', {class:'callout-line', points:`${p.cx},${p.cy} ${side === 'left' ? 20 : 380},${y} ${lx + (side === 'left' ? 10 : -10)},${y}`});
      mk('circle', {class:'callout-dot', cx:p.cx, cy:p.cy, r:3});
      mk('text', {class:'callout-name', x:lx, y:y - 2, 'text-anchor':anchor}, p.name);
      mk('text', {class:'callout-key', x:lx, y:y + 16, 'text-anchor':anchor}, p.key.toUpperCase());
    });
  }
}

const goButton = () => app.game.go?.() ?? app.game.confirm();
let sumT = 0, sumHoldIdx = -1, sumHoldT = 0;
export function showSummary(welcome){
  app.mode = 'summary'; sumT = 0; sumHoldIdx = -1; sumHoldT = 0;
  $('stats').classList.remove('show');
  $('sum-eyebrow').textContent = welcome ? 'Welcome back · Quick reminder' : app.game.summary?.eyebrow ?? 'Step 03 · Your layout';
  $('sum-title').textContent = welcome ? 'Your buttons.' : app.game.summary?.title ?? "You're set.";
  $('sum-note').innerHTML = welcome && app.game.recap?.() || '';
  $('sum-play').innerHTML = `${glyph(goButton())} ${app.game.cta}`;
  showScreen('summary');
  buildLayout($('sum-pad'), $('list'));
}
export function summaryTick(dt){
  sumT += dt;
  paintPad($('sum-pad'));
  const ok = goButton();
  if (sumT > .6 && ok && just(ok.i)) { playSound('select'); return app.game.play(); }
  const h = input.cur.b.findIndex((p, i) => p && i !== ok?.i);
  if (h >= 0 && h === sumHoldIdx) sumHoldT += dt; else { sumHoldIdx = h; sumHoldT = 0; }
  const ring = sumHoldT > .35 ? Math.min(1, sumHoldT / 2) : 0;
  $('sum-ring').setAttribute('stroke-dashoffset', 100.5 * (1 - ring));
  if (sumHoldT >= 2) (app.game.redo ?? startDiscover)();
}

let pauseSel = 0, navLock = 0, pauseItems = [];
export function openPause(){
  app.mode = 'pause'; pauseSel = 0; navLock = 0; pauseItems = app.game.pauseItems;
  hideHud();
  $('pause-confirm').innerHTML = `${glyph(app.game.confirm())} Select <span style="margin-left:18px">${glyph({t:'b', i:BTN.start})}</span> Resume`;
  renderPause();
  $('pause-note').innerHTML = app.game.pauseNote?.() || '';
  $('pause-note').hidden = false;
  showScreen('pause');
  buildLayout($('pause-pad'), $('pause-list'));
  playSound('select', {rate: .8});
}
export function openSubmenu(items){
  pauseItems = items; pauseSel = 0;
  $('pause-note').hidden = items !== app.game.pauseItems;
}
function renderPause(){
  $('pause-menu').innerHTML = pauseItems.map(([label], i) => `<div class="${i === pauseSel ? 'sel' : ''}"><span>${label}</span><i>▸</i></div>`).join('');
}
export function resume(){ app.mode = 'play'; showScreen('none'); app.game.resumed?.(); }
export function menuNav(dt){
  const y = (input.cur.a[1] || 0), dir = down(BTN.up) || y < -.6 ? -1 : down(BTN.down) || y > .6 ? 1 : 0;
  if (!dir) { navLock = 0; return 0; }
  navLock -= dt;
  if (navLock > 0) return 0;
  navLock = navLock < -1 ? .14 : .32;
  return dir;
}
export function pauseTick(dt){
  paintPad($('pause-pad'));
  const items = pauseItems;
  const d = menuNav(dt);
  if (d) { pauseSel = (pauseSel + d + items.length) % items.length; renderPause(); playSound('tap'); }
  if (just(BTN.start)) return resume();
  const ok = app.game.confirm();
  if (ok && just(ok.i)) { playSound('select'); items[pauseSel][1](); if (app.mode === 'pause') renderPause(); }
}
