import * as THREE from 'three';
import { label } from '../../core/labels';
import { cap, MeshBuilder, orient, walls, wallMaterial, type WindowStyle } from '../buildings';
import type { Kit } from '../kit';
import type { Poly } from '../osm';

/**
 * Clip a ring to the half-plane `axis` > value (keep 'gt') or < value (keep 'lt').
 * Sutherland–Hodgman; fine for the mostly-orthogonal campus footprints.
 */
export function clipRing(ring: [number, number][], axis: 'x' | 'z', value: number, keep: 'gt' | 'lt'): [number, number][] {
  const k = axis === 'x' ? 0 : 1;
  const inside = (p: [number, number]) => (keep === 'gt' ? p[k] >= value : p[k] <= value);
  const out: [number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (value - a[k]) / (b[k] - a[k]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function rect(x0: number, z0: number, x1: number, z1: number): Poly {
  return [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]];
}

/** Extruded mass with procedural windows; optional parapet and roof cap. Solid for player and camera. */
export function mass(kit: Kit, poly: Poly, y0: number, y1: number, o: { wall: string; style?: WindowStyle; roof?: string; parapet?: { h: number; color: string }; solid?: boolean; vOffset?: number; glow?: number; windowColor?: string }) {
  const p = orient(poly);
  const mb = new MeshBuilder(), trim = new MeshBuilder();
  const style = o.style ?? 'punched';
  walls(mb, p, y0, y1, new THREE.Color(o.wall), style !== 'none', o.vOffset ?? 0);
  let top = y1;
  if (o.parapet) {
    walls(trim, p, y1, y1 + o.parapet.h, new THREE.Color(o.parapet.color), false);
    cap(trim, p, y1 + o.parapet.h, new THREE.Color(o.parapet.color));
    top += o.parapet.h;
  }
  if (o.roof !== undefined) cap(trim, p, y1 + 0.03, new THREE.Color(o.roof));
  if (y0 > 0) cap(trim, p, y0, new THREE.Color(o.wall), true);
  kit.batch.add(mb.geometry(), wallMaterial(style, o.glow ?? 0, o.windowColor));
  if (trim.pos.length) kit.batch.add(trim.geometry(), wallMaterial('none'));
  if (o.solid !== false) for (const r of p) kit.world.addPolygon(r, top);
}

export function sign(root: THREE.Object3D, text: string, x: number, y: number, z: number, scale = 1, sub?: string) {
  const s = label(text, { scale, sub });
  s.position.set(x, y, z);
  root.add(s);
  return s;
}

/** Glowing doorway panel facing +x/-x/+z/-z. Returns the mesh so callers can pulse it. */
export function glowDoor(root: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, facing: 'x+' | 'x-' | 'z+' | 'z-', color = '#FFCB05') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y + h / 2, z);
  m.rotation.y = { 'x+': Math.PI / 2, 'x-': -Math.PI / 2, 'z+': 0, 'z-': Math.PI }[facing];
  root.add(m);
  return m;
}
