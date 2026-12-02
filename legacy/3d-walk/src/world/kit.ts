import * as THREE from 'three';
import { flatMat } from '../core/materials';
import { Batch } from './batch';
import type { CollisionWorld } from './collision';

type MatLike = THREE.Material | string;
const asMat = (m: MatLike) => (typeof m === 'string' ? flatMat(m) : m);

export interface BoxSpec { x: number; z: number; w: number; d: number; h: number; y?: number; rot?: number; mat: MatLike; solid?: boolean; cast?: boolean }

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const tmp = new THREE.Object3D();

/** Helpers for hand-built scenes: static geometry goes into a Batch, solids into the CollisionWorld. */
export class Kit {
  readonly batch: Batch;
  constructor(readonly root: THREE.Object3D, readonly world: CollisionWorld, tileSize = 0) { this.batch = new Batch(tileSize); }

  private place(x: number, y: number, z: number, sx: number, sy: number, sz: number, rot = 0, rx = 0, rz = 0) {
    tmp.position.set(x, y, z); tmp.rotation.set(rx, rot, rz); tmp.scale.set(sx, sy, sz); tmp.updateMatrix();
    return tmp.matrix;
  }

  box(s: BoxSpec) {
    const y = s.y ?? 0;
    this.batch.add(unitBox, asMat(s.mat), this.place(s.x, y + s.h / 2, s.z, s.w, s.h, s.d, s.rot ?? 0), { cast: s.cast ?? true });
    if (s.solid !== false) this.world.addBox(s.x, s.z, s.w, s.d, s.rot ?? 0, y + s.h);
  }

  /** Ground decal slab (no collision). */
  flat(x: number, z: number, w: number, d: number, mat: MatLike, y = 0.02, rot = 0, thick = 0.1) {
    this.batch.add(unitBox, asMat(mat), this.place(x, y - thick / 2, z, w, thick, d, rot), { cast: false });
  }

  /** Any geometry placed at a transform. */
  geo(g: THREE.BufferGeometry, mat: MatLike, x: number, y: number, z: number, opts: { rot?: number; rx?: number; rz?: number; scale?: number | [number, number, number]; cast?: boolean } = {}) {
    const sc = opts.scale ?? 1;
    const [sx, sy, sz] = typeof sc === 'number' ? [sc, sc, sc] : sc;
    this.batch.add(g, asMat(mat), this.place(x, y, z, sx, sy, sz, opts.rot ?? 0, opts.rx ?? 0, opts.rz ?? 0), { cast: opts.cast ?? true });
  }

  column(x: number, z: number, h: number, r: number, mat: MatLike, y = 0, solid = true) {
    this.geo(new THREE.CylinderGeometry(r * 0.88, r, h, 10), mat, x, y + h / 2, z);
    this.geo(unitBox, mat, x, y + h + 0.15, z, { scale: [r * 2.6, 0.3, r * 2.6] });
    this.geo(unitBox, mat, x, y + 0.15, z, { scale: [r * 2.6, 0.3, r * 2.6] });
    if (solid) this.world.addCircle(x, z, r, y + h, 8);
  }

  flush() { return this.batch.flush(this.root); }
}
