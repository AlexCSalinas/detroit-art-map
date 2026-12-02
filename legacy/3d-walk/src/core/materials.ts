import * as THREE from 'three';

const cache = new Map<string, THREE.Material>();

/** Shared flat-shaded Lambert material keyed by colour and options. Lambert is far cheaper than Standard on phones. */
export function flatMat(color: THREE.ColorRepresentation, opts: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const key = 'L' + new THREE.Color(color).getHexString() + JSON.stringify(opts);
  let m = cache.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) cache.set(key, (m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts })));
  return m;
}

/** Standard material for the few surfaces that need specular response (glass, metal, water). */
export function shinyMat(color: THREE.ColorRepresentation, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = 'S' + new THREE.Color(color).getHexString() + JSON.stringify(opts);
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) cache.set(key, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, flatShading: true, ...opts })));
  return m;
}

export function basicMat(color: THREE.ColorRepresentation, opts: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial {
  const key = 'B' + new THREE.Color(color).getHexString() + JSON.stringify(opts);
  let m = cache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) cache.set(key, (m = new THREE.MeshBasicMaterial({ color, ...opts })));
  return m;
}

/** Deterministic PRNG so procedural placement is stable between loads. */
export function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return {
    next,
    range: (a: number, b: number) => a + next() * (b - a),
    pick: <T>(a: readonly T[]): T => a[Math.floor(next() * a.length)],
  };
}

export function hash(n: number | string): number {
  const s = String(n);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
