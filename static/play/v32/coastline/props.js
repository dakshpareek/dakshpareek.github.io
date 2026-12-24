import * as THREE from '../vendor/three.module.min.js';

export function part(geo, color, x, y, z){
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo, rgb = new THREE.Color(color).toArray(), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({length: n * 3}, (_, i) => rgb[i % 3]), 3));
  return g;
}
export function merge(parts){
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'color']) {
    const arrays = parts.map(p => p.attributes[name].array), all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    arrays.reduce((o, a) => (all.set(a, o), o + a.length), 0);
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  out.computeVertexNormals();
  return out;
}
const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const cyl = (r0, r1, h, seg, color, x, y, z) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z);
const gable = (w, h, len, color, x, y, z) => part(new THREE.CylinderGeometry(1, 1, len, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(w / 1.732, h / 1.5, 1), color, x, y + h / 6, z);

function palm(){
  const trunk = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.CylinderGeometry(.17 - i * .02, .2 - i * .02, 1.9, 5).translate(0, .95, 0).rotateZ(-.06 * i).translate(.25 * i * i * .35, i * 1.85, 0);
    trunk.push(part(seg, i % 2 ? '#7c6348' : '#8a6e50', 0, 0, 0));
  }
  const top = [.72, 7.3, 0], fronds = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    const leaf = new THREE.ConeGeometry(.42, 3.4, 3).rotateX(Math.PI / 2).scale(1, .25, 1).translate(0, 0, 1.6).rotateX(.55).rotateY(a);
    fronds.push(part(leaf, i % 2 ? '#4f7f2e' : '#5d8f35', ...top));
  }
  return merge([...trunk, ...fronds, part(new THREE.IcosahedronGeometry(.35, 0), '#6b5a2a', top[0], top[1] - .2, top[2])]);
}
const tree = () => merge([cyl(.2, .28, 1.8, 5, '#76553a', 0, .9, 0), part(new THREE.IcosahedronGeometry(1.7, 0), '#7a8f3e', 0, 3, 0)]);
const pine = () => merge([cyl(.18, .25, 1.6, 5, '#6b4a33', 0, .8, 0),
  part(new THREE.ConeGeometry(1.5, 3.4, 6), '#2f5a3c', 0, 3, 0), part(new THREE.ConeGeometry(1.1, 2.6, 6), '#3a6b45', 0, 4.6, 0)]);
const cashew = () => merge([cyl(.22, .32, 1.2, 5, '#6a4b34', 0, .6, 0),
  part(new THREE.IcosahedronGeometry(1.5, 0).scale(1.3, .7, 1.1), '#3f6a2c', 0, 1.9, 0),
  part(new THREE.IcosahedronGeometry(1.1, 0).scale(1.2, .7, 1), '#4d7a33', .9, 2.4, .5)]);
const rock = () => merge([part(new THREE.DodecahedronGeometry(1, 0), '#9a948a', 0, .3, 0)]);

function tower(){
  const parts = [], floors = 5;
  for (let i = 0; i < floors; i++) {
    parts.push(box(8, 2.3, 7, '#e9e2d4', 0, i * 3 + 1.15, 0));
    parts.push(box(7.6, .7, 6.6, '#40474f', 0, i * 3 + 2.65, 0));
  }
  parts.push(box(8.2, .4, 7.2, '#cfc7b8', 0, floors * 3 + .2, 0), cyl(.9, .9, 1.4, 6, '#3a3d44', 2, floors * 3 + 1.1, 1.5));
  return merge(parts);
}
const shop = () => merge([box(5, 3, 4, '#efe6d6', 0, 1.5, 0), box(5.4, .15, 1.6, '#d24a3a', 0, 2.6, -2.5),
  box(4.2, 1.8, .1, '#2a2c31', 0, 1.1, -2.01), box(5.2, .6, .2, '#f2c230', 0, 3.3, -2.05)]);
function tetrapod(){
  const legs = [[0, 1, 0], [.94, -.33, 0], [-.47, -.33, .82], [-.47, -.33, -.82]].map(([x, y, z]) => {
    const g = new THREE.ConeGeometry(.42, 1.5, 4).translate(0, .75, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z)));
    return part(g, '#a6a39b', 0, .55, 0);
  });
  return merge(legs);
}
const house = () => merge([box(5, 2.8, 4, '#f1ebe0', 0, 1.4, 0), gable(5.6, 1.8, 4.8, '#b4532f', 0, 2.8, 0),
  box(1, 1.8, .1, '#4a3426', 0, .9, -2.02), box(.9, .8, .1, '#3d5a6c', -1.6, 1.6, -2.02), box(.9, .8, .1, '#3d5a6c', 1.6, 1.6, -2.02)]);
function church(){
  return merge([
    box(7, 6, 14, '#f4f2ec', 0, 3, 3), gable(7.6, 3, 14.4, '#9c4a32', 0, 6, 3),
    box(8.5, 10, 1.4, '#fbfaf6', 0, 5, -4.4), part(new THREE.ConeGeometry(4.6, 2.6, 3).rotateY(Math.PI / 6).scale(1, 1, .3), '#fbfaf6', 0, 11.3, -4.4),
    box(2.6, 14, 2.6, '#fbfaf6', 3.4, 7, -3), cyl(0, 1.9, 2.8, 4, '#9c4a32', 3.4, 15.4, -3),
    box(.25, 1.6, .25, '#e8d9a8', 0, 13.3, -4.4), box(1, .25, .25, '#e8d9a8', 0, 13.5, -4.4),
    box(2, 3.6, .1, '#5a3a28', 0, 1.8, -5.12), box(1.2, 1.2, .1, '#4a6f8f', 0, 7, -5.12)]);
}
function boat(){
  const hull = new THREE.Shape([[-3.2, .9], [-2.4, .2], [2.4, .2], [3.4, 1.1], [2.6, .8], [-2.6, .8]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(hull, {depth: 1.5, bevelEnabled: false}).translate(0, 0, -.75);
  return merge([part(g, '#f0ede4', 0, 0, 0), box(6, .2, 1.56, '#2c5d8a', 0, .65, 0), cyl(.06, .06, 3, 4, '#6d5a44', .6, 2.2, 0),
    part(new THREE.ConeGeometry(.9, 2.2, 3).scale(1, 1, .1), '#c94b36', 1.2, 2.3, 0)]);
}
function houseboat(){
  const hull = new THREE.Shape([[-8, 1.4], [-6.5, .2], [6.5, .2], [8.2, 1.6], [6.8, 1], [-6.8, 1]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(hull, {depth: 3, bevelEnabled: false}).translate(0, 0, -1.5);
  const roof = new THREE.CylinderGeometry(1.9, 1.9, 9, 8, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, .8, 1);
  return merge([part(g, '#4a301f', 0, 0, 0), part(roof, '#c9a25a', 0, 1.1, 0), box(9, .2, 3.3, '#3b2a1c', 0, 1.05, 0)]);
}
const waterfall = () => merge([box(.3, 1, 1, '#f4fbff', -.34, 0, 0), box(.22, 1, 1, '#d8ecfa', 0, 0, 0), box(.3, 1, 1, '#f4fbff', .34, 0, 0),
  box(1.6, .6, .08, '#ffffff', 0, 0, .5)]);
function lighthouse(){
  const parts = [];
  for (let i = 0; i < 5; i++) parts.push(cyl(1.5 - (i + 1) * .18, 1.5 - i * .18, 3, 8, i % 2 ? '#c8402f' : '#f3f0ea', 0, i * 3 + 1.5, 0));
  parts.push(box(4, 4, 4, '#6f6a62', 0, -1.8, 0), cyl(.9, .9, 1.3, 8, '#fff3c4', 0, 15.7, 0), cyl(0, 1.2, 1.3, 8, '#2d2f35', 0, 17, 0));
  return merge(parts);
}
function net(){
  const pole = (a, len) => part(new THREE.CylinderGeometry(.09, .12, len, 4).translate(0, len / 2, 0).rotateZ(a), '#5d4630', 0, 0, 0);
  return merge([box(3, 1, 3, '#7a6a54', 0, .5, 0), pole(-.65, 12), pole(-.85, 11).rotateY(.5), pole(.55, 6),
    part(new THREE.ConeGeometry(4.5, 2.5, 4).rotateX(Math.PI), '#3b3a36', 8.6, 6.2, 0), box(.3, .3, .3, '#9a8a6a', -3, 1.2, 0)]);
}

export const GROUND = {
  land: (y, inland) => y > 1.4 && (inland || y > 3),
  shore: y => y > 1.3,
  beach: y => y > .15 && y < 2.2,
  water: y => y < -.9,
  slope: (y, inland, roadY) => y > roadY + 12,
  dry: y => y > -.8,
};
export const KINDS = {
  palm: {build: palm, inlandChance: .7, minFromVerge: 3, maxFromVerge: 140, on: 'shore', size: [.8, 1.25]},
  tree: {build: tree, inlandChance: .85, minFromVerge: 6, maxFromVerge: 260, on: 'land', size: [.75, 1.45]},
  pine: {build: pine, inlandChance: .9, minFromVerge: 6, maxFromVerge: 260, on: 'land', size: [.8, 1.6]},
  cashew: {build: cashew, inlandChance: .85, minFromVerge: 5, maxFromVerge: 120, on: 'land', size: [.8, 1.3]},
  rock: {build: rock, inlandChance: .5, minFromVerge: 4, maxFromVerge: 60, on: 'dry', size: [.6, 2.4], flat: true},
  tower: {build: tower, inlandChance: 1, minFromVerge: 12, maxFromVerge: 160, on: 'land', size: [.8, 1.6], tall: true, tints: ['#f4efe6', '#e8d6c0', '#d9e2e6', '#efe0d0', '#e2d9ee']},
  shop: {build: shop, inlandChance: 1, minFromVerge: 5, maxFromVerge: 16, on: 'land', size: [.9, 1.1], facesRoad: true, tints: ['#ffffff', '#ffe3c2', '#d8f0ff', '#e6ffd8']},
  tetrapod: {build: tetrapod, inlandChance: 0, minFromVerge: 1.5, maxFromVerge: 9, on: 'dry', size: [.8, 1.2]},
  house: {build: house, inlandChance: .95, minFromVerge: 8, maxFromVerge: 90, on: 'land', size: [.85, 1.2], facesRoad: true, tints: ['#ffffff', '#ffd9a8', '#c9e6ff', '#ffe9a0', '#f7c6c6', '#d6f2c2']},
  church: {build: church, inlandChance: 1, minFromVerge: 18, maxFromVerge: 70, on: 'land', size: [.9, 1.1], facesRoad: true},
  boat: {build: boat, inlandChance: 0, minFromVerge: 6, maxFromVerge: 70, on: 'beach', size: [.9, 1.2], tints: ['#ffffff', '#ffd27a', '#9fd2ff', '#ff9f8a']},
  houseboat: {build: houseboat, inlandChance: 1, minFromVerge: 20, maxFromVerge: 220, on: 'water', size: [.9, 1.1]},
  waterfall: {build: waterfall, inlandChance: 1, minFromVerge: 30, maxFromVerge: 110, on: 'slope', size: [1, 1], unlit: true},
  lighthouse: {build: lighthouse, inlandChance: 0, minFromVerge: 10, maxFromVerge: 30, on: 'dry', size: [1, 1]},
  net: {build: net, inlandChance: 0, minFromVerge: 8, maxFromVerge: 30, on: 'dry', size: [1, 1]},
};
