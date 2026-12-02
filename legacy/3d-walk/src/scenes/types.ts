import type * as THREE from 'three';
import type { CollisionWorld } from '../world/collision';

export type SceneId = 'annarbor' | 'lobby' | 'detroit';

export type Zone = { x: number; z: number; r: number } | { x1: number; x2: number; z1: number; z2: number };

export interface Trigger {
  zone: Zone;
  /** Fires when the player walks into the zone (e.g. doorways). */
  onEnter?: () => void;
  /** Tour stop id: its card opens while the player is inside. */
  stopId?: string;
  /** Info card shown while inside (district intros, signage). */
  info?: { key: string; kicker: string; title: string; body: string; accent?: string };
  /** Interact action (E / big button), prompted while inside. */
  prompt?: string;
  action?: () => void;
}

export interface Spawn { x: number; z: number; yaw: number }

export interface Mood {
  sky: { top: string; horizon: string; bottom: string };
  fog: { color: string; near: number; far: number };
  hemi: { sky: string; ground: string; intensity: number };
  sun: { color: string; intensity: number; /** direction the light comes from */ dir: [number, number, number] };
  /** Shadow frustum half-size around the player, in metres. */
  shadowRadius?: number;
}

/** What scenes may ask of the game. */
export interface GameApi {
  travel(to: SceneId, spawn: string): void;
  toast(msg: string, ms?: number): void;
  /** Lock input and let the scene drive the player (e.g. riding the QLine). */
  setCutscene(on: boolean): void;
  readonly player: { x: number; z: number; yaw: number; teleport(x: number, z: number, yaw?: number): void; setVisible(on: boolean): void };
}

export interface GameScene {
  id: SceneId;
  root: THREE.Scene;
  world: CollisionWorld;
  mood: Mood;
  place: string;
  hint: string;
  spawns: Record<string, Spawn>;
  triggers: Trigger[];
  /** Interior ceiling height; the camera stays below it. */
  ceiling?: number;
  /** Ground height under (x, z); defaults to 0. */
  ground?(x: number, z: number): number;
  update?(dt: number, t: number): void;
  /** Called on enter so the scene can sync with stamps etc. */
  onEnter?(): void;
  /** Where the guide arrow should point (next stamp, or the QLine stop on the way to it). */
  guide?(x: number, z: number): { label: string; x: number; z: number } | null;
  /** Scene-specific place name for the HUD (e.g. which district of Detroit you are in). */
  placeAt?(x: number, z: number): string | null;
}

export function inZone(z: Zone, x: number, y: number): boolean {
  return 'r' in z ? Math.hypot(x - z.x, y - z.z) < z.r : x > z.x1 && x < z.x2 && y > z.z1 && y < z.z2;
}
