import type { CollisionWorld } from '../world/collision';

export const WALK = 6;
export const RUN = 12;
const RADIUS = 0.4;

/** Ground-plane kinematics: camera-relative movement, acceleration, collision slide. */
export class Controller {
  x = 0;
  z = 0;
  y = 0;
  /** Facing (radians, atan2(dx, dz) convention). */
  facing = 0;
  vx = 0;
  vz = 0;

  get speed() { return Math.hypot(this.vx, this.vz); }

  teleport(x: number, z: number, facing = this.facing) {
    this.x = x; this.z = z; this.facing = facing; this.vx = this.vz = 0;
  }

  update(dt: number, move: { x: number; y: number }, run: boolean, camYaw: number, world: CollisionWorld, ground?: (x: number, z: number) => number) {
    const top = run ? RUN : WALK;
    // camera looks along -(sin yaw, cos yaw); forward is away from the camera
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const tx = (fx * move.y + rx * move.x) * top, tz = (fz * move.y + rz * move.x) * top;
    const k = 1 - Math.exp(-dt * (move.x || move.y ? 10 : 14));
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;
    if (this.speed > 0.05) {
      const [nx, nz] = world.move(this.x, this.z, this.vx * dt, this.vz * dt, RADIUS);
      // keep velocity honest when sliding along walls
      if (dt > 0) { this.vx = (nx - this.x) / dt; this.vz = (nz - this.z) / dt; }
      this.x = nx; this.z = nz;
      const want = Math.atan2(this.vx, this.vz);
      let d = want - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * (1 - Math.exp(-dt * 12));
    } else { this.vx = this.vz = 0; }
    const g = ground ? ground(this.x, this.z) : 0;
    this.y += (g - this.y) * (1 - Math.exp(-dt * 20));
  }
}
