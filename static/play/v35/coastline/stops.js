import * as THREE from '../vendor/three.module.min.js';
import {part, merge} from './props.js';
import {EDGE} from './road.js';

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const cyl = (r0, r1, h, color, x, y, z, sides = 8) => part(new THREE.CylinderGeometry(r0, r1, h, sides), color, x, y, z);
const STONE = '#ffe2b0', TRIM = '#eec48a', SHADE = '#d9ab72';

// A wall with arched holes, `deep` metres thick, standing on y = 0.
function archedWall(width, height, deep, arches, color){
  const wall = new THREE.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, height], [-width / 2, height]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const {x, wide, spring, top} of arches) {
    const hole = new THREE.Path();
    hole.moveTo(x - wide / 2, .01).lineTo(x - wide / 2, spring);
    hole.quadraticCurveTo(x - wide / 2, top - (top - spring) * .25, x, top).quadraticCurveTo(x + wide / 2, top - (top - spring) * .25, x + wide / 2, spring);
    hole.lineTo(x + wide / 2, .01);
    wall.holes.push(hole);
  }
  return part(new THREE.ExtrudeGeometry(wall, {depth: deep, bevelEnabled: false, curveSegments: 6}), color, 0, 0, -deep / 2);
}
function turret(x, z){
  return [cyl(1.15, 1.3, 19, STONE, x, 9.5, z), cyl(1.5, 1.5, .5, TRIM, x, 15.6, z), cyl(1.55, 1.3, .6, TRIM, x, 19.2, z), cyl(.95, .95, 1.6, SHADE, x, 20.2, z), cyl(1.3, 1.3, .3, TRIM, x, 21.1, z),
    part(new THREE.SphereGeometry(1.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), STONE, x, 21.2, z), cyl(.05, .12, 1, TRIM, x, 22.6, z, 4)];
}
// The arch faces the road (-z) and the sea (+z), so you see the water through it.
function gateway(){
  const main = {x: 0, wide: 9, spring: 8, top: 13}, sides = [-8.6, 8.6].map(x => ({x, wide: 3.2, spring: 4, top: 6.4}));
  return merge([
    box(32, 4, 17, SHADE, 0, -1.6, 0), box(30, .4, 15, TRIM, 0, .6, 0),
    archedWall(25, 17, 9, [main, ...sides], STONE),
    box(26, .7, 10.4, TRIM, 0, 15.2, 0), box(26.4, .5, 10.8, SHADE, 0, 16.9, 0), box(12, 2, 9.4, STONE, 0, 18, 0), box(12.6, .4, 10, TRIM, 0, 19.1, 0),
    ...[-1, 1].flatMap(side => [box(9.6, .3, .3, TRIM, 0, 13.6, side * 4.6), box(.5, 13.4, .4, TRIM, -5.2, 6.9, side * 4.6), box(.5, 13.4, .4, TRIM, 5.2, 6.9, side * 4.6)]),
    ...[-12.4, 12.4].flatMap(x => [-4.6, 4.6].flatMap(z => turret(x, z))),
    ...[-5.6, 5.6].flatMap(x => turret(x, -4.4).slice(3)),
  ]);
}

const CLOTHES = ['#d9432f', '#f2b705', '#2f7f86', '#f4efe4', '#c9543f', '#5a4a8c', '#3f8f56', '#e88fb0'], SKIN = '#7a5236';
// at(along, d): a point on the square in the landmark's own space, along metres down the road and d metres out from its centre line.
function person(at, random){
  const [x, y, z] = at((random() - .5) * 70, 15.5 + random() * 7), tall = .85 + random() * .2, top = CLOTHES[Math.floor(random() * CLOTHES.length)], legs = random() < .4 ? top : '#33384a';
  return [box(.34, .8 * tall, .26, legs, x, y + .4 * tall, z), box(.46, .66 * tall, .3, top, x, y + 1.1 * tall, z), part(new THREE.IcosahedronGeometry(.15, 1), SKIN, x, y + 1.6 * tall, z)];
}
function balloons([x, y, z]){
  return ['#d9432f', '#f2b705', '#2f7f86', '#e88fb0', '#3f8f56'].flatMap((color, i) => {
    const dx = Math.cos(i * 1.26), dz = Math.sin(i * 1.26);
    return [part(new THREE.IcosahedronGeometry(.32, 1), color, x + dx * .5, y + 2.9 + (i % 2) * .45, z + dz * .5), box(.02, 1.6, .02, '#e8e2d4', x + dx * .25, y + 2, z + dz * .25)];
  });
}

function board(lines){
  const c = document.createElement('canvas'), g = c.getContext('2d'), map = new THREE.CanvasTexture(c);
  c.width = 768; c.height = 320;
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  function paint(){
    g.fillStyle = '#6b3a1e'; g.fillRect(0, 0, 768, 320);
    g.strokeStyle = '#fff6e4'; g.lineWidth = 10; g.strokeRect(14, 14, 740, 292);
    g.fillStyle = '#fff6e4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 88px "Space Grotesk", sans-serif'; g.fillText(lines[0], 384, 116, 690);
    g.font = '700 62px "Space Grotesk", sans-serif'; g.fillText(lines[1], 384, 224, 690);
    map.needsUpdate = true;
  }
  paint();
  document.fonts.load('700 88px "Space Grotesk"').then(paint);
  const group = new THREE.Group(), sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2), new THREE.MeshBasicMaterial({map, color: 0xcccccc}));
  sign.position.set(0, 2.9, .06);
  group.add(sign, new THREE.Mesh(merge([box(4.9, 2.1, .1, '#4a2a18', 0, 2.9, 0), box(.14, 4, .14, '#5a5148', -1.8, 1, 0), box(.14, 4, .14, '#5a5148', 1.8, 1, 0)]), lambert));
  return group;
}

const LANDMARKS = {gateway};
export const LANDMARK_OUT = 32;
const SEEN_FROM = 900, BOLLARD_OUT = 13.8, PEOPLE = 26;
const BOARDS = [{before: 420, d: -(EDGE + 3.2), turn: -.25, text: '400 m, on the right'}, {before: 52, d: 16, turn: .25, text: 'Pull in here'}];
const FLOODLIT = new THREE.Color('#ffa550').multiplyScalar(.2);
const lambert = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});

export function createStops(scene, road, stops){
  const stone = lambert.clone();
  const built = stops.map(stop => {
    const f = road.frame(stop.s), group = new THREE.Group(), p = road.place(stop.s, LANDMARK_OUT, f), y0 = road.terrain(stop.s, LANDMARK_OUT, f);
    const cos = Math.cos(f.heading), sin = Math.sin(f.heading);
    const at = (along, d) => {
      const s = stop.s + along, q = road.place(s, d), dx = q.x - p.x, dz = q.z - p.z;
      return [dx * cos + dz * sin, road.terrain(s, d) - y0, dz * cos - dx * sin];
    };
    let r = stop.s;
    const random = () => (r = Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296;
    const bollards = Array.from({length: 29}, (_, i) => at((i - 14) * 3.2, BOLLARD_OUT)).map(([x, y, z]) => cyl(.14, .18, .9, '#f4efe4', x, y + .45, z, 6));
    const crowd = Array.from({length: PEOPLE}, () => person(at, random)).flat();
    group.add(new THREE.Mesh(LANDMARKS[stop.id](), stone), new THREE.Mesh(merge([...bollards, ...crowd, ...balloons(at(-9, 17))]), lambert));
    group.position.set(p.x, y0, p.z);
    group.rotation.y = -f.heading;
    const boards = BOARDS.map(({before, d, turn, text}) => {
      const s = stop.s - before, f = road.frame(s), q = road.place(s, d, f), b = board([stop.name, text]);
      b.position.set(q.x, road.terrain(s, d, f), q.z);
      b.rotation.y = Math.atan2(-Math.cos(f.heading), -Math.sin(f.heading)) + turn;
      return b;
    });
    scene.add(group, ...boards);
    return {stop, parts: [group, ...boards]};
  });
  return {show(s, lampsOn){
    stone.emissive.copy(FLOODLIT).multiplyScalar(lampsOn);
    for (const {stop, parts} of built) for (const p of parts) p.visible = Math.abs(stop.s - s) < SEEN_FROM;
  }};
}
