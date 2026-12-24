import * as THREE from '../vendor/three.module.min.js';
import {part, merge} from './props.js';
import {STALL_SIDE} from './guide.js';

const FACING = .75;
export function createStall(scene, road){
  const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  const parts = [
    box(3.4, 1, 1, '#2f7f86', 0, .5, 0), box(3.6, .08, 1.2, '#e8d9b8', 0, 1.04, 0),
    box(.42, .4, .42, '#b9bec6', -.9, 1.28, 0), box(2.2, .4, .5, '#8a5a35', 0, .22, 1.9),
  ];
  for (const x of [-1.7, 1.7]) for (const z of [-1.4, .7]) parts.push(box(.09, 3.6, .09, '#5a4030', x, .8, z));
  for (let i = 0; i < 6; i++) parts.push(box(.7, .07, 2.9, i % 2 ? '#fff3dc' : '#e0523c', -1.75 + i * .7, 2.62, -.3));
  for (let i = 0; i < 4; i++) parts.push(box(.13, .17, .13, '#c98645', .2 + i * .3, 1.16, .2));
  const stall = new THREE.Group();
  stall.add(new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .7), new THREE.MeshBasicMaterial({map: signTexture()}));
  sign.position.set(0, 3.05, .8);
  stall.add(sign);
  stall.visible = false;
  scene.add(stall);

  return {s: null, place(s){
    const p = road.place(s, STALL_SIDE);
    stall.position.set(p.x, road.terrain(s, STALL_SIDE), p.z);
    stall.rotation.y = -road.frame(s).heading - FACING;
    stall.visible = true;
    this.s = s;
  }, hide(){ stall.visible = false; this.s = null; }};
}

function signTexture(){
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 128;
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#7a1f1f'; g.font = '700 92px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.fillText('CHAI', 256, 98);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
