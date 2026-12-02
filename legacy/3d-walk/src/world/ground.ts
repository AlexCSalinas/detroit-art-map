import * as THREE from 'three';
import type { Batch } from './batch';
import { pointInRing } from './collision';
import type { Area, Line, Poly } from './osm';
import { cap, orient } from './buildings';
import { MeshBuilder } from './buildings';

/** Layer heights (m). Separated enough, plus polygonOffset, to avoid z-fighting at distance. */
export const Y = { lot: 0.01, curb: 0.03, road: 0.05, mark: 0.065, grass: 0.12, path: 0.15 } as const;

const layerMats = new Map<string, THREE.MeshLambertMaterial>();
function layerMat(color: string, order: number) {
  const k = color + order;
  let m = layerMats.get(k);
  if (!m) layerMats.set(k, (m = new THREE.MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 })));
  return m;
}

export const GROUND_COLORS = {
  base: '#b7bd9c', lot: '#8f9094', plaza: '#d6cfbf', sidewalk: '#d3cec2', road: '#55575e', line: '#f2d34b', white: '#f4f4f0',
  grass: '#7db35a', park: '#8cbf63', garden: '#76ad55', flowerbed: '#b0874f', pitch: '#5fa04a', water: '#4f8fbf', path: '#ddd4bf', steps: '#c9c0aa',
};

/** Flat strip along a polyline at height y. Mitred joins, round-ish caps at the ends so junctions close. */
export function ribbon(pts: [number, number][], half: number, y: number, out: number[], caps = true) {
  const n = pts.length;
  if (n < 2) return;
  const nx: number[] = [], nz: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
    let dx = q[0] - p[0], dz = q[1] - p[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    let mx = -dz, mz = dx;
    if (i > 0 && i < n - 1) {
      // miter length from the angle between the incoming segment and the averaged direction
      const a = pts[i - 1], b = pts[i];
      const ix = b[0] - a[0], iz = b[1] - a[1], il = Math.hypot(ix, iz) || 1;
      const cos = Math.max(0.4, (-iz / il) * mx + (ix / il) * mz);
      mx /= cos; mz /= cos;
    }
    nx.push(mx * half); nz.push(mz * half);
  }
  for (let i = 0; i < n - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const l0 = [ax + nx[i], y, az + nz[i]], r0 = [ax - nx[i], y, az - nz[i]];
    const l1 = [bx + nx[i + 1], y, bz + nz[i + 1]], r1 = [bx - nx[i + 1], y, bz - nz[i + 1]];
    pushQuadUp(out, l0, r0, r1, l1);
  }
  if (caps) for (const i of [0, n - 1]) disc(pts[i][0], pts[i][1], half, y, out);
}

function disc(x: number, z: number, r: number, y: number, out: number[], sides = 8) {
  for (let k = 0; k < sides; k++) {
    const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
    pushTriUp(out, [x, y, z], [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r]);
  }
}

function pushTriUp(out: number[], a: number[], b: number[], c: number[]) {
  const cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  if (cy < 0) out.push(...a, ...c, ...b); else out.push(...a, ...b, ...c);
}
function pushQuadUp(out: number[], a: number[], b: number[], c: number[], d: number[]) { pushTriUp(out, a, b, c); pushTriUp(out, a, c, d); }

/** Points every `step` metres along a polyline with their direction. */
export function along(pts: [number, number][], step: number, start = step / 2): { x: number; z: number; dx: number; dz: number }[] {
  const res: { x: number; z: number; dx: number; dz: number }[] = [];
  let carry = start;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    let s = carry;
    for (; s < L; s += step) res.push({ x: ax + dx * s, z: az + dz * s, dx, dz });
    carry = s - L;
  }
  return res;
}

function flatGeo(posArr: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  const nor = new Float32Array(posArr.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/** Big chunked ground slab so it can be culled. */
function baseGround(batch: Batch, x0: number, x1: number, z0: number, z1: number, color: string) {
  const step = 200;
  for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
    const g = new THREE.PlaneGeometry(Math.min(step, x1 - x), Math.min(step, z1 - z));
    g.rotateX(-Math.PI / 2);
    g.translate(x + Math.min(step, x1 - x) / 2, 0, z + Math.min(step, z1 - z) / 2);
    batch.add(g, layerMat(color, 0), undefined, { cast: false });
  }
}

export interface GroundIndex { height(x: number, z: number): number }

/** Raised slab (top + low sides) for grass and beds. */
function slab(poly: Poly, top: number, color: string, batch: Batch, order: number) {
  const mb = new MeshBuilder();
  const c = new THREE.Color(color);
  const o = orient(poly);
  cap(mb, o, top, c);
  // curb sides, slightly darker
  const side = c.clone().multiplyScalar(0.8);
  for (const r of o) for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    mb.quad([ax, 0, az], [ax, top, az], [bx, top, bz], [bx, 0, bz], [[0, 0], [0, 0], [0, 0], [0, 0]], side);
  }
  const g = mb.geometry();
  g.deleteAttribute('uv');
  batch.add(g, vertexLayer(order), undefined, { cast: false });
}
const vmats = new Map<number, THREE.MeshLambertMaterial>();
function vertexLayer(order: number) {
  let m = vmats.get(order);
  if (!m) vmats.set(order, (m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 })));
  return m;
}

export function addGround(batch: Batch, roads: Line[], paths: Line[], areas: Area[], extent: { minX: number; maxX: number; minZ: number; maxZ: number }, opts: { base?: string; sidewalk?: string; road?: string } = {}): GroundIndex {
  baseGround(batch, extent.minX - 150, extent.maxX + 150, extent.minZ - 150, extent.maxZ + 150, opts.base ?? GROUND_COLORS.base);

  // flat lots and plazas
  const lots: Record<string, number[]> = {};
  for (const a of areas) {
    if (a.kind !== 'parking' && a.kind !== 'plaza' && a.kind !== 'water') continue;
    const mb = new MeshBuilder();
    cap(mb, orient(a.poly), a.kind === 'water' ? Y.lot - 0.005 : Y.lot, new THREE.Color());
    (lots[a.kind] ??= []).push(...mb.pos);
  }
  const lotColor = { parking: GROUND_COLORS.lot, plaza: GROUND_COLORS.plaza, water: GROUND_COLORS.water } as Record<string, string>;
  for (const [k, arr] of Object.entries(lots)) batch.add(flatGeo(arr), layerMat(lotColor[k], 1), undefined, { cast: false });

  // roads: sidewalk band underneath, asphalt, centre lines
  const curb: number[] = [], asphalt: number[] = [], yellow: number[] = [], white: number[] = [];
  for (const r of roads) {
    const half = r.width / 2;
    if (r.kind !== 'service') ribbon(r.pts, half + 2.6, Y.curb, curb);
    ribbon(r.pts, half, Y.road, asphalt);
    if (r.kind === 'primary' || r.kind === 'secondary') {
      for (const off of [-0.14, 0.14]) ribbon(offsetLine(r.pts, off), 0.06, Y.mark, yellow, false);
    } else if (r.kind === 'tertiary') {
      for (const p of along(r.pts, 6)) ribbon([[p.x - p.dx * 1.5, p.z - p.dz * 1.5], [p.x + p.dx * 1.5, p.z + p.dz * 1.5]], 0.07, Y.mark, white, false);
    }
  }
  batch.add(flatGeo(curb), layerMat(opts.sidewalk ?? GROUND_COLORS.sidewalk, 2), undefined, { cast: false });
  batch.add(flatGeo(asphalt), layerMat(opts.road ?? GROUND_COLORS.road, 3), undefined, { cast: false });

  // footpaths; crossings become zebra stripes on the asphalt instead
  const path: number[] = [], steps: number[] = [];
  for (const p of paths) {
    if (p.kind === 'crossing') {
      for (const s of along(p.pts, 0.9)) {
        const nx = -s.dz, nz = s.dx;
        ribbon([[s.x - nx * 1.5, s.z - nz * 1.5], [s.x + nx * 1.5, s.z + nz * 1.5]], 0.22, Y.mark, white, false);
      }
      continue;
    }
    ribbon(p.pts, p.width / 2, Y.path, p.kind === 'steps' ? steps : path);
  }

  // raised grass and beds
  for (const a of areas) {
    if (a.kind === 'parking' || a.kind === 'plaza' || a.kind === 'water') continue;
    const top = a.kind === 'park' ? Y.grass - 0.04 : a.kind === 'flowerbed' ? Y.grass + 0.06 : Y.grass;
    slab(a.poly, top, GROUND_COLORS[a.kind], batch, a.kind === 'park' ? 4 : 5);
  }
  batch.add(flatGeo(path), layerMat(GROUND_COLORS.path, 7), undefined, { cast: false });
  if (steps.length) batch.add(flatGeo(steps), layerMat(GROUND_COLORS.steps, 7), undefined, { cast: false });
  batch.add(flatGeo(yellow), layerMat(GROUND_COLORS.line, 6), undefined, { cast: false });
  batch.add(flatGeo(white), layerMat(GROUND_COLORS.white, 6), undefined, { cast: false });

  return groundIndex(areas.filter((a) => a.kind !== 'parking' && a.kind !== 'plaza' && a.kind !== 'water'));
}

function offsetLine(pts: [number, number][], d: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - (dz / l) * d, p[1] + (dx / l) * d];
  });
}

/** Grid lookup for "am I standing on raised grass?" */
function groundIndex(areas: Area[]): GroundIndex {
  const CELL = 24;
  const grid = new Map<string, number[]>();
  areas.forEach((a, i) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of a.poly[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const k = cx + ',' + cz;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    }
  });
  return {
    height(x, z) {
      const list = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
      if (!list) return 0;
      let h = 0;
      for (const i of list) {
        const a = areas[i];
        if (a.kind === 'park') continue; // parks sit almost flush; the grass inside them is raised
        if (pointInRing(x, z, a.poly[0]) && !a.poly.slice(1).some((hole) => pointInRing(x, z, hole))) h = Math.max(h, Y.grass);
      }
      return h;
    },
  };
}
