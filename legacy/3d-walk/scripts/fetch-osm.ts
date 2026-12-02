/**
 * One-time fetch of OpenStreetMap data around the Michigan Union and UMMA.
 * Writes public/data/annarbor.geojson; the game only ever loads that static file.
 *
 *   npm run fetch-osm                 # default bbox
 *   npm run fetch-osm -- 42.271,-83.747,42.280,-83.733
 *
 * Data © OpenStreetMap contributors, ODbL. Keep the attribution in the UI.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import osmtogeojson from 'osmtogeojson';

const DEFAULT_BBOX = [42.271, -83.747, 42.28, -83.733]; // south, west, north, east
const bbox = process.argv[2]?.split(',').map(Number) ?? DEFAULT_BBOX;
if (bbox.length !== 4 || bbox.some(Number.isNaN)) throw new Error('bbox must be south,west,north,east');
const B = bbox.join(',');

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

// Things the renderer understands. Anything else is dropped to keep the file small.
const query = `
[out:json][timeout:120];
(
  way["building"](${B}); relation["building"](${B});
  way["building:part"](${B});
  way["highway"](${B});
  way["landuse"](${B}); relation["landuse"](${B});
  way["leisure"](${B}); relation["leisure"](${B});
  way["natural"](${B}); relation["natural"](${B});
  node["natural"="tree"](${B});
  way["amenity"~"parking|university|college"](${B});
  way["waterway"](${B}); way["water"](${B});
  node["highway"="street_lamp"](${B});
  node["memorial"](${B}); node["historic"](${B}); node["tourism"="artwork"](${B});
);
out body;
>;
out skel qt;`;

const KEEP = new Set([
  'name', 'building', 'building:levels', 'building:min_level', 'min_height', 'height', 'roof:shape', 'roof:levels', 'building:part',
  'building:material', 'building:colour', 'roof:colour', 'roof:material', 'amenity', 'highway', 'footway', 'service', 'lanes', 'width',
  'oneway', 'surface', 'area', 'layer', 'bridge', 'tunnel', 'landuse', 'leisure', 'natural', 'waterway', 'water', 'historic', 'memorial',
  'leaf_type', 'denotation', 'operator', 'tourism', 'artwork_type', 'indoor', 'level', 'addr:street', 'addr:housenumber',
]);

async function overpass(q: string): Promise<unknown> {
  let lastErr: unknown;
  for (const url of ENDPOINTS) {
    try {
      console.log(`Querying ${url} …`);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'umma-to-detroit/0.1 (static campus game; one-time fetch)' },
        body: 'data=' + encodeURIComponent(q),
      });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${(await res.text()).slice(0, 200)}`);
      return await res.json();
    } catch (e) { lastErr = e; console.warn(`  failed: ${e instanceof Error ? e.message : e}`); }
  }
  throw lastErr;
}

const round = (c: unknown): unknown => (Array.isArray(c) ? (typeof c[0] === 'number' ? c.map((v: number) => Math.round(v * 1e7) / 1e7) : c.map(round)) : c);

const osm = await overpass(query);
const gj = osmtogeojson(osm, { flatProperties: true }) as GeoJSON.FeatureCollection;

const features = gj.features
  .filter((f) => f.geometry && Object.keys(f.properties ?? {}).some((k) => KEEP.has(k) && k !== 'name'))
  .map((f) => {
    const props: Record<string, string> = {};
    for (const [k, v] of Object.entries(f.properties ?? {})) if (KEEP.has(k)) props[k] = String(v);
    const g = f.geometry as GeoJSON.Geometry & { coordinates: unknown };
    return { type: 'Feature', id: String(f.id), properties: props, geometry: { type: g.type, coordinates: round(g.coordinates) } };
  });

const counts: Record<string, number> = {};
for (const f of features) {
  const p = f.properties;
  const k = p.building || p['building:part'] ? 'building' : p.highway ? 'highway' : p.natural === 'tree' ? 'tree' : p.landuse || p.leisure ? 'area' : 'other';
  counts[k] = (counts[k] ?? 0) + 1;
}

const out = {
  type: 'FeatureCollection',
  bbox: [bbox[1], bbox[0], bbox[3], bbox[2]],
  attribution: '© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright',
  fetched: new Date().toISOString(),
  features,
};
mkdirSync('public/data', { recursive: true });
const json = JSON.stringify(out);
writeFileSync('public/data/annarbor.geojson', json);
console.log(`Wrote public/data/annarbor.geojson: ${features.length} features (${(json.length / 1024).toFixed(0)} KB)`, counts);
