import * as THREE from '../vendor/three.module.min.js';
import {input, just, glyph, axisGlyph, axisValue, heldValue, rumble, sfx} from '../core/input.js';
import {paintPad} from '../core/pad.js';
import {$, hud, showScreen, toast} from '../core/ui.js';
import {lessons, hideHud, showReminder, bindingFor, placePrompt} from '../core/coach.js';
import {showSummary, openPause, resume} from '../core/menus.js';
import {startDiscover} from '../core/calibrate.js';
import {saveProfile, BTN} from '../core/profile.js';
import {app, boot} from '../core/app.js';
import {createRoad, EDGE} from './road.js';
import {newCar, stepCar, autopilot, onRoad} from './car.js';
import {createWorld, dayName} from './world.js';

const DAY_SECONDS = 360, SEED = 7;
const road = createRoad(SEED);
const world = createWorld($('world'), road);
const VIEWS = ['Chase view', 'Hood view', 'Cinematic view'];

let car = newCar(), steps = null, auto = false, view = 0, day = 0, driven = 0;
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
  if (fresh) { car = newCar(); auto = false; driven = 0; }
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
  let controls = {steer: axisValue(bindingFor('steer'), .12), throttle: held('accel'), brake: held('brake')};
  if (auto && (Math.abs(controls.steer) > .6 || controls.brake > .3)) setAuto(false);
  if (auto) controls = autopilot(car, road);
  const s0 = car.s;
  stepCar(car, road, controls, dt);
  driven += Math.max(0, car.s - s0);
  if (Math.abs(controls.steer) > .25 && car.speed > 3) steerT += dt;
  if (!auto && controls.brake > 0 && car.speed > 1) brakeT += dt;
  if (auto) autoT += dt;
  if (!onRoad(car) && Math.abs(car.speed) > 3 && Math.random() < dt * 4) rumble(40, .15);
  offRoadTick(dt, def);
  day = (day + dt / DAY_SECONDS) % 1;
  $('st-speed').textContent = Math.round(Math.abs(car.speed) * 3.6);
  $('st-dist').textContent = (driven / 1000).toFixed(1) + ' km';
  $('st-time').textContent = dayName(day);
}

const pos = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), look = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0), basis = new THREE.Matrix4(), cam = world.camera;
const surface = (s, d) => Math.abs(d) <= EDGE ? road.height(s) : road.terrain(s, d);
let carY = null, spot = null, lastView = -1, lastT = 0;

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
}

function placeCamera(dt){
  const flat = Math.hypot(fwd.x, fwd.z), fx = fwd.x / flat, fz = fwd.z / flat;
  if (view === 0) {
    look.set(pos.x - fx * 7.5, pos.y + 2.7, pos.z - fz * 7.5);
    cam.position.lerp(look, lastView === 0 ? 1 - Math.exp(-dt * 5) : 1);
    cam.lookAt(pos.x + fx * 6, pos.y + 1.1, pos.z + fz * 6);
  } else if (view === 1) {
    cam.position.copy(pos).addScaledVector(fwd, .5).addScaledVector(up, 1.3);
    cam.lookAt(look.copy(cam.position).addScaledVector(fwd, 20));
  } else {
    if (lastView !== 2 || car.s > spot.s + 30 || car.s < spot.s - 140) {
      const s = car.s + 35 + Math.max(0, car.speed) * 1.2, d = (Math.random() < .5 ? -1 : 1) * (EDGE + 2 + Math.random() * 3.5);
      spot = {s, ...road.place(s, d), y: Math.max(road.terrain(s, d), 0) + 1.6 + Math.random() * 2.4};
    }
    cam.position.set(spot.x, spot.y, spot.z);
    cam.lookAt(pos.x, pos.y + .8, pos.z);
  }
  lastView = view;
}

function draw(t){
  const dt = Math.min(.05, (t - lastT) / 1000);
  world.adaptPixelRatio(t - lastT); lastT = t;
  world.track(car.s);
  world.setDay(day);
  placeCar(dt);
  placeCamera(dt);
  world.render();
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
  pauseItems: [
    ['Resume', resume],
    ['Replay lessons', () => startDrive({fresh: false, teach: {defs: ACTIONS, reminding: true}})],
    ['Recalibrate controls', startDiscover],
    ['All games', () => { location.href = '../'; }],
  ],
  modes: {play: dt => { playTick(dt); paintPad(hud.miniWrap); }},
  draw,
});
