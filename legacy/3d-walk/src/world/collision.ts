/**
 * 2D collision world on the ground plane (x east, z south). Every obstacle is a set of edges
 * with a height, so the same data drives player push-out (circle vs edges) and the camera's
 * 2.5D occlusion ray. Edges live in a uniform grid so queries touch only nearby cells.
 */

const CELL = 8;

interface Edge { ax: number; az: number; bx: number; bz: number; h: number }

export type Ring = ReadonlyArray<readonly [number, number]>;

export class CollisionWorld {
  private edges: Edge[] = [];
  private grid = new Map<number, number[]>();
  /** Hard walkable bounds; the player is clamped inside. */
  bounds = { minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4 };

  private key(cx: number, cz: number) { return (cx + 32768) * 65536 + (cz + 32768); }

  private addEdge(e: Edge) {
    const i = this.edges.push(e) - 1;
    const x0 = Math.floor(Math.min(e.ax, e.bx) / CELL), x1 = Math.floor(Math.max(e.ax, e.bx) / CELL);
    const z0 = Math.floor(Math.min(e.az, e.bz) / CELL), z1 = Math.floor(Math.max(e.az, e.bz) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = this.key(cx, cz);
      let list = this.grid.get(k);
      if (!list) this.grid.set(k, (list = []));
      list.push(i);
    }
  }

  /** Closed polygon (first point need not repeat). */
  addPolygon(ring: Ring, height = 1e3) {
    const n = ring.length;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      this.addEdge({ ax: a[0], az: a[1], bx: b[0], bz: b[1], h: height });
    }
  }

  /** Open wall segment (e.g. a fence or the side of a doorway). */
  addWall(ax: number, az: number, bx: number, bz: number, height = 1e3) {
    this.addEdge({ ax, az, bx, bz, h: height });
  }

  /** Oriented rectangle centred at (x,z), rotated by `rot` around +y. */
  addBox(x: number, z: number, w: number, d: number, rot = 0, height = 1e3) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const pts: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    // three.js rotation.y maps local (x,z) to (x c + z s, -x s + z c)
    this.addPolygon(pts.map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c] as [number, number]), height);
  }

  addCircle(x: number, z: number, r: number, height = 1e3, sides = 8) {
    const pts: [number, number][] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
    }
    this.addPolygon(pts, height);
  }

  private near(x0: number, z0: number, x1: number, z1: number, out: Set<number>) {
    out.clear();
    const cx0 = Math.floor(Math.min(x0, x1) / CELL), cx1 = Math.floor(Math.max(x0, x1) / CELL);
    const cz0 = Math.floor(Math.min(z0, z1) / CELL), cz1 = Math.floor(Math.max(z0, z1) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const list = this.grid.get(this.key(cx, cz));
      if (list) for (const i of list) out.add(i);
    }
    return out;
  }

  private scratch = new Set<number>();

  /**
   * Move a circle of radius r from (x,z) by (dx,dz), sliding along walls. Substeps keep fast
   * movement from tunnelling through thin footprints.
   */
  move(x: number, z: number, dx: number, dz: number, r: number): [number, number] {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
    for (let s = 0; s < steps; s++) {
      x += dx / steps; z += dz / steps;
      [x, z] = this.pushOut(x, z, r);
    }
    const b = this.bounds;
    return [Math.min(b.maxX, Math.max(b.minX, x)), Math.min(b.maxZ, Math.max(b.minZ, z))];
  }

  pushOut(x: number, z: number, r: number): [number, number] {
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const i of this.near(x - r, z - r, x + r, z + r, this.scratch)) {
        const e = this.edges[i];
        const ex = e.bx - e.ax, ez = e.bz - e.az;
        const L2 = ex * ex + ez * ez;
        let t = ((x - e.ax) * ex + (z - e.az) * ez) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = e.ax + ex * t, pz = e.az + ez * t;
        let nx = x - px, nz = z - pz;
        const d = Math.hypot(nx, nz);
        if (d >= r) continue;
        if (d < 1e-6) { nx = -ez; nz = ex; } // exactly on the edge: push along its normal
        const k = (r - d) / (Math.hypot(nx, nz) || 1);
        x += nx * k; z += nz * k;
        moved = true;
      }
      if (!moved) break;
    }
    return [x, z];
  }

  /**
   * First hit along the 3D segment A→B against extruded edges. Returns t in [0,1]
   * (1 = clear). Used by the follow camera to pull in before it clips into a building.
   */
  raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    let best = 1;
    const rx = bx - ax, rz = bz - az;
    for (const i of this.near(ax, az, bx, bz, this.scratch)) {
      const e = this.edges[i];
      const sx = e.bx - e.ax, sz = e.bz - e.az;
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = e.ax - ax, qz = e.az - az;
      const t = (qx * sz - qz * sx) / den;
      const u = (qx * rz - qz * rx) / den;
      if (t < 0 || t >= best || u < 0 || u > 1) continue;
      if (ay + (by - ay) * t < e.h) best = t;
    }
    return best;
  }
}

/** Even-odd point-in-polygon test. */
export function pointInRing(x: number, z: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
