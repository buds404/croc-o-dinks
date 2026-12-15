import * as THREE from 'three';

let gradient = null;

/** A shared 4-step ramp gives every surface the same soft cel-shaded look. */
function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 160, 215, 255]);
  gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map();

export function toon(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!opts.unique && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...strip(opts) });
  if (!opts.unique) cache.set(key, m);
  return m;
}

function strip(o) {
  const { unique, ...rest } = o;
  return rest;
}

let vcMat = null;

/** One white toon material that takes its colors from the geometry (for baked meshes). */
export function toonVertexColors() {
  if (!vcMat) vcMat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: gradientMap() });
  return vcMat;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1d2a1f, side: THREE.BackSide });

/** Inverted-hull outline: a slightly larger black back-face copy of the mesh. */
export function outline(mesh, thickness = 0.025) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(1 + thickness / Math.max(0.05, boundingRadius(mesh.geometry)));
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}

function boundingRadius(g) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere.radius;
}

export function mesh(geometry, material, { shadow = true, line = 0 } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadow;
  m.receiveShadow = false;
  if (line) outline(m, line);
  return m;
}
