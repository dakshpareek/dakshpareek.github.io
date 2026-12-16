import * as THREE from '../vendor/three.module.min.js';
import {CHUNK, STEP, SAMPLES, EDGE, ROAD_HALF} from './road.js';

const BEHIND = 1, AHEAD = 5, SLOTS = BEHIND + AHEAD + 2, TEX_LEN = 12;
const TREES = {pine: 70, round: 36, rock: 22};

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

export function createWorld(canvas, road){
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
  Object.values(props).forEach(m => scene.add(m));
  const car = makeCar();
  scene.add(car.group);

  const chunks = new Map(), freeSlots = [...Array(SLOTS).keys()];
  function track(s){
    const k0 = Math.floor(s / CHUNK);
    for (const [k, c] of chunks) if (k < k0 - BEHIND || k > k0 + AHEAD) {
      scene.remove(c.road, c.ground); c.road.geometry.dispose(); c.ground.geometry.dispose();
      clearSlot(c.slot); freeSlots.push(c.slot); chunks.delete(k);
    }
    for (let k = Math.max(0, k0 - BEHIND); k <= k0 + AHEAD; k++) if (!chunks.has(k)) {
      const slot = freeSlots.pop();
      const c = {slot, road: new THREE.Mesh(roadGeometry(k), roadMat), ground: new THREE.Mesh(groundGeometry(k), groundMat)};
      scene.add(c.road, c.ground);
      fillSlot(slot, k);
      chunks.set(k, c);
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
  const C = {grassA: new THREE.Color('#6f8a45'), grassB: new THREE.Color('#a3a457'), forest: new THREE.Color('#3f5a35'),
    sand: new THREE.Color('#d9c294'), wet: new THREE.Color('#a8957a'), cliff: new THREE.Color('#9b8a74')};
  function groundGeometry(k){
    const pos = [], col = [], idx = [], c = new THREE.Color(), n = DS.length;
    const every = 2, cols = SAMPLES / every;
    for (let i = 0; i <= cols; i++) {
      const s = k * CHUNK + i * every * STEP, f = road.frame(s);
      for (const d of DS) {
        const p = road.place(s, d, f), y = road.terrain(s, d, f);
        pos.push(p.x, y, p.z);
        const wobble = .5 + .5 * Math.sin(p.x * .05 + Math.cos(p.z * .07) * 3);
        if (d > 0 && y < 2.6) c.copy(y < .7 ? C.wet : C.sand);
        else if (d > 0 && y < f.y - 4) c.copy(C.cliff).lerp(C.grassA, wobble * .4);
        else c.copy(C.grassA).lerp(C.grassB, wobble).lerp(C.forest, Math.min(1, Math.max(0, (y - f.y - 10) / 40)));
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
    const pine = merge([
      part(new THREE.CylinderGeometry(.18, .25, 1.6, 5), '#6b4a33', 0, .8, 0),
      part(new THREE.ConeGeometry(1.5, 3.4, 6), '#2f5a3c', 0, 3, 0),
      part(new THREE.ConeGeometry(1.1, 2.6, 6), '#3a6b45', 0, 4.6, 0)]);
    const round = merge([
      part(new THREE.CylinderGeometry(.2, .28, 1.8, 5), '#76553a', 0, .9, 0),
      part(new THREE.IcosahedronGeometry(1.7, 0), '#7a8f3e', 0, 3, 0)]);
    const rock = merge([part(new THREE.DodecahedronGeometry(1, 0), '#9a948a', 0, .3, 0)]);
    const mat = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
    const out = {};
    for (const [name, geo] of Object.entries({pine, round, rock})) {
      const m = new THREE.InstancedMesh(geo, mat, TREES[name] * SLOTS);
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, HIDDEN); m.setColorAt(i, WHITE); }
      out[name] = m;
    }
    return out;
  }
  function fillSlot(slot, k){
    let r = (k * 2654435761 ^ road.seed * 97) >>> 0;
    const rand = () => (r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();
    for (const [name, mesh] of Object.entries(props)) {
      const n = TREES[name];
      for (let i = 0; i < n; i++) {
        const s = k * CHUNK + rand() * CHUNK, inland = name !== 'rock' ? rand() < .8 : rand() < .5;
        const d = (inland ? -1 : 1) * (EDGE + 6 + rand() * rand() * (inland ? 260 : 60));
        const y = road.terrain(s, d), p = road.place(s, d);
        const hide = y < 1.4 || (!inland && name !== 'rock' && y < 3);
        const size = name === 'rock' ? .6 + rand() * 1.8 : .75 + rand() * .7;
        q.setFromAxisAngle(UP, rand() * 6.28);
        sc.set(size, name === 'rock' ? size * .6 : size * (.9 + rand() * .4), size);
        m4.compose(v.set(p.x, y - .1, p.z), q, sc);
        mesh.setMatrixAt(slot * n + i, hide ? HIDDEN : m4);
        mesh.setColorAt(slot * n + i, tint.setHSL(0, 0, .82 + rand() * .3));
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }
  function clearSlot(slot){
    for (const [name, mesh] of Object.entries(props)) {
      for (let i = 0; i < TREES[name]; i++) mesh.setMatrixAt(slot * TREES[name] + i, HIDDEN);
      mesh.instanceMatrix.needsUpdate = true;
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
    sky.uniforms.top.value.copy(mix.top); sky.uniforms.horizon.value.copy(mix.horizon);
    const sunDir = sky.uniforms.sunDir.value.set(Math.cos(SUN_AZ) * Math.cos(mix.el), Math.sin(mix.el), Math.sin(SUN_AZ) * Math.cos(mix.el));
    sky.uniforms.sunColor.value.copy(mix.sun).multiplyScalar(1 - mix.stars);
    sky.uniforms.stars.value = mix.stars;
    scene.fog.color.copy(mix.fog);
    sea.material.color.copy(mix.sea);
    hills.material.color.copy(mix.hills).lerp(col.copy(mix.fog), .45);
    hemi.color.copy(mix.sky); hemi.groundColor.copy(mix.ground); hemi.intensity = mix.hemi;
    sun.color.copy(mix.sun); sun.intensity = mix.sunI;
    sun.position.copy(sunDir).lerp(MOON, mix.stars).multiplyScalar(500);
    car.lamps(mix.lamps);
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

  return {camera, car, track, setDay, render, adaptPixelRatio};
}

const UP = new THREE.Vector3(0, 1, 0), HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = new THREE.Color(1, 1, 1);
function part(geo, color, x, y, z){
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo, rgb = new THREE.Color(color).toArray(), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({length: n * 3}, (_, i) => rgb[i % 3]), 3));
  return g;
}
function merge(parts){
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'color']) {
    const arrays = parts.map(p => p.attributes[name].array), all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    arrays.reduce((o, a) => (all.set(a, o), o + a.length), 0);
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  out.computeVertexNormals();
  return out;
}

// Built along +x with +z to its right: main.js orients it with makeBasis(forward, up, right).
function makeCar(){
  const body = merge([
    part(profile([[-2.05, .3], [2.02, .3], [2.1, .6], [1.9, .8], [.95, .88], [-1.85, .88], [-2.1, .72]], 1.8), '#d8644c', 0, 0, 0),
    part(profile([[1, .86], [.28, 1.32], [-1.2, 1.34], [-1.82, .86]], 1.58), '#27313d', 0, 0, 0),
    part(new THREE.BoxGeometry(1.45, .07, 1.62), '#efe4cf', -.45, 1.36, 0),
    part(new THREE.BoxGeometry(4.12, .14, 1.84), '#3b2f2c', 0, .34, 0),
    ...[[1.3, -.82], [1.3, .82], [-1.3, -.82], [-1.3, .82]].map(([x, z]) => part(new THREE.CylinderGeometry(.36, .36, .28, 10).rotateX(Math.PI / 2), '#1c1d22', x, .36, z)),
  ]);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(body, new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})));
  const lampMat = new THREE.MeshBasicMaterial({vertexColors: true});
  group.add(new THREE.Mesh(merge([
    part(new THREE.BoxGeometry(.06, .12, .38), '#fff6dc', 2.08, .48, -.6), part(new THREE.BoxGeometry(.06, .12, .38), '#fff6dc', 2.08, .48, .6),
    part(new THREE.BoxGeometry(.06, .14, .42), '#ff3b30', -2.06, .76, -.6), part(new THREE.BoxGeometry(.06, .14, .42), '#ff3b30', -2.06, .76, .6),
  ]), lampMat));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.6), new THREE.MeshBasicMaterial({map: blobTexture(), transparent: true, depthWrite: false, color: 0x000000}));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .05;
  group.add(shadow);
  const beam = new THREE.SpotLight(0xfff1d6, 0, 120, .42, .55, 1.1);
  beam.position.set(2, .6, 0); beam.target.position.set(30, -1.5, 0);
  group.add(beam, beam.target);
  const dim = new THREE.Color(.45, .45, .45);
  return {group, lamps(on){
    beam.intensity = on * 900;
    lampMat.color.copy(dim).lerp(WHITE, on);
  }};
}
function profile(points, width){
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, {depth: width, bevelEnabled: false}).translate(0, 0, -width / 2);
}
function blobTexture(){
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
