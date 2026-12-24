// REGIONS lists the route in driving order, Mumbai to Kochi.
//
// Region = {
//   id, name, state,
//   welcome,                              // banner text when the car enters the region
//   km,                                   // length of game road in kilometres
//   look: {grassA, grassB, forest, soil, sand, cliff: hex colours, soilAmt, mist: 0..1},
//   shape: {curve, lift, roll, hills, coast, lagoon},   // see FLAT in road.js
//   sound: {town, birds, waterfall: 0..1},   // waves and backwater sounds come from shape
//   traffic: {every, oncomingEvery, kinds: {[vehicle]: share}, cowsEvery},   // metres, seconds, metres; vehicles in traffic.js
//   props: {[kind]: count per 200 m chunk},
//   landmarks: [{kind, km, d, scale}],   // km from the region start, d the road offset in metres (negative inland)
//   towns: [{name, km}],                 // km from the region start
//   stops: [{id, name, km, photo, face, credit}],   // optional viewpoints with a lay-by on the sea side. id names the model in stops.js,
//                                        // photo is a 360 picture, face where to look first (0..1 across the picture)
// }
export const REGIONS = [
  {id: 'mumbai', name: 'Mumbai', state: 'Maharashtra', welcome: 'Mumbai', km: 6,
    look: {grassA: '#7f8a55', grassB: '#9a9663', forest: '#55603e', soil: '#8c8273', sand: '#b8a98a', cliff: '#8a8784', soilAmt: .55, mist: .35},
    shape: {curve: 0, lift: -4, roll: .4, hills: .35, coast: .25, lagoon: 0},
    sound: {town: .9, birds: .25, waterfall: 0},
    traffic: {every: 320, oncomingEvery: 7, kinds: {rickshaw: 5, scooter: 4, bus: 2, truck: 2}, cowsEvery: 2600},
    props: {tower: 24, shop: 12, tetrapod: 28, palm: 10, tree: 10},
    landmarks: [{kind: 'tower', km: .5, d: -30, scale: 1.8}, {kind: 'tower', km: .62, d: -48, scale: 2.2}, {kind: 'lighthouse', km: 4.2, d: 22, scale: 1}],
    towns: [{name: 'Mumbai', km: 0}, {name: 'Uran', km: 2}, {name: 'Alibag', km: 4}],
    stops: [{id: 'gateway', name: 'Gateway of India', km: 1.5, photo: 'photos/gateway.jpg', face: 0, credit: 'Photo: Fuzheado, CC BY-SA 4.0, resized'}]},
  {id: 'konkan', name: 'Konkan', state: 'Maharashtra', welcome: 'The Konkan coast', km: 8,
    look: {grassA: '#6f8a45', grassB: '#93984f', forest: '#3f5a35', soil: '#9a5a40', sand: '#dcc596', cliff: '#8e5440', soilAmt: .7, mist: 0},
    shape: {curve: .25, lift: 0, roll: 1, hills: 1, coast: .8, lagoon: 0},
    sound: {town: .1, birds: .7, waterfall: 0},
    traffic: {every: 520, oncomingEvery: 12, kinds: {truck: 3, scooter: 4, bus: 2, rickshaw: 2}, cowsEvery: 1500},
    props: {palm: 44, tree: 18, house: 8, boat: 5, rock: 12},
    landmarks: [{kind: 'lighthouse', km: 5.3, d: 26, scale: 1.1}],
    towns: [{name: 'Murud', km: 1}, {name: 'Dapoli', km: 3}, {name: 'Ratnagiri', km: 5}, {name: 'Malvan', km: 7}]},
  {id: 'goa', name: 'Goa', state: 'Goa', welcome: 'Welcome to Goa', km: 6,
    look: {grassA: '#79a04a', grassB: '#a7ac56', forest: '#3f6a35', soil: '#b0623f', sand: '#efe1b8', cliff: '#a08a70', soilAmt: .3, mist: 0},
    shape: {curve: .1, lift: -2, roll: .7, hills: .7, coast: 1.6, lagoon: 0},
    sound: {town: .3, birds: .6, waterfall: 0},
    traffic: {every: 420, oncomingEvery: 10, kinds: {scooter: 7, bus: 1, truck: 1, rickshaw: 1}, cowsEvery: 1700},
    props: {palm: 34, cashew: 20, house: 8, church: 1, boat: 6},
    landmarks: [{kind: 'church', km: 1.4, d: -34, scale: 1.5}, {kind: 'church', km: 3.3, d: -26, scale: 1.3}, {kind: 'church', km: 4.9, d: -40, scale: 1.6}],
    towns: [{name: 'Pernem', km: 1}, {name: 'Panaji', km: 3}, {name: 'Margao', km: 5}]},
  {id: 'ghats', name: 'Western Ghats', state: 'Karnataka', welcome: 'Into the Western Ghats', km: 7,
    look: {grassA: '#3f7a3a', grassB: '#5c8b3e', forest: '#24462a', soil: '#6a5236', sand: '#cdb88c', cliff: '#66665a', soilAmt: .25, mist: .85},
    shape: {curve: 1, lift: 24, roll: 1.1, hills: 2.3, coast: 2.6, lagoon: 0},
    sound: {town: 0, birds: 1, waterfall: .8},
    traffic: {every: 650, oncomingEvery: 14, kinds: {truck: 6, bus: 3, scooter: 1}, cowsEvery: 2600},
    props: {pine: 60, tree: 26, rock: 16, waterfall: 1},
    landmarks: [{kind: 'waterfall', km: 2.2, d: -42, scale: 1.5}, {kind: 'waterfall', km: 4.6, d: -36, scale: 1.3}],
    towns: [{name: 'Karwar', km: 1}, {name: 'Gokarna', km: 3}, {name: 'Agumbe', km: 6}]},
  {id: 'kerala', name: 'Kerala', state: 'Kerala', welcome: 'Welcome to Kerala', km: 7,
    look: {grassA: '#5fae3f', grassB: '#8cc451', forest: '#2f6a32', soil: '#7a5a3a', sand: '#e2d1a0', cliff: '#8a7a5e', soilAmt: .15, mist: .25},
    shape: {curve: .15, lift: -8, roll: .3, hills: .12, coast: 1.1, lagoon: 1},
    sound: {town: .1, birds: .85, waterfall: 0},
    traffic: {every: 400, oncomingEvery: 9, kinds: {rickshaw: 5, bus: 3, scooter: 3, truck: 1}, cowsEvery: 2400},
    props: {palm: 70, house: 6, houseboat: 3, boat: 3},
    landmarks: [{kind: 'houseboat', km: 2.5, d: -60, scale: 1.2}, {kind: 'net', km: 6.6, d: 16, scale: 1}],
    towns: [{name: 'Kannur', km: 1}, {name: 'Kozhikode', km: 3}, {name: 'Thrissur', km: 5}, {name: 'Kochi', km: 7}]},
];

export const BLEND = 500, MILESTONE_EVERY = 1000;
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export function createTrip(rows = REGIONS){
  let start = 0;
  const regions = rows.map((r, index) => { const out = {...r, index, start, end: start + r.km * 1000}; start = out.end; return out; });
  const length = start, last = regions[regions.length - 1];
  const towns = regions.flatMap(r => r.towns.map(t => ({name: t.name, s: r.start + t.km * 1000, region: r})));
  const landmarks = regions.flatMap(r => r.landmarks.map(l => ({...l, s: r.start + l.km * 1000, region: r})));
  const stops = regions.flatMap(r => (r.stops ?? []).map(stop => ({...stop, s: r.start + stop.km * 1000, region: r})));

  const indexAt = s => { const i = regions.findIndex(r => s < r.end); return i < 0 ? last.index : i; };
  const at = s => regions[indexAt(Math.max(0, s))];

  function mix(s){
    const r = at(s), prev = regions[r.index - 1], next = regions[r.index + 1];
    if (next && s > r.end - BLEND / 2) return {a: r, b: next, t: smooth((s - r.end + BLEND / 2) / BLEND)};
    if (prev && s < r.start + BLEND / 2) return {a: prev, b: r, t: smooth((s - r.start + BLEND / 2) / BLEND)};
    return {a: r, b: r, t: 0};
  }
  function shape(s){
    const {a, b, t} = mix(s), out = {};
    for (const k in a.shape) out[k] = a.shape[k] + (b.shape[k] - a.shape[k]) * t;
    return out;
  }

  const nextTown = s => towns.find(t => t.s > s) || null;
  const lastTown = s => towns.findLast(t => t.s <= s) || null;
  function milestones(s0, s1){
    const out = [];
    for (let s = Math.ceil(Math.max(s0, 1) / MILESTONE_EVERY) * MILESTONE_EVERY; s <= s1 && s < length; s += MILESTONE_EVERY) {
      const town = nextTown(s);
      out.push({s, town: town.name, km: Math.round((town.s - s) / 1000)});
    }
    return out;
  }

  return {regions, length, towns, stops, at, mix, shape, nextTown, lastTown, milestones,
    landmarks: (s0, s1) => landmarks.filter(l => l.s >= s0 && l.s < s1),
    arrived: s => s >= length};
}
