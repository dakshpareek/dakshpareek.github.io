import * as THREE from '../vendor/three.module.min.js';
import {CHUNK, STEP, SAMPLES, EDGE, ROAD_HALF} from './road.js';
import {KINDS, GROUND, part, merge} from './props.js';

const BEHIND = 1, AHEAD = 5, LIVE = BEHIND + AHEAD + 1, TEX_LEN = 12;

const DAY = [
  {at: 0,   top: '#5d79ad', horizon: '#f4b27c', fog: '#e7b48e', sun: '#ffd09a', sunI: 2.4, el: .2,  sky: '#ffdcb0', ground: '#55663a', hemi: 1.1, sea: '#3f7090', stars: 0,   lamps: 0,  hills: '#8a7f98'},
  {at: .22, top: '#4f68a0', horizon: '#f39a64', fog: '#e3a07c', sun: '#ffb27a', sunI: 2,   el: .07, sky: '#ffc89a', ground: '#4d5a36', hemi: 1,   sea: '#3c6684', stars: 0,   lamps: 0,  hills: '#7c6a8c'},
  {at: .34, top: '#272a5c', horizon: '#df6f6a', fog: '#9e6478', sun: '#ff8a5c', sunI: .8,  el: -.03,sky: '#c58ea2', ground: '#2c2e38', hemi: .6,  sea: '#34496e', stars: .3,  lamps: .7, hills: '#463b60'},
  {at: .46, top: '#060a1a', horizon: '#18234a', fog: '#121a33', sun: '#9fb4ff', sunI: .35, el: .6,  sky: '#5a6aa0', ground: '#0b0d14', hemi: .4,  sea: '#0b172e', stars: 1,   lamps: 1,  hills: '#0f1529'},
  {at: .74, top: '#060a1a', horizon: '#18234a', fog: '#121a33', sun: '#9fb4ff', sunI: .35, el: .6,  sky: '#5a6aa0', ground: '#0b0d14', hemi: .4,  sea: '#0b172e', stars: 1,   lamps: 1,  hills: '#0f1529'},
  {at: .86, top: '#3e5088', horizon: '#f0a2a2', fog: '#c29aaa', sun: '#ffc2a2', sunI: 1.3, el: .05, sky: '#eab9c4', ground: '#3a4436', hemi: .85, sea: '#557699', stars: .1,  lamps: .3, hills: '#6c6589'},
  {at: 1,   top: '#5d79ad', horizon: '#f4b27c', fog: '#e7b48e', sun: '#ffd09a', sunI: 2.4, el: .2,  sky: '#ffdcb0', ground: '#55663a', hemi: 1.1, sea: '#3f7090', stars: 0,   lamps: 0,  hills: '#8a7f98'},
];
const SUN_AZ = .5, MOON = new THREE.Vector3(-.4, .62, -.68).normalize();
export function dayName(phase){
  if (phase < .27 || phase >= .93) return 'Golden hour';
  if (phase < .42) return 'Dusk';
  return phase < .8 ? 'Night' : 'Dawn';
}

export function createWorld(canvas, road, trip){
  const renderer = new THREE.WebGLRenderer({canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const maxRatio = Math.min(devicePixelRatio, 2);
  let ratio = maxRatio;
  renderer.setPixelRatio(ratio);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 90, 760);
  const camera = new THREE.PerspectiveCamera(60, 1, .3, 2600);
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  scene.add(hemi, sun, sun.target);

  const sky = makeSky(), sea = makeSea(), hills = makeHills();
  scene.add(sky.mesh, sea, hills);

  const roadMat = new THREE.MeshLambertMaterial({map: roadTexture(renderer)});
  const groundMat = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
  const props = makeProps();
  const car = makeCar();
  scene.add(car.group);
  const stones = [0, 1].map(() => makeMilestone(renderer));
  stones.forEach(m => scene.add(m.mesh));

  const chunks = new Map();
  let mist = 0;
  function track(s){
    const k0 = Math.floor(s / CHUNK);
    let changed = false;
    for (const [k, c] of chunks) if (k < k0 - BEHIND || k > k0 + AHEAD) {
      scene.remove(c.road, c.ground); c.road.geometry.dispose(); c.ground.geometry.dispose();
      chunks.delete(k); changed = true;
    }
    for (let k = Math.max(0, k0 - BEHIND); k <= k0 + AHEAD; k++) if (!chunks.has(k)) {
      const c = {road: new THREE.Mesh(roadGeometry(k), roadMat), ground: new THREE.Mesh(groundGeometry(k), groundMat), props: fillChunk(k)};
      scene.add(c.road, c.ground);
      chunks.set(k, c); changed = true;
    }
    if (changed) packProps();
    placeMilestones(s);
    const {a, b, t} = trip.mix(s);
    mist = a.look.mist + (b.look.mist - a.look.mist) * t;
    hills.scale.y = .6 + .4 * trip.shape(s).hills;
  }

  function placeMilestones(s){
    const want = trip.milestones(s - 150, s + 900);
    for (const m of stones) if (!want.some(w => w.s === m.s)) { m.s = null; m.mesh.visible = false; }
    for (const w of want) {
      if (stones.some(m => m.s === w.s)) continue;
      const m = stones.find(m => m.s === null);
      if (!m) break;
      const d = -(EDGE + 1.6), f = road.frame(w.s), p = road.place(w.s, d, f);
      m.paint(w.town, w.km);
      m.mesh.position.set(p.x, road.terrain(w.s, d, f) - .05, p.z);
      m.mesh.rotation.y = Math.atan2(-Math.cos(f.heading), -Math.sin(f.heading)) - .3;
      m.mesh.visible = true; m.s = w.s;
    }
  }

  function roadGeometry(k){
    const cols = [[-EDGE, -.4], [-EDGE, 0], [EDGE, 0], [EDGE, -.4]], us = [0, 0, 1, 1];
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const s = k * CHUNK + i * STEP, f = road.frame(s);
      cols.forEach(([d, dy], j) => { pos.push(f.x + f.rx * d, f.y + dy, f.z + f.rz * d); uv.push(us[j], s / TEX_LEN); });
      if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  const ROWS = [600, 420, 300, 210, 150, 105, 75, 54, 40, 30, 22, 16, 11.5, 8, EDGE + .8];
  const DS = [...ROWS.map(d => -d), -EDGE, 0, EDGE, ...ROWS.slice().reverse()];
  const PAVING = new THREE.Color('#e6d9c2'), WET = new THREE.Color('#a8957a'), MUD = new THREE.Color('#6d5d45');
  const COLOURS = ['grassA', 'grassB', 'forest', 'soil', 'sand', 'cliff'];
  const looks = trip.regions.map(r => Object.fromEntries(COLOURS.map(key => [key, new THREE.Color(r.look[key])])));
  const P = Object.fromEntries(COLOURS.map(key => [key, new THREE.Color()]));
  function palette(s){
    const {a, b, t} = trip.mix(s);
    for (const key of COLOURS) P[key].copy(looks[a.index][key]).lerp(looks[b.index][key], t);
    P.soilAmt = a.look.soilAmt + (b.look.soilAmt - a.look.soilAmt) * t;
  }
  function groundGeometry(k){
    const pos = [], col = [], idx = [], c = new THREE.Color(), n = DS.length;
    const every = 2, cols = SAMPLES / every;
    for (let i = 0; i <= cols; i++) {
      const s = k * CHUNK + i * every * STEP, f = road.frame(s);
      palette(s);
      for (const d of DS) {
        const p = road.place(s, d, f), y = road.terrain(s, d, f);
        pos.push(p.x, y, p.z);
        const wobble = .5 + .5 * Math.sin(p.x * .05 + Math.cos(p.z * .07) * 3);
        const patch = .5 + .5 * Math.sin(p.x * .031 + Math.cos(p.z * .043) * 2.4 + 1.3);
        if (y < .8 && d < 0) c.copy(MUD);
        else if (d > 0 && y < 2.6) c.copy(y < .7 ? WET : P.sand);
        else if (d > 0 && y < f.y - 4) c.copy(P.cliff).lerp(P.grassA, wobble * .4);
        else c.copy(P.grassA).lerp(P.grassB, wobble).lerp(P.soil, P.soilAmt * smoothstep(.35, .75, patch))
          .lerp(P.forest, Math.min(1, Math.max(0, (y - f.y - 10) / 40)));
        c.lerp(PAVING, road.paved(s, d));
        col.push(c.r, c.g, c.b);
      }
      if (i) for (let j = 0; j < n - 1; j++) { const a = (i - 1) * n + j, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function makeProps(){
    const mat = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
    return Object.fromEntries(Object.entries(KINDS).map(([kind, K]) => {
      const perChunk = Math.max(...trip.regions.map(r => r.props[kind] || 0));
      const cap = Math.max(1, perChunk * LIVE + trip.landmarks(0, Infinity).filter(l => l.kind === kind).length);
      const m = new THREE.InstancedMesh(K.build(), K.unlit ? new THREE.MeshBasicMaterial({vertexColors: true}) : mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, WHITE);
      m.count = 0; m.visible = false; m.frustumCulled = false;
      scene.add(m);
      return [kind, m];
    }));
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();
  const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
  const SEARCH = new Set(['beach', 'water', 'slope']);
  function placeProp(kind, s, rand, at = null, scale = 0){
    const K = KINDS[kind], inland = at === null ? rand() < K.inlandChance : at < 0, tries = SEARCH.has(K.on) ? 5 : 1;
    let d = at, y = null;
    for (let i = 0; i < tries && y === null; i++) {
      if (i > 0 || at === null) d = (inland ? -1 : 1) * (EDGE + K.minFromVerge + rand() * (K.on === 'land' ? rand() : 1) * (K.maxFromVerge - K.minFromVerge));
      y = road.terrain(s, d);
      if (road.paved(s, d) || !GROUND[K.on](y, inland, road.height(s))) y = null;
    }
    if (y === null) return false;
    const f = road.frame(s), p = road.place(s, d, f), h = f.heading, toRoad = inland ? 1 : -1;
    const size = scale || K.size[0] + rand() * (K.size[1] - K.size[0]);
    if (K.on === 'slope') {
      const d2 = d + toRoad * 12, p2 = road.place(s, d2, f), y2 = road.terrain(s, d2, f);
      az.set(p2.x - p.x, y2 - y, p2.z - p.z);
      const len = az.length();
      az.normalize(); ax.set(Math.cos(h), 0, Math.sin(h)); ay.crossVectors(az, ax).normalize();
      if (ay.y < 0) ay.negate();
      m4.makeBasis(ax.multiplyScalar(4.5 * size), ay.multiplyScalar(.5), az.multiplyScalar(len));
      m4.setPosition((p.x + p2.x) / 2, (y + y2) / 2 + .5, (p.z + p2.z) / 2);
      return true;
    }
    let yaw = rand() * 6.28;
    if (K.facesRoad) yaw = Math.atan2(toRoad * Math.sin(h), -toRoad * Math.cos(h)) + (rand() - .5) * .3;
    else if (K.on === 'beach' || K.on === 'water') yaw = -h + (rand() < .5 ? 0 : Math.PI) + (rand() - .5) * .5;
    q.setFromAxisAngle(UP, yaw);
    sc.set(size, size * (K.flat ? .6 : K.tall ? .7 + rand() * 1.1 : .9 + rand() * .2), size);
    m4.compose(v.set(p.x, K.on === 'water' ? -.25 : y - .1, p.z), q, sc);
    return true;
  }
  function fillChunk(k){
    let r = (k * 2654435761 ^ road.seed * 97) >>> 0;
    const rand = () => (r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296;
    const s0 = k * CHUNK, s1 = s0 + CHUNK, out = {};
    const near = [...new Set([trip.mix(s0).a, trip.mix(s0).b, trip.mix(s1).a, trip.mix(s1).b])];
    const add = (kind, K) => {
      const l = out[kind] ||= {m: [], c: []};
      m4.toArray(l.m, l.m.length);
      const tints = K.tints;
      (tints ? tint.set(tints[Math.floor(rand() * tints.length)]) : tint.setHSL(0, 0, .82 + rand() * .3)).toArray(l.c, l.c.length);
    };
    for (const [kind, K] of Object.entries(KINDS)) {
      const n = Math.max(...near.map(reg => reg.props[kind] || 0));
      for (let i = 0; i < n; i++) {
        const s = s0 + rand() * CHUNK, {a, b, t} = trip.mix(s);
        if (rand() * n >= (a.props[kind] || 0) + ((b.props[kind] || 0) - (a.props[kind] || 0)) * t) continue;
        if (placeProp(kind, s, rand)) add(kind, K);
      }
    }
    for (const l of trip.landmarks(s0, s1)) if (placeProp(l.kind, l.s, rand, l.d, l.scale)) add(l.kind, KINDS[l.kind]);
    return out;
  }
  function packProps(){
    for (const [kind, mesh] of Object.entries(props)) {
      let n = 0;
      for (const c of chunks.values()) {
        const l = c.props[kind];
        if (!l) continue;
        mesh.instanceMatrix.array.set(l.m, n * 16); mesh.instanceColor.array.set(l.c, n * 3);
        n += l.m.length / 16;
      }
      mesh.count = n; mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }

  function makeSky(){
    const uniforms = {top: {value: new THREE.Color()}, horizon: {value: new THREE.Color()}, sunDir: {value: new THREE.Vector3()},
      sunColor: {value: new THREE.Color()}, moonDir: {value: MOON}, stars: {value: 0}};
    const mat = new THREE.ShaderMaterial({uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform vec3 top, horizon, sunDir, sunColor, moonDir; uniform float stars; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.);
          vec3 c = mix(horizon, top, pow(h, .55));
          float sd = max(dot(d, sunDir), 0.);
          c += sunColor * (pow(sd, 900.) * 3. + pow(sd, 12.) * .35) * smoothstep(-.12, .02, sunDir.y);
          float md = max(dot(d, moonDir), 0.);
          c += vec3(.85, .9, 1.) * smoothstep(.9994, .9997, md) * stars;
          vec3 cell = floor(d * 260.);
          float st = step(.9975, hash(cell)) * smoothstep(.45, .0, length(fract(d * 260.) - .5));
          c += vec3(st) * stars * smoothstep(.02, .25, d.y);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 12), mat);
    mesh.frustumCulled = false; mesh.renderOrder = -1;
    return {mesh, uniforms};
  }
  function makeSea(){
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), new THREE.MeshPhongMaterial({shininess: 70, specular: 0x55606a}));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  function makeHills(){
    const pos = [], n = 72, R = 1500;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (i / n - .5) * 3.6;
      const peak = 90 + 120 * Math.abs(Math.sin(i * 1.7)) * Math.abs(Math.cos(i * .53)) + 40 * Math.sin(i * .31);
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      pos.push(x, -30, z, x * .97, peak, z * .97);
    }
    const idx = [];
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({fog: false, side: THREE.DoubleSide}));
    m.frustumCulled = false;
    return m;
  }

  const a = {}, b = {}, mix = {}, col = new THREE.Color();
  function setDay(phase){
    const i = DAY.findIndex(k => k.at > phase), A = DAY[i - 1], B = DAY[i], t = (phase - A.at) / (B.at - A.at);
    const u = t * t * (3 - 2 * t);
    for (const key in A) {
      if (typeof A[key] === 'number') mix[key] = A[key] + (B[key] - A[key]) * u;
      else mix[key] = (a[key] ||= new THREE.Color()).set(A[key]).lerp((b[key] ||= new THREE.Color()).set(B[key]), u);
    }
    sky.uniforms.top.value.copy(mix.top); sky.uniforms.horizon.value.copy(mix.horizon).lerp(mix.fog, mist * .6);
    const sunDir = sky.uniforms.sunDir.value.set(Math.cos(SUN_AZ) * Math.cos(mix.el), Math.sin(mix.el), Math.sin(SUN_AZ) * Math.cos(mix.el));
    sky.uniforms.sunColor.value.copy(mix.sun).multiplyScalar(1 - mix.stars);
    sky.uniforms.stars.value = mix.stars;
    scene.fog.color.copy(mix.fog).lerp(mix.sky, mist * .45 * (1 - mix.stars * .8));
    scene.fog.near = 90 - 60 * mist; scene.fog.far = 760 - 400 * mist;
    sea.material.color.copy(mix.sea);
    hills.material.color.copy(mix.hills).lerp(col.copy(mix.fog), .45);
    hemi.color.copy(mix.sky); hemi.groundColor.copy(mix.ground); hemi.intensity = mix.hemi;
    sun.color.copy(mix.sun); sun.intensity = mix.sunI;
    sun.position.copy(sunDir).lerp(MOON, mix.stars).multiplyScalar(500);
    car.lamps(mix.lamps);
    return mix.lamps;
  }

  function resize(){
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  let avg = 16.7, cool = 0;
  function adaptPixelRatio(frameMs){
    avg += (frameMs - avg) * .05;
    if ((cool -= frameMs) > 0) return;
    const next = avg > 21 ? Math.max(1, ratio - .25) : avg < 14 ? Math.min(maxRatio, ratio + .25) : ratio;
    if (next !== ratio) { ratio = next; renderer.setPixelRatio(ratio); resize(); cool = 3000; }
  }

  function render(){
    const p = camera.position;
    sky.mesh.position.copy(p); hills.position.set(p.x, 0, p.z); sea.position.set(p.x, 0, p.z);
    sun.target.position.copy(car.group.position); sun.position.add(car.group.position);
    renderer.render(scene, camera);
    sun.position.sub(car.group.position);
  }

  return {scene, camera, car, renderer, track, setDay, render, adaptPixelRatio};
}

const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const AXLE = .36, WHEEL_R = .36, WHEELS = [[1.3, -.82], [1.3, .82], [-1.3, -.82], [-1.3, .82]];
// Built along +x with +z to its right: main.js orients it with makeBasis(forward, up, right).
function makeCar(){
  const body = merge([
    part(profile([[-2.05, .3], [2.02, .3], [2.1, .6], [1.9, .8], [.95, .88], [-1.85, .88], [-2.1, .72]], 1.8), '#d8644c', 0, -AXLE, 0),
    part(profile([[1, .86], [.28, 1.32], [-1.2, 1.34], [-1.82, .86]], 1.58), '#27313d', 0, -AXLE, 0),
    part(new THREE.BoxGeometry(1.45, .07, 1.62), '#efe4cf', -.45, 1.36 - AXLE, 0),
    part(new THREE.BoxGeometry(4.12, .14, 1.84), '#3b2f2c', 0, .34 - AXLE, 0),
  ]);
  const group = new THREE.Group(), chassis = new THREE.Group();
  chassis.position.y = AXLE;
  group.add(chassis);
  chassis.add(new THREE.Mesh(body, new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})));
  const lampMat = new THREE.MeshBasicMaterial({vertexColors: true});
  chassis.add(new THREE.Mesh(merge([
    part(new THREE.BoxGeometry(.06, .12, .38), '#fff6dc', 2.08, .48 - AXLE, -.6), part(new THREE.BoxGeometry(.06, .12, .38), '#fff6dc', 2.08, .48 - AXLE, .6),
    part(new THREE.BoxGeometry(.06, .14, .42), '#ff3b30', -2.06, .76 - AXLE, -.6), part(new THREE.BoxGeometry(.06, .14, .42), '#ff3b30', -2.06, .76 - AXLE, .6),
  ]), lampMat));
  const wheels = new THREE.InstancedMesh(merge([part(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, .28, 10).rotateX(Math.PI / 2), '#1c1d22', 0, 0, 0)]),
    new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true}), WHEELS.length);
  wheels.frustumCulled = false;
  group.add(wheels);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.6), new THREE.MeshBasicMaterial({map: blobTexture(), transparent: true, depthWrite: false, color: 0x000000}));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .05;
  group.add(shadow);
  const beam = new THREE.SpotLight(0xfff1d6, 0, 120, .42, .55, 1.1);
  beam.position.set(2, .6 - AXLE, 0); beam.target.position.set(30, -1.5 - AXLE, 0);
  chassis.add(beam, beam.target);
  const dim = new THREE.Color(.45, .45, .45), turn = new THREE.Quaternion(), spinQ = new THREE.Quaternion(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  function pose(noseUp, leanRight, wheelRight, metresRolled){
    chassis.rotation.set(leanRight, 0, noseUp);
    spinQ.setFromAxisAngle(Z, -metresRolled / WHEEL_R);
    WHEELS.forEach(([x, z], i) => {
      turn.setFromAxisAngle(Y, x > 0 ? -wheelRight : 0).multiply(spinQ);
      wheels.setMatrixAt(i, m.compose(at.set(x, AXLE, z), turn, one));
    });
    wheels.instanceMatrix.needsUpdate = true;
  }
  pose(0, 0, 0, 0);
  const {inside, eye, show} = makeCockpit();
  chassis.add(inside);
  return {group, chassis, pose, eye, cockpit: show, lamps(on){
    beam.intensity = on * 900;
    lampMat.color.copy(dim).lerp(WHITE, on);
  }};
}
const DRIVER = .36, SPEEDO_TOP = 160, NEEDLE_SWEEP = 4.2, WHEEL_LOCK = 2.4;
function makeCockpit(){
  const y = h => h - AXLE, inside = new THREE.Group(), lambert = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
  const lit = new THREE.MeshBasicMaterial({vertexColors: true});
  const pillar = z => {
    const dx = .28 - .97, dy = 1.32 - .88, len = Math.hypot(dx, dy);
    return part(new THREE.BoxGeometry(len, .07, .07).rotateZ(Math.atan2(dy, dx)), '#2f2a27', (.97 + .28) / 2, y((.88 + 1.32) / 2), z);
  };
  inside.add(new THREE.Mesh(merge([
    part(new THREE.BoxGeometry(.5, .14, 1.62), '#2b2724', .66, y(.83), 0),
    part(new THREE.BoxGeometry(2.5, .02, 1.84), '#24201d', -.65, y(.895), 0),
    part(new THREE.BoxGeometry(.08, .13, .15), '#1f1c1a', .5, y(.99), DRIVER),
    pillar(-.78), pillar(.78),
  ]), lambert));

  const wheelGeo = merge([
    part(new THREE.TorusGeometry(.17, .02, 5, 16), '#34302d', 0, 0, 0),
    part(new THREE.BoxGeometry(.02, .03, .03), '#e6dcc6', 0, .17, 0),
    part(new THREE.BoxGeometry(.28, .025, .02), '#2c2926', 0, 0, 0),
    part(new THREE.BoxGeometry(.025, .14, .02), '#2c2926', 0, -.075, 0),
    part(new THREE.BoxGeometry(.06, .06, .04), '#3a3632', 0, 0, 0),
  ]).rotateY(Math.PI / 2);
  const wheel = new THREE.Mesh(wheelGeo, lambert), wheelTilt = new THREE.Group();
  wheelTilt.position.set(.32, y(.88), DRIVER); wheelTilt.rotation.z = .44;
  wheelTilt.add(wheel); inside.add(wheelTilt);

  const ticks = Array.from({length: 9}, (_, i) => {
    const a = -NEEDLE_SWEEP / 2 + NEEDLE_SWEEP * i / 8;
    return part(new THREE.BoxGeometry(.003, .009, .002).translate(0, .04, 0).rotateZ(-a), '#26221c', 0, 0, .001);
  });
  const face = merge([part(new THREE.CircleGeometry(.05, 18), '#efe8d6', 0, 0, 0), ...ticks]).rotateY(-Math.PI / 2);
  const dial = new THREE.Group();
  dial.position.set(.455, y(.99), DRIVER);
  dial.add(new THREE.Mesh(face, lit));
  const needle = new THREE.Mesh(merge([part(new THREE.BoxGeometry(.004, .042, .003).translate(0, .018, 0), '#ff6a2a', 0, 0, 0)]).rotateY(-Math.PI / 2), lit);
  needle.position.x = -.004;
  dial.add(needle); inside.add(dial);

  inside.visible = false;
  return {inside, eye: new THREE.Vector3(-.1, y(1.2), DRIVER), show(on, steer, kmh){
    inside.visible = on;
    if (!on) return;
    wheel.rotation.x = steer * WHEEL_LOCK;
    needle.rotation.x = NEEDLE_SWEEP * (Math.min(kmh, SPEEDO_TOP) / SPEEDO_TOP - .5);
  }};
}
function labelBothFaces(geo, w, body, top){
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), nz = nrm.getZ(i), u = (x + w / 2) / w;
    if (Math.abs(nz) > .9) uv.setXY(i, nz > 0 ? u : 1 - u, y / top);
    else uv.setXY(i, .02, y > body + .01 ? .98 : .02);
  }
}
const STONE = {w: 1.2, body: 1.05, depth: .36, px: 232, scale: 1.7};
function makeMilestone(renderer){
  const {w, body, depth, px} = STONE, top = body + w / 2;
  const shape = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, body).absarc(0, body, w / 2, 0, Math.PI, false).lineTo(-w / 2, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false, curveSegments: 10}).translate(0, 0, -depth / 2);
  labelBothFaces(geo, w, body, top);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * px); canvas.height = Math.round(top * px);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({map}));
  mesh.visible = false; mesh.scale.setScalar(STONE.scale);
  function paint(town, km){
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, dome = (top - body) * px;
    g.fillStyle = '#f3efe4'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f2b705'; g.fillRect(0, 0, W, dome);
    g.fillStyle = '#26221c'; g.fillRect(0, dome - 3, W, 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 66;
    do g.font = `700 ${size -= 2}px "Space Grotesk", system-ui, sans-serif`; while (g.measureText(town).width > W * .86);
    g.fillText(town, W / 2, dome * .68);
    g.font = '700 132px "Space Grotesk", system-ui, sans-serif';
    g.fillText(String(km), W / 2, dome + (H - dome) * .48);
    map.needsUpdate = true;
  }
  return {mesh, paint, s: null};
}

function profile(points, width){
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, {depth: width, bevelEnabled: false}).translate(0, 0, -width / 2);
}
export function blobTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function roadTexture(renderer){
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), px = m => (m + EDGE) / (2 * EDGE) * W;
  g.fillStyle = '#8c8170'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#41434a'; g.fillRect(px(-ROAD_HALF), 0, px(ROAD_HALF) - px(-ROAD_HALF), H);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * W, y = Math.random() * H, onRoad = x > px(-ROAD_HALF) && x < px(ROAD_HALF);
    g.fillStyle = onRoad ? `rgba(255,255,255,${Math.random() * .06})` : `rgba(0,0,0,${Math.random() * .15})`;
    g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = '#eceae2';
  for (const side of [-1, 1]) g.fillRect(px(side * (ROAD_HALF - .3)) - 3, 0, 6, H);
  g.fillStyle = '#f2e7c4';
  g.fillRect(px(0) - 3, 0, 6, H * 3 / TEX_LEN);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
