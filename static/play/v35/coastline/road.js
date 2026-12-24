export const CHUNK = 200, STEP = 2, SAMPLES = CHUNK / STEP;
export const LANE = 3.5, ROAD_HALF = 3.8, SHOULDER = 1.6, EDGE = ROAD_HALF + SHOULDER;
export const BEND_FOLLOW = 60, ROAD_SINK = .25;
// A stop has a flat paved square on the sea side of the road: full size for `half` metres each way along the road, gone after `taper` more.
export const PLAZA = {half: 46, taper: 25, out: 44, drop: 10};
const TURN = [.55, .35, .5];
export const MAX_HEADING = TURN[0] + TURN[1] + TURN[2];

// The shape createRoad reads at each s. curve adds tight bends (0..1), lift raises the road in metres,
// roll scales its ups and downs, hills scales the inland rise, coast scales the beach width, lagoon (0..1) floods inland hollows.
export const FLAT = {curve: 0, lift: 0, roll: 1, hills: 1, coast: 1, lagoon: 0};

function hash(i, seed){
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(seed | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1;
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function noise1(x, seed){
  const i = Math.floor(x);
  return hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * fade(x - i);
}
function noise2(x, y, seed){
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
  const h = (a, b) => hash(a * 73856093 ^ b * 19349663, seed);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * u, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * u;
  return a + (b - a) * v;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export function createRoad(seed = 1, shape = () => FLAT, stops = []){
  const heading = s => TURN[0] * noise1(s / 700, seed + 1) + TURN[1] * noise1(s / 260, seed + 2) + TURN[2] * shape(s).curve * noise1(s / 120, seed + 9);
  const height = s => { const p = shape(s); return 14 + p.lift + p.roll * (9 * noise1(s / 520, seed + 3) + 3 * noise1(s / 180, seed + 4)); };
  const dds = (f, s) => (f(s + .05) - f(s - .05)) / .1;
  const curvature = s => dds(heading, s);
  const slope = s => dds(height, s);

  const starts = [{x: 0, z: 0}], cache = new Map();
  function chunk(k){
    if (cache.has(k)) return cache.get(k);
    while (starts.length <= k) chunk(starts.length - 1);
    const s0 = k * CHUNK, x = new Float64Array(SAMPLES + 1), z = new Float64Array(SAMPLES + 1);
    x[0] = starts[k].x; z[0] = starts[k].z;
    for (let i = 0; i < SAMPLES; i++) {
      const h = heading(s0 + (i + .5) * STEP);
      x[i + 1] = x[i] + STEP * Math.cos(h); z[i + 1] = z[i] + STEP * Math.sin(h);
    }
    if (starts.length === k + 1) starts.push({x: x[SAMPLES], z: z[SAMPLES]});
    const c = {k, s0, x, z};
    cache.set(k, c);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    return c;
  }

  function frame(s){
    const c = chunk(Math.floor(s / CHUNK));
    const i = Math.min(SAMPLES - 1, Math.floor((s - c.s0) / STEP)), si = c.s0 + i * STEP, ds = s - si;
    const hm = heading(si + ds / 2), h = heading(s), g = slope(s);
    const cos = Math.cos(h), sin = Math.sin(h), n = Math.hypot(1, g);
    const tx = cos / n, ty = g / n, tz = sin / n, rx = -sin, rz = cos;
    return {x: c.x[i] + ds * Math.cos(hm), y: height(s), z: c.z[i] + ds * Math.sin(hm),
      tx, ty, tz, rx, rz, ux: -rz * ty, uy: rz * tx - rx * tz, uz: rx * ty, heading: h};
  }

  function place(s, d, f = frame(s)){
    const bent = Math.max(-BEND_FOLLOW, Math.min(BEND_FOLLOW, d));
    return {x: f.x + f.rx * bent, z: f.z + f.rz * bent + (d - bent)};
  }

  function terrain(s, d, f = frame(s)){
    const road = f.y - ROAD_SINK;
    if (Math.abs(d) <= EDGE) return road;
    const p = place(s, d, f), look = shape(s);
    const bumps = noise2(p.x / 90, p.z / 90, seed + 6) + .5 * noise2(p.x / 31, p.z / 31, seed + 7);
    if (d > 0) {
      const natural = seawardHeight(road, d, Math.max(EDGE + 8, look.coast * (35 + 35 * (noise1(s / 400, seed + 5) + 1))), bumps), square = squareAt(s);
      return square ? lerp(natural, lerp(road, Math.min(natural, -6), smooth(PLAZA.out, PLAZA.out + PLAZA.drop, d)), square) : natural;
    }
    const land = inlandHeight(road, -d, p, bumps, look.hills);
    if (!look.lagoon) return land;
    const water = look.lagoon * smooth(-.4, -.1, noise2(p.x / 120, p.z / 120, seed + 10)) * smooth(EDGE + 10, EDGE + 26, -d);
    return lerp(land, -1.5, water);
  }
  const squareAt = s => stops.reduce((most, stop) => Math.max(most, 1 - smooth(PLAZA.half, PLAZA.half + PLAZA.taper, Math.abs(s - stop.s))), 0);
  // How much of the ground here is a stop's paved square, 0..1.
  const paved = (s, d) => d > 0 && d < PLAZA.out + PLAZA.drop / 2 ? squareAt(s) : 0;
  const inlandHeight = (road, a, p, bumps, hills) =>
    road + hills * (smooth(EDGE + 1, EDGE + 45, a) * (5 + 9 * (bumps + 1.5)) + smooth(80, 500, a) * (40 + 30 * noise2(p.x / 400, p.z / 400, seed + 8)));
  function seawardHeight(road, a, coastAt, bumps){
    const beach = smooth(EDGE + 3, coastAt, a);
    return lerp(road, 1.2, beach) + (1 - beach) * 1.5 * bumps * smooth(EDGE + 2, EDGE + 12, a) - smooth(coastAt, coastAt + 50, a) * 9;
  }

  return {seed, chunk, frame, place, terrain, paved, heading, height, curvature, slope};
}
