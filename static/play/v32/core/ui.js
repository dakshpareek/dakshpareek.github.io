import {padSVG} from './pad.js';
import './fullscreen.js';
import './audio.js';

const SCREENS = `
<div id="flash"></div>
<div id="tag"></div>

<section class="screen show" id="s-connect">
  <div class="center stagger">
    <div class="stage" id="connect-pad"></div>
    <h1 id="connect-title">Pick up your controller.</h1>
    <p class="lead" id="connect-text">Connect it by USB or Bluetooth.</p>
    <div class="press">PRESS ANY BUTTON</div>
  </div>
</section>

<section class="screen" id="s-discover">
  <div class="split">
    <div class="stagger">
      <div class="eyebrow">Step 01 · Calibrate</div>
      <h1>Meet your controller.</h1>
      <p class="lead" id="disc-text">Press every button. Move both sticks. Each one lights up when the game finds it.</p>
      <div>
        <div class="stat"><b id="count">0</b><span id="count-of">of 18 found</span></div>
        <div class="segs" id="segs"></div>
      </div>
      <div class="todo" id="missing"></div>
      <div class="hold"><svg class="ring" viewBox="0 0 40 40"><circle class="track" cx="20" cy="20" r="16"/><circle class="fill" id="disc-ring" cx="20" cy="20" r="16" stroke-dasharray="100.5" stroke-dashoffset="100.5"/></svg><span>Done early? Hold any button.</span></div>
    </div>
    <div class="stage" id="disc-pad"></div>
  </div>
</section>

<section class="screen" id="s-summary">
  <div class="center stagger">
    <div class="eyebrow" id="sum-eyebrow">Step 03 · Your layout</div>
    <h1 id="sum-title">You're set.</h1>
    <p class="lead" id="sum-note"></p>
    <div id="sum-pad"></div>
    <div id="list"></div>
    <div class="actions">
      <div class="cta" id="sum-play"></div>
      <div class="hold"><svg class="ring" viewBox="0 0 40 40"><circle class="track" cx="20" cy="20" r="16"/><circle class="fill" id="sum-ring" cx="20" cy="20" r="16" stroke-dasharray="100.5" stroke-dashoffset="100.5"/></svg><span>Hold any other button to set up again</span></div>
    </div>
  </div>
</section>

<section class="screen" id="s-pause">
  <div class="split">
    <div class="stagger">
      <div class="eyebrow">Paused</div>
      <h1>Your buttons.</h1>
      <div id="pause-note"></div>
      <div class="menu" id="pause-menu"></div>
      <div class="cta" id="pause-confirm" style="color:var(--dim)"></div>
    </div>
    <div><div id="pause-pad"></div><div id="pause-list"></div></div>
  </div>
</section>`;
const HUD = `
<div id="lesson"><div class="eyebrow" id="lesson-n"></div><div class="title"></div><div class="line"></div></div>
<div id="mini"><div class="eyebrow">Your controller</div><div class="padwrap"></div></div>
<div id="ask"><div class="eyebrow" id="ask-eyebrow"></div><div class="title"></div><div class="line"></div><div id="ask-bars"><i><b></b></i><i><b></b></i></div></div>
<div id="ask-pad"></div>
<div id="kept"></div>
<div id="prompt"></div>
<div id="toast"></div>`;
document.getElementById('world').insertAdjacentHTML('afterend', SCREENS);
document.body.insertAdjacentHTML('beforeend', HUD);
document.getElementById('connect-pad').innerHTML = padSVG('xbox');

export const $ = id => document.getElementById(id);
export const hud = {lesson: $('lesson'), mini: $('mini'), prompt: $('prompt'), miniWrap: $('mini').querySelector('.padwrap')};

export function showScreen(name){
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === 's-' + name));
}
export function toast(html){
  const t = $('toast');
  t.innerHTML = html; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}
export function flash(){ const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
