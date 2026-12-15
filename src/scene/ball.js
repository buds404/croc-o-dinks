import * as THREE from 'three';
import { BALL } from '../game/constants.js';
import { toon } from './toon.js';

const VISUAL_SCALE = 2.3; // a real ball is tiny on a phone screen

/** The ball's look: holes, trail, ground shadow and a landing marker. */
export function buildBallView(scene) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e9ff4a';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#b8cc24';
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    g.arc((i * 37) % 128, ((i * 23) % 56) + 4, 4, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL.RADIUS * VISUAL_SCALE, 18, 12),
    new THREE.MeshToonMaterial({ map: tex, gradientMap: toon(0xffffff).gradientMap, emissive: 0x2a3300 }),
  );
  ball.castShadow = true;
  scene.add(ball);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(BALL.RADIUS * VISUAL_SCALE * 1.1, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // Landing guide: a bold ring with a soft fill. It sits clearly above the court
  // surface (which is itself pulled forward with polygon offset), so it never hides under it.
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 32), markerMat);
  const markerFill = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
  );
  marker.add(markerFill);
  marker.rotation.x = -Math.PI / 2;
  marker.renderOrder = 3;
  markerFill.renderOrder = 3;
  marker.visible = false;
  scene.add(marker);
  let markerT = 0;

  // Trail of fading puffs.
  const N = 14;
  const trailPos = new Float32Array(N * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const tc = document.createElement('canvas');
  tc.width = tc.height = 32;
  const tg = tc.getContext('2d');
  const grad = tg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,220,0.9)');
  grad.addColorStop(1, 'rgba(255,255,220,0)');
  tg.fillStyle = grad;
  tg.fillRect(0, 0, 32, 32);
  const trail = new THREE.Points(
    trailGeo,
    new THREE.PointsMaterial({ size: 0.14, map: new THREE.CanvasTexture(tc), transparent: true, depthWrite: false, opacity: 0.6 }),
  );
  trail.frustumCulled = false;
  scene.add(trail);
  const history = [];

  // Impact puffs on bounces and hits.
  const puffs = [];
  const puffGeo = new THREE.RingGeometry(0.05, 0.1, 20);

  return {
    mesh: ball,
    sync(b, dt, fast) {
      ball.position.set(b.p.x, b.p.y, b.p.z);
      ball.rotation.x += dt * 12;
      ball.rotation.z += dt * 7;
      shadow.position.set(b.p.x, 0.01, b.p.z);
      const h = Math.max(0, b.p.y);
      shadow.scale.setScalar(1 + h * 0.4);
      shadow.material.opacity = Math.max(0.08, 0.35 - h * 0.08);
      history.unshift([b.p.x, b.p.y, b.p.z]);
      if (history.length > N) history.pop();
      for (let i = 0; i < N; i++) {
        const p = history[Math.min(i, history.length - 1)];
        trailPos.set(p, i * 3);
      }
      trailGeo.attributes.position.needsUpdate = true;
      trail.visible = fast;
    },
    clearTrail() {
      history.length = 0;
    },
    setVisible(v) {
      ball.visible = v;
      shadow.visible = v;
      trail.visible = v && trail.visible;
    },
    showMarker(x, z, color = 0xffffff) {
      if (!marker.visible) markerT = 0;
      marker.visible = true;
      marker.position.set(x, 0.04, z);
      marker.material.color.set(color);
      markerFill.material.color.set(color);
    },
    hideMarker() {
      marker.visible = false;
    },
    puff(x, y, z, color = 0xffffff, flat = true) {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(x, flat ? 0.02 : y, z);
      if (flat) m.rotation.x = -Math.PI / 2;
      scene.add(m);
      puffs.push({ m, t: 0 });
    },
    update(dt, camera) {
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.t += dt;
        const k = p.t / 0.45;
        p.m.scale.setScalar(1 + k * 4);
        p.m.material.opacity = 0.9 * (1 - k);
        if (p.m.rotation.x === 0 && camera) p.m.quaternion.copy(camera.quaternion);
        if (k >= 1) {
          scene.remove(p.m);
          p.m.material.dispose();
          puffs.splice(i, 1);
        }
      }
      if (marker.visible) {
        // Pop in, then breathe gently so it's easy to spot.
        markerT += dt;
        const pop = Math.min(1, markerT / 0.15);
        marker.scale.setScalar(pop * (1 + Math.sin(markerT * 9) * 0.08));
      }
    },
  };
}
