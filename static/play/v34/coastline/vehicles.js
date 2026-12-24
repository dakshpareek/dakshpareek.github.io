import * as THREE from '../vendor/three.module.min.js';
import {part, merge} from './props.js';
import {EDGE} from './road.js';
import {sizeOf} from './traffic.js';

// Models are built along +x (forward) with +z to the right, wheels on y = 0. White parts take the paint colour.
const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const wheel = (r, w, x, z) => part(new THREE.CylinderGeometry(r, r, w, 10).rotateX(Math.PI / 2), '#1c1d22', x, r, z);
const wheels = (r, w, z, ...xs) => xs.flatMap(x => [wheel(r, w, x, -z), wheel(r, w, x, z)]);
const ball = (r, color, x, y, z) => part(new THREE.IcosahedronGeometry(r, 1), color, x, y, z);

const truck = () => merge([
  box(1.7, 1.7, 2.2, '#ffffff', 2.6, 1.75, 0), box(.1, .75, 1.9, '#53677a', 3.46, 2.05, 0), box(1.0, .6, 2.24, '#53677a', 2.75, 2.1, 0),
  box(1.9, .35, 2.3, '#f2b705', 2.6, 2.75, 0), box(.2, .4, 2.3, '#d9432f', 3.5, .85, 0),
  box(5.1, .3, 2.1, '#3b2f2c', -1, .85, 0), box(5, 1.5, 2.3, '#ff9a45', -1.05, 1.75, 0), box(5.04, .22, 2.34, '#2f7f86', -1.05, 1.3, 0), box(5.04, .22, 2.34, '#f2b705', -1.05, 2.4, 0),
  part(new THREE.CylinderGeometry(1.12, 1.12, 4.8, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, .6, 1), '#b3a071', -1.05, 2.5, 0),
  ...wheels(.52, .34, .95, 2.5, -1.7, -2.8)]);
const bus = () => merge([
  box(9.2, 1.1, 2.4, '#ffffff', 0, 1.05, 0), box(9, .85, 2.3, '#53677a', 0, 2, 0), box(9.2, .45, 2.4, '#fff6e4', 0, 2.62, 0), box(9.24, .18, 2.44, '#fff6e4', 0, 1.35, 0),
  ...[-3.6, -2.2, -.8, .6, 2, 3.4].flatMap(x => [box(.14, .9, 2.38, '#ffffff', x, 2, 0)]),
  box(3.4, .4, 1.5, '#7a5a3a', -1.6, 3, 0), box(1.2, .5, 1, '#3f6f9c', .8, 3.05, .1),
  ...wheels(.52, .3, 1, 2.9, -2.7)]);
const rickshaw = () => merge([
  box(2.3, .75, 1.25, '#43b565', -.1, .7, 0), box(.5, .9, .8, '#43b565', 1.05, .8, 0), box(1.9, .14, 1.3, '#f2c230', -.25, 1.72, 0), box(.5, .5, 1.26, '#f2c230', -1, 1.42, 0),
  box(.06, .55, 1, '#9fc0cc', .78, 1.4, 0), box(.08, .7, .08, '#26221c', .72, 1.35, -.6), box(.08, .7, .08, '#26221c', .72, 1.35, .6),
  box(.35, .6, .5, '#ffffff', .1, 1.2, 0), ball(.17, '#5b3b28', .12, 1.62, 0), wheel(.24, .14, 1.15, 0), ...wheels(.24, .14, .55, -.8)]);
const scooter = () => merge([
  box(.9, .3, .3, '#ffffff', -.35, .62, 0), box(.7, .1, .34, '#ffffff', .15, .32, 0), box(.16, .75, .42, '#ffffff', .52, .68, 0), box(.08, .06, .7, '#26221c', .48, 1.06, 0),
  box(.34, .62, .42, '#c9543f', -.22, 1.12, 0), box(.5, .16, .4, '#2d3a55', .02, .78, 0), box(.5, .1, .1, '#c9543f', .14, 1.22, -.26), box(.5, .1, .1, '#c9543f', .14, 1.22, .26),
  ball(.19, '#f0ede4', -.18, 1.62, 0), box(.3, .56, .4, '#e2a02e', -.62, 1.08, 0), ball(.16, '#33241c', -.62, 1.52, 0),
  wheel(.26, .12, .62, 0), wheel(.26, .12, -.6, 0)]);
const cow = () => merge([
  box(1.5, .72, .62, '#ffffff', 0, 1.02, 0), box(.36, .34, .4, '#ffffff', .42, 1.46, 0), box(.5, .34, .3, '#ffffff', .98, 1.36, 0), box(.2, .22, .26, '#6b5548', 1.28, 1.28, 0),
  box(.06, .3, .06, '#4a3a30', .84, 1.66, -.15), box(.06, .3, .06, '#4a3a30', .84, 1.66, .15), box(.08, .1, .56, '#d8c3ae', .8, 1.46, 0), box(.05, .7, .06, '#8b7766', -.78, .98, 0),
  ...[-.58, .55].flatMap(x => [-.2, .2].map(z => box(.15, .7, .15, '#e6dccd', x, .35, z)))]);

const lamp = (w, x, y, z, color) => box(.06, .16, w, color, x, y, z);
const pair = (w, x, y, z, color) => [lamp(w, x, y, -z, color), lamp(w, x, y, z, color)];
const HEAD = '#fff6dc', TAIL = '#ff3b30';
const LAMPS = {
  truck: () => merge([...pair(.3, 3.62, .95, .8, HEAD), ...pair(.26, -3.6, .9, .85, TAIL)]),
  bus: () => merge([...pair(.34, 4.62, .85, .85, HEAD), ...pair(.3, -4.62, .95, .95, TAIL)]),
  rickshaw: () => merge([lamp(.26, 1.32, .95, 0, HEAD), ...pair(.16, -1.27, .7, .48, TAIL)]),
  scooter: () => merge([lamp(.2, .62, .95, 0, HEAD), lamp(.2, -.82, .7, 0, TAIL)]),
};
const MODELS = {truck, bus, rickshaw, scooter, cow};
const PAINTS = {
  truck: ['#ff6a4d', '#5aa6e8', '#6cc987', '#fff0d2'], bus: ['#ff6f55', '#58aee6', '#7ccf8c'], rickshaw: ['#c8a27a', '#8aa3b8'],
  scooter: ['#e9e4da', '#c8402f', '#3a6ea5', '#6d7278'], cow: ['#f1e9dc', '#b98a5e', '#8a6a50', '#d9c7b0'],
};
const MOST_OF_A_KIND = 16;

export function createVehicles(scene, road, shadowMap){
  const lambert = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true}), lampMat = new THREE.MeshBasicMaterial({vertexColors: true});
  const signMat = new THREE.MeshBasicMaterial({map: hornSign()});
  const instanced = (geometry, material, count = MOST_OF_A_KIND) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const bodies = Object.fromEntries(Object.keys(MODELS).map(kind => [kind, instanced(MODELS[kind](), lambert)]));
  for (const mesh of Object.values(bodies)) mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  const lamps = Object.fromEntries(Object.keys(LAMPS).map(kind => [kind, instanced(LAMPS[kind](), lampMat)]));
  const signs = instanced(new THREE.PlaneGeometry(2.1, .62).rotateY(-Math.PI / 2).translate(-3.58, 1.85, 0), signMat);
  const shadows = instanced(new THREE.PlaneGeometry(2.5, 2.9).rotateX(-Math.PI / 2).translate(0, .05, 0), new THREE.MeshBasicMaterial({map: shadowMap, transparent: true, depthWrite: false, color: 0x000000}), MOST_OF_A_KIND * 2);
  const all = [...Object.values(bodies), ...Object.values(lamps), signs, shadows];

  const UP = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
  const m = new THREE.Matrix4(), long = new THREE.Matrix4(), paint = new THREE.Color(), dim = new THREE.Color(.45, .45, .45), lit = new THREE.Color(1, 1, 1);
  const add = (mesh, matrix) => mesh.setMatrixAt(mesh.count++, matrix);

  // lampsOn: 0 by day, 1 at night.
  return function draw(things, lampsOn){
    for (const mesh of all) mesh.count = 0;
    lampMat.color.copy(dim).lerp(lit, lampsOn);
    signMat.color.setScalar(.8 - .5 * lampsOn);
    for (const t of things) {
      const f = road.frame(t.s), isCow = t.kind === 'cow', p = road.place(t.s, t.lateral, f);
      const h = f.heading + (isCow ? t.dir * Math.PI / 2 : t.dir < 0 ? Math.PI : 0);
      fwd.set(Math.cos(h), isCow ? 0 : road.slope(t.s) * t.dir, Math.sin(h)).normalize();
      right.crossVectors(fwd, UP).normalize();
      if (isCow) right.y = .05 * Math.sin(t.walked * 5);
      up.crossVectors(right, fwd);
      m.makeBasis(fwd, up, right).setPosition(p.x, Math.abs(t.lateral) <= EDGE ? f.y : road.terrain(t.s, t.lateral, f), p.z);
      const body = bodies[t.kind], colours = PAINTS[t.kind];
      if (body.count === MOST_OF_A_KIND) continue;
      body.setColorAt(body.count, paint.set(colours[Math.floor(t.paint * colours.length)]));
      add(body, m);
      if (lamps[t.kind]) add(lamps[t.kind], m);
      if (t.kind === 'truck') add(signs, m);
      const size = sizeOf(t);
      add(shadows, m.multiply(long.makeScale(isCow ? .9 : size.long, 1, isCow ? .5 : size.wide)));
    }
    for (const mesh of all) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

function hornSign(){
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 152;
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 512, 152);
  g.strokeStyle = '#c8402f'; g.lineWidth = 12; g.strokeRect(8, 8, 496, 136);
  g.fillStyle = '#7a1f1f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 62px "Space Grotesk", sans-serif'; g.fillText('HORN OK', 256, 50);
  g.font = '700 50px "Space Grotesk", sans-serif'; g.fillText('PLEASE', 256, 108);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
