import * as THREE from '../vendor/three.module.min.js';
import {input, just, glyph, axisGlyph, axisValue, heldValue, rumble} from '../core/input.js';
import {ctx, master, sfx, soundItem} from '../core/audio.js';
import {paintPad} from '../core/pad.js';
import {$, hud, showScreen, toast, flash} from '../core/ui.js';
import {lessons, hideHud, showReminder, bindingFor, placePrompt} from '../core/coach.js';
import {showSummary, openPause, resume} from '../core/menus.js';
import {startDiscover} from '../core/calibrate.js';
import {saveProfile, BTN} from '../core/profile.js';
import {app, boot} from '../core/app.js';
import {createRoad, EDGE} from './road.js';
import {newCar, stepCar, autopilot, onRoad, gripLoad, driverControls, frontWheelRight} from './car.js';
import {createWorld, dayName} from './world.js';
import {createTrip} from './trip.js';
import {createSound} from './sound.js';
import {rumbleFor} from './feel.js';

const DAY_SECONDS = 360, SEED = 7, SAVE_KEY = 'coastline:trip:v1', SAVE_EVERY = 4;
const trip = createTrip();
const road = createRoad(SEED, trip.shape);
const world = createWorld($('world'), road, trip);
const sound = createSound(ctx, master);
const VIEWS = ['Chase view', 'Cockpit view', 'Cinematic view'];

function loadTrip(){
  try {
    const t = JSON.parse(localStorage.getItem(SAVE_KEY));
    return t && Number.isFinite(t.s) && t.s >= 0 && Number.isFinite(t.driven) ? t : null;
  } catch { return null; }
}
const saveTrip = () => localStorage.setItem(SAVE_KEY, JSON.stringify({s: car.s, driven, region: trip.at(car.s).id, arrived}));

const saved = loadTrip();
let car = newCar(saved?.s), controls = {steer: 0, throttle: 0, brake: 0}, steps = null, auto = false, view = 0, day = 0, driven = saved?.driven || 0;
let arrived = !!saved?.arrived, region = null, lastTown = trip.lastTown(car.s), saveT = 0;
let lessonT = 0, lessonDef = null, steerT = 0, brakeT = 0, viewChanges = 0, autoT = 0, offT = 0, offRoadHelp = false;

const bendAhead = () => [40, 80, 120, 160].some(d => Math.abs(road.curvature(car.s + d)) > 1 / 500);
const ACTIONS = [
  {id:'accel', word:'Drive', note:'Hold', suggest:7, verb:'Hold', what:'to drive', title:'Off you go.',
   ready: () => true, success: () => car.speed > 9},
  {id:'steer', kind:'axis', word:'Steer', note:'Steer', title:'Follow the bend.',
   stickText:'Push {g} left and right to follow the road.', bindText:'Push the stick you want to steer with, to the right.', useText:'Push {g} to steer.', arrow:'↔',
   ready: () => bendAhead() || lessonT > 6, success: () => steerT > 1.5 && onRoad(car)},
  {id:'brake', word:'Brake', note:'Hold', suggest:6, verb:'Hold', what:'to ease off', title:'Gently now.',
   ready: () => car.speed > 15 || lessonT > 8, success: () => brakeT > .6},
  {id:'camera', word:'Camera', note:'Change view', suggest:3, verb:'Press', what:'to change the view', title:'Look around.',
   ready: () => lessonT > 3, success: () => viewChanges >= 2},
  {id:'auto', word:'Auto-drive', note:'Sit back', suggest:2, verb:'Press', what:'and let the car drive', title:'Sit back.',
   ready: () => lessonT > 4, success: () => autoT > 3},
];

function startDrive({fresh, teach}){
  if (fresh) { car = newCar(car.s); auto = false; region = null; }
  app.mode = 'play';
  steps = teach ? lessons(teach.defs, teach.reminding) : null;
  lessonDef = null; offT = 0; offRoadHelp = false;
  hideHud();
  $('stats').classList.add('show');
  showScreen('none');
}
const held = id => heldValue(bindingFor(id));
const tapped = id => { const b = bindingFor(id); return !!b && b.t === 'b' && just(b.i); };

function setAuto(on, quiet = false){
  auto = on; autoT = 0;
  if (!quiet) toast(on ? `Auto-drive <span style="color:var(--lime)">on</span>` : 'Auto-drive off');
  sfx(on ? 660 : 440, .15, 'sine', .05, on ? 1.5 : .7);
}

function lessonTick(dt){
  const def = steps && steps.tick();
  if (def !== lessonDef) { lessonDef = def; lessonT = steerT = brakeT = viewChanges = autoT = 0; }
  lessonT += dt;
  if (!def && steps && !app.entry.complete) {
    app.entry.complete = true; saveProfile(app.profile);
    setTimeout(() => toast(`You're set <span style="color:var(--dim)">·</span> ${glyph({t:'b', i:BTN.start})} shows your buttons`), 1300);
  }
  return def;
}

function offRoadTick(dt, def){
  offT = onRoad(car) || auto ? 0 : offT + dt;
  if (!def && !offRoadHelp && offT > 5) {
    offRoadHelp = true;
    showReminder({eyebrow:'Reminder', title:'Back to the road.', need:['accel'],
      html:`Steer with ${axisGlyph(bindingFor('steer'))} and hold ${glyph(bindingFor('accel'))}.`});
  }
  if (offRoadHelp && offT === 0) { offRoadHelp = false; hideHud(); }
}

function showBanner(eyebrow, title, sub){
  const b = $('banner');
  b.innerHTML = `<div class="eyebrow">${eyebrow}</div><div class="title">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
const kmText = m => m < 950 ? `${Math.max(100, Math.round(m / 100) * 100)} m` : `${(m / 1000).toFixed(1)} km`;
const townText = s => { const t = trip.nextTown(s); return t ? `${t.name} · ${kmText(t.s - s)}` : 'Free drive'; };

function tripTick(dt){
  const here = trip.at(car.s);
  if (here !== region) {
    const first = region === null;
    region = here;
    if (!arrived) showBanner(first && here.index === 0 ? `${here.state} · Start of the trip` : here.state, here.welcome, `Next · ${townText(car.s)}`);
    if (!first) { sfx(523, .3, 'sine', .05, 1.5); saveTrip(); }
  }
  const town = trip.lastTown(car.s);
  if (town !== lastTown) {
    lastTown = town;
    if (town && !trip.arrived(car.s)) toast(`${town.name} <span style="color:var(--dim)">· ${town.region.state}</span>`);
  }
  if (!arrived && trip.arrived(car.s)) {
    arrived = true;
    const end = trip.towns.at(-1);
    showBanner(`Trip complete · ${trip.length / 1000} km`, `You made it to ${end.name}.`, 'The road goes on along the backwaters. Keep driving.');
    flash(); rumble(200, .6);
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => sfx(f, .5, 'sine', .05), i * 140));
    saveTrip();
  }
  if ((saveT += dt) > SAVE_EVERY) { saveT = 0; saveTrip(); }
}

function startOver(){
  car = newCar(); driven = 0; arrived = false; lastTown = trip.lastTown(car.s);
  saveTrip();
  startDrive({fresh: true});
}

function recap(){
  if (!saved) return '';
  const town = trip.lastTown(saved.s);
  const where = saved.arrived ? `You made it to <b>${trip.towns.at(-1).name}</b>` : `Last time you reached <b>${town.name}</b>`;
  return `${where} <span style="color:var(--faint)">·</span> ${(saved.driven / 1000).toFixed(1)} km driven`;
}

function progressStrip(){
  const at = Math.min(car.s, trip.length), here = trip.at(car.s);
  const segs = trip.regions.map(r => {
    const fill = Math.max(0, Math.min(1, (at - r.start) / (r.end - r.start)));
    return `<div style="flex:${r.km}" class="${r === here ? 'here' : ''}"><i><b style="width:${fill * 100}%"></b></i><span>${r.name}</span></div>`;
  }).join('');
  const next = trip.nextTown(car.s);
  const line = next ? `${trip.lastTown(car.s).name} → ${next.name}` : `Arrived in ${trip.towns.at(-1).name}`;
  return `<div class="trip"><div class="trip-head"><span>${line}</span><span>${(at / 1000).toFixed(1)} of ${trip.length / 1000} km</span></div>
    <div class="trip-bar">${segs}<em style="left:${at / trip.length * 100}%"></em></div></div>`;
}

const RUMBLE_EVERY = .1, HARD_BRAKE = .6, HARD_BRAKE_SPEED = 12;
let rumbleWait = 0, rumbleGear = 1, hardBraking = false;
function rumbleTick(dt){
  const gear = car.gearbox.gear, hard = controls.brake > HARD_BRAKE && car.speed > HARD_BRAKE_SPEED;
  rumbleWait -= dt;
  if (hard && !hardBraking) { rumble(160, .7, .35); rumbleWait = .16; }
  else if (gear > rumbleGear) { rumble(70, .3, .1); rumbleWait = .07; }
  else if (rumbleWait <= 0) {
    const {strong, weak} = rumbleFor({load: gripLoad(car), offRoad: !onRoad(car), speed: car.speed});
    if (strong + weak > .02) { rumble(120, Math.min(1, strong * (.5 + Math.random())), weak); rumbleWait = RUMBLE_EVERY; }
  }
  hardBraking = hard; rumbleGear = gear;
}

function playTick(dt){
  if (input.info.std && just(BTN.start)) return openPause();
  const before = {...app.entry.bindings}, def = lessonTick(dt);
  const justBound = id => !before[id] && !!bindingFor(id);
  if (tapped('auto')) setAuto(!auto, justBound('auto'));
  if (tapped('camera')) {
    view = (view + 1) % VIEWS.length; viewChanges++;
    if (!justBound('camera')) toast(VIEWS[view]);
    sfx(540, .06, 'triangle', .03);
  }
  const pads = {stick: axisValue(bindingFor('steer'), .12), throttle: held('accel'), brake: held('brake')};
  if (auto && (Math.abs(pads.stick) > .6 || pads.brake > .3)) setAuto(false);
  controls = auto ? autopilot(car, road) : driverControls(pads);
  const s0 = car.s;
  stepCar(car, road, controls, dt);
  driven += Math.max(0, car.s - s0);
  if (Math.abs(pads.stick) > .25 && car.speed > 3) steerT += dt;
  if (!auto && controls.brake > 0 && car.speed > 1) brakeT += dt;
  if (auto) autoT += dt;
  rumbleTick(dt);
  offRoadTick(dt, def);
  tripTick(dt);
  day = (day + dt / DAY_SECONDS) % 1;
  $('st-speed').textContent = Math.round(Math.abs(car.speed) * 3.6);
  $('st-gear').textContent = car.reverse ? 'Reverse' : `Gear ${car.gearbox.gear}`;
  $('st-next').textContent = townText(car.s);
  $('st-dist').textContent = (driven / 1000).toFixed(1) + ' km';
  $('st-time').textContent = dayName(day);
}

const pos = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), look = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0), basis = new THREE.Matrix4(), cam = world.camera;
const surface = (s, d) => Math.abs(d) <= EDGE ? road.height(s) : road.terrain(s, d);
let carY = null, spot = null, lastView = -1, lastT = 0, travel = 0;

function placeCar(dt){
  const f = road.frame(car.s), h = f.heading + car.yaw;
  const y = surface(car.s, car.lateral), slope = (surface(car.s + 1.3, car.lateral) - surface(car.s - 1.3, car.lateral)) / 2.6;
  carY = carY == null ? y : carY + (y - carY) * Math.min(1, dt * 14);
  pos.set(f.x + f.rx * car.lateral, carY, f.z + f.rz * car.lateral);
  fwd.set(Math.cos(h), slope, Math.sin(h)).normalize();
  right.crossVectors(fwd, WORLD_UP).normalize();
  up.crossVectors(right, fwd);
  basis.makeBasis(fwd, up, right);
  world.car.group.position.copy(pos);
  world.car.group.quaternion.setFromRotationMatrix(basis);
  travel += car.speed * dt;
  world.car.pose(car.body.noseUp, car.body.leanRight, frontWheelRight(car), travel);
}

const CHASE_BACK = 7.5, CHASE_UP = 2.7, LOOK_AHEAD_SECONDS = 1;
const ahead = new THREE.Vector3(), aim = new THREE.Vector3();
let camHeading = 0;
const ease = (rate, dt) => 1 - Math.exp(-dt * rate);

function roadAhead(eyeHeight){
  const s = car.s + Math.max(car.speed, 5) * LOOK_AHEAD_SECONDS, p = road.place(s, car.lateral);
  return ahead.set(p.x, surface(s, car.lateral) + eyeHeight, p.z);
}

function placeCamera(dt){
  const flat = Math.hypot(fwd.x, fwd.z), fx = fwd.x / flat, fz = fwd.z / flat, settled = lastView === view;
  if (view === 0) {
    const h = Math.atan2(fz, fx), turn = h - camHeading;
    camHeading = settled ? camHeading + Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(4, dt) : h;
    look.set(pos.x - Math.cos(camHeading) * CHASE_BACK, pos.y + CHASE_UP, pos.z - Math.sin(camHeading) * CHASE_BACK);
    cam.position.lerp(look, settled ? ease(10, dt) : 1);
    look.set(pos.x + fx * 6, pos.y + 1.1, pos.z + fz * 6).lerp(roadAhead(1.1), .45);
    aim.lerp(look, settled ? ease(6, dt) : 1);
    cam.lookAt(aim);
  } else if (view === 1) {
    world.car.chassis.updateWorldMatrix(true, false);
    world.car.chassis.localToWorld(cam.position.copy(world.car.eye));
    look.copy(cam.position).addScaledVector(fwd, 20).lerp(roadAhead(1.2), .2);
    aim.lerp(look, settled ? ease(8, dt) : 1);
    cam.lookAt(aim);
  } else {
    if (lastView !== 2 || car.s > spot.s + 30 || car.s < spot.s - 140) {
      const s = car.s + 35 + Math.max(0, car.speed) * 1.2, d = (Math.random() < .5 ? -1 : 1) * (EDGE + 2 + Math.random() * 3.5);
      spot = {s, ...road.place(s, d), y: Math.max(road.terrain(s, d), 0) + 1.6 + Math.random() * 2.4};
    }
    cam.position.set(spot.x, spot.y, spot.z);
    cam.lookAt(pos.x, pos.y + .8, pos.z);
  }
  world.car.cockpit(view === 1, car.steer, Math.abs(car.speed) * 3.6);
  lastView = view;
}

function townDistance(s){
  const next = trip.nextTown(s), last = trip.lastTown(s);
  return Math.min(next ? next.s - s : Infinity, last ? s - last.s : Infinity);
}

function listen(dt){
  if (ctx.state !== 'running') return;
  const box = car.gearbox;
  sound.update({rpm: box.rpm, gear: box.gear, shifting: box.shifting > 0, throttle: controls.throttle, brake: controls.brake,
    speed: car.speed, load: gripLoad(car), offRoad: !onRoad(car), active: app.mode === 'play', cockpit: view === 1,
    mix: trip.mix(car.s), shape: trip.shape(car.s), lateral: car.lateral, day, townDistance: townDistance(car.s)}, dt);
}

function draw(t){
  const dt = Math.min(.05, (t - lastT) / 1000);
  world.adaptPixelRatio(t - lastT); lastT = t;
  world.track(car.s);
  world.setDay(day);
  placeCar(dt);
  placeCamera(dt);
  world.render();
  listen(dt);
  if (app.mode === 'play') {
    look.copy(pos).addScaledVector(up, 2.2).project(cam);
    placePrompt((look.x + 1) / 2 * innerWidth, (1 - look.y) / 2 * innerHeight - 6);
  }
}

boot({
  id: 'coastline',
  actions: ACTIONS,
  cta: 'Start driving',
  confirm: () => input.info.std ? {t:'b', i:0} : bindingFor('accel'),
  start: welcome => welcome ? showSummary(true) : startDrive({fresh: true, teach: {defs: ACTIONS}}),
  play: () => startDrive({fresh: true, teach: {defs: ACTIONS.slice(0, 1), reminding: true}}),
  recap,
  pauseNote: progressStrip,
  pauseItems: [
    ['Resume', resume],
    ['Replay lessons', () => startDrive({fresh: false, teach: {defs: ACTIONS, reminding: true}})],
    ['Start the trip over', startOver],
    soundItem,
    ['Recalibrate controls', startDiscover],
    ['All games', () => { location.href = '../'; }],
  ],
  modes: {play: dt => { playTick(dt); paintPad(hud.miniWrap); }},
  draw,
});

addEventListener('pagehide', saveTrip);
addEventListener('visibilitychange', () => { if (document.hidden) saveTrip(); });
if (new URLSearchParams(location.search).has('debug')) {
  window.coastline = {trip, world, sound, get car(){ return car; }, jump(s){ car.s = s; carY = null; lastView = -1; }, auto: on => setAuto(on, true)};
}
