import * as THREE from 'three';
import { shinyMat } from '../../core/materials';
import type { GameApi, Trigger } from '../../scenes/types';
import type { CollisionWorld } from '../collision';
import type { Kit } from '../kit';
import type { Building, OsmWorld } from '../osm';
import { clipRing, glowDoor, mass, rect, sign } from './util';

export interface LandmarkCtx {
  kit: Kit;
  root: THREE.Scene;
  world: CollisionWorld;
  /** The OSM outline being replaced; builders fit themselves to it. */
  building: Building;
  triggers: Trigger[];
  game: GameApi;
  osm: OsmWorld;
  /** Per-frame hooks (pulsing doors etc.). */
  animate: ((t: number) => void)[];
}

export type LandmarkBuilder = (ctx: LandmarkCtx) => void;

const LIMESTONE = '#e6ddc9';
const LIMESTONE_TRIM = '#f4efe3';

/**
 * Michigan Union (Pond & Pond, 1919): orange brick with stone trim, a square tower over the
 * State Street entrance. Main mass follows the OSM outline; the tower sits on the east bay.
 */
const union: LandmarkBuilder = ({ kit, root, building }) => {
  mass(kit, building.poly, 0, 18, { wall: '#b4643f', roof: '#6b6660', parapet: { h: 0.9, color: '#eadfc8' } });
  // limestone string course and base
  mass(kit, building.poly, 0, 0.9, { wall: '#d8ccb2', style: 'none', solid: false });
  // tower over the entrance bay on State St (east face, z ≈ -40.7)
  const tx0 = -75.5, tx1 = -66.8, tz0 = -45.2, tz1 = -36.2;
  mass(kit, rect(tx0, tz0, tx1, tz1), 0, 31, { wall: '#ba6a44', roof: '#6b6660', parapet: { h: 1.2, color: LIMESTONE_TRIM }, vOffset: 0.3 });
  for (const y of [18, 24.5]) mass(kit, rect(tx0 - 0.25, tz0 - 0.25, tx1 + 0.25, tz1 + 0.25), y, y + 0.6, { wall: LIMESTONE_TRIM, style: 'none', solid: false });
  for (const [px, pz] of [[tx0, tz0], [tx0, tz1], [tx1, tz0], [tx1, tz1]]) {
    kit.box({ x: px, z: pz, w: 1.1, d: 1.1, h: 3.6, y: 31, mat: LIMESTONE_TRIM, solid: false });
    kit.geo(new THREE.ConeGeometry(0.75, 1.8, 4), LIMESTONE_TRIM, px, 35.5, pz, { rot: Math.PI / 4 });
  }
  // entrance arch, stone surround, terrace and steps toward State St
  kit.box({ x: tx1 + 0.15, z: -40.7, w: 0.3, d: 5.2, h: 7.2, mat: LIMESTONE_TRIM, solid: false });
  kit.box({ x: tx1 + 0.3, z: -40.7, w: 0.1, d: 3.4, h: 5.4, mat: '#2a2420', solid: false });
  for (let i = 0; i < 3; i++) kit.box({ x: tx1 + 1.2 + i * 1.1, z: -40.7, w: 1.1, d: 9 - i * 0.6, h: 0.45 - i * 0.15, mat: '#d8d0bf', solid: false, cast: false });
  sign(root, 'Michigan Union', -95, 25, -40, 1.1);
};

/**
 * UMMA. South: Alumni Memorial Hall (1910), Beaux-Arts in pale sandstone with paired columns
 * and a central entrance facing State St. North: the Frankel Wing (Allied Works, 2009) in
 * glass and stone with a cantilevered roof slab.
 */
const umma: LandmarkBuilder = ({ kit, root, world, building, triggers, game, animate }) => {
  const SPLIT = -83;
  const ring = building.poly[0];
  const amh = clipRing(ring, 'z', SPLIT, 'gt');
  const frankel = clipRing(ring, 'z', SPLIT, 'lt');
  const SAND = '#e3d3a4';
  // Alumni Memorial Hall: tall plain walls, base course, cornice and attic
  mass(kit, [amh], 0, 1.2, { wall: '#d2c08f', style: 'none' });
  mass(kit, [amh], 1.2, 13, { wall: SAND, style: 'none', solid: false });
  mass(kit, [amh], 13, 14, { wall: LIMESTONE_TRIM, style: 'none', solid: false });
  mass(kit, [clipRing(clipRing(amh, 'x', 12, 'gt'), 'x', 52, 'lt')], 14, 16.5, { wall: SAND, style: 'none', roof: '#8a8780', parapet: { h: 0.4, color: LIMESTONE_TRIM }, solid: false });
  world.addPolygon(amh, 16.5);
  // tall gallery windows on the west wings either side of the entrance bay
  for (const z of [-78.5, -75, -51.5, -48.5]) kit.box({ x: 13.2, z, w: 0.3, d: 1.6, h: 5.5, y: 4.5, mat: '#3d4f60', solid: false });
  // entrance bay: paired Doric columns, entablature, bronze doors, steps
  const colX = 7.3;
  for (const z of [-69.6, -67.5, -59.5, -57.4]) kit.column(colX, z, 9.6, 0.5, LIMESTONE_TRIM, 0.9);
  kit.box({ x: colX + 0.6, z: -63.5, w: 2.8, d: 16.2, h: 1.7, y: 10.5, mat: LIMESTONE_TRIM, solid: false });
  kit.box({ x: colX + 0.6, z: -63.5, w: 3, d: 16.6, h: 0.35, y: 12.2, mat: '#f8f4ea', solid: false });
  kit.box({ x: colX + 0.6, z: -63.5, w: 4, d: 17, h: 0.9, mat: '#d8d0bf', solid: false, cast: false });
  for (let i = 0; i < 3; i++) kit.box({ x: colX - 1.7 - i * 1, z: -63.5, w: 1, d: 10 - i, h: 0.6 - i * 0.2, mat: '#d8d0bf', solid: false, cast: false });
  kit.box({ x: 8.75, z: -63.5, w: 0.25, d: 4.6, h: 7.6, y: 0.9, mat: '#b9a57a', solid: false });
  const door = glowDoor(root, 8.6, 0.9, -63.5, 3.4, 5.6, 'x-');
  animate.push((t) => door.material.color.setHSL(0.13, 1, 0.5 + Math.sin(t * 3) * 0.1));
  // Frankel Wing: stone base, glass curtain, cantilevered roof slab toward State St
  mass(kit, [frankel], 0, 1, { wall: '#d6cfc2', style: 'none' });
  mass(kit, [frankel], 1, 13, { wall: '#e8e6e0', style: 'curtain', windowColor: '#6f93a8', solid: false });
  world.addPolygon(frankel, 14);
  mass(kit, [clipRing(frankel, 'x', 40, 'gt')], 13, 15.5, { wall: '#d9d3c5', style: 'none', roof: '#8a8780', solid: false });
  kit.box({ x: 18, z: -110, w: 26, d: 18, h: 1.1, y: 13, mat: '#d9d3c5', solid: false });
  kit.box({ x: 18, z: -110, w: 26.2, d: 18.2, h: 0.25, y: 12.85, mat: '#bfb8aa', solid: false });
  sign(root, 'UMMA', 30, 22, -63.5, 1.3, 'University of Michigan Museum of Art');
  const banner = (z: number, c: string) => kit.box({ x: 13.6, z, w: 0.15, d: 1.4, h: 4.5, y: 5.5, mat: c, solid: false });
  banner(-72.5, '#00274C'); banner(-54.5, '#FFCB05');
  triggers.push({ zone: { x1: 5.2, x2: 9.4, z1: -65.4, z2: -61.6 }, onEnter: () => game.travel('lobby', 'entry') });
};

/** Angell Hall (Albert Kahn, 1924): limestone, eight Doric columns on a raised portico facing State St. */
const angell: LandmarkBuilder = ({ kit, root, world, building }) => {
  const body = clipRing(building.poly[0], 'x', 9.8, 'gt');
  mass(kit, [body], 0, 1.4, { wall: '#d6ccb4', style: 'none' });
  mass(kit, [body], 1.4, 18, { wall: LIMESTONE, roof: '#8a8780', parapet: { h: 1, color: LIMESTONE_TRIM }, vOffset: 0.4, solid: false });
  world.addPolygon(body, 19);
  const z0 = -235.7, z1 = -193.6;
  // podium + steps
  kit.box({ x: 7, z: (z0 + z1) / 2, w: 5.8, d: z1 - z0, h: 2.4, mat: '#d8d0bf', cast: false });
  for (let i = 0; i < 4; i++) kit.box({ x: 3.6 - i * 0.9, z: (z0 + z1) / 2, w: 0.9, d: 24 - i * 1.5, h: 2.4 - (i + 1) * 0.55, mat: '#d8d0bf', solid: false, cast: false });
  const n = 8, span = 34;
  for (let i = 0; i < n; i++) kit.column(6.6, (z0 + z1) / 2 - span / 2 + (i * span) / (n - 1), 12.6, 0.72, LIMESTONE_TRIM, 2.4);
  // entablature and frieze over the colonnade
  kit.box({ x: 8.1, z: (z0 + z1) / 2, w: 3.7, d: z1 - z0 + 0.6, h: 2.6, y: 15.3, mat: LIMESTONE_TRIM, solid: false });
  kit.box({ x: 8.1, z: (z0 + z1) / 2, w: 4.1, d: z1 - z0 + 1, h: 0.5, y: 17.9, mat: '#f8f4ea', solid: false });
  // back wall of the portico with tall windows
  mass(kit, rect(9.6, z0, 9.9, z1), 2.4, 15.3, { wall: LIMESTONE, style: 'punched', vOffset: 0.2, solid: false });
  sign(root, 'Angell Hall', 30, 26, -214, 1);
};

/** The Diag's bronze block M, set where the diagonal walks meet (class of 1953 gift). */
export function blockM(kit: Kit, root: THREE.Object3D, x: number, z: number, triggers: Trigger[], game: GameApi) {
  kit.geo(new THREE.CylinderGeometry(2.1, 2.1, 0.06, 24), '#77746e', x, 0.18, z, { cast: false });
  const s = new THREE.Shape();
  // a block M, 2.4 m wide, drawn in the x/y plane then laid flat
  const pts: [number, number][] = [[-1.2, -1], [-0.7, -1], [-0.7, 0.25], [0, -0.45], [0.7, 0.25], [0.7, -1], [1.2, -1], [1.2, 1], [0.75, 1], [0, 0.2], [-0.75, 1], [-1.2, 1]];
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  kit.geo(g, shinyMat('#c9a24a', { metalness: 0.85, roughness: 0.3 }), x, 0.2, z, { cast: false, rot: Math.PI / 2 });
  sign(root, 'The Diag', x, 9, z + 6, 0.9);
  triggers.push({ zone: { x, z, r: 1.6 }, onEnter: () => game.toast("You stepped on the block M! Campus legend says doing that before your first blue-book exam means you'll fail it.", 5500) });
}

/** OSM id → hand-built replacement. */
export const LANDMARKS: Record<string, LandmarkBuilder> = {
  'way/154203582': union,
  'way/154202613': umma,
  'way/300676078': angell,
};
