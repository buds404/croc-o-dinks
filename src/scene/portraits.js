import * as THREE from 'three';
import { buildCharacter } from './characters.js';

/** Renders a head-and-shoulders portrait of every character once, as image URLs. */
export function makePortraits(roster, size = 256) {
  const out = {};
  let r;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return out;
  }
  r.setSize(size, size, false);
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x557755, 1.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 4, 5);
  scene.add(key);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  for (const def of roster) {
    const rig = buildCharacter(def);
    rig.root.rotation.y = -0.45;
    rig.update(0.016);
    scene.add(rig.root);
    const s = def.scale || 1;
    cam.position.set(0.9 * s, 1.45 * s, 3.4 * s);
    cam.lookAt(0.1, 1.05 * s, 0);
    r.render(scene, cam);
    out[def.id] = r.domElement.toDataURL('image/png');
    scene.remove(rig.root);
  }
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
