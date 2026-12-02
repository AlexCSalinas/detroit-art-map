import * as THREE from 'three';
import type { CollisionWorld } from '../world/collision';

const PIVOT_Y = 1.7;
const MIN_PITCH = -0.15, MAX_PITCH = 1.2;

/**
 * Third-person orbit camera. Occlusion uses the collision world's extruded footprints
 * (a 2.5D raycast) instead of triangle raycasts, so it costs almost nothing on phones.
 */
export class FollowCamera {
  yaw = 0;
  pitch = 0.28;
  distance = 8;
  private current = 8;
  private target = new THREE.Vector3();
  private smoothed = new THREE.Vector3();

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  snap(x: number, y: number, z: number, yaw?: number) {
    if (yaw !== undefined) this.yaw = yaw;
    this.smoothed.set(x, y + PIVOT_Y, z);
    this.current = this.distance;
  }

  rotate(dx: number, dy: number) {
    this.yaw -= dx * 0.0055;
    this.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, this.pitch + dy * 0.004));
  }

  update(dt: number, x: number, y: number, z: number, world: CollisionWorld, ceiling = Infinity) {
    this.target.set(x, y + PIVOT_Y, z);
    this.smoothed.lerp(this.target, 1 - Math.exp(-dt * 18));
    const p = this.smoothed;
    const cp = Math.cos(this.pitch);
    const dx = Math.sin(this.yaw) * cp, dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * cp;
    const D = this.distance + 0.4;
    const t = world.raycast(p.x, p.y, p.z, p.x + dx * D, p.y + dy * D, p.z + dz * D);
    const want = Math.max(1.2, t * D - 0.4);
    // pull in instantly, ease back out
    this.current = want < this.current ? want : this.current + (want - this.current) * (1 - Math.exp(-dt * 3));
    const d = this.current;
    this.cam.position.set(p.x + dx * d, Math.min(ceiling, Math.max(p.y + dy * d, 0.3)), p.z + dz * d);
    this.cam.lookAt(p.x, p.y + 0.25, p.z);
  }
}
