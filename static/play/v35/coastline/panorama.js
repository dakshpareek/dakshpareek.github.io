import * as THREE from '../vendor/three.module.min.js';

// Stands the player inside a 360 photo. Directions are turns: 0 is the left edge of the photo, .5 the middle, 1 the left edge again.
const LOOK_SPEED = .16, TILT_SPEED = .9, TILT_MOST = .75, DRIFT = .006, FOV = 74;

export function createPanorama(renderer){
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, .1, 20);
  const material = new THREE.MeshBasicMaterial({toneMapped: false});
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32).scale(-1, 1, 1), material));
  let photo = null, ready = false, turn = 0, tilt = 0, touched = false, speed = 0, tiltSpeed = 0;

  return {
    get ready(){ return ready; },
    load(url){
      if (photo === url) return;
      this.unload();
      photo = url;
      new THREE.ImageBitmapLoader().setOptions({imageOrientation: 'flipY'}).load(url, bitmap => {
        if (photo !== url) return bitmap.close();
        const map = new THREE.Texture(bitmap);
        map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
        material.map = map; material.needsUpdate = true;
        renderer.initTexture(map);
        bitmap.close();
        ready = true;
      }, undefined, () => console.warn('Photo not loaded', url));
    },
    unload(){
      if (!photo) return;
      material.map?.dispose(); material.map = null; photo = null; ready = false;
    },
    face(direction){ turn = direction; tilt = .3; touched = false; speed = DRIFT; tiltSpeed = 0; },
    look(x, y, dt){
      touched ||= x !== 0 || y !== 0;
      const ease = Math.min(1, dt * 6);
      speed += ((touched ? x * LOOK_SPEED : DRIFT) - speed) * ease;
      tiltSpeed += (-y * TILT_SPEED - tiltSpeed) * ease;
      turn += speed * dt;
      tilt = Math.max(-TILT_MOST, Math.min(TILT_MOST, tilt + tiltSpeed * dt));
    },
    render(){
      const a = turn * Math.PI * 2;
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      camera.lookAt(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
      renderer.render(scene, camera);
    },
  };
}
