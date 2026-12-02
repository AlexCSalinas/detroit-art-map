import * as THREE from 'three';
import { rng } from '../core/materials';
import { CollisionWorld, pointInRing } from './collision';
import type { Area, Line } from './osm';
import { along } from './ground';

export interface PropOpts { glow?: number }

const TREE_GREENS = ['#3f7d3a', '#4c8a3f', '#2f6b34', '#5b9443', '#6a9a3e', '#47803f'];

/**
 * Instanced trees (round and conifer canopies over a shared trunk) and lamp posts.
 * Three draw calls for every tree on the map, two for every lamp.
 */
export function addTrees(parent: THREE.Object3D, spots: { x: number; z: number; s: number; conifer: boolean }[], world: CollisionWorld) {
  const r = rng(99);
  const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 1, 6);
  trunkG.translate(0, 0.5, 0);
  const roundG = new THREE.IcosahedronGeometry(1, 0);
  const coneG = new THREE.ConeGeometry(1, 1, 7);
  coneG.translate(0, 0.5, 0);
  const mk = (g: THREE.BufferGeometry, color: string, n: number, fadeNear = false) => {
    const mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
    if (fadeNear) nearFade(mat);
    const m = new THREE.InstancedMesh(g, mat, Math.max(1, n));
    m.castShadow = true; m.receiveShadow = true; m.count = 0;
    parent.add(m);
    return m;
  };
  const rounds = spots.filter((s) => !s.conifer), cones = spots.filter((s) => s.conifer);
  const trunks = mk(trunkG, '#6b4a2b', spots.length);
  const crowns = mk(roundG, '#ffffff', rounds.length, true);
  const firs = mk(coneG, '#ffffff', cones.length, true);
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const t of spots) {
    const s = t.s;
    o.position.set(t.x, 0, t.z); o.rotation.set(0, r.next() * 6.28, 0); o.scale.set(s, (t.conifer ? 1.6 : 2.6) * s, s); o.updateMatrix();
    trunks.setMatrixAt(trunks.count++, o.matrix);
    c.set(r.pick(TREE_GREENS)).multiplyScalar(0.9 + r.next() * 0.2);
    if (t.conifer) {
      o.position.set(t.x, 1.2 * s, t.z); o.scale.set(1.7 * s, 5.5 * s, 1.7 * s); o.updateMatrix();
      firs.setColorAt(firs.count, c.multiplyScalar(0.8)); firs.setMatrixAt(firs.count++, o.matrix);
    } else {
      o.position.set(t.x, 3.6 * s, t.z); o.rotation.set(r.next(), r.next() * 6, r.next()); o.scale.set(2.3 * s, 2.0 * s, 2.3 * s); o.updateMatrix();
      crowns.setColorAt(crowns.count, c); crowns.setMatrixAt(crowns.count++, o.matrix);
    }
    world.addCircle(t.x, t.z, 0.3 * s + 0.1, 3, 6);
  }
  for (const m of [trunks, crowns, firs]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
}

/** Screen-door fade for canopies right in front of the camera, so the follow camera never stares into foliage. */
function nearFade(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float camD = length(vViewPosition);
      if (camD < 6.0) {
        float k = smoothstep(2.5, 6.0, camD);
        float dith = fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25)) + 0.125);
        if (dith > k) discard;
      }`);
  };
  m.customProgramCacheKey = () => 'nearFade';
}

export function addLamps(parent: THREE.Object3D, spots: [number, number][], world: CollisionWorld, opts: PropOpts = {}) {
  const pole = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6);
  pole.translate(0, 2.1, 0);
  const head = new THREE.SphereGeometry(0.28, 8, 6);
  head.translate(0, 4.35, 0);
  const poles = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ color: '#2d3640', flatShading: true }), Math.max(1, spots.length));
  const heads = new THREE.InstancedMesh(head, new THREE.MeshLambertMaterial({ color: '#fff4d6', emissive: '#ffd58a', emissiveIntensity: opts.glow ?? 0.25 }), Math.max(1, spots.length));
  poles.castShadow = true;
  const o = new THREE.Object3D();
  spots.forEach(([x, z], i) => { o.position.set(x, 0, z); o.updateMatrix(); poles.setMatrixAt(i, o.matrix); heads.setMatrixAt(i, o.matrix); world.addCircle(x, z, 0.15, 4.5, 5); });
  poles.count = heads.count = spots.length;
  poles.computeBoundingSphere(); heads.computeBoundingSphere();
  parent.add(poles, heads);
}

/** Scatter trees on lawns, away from paths, roads and buildings. */
export function scatterTrees(areas: Area[], roads: Line[], paths: Line[], buildings: CollisionWorld, seed = 5): { x: number; z: number; s: number; conifer: boolean }[] {
  const r = rng(seed);
  const lanes = new CollisionWorld();
  for (const l of [...roads, ...paths]) for (let i = 0; i < l.pts.length - 1; i++) lanes.addWall(l.pts[i][0], l.pts[i][1], l.pts[i + 1][0], l.pts[i + 1][1]);
  const laneHalf = (l: Line) => l.width / 2;
  const maxHalf = Math.max(...roads.map(laneHalf), 2);
  const out: { x: number; z: number; s: number; conifer: boolean }[] = [];
  const SP = 11;
  for (const a of areas) {
    if (a.kind !== 'grass' && a.kind !== 'park' && a.kind !== 'garden') continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of a.poly[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let gx = x0; gx < x1; gx += SP) for (let gz = z0; gz < z1; gz += SP) {
      if (r.next() > (a.kind === 'park' ? 0.14 : 0.4)) continue;
      const x = gx + r.next() * SP, z = gz + r.next() * SP;
      if (!pointInRing(x, z, a.poly[0])) continue;
      const clearance = 3.2;
      const [px, pz] = lanes.pushOut(x, z, clearance + maxHalf * 0.5);
      if (px !== x || pz !== z) continue;
      const [bx, bz] = buildings.pushOut(x, z, 4.5);
      if (bx !== x || bz !== z) continue;
      out.push({ x, z, s: 0.8 + r.next() * 0.55, conifer: r.next() < 0.12 });
    }
  }
  return out;
}

/** Lamps along footpaths and sidewalks. */
export function lampSpots(paths: Line[], spacing = 42): [number, number][] {
  const out: [number, number][] = [];
  for (const p of paths) {
    if (p.kind !== 'sidewalk' && p.kind !== 'pedestrian' && !(p.kind === 'footway' && p.name)) continue;
    for (const s of along(p.pts, spacing, spacing * 0.4)) out.push([s.x - s.dz * (p.width / 2 + 0.35), s.z + s.dx * (p.width / 2 + 0.35)]);
  }
  return out;
}
