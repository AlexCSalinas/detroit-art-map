import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Collects static meshes and merges them into one mesh per material (and per spatial tile,
 * so frustum culling still works across a 1 km map). Call `flush` once when building is done.
 */
export class Batch {
  private groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; tile: string }>();

  constructor(private tileSize = 0) {}

  add(geo: THREE.BufferGeometry, mat: THREE.Material, matrix?: THREE.Matrix4, opts: { cast?: boolean; receive?: boolean } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const keepUv = !!mat.userData.keepUv || ('map' in mat && (mat as THREE.MeshLambertMaterial).map != null);
    for (const name of Object.keys(g.attributes)) {
      if (name === 'position' || name === 'normal' || (name === 'uv' && keepUv) || name === 'color') continue;
      g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const cast = opts.cast ?? true, receive = opts.receive ?? true;
    let tile = '';
    if (this.tileSize) {
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      tile = `${Math.floor(c.x / this.tileSize)},${Math.floor(c.z / this.tileSize)}`;
    }
    const key = `${mat.uuid}|${cast}|${receive}|${tile}|${g.attributes.color ? 'c' : ''}`;
    let grp = this.groups.get(key);
    if (!grp) this.groups.set(key, (grp = { mat, geos: [], cast, receive, tile }));
    grp.geos.push(g);
    return this;
  }

  /** Convenience: add an existing mesh (uses its world transform from position/rotation/scale). */
  addMesh(m: THREE.Mesh, opts?: { cast?: boolean; receive?: boolean }) {
    m.updateMatrixWorld(true);
    return this.add(m.geometry, m.material as THREE.Material, m.matrixWorld, { cast: opts?.cast ?? m.castShadow, receive: opts?.receive ?? m.receiveShadow });
  }

  flush(parent: THREE.Object3D): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const g of this.groups.values()) {
      const merged = mergeGeometries(g.geos, false);
      g.geos.forEach((x) => x.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, g.mat);
      mesh.castShadow = g.cast;
      mesh.receiveShadow = g.receive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      out.push(mesh);
    }
    this.groups.clear();
    return out;
  }
}
