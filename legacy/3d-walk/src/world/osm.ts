import { pointInRing, type Ring } from './collision';
import type { Projection } from './projection';

/** One polygon: outer ring followed by holes, in local metres. Rings are open (no repeated first point). */
export type Poly = [number, number][][];

export type Palette = 'brick' | 'limestone' | 'sandstone' | 'concrete' | 'glass' | 'siding' | 'storefront';

export interface Building {
  id: string;
  name?: string;
  kind: string;
  poly: Poly;
  height: number;
  minHeight: number;
  palette: Palette;
  /** Pitched roof (houses), built over the footprint's oriented box. */
  gable: boolean;
  /** Outline that has building:part children; drawn by its parts, still solid. */
  hasParts: boolean;
  isPart: boolean;
}

export interface Line { id: string; pts: [number, number][]; kind: string; name?: string; width: number }
export interface Area { id: string; name?: string; poly: Poly; kind: 'grass' | 'park' | 'garden' | 'flowerbed' | 'water' | 'parking' | 'plaza' | 'pitch' }
export interface PointFeature { id: string; x: number; z: number; tags: Record<string, string> }

export interface OsmWorld {
  buildings: Building[];
  roads: Line[];
  paths: Line[];
  areas: Area[];
  trees: [number, number][];
  lamps: [number, number][];
  points: PointFeature[];
}

type Feature = { id: string; properties: Record<string, string>; geometry: { type: string; coordinates: any } };

const ROAD_WIDTH: Record<string, number> = {
  primary: 13, primary_link: 7, secondary: 11, tertiary: 9, residential: 7.5, unclassified: 7, service: 4.5, living_street: 6,
};
const PATH_WIDTH: Record<string, number> = { footway: 2.2, pedestrian: 5, cycleway: 2.2, path: 1.8, steps: 2.4 };

const LEVEL = 3.5;
const DEFAULT_HEIGHT: Record<string, number> = {
  house: 7.5, detached: 7.5, residential: 10, apartments: 13, dormitory: 18, university: 16, retail: 9, commercial: 11, office: 14,
  church: 14, parking: 12, garage: 3.2, shed: 3, service: 4, construction: 3, government: 12, library: 18, transportation: 6, bus_station: 6,
};

function num(v?: string): number | undefined {
  if (!v) return undefined;
  const n = parseFloat(v.replace(',', '.'));
  if (Number.isNaN(n)) return undefined;
  return /ft|'/.test(v) ? n * 0.3048 : n;
}

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

function palette(p: Record<string, string>, height: number, id: string): Palette {
  const m = p['building:material'];
  if (m === 'brick') return 'brick';
  if (m === 'stone' || m === 'limestone') return 'limestone';
  if (m === 'glass') return 'glass';
  if (m === 'concrete') return 'concrete';
  const b = p.building ?? p['building:part'] ?? 'yes';
  const h = hash(id) % 100;
  switch (b) {
    case 'house': case 'detached': return 'siding';
    case 'residential': return h < 50 ? 'siding' : 'brick';
    case 'retail': case 'commercial': return h < 70 ? 'storefront' : 'brick';
    case 'parking': case 'garage': case 'service': case 'construction': return 'concrete';
    case 'church': return 'sandstone';
    case 'apartments': case 'dormitory': return height > 30 ? (h < 60 ? 'concrete' : 'glass') : h < 70 ? 'brick' : 'concrete';
    case 'university': case 'library': case 'government': return height > 30 ? (h < 35 ? 'glass' : h < 70 ? 'concrete' : 'brick') : h < 48 ? 'limestone' : h < 92 ? 'brick' : 'glass';
    default: return height > 30 ? (h < 50 ? 'glass' : 'concrete') : h < 55 ? 'brick' : h < 80 ? 'storefront' : 'concrete';
  }
}

function heightOf(p: Record<string, string>): { h: number; min: number } {
  const b = p.building ?? p['building:part'] ?? 'yes';
  const levels = num(p['building:levels']);
  const roofLevels = num(p['roof:levels']) ?? 0;
  let h = num(p.height) ?? (levels !== undefined ? (levels + roofLevels) * LEVEL : DEFAULT_HEIGHT[b] ?? 10);
  // Some outlines carry a stale height tag far below their level count (the Union says 15 m for 7 levels).
  if (levels !== undefined && num(p.height) !== undefined && h < levels * 2.6) h = levels * LEVEL;
  const min = num(p.min_height) ?? (num(p['building:min_level']) ?? 0) * LEVEL;
  return { h: Math.max(h, min + 2.5), min };
}

function polysOf(g: Feature['geometry'], proj: Projection): Poly[] {
  const conv = (ring: [number, number][]) => {
    const r = ring.map(([lon, lat]) => proj.toLocal(lon, lat));
    if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
    return r;
  };
  if (g.type === 'Polygon') return [g.coordinates.map(conv)];
  if (g.type === 'MultiPolygon') return g.coordinates.map((p: any) => p.map(conv));
  return [];
}

export function centroid(r: Ring): [number, number] {
  let x = 0, z = 0;
  for (const p of r) { x += p[0]; z += p[1]; }
  return [x / r.length, z / r.length];
}

export function parseOsm(gj: { features: Feature[] }, proj: Projection): OsmWorld {
  const out: OsmWorld = { buildings: [], roads: [], paths: [], areas: [], trees: [], lamps: [], points: [] };
  for (const f of gj.features) {
    const p = f.properties, g = f.geometry;
    if (p.building || p['building:part']) {
      const b = p.building ?? p['building:part'];
      if (b === 'bridge' || p.building === 'roof' && !p['building:part']) {
        if (b === 'roof') for (const poly of polysOf(g, proj)) out.buildings.push({ id: f.id, kind: 'roof', poly, height: 4, minHeight: 3.4, palette: 'concrete', gable: false, hasParts: false, isPart: false });
        continue;
      }
      if (p.layer && +p.layer < 0) continue;
      const { h, min } = heightOf(p);
      for (const poly of polysOf(g, proj)) {
        const kind = b === 'yes' ? 'yes' : b;
        out.buildings.push({
          id: f.id, name: p.name, kind, poly, height: h, minHeight: min,
          palette: palette(p, h, f.id),
          gable: ['house', 'detached', 'garage', 'shed'].includes(kind) || p['roof:shape'] === 'gabled' && h < 14,
          hasParts: false, isPart: !!p['building:part'],
        });
      }
      continue;
    }
    if (g.type === 'LineString' && p.highway) {
      if (p.tunnel === 'yes' || p.indoor === 'yes' || p.highway === 'construction' || p.highway === 'elevator' || (p.layer && +p.layer < 0)) continue;
      const pts = g.coordinates.map(([lon, lat]: [number, number]) => proj.toLocal(lon, lat));
      const lanes = num(p.lanes);
      if (ROAD_WIDTH[p.highway]) {
        const width = num(p.width) ?? (lanes ? Math.max(lanes * 3.3, 6) : ROAD_WIDTH[p.highway]);
        out.roads.push({ id: f.id, pts, kind: p.highway, name: p.name, width });
      } else if (PATH_WIDTH[p.highway]) {
        const kind = p.footway === 'crossing' ? 'crossing' : p.footway === 'sidewalk' ? 'sidewalk' : p.highway;
        out.paths.push({ id: f.id, pts, kind, name: p.name, width: num(p.width) ?? PATH_WIDTH[p.highway] });
      }
      continue;
    }
    if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
      const lu = p.landuse, le = p.leisure, na = p.natural;
      let kind: Area['kind'] | null = null;
      if (lu === 'grass' || lu === 'recreation_ground' || lu === 'village_green' || lu === 'meadow' || na === 'grassland' || na === 'scrub') kind = 'grass';
      else if (le === 'park') kind = 'park';
      else if (le === 'garden') kind = 'garden';
      else if (lu === 'flowerbed') kind = 'flowerbed';
      else if (le === 'pitch' || le === 'playground') kind = 'pitch';
      else if (na === 'water' || lu === 'basin' || lu === 'reservoir') kind = 'water';
      else if (p.amenity === 'parking') kind = 'parking';
      else if (p.highway === 'pedestrian' || (p.area === 'yes' && p.highway)) kind = 'plaza';
      if (kind) for (const poly of polysOf(g, proj)) out.areas.push({ id: f.id, name: p.name, poly, kind });
      continue;
    }
    if (g.type === 'Point') {
      const [x, z] = proj.toLocal(g.coordinates[0], g.coordinates[1]);
      if (p.natural === 'tree') out.trees.push([x, z]);
      else if (p.highway === 'street_lamp') out.lamps.push([x, z]);
      else out.points.push({ id: f.id, x, z, tags: p });
    }
  }
  // Outlines with parts are drawn by their parts.
  const parts = out.buildings.filter((b) => b.isPart).map((b) => centroid(b.poly[0]));
  for (const b of out.buildings) {
    if (b.isPart) continue;
    b.hasParts = parts.some(([x, z]) => pointInRing(x, z, b.poly[0]));
  }
  return out;
}
