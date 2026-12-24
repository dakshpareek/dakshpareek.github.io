import {EDGE, PLAZA} from './road.js';

// Stopping at a viewpoint. The player only parks in the lay-by and drives off again: there is no button to learn.
//   road:  driving. Parked in the lay-by for PARKED_FOR seconds starts the visit.
//   view:  the camera drifts to the landmark, for VIEW_FOR seconds and until the photo has loaded.
//   photo: the player looks around in the real place.
// Pressing the drive button again leaves. The stop opens again once the car has moved off.
const PARKED_FOR = .7, VIEW_FOR = 5, MOVED_OFF = 3;

export const inBay = (stop, car) => Math.abs(car.s - stop.s) < PLAZA.half + PLAZA.taper && car.lateral > EDGE - .9;
export const newVisit = () => ({phase: 'road', stop: null, t: 0, armed: true, released: false});

// driving: the drive button is held. Returns 'arrive' | 'photo' | 'leave' | null.
export function tickVisit(visit, {stops, car, photoReady, driving}, dt){
  if (visit.phase === 'road') {
    if (Math.abs(car.speed) > MOVED_OFF) visit.armed = true;
    const stop = stops.find(s => inBay(s, car));
    visit.t = stop && visit.armed && !driving && Math.abs(car.speed) < .3 ? visit.t + dt : 0;
    if (visit.t < PARKED_FOR) return null;
    Object.assign(visit, {phase: 'view', stop, t: 0, released: false});
    return 'arrive';
  }
  visit.t += dt;
  if (!driving) visit.released = true;
  else if (visit.released) {
    Object.assign(visit, {phase: 'road', t: 0, armed: false});
    return 'leave';
  }
  if (visit.phase === 'view' && visit.t > VIEW_FOR && photoReady) {
    Object.assign(visit, {phase: 'photo', t: 0});
    return 'photo';
  }
  return null;
}
