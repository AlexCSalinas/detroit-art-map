import * as THREE from 'three';
import { CollisionWorld, pointInRing } from '../world/collision';
import { Kit } from '../world/kit';
import { ANN_ARBOR } from '../world/projection';
import { parseOsm, centroid, type Building, type Line } from '../world/osm';
import { addBuildings } from '../world/buildings';
import { addGround } from '../world/ground';
import { addLamps, addTrees, lampSpots, scatterTrees } from '../world/props';
import { LANDMARKS, blockM } from '../world/landmarks';
import type { GameApi, GameScene, Trigger } from './types';

const DATA_URL = `${import.meta.env.BASE_URL}data/annarbor.geojson`;

export async function createAnnArbor(game: GameApi, onProgress?: (msg: string) => void): Promise<GameScene> {
  onProgress?.('Loading map data…');
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`map data ${res.status}`);
  const osm = parseOsm(await res.json(), ANN_ARBOR);
  onProgress?.('Raising buildings…');
  await new Promise((r) => setTimeout(r, 0));

  const root = new THREE.Scene();
  const world = new CollisionWorld();
  const kit = new Kit(root, world, 160);
  const triggers: Trigger[] = [];

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of osm.buildings) for (const [x, z] of b.poly[0]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  world.bounds = { minX: minX + 10, maxX: maxX - 10, minZ: minZ + 10, maxZ: maxZ - 10 };

  // Hand-built landmarks replace their OSM outline (keyed by OSM id).
  const skip = new Set(Object.keys(LANDMARKS));
  addBuildings(osm.buildings, kit.batch, world, { skip });
  const ground = addGround(kit.batch, osm.roads, osm.paths, osm.areas, { minX, maxX, minZ, maxZ });
  const animate: ((t: number) => void)[] = [];
  for (const b of osm.buildings) {
    const lm = LANDMARKS[b.id];
    if (lm) lm({ kit, root, world, building: b, triggers, game, osm, animate });
  }
  // Block M: OSM node 4960655779 (tourism=artwork), with its surveyed position as fallback.
  const m = osm.points.find((p) => p.id === 'node/4960655779') ?? { x: 167.9, z: -233 };
  blockM(kit, root, m.x, m.z, triggers, game);

  const trees = [
    ...osm.trees.map(([x, z]) => ({ x, z, s: 0.9 + ((x * 13 + z * 7) % 1 + 1) % 1 * 0.4, conifer: false })),
    ...scatterTrees(osm.areas, osm.roads, osm.paths, world),
  ];
  addTrees(root, trees, world);
  addLamps(root, [...osm.lamps, ...lampSpots(osm.paths)], world);
  kit.flush();

  const named = osm.buildings.filter((b) => b.name && !b.isPart);
  const streets = osm.roads.filter((r) => r.name);
  const parks = osm.areas.filter((a) => a.kind === 'park' && a.name);

  return {
    id: 'annarbor',
    root, world, triggers,
    place: 'Ann Arbor · Central Campus',
    hint: "Cross State Street to UMMA, the columned hall to the north-east, and walk through its front doors.",
    mood: {
      sky: { top: '#4f93d1', horizon: '#d7ecf7', bottom: '#b7bd9c' },
      fog: { color: '#d7ecf7', near: 120, far: 620 },
      hemi: { sky: '#e6f3ff', ground: '#8b9a6a', intensity: 1.55 },
      sun: { color: '#fff3df', intensity: 2.8, dir: [-0.55, 0.8, 0.4] },
      shadowRadius: 45,
    },
    // In front of the Union's State St entrance, camera behind (west), looking toward UMMA.
    spawns: { start: { x: -58, z: -44, yaw: -1.75 }, umma: { x: 2, z: -63.5, yaw: Math.PI / 2 } },
    ground: (x, z) => ground.height(x, z),
    update: (_dt, t) => animate.forEach((f) => f(t)),
    placeAt: (x, z) => `Ann Arbor · ${parks.find((a) => pointInRing(x, z, a.poly[0]))?.name ?? nearestName(x, z, named, streets)}`,
  };
}

/** HUD location: the building you're next to, else the nearest named street. */
function nearestName(x: number, z: number, buildings: Building[], streets: Line[]): string {
  for (const b of buildings) {
    const [cx, cz] = centroid(b.poly[0]);
    if (Math.abs(cx - x) > 140 || Math.abs(cz - z) > 140) continue;
    if (pointInRing(x, z, b.poly[0]) || distToRing(x, z, b.poly[0]) < 9) return b.name!;
  }
  let best = 'Central Campus', bd = 25;
  for (const s of streets) for (let i = 0; i < s.pts.length - 1; i++) {
    const d = segDist(x, z, s.pts[i], s.pts[i + 1]);
    if (d < bd) { bd = d; best = s.name!; }
  }
  return best;
}
function segDist(x: number, z: number, a: [number, number], b: [number, number]) {
  const ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / L2));
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
}
function distToRing(x: number, z: number, r: [number, number][]) {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i], r[(i + 1) % r.length]));
  return d;
}

