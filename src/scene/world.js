import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COURT, netHeightAt } from '../game/constants.js';
import { toon, mesh } from './toon.js';

/** Seeded random so the bayou looks the same every visit. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorld(scene, { quality = 'high' } = {}) {
  const r = rng(7);
  const updaters = [];

  scene.background = new THREE.Color(0xf6c98f);
  scene.fog = new THREE.Fog(0xe9c79a, 28, 75);

  // Sky dome: warm bayou sunset fading to teal overhead.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(90, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x5fb7c9) },
        mid: { value: new THREE.Color(0xffd6a0) },
        low: { value: new THREE.Color(0xffa98a) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
        void main(){ float h = normalize(vP).y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(low, mid, smoothstep(-0.1, 0.08, h));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  scene.add(sky);

  // Sun disc low on the horizon behind the far court.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(7, 40),
    new THREE.MeshBasicMaterial({ color: 0xfff1c4, fog: false, transparent: true, opacity: 0.9 }),
  );
  sun.position.set(-18, 9, -80);
  scene.add(sun);

  // Lights.
  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x4f7a5a, 1.6));
  const key = new THREE.DirectionalLight(0xfff0d0, 2.2);
  key.position.set(-6, 14, -4);
  key.castShadow = quality !== 'low';
  key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  const sc = key.shadow.camera;
  sc.left = -9;
  sc.right = 9;
  sc.top = 11;
  sc.bottom = -11;
  sc.near = 1;
  sc.far = 40;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  // Water with a gentle shimmer.
  const waterMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { time: { value: 0 }, deep: { value: new THREE.Color(0x2f7f78) }, shallow: { value: new THREE.Color(0x67b59b) } },
    ]),
    vertexShader: `varying vec2 vW; #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include/g, '\n#include').replace(/}$/, '\n}'),
    fragmentShader: `uniform float time; uniform vec3 deep; uniform vec3 shallow; varying vec2 vW; #include <fog_pars_fragment>
      void main(){
        float d = clamp(length(vW) / 40.0, 0.0, 1.0);
        vec3 c = mix(shallow, deep, d);
        float w = sin(vW.x * 1.3 + time * 1.1) * sin(vW.y * 1.1 - time * 0.9) + sin((vW.x + vW.y) * 2.7 + time * 1.7) * 0.5;
        c += smoothstep(1.05, 1.4, w) * 0.22;
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`.replace(/#include <fog_pars_fragment>/, '\n#include <fog_pars_fragment>\n'),
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.35;
  scene.add(water);
  updaters.push((t) => (waterMat.uniforms.time.value = t));

  buildDock(scene);
  const court = buildCourt(scene);
  buildNet(scene);
  buildLilyPads(scene, r, updaters);
  buildTrees(scene, r);
  buildReeds(scene, r);
  buildLanterns(scene, updaters);
  buildFireflies(scene, r, updaters);

  return {
    court,
    key,
    update(t, dt) {
      for (const u of updaters) u(t, dt);
    },
  };
}

function buildDock(scene) {
  // A big wooden deck the court sits on, standing on stilts in the water.
  const W = 9.2;
  const L = 17.4;
  const plankGeo = [];
  const plank = new THREE.BoxGeometry(W * 2, 0.18, 0.56);
  for (let z = -L; z <= L; z += 0.6) {
    const g = plank.clone();
    g.translate(0, -0.105 - ((Math.round(z / 0.6) % 2) * 0.012), z);
    plankGeo.push(g);
  }
  const deck = new THREE.Mesh(mergeGeometries(plankGeo), toon(0xb07a4a));
  deck.receiveShadow = true;
  scene.add(deck);
  const edgeMat = toon(0x7a4f2e);
  for (const sx of [-1, 1]) {
    const e = mesh(new THREE.BoxGeometry(0.25, 0.3, L * 2 + 0.6), edgeMat, { shadow: false });
    e.position.set(sx * W, -0.1, 0);
    scene.add(e);
  }
  for (const sz of [-1, 1]) {
    const e = mesh(new THREE.BoxGeometry(W * 2 + 0.25, 0.3, 0.25), edgeMat, { shadow: false });
    e.position.set(0, -0.1, sz * (L + 0.3));
    scene.add(e);
  }
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.4, 8);
  const posts = [];
  for (let x = -W; x <= W + 0.1; x += W / 3) {
    for (const z of [-L - 0.3, L + 0.3]) {
      const g = postGeo.clone();
      g.translate(x, -0.5, z);
      posts.push(g);
    }
  }
  for (let z = -L; z <= L + 0.1; z += L / 4) {
    for (const x of [-W, W]) {
      const g = postGeo.clone();
      g.translate(x, -0.5, z);
      posts.push(g);
    }
  }
  scene.add(new THREE.Mesh(mergeGeometries(posts), edgeMat));
}

function buildCourt(scene) {
  // Painted court: teal playing area, mint kitchen, cream lines, plus a coral apron.
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * 2;
  const ctx = canvas.getContext('2d');
  const AW = COURT.HALF_W + 1.6;
  const AL = COURT.HALF_L + 2.4;
  const sx = canvas.width / (AW * 2);
  const sz = canvas.height / (AL * 2);
  const X = (x) => (x + AW) * sx;
  const Z = (z) => (z + AL) * sz;

  ctx.fillStyle = '#d9785b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Subtle speckle so the surface does not look flat.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }
  ctx.fillStyle = '#2f9e8f';
  ctx.fillRect(X(-COURT.HALF_W), Z(-COURT.HALF_L), COURT.HALF_W * 2 * sx, COURT.HALF_L * 2 * sz);
  ctx.fillStyle = '#5fc4a6';
  ctx.fillRect(X(-COURT.HALF_W), Z(-COURT.KITCHEN), COURT.HALF_W * 2 * sx, COURT.KITCHEN * 2 * sz);

  ctx.strokeStyle = '#fff6e0';
  ctx.lineWidth = 0.05 * sx;
  const line = (x1, z1, x2, z2) => {
    ctx.beginPath();
    ctx.moveTo(X(x1), Z(z1));
    ctx.lineTo(X(x2), Z(z2));
    ctx.stroke();
  };
  const { HALF_W: w, HALF_L: l, KITCHEN: k } = COURT;
  ctx.strokeRect(X(-w), Z(-l), w * 2 * sx, l * 2 * sz);
  line(-w, -k, w, -k);
  line(-w, k, w, k);
  line(0, -l, 0, -k);
  line(0, k, 0, l);
  line(-w, 0, w, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(AW * 2, AL * 2),
    new THREE.MeshToonMaterial({ map: tex, gradientMap: toon(0xffffff).gradientMap }),
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.012;
  court.material.polygonOffset = true;
  court.material.polygonOffsetFactor = -2;
  court.receiveShadow = true;
  scene.add(court);
  return court;
}

function buildNet(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const postMat = toon(0x3d3d46);
  for (const sx of [-1, 1]) {
    const p = mesh(new THREE.CylinderGeometry(0.045, 0.05, COURT.NET_POST + 0.04, 10), postMat);
    p.position.set(sx * COURT.POST_X, (COURT.NET_POST + 0.04) / 2, 0);
    group.add(p);
    const cap = mesh(new THREE.SphereGeometry(0.06, 10, 8), toon(0xffcf3f));
    cap.position.set(sx * COURT.POST_X, COURT.NET_POST + 0.06, 0);
    group.add(cap);
  }
  // Mesh texture for the net body.
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(20,24,28,0.85)';
  g.lineWidth = 6;
  g.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(70, 9);
  const segs = 24;
  const geo = new THREE.PlaneGeometry(COURT.POST_X * 2, 1, segs, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const top = pos.getY(i) > 0;
    pos.setY(i, top ? netHeightAt(x) - 0.03 : 0.03);
  }
  geo.computeVertexNormals();
  const net = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 }),
  );
  group.add(net);
  // White tape along the top.
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const x = -COURT.POST_X + (i / segs) * COURT.POST_X * 2;
    pts.push(new THREE.Vector3(x, netHeightAt(x) - 0.02, 0));
  }
  const tape = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.028, 6), toon(0xffffff), { shadow: true });
  group.add(tape);
  const band = mesh(new THREE.BoxGeometry(0.05, COURT.NET_CENTER, 0.012), toon(0xffffff), { shadow: false });
  band.position.set(0, COURT.NET_CENTER / 2, 0);
  group.add(band);
}

function buildLilyPads(scene, r, updaters) {
  const padShape = new THREE.Shape();
  padShape.moveTo(0, 0);
  padShape.absarc(0, 0, 1, 0.3, Math.PI * 2 - 0.3, false);
  padShape.lineTo(0, 0);
  const padGeo = new THREE.ShapeGeometry(padShape, 18);
  padGeo.rotateX(-Math.PI / 2);
  const mats = [toon(0x5c9e3f), toon(0x6fb04a), toon(0x4f8a3a)];
  const flowerPetal = new THREE.ConeGeometry(0.12, 0.28, 5);
  // Pads are one InstancedMesh per shade, flowers are merged: a handful of draw calls in all.
  const spots = [];
  const petals = { 0xff9ac1: [], 0xfff3f8: [] };
  const centers = [];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = 11 + r() * 22;
    const x = Math.cos(a) * d * 1.0;
    const z = Math.sin(a) * d * 1.4;
    if (Math.abs(x) < 10.2 && Math.abs(z) < 18.5) continue;
    const s = 0.5 + r() * 0.9;
    spots.push({ shade: i % 3, x, z, s, rot: r() * Math.PI * 2, phase: r() * 10 });
    if (r() < 0.3) {
      const col = r() < 0.5 ? 0xff9ac1 : 0xfff3f8;
      const fx = x + 0.2 * s;
      const fz = z + 0.15 * s;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const p = flowerPetal.clone();
        p.applyMatrix4(
          new THREE.Matrix4().compose(
            new THREE.Vector3(fx + Math.cos(ang) * 0.08, -0.28 + 0.1, fz - Math.sin(ang) * 0.08),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang, 0.7)),
            new THREE.Vector3(1, 1, 1),
          ),
        );
        petals[col].push(p);
      }
      centers.push(new THREE.SphereGeometry(0.07, 8, 6).translate(fx, -0.28, fz));
    }
  }
  const pads = mats.map((m, shade) => {
    const list = spots.filter((p) => p.shade === shade);
    const inst = new THREE.InstancedMesh(padGeo, m, list.length);
    scene.add(inst);
    return { inst, list };
  });
  for (const [col, list] of Object.entries(petals)) {
    if (list.length) scene.add(new THREE.Mesh(mergeGeometries(list), toon(Number(col))));
  }
  if (centers.length) scene.add(new THREE.Mesh(mergeGeometries(centers), toon(0xffd23f)));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const place = (t) => {
    for (const { inst, list } of pads) {
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, p.rot);
        pos.set(p.x, -0.32 + Math.sin(t * 0.8 + p.phase) * 0.02, p.z);
        scl.setScalar(p.s);
        inst.setMatrixAt(i, m4.compose(pos, q, scl));
      });
      inst.instanceMatrix.needsUpdate = true;
    }
  };
  place(0);
  updaters.push(place);
}

function cypress(r) {
  // A swamp cypress: flared trunk, layered canopy, and a few strands of moss.
  const parts = [];
  const colors = [];
  const add = (geo, color) => {
    const c = new THREE.Color(color);
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(geo.toNonIndexed ? geo.index ? geo.toNonIndexed() : geo : geo);
    colors.push(color);
  };
  const h = 6 + r() * 5;
  const trunk = new THREE.CylinderGeometry(0.25, 0.9, h, 8);
  trunk.translate(0, h / 2 - 0.4, 0);
  add(trunk, 0x6b4a32);
  const layers = 3 + Math.floor(r() * 2);
  for (let i = 0; i < layers; i++) {
    const rad = 2.4 - i * 0.45 + r() * 0.4;
    const blob = new THREE.SphereGeometry(rad, 9, 6);
    blob.scale(1, 0.45, 1);
    blob.translate((r() - 0.5) * 0.8, h - 0.6 + i * 1.0, (r() - 0.5) * 0.8);
    add(blob, i % 2 ? 0x3f7a45 : 0x4c8b4f);
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    const len = 1 + r() * 1.6;
    const moss = new THREE.ConeGeometry(0.16, len, 4);
    moss.rotateX(Math.PI);
    moss.translate(Math.cos(a) * 1.6, h - 0.8 - len / 2, Math.sin(a) * 1.6);
    add(moss, 0x9fb59a);
  }
  // Cypress knees poking out of the water.
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const k = new THREE.ConeGeometry(0.18, 0.7 + r() * 0.6, 6);
    k.translate(Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8);
    add(k, 0x7b5a40);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function buildTrees(scene, r) {
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap });
  const spots = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + r() * 0.2;
    const d = 26 + r() * 14;
    spots.push([Math.cos(a) * d * 0.9, Math.sin(a) * d * 1.1]);
  }
  // A few closer trees framing the court.
  spots.push([-14, -14], [15, -10], [-15, 9], [16, 15], [-12, 24], [12, -24]);
  // A few tree shapes, shared by every tree: far cheaper to build than one each.
  const shapes = [cypress(r), cypress(r), cypress(r), cypress(r)];
  for (const [i, [x, z]] of spots.entries()) {
    const t = new THREE.Mesh(shapes[i % shapes.length], mat);
    t.position.set(x, -0.3, z);
    t.rotation.y = r() * Math.PI * 2;
    t.scale.setScalar(0.8 + r() * 0.5);
    scene.add(t);
  }
}

function buildReeds(scene, r) {
  const stems = [];
  const heads = [];
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2;
    const d = 10.5 + r() * 6;
    const x = Math.cos(a) * d * 1.05;
    const z = Math.sin(a) * d * 1.8;
    if (Math.abs(x) < 9.8 && Math.abs(z) < 18.2) continue;
    const h = 1 + r() * 1.2;
    const s = new THREE.CylinderGeometry(0.02, 0.03, h, 4);
    s.rotateZ((r() - 0.5) * 0.3);
    s.translate(x, h / 2 - 0.35, z);
    stems.push(s);
    if (r() < 0.6) {
      const hd = new THREE.CapsuleGeometry(0.06, 0.24, 2, 6);
      hd.translate(x, h - 0.3, z);
      heads.push(hd);
    }
  }
  if (stems.length) scene.add(new THREE.Mesh(mergeGeometries(stems), toon(0x6f9a3e)));
  if (heads.length) scene.add(new THREE.Mesh(mergeGeometries(heads), toon(0x6b4226)));
}

function buildLanterns(scene, updaters) {
  // Strings of warm lanterns across the court on tall poles.
  const poleMat = toon(0x5a3a24);
  const bulbs = [];
  const colors = [0xffd36b, 0xff9f6b, 0xfff0b0, 0x9fe7d1];
  // Strings run along both sides above the stands and across the far end,
  // so none of them cross the player's view of the court.
  const runs = [
    { a: new THREE.Vector3(-8.6, 5.2, -14), b: new THREE.Vector3(-8.6, 5.2, 12) },
    { a: new THREE.Vector3(8.6, 5.2, -14), b: new THREE.Vector3(8.6, 5.2, 12) },
    { a: new THREE.Vector3(-8.6, 5.2, -14), b: new THREE.Vector3(8.6, 5.2, -14) },
  ];
  for (const run of runs) {
    for (const end of [run.a, run.b]) {
      const p = mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.4, 8), poleMat, { shadow: false });
      p.position.set(end.x, 2.6, end.z);
      scene.add(p);
    }
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const v = run.a.clone().lerp(run.b, t);
      v.y -= Math.sin(t * Math.PI) * 0.9;
      pts.push(v);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 4), new THREE.MeshBasicMaterial({ color: 0x2b2b2b })));
    const count = Math.round(run.a.distanceTo(run.b) / 1.3);
    for (let i = 1; i < count; i++) {
      bulbs.push({ pos: curve.getPoint(i / count).add(new THREE.Vector3(0, -0.14, 0)), color: colors[i % colors.length] });
    }
  }
  // Every bulb on every string is one instanced draw call.
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial(), bulbs.length);
  const col = new THREE.Color();
  bulbs.forEach((b, i) => inst.setColorAt(i, col.set(b.color)));
  scene.add(inst);
  const m4 = new THREE.Matrix4();
  const place = (t) => {
    for (let i = 0; i < bulbs.length; i++) {
      const s = 1 + Math.sin(t * 2 + i * 1.7) * 0.06;
      m4.makeScale(s, s, s).setPosition(bulbs[i].pos);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  place(0);
  updaters.push(place);
}

function buildFireflies(scene, r, updaters) {
  const n = 90;
  const base = new Float32Array(n * 3);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = 10 + r() * 14;
    base.set([Math.cos(a) * d, 0.6 + r() * 3.5, Math.sin(a) * d * 1.5], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,200,1)');
  grad.addColorStop(0.3, 'rgba(255,240,120,0.6)');
  grad.addColorStop(1, 'rgba(255,240,120,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.35,
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(pts);
  updaters.push((t) => {
    for (let i = 0; i < n; i++) {
      pos[i * 3] = base[i * 3] + Math.sin(t * 0.5 + i) * 0.8;
      pos[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.9 + i * 2.1) * 0.4;
      pos[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.4 + i * 1.3) * 0.8;
    }
    geo.attributes.position.needsUpdate = true;
  });
}
