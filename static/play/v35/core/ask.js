// Asks "How do you want to ...?" over the running game. The game keeps drawing and reacts to ask.binding while the player tries it.
import {input, glyph, rumble} from './input.js';
import {playSound} from './audio.js';
import {padSVG, chipsHTML, paintPad, ping, setClass} from './pad.js';
import {$, toast, flash} from './ui.js';
import {app} from './app.js';
import {buttonQuestion, steerQuestion, suggestButton} from './questions.js';
import {saveProfile, buttonsOf, controlIds} from './profile.js';

const HINT_AFTER = 4;
const box = $('ask'), padEl = $('ask-pad'), title = box.querySelector('.title'), line = box.querySelector('.line'), bars = $('ask-bars').querySelectorAll('b');
const word = html => `<b>${html}</b>`;

export function hideQuestion(){ box.classList.remove('show'); padEl.classList.remove('show'); }
export function hideAsk(){ hideQuestion(); $('kept').classList.remove('show'); }
export function showKept(actions){
  $('kept').innerHTML = actions.filter(a => app.entry.bindings[a.id]).map(a => `<span>${glyph(app.entry.bindings[a.id])}${a.word}</span>`).join('');
  $('kept').classList.add('show');
}

// action: {id, word, kind?, ask, line, again, hint, hold}. quiet: actions the player may be using meanwhile, so pressing them says nothing.
export function ask(action, {eyebrow, quiet = []}){
  const {bindings} = app.entry, others = Object.entries(bindings).filter(([id]) => id !== action.id);
  const taken = others.flatMap(([, b]) => buttonsOf(b)), std = input.info.std, steering = action.kind === 'axis';
  const question = steering ? steerQuestion({taken}) : buttonQuestion({hold: action.hold, taken});
  let hinted = false;

  $('ask-eyebrow').textContent = eyebrow;
  title.textContent = action.ask; line.innerHTML = action.line;
  title.classList.remove('in'); void title.offsetWidth; title.classList.add('in');
  padEl.innerHTML = std ? padSVG(input.info.family) : '';
  setClass(padEl, 'bound', others.flatMap(([, b]) => controlIds(b, std)));
  paintBars([0, 0]);
  box.classList.add('show'); padEl.classList.add('show');

  function paintBars(values){ bars.forEach((b, i) => { b.style.width = values[i] * 100 + '%'; }); }
  function mark(ids, loop = false){
    padEl.querySelectorAll('.ping.loop').forEach(p => p.remove());
    if (!std) padEl.innerHTML = chipsHTML(ids);
    setClass(padEl, 'target', ids);
    ids.forEach(id => ping(padEl, id, loop));
  }
  function hint(){
    hinted = true;
    if (!std) return;
    const usual = steering ? {t: 'a', i: 0, s: 1} : {t: 'b', i: suggestButton(action.hint, taken)};
    mark(controlIds(usual, std), true);
    line.innerHTML = `Not sure? Most people use ${glyph(usual)}`;
  }
  function owner(i){ return others.find(([, b]) => buttonsOf(b).includes(i))?.[0]; }

  const self = {action, idle: 0, event: null, get binding(){ return question.binding; }, tick(dt){
    const {cur, base} = input;
    const out = question.tick({b: input.connecting ? [] : cur.b, a: cur.a, base: std ? [] : base, std}, dt), chosen = question.binding;
    self.idle = out.idle; self.event = out.event;
    paintBars(out.bars);
    paintPad(padEl);
    if (out.event === 'picked' || out.event === 'switched') {
      mark(controlIds(chosen, std)); playSound('tap');
      if (!steering) line.innerHTML = `${out.event === 'switched' ? 'Changed to' : 'Good.'} ${glyph(chosen)}${action.hold > .2 ? ' Keep holding.' : ''}`;
    }
    if (out.event === 'counted') {
      rumble(70, .4); playSound('select');
      line.innerHTML = steering ? `${glyph(chosen)} Now ${word(question.missing)}.` : `${glyph(chosen)} ${action.again} <span class="dim">Or press another button.</span>`;
    }
    if (out.event === 'taken') {
      const id = owner(question.blocked);
      if (!quiet.includes(id)) line.innerHTML = `${glyph({t: 'b', i: question.blocked})} is already ${app.game.actions.find(a => a.id === id).word.toLowerCase()}. Try another one.`;
    }
    if (!hinted && !chosen && out.idle > HINT_AFTER) hint();
    if (out.event !== 'done') return false;
    self.keep();
    return true;
  }, keep(){
    const chosen = question.binding;
    bindings[action.id] = chosen;
    saveProfile(app.profile);
    toast(`${action.word} <span style="color:var(--dim)">→</span> ${glyph(chosen)} <span style="color:var(--lime)">yours</span>`);
    rumble(150, .6); playSound('saved'); flash();
  }};
  return self;
}
