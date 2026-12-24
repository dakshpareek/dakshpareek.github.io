import {EDGE, LANE} from './road.js';
import {CRUISE, KEEP_LEFT} from './car.js';

// Everything else on the road. Like the car, each one lives in road space:
// {kind, s, lateral, speed, dir: 1 our way | -1 oncoming, home: the lateral it returns to, aside: seconds left of giving way, ...}.
// A cow walks across the road, so its speed is sideways: {kind: 'cow', dir: the way it walks, state: 'waiting' | 'crossing' | 'done', pause, hurry}.
// long and wide are half sizes in metres along and across the road.
export const VEHICLES = {
  truck: {long: 3.6, wide: 1.15, cruise: 11, home: 2.4},
  bus: {long: 4.6, wide: 1.2, cruise: 13, home: 2.4},
  rickshaw: {long: 1.35, wide: .65, cruise: 9.5, home: 2.8},
  scooter: {long: .95, wide: .4, cruise: 11.5, home: 3.1},
};
const COW = {long: .45, wide: 1.1}, CAR = {long: 2.1, wide: .9};
export const sizeOf = thing => VEHICLES[thing.kind] ?? COW;

const SPAWN_AHEAD = 560, FIRST_AHEAD = 160, FORGET_AHEAD = 760, FORGET_BEHIND = 160, JUMP = 200, MOST = 14;
const ACCEL = 1.6, BRAKE = 7, FOLLOW_BRAKE = 3, FOLLOW_GAP = 4, SIDE_ROOM = .3;
const HORN_REACH = 45, ASIDE_SECONDS = 6, ASIDE_BY = 1.3, ASIDE_SLOW = .65, DODGE_FROM = 80, DODGE_ROOM = .5;
const COW_SEES = 110, COW_WALK = 1, COW_HURRY = 2.4, COW_EDGE = EDGE + 1.6, STRAIGHT = 1 / 250;
const CUSHION_BRAKE = 8, CUSHION_MOST = 25, CUSHION_GAP = .7, SLIDE = 3;
const COW_ROOM = .5; // Less than CUSHION_GAP, so a cow can always cross in front of a car that stopped for it.

const sidesOverlap = (a, aWide, b, bWide, room = 0) => Math.abs(a - b) < aWide + bWide + room;
const gapBetween = (a, aLong, b, bLong) => Math.abs(a - b) - aLong - bLong;
const stoppingSpeed = (gap, brake) => Math.sqrt(2 * brake * Math.max(0, gap));
const toward = (from, to, most) => from + Math.max(-most, Math.min(most, to - from));

export function createTraffic(trip, road, random = Math.random){
  const things = [];
  let nextVehicle = null, nextCows = null, oncomingIn = 0, lastS = null;

  const plan = s => trip.at(s).traffic, spread = x => x * (.6 + .8 * random());
  function pickKind(kinds){
    let left = random() * Object.values(kinds).reduce((a, b) => a + b);
    return Object.keys(kinds).find(kind => (left -= kinds[kind]) <= 0) ?? Object.keys(kinds)[0];
  }
  const free = (s, long) => things.every(t => t.kind === 'cow' || gapBetween(s, long, t.s, sizeOf(t).long) > 12);
  function addVehicle(s, dir){
    const kind = pickKind(plan(s).kinds), V = VEHICLES[kind];
    if (things.length >= MOST || !free(s, V.long)) return;
    const cruise = V.cruise * (.9 + .2 * random()) * (dir < 0 ? 1.2 : 1), home = -dir * V.home;
    things.push({kind, s, lateral: home, speed: cruise, dir, cruise, home, aside: 0, paint: random()});
  }
  function addCows(s){
    const dir = random() < .5 ? 1 : -1, count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) things.push({kind: 'cow', s: s + i * 2.6 + random(), lateral: -dir * (COW_EDGE + i * 1.4 + random() * .6), speed: 0, dir,
      state: 'waiting', pauseAt: (random() - .5) * 4, pause: 1 + random() * 2, hurry: 0, walked: 0, paint: random()});
  }
  function clear(){ things.length = 0; nextVehicle = nextCows = lastS = null; }

  function populate(car, dt){
    if (lastS === null || Math.abs(car.s - lastS) > JUMP) {
      clear();
      nextVehicle = car.s + FIRST_AHEAD; nextCows = car.s + spread(plan(car.s).cowsEvery) * .6; oncomingIn = 3;
    }
    lastS = car.s;
    while (nextVehicle < car.s + SPAWN_AHEAD) { addVehicle(nextVehicle, 1); nextVehicle += spread(plan(nextVehicle).every); }
    if (nextCows < car.s + SPAWN_AHEAD) {
      if ([-90, -60, -30, 0].some(d => Math.abs(road.curvature(nextCows + d)) > STRAIGHT)) nextCows += 40;
      else { addCows(nextCows); nextCows += spread(plan(nextCows).cowsEvery); }
    }
    if ((oncomingIn -= dt) < 0) { addVehicle(car.s + SPAWN_AHEAD, -1); oncomingIn = spread(plan(car.s).oncomingEvery); }
  }

  function driveVehicle(v, car, dt){
    const V = VEHICLES[v.kind], left = Math.sign(v.home);
    let side = v.home, cruise = v.cruise;
    if (v.aside > 0) { v.aside -= dt; side += left * ASIDE_BY; cruise *= ASIDE_SLOW; }
    const carGap = (car.s - v.s) * v.dir - V.long - CAR.long;
    if (v.dir < 0 && carGap > -2 * (V.long + CAR.long) && carGap < DODGE_FROM && sidesOverlap(v.home, V.wide, car.lateral, CAR.wide, DODGE_ROOM)) {
      const room = V.wide + CAR.wide + DODGE_ROOM, outside = car.lateral + room;
      side = outside + V.wide < EDGE + .8 ? outside : car.lateral - room;
      cruise *= .6;
    }
    v.lateral = toward(v.lateral, side, 1.6 * dt);

    let want = cruise;
    const mind = (s, lateral, size, speed) => {
      const gap = (s - v.s) * v.dir - V.long - size.long;
      if ((s - v.s) * v.dir > 0 && gap < 60 && sidesOverlap(v.lateral, V.wide, lateral, size.wide, SIDE_ROOM)) want = Math.min(want, Math.max(0, speed) + stoppingSpeed(gap - FOLLOW_GAP, FOLLOW_BRAKE));
    };
    mind(car.s, car.lateral, CAR, car.speed * v.dir);
    for (const o of things) if (o !== v) mind(o.s, o.lateral, sizeOf(o), o.kind === 'cow' ? 0 : o.speed * o.dir * v.dir);
    v.speed = Math.max(0, v.speed + Math.max(-BRAKE * dt, Math.min(ACCEL * dt, want - v.speed)));
    v.s += v.dir * v.speed * dt;
  }

  function walkCow(c, car, dt){
    if (c.state === 'waiting' && Math.abs(c.s - car.s) < COW_SEES) c.state = 'crossing';
    c.speed = 0;
    if (c.state !== 'crossing') return;
    c.hurry = Math.max(0, c.hurry - dt);
    const inFront = (s, lateral, size) => Math.abs(s - c.s) < size.long + COW.long + COW_ROOM && (lateral - c.lateral) * c.dir > 0 && Math.abs(lateral - c.lateral) < size.wide + COW.wide + 1;
    const blocker = inFront(car.s, car.lateral, CAR) ? car : things.find(o => o !== c && o.kind !== 'cow' && inFront(o.s, o.lateral, sizeOf(o)));
    if (blocker) {
      if (Math.abs(blocker.speed) < 1) { c.speed = COW_WALK; c.s += (Math.sign(c.s - blocker.s) || 1) * COW_WALK * dt; }
      return;
    }
    if (c.pause > 0 && !c.hurry && (c.lateral - c.pauseAt) * c.dir > 0) { c.pause -= dt; return; }
    c.speed = c.hurry ? COW_HURRY : COW_WALK;
    c.lateral += c.dir * c.speed * dt; c.walked += c.speed * dt;
    if (c.lateral * c.dir > COW_EDGE) c.state = 'done';
  }

  function tick(car, dt, {spawn = true} = {}){
    if (spawn) populate(car, dt);
    for (const t of things) t.kind === 'cow' ? walkCow(t, car, dt) : driveVehicle(t, car, dt);
    for (let i = things.length - 1; i >= 0; i--) {
      const ahead = things[i].s - car.s;
      if (ahead > FORGET_AHEAD || ahead < -FORGET_BEHIND || things[i].s < 5) things.splice(i, 1);
    }
  }

  // The vehicle in front gives way and the cows hurry. Returns the vehicle that heard it, or null.
  function honk(car){
    let nearest = null;
    for (const t of things) {
      const ahead = t.s - car.s;
      if (ahead < 0 || ahead > HORN_REACH) continue;
      if (t.kind === 'cow') t.hurry = 5;
      else if (t.dir > 0 && (!nearest || t.s < nearest.s)) nearest = t;
    }
    if (nearest) nearest.aside = ASIDE_SECONDS;
    return nearest;
  }

  return {things, tick, honk, clear};
}

const inTheWay = (t, car, reach) => t.s > car.s && gapBetween(t.s, sizeOf(t).long, car.s, CAR.long) < reach;
export const blockedAhead = (things, car, reach = 45) => things.find(t => (t.kind === 'cow' ? t.state === 'crossing' : t.dir > 0) && inTheWay(t, car, reach)
  && sidesOverlap(t.lateral, sizeOf(t).wide, KEEP_LEFT, CAR.wide)) ?? null;

// Nothing on the road can be hit. The car slows down for what is in front of it and slides off what is beside it.
// Returns how hard it had to help, 0..1.
export function keepApart(car, things, dt){
  let help = 0;
  for (const t of things) {
    const size = sizeOf(t), ahead = Math.sign(t.s - car.s) || 1;
    if (!sidesOverlap(t.lateral, size.wide, car.lateral, CAR.wide, .1)) continue;
    const gap = gapBetween(t.s, size.long, car.s, CAR.long), along = t.kind === 'cow' ? 0 : t.speed * t.dir;
    if (gap > -.8) {
      const closing = car.speed * ahead, most = Math.max(0, along * ahead) + stoppingSpeed(gap - CUSHION_GAP, CUSHION_BRAKE);
      if (closing > most) {
        const slower = gap < CUSHION_GAP ? most : Math.max(most, closing - CUSHION_MOST * dt);
        help = Math.max(help, Math.min(1, (closing - slower) / dt / CUSHION_BRAKE));
        car.speed = slower * ahead;
      }
      if (gap < 0) car.s -= ahead * Math.min(-gap, SLIDE * 2 * dt);
    } else {
      const away = Math.sign(car.lateral - t.lateral) || 1, over = size.wide + CAR.wide + .1 - Math.abs(car.lateral - t.lateral);
      car.lateral += away * Math.min(over, SLIDE * dt);
      if (car.yaw * away < 0) car.yaw *= .8;
      help = Math.max(help, .5);
    }
  }
  return help;
}

// Where auto-drive should be and how fast it may go: it follows, overtakes when the other lane is free, and stops for cows.
const OVERTAKE_LATERAL = LANE / 2, OVERTAKE_FROM = 40, OVERTAKE_CLEAR = 9, AUTO_GAP = 8, AUTO_BRAKE = 2.5;
export function autoPlan(car, things){
  let lateral = KEEP_LEFT, maxSpeed = CRUISE;
  const holdFor = (t, speed) => { maxSpeed = Math.min(maxSpeed, speed + stoppingSpeed(gapBetween(t.s, sizeOf(t).long, car.s, CAR.long) - AUTO_GAP, AUTO_BRAKE)); };
  const cows = things.filter(t => t.kind === 'cow' && t.state === 'crossing' && t.s > car.s - 2 && t.s < car.s + 110 && Math.abs(t.lateral) < EDGE + .6);
  for (const c of cows) holdFor(c, 0);
  const slow = things.filter(t => t.dir > 0 && t.kind !== 'cow' && t.s > car.s - sizeOf(t).long - OVERTAKE_CLEAR && gapBetween(t.s, sizeOf(t).long, car.s, CAR.long) < OVERTAKE_FROM);
  if (!slow.length) return {lateral, maxSpeed};
  const last = slow.reduce((a, b) => a.s > b.s ? a : b), speed = Math.max(...slow.map(t => t.speed));
  const seconds = (last.s - car.s + sizeOf(last).long + CAR.long + OVERTAKE_CLEAR) / Math.max(4, CRUISE - speed);
  const beside = slow.some(t => Math.abs(t.s - car.s) < sizeOf(t).long + CAR.long + 3) && car.lateral > -.5;
  const clear = !cows.length && !things.some(t => t.kind !== 'cow' && t.dir < 0 && t.s > car.s - 5 && t.s - car.s < seconds * (CRUISE + t.speed) + 25);
  if (beside || clear) return {lateral: OVERTAKE_LATERAL, maxSpeed};
  for (const t of slow) if (t.s > car.s) holdFor(t, t.speed);
  return {lateral, maxSpeed};
}
