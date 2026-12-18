import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, mesh, toonVertexColors } from './toon.js';

function colored(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

// The crowd is hundreds of instances, so these are deliberately low-poly:
// at stand distance the toon shading hides the facets.
function frogGeometry() {
  const parts = [];
  const body = new THREE.SphereGeometry(0.32, 11, 8);
  body.scale(1.1, 0.85, 1);
  body.translate(0, 0.28, 0);
  parts.push(colored(body, 0xffffff)); // tinted per instance
  const belly = new THREE.SphereGeometry(0.22, 8, 6);
  belly.scale(1, 0.8, 0.6);
  belly.translate(0, 0.22, 0.17);
  parts.push(colored(belly, 0xfff4c2));
  for (const sx of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.11, 8, 6);
    eye.translate(sx * 0.15, 0.55, 0.08);
    parts.push(colored(eye, 0xffffff));
    const pupil = new THREE.SphereGeometry(0.055, 6, 4);
    pupil.translate(sx * 0.15, 0.57, 0.17);
    parts.push(colored(pupil, 0x111111));
    const foot = new THREE.SphereGeometry(0.09, 6, 4);
    foot.scale(1.4, 0.4, 1.4);
    foot.translate(sx * 0.22, 0.03, 0.15);
    parts.push(colored(foot, 0x3d6b2a));
    const arm = new THREE.CapsuleGeometry(0.05, 0.22, 1, 5);
    arm.rotateZ(sx * -0.4);
    arm.translate(sx * 0.33, 0.45, 0.05);
    parts.push(colored(arm, 0x3d6b2a));
  }
  const mouth = new THREE.TorusGeometry(0.12, 0.018, 3, 8, Math.PI);
  mouth.rotateZ(Math.PI);
  mouth.translate(0, 0.38, 0.27);
  parts.push(colored(mouth, 0x5a2a2a));
  return mergeGeometries(parts);
}

function turtleGeometry() {
  const parts = [];
  const shell = new THREE.SphereGeometry(0.34, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  shell.scale(1, 0.9, 1);
  shell.translate(0, 0.16, -0.05);
  parts.push(colored(shell, 0xffffff));
  const rim = new THREE.TorusGeometry(0.33, 0.045, 4, 14);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, 0.16, -0.05);
  parts.push(colored(rim, 0xe7d08b));
  // Turtles sit upright on the bench to see over the frogs.
  const head = new THREE.SphereGeometry(0.15, 8, 6);
  head.translate(0, 0.5, 0.22);
  parts.push(colored(head, 0x9bc46a));
  const neck = new THREE.CylinderGeometry(0.08, 0.09, 0.25, 6, 1, true);
  neck.translate(0, 0.35, 0.2);
  parts.push(colored(neck, 0x9bc46a));
  for (const sx of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.035, 6, 5);
    eye.translate(sx * 0.07, 0.54, 0.35);
    parts.push(colored(eye, 0x111111));
    const flipper = new THREE.SphereGeometry(0.08, 6, 4);
    flipper.scale(1.6, 0.5, 1);
    flipper.translate(sx * 0.33, 0.25, 0.12);
    parts.push(colored(flipper, 0x9bc46a));
  }
  return mergeGeometries(parts);
}

/**
 * Bleachers full of frogs and turtles that hop when the ball is in play
 * and go wild after great rallies.
 */
export function buildCrowd(scene) {
  const benchMat = toon(0x8a5a36);
  const benchDark = toon(0x5e3b22);
  const seats = [];

  // Side stands run along the court; an end stand sits behind the far baseline.
  const stands = [
    { x: -8.4, z: 0, rot: Math.PI / 2, len: 13, rows: 3 },
    { x: 8.4, z: 0, rot: -Math.PI / 2, len: 13, rows: 3 },
    { x: 0, z: -12.6, rot: 0, len: 14, rows: 4 },
  ];
  for (const st of stands) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, st.z);
    g.rotation.y = st.rot;
    scene.add(g);
    for (let row = 0; row < st.rows; row++) {
      const y = 0.35 + row * 0.42;
      const back = -row * 0.62;
      const bench = mesh(new THREE.BoxGeometry(st.len, 0.12, 0.55), benchMat, { shadow: false });
      bench.position.set(0, y, back);
      g.add(bench);
      const riser = mesh(new THREE.BoxGeometry(st.len, y, 0.1), benchDark, { shadow: false });
      riser.position.set(0, y / 2, back + 0.26);
      g.add(riser);
      const n = Math.floor(st.len / 0.78);
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.1) continue;
        const local = new THREE.Vector3(-st.len / 2 + 0.4 + i * (st.len / n) + (Math.random() - 0.5) * 0.12, y + 0.06, back);
        const world = local.clone().applyEuler(g.rotation).add(g.position);
        seats.push({ pos: world, rot: st.rot });
      }
    }
    // Bunting on the front of the stand.
    const flagColors = [0xff7a59, 0x7a6cff, 0xffcf3f, 0x41d3c7];
    // One merged mesh per stand instead of one draw call per flag.
    const flags = [];
    for (let i = 0; i < st.len / 0.6; i++) {
      const f = colored(new THREE.ConeGeometry(0.16, 0.3, 3), flagColors[i % 4]);
      f.rotateX(Math.PI);
      f.translate(-st.len / 2 + 0.3 + i * 0.6, 0.3, 0.36);
      flags.push(f);
    }
    g.add(new THREE.Mesh(mergeGeometries(flags), toonVertexColors()));
  }

  const frogColors = [0x7cc84f, 0x5fb85a, 0x9ad65e, 0x4fa86b, 0xc7d94a, 0x6ec7a0];
  const shellColors = [0x8a6a3f, 0x6f8f3f, 0xa0784a, 0x5f7f5a];
  const frogs = seats.filter((_, i) => i % 3 !== 0);
  const turtles = seats.filter((_, i) => i % 3 === 0);
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap });

  const make = (geo, list, palette) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const c = new THREE.Color();
    list.forEach((s, i) => im.setColorAt(i, c.set(palette[i % palette.length])));
    scene.add(im);
    return im;
  };
  const frogMesh = make(frogGeometry(), frogs, frogColors);
  const turtleMesh = make(turtleGeometry(), turtles, shellColors);
  const members = [
    ...frogs.map((s, i) => ({ ...s, im: frogMesh, i, phase: Math.random() * 10, hop: 0.12 + Math.random() * 0.1, scale: 0.9 + Math.random() * 0.25 })),
    ...turtles.map((s, i) => ({ ...s, im: turtleMesh, i, phase: Math.random() * 10, hop: 0.05, scale: 0.95 + Math.random() * 0.2 })),
  ];

  let excitement = 0.1;
  let target = 0.1;
  let liveliness = 0.35; // 0 = still, 0.35 = calm, 1 = lively (from settings)
  let lookX = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sv = new THREE.Vector3();
  const pv = new THREE.Vector3();

  return {
    cheer(level = 1) {
      excitement = Math.max(excitement, level * liveliness);
    },
    setLiveliness(v) {
      liveliness = v;
    },
    setBase(level) {
      target = level;
    },
    watch(x) {
      lookX = x;
    },
    update(t, dt) {
      // Settle quickly after a cheer so the stands never distract from the rally.
      excitement += (target * liveliness - excitement) * Math.min(1, dt * 1.6);
      for (const m of members) {
        const speed = 3 + excitement * 6;
        const hop = Math.max(0, Math.sin(t * speed + m.phase)) * m.hop * (0.08 * liveliness + excitement * 1.1);
        const turn = m.rot === 0 ? Math.atan2(lookX - m.pos.x, 8) * 0.6 : 0;
        e.set(0, m.rot + turn * Math.min(1, liveliness * 2), Math.sin(t * 2 + m.phase) * 0.04 * excitement);
        q.setFromEuler(e);
        pv.set(m.pos.x, m.pos.y + hop, m.pos.z);
        sv.setScalar(m.scale);
        m4.compose(pv, q, sv);
        m.im.setMatrixAt(m.i, m4);
      }
      frogMesh.instanceMatrix.needsUpdate = true;
      turtleMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
