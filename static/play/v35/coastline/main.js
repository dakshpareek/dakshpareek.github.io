import * as THREE from '../vendor/three.module.min.js';
import {input, just, glyph, axisGlyph, axisValue, heldValue, rumble} from '../core/input.js';
import {ctx, master, playSound, soundItem} from '../core/audio.js';
import {paintPad} from '../core/pad.js';
import {$, hud, showScreen, toast, flash} from '../core/ui.js';
import {hideHud, showReminder, bindingFor, placePrompt} from '../core/coach.js';
import {ask, hideAsk, hideQuestion, showKept} from '../core/ask.js';
import {showSummary, openPause, openSubmenu, resume} from '../core/menus.js';
import {saveProfile, BTN} from '../core/profile.js';
import {app, boot} from '../core/app.js';
import {createRoad, EDGE} from './road.js';
import {newCar, stepCar, autopilot, onRoad, gripLoad, driverControls, frontWheelRight} from './car.js';
import {newGuide, guideCar, atStall, STALL_AHEAD} from './guide.js';
import {createStall} from './stall.js';
import {createWorld, blobTexture, dayName} from './world.js';
import {createTrip} from './trip.js';
import {createTraffic, keepApart, autoPlan, blockedAhead} from './traffic.js';
import {createVehicles} from './vehicles.js';
import {createSound} from './sound.js';
import {rumbleFor} from './feel.js';
import {newVisit, tickVisit, inBay} from './visit.js';
import {createStops, LANDMARK_OUT} from './stops.js';
import {createPanorama} from './panorama.js';
import {loadCards, keepCard, showCard, hideCard} from './postcards.js';

const DAY_SECONDS = 360, SEED = 7, SAVE_KEY = 'coastline:trip:v1', SAVE_EVERY = 4;
const trip = createTrip();
const road = createRoad(SEED, trip.shape, trip.stops);
const world = createWorld($('world'), road, trip);
const stall = createStall(world.scene, road);
const traffic = createTraffic(trip, road), drawTraffic = createVehicles(world.scene, road, blobTexture());
const stops = createStops(world.scene, road, trip.stops), panorama = createPanorama(world.renderer), postcards = loadCards();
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
let asking = null, stage = null, single = false, guide = newGuide(), stoppedT = 0, laterT = 0, offered = new Set(), offT = 0, offRoadHelp = false;

const HOLD = .9, TAP = .05;
const CORE = [
  {id:'accel', word:'Drive', note:'Hold', ask:'How do you want to drive?', line:'Press any button you like, and hold it.', again:'Again, to keep it.', hint:7, hold:HOLD},
  {id:'steer', kind:'axis', word:'Steer', note:'Steer', ask:'How do you want to steer?', line:'Show me <b>right</b>. A stick, the d-pad, anything.'},
  {id:'brake', word:'Brake', note:'Hold', ask:'How do you want to brake?', line:'The car is rolling. Slow it down your way.', again:'Again, to keep it.', hint:6, hold:HOLD},
];
const LATER = [
  {id:'horn', word:'Horn', note:'Honk', ask:'Want a horn?', line:'Something is in the way. Press the button you want for the horn.', again:'Again, to keep it.', hint:0, hold:TAP},
  {id:'camera', word:'Camera', note:'Change view', ask:'Want to look around?', line:'Press the button you want for the camera.', again:'Again, to keep it.', hint:3, hold:TAP},
  {id:'auto', word:'Auto-drive', note:'Sit back', ask:'Want the car to drive for a while?', line:'Press the button you want for auto-drive.', again:'Again, to take the wheel back.', hint:2, hold:TAP},
];
const ACTIONS = [...CORE, ...LATER];
const bendAhead = () => [40, 80, 120, 160].some(d => Math.abs(road.curvature(car.s + d)) > 1 / 500);

function startDrive({fresh}){
  if (fresh) { car = newCar(car.s); auto = false; region = null; offered.clear(); }
  app.mode = 'play';
  offT = laterT = 0; offRoadHelp = false;
  if (fresh) endVisit();
  hideHud(); hideAsk(); asking = null;
  $('stats').classList.add('show');
  showScreen('none');
}
const held = id => heldValue(asking?.action.id === id ? asking.binding : bindingFor(id));
const tapped = id => { const b = bindingFor(id); return asking?.action.id !== id && b?.t === 'b' && just(b.i); };

function setAuto(on, quiet = false){
  auto = on;
  if (!quiet) toast(on ? `Auto-drive <span style="color:var(--lime)">on</span>` : 'Auto-drive off');
  playSound('select', {rate: on ? 1.2 : .8});
}
function honk(){ sound.horn(traffic.honk(car)); }
function nextView(quiet = false){
  view = (view + 1) % VIEWS.length;
  if (!quiet) toast(VIEWS[view]);
  playSound('tap');
}

// Setting up: the three controls the drive needs, asked one at a time while the car rolls, then a stop for chai.
function setUp(){
  hideHud();
  auto = false; view = 0; single = false; guide = newGuide(); stall.hide(); traffic.clear(); endVisit();
  app.mode = 'ask';
  $('stats').classList.remove('show');
  showScreen('none');
  askNext();
}
function setUpAgain(){
  app.entry = app.profile.games[app.game.id] = {bindings: {}, complete: false};
  saveProfile(app.profile);
  car = newCar(car.s);
  setUp();
}
function askNext(){
  const k = CORE.findIndex(a => !bindingFor(a.id));
  showKept(CORE);
  if (k < 0) return finishSetUp();
  const action = CORE[k];
  stage = action.id;
  if (stage === 'brake') stall.place(car.s + STALL_AHEAD);
  asking = ask(stage === 'brake' ? {...action, again: 'Again, to stop for chai.'} : action, {eyebrow: `Your controls · ${k + 1} of ${CORE.length}`, quiet: ['accel', 'steer']});
}
function finishSetUp(){
  asking = null; stage = null;
  hideAsk();
  app.entry.complete = true; saveProfile(app.profile);
  saveTrip();
  showSummary(false);
}
function changeControl(action){
  const driving = CORE.includes(action);
  resume();
  hideHud(); endVisit();
  auto = false;
  if (driving) { app.mode = 'ask'; single = true; stage = action.id; guide = newGuide(); view = 0; $('stats').classList.remove('show'); }
  asking = ask(action, {eyebrow: 'Change a control', quiet: driving && action.id !== 'accel' ? ['accel', 'steer'] : []});
}
const changeItems = () => [...ACTIONS.map(a => [`${a.word} ${a.kind === 'axis' ? axisGlyph(bindingFor(a.id)) : bindingFor(a.id) ? glyph(bindingFor(a.id)) : ''}`, () => changeControl(a)]), ['Back', () => openSubmenu(pauseItems)]];

const steerBinding = () => stage === 'steer' ? asking.binding : bindingFor('steer');
function askTick(dt){
  const done = asking?.tick(dt), steers = stage !== 'steer' && (stage !== 'accel' || single);
  const stick = stage === 'steer' && !steerBinding() ? 0 : steers || stage === 'steer' ? axisValue(steerBinding(), .12) : 0;
  const own = driverControls({stick, throttle: held('accel'), brake: held('brake')});
  if (stage === 'brake' && stall.s && stall.s - car.s < 14) stall.place(car.s + STALL_AHEAD);
  controls = guideCar(guide, stage, car, road, {own, stick, steers, stallS: stall.s}, dt);
  moveCar(dt);
  if (done && single) return startDrive({fresh: false});
  if (done && stage === 'brake') {
    asking = null; stage = 'stop'; stoppedT = 0;
    showKept(CORE); hideQuestion();
    if (stall.s - car.s < 40) stall.place(car.s + 60);
  } else if (done) askNext();
  if (stage === 'stop' && atStall(car, stall.s)) {
    if (stoppedT === 0) { toast('Chai stop'); sound.chai(); }
    if ((stoppedT += dt) > 1.8) finishSetUp();
  }
}

// The horn is offered the first time something slow is in front. The other two wait for a quiet stretch. Ignore the question and it goes away until the next drive. A button tried once is kept.
const LATER_AFTER = 25, LATER_AT_MOST = 90, LATER_GIVE_UP = 14;
function laterTick(dt){
  if (asking) {
    const {id} = asking.action, done = asking.tick(dt), givenUp = asking.idle > LATER_GIVE_UP;
    if (asking.event === 'counted' || done) ({camera: () => nextView(true), auto: () => setAuto(!auto, true), horn: honk})[id]();
    if (givenUp && asking.binding) asking.keep();
    if (done || givenUp) { offered.add(id); asking = null; laterT = 0; hideAsk(); }
    return;
  }
  const wanted = LATER.filter(a => !bindingFor(a.id) && !offered.has(a.id)), heldUp = blockedAhead(traffic.things, car);
  const action = heldUp && wanted.find(a => a.id === 'horn') || wanted.find(a => a.id !== 'horn');
  if (!action || !onRoad(car) || auto) return;
  if (action.id === 'horn') { asking = ask(action, {eyebrow: 'One more thing', quiet: ['accel', 'steer', 'brake']}); return; }
  if (car.speed < 10 || heldUp) return;
  laterT += dt;
  if (laterT > LATER_AFTER && !bendAhead() || laterT > LATER_AT_MOST) asking = ask(action, {eyebrow: 'One more thing', quiet: ['accel', 'steer', 'brake']});
}

function offRoadTick(dt){
  offT = onRoad(car) || auto || trip.stops.some(stop => inBay(stop, car)) ? 0 : offT + dt;
  if (!asking && !offRoadHelp && offT > 5) {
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
    if (!first) { playSound('arrive'); saveTrip(); }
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
    [1, 1.26, 1.5, 2].forEach((rate, i) => playSound('saved', {rate, delay: i * .14}));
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
let heldBack = 0, rumbleWait = 0, rumbleGear = 1, hardBraking = false;
function rumbleTick(dt){
  const gear = car.gearbox.gear, hard = controls.brake > HARD_BRAKE && car.speed > HARD_BRAKE_SPEED;
  rumbleWait -= dt;
  if (heldBack > .5 && rumbleWait <= 0) { rumble(90, .35, .2); rumbleWait = .12; }
  else if (hard && !hardBraking) { rumble(160, .7, .35); rumbleWait = .16; }
  else if (gear > rumbleGear) { rumble(70, .3, .1); rumbleWait = .07; }
  else if (rumbleWait <= 0) {
    const {strong, weak} = rumbleFor({load: gripLoad(car), offRoad: !onRoad(car), speed: car.speed});
    if (strong + weak > .02) { rumble(120, Math.min(1, strong * (.5 + Math.random())), weak); rumbleWait = RUMBLE_EVERY; }
  }
  hardBraking = hard; rumbleGear = gear;
}

function moveCar(dt){
  const s0 = car.s;
  traffic.tick(car, dt, {spawn: app.mode !== 'ask'});
  stepCar(car, road, controls, dt);
  heldBack = keepApart(car, traffic.things, dt);
  driven += Math.max(0, car.s - s0);
  rumbleTick(dt);
}

// A viewpoint: park in the lay-by and the engine stops, the camera drifts to the landmark, and the real place fades in as a 360 photo.
// Pressing drive goes back to the road and keeps a postcard of the last view.
const PHOTO_FROM = 1200, FADE = .65, CARD_AFTER = 2.5, RIGHT_STICK = 2, LOOK_DEAD = .15;
let visit = newVisit(), inPhoto = false, cut = null;
const fadeTo = then => { cut = {t: FADE, then}; $('fade').classList.add('show'); };
function fadeTick(dt){
  if (!cut || (cut.t -= dt) > 0) return;
  cut.then(); cut = null;
  $('fade').classList.remove('show');
}
function endVisit(){ visit = newVisit(); inPhoto = false; cut = null; $('fade').classList.remove('show'); hideCard(); }
const parked = () => visit.phase !== 'road';

function visitHint(){
  const {name, region: at, credit} = visit.stop, looking = visit.phase === 'photo';
  const look = input.info.std ? {t: 'a', i: RIGHT_STICK, s: 1} : bindingFor('steer');
  $('visit').innerHTML = `<div class="eyebrow">${at.name} · ${at.state}</div><div class="title">${name}</div>
    <div class="line">${looking ? `${axisGlyph(look)} Look around <span style="width:10px"></span>` : ''}${glyph(bindingFor('accel'))} Drive on</div>${looking ? `<div class="credit">${credit}</div>` : ''}`;
}
function lookAround(){
  if (!input.info.std) return [axisValue(bindingFor('steer'), LOOK_DEAD), 0];
  const axis = i => axisValue({t: 'a', i, s: 1}, LOOK_DEAD), further = (a, b) => Math.abs(a) > Math.abs(b) ? a : b;
  return [further(axis(RIGHT_STICK), axisValue(bindingFor('steer'), LOOK_DEAD)), further(axis(RIGHT_STICK + 1), axis(1))];
}
function keepPostcard(){
  (inPhoto ? panorama : world).render();
  const {id, name, region: at} = visit.stop;
  showCard(keepCard(postcards, world.renderer.domElement, {id, name, place: at.name}));
  offerPostcards();
  playSound('saved');
}
function stopTick(dt){
  const stayed = visit.phase === 'photo' || visit.t > CARD_AFTER;
  const event = tickVisit(visit, {stops: trip.stops, car, photoReady: panorama.ready, driving: held('accel') > .3}, dt);
  if (event === 'arrive') {
    app.mode = 'visit'; auto = false;
    asking = null; hideAsk(); hideHud(); offRoadHelp = false;
    $('stats').classList.remove('show');
    visitHint();
    playSound('arrive');
  } else if (event === 'photo') {
    panorama.face(visit.stop.face);
    fadeTo(() => { inPhoto = true; visitHint(); });
  } else if (event === 'leave') {
    app.mode = 'play';
    $('stats').classList.add('show');
    if (stayed) keepPostcard();
    if (inPhoto || cut) fadeTo(() => { inPhoto = false; lastView = -1; });
  }
}
function visitTick(dt){
  if (input.info.std && just(BTN.start)) return openPause();
  controls = {steer: 0, throttle: 0, brake: 0};
  car.speed = 0;
  moveCar(dt);
  if (inPhoto) panorama.look(...lookAround(), dt);
  stopTick(dt);
}

function playTick(dt){
  if (input.info.std && just(BTN.start)) return openPause();
  if (parked()) { app.mode = 'visit'; return; }
  stopTick(dt);
  if (parked()) return;
  laterTick(dt);
  if (tapped('auto')) setAuto(!auto);
  if (tapped('camera')) nextView();
  if (tapped('horn')) honk();
  const pads = {stick: axisValue(bindingFor('steer'), .12), throttle: held('accel'), brake: held('brake')};
  if (auto && (Math.abs(pads.stick) > .6 || pads.brake > .3)) setAuto(false);
  controls = auto ? autopilot(car, road, autoPlan(car, traffic.things)) : driverControls(pads);
  moveCar(dt);
  if (stall.s && car.s > stall.s + 100) stall.hide();
  offRoadTick(dt);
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
let camHeading = 0, beside = 1; // beside: 1 looks at the waiting car from its side, 0 follows from behind
const ease = (rate, dt) => 1 - Math.exp(-dt * rate);

function roadAhead(eyeHeight){
  const s = car.s + Math.max(car.speed, 5) * LOOK_AHEAD_SECONDS, p = road.place(s, car.lateral);
  return ahead.set(p.x, surface(s, car.lateral) + eyeHeight, p.z);
}

// Beside the car on the square, far enough along the road to fit the whole landmark, creeping closer.
function placeVisitCamera(dt){
  const {stop, t} = visit, side = car.s > stop.s ? 1 : -1, s = stop.s + side * (Math.max(27, Math.abs(car.s - stop.s) + 9) - Math.min(6, t * .35));
  const eye = road.place(s, 7.5), target = road.place(stop.s, LANDMARK_OUT), y = road.height(stop.s), rate = ease(1.1, dt);
  cam.position.lerp(look.set(eye.x, road.height(s) + 2.1, eye.z), rate);
  aim.lerp(look.set(target.x, y + 8.5, target.z), rate);
  cam.lookAt(aim);
  world.car.cockpit(false);
  lastView = view === 0 ? 0 : -1;
}

function placeCamera(dt){
  if (parked()) return placeVisitCamera(dt);
  const flat = Math.hypot(fwd.x, fwd.z), fx = fwd.x / flat, fz = fwd.z / flat, settled = lastView === view;
  beside += ((app.mode === 'connect' ? 1 : 0) - beside) * ease(1.6, dt);
  if (view === 0) {
    const h = Math.atan2(fz, fx), turn = h - camHeading;
    camHeading = settled ? camHeading + Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(4, dt) : h;
    const round = camHeading + beside * 2.1, back = CHASE_BACK - beside * 1.2;
    look.set(pos.x - Math.cos(round) * back, pos.y + CHASE_UP - beside * 1.3, pos.z - Math.sin(round) * back);
    cam.position.lerp(look, settled ? ease(10, dt) : 1);
    look.set(pos.x + fx * 6, pos.y + 1.1, pos.z + fz * 6).lerp(roadAhead(1.1), .45).lerp(pos, beside);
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
  sound.update({rpm: box.rpm, gear: box.gear, shifting: box.shifting > 0, throttle: controls.throttle,
    speed: car.speed, load: gripLoad(car), offRoad: !onRoad(car), active: app.mode === 'play' || app.mode === 'ask', cockpit: view === 1 && !parked(), parked: parked(),
    mix: trip.mix(car.s), shape: trip.shape(car.s), lateral: car.lateral, day, townDistance: townDistance(car.s), things: traffic.things, car,
    stallDistance: stall.s == null ? Infinity : Math.abs(stall.s - car.s)}, dt);
}

function draw(t){
  const dt = Math.min(.05, (t - lastT) / 1000);
  world.adaptPixelRatio(t - lastT); lastT = t;
  world.track(car.s);
  const near = trip.stops.find(stop => Math.abs(stop.s - car.s) < PHOTO_FROM);
  if (near) panorama.load(new URL(near.photo, import.meta.url).href); else panorama.unload();
  fadeTick(dt);
  $('visit').classList.toggle('show', app.mode === 'visit');
  const lampsOn = world.setDay(day);
  drawTraffic(traffic.things, lampsOn);
  stops.show(car.s, lampsOn);
  placeCar(dt);
  placeCamera(dt);
  (inPhoto ? panorama : world).render();
  listen(dt);
  if (app.mode === 'play') {
    look.copy(pos).addScaledVector(up, 2.2).project(cam);
    placePrompt((look.x + 1) / 2 * innerWidth, (1 - look.y) / 2 * innerHeight - 6);
  }
}

const pauseItems = [
  ['Resume', resume],
  ['Change a control', () => openSubmenu(changeItems())],
  ['Set up controls again', setUpAgain],
  ['Start the trip over', startOver],
  soundItem,
  ['All games', () => { location.href = '../'; }],
];
function openPostcards(){
  showCard(postcards[0], {large: true});
  openSubmenu([...postcards.map(card => [card.name, () => showCard(card, {large: true})]), ['Back', () => { hideCard(); openSubmenu(pauseItems); }]]);
}
const postcardsItem = ['Postcards', openPostcards];
const offerPostcards = () => { if (postcards.length && !pauseItems.includes(postcardsItem)) pauseItems.splice(1, 0, postcardsItem); };
offerPostcards();

boot({
  id: 'coastline',
  actions: ACTIONS,
  asks: true,
  redo: setUpAgain,
  summary: {eyebrow: 'That was it', title: 'Your controls.'},
  cta: 'Drive off',
  go: () => bindingFor('accel'),
  confirm: () => input.info.std ? {t:'b', i:0} : bindingFor('accel'),
  start: welcome => welcome ? showSummary(true) : setUp(),
  play: () => startDrive({fresh: true}),
  recap,
  pauseNote: progressStrip,
  pauseItems,
  resumed: hideCard,
  modes: {ask: askTick, visit: visitTick, play: dt => { playTick(dt); paintPad(hud.miniWrap); }},
  draw,
});

addEventListener('pagehide', saveTrip);
addEventListener('visibilitychange', () => { if (document.hidden) saveTrip(); });
if (new URLSearchParams(location.search).has('debug')) {
  window.coastline = {trip, world, sound, traffic, panorama, get visit(){ return visit; }, get car(){ return car; }, jump(s){ car.s = s; carY = null; lastView = -1; }, auto: on => setAuto(on, true), setDay(phase){ day = phase; }};
}
