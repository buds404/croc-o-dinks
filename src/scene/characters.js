import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, mesh, toonVertexColors } from './toon.js';

/**
 * The roster. Stats run 1-5 and feed straight into gameplay:
 * speed = footspeed, power = drive pace, control = accuracy and touch, reach = paddle reach.
 */
export const ROSTER = [
  {
    id: 'chompy',
    name: 'Chompy',
    species: 'croc',
    team: 'Crocs',
    title: 'The All-Rounder',
    blurb: 'Smiles with every tooth and never stops hustling.',
    stats: { speed: 4, power: 3, control: 3, reach: 3 },
    skin: 0x7fae4a,
    skinDark: 0x55823a,
    belly: 0xf1e3a6,
    jersey: 0xff7a59,
    trim: 0xffffff,
    paddle: 0xffcf3f,
    accessory: 'headband',
    accent: 0xff4f6d,
  },
  {
    id: 'sal',
    name: 'Snapjaw Sal',
    species: 'croc',
    team: 'Crocs',
    title: 'The Big Hitter',
    blurb: 'Drives so hard the lily pads duck.',
    stats: { speed: 3, power: 5, control: 2, reach: 3 },
    skin: 0x9bb458,
    skinDark: 0x6c8a3a,
    belly: 0xf6eab9,
    jersey: 0xff9f1c,
    trim: 0x3a2a1a,
    paddle: 0xe8473f,
    accessory: 'shades',
    accent: 0x222222,
  },
  {
    id: 'gabby',
    name: 'Gabby',
    species: 'gator',
    team: 'Gators',
    title: 'The Dink Queen',
    blurb: 'Soft hands, sharp mind, softer dinks.',
    stats: { speed: 3, power: 2, control: 5, reach: 3 },
    skin: 0x4e7d5b,
    skinDark: 0x345a40,
    belly: 0xe9e0b8,
    jersey: 0x7a6cff,
    trim: 0xffffff,
    paddle: 0x41d3c7,
    accessory: 'visor',
    accent: 0xff8fc7,
  },
  {
    id: 'boudreaux',
    name: 'Big Boudreaux',
    species: 'gator',
    team: 'Gators',
    title: 'The Wall',
    blurb: 'Slow to start, but nothing gets past that reach.',
    stats: { speed: 2, power: 4, control: 3, reach: 5 },
    skin: 0x3f6648,
    skinDark: 0x2a4632,
    belly: 0xd9cfa3,
    jersey: 0x2f8fe0,
    trim: 0xffd23f,
    paddle: 0xf2f2f2,
    accessory: 'bucket',
    accent: 0xc9a46a,
    scale: 1.12,
  },
  {
    id: 'tatho',
    name: 'Tatho Hangol',
    species: 'croc',
    team: 'Crocs',
    title: 'The Wild Card',
    blurb: 'Nobody knows what he will do next. Including Tatho.',
    stats: { speed: 3, power: 3, control: 2, reach: 4 },
    skin: 0xa8c43c,
    skinDark: 0x7a9a2a,
    belly: 0xfff0b0,
    jersey: 0xff5fb8,
    trim: 0x5ce1ff,
    paddle: 0x9b5cff,
    accessory: 'propeller',
    accent: 0xffd23f,
    googly: true, // huge mismatched wobbly eyes, buck teeth and a tongue out
  },
];

export function getCharacter(id) {
  return ROSTER.find((c) => c.id === id) || ROSTER[0];
}

const S = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);

/** Builds a chunky, cel-shaded croc or gator holding a paddle. Faces +z. */
export function buildCharacter(def) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // everything that bobs and leans
  root.add(body);
  const isCroc = def.species === 'croc';
  const skin = toon(def.skin);
  const dark = toon(def.skinDark);
  const belly = toon(def.belly);
  const jersey = toon(def.jersey);
  const trim = toon(def.trim);
  const white = toon(0xffffff);
  const black = toon(0x111111);
  const L = 0.018;

  // Torso: a round pear with a cream belly and a team tank top.
  const torso = mesh(S(0.4), skin, { line: L });
  torso.scale.set(1, 1.2, 0.92);
  torso.position.y = 0.78;
  body.add(torso);

  // Tank top: a band of a slightly larger sphere hugging the torso, with trim at both edges.
  const band = (r, from, len, mat) => {
    const m = mesh(new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, from, len), mat);
    m.scale.copy(torso.scale);
    m.position.copy(torso.position);
    body.add(m);
    return m;
  };
  band(0.415, 0.95, 1.45, jersey);
  band(0.42, 0.9, 0.12, trim);
  band(0.42, 2.34, 0.12, trim);
  // Shirt number badge.
  const badge = mesh(new THREE.CircleGeometry(0.11, 20), trim, { shadow: false });
  badge.position.set(0, 0.74, 0.39);
  badge.rotation.x = 0.12;
  body.add(badge);
  const badgeDot = mesh(new THREE.CircleGeometry(0.06, 16), toon(def.accent), { shadow: false });
  badgeDot.position.set(0, 0.74, 0.393);
  badgeDot.rotation.x = 0.12;
  body.add(badgeDot);

  const tummy = mesh(S(0.3), belly);
  tummy.scale.set(0.9, 0.5, 0.5);
  tummy.position.set(0, 1.06, 0.2);
  body.add(tummy);

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 1.3, 0.04);
  body.add(head);
  const skull = mesh(S(0.3), skin, { line: L });
  skull.scale.set(1.05, 0.8, 1);
  head.add(skull);

  // Snout: crocs get a narrow V, gators a broad U.
  const snoutW = isCroc ? 0.17 : 0.25;
  const upper = mesh(S(1, 18, 12), skin, { line: L });
  upper.scale.set(snoutW, 0.11, 0.42);
  upper.position.set(0, 0.0, 0.4);
  head.add(upper);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.07, 0.08);
  head.add(jaw);
  const lower = mesh(S(1, 18, 12), belly, { line: L });
  lower.scale.set(snoutW * 0.92, 0.07, 0.38);
  lower.position.set(0, -0.02, 0.31);
  jaw.add(lower);
  const mouth = mesh(S(1, 12, 8), toon(0xd9506a));
  mouth.scale.set(snoutW * 0.75, 0.04, 0.25);
  mouth.position.set(0, 0.03, 0.26);
  jaw.add(mouth);

  // Nostrils.
  for (const sx of [-1, 1]) {
    const n = mesh(S(0.035, 8, 6), dark);
    n.position.set(sx * snoutW * 0.35, 0.09, 0.73);
    head.add(n);
  }

  // Teeth: little cones along the jaw line. Crocs show the famous lower fang.
  const tooth = new THREE.ConeGeometry(0.022, 0.06, 5);
  const teeth = isCroc ? 5 : 4;
  for (let i = 0; i < teeth; i++) {
    for (const sx of [-1, 1]) {
      const t = mesh(tooth, white, { shadow: false });
      const z = 0.24 + i * (0.42 / teeth);
      const taper = 1 - (z - 0.2) / 0.62;
      t.position.set(sx * snoutW * (0.88 * taper + 0.1), -0.08, z + 0.08);
      t.rotation.x = Math.PI;
      head.add(t);
    }
  }
  if (isCroc) {
    for (const sx of [-1, 1]) {
      const fang = mesh(new THREE.ConeGeometry(0.026, 0.085, 5), white, { shadow: false });
      fang.position.set(sx * snoutW * 0.62, 0.06, 0.28);
      jaw.add(fang);
    }
  }

  // Big friendly eyes on bumps. Goofy characters get huge mismatched googly eyes
  // whose pupils rattle around as they move.
  const eyes = [];
  const googly = !!def.googly;
  for (const sx of [-1, 1]) {
    const k = googly ? (sx < 0 ? 1.55 : 1.25) : 1;
    const g = new THREE.Group();
    g.position.set(sx * (googly ? 0.17 : 0.15), googly ? 0.24 : 0.2, 0.1);
    head.add(g);
    g.scale.setScalar(k);
    const bump = mesh(S(0.12), skin, { line: L / k });
    bump.scale.set(1, 0.85, 1);
    g.add(bump);
    const eye = mesh(S(0.095), white, { line: googly ? 0.01 : 0 });
    eye.position.set(sx * 0.01, 0.03, 0.06);
    g.add(eye);
    const pupil = mesh(S(googly ? 0.04 : 0.055, 12, 8), black, { shadow: false });
    const rest = new THREE.Vector3(googly ? sx * 0.025 : 0, googly ? (sx < 0 ? 0.0 : 0.06) : 0.035, googly ? 0.145 : 0.135);
    pupil.position.copy(rest);
    g.add(pupil);
    const shine = mesh(S(0.018, 8, 6), white, { shadow: false });
    shine.position.set(sx * -0.02 + 0.02, 0.06, 0.18);
    if (!googly) g.add(shine);
    const lid = mesh(S(0.1), skin);
    lid.scale.set(1.05, 0.12, 1.05);
    lid.position.set(sx * 0.01, 0.12, 0.06);
    g.add(lid);
    eyes.push({ g, lid, pupil: googly ? pupil : null, rest, wob: { x: 0, y: 0, vx: 0, vy: 0 } });
  }
  if (googly) {
    // Two big buck teeth hanging off the upper jaw, and a tongue poking out the side.
    for (const sx of [-1, 1]) {
      const t = mesh(new THREE.BoxGeometry(0.06, 0.08, 0.03), white, { line: 0.008 });
      t.position.set(sx * 0.035, -0.1, 0.8);
      t.rotation.x = -0.15;
      head.add(t);
    }
    const tongue = mesh(S(1, 12, 8), toon(0xff6f91), { line: 0.008 });
    tongue.scale.set(0.06, 0.025, 0.14);
    tongue.position.set(0.12, -0.02, 0.5);
    tongue.rotation.set(0.5, 0.6, 0.3);
    jaw.add(tongue);
  }
  // Cheeks.
  for (const sx of [-1, 1]) {
    const c = mesh(S(0.05, 10, 8), toon(0xff9a9a), { shadow: false });
    c.scale.set(1, 0.6, 0.4);
    c.position.set(sx * 0.24, -0.02, 0.2);
    head.add(c);
  }

  // Back scutes and tail.
  const scute = new THREE.ConeGeometry(0.05, 0.1, 4);
  for (let i = 0; i < 2; i++) {
    const s = mesh(scute, dark);
    s.position.set(0, 1.2 - i * 0.12, -0.3 - i * 0.03);
    s.rotation.x = -0.5;
    body.add(s);
  }
  const tail = [];
  let parent = body;
  let pos = new THREE.Vector3(0, 0.5, -0.3);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.copy(pos);
    parent.add(seg);
    const r = 0.2 * (1 - i * 0.17);
    const m = mesh(S(r, 12, 8), skin, { line: L * 0.8 });
    m.scale.set(1, 0.75, 1.5);
    m.position.z = -r * 0.9;
    seg.add(m);
    const sp = mesh(scute, dark);
    sp.scale.setScalar(1 - i * 0.12);
    sp.position.set(0, r * 0.7, -r * 0.9);
    sp.rotation.x = -0.4;
    seg.add(sp);
    tail.push(seg);
    parent = seg;
    pos = new THREE.Vector3(0, -0.04, -r * 1.7);
  }

  // Legs.
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.2, 0.42, 0);
    body.add(hip);
    const thigh = mesh(S(0.13, 12, 8), skin, { line: L });
    thigh.scale.set(1, 1.5, 1);
    thigh.position.y = -0.12;
    hip.add(thigh);
    const foot = mesh(S(0.13, 12, 8), skin, { line: L });
    foot.scale.set(1, 0.5, 1.5);
    foot.position.set(0, -0.34, 0.08);
    hip.add(foot);
    for (const cx of [-0.06, 0, 0.06]) {
      const claw = mesh(new THREE.ConeGeometry(0.02, 0.05, 4), white, { shadow: false });
      claw.rotation.x = Math.PI / 2;
      claw.position.set(cx, -0.36, 0.28);
      hip.add(claw);
    }
    // Sneaker cuffs in team colors.
    const sock = mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 14), trim);
    sock.rotation.x = Math.PI / 2;
    sock.position.y = -0.27;
    hip.add(sock);
    legs.push(hip);
  }

  // Arms: the right one swings the paddle.
  const arms = [];
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.38, 0.98, 0.02);
    body.add(shoulder);
    const upperArm = mesh(S(0.09, 10, 8), skin, { line: L });
    upperArm.scale.set(1, 2.6, 1);
    upperArm.position.y = -0.2;
    shoulder.add(upperArm);
    const hand = mesh(S(0.095, 10, 8), skin, { line: L });
    hand.position.y = -0.42;
    shoulder.add(hand);
    arms.push(shoulder);
  }
  // The paddle goes in the character's right hand (local -x, since models face +z).
  const paddleArm = arms[0];
  const freeArm = arms[1];

  // Paddle: the handle sits in the fist and the face points along the paddle's +y.
  const paddle = new THREE.Group();
  paddle.position.set(0, -0.43, 0);
  paddle.scale.setScalar(1.25);
  paddleArm.add(paddle);
  const handle = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), toon(0x2b2b2b));
  handle.position.y = -0.04;
  paddle.add(handle);
  const face = new THREE.Shape();
  const pw = 0.15;
  const ph = 0.2;
  face.moveTo(-pw, 0);
  face.lineTo(-pw, ph);
  face.quadraticCurveTo(-pw, ph + 0.1, 0, ph + 0.1);
  face.quadraticCurveTo(pw, ph + 0.1, pw, ph);
  face.lineTo(pw, 0);
  face.quadraticCurveTo(pw, -0.04, 0, -0.04);
  face.quadraticCurveTo(-pw, -0.04, -pw, 0);
  const faceGeo = new THREE.ExtrudeGeometry(face, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 });
  faceGeo.translate(0, 0.04, -0.015);
  const faceMesh = mesh(faceGeo, toon(def.paddle), { line: 0.012 });
  paddle.add(faceMesh);
  const stripe = mesh(new THREE.BoxGeometry(0.22, 0.03, 0.04), toon(def.accent));
  stripe.position.set(0, 0.16, 0);
  paddle.add(stripe);

  const extras = addAccessory(def, head, body);

  // Shadow blob so characters read on the court even without shadow maps.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.012;
  root.add(blob);

  const scale = def.scale || 1;
  body.scale.setScalar(scale);

  const keep = [blob, ...eyes.map((e) => e.lid), ...eyes.filter((e) => e.pupil).map((e) => e.pupil)];
  if (extras.propeller) extras.propeller.traverse((o) => o.isMesh && keep.push(o));
  bakeParts(root, [root, body, head, jaw, ...tail, ...legs, paddleArm, freeArm, paddle], keep);

  return new CharacterRig(root, { body, head, jaw, eyes, tail, legs, paddleArm, freeArm, paddle, scale, propeller: extras.propeller || null });
}

/**
 * Collapse the dozens of small meshes on each moving part into one vertex-colored
 * toon mesh plus one outline mesh. Same look, roughly 10x fewer draw calls,
 * which is what makes the first frames (and phones in general) faster.
 * `keep` meshes (blinking lids, the see-through shadow blob) stay as they are.
 */
function bakeParts(root, anchors, keep) {
  const anchorSet = new Set(anchors);
  const keepSet = new Set(keep);
  root.updateMatrixWorld(true);
  const buckets = new Map(anchors.map((a) => [a, { solid: [], line: [], lineMat: null }]));
  const baked = [];
  root.traverse((o) => {
    if (!o.isMesh || keepSet.has(o)) return;
    const isLine = o.material.isMeshBasicMaterial && o.material.side === THREE.BackSide;
    if (!isLine && !o.material.isMeshToonMaterial) return;
    let a = o.parent;
    while (a && !anchorSet.has(a)) a = a.parent;
    if (!a) return;
    const rel = a.matrixWorld.clone().invert().multiply(o.matrixWorld);
    const src = o.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.getAttribute('position'));
    g.setAttribute('normal', src.getAttribute('normal'));
    if (src.index) g.setIndex(src.index);
    const flat = g.index ? g.toNonIndexed() : g.clone();
    flat.applyMatrix4(rel);
    const b = buckets.get(a);
    if (isLine) {
      b.line.push(flat);
      b.lineMat = o.material;
    } else {
      const c = o.material.color;
      const n = flat.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
      b.solid.push(flat);
    }
    baked.push(o);
  });
  for (const o of baked) o.parent.remove(o);
  for (const [a, b] of buckets) {
    if (b.solid.length) {
      const m = new THREE.Mesh(mergeGeometries(b.solid), toonVertexColors());
      m.castShadow = true;
      m.userData.baked = true;
      a.add(m);
    }
    if (b.line.length) {
      const m = new THREE.Mesh(mergeGeometries(b.line), b.lineMat);
      m.raycast = () => {};
      m.userData.baked = true;
      a.add(m);
    }
    for (const g of [...b.solid, ...b.line]) g.dispose();
  }
}

/** Free the per-character merged geometry when a character leaves the court. */
export function disposeCharacter(rig) {
  rig.root.traverse((o) => o.userData.baked && o.geometry.dispose());
  for (const m of rig.fadeMats || []) m.dispose();
}

function addAccessory(def, head, body) {
  const a = toon(def.accent);
  const extras = {};
  switch (def.accessory) {
    case 'headband': {
      const band = mesh(new THREE.TorusGeometry(0.29, 0.045, 8, 24), a);
      band.rotation.x = Math.PI / 2 - 0.15;
      band.position.set(0, 0.08, -0.02);
      band.scale.set(1.05, 1, 0.95);
      head.add(band);
      const knot = mesh(S(0.05, 8, 6), a);
      knot.position.set(0, 0.06, -0.3);
      head.add(knot);
      for (const sx of [-1, 1]) {
        const tail = mesh(new THREE.BoxGeometry(0.05, 0.16, 0.02), a);
        tail.position.set(sx * 0.05, -0.02, -0.33);
        tail.rotation.z = sx * 0.4;
        head.add(tail);
      }
      break;
    }
    case 'shades': {
      const frame = toon(0x161616);
      for (const sx of [-1, 1]) {
        const lens = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 16), frame);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(sx * 0.15, 0.24, 0.24);
        head.add(lens);
        const glint = mesh(new THREE.CircleGeometry(0.025, 8), toon(0x8fd3ff), { shadow: false });
        glint.position.set(sx * 0.15 + 0.03, 0.27, 0.257);
        head.add(glint);
      }
      const bridge = mesh(new THREE.BoxGeometry(0.12, 0.025, 0.025), frame);
      bridge.position.set(0, 0.25, 0.24);
      head.add(bridge);
      // Gold chain.
      const chain = mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 24), toon(0xffc93c));
      chain.rotation.x = Math.PI / 2 - 0.5;
      chain.position.set(0, 1.02, 0.08);
      body.add(chain);
      break;
    }
    case 'visor': {
      const band = mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 24), toon(0xffffff));
      band.rotation.x = Math.PI / 2 - 0.1;
      band.position.set(0, 0.12, 0);
      head.add(band);
      const brim = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 20, 1, false, -Math.PI / 2, Math.PI), a);
      brim.position.set(0, 0.14, 0.22);
      brim.rotation.x = 0.15;
      head.add(brim);
      const bow = new THREE.Group();
      bow.position.set(0.2, 0.3, -0.1);
      head.add(bow);
      for (const sx of [-1, 1]) {
        const loop = mesh(new THREE.ConeGeometry(0.07, 0.14, 8), a);
        loop.rotation.z = (sx * Math.PI) / 2;
        loop.position.x = sx * 0.07;
        bow.add(loop);
      }
      bow.add(mesh(S(0.04, 8, 6), a));
      break;
    }
    case 'bucket': {
      const crown = mesh(new THREE.CylinderGeometry(0.26, 0.31, 0.2, 18), a, { line: 0.012 });
      crown.position.set(0, 0.24, -0.02);
      head.add(crown);
      const brim = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 20), a);
      brim.position.set(0, 0.15, -0.02);
      head.add(brim);
      const ribbon = mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.05, 18), toon(0x6b4a2b));
      ribbon.position.set(0, 0.18, -0.02);
      head.add(ribbon);
      // A tiny fishing lure tucked in the band.
      const lure = mesh(S(0.04, 8, 6), toon(0xff4f4f));
      lure.position.set(0.3, 0.2, 0.05);
      head.add(lure);
      break;
    }
    case 'propeller': {
      // A striped propeller beanie, a bit too small and tilted, with a spinning propeller.
      const cap = new THREE.Group();
      cap.position.set(0.04, 0.17, -0.02);
      cap.rotation.z = -0.22;
      head.add(cap);
      const dome = mesh(new THREE.SphereGeometry(0.22, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(def.jersey), { line: 0.012 });
      cap.add(dome);
      for (const [y, r] of [
        [0.07, 0.205],
        [0.15, 0.16],
      ]) {
        const stripe = mesh(new THREE.TorusGeometry(r, 0.018, 6, 22), toon(def.trim));
        stripe.rotation.x = Math.PI / 2;
        stripe.position.y = y;
        cap.add(stripe);
      }
      const stalk = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), toon(0x333333));
      stalk.position.y = 0.26;
      cap.add(stalk);
      const prop = new THREE.Group();
      prop.position.y = 0.31;
      cap.add(prop);
      for (const [sx, c] of [
        [-1, def.accent],
        [1, 0xff4f4f],
      ]) {
        const blade = mesh(new THREE.BoxGeometry(0.2, 0.012, 0.06), toon(c), { shadow: false });
        blade.position.x = sx * 0.11;
        blade.rotation.x = sx * 0.3;
        prop.add(blade);
      }
      prop.add(mesh(S(0.025, 8, 6), toon(0x333333), { shadow: false }));
      extras.propeller = prop;
      break;
    }
    default:
      break;
  }
  return extras;
}

// Arm poses for the paddle arm: shoulder rotation (x, y, z), paddle tilt in the hand,
// and body twist. Positive y swings the arm across the body (towards local +x).
// Swing poses, authored as directions in the body's frame (the model faces +z and holds
// the paddle in its right hand, on the -x side):
//   hand:   where the arm points from the shoulder
//   paddle: where the paddle head points from the hand
//   face:   which way the hitting face looks
const POSE_DIRS = {
  ready: { hand: [-0.85, -0.5, 0.3], paddle: [-0.45, 0.8, 0.35], face: [0.1, -0.2, 1], tw: 0 },
  fhBack: { hand: [-0.85, -0.25, -0.45], paddle: [-0.65, 0.35, -0.65], face: [0.2, 0, 1], tw: -0.5 },
  fhHit: { hand: [-0.8, -0.3, 0.52], paddle: [-0.7, 0.25, 0.65], face: [0.35, 0.1, 1], tw: -0.1 },
  fhFollow: { hand: [0.45, 0.05, 0.9], paddle: [0.55, 0.55, 0.6], face: [1, 0.2, 0.1], tw: 0.45 },
  bhBack: { hand: [0.75, -0.3, 0.3], paddle: [0.85, 0.4, -0.15], face: [-0.3, 0, 1], tw: 0.55 },
  bhHit: { hand: [0.5, -0.35, 0.78], paddle: [0.65, 0.2, 0.72], face: [-0.25, 0.1, 1], tw: 0.25 },
  bhFollow: { hand: [-0.25, 0.2, 0.95], paddle: [-0.4, 0.75, 0.5], face: [-1, 0.2, 0.3], tw: -0.3 },
  dinkBack: { hand: [-0.75, -0.6, 0.25], paddle: [-0.6, -0.1, 0.75], face: [0, 0.6, 0.8], tw: -0.15 },
  dinkHit: { hand: [-0.6, -0.6, 0.5], paddle: [-0.45, 0.05, 0.9], face: [0, 0.75, 0.65], tw: -0.03 },
  dinkFollow: { hand: [-0.15, -0.3, 0.95], paddle: [-0.05, 0.55, 0.82], face: [0, 0.85, 0.35], tw: 0.08 },
  // Overhead smash: paddle dropped behind the head, reach up high, then snap down across the body.
  smashBack: { hand: [-0.45, 0.85, -0.25], paddle: [-0.1, -0.45, -0.88], face: [0, 0.9, -0.3], tw: -0.5 },
  smashHit: { hand: [-0.3, 0.92, 0.25], paddle: [-0.12, 0.85, 0.5], face: [0, -0.45, 1], tw: -0.1 },
  smashFollow: { hand: [0.35, -0.45, 0.82], paddle: [0.5, -0.25, 0.83], face: [0.2, -0.9, 0.35], tw: 0.5 },
  serveBack: { hand: [-0.4, -0.6, -0.65], paddle: [-0.3, -0.35, -0.88], face: [0, -0.3, 1], tw: -0.3 },
  serveHit: { hand: [-0.35, -0.85, 0.35], paddle: [-0.2, -0.35, 0.9], face: [0, 0.55, 0.8], tw: 0 },
  serveFollow: { hand: [-0.3, 0.45, 0.85], paddle: [-0.2, 0.9, 0.4], face: [0, 0.3, 1], tw: 0.2 },
};

const DOWN = new THREE.Vector3(0, -1, 0);

function buildPose({ hand, paddle, face, tw }) {
  const h = new THREE.Vector3(...hand).normalize();
  const arm = new THREE.Quaternion().setFromUnitVectors(DOWN, h);
  const y = new THREE.Vector3(...paddle).normalize();
  const z = new THREE.Vector3(...face);
  z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  const inBody = new THREE.Quaternion().setFromRotationMatrix(m);
  const paddleQ = arm.clone().invert().multiply(inBody);
  return { arm, paddle: paddleQ, tw };
}

const POSES = Object.fromEntries(Object.entries(POSE_DIRS).map(([k, v]) => [k, buildPose(v)]));

function mixPose(a, b, t, out = { arm: new THREE.Quaternion(), paddle: new THREE.Quaternion(), tw: 0 }) {
  out.arm.slerpQuaternions(a.arm, b.arm, t);
  out.paddle.slerpQuaternions(a.paddle, b.paddle, t);
  out.tw = a.tw + (b.tw - a.tw) * t;
  return out;
}

function copyPose(p) {
  return { arm: p.arm.clone(), paddle: p.paddle.clone(), tw: p.tw };
}

const ease = (t) => t * t * (3 - 2 * t);

/**
 * Procedural animation: idle breathing, running, swings, celebrations.
 *
 * Swings come in two parts so the paddle meets the ball on the exact frame of contact:
 * the game calls prepare() while the ball approaches (the backswing builds up and holds),
 * then strike() at the moment of contact, which snaps through the hitting pose within
 * a few frames and into the follow-through.
 */
export class CharacterRig {
  constructor(root, parts) {
    this.root = root;
    this.p = parts;
    this.t = Math.random() * 10;
    this.runPhase = 0;
    this.speed = 0;
    this.move = { x: 0, z: 0 }; // velocity in the model's own frame (+x its left, +z forward)
    this.runAmt = 0; // smoothed 0..1 so starts and stops blend instead of snapping
    this.sideAmt = 0; // smoothed 0..1, how much of the motion is a sideways shuffle
    this.windup = 0; // 0..1 how far into the backswing
    this.windTarget = 0;
    this.windSide = 1; // 1 forehand, -1 backhand
    this.windKind = 'drive';
    this.swing = null; // active strike
    this.pose = copyPose(POSES.ready);
    this.mood = null;
    this.moodT = 0;
    this.blink = 2;
    this.lean = 0;
  }

  /** Build up a backswing for an incoming ball. side: 1 forehand, -1 backhand. */
  prepare(side, kind = 'drive') {
    this.windTarget = 1;
    if (!this.swing) {
      this.windSide = side;
      this.windKind = kind;
    }
  }

  relax() {
    this.windTarget = 0;
  }

  /** Contact happens now: the hitting pose is reached in 50 ms. */
  strike(side, kind = 'drive', reachX = 0) {
    // Lean towards balls that are out wide (reachX: ball offset to the model's +x side).
    this.lean = Math.max(-0.32, Math.min(0.32, -reachX * 0.3));
    const set = kind === 'serve' ? 'serve' : kind === 'dink' ? 'dink' : kind === 'smash' ? 'smash' : side > 0 ? 'fh' : 'bh';
    if (kind === 'smash') this.jump = 0.4; // a little hop into the smash
    this.swing = { t: 0, set, from: copyPose(this.pose), fresh: this.windup < 0.3, whiff: kind === 'whiff' };
    this.windup = 0;
    this.windTarget = 0;
  }

  /** Back-compat helper: a full swing with no backswing beforehand. */
  startSwing(side, kind = 'drive') {
    this.strike(side, kind);
  }

  /**
   * Fades the whole character (1 = solid). Used so the near player never hides the ball.
   * Materials are shared between characters, so the first fade gives this rig its own copies
   * (the game does that when the match is set up, so shaders compile before play starts).
   */
  setFade(alpha) {
    const a = Math.round(alpha * 50) / 50;
    if (a === (this.fade ?? 1)) return;
    this.fade = a;
    if (!this.fadeMats) {
      const copies = new Map();
      this.root.traverse((o) => {
        if (!o.isMesh || o.material.transparent) return; // the shadow blob is already see-through
        if (!copies.has(o.material)) {
          // Always transparent: flipping the flag later would compile a new shader mid-rally.
          const c = o.material.clone();
          c.transparent = true;
          copies.set(o.material, c);
        }
        o.material = copies.get(o.material);
      });
      this.fadeMats = [...copies.values()];
    }
    for (const m of this.fadeMats) m.opacity = a;
  }

  setMood(mood, duration = 1.6) {
    this.mood = mood;
    this.moodT = duration;
  }

  armPose(dt) {
    if (this.swing) {
      const s = this.swing;
      s.t += dt;
      const back = POSES[`${s.set}Back`];
      const hit = POSES[`${s.set}Hit`];
      const follow = POSES[`${s.set}Follow`];
      const T_HIT = 0.05;
      const T_FOLLOW = 0.2;
      const T_DONE = 0.5;
      if (s.t < T_HIT) {
        // If there was no backswing, fake a tiny one so the motion still reads.
        const start = s.fresh ? mixPose(s.from, back, 0.5, copyPose(s.from)) : s.from;
        mixPose(start, hit, ease(s.t / T_HIT), this.pose);
      } else if (s.t < T_FOLLOW) mixPose(hit, follow, ease((s.t - T_HIT) / (T_FOLLOW - T_HIT)), this.pose);
      else if (s.t < T_DONE) mixPose(follow, POSES.ready, ease((s.t - T_FOLLOW) / (T_DONE - T_FOLLOW)), this.pose);
      else {
        this.swing = null;
        this.pose = copyPose(POSES.ready);
      }
      return;
    }
    // Backswing builds over ~0.25 s and holds until contact.
    const rate = this.windTarget > this.windup ? 4.5 : 3;
    this.windup += Math.sign(this.windTarget - this.windup) * Math.min(Math.abs(this.windTarget - this.windup), rate * dt);
    const set =
      this.windKind === 'serve' ? 'serve' : this.windKind === 'dink' ? 'dink' : this.windKind === 'smash' ? 'smash' : this.windSide > 0 ? 'fh' : 'bh';
    mixPose(POSES.ready, POSES[`${set}Back`], ease(this.windup), this.pose);
  }

  update(dt) {
    const { body, head, jaw, eyes, tail, legs, paddleArm, freeArm, paddle } = this.p;
    this.t += dt;
    const t = this.t;
    // Blend run and shuffle amounts so starting and stopping look natural.
    const blend = Math.min(1, dt * 14);
    const targetRun = Math.min(1, this.speed / 4.2);
    this.runAmt += (targetRun - this.runAmt) * blend;
    const lateral = this.speed > 0.2 ? Math.abs(this.move.x) / this.speed : this.sideAmt;
    this.sideAmt += (lateral - this.sideAmt) * blend;
    const run = this.runAmt;
    const side = this.sideAmt;
    const fwd = 1 - side;
    this.runPhase += dt * (8 + this.speed * 2.6);
    const ph = Math.sin(this.runPhase);

    // Athletic ready crouch, a quick bob, and a lean into the direction of travel.
    const bob = Math.abs(ph) * 0.07 * run + Math.sin(t * 2.2) * 0.012 * (1 - run);
    body.position.y = bob - 0.03 * run;
    body.rotation.x = run * 0.12 * fwd + Math.max(-1, Math.min(1, this.move.z / 5)) * 0.08;
    body.rotation.z = ph * 0.05 * run * fwd - Math.max(-1, Math.min(1, this.move.x / 5)) * 0.14;

    // Forward and back: a running stride. Sideways: a quick split-step shuffle.
    const stride = ph * 0.95 * run * fwd;
    const spread = Math.abs(ph) * 0.42 * run * side;
    legs[0].rotation.set(stride, 0, -spread);
    legs[1].rotation.set(-stride, 0, spread);
    // Free arm balances: forward and out a little, pumping when running.
    freeArm.rotation.set(-0.5 - ph * 0.6 * run * fwd, 0, 0.45 + spread * 0.6);

    for (let i = 0; i < tail.length; i++) {
      tail[i].rotation.y = Math.sin(t * 3 + i * 0.7 + this.runPhase * 0.5) * (0.12 + run * 0.1) - this.move.x * 0.03;
      tail[i].rotation.x = 0.05;
    }

    if (this.p.propeller) this.p.propeller.rotation.y += dt * (9 + this.speed * 7);
    // Googly pupils: a little spring that gets knocked about by running and swings.
    const jolt = (this.swing && this.swing.t < 0.06 ? 3 : 0) + run * 0.8;
    for (const e of eyes) {
      if (!e.pupil) continue;
      const w = e.wob;
      w.vx += (-w.x * 120 - w.vx * 6 + (Math.random() - 0.5) * jolt * 60) * dt;
      w.vy += (-w.y * 120 - w.vy * 6 + (Math.random() - 0.5) * jolt * 60 - 2) * dt;
      w.x = Math.max(-0.04, Math.min(0.04, w.x + w.vx * dt));
      w.y = Math.max(-0.04, Math.min(0.04, w.y + w.vy * dt));
      e.pupil.position.set(e.rest.x + w.x, e.rest.y + w.y, e.rest.z);
    }

    this.blink -= dt;
    const closed = this.blink < 0.12;
    for (const e of eyes) {
      e.lid.scale.y = closed ? 0.9 : 0.12;
      e.lid.position.y = closed ? 0.04 : 0.12;
    }
    if (this.blink < 0) this.blink = 2 + Math.random() * 3;

    this.armPose(dt);
    const P = this.pose;
    paddleArm.quaternion.copy(P.arm);
    paddle.quaternion.copy(P.paddle);
    body.rotation.y = P.tw;
    body.rotation.z += this.lean;
    if (this.jump > 0) {
      this.jump = Math.max(0, this.jump - dt);
      body.position.y += Math.sin(Math.PI * (1 - this.jump / 0.4)) * 0.22;
    }
    this.lean *= Math.max(0, 1 - dt * 4);

    jaw.rotation.x = 0;
    head.rotation.set(0, -P.tw * 0.5, 0);
    if (this.mood) {
      this.moodT -= dt;
      if (this.mood === 'cheer') {
        const hop = Math.abs(Math.sin(t * 8));
        body.position.y += hop * 0.18;
        jaw.rotation.x = 0.35 + hop * 0.15;
        freeArm.rotation.set(-2.7 + Math.sin(t * 8) * 0.25, 0, 0.3);
        if (!this.swing) {
          paddleArm.rotation.set(-2.7, 0, -0.3);
          paddle.rotation.set(0.3, 0, 0);
        }
        for (let i = 0; i < tail.length; i++) tail[i].rotation.y = Math.sin(t * 12 + i) * 0.3;
      } else if (this.mood === 'sad') {
        head.rotation.x = 0.35;
        body.rotation.x = 0.15;
        freeArm.rotation.set(0.1, 0, 0.15);
        if (!this.swing) {
          paddleArm.rotation.set(0, 0, -0.15);
          paddle.rotation.set(2.6, 0, 0);
        }
        for (const e of eyes) {
          e.lid.scale.y = 0.6;
          e.lid.position.y = 0.09;
        }
      }
      if (this.moodT <= 0) this.mood = null;
    } else {
      jaw.rotation.x = 0.06 + Math.sin(t * 1.3) * 0.03;
    }
  }
}
