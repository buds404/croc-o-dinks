import * as THREE from 'three';
import { buildCharacter, disposeCharacter } from './characters.js';

/**
 * Renders a head-and-shoulders portrait of each character as an image URL.
 * Uses the game's own renderer and an offscreen target, so no second WebGL
 * context has to be created (that alone cost about half a second on phones).
 */
export function makePortraits(renderer, roster, size = 256, out = {}) {
  const target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x557755, 1.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 4, 5);
  scene.add(key);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const pixels = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearAlpha();
  const shadows = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setClearAlpha(0);
  for (const def of roster) {
    if (out[def.id]) continue;
    const rig = buildCharacter(def);
    rig.root.rotation.y = -0.45;
    rig.update(0.016);
    scene.add(rig.root);
    const s = def.scale || 1;
    cam.position.set(0.9 * s, 1.45 * s, 3.4 * s);
    cam.lookAt(0.1, 1.05 * s, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    // WebGL rows run bottom-up; images run top-down.
    for (let y = 0; y < size; y++) {
      img.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    }
    ctx.putImageData(img, 0, 0);
    out[def.id] = canvas.toDataURL('image/png');
    scene.remove(rig.root);
    disposeCharacter(rig);
  }
  renderer.setRenderTarget(prevTarget);
  renderer.setClearAlpha(prevClear);
  renderer.shadowMap.enabled = shadows;
  target.dispose();
  return out;
}
