import {input, down, just, glyph, axisValue, rumble} from '../core/input.js';
import {sfx, soundItem} from '../core/audio.js';
import {paintPad} from '../core/pad.js';
import {hud, showScreen, toast} from '../core/ui.js';
import {lessons, hideHud, showReminder, bindingFor, setLessonLine, placePrompt} from '../core/coach.js';
import {showSummary, openPause, resume} from '../core/menus.js';
import {startDiscover} from '../core/calibrate.js';
import {saveProfile, BTN} from '../core/profile.js';
import {app, boot} from '../core/app.js';

const G = 1700, JUMP_V = 600, WALK = 240, BOOST = 430, DASH_V = 1150, DASH_T = .2;
const BACK = {x:-460, y:-2000, w:400, h:2600, kind:'back'};
const ground = (x0, x1) => ({x:x0, y:0, w:x1 - x0, h:600, kind:'ground'});
const block = (x, h, w) => ({x, y:-h, w, h, kind:'block'});
const plat = (x, y, w) => ({x, y, w, h:16, kind:'platform'});
const mover = (x0, x1, y, w, speed) => ({x:x0, y, w, h:16, kind:'mover', x0, x1, speed, dir:1, dx:0});
const spikes = (x0, x1) => ({x:x0, y:-14, w:x1 - x0, h:14});

const WALL_X = 880, GAP = [2150, 2490], FALL_Y = 520;
function tutorialLevel(){
  return {id:'tutorial', name:'Tutorial', tutorial:true, spawn:60, finish:2800, boostLane:[1080, 1950],
    solids:[BACK, ground(-460, GAP[0]), ground(GAP[1], 5500), block(WALL_X, 72, 30)],
    hazards:[], shards:[], checkpoints:[], zones:[]};
}
function ridgeLevel(){
  const shards = [[300,-60],[380,-60],[460,-60],[700,-110],[820,-160],[940,-210],[1420,-150],[1790,-110],
    [2265,-130],[2460,-170],[2860,-130],[3280,-130],[3420,-210],[3890,-120],[4425,-140],[4605,-190],
    [4785,-140],[5460,-150],[5640,-120]].map(([x, y]) => ({x, y, got:false}));
  return {id:'ridge', name:'01 · The Ridge', spawn:60, finish:6100,
    solids:[BACK,
      ground(-460, 1300), block(640, 50, 120), block(760, 100, 120), block(880, 150, 120),
      ground(1540, 2100), plat(2200, -70, 130), mover(2370, 2630, -100, 150, 100), plat(2800, -70, 120),
      ground(2950, 3700), plat(3230, -70, 100), block(3400, 150, 40),
      ground(4080, 5200), plat(4380, -80, 90), plat(4560, -130, 90), plat(4740, -80, 90),
      ground(5720, 7000)],
    hazards:[spikes(1750, 1830), spikes(4300, 4900)],
    shards,
    checkpoints:[60, 1600, 3000, 3480, 4120, 4950].map(x => ({x, on:x === 60})),
    zones:[
      {x0:520, x1:900, need:['jump'], title:'Climb.', text:'Press {jump} to climb the steps.'},
      {x0:1130, x1:1300, need:['boost','jump'], title:'Long gap.', text:'Hold {boost} and press {jump} to jump far.'},
      {x0:1640, x1:1750, need:['jump'], title:'Spikes.', text:'Press {jump} to hop over them.'},
      {x0:2100, x1:2200, need:['jump'], title:'Ride the platform.', text:'Wait for it, then press {jump}.'},
      {x0:3150, x1:3400, need:['jump'], title:'Climb the wall.', text:'Jump onto the step first with {jump}.'},
      {x0:3560, x1:3700, need:['jump','dash'], title:'Too far to jump.', text:'Press {jump}, then {dash} in the air.'},
      {x0:4200, x1:4300, need:['jump'], title:'Spike floor.', text:'Hop across the platforms with {jump}.'},
      {x0:5020, x1:5200, need:['boost','jump','dash'], title:'The last gap.', text:'Hold {boost}, press {jump}, then {dash}.'},
    ].map(z => ({...z, shownAt:-1}))};
}
let L = tutorialLevel();

const ACTIONS = [
  {id:'move', kind:'axis', word:'Walk', note:'Push', title:'Walk ahead.', limit:560,
   stickText:'Push {g} to the right.', bindText:'Push the stick, or press the button, you want to walk right with.', useText:'Push {g} to walk.', arrow:'→',
   ready: () => true, success: () => P.x > 480},
  {id:'jump', word:'Jump', note:'', suggest:0, verb:'Press', what:'to jump', title:'Clear the wall.', limit:null,
   ready: () => P.x >= 620, success: () => P.x > WALL_X + 40},
  {id:'boost', word:'Boost', note:'Hold', suggest:7, verb:'Hold', what:'while you walk to boost', title:'Boost.', limit:1950,
   ready: () => P.x >= 1080, success: () => boostT >= 0.8},
  {id:'dash', word:'Dash', note:'In the air', suggest:2, verb:'Press', what:'in mid-air to dash across', title:'Jump, then dash.', limit:null,
   ready: () => P.x >= 2000, success: () => P.x > GAP[1] + 20 && P.ground},
];

let P, steps, boostT, reminding, camX = 0, shake = 0;
let particles = [], trail = [];
let run = null;
function spawnAt(x){ return {x, y:-44, w:34, h:44, vx:0, vy:0, ground:true, face:1, dashT:0, dashDir:1, canDash:true, squash:0, on:null, dead:0}; }
function startPlay(level, remind = false){
  L = level; app.mode = 'play'; reminding = remind;
  P = spawnAt(L.spawn);
  steps = lessons(ACTIONS, remind);
  boostT = 0; camX = P.x - innerWidth * .35; particles = []; trail = [];
  run = L.tutorial ? null : {t:0, started:false, deaths:0, cp:L.spawn, bestX:P.x, stuckT:0, zone:null};
  hideHud();
  document.getElementById('stats').classList.toggle('show', !L.tutorial);
  document.getElementById('level-name').textContent = L.name;
  showScreen('none');
}
const startLevel = () => startPlay(ridgeLevel());
const held = id => { const b = bindingFor(id); return !!b && b.t === 'b' && down(b.i); };
const tapped = id => { const b = bindingFor(id); return !!b && b.t === 'b' && just(b.i); };
const moveAxis = () => axisValue(bindingFor('move'));

function showZone(z, why){
  run.zone = z; run.zoneForced = why.startsWith('Stuck'); z.shownAt = run.deaths;
  showReminder({eyebrow:why, title:z.title, html:z.text.replace(/\{(\w+)\}/g, (_, id) => glyph(bindingFor(id))), need:z.need});
}
function hideZone(){ run.zone = null; hideHud(); }
function zoneTick(dt){
  const z = run.zone;
  if (z && (P.x > z.x1 + 160 || (!run.zoneForced && P.x < z.x0 - 260))) hideZone();
  if (!run.zone) {
    const here = L.zones.find(z => P.x >= z.x0 && P.x <= z.x1);
    if (here && here.shownAt !== run.deaths) showZone(here, here.shownAt < 0 ? 'Reminder' : 'Try this');
  }
  if (P.x > run.bestX + 30) { run.bestX = P.x; run.stuckT = 0; } else run.stuckT += dt;
  if (run.stuckT > 7 && !run.zone) {
    const next = L.zones.filter(z => z.x1 > P.x - 40).sort((a, b) => a.x0 - b.x0)[0];
    if (next && next.x0 - P.x < 700) showZone(next, 'Stuck? Here is how');
    run.stuckT = 0;
  }
}

function burst(x, y, n, opts = {}){
  for (let i = 0; i < n; i++) {
    const a = (opts.angle ?? -Math.PI / 2) + (Math.random() - .5) * (opts.spread ?? Math.PI);
    const sp = (opts.speed ?? 160) * (.4 + Math.random() * .8);
    particles.push({x, y, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp, life:0, max:(opts.life ?? .5) * (.6 + Math.random() * .6),
      size:(opts.size ?? 3) * (.5 + Math.random()), color:opts.color ?? 'rgba(200,200,220,', g:opts.g ?? 300});
  }
}
const overlaps = (a, b, pad = 0) => a.x + a.w - pad > b.x && a.x + pad < b.x + b.w && a.y + a.h - pad > b.y && a.y + pad < b.y + b.h;
function collide(axis){
  for (const s of L.solids) {
    if (!overlaps(P, s)) continue;
    if (axis === 'x') { P.x = P.vx > 0 ? s.x - P.w : s.x + s.w; P.vx = 0; P.dashT = 0; }
    else if (P.vy > 0) { P.y = s.y - P.h; P.vy = 0; P.ground = true; P.on = s; }
    else { P.y = s.y + s.h; P.vy = 0; }
  }
}
function die(){
  run.deaths++;
  burst(P.x + P.w / 2, Math.min(P.y + P.h / 2, 80), 28, {spread:Math.PI * 2, speed:260, color:'rgba(255,77,109,', g:200, life:.7});
  P.dead = .55; shake = 12; rumble(220, .9); sfx(140, .35, 'sawtooth', .04, .4);
  const f = document.getElementById('flash'); f.style.background = 'radial-gradient(circle at 50% 60%,rgba(255,77,109,.3),transparent 60%)';
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  setTimeout(() => f.style.background = '', 650);
  hideZone();
}
const LIME = 'rgba(212,255,58,';
function playTick(dt){
  if (input.info.std && just(BTN.start)) return openPause();
  for (const m of L.solids) if (m.kind === 'mover') {
    const nx = m.x + m.dir * m.speed * dt;
    if (nx > m.x1 || nx < m.x0) m.dir *= -1;
    m.dx = Math.max(m.x0, Math.min(m.x1, nx)) - m.x; m.x += m.dx;
  }
  if (P.dead > 0) {
    P.dead -= dt;
    if (P.dead <= 0) { Object.assign(P, spawnAt(run.cp)); camX = P.x - innerWidth * .35; burst(P.x + P.w / 2, P.y + P.h, 14, {spread:Math.PI, speed:140, color:LIME, g:0}); }
    stepFx(dt); return;
  }
  const def = L.tutorial ? steps.tick() : null;
  if (run) {
    zoneTick(dt);
    if (!run.started && moveAxis() !== 0) run.started = true;
    if (run.started) run.t += dt;
  }
  const mx = moveAxis();
  const boosting = held('boost') && mx !== 0;
  const target = mx * (boosting ? BOOST : WALK);
  if (P.dashT <= 0) P.vx += (target - P.vx) * Math.min(1, dt * (P.ground ? 12 : 4));
  if (mx) P.face = Math.sign(mx);
  if (P.ground && P.on && P.on.kind === 'mover') P.x += P.on.dx;
  const feetX = P.x + P.w / 2, feetY = P.y + P.h;
  if (tapped('jump') && P.ground) {
    P.vy = -JUMP_V; P.ground = false; P.squash = -.22;
    burst(feetX, feetY, 8, {spread:Math.PI * .8, speed:120}); sfx(330, .12, 'square', .025, 1.8);
  }
  if (tapped('dash') && P.dashT <= 0 && P.canDash) {
    P.dashT = DASH_T; P.dashDir = P.face; P.canDash = false; shake = 7;
    burst(P.x + P.w / 2, P.y + P.h / 2, 16, {angle:P.face > 0 ? Math.PI : 0, spread:1.2, speed:320, color:LIME, g:0, life:.4});
    rumble(70,.7); sfx(220, .18, 'sawtooth', .03, 3);
  }
  if (P.dashT > 0) { P.dashT -= dt; P.vx = P.dashDir * DASH_V; P.vy = 0; }
  else P.vy += G * dt;

  const wasAir = !P.ground, fallV = P.vy;
  P.x += P.vx * dt; collide('x');
  if (def && def.limit != null && P.x > def.limit) { P.x = def.limit; P.vx = Math.min(P.vx, 0); }
  P.ground = false; P.on = null; P.y += P.vy * dt; collide('y');
  if (P.ground && wasAir && fallV > 250) {
    P.squash = Math.min(.3, fallV / 2600);
    burst(P.x + P.w / 2, P.y + P.h, 10, {spread:Math.PI * .9, speed:110}); sfx(110, .08, 'sine', .05);
  }
  if (P.ground && P.dashT <= 0) P.canDash = true;
  if (boosting && P.ground) {
    boostT += dt;
    if (Math.random() < .7) burst(P.x + (P.face > 0 ? 0 : P.w), P.y + P.h - 4, 1, {angle:P.face > 0 ? Math.PI : 0, spread:.6, speed:160, color:LIME, g:-60, life:.35, size:2.5});
  }
  P.squash *= Math.pow(.0005, dt);
  if (Math.abs(P.vx) > 330 || P.dashT > 0) trail.push({x:P.x, y:P.y, life:0});

  if (L.tutorial && P.y > FALL_Y) {
    Object.assign(P, {x:GAP[0] - 110, y:-44, vx:0, vy:0, dashT:0});
    setLessonLine(`Almost. Jump first, then press ${glyph(bindingFor('dash') || {t:'b', i:ACTIONS[3].suggest})} while you're in the air.`);
    burst(P.x + P.w / 2, P.y + P.h / 2, 24, {spread:Math.PI * 2, speed:200, color:LIME, g:0, life:.6});
    rumble(200, .8); shake = 10; sfx(160, .3, 'sine', .06, .5);
  }
  if (run) {
    if (P.y > FALL_Y || L.hazards.some(h => overlaps(P, h, 5))) { die(); stepFx(dt); return; }
    for (const s of L.shards) if (!s.got && Math.hypot(s.x - (P.x + P.w / 2), s.y - (P.y + P.h / 2)) < 32) {
      s.got = true; burst(s.x, s.y, 12, {spread:Math.PI * 2, speed:150, color:LIME, g:0, life:.45});
      sfx(1046 + L.shards.filter(q => q.got).length * 20, .12, 'sine', .04, 1.5);
    }
    for (const c of L.checkpoints) if (!c.on && P.x > c.x) {
      c.on = true; run.cp = c.x; sfx(587, .3, 'sine', .05, 1.5); rumble(60, .3);
      toast(`Checkpoint <span style="color:var(--lime)">saved</span>`);
    }
    renderStats();
  }
  stepFx(dt);
  if (P.x >= L.finish) L.tutorial ? finishTutorial() : finishLevel();
}
function stepFx(dt){
  for (const p of particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= .98; }
  particles = particles.filter(p => p.life < p.max);
  for (const t of trail) t.life += dt;
  trail = trail.filter(t => t.life < .22);
  shake *= Math.pow(.002, dt);
  camX += ((P.x - innerWidth * .35) - camX) * Math.min(1, dt * 5);
}
const fmtTime = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function renderStats(){
  document.getElementById('st-time').textContent = fmtTime(run.t);
  document.getElementById('st-shards').textContent = `${L.shards.filter(s => s.got).length}/${L.shards.length}`;
  document.getElementById('st-falls').textContent = run.deaths;
}
function finishTutorial(){
  hideHud();
  app.entry.complete = true;
  saveProfile(app.profile);
  sfx(523, .15, 'sine', .05); setTimeout(() => sfx(659, .15, 'sine', .05), 120); setTimeout(() => sfx(784, .4, 'sine', .05), 240);
  showSummary(false);
}

const PAUSE_ITEMS = [
  ['Resume', () => resume()],
  ['Restart from checkpoint', () => { resume(); if (run) { Object.assign(P, spawnAt(run.cp)); camX = P.x - innerWidth * .35; } else startPlay(L, reminding); }],
  ['Restart level', () => L.tutorial ? startPlay(tutorialLevel(), true) : startLevel()],
  ['Replay tutorial', () => startPlay(tutorialLevel(), true)],
  soundItem,
  ['Recalibrate controls', startDiscover],
];

let clearT = 0;
function finishLevel(){
  hideHud();
  app.mode = 'clear'; clearT = 0;
  document.getElementById('stats').classList.remove('show');
  const key = 'controller-first:best:' + L.id, best = +localStorage.getItem(key) || Infinity, isBest = run.t < best;
  if (isBest) localStorage.setItem(key, run.t);
  const got = L.shards.filter(s => s.got).length;
  document.getElementById('clear-stats').innerHTML = [
    ['Time', fmtTime(run.t)], ['Shards', `${got}/${L.shards.length}`], ['Falls', run.deaths],
    ['Best', fmtTime(Math.min(best, run.t)) + (isBest ? ' ★' : '')],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  document.getElementById('clear-title').textContent = got === L.shards.length ? 'Perfect run.' : 'Level clear.';
  document.getElementById('clear-play').innerHTML = `${glyph(bindingFor('jump'))} Play again`;
  showScreen('clear');
  sfx(523, .15, 'sine', .05); setTimeout(() => sfx(659, .15, 'sine', .05), 120); setTimeout(() => sfx(784, .15, 'sine', .05), 240); setTimeout(() => sfx(1046, .5, 'sine', .05), 360);
  rumble(300, .5);
}
function clearTick(dt){
  clearT += dt;
  const jump = bindingFor('jump');
  if (clearT > .8 && jump && just(jump.i)) startLevel();
  if (input.info.std && just(BTN.start)) openPause();
}

const cv = document.getElementById('world'), ctx = cv.getContext('2d');
function resize(){ const d = devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; ctx.setTransform(d,0,0,d,0,0); }
addEventListener('resize', resize); resize();
const STARS = Array.from({length:160}, () => ({x:Math.random(), y:Math.random() * .62, r:Math.random() * 1.3 + .2, p:Math.random() * 6}));
const RIDGES = [{par:.06, h:.30, c:'#141228', seed:1}, {par:.15, h:.21, c:'#0f0d1e', seed:4}, {par:.32, h:.13, c:'#0a0914', seed:9}];
const onGround = x => L.solids.some(s => s.kind === 'ground' && x >= s.x && x <= s.x + s.w);
function glowEdge(x, y, w){
  ctx.shadowColor = '#d4ff3a'; ctx.shadowBlur = 12; ctx.fillStyle = LIME + '.9)';
  ctx.fillRect(x, y, w, 2); ctx.shadowBlur = 0;
}
function draw(t){
  const W = innerWidth, H = innerHeight, gy = Math.round(H * .7);
  const sx = shake ? (Math.random() - .5) * shake : 0, sy = shake ? (Math.random() - .5) * shake : 0;
  const cam = (P ? camX : t * .04) + sx;
  let g = ctx.createLinearGradient(0, 0, 0, gy);
  g.addColorStop(0, '#05050a'); g.addColorStop(1, '#16132b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * .62, gy, 0, W * .62, gy, W * .75);
  rg.addColorStop(0, 'rgba(140,110,255,.28)'); rg.addColorStop(.5, 'rgba(140,110,255,.06)'); rg.addColorStop(1, 'rgba(140,110,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  for (const s of STARS) {
    const x = ((s.x * W * 1.5 - cam * .02) % W + W) % W;
    ctx.globalAlpha = .35 + .35 * Math.sin(t / 900 + s.p);
    ctx.fillStyle = '#fff'; ctx.fillRect(x, s.y * H, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  for (const r of RIDGES) {
    ctx.fillStyle = r.c; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) {
      const wx = x + cam * r.par;
      const n = .55 + .25 * Math.sin(wx / 330 + r.seed) + .14 * Math.sin(wx / 113 + r.seed * 2) + .06 * Math.sin(wx / 41 + r.seed);
      ctx.lineTo(x, gy - H * r.h * n);
    }
    ctx.lineTo(W, H); ctx.fill();
    const fog = ctx.createLinearGradient(0, gy - H * r.h * .5, 0, gy);
    fog.addColorStop(0, 'rgba(22,19,43,0)'); fog.addColorStop(1, 'rgba(22,19,43,.55)');
    ctx.fillStyle = fog; ctx.fillRect(0, gy - H * r.h, W, H * r.h);
  }

  ctx.save(); ctx.translate(-Math.round(cam), gy + sy);
  const grounds = L.solids.filter(s => s.kind === 'ground').sort((a, b) => a.x - b.x);
  for (let i = 0; i < grounds.length - 1; i++) {
    const x0 = grounds[i].x + grounds[i].w, x1 = grounds[i + 1].x;
    const pg = ctx.createLinearGradient(0, 0, 0, 120);
    pg.addColorStop(0, LIME + '.05)'); pg.addColorStop(1, LIME + '0)');
    ctx.fillStyle = pg; ctx.fillRect(x0, 0, x1 - x0, 120);
  }
  for (const s of L.solids) {
    if (s.kind === 'ground') {
      const gg = ctx.createLinearGradient(0, 0, 0, H - gy);
      gg.addColorStop(0, '#0e0d18'); gg.addColorStop(1, '#050508');
      ctx.fillStyle = gg; ctx.fillRect(s.x, 0, s.w, H);
      glowEdge(s.x, 0, s.w);
      const eg = ctx.createLinearGradient(0, 0, 0, 90);
      eg.addColorStop(0, LIME + '.7)'); eg.addColorStop(1, LIME + '0)');
      ctx.fillStyle = eg; ctx.fillRect(s.x, 0, 2, 90); ctx.fillRect(s.x + s.w - 2, 0, 2, 90);
    } else if (s.kind === 'block') {
      const wg = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
      wg.addColorStop(0, '#1c1b2a'); wg.addColorStop(1, '#0d0c15');
      ctx.fillStyle = wg; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = LIME + '.25)'; ctx.fillRect(s.x, s.y, 1.5, s.h); ctx.fillRect(s.x + s.w - 1.5, s.y, 1.5, s.h);
      glowEdge(s.x, s.y, s.w);
    } else if (s.kind === 'platform' || s.kind === 'mover') {
      ctx.fillStyle = '#17162a'; ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 4); ctx.fill();
      glowEdge(s.x, s.y, s.w);
      const ug = ctx.createLinearGradient(0, s.y + s.h, 0, s.y + s.h + 50);
      ug.addColorStop(0, LIME + '.12)'); ug.addColorStop(1, LIME + '0)');
      ctx.fillStyle = ug; ctx.fillRect(s.x + 6, s.y + s.h, s.w - 12, 50);
      if (s.kind === 'mover') {
        ctx.fillStyle = LIME + '.8)';
        for (const k of [-1, 1]) { const ax = s.x + s.w / 2 + k * 14; ctx.beginPath(); ctx.moveTo(ax + k * 6, s.y + 8); ctx.lineTo(ax, s.y + 4); ctx.lineTo(ax, s.y + 12); ctx.fill(); }
      }
    }
  }
  ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
  for (let x = Math.floor(cam / 50) * 50; x < cam + W + 50; x += 50) {
    if (!onGround(x)) continue;
    ctx.fillStyle = 'rgba(255,255,255,' + (x % 250 === 0 ? .22 : .08) + ')';
    ctx.fillRect(x, 8, 1, x % 250 === 0 ? 12 : 6);
    if (x % 500 === 0 && x >= 0) ctx.fillText(String(x / 50).padStart(3, '0') + ' M', x + 5, 26);
  }
  if (L.boostLane) {
    const off = (t * .25) % 64;
    ctx.fillStyle = LIME + '.22)';
    for (let x = L.boostLane[0] + off; x < L.boostLane[1] - 20; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x + 16, 44); ctx.lineTo(x, 54); ctx.lineTo(x + 7, 44); ctx.fill();
    }
  }
  for (const h of L.hazards) {
    ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 10; ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    for (let x = h.x; x < h.x + h.w; x += 16) { ctx.moveTo(x, 0); ctx.lineTo(x + 8, h.y); ctx.lineTo(Math.min(x + 16, h.x + h.w), 0); }
    ctx.fill(); ctx.shadowBlur = 0;
  }
  for (const c of L.checkpoints) {
    if (c.x === L.spawn) continue;
    ctx.fillStyle = c.on ? LIME + '1)' : 'rgba(255,255,255,.25)';
    ctx.fillRect(c.x, -70, 3, 70);
    if (c.on) { ctx.shadowColor = '#d4ff3a'; ctx.shadowBlur = 16; }
    ctx.beginPath(); ctx.arc(c.x + 1.5, -74, 6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  for (const s of L.shards) {
    if (s.got) continue;
    const bob = Math.sin(t / 300 + s.x) * 4, r = 9, spin = Math.abs(Math.cos(t / 500 + s.x));
    ctx.save(); ctx.translate(s.x, s.y + bob); ctx.scale(.35 + .65 * spin, 1);
    ctx.shadowColor = '#d4ff3a'; ctx.shadowBlur = 18; ctx.fillStyle = '#e4ff8a';
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * .7, 0); ctx.lineTo(0, r); ctx.lineTo(-r * .7, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const bg = ctx.createLinearGradient(0, 0, 0, -H);
  bg.addColorStop(0, LIME + '.45)'); bg.addColorStop(1, LIME + '0)');
  ctx.fillStyle = bg; ctx.fillRect(L.finish - 30, -H, 60, H);
  ctx.fillStyle = LIME + '1)'; ctx.fillRect(L.finish - 1, -H, 2, H);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 11px "JetBrains Mono", monospace'; ctx.fillText('FINISH', L.finish + 12, -16);

  if (P && app.mode !== 'connect') {
    for (const tr of trail) {
      ctx.globalAlpha = (1 - tr.life / .22) * .35;
      ctx.fillStyle = '#d4ff3a';
      ctx.beginPath(); ctx.roundRect(tr.x, tr.y, P.w, P.h, 12); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of particles) {
      ctx.fillStyle = p.color + (1 - p.life / p.max) + ')';
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    if (!(P.dead > 0)) {
      let sxs = 1, sys = 1;
      if (!P.ground && P.dashT <= 0) { sys = 1 + Math.min(.18, Math.abs(P.vy) / 3400); sxs = 1 / sys; }
      if (P.dashT > 0) { sxs = 1.3; sys = .78; }
      sxs *= 1 + P.squash; sys *= 1 - P.squash;
      ctx.save(); ctx.translate(P.x + P.w / 2, P.y + P.h); ctx.scale(sxs, sys);
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 2, P.w * .6, 4, 0, 0, Math.PI * 2); ctx.fill();
      const pg = ctx.createLinearGradient(0, -P.h, 0, 0);
      pg.addColorStop(0, '#e8ff7a'); pg.addColorStop(1, '#9fd400');
      ctx.shadowColor = '#d4ff3a'; ctx.shadowBlur = 26;
      ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(-P.w / 2, -P.h, P.w, P.h, 13); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.roundRect(-P.w / 2 + 5, -P.h + 4, P.w - 10, 6, 3); ctx.fill();
      ctx.fillStyle = '#0b0b10';
      const ex = P.face * 6, blink = (t % 3200) < 110 ? 1 : 8;
      ctx.beginPath(); ctx.roundRect(ex - 7, -P.h + 15, 4, blink, 2); ctx.roundRect(ex + 3, -P.h + 15, 4, blink, 2); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  if (P) placePrompt(P.x + P.w / 2 - Math.round(cam), gy + P.y - 18);
}

boot({
  id: 'ridge',
  actions: ACTIONS,
  cta: 'Play level 01',
  confirm: () => bindingFor('jump'),
  start: welcome => welcome ? showSummary(true) : startPlay(tutorialLevel()),
  play: startLevel,
  pauseItems: PAUSE_ITEMS,
  resumed: () => { if (run) run.zone = null; },
  modes: {play: dt => { playTick(dt); paintPad(hud.miniWrap); }, clear: clearTick},
  draw,
});
