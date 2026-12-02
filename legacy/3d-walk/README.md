# UMMA → Detroit

A browser game: walk the University of Michigan's Central Campus at 1:1 scale (built from OpenStreetMap), step through UMMA's front doors, and take a five-stop Detroit art tour that ends in a Detroit Art Passport. Runs on desktop and mobile web; plain static site.

Stack: Vite + TypeScript + Three.js (0.187). No React: the game is one imperative render loop with a small DOM overlay, so React Three Fiber would add a reconciler without simplifying anything.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + static build into dist/
npm run preview    # serve dist/
npm run smoke      # headless Chrome run-through (needs `npm run dev` running); screenshots in .smoke/
```

`npm run smoke -- <url> <outDir> [--desktop-only]` boots the game, presses Play, visits the landmarks, rides the QLine, answers every quiz, opens the passport, and prints console errors/warnings plus draw-call and triangle counts.

## Deploy

Any static host works; everything the game loads is under `dist/`.

- **Vercel:** import the repo; `vercel.json` already sets the build command and output directory.
- **Cloudflare Pages:** build command `npm run build`, output directory `dist`.

## Controls

| | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows, Shift to run | left thumb stick (push to the edge to run, or toggle Run) |
| Look | drag; double-click for pointer-lock mouselook | drag on the right half |
| Interact | E (also advances to the next quiz question) | big maize button |
| Answer | 1–3 or click | tap |

## Layout

```
scripts/fetch-osm.ts     one-time Overpass fetch → public/data/annarbor.geojson
scripts/smoke.mjs        headless smoke test
src/main.ts              renderer, loop, scene switching, triggers, guide arrow
src/core/                materials, text labels, persisted state (look + stamps)
src/world/               projection, OSM parsing, buildings (procedural windows), ground layers,
                         instanced trees/lamps, polygon collision, landmarks/
src/scenes/              annArbor (OSM), ummaLobby (interior), detroit (hand-built), pavilions
src/player/              character, controller, follow camera, input
src/ui/                  HUD, tour card, title/customizer, passport, transition, touch controls
src/content/stops.json   the art stops (data only)
src/content/detroit.json Detroit signage text (welcome, Campus Martius, QLine)
```

## Map data (Ann Arbor)

The game only loads the static file `public/data/annarbor.geojson`. It never calls Overpass at runtime.

Re-fetch:

```sh
npm run fetch-osm                                   # default bbox 42.271,-83.747,42.280,-83.733
npm run fetch-osm -- 42.270,-83.750,42.281,-83.730  # south,west,north,east
```

The script keeps only the tags the renderer uses (buildings, highways, landuse/leisure, trees, lamps, artworks) and rounds coordinates to 7 decimals (about 1 MB).

How it becomes geometry:

- **Projection:** equirectangular around the State St / S. University corner (`src/world/projection.ts`); 1 unit = 1 m, x east, −z north.
- **Building height:** `height`, else `building:levels` × 3.5 m, else a default by building type. A `height` tag far below the level count is treated as stale.
- **Palette:** `building:material` if present, else by type (brick, limestone, sandstone, concrete, glass, siding, storefront). Houses get gable roofs over their oriented bounding box.
- **Windows:** drawn procedurally in a patched Lambert shader from wall UVs (bay × floor). No textures. They fade to an average tone at distance to avoid shimmer and light up randomly at dusk in Detroit.
- **Ground:** roads are mitred ribbons by highway type, with a sidewalk band, centre lines and zebra crossings. Footways are paths; grass is a raised slab.
- **Collision:** building footprints are 2D polygons in a uniform grid; the player is a circle pushed out of the edges. The camera uses the same edges plus their heights for a 2.5D occlusion ray, so it pulls in before clipping into a building.
- **Landmarks:** `src/world/landmarks/index.ts` maps OSM ids to hand-built replacements (Michigan Union `way/154203582`, UMMA `way/154202613`, Angell Hall `way/300676078`). The Diag's block M comes from node `4960655779`. If a re-fetch changes an outline, the builders still fit to the new one, but the UMMA split line, the portico positions and the door trigger are in local metres, so check them.
- **Performance:** static geometry is merged per material into 160 m tiles (frustum culling still works). Trees and lamps are instanced. The shadow camera is a tight box that follows the player, snapped to texels. Pixel ratio is capped at 2 and drops automatically if frame rate falls below about 50 fps. Typical frame: about 80 draw calls and 90k triangles.

Attribution: © OpenStreetMap contributors (ODbL). Shown in the HUD; keep it.

## Add a Detroit art stop

Edit `src/content/stops.json` only. Add an object:

```jsonc
{
  "id": "unique-id",
  "title": "Work title",
  "artist": "Artist",
  "year": "1970",
  "location": "Real-world location · distance from Campus Martius",
  "accent": "#c8742c",          // card + pavilion colour
  "pavilion": "panels",          // one of: panels, dots, kiln, sphere, wall (src/scenes/pavilions.ts)
  "district": "downtown",        // downtown, midtown, eastern-market, east-side, jefferson
  "position": [-60, -120],       // Detroit scene metres: x east, z south; Campus Martius is [0, 0]
  "facing": 90,                  // degrees: 0 south, 90 east, 180 north, -90 west
  "body": "3–5 sentences.",
  "lookCloser": ["Short observation", "..."],
  "context": "One or two sentences of Detroit history.",
  "quizzes": [{ "question": "…?", "options": ["a", "b", "c"], "correct": 1 }],
  "sources": ["https://…"],
  "flags": ["anything softened or unverifiable (not shown in game)"]
}
```

Array order is tour order: the guide arrow points at the first stop without a stamp. The stamp count, passport and HUD all size themselves from the array. Keep `position` clear of streets (see `CROSS`, `NS`, `GRATIOT` in `src/scenes/detroit.ts`); lots within about 22 m of a stop are left empty automatically. A new pavilion look means adding a case to `buildPavilion`. Pavilions are abstract on purpose; don't reproduce the artworks.

### Content standards

Every claim in `stops.json` and `detroit.json` was checked against the sources listed with it. Anything disputed or unverifiable was softened or dropped and recorded in `flags`. Examples:

- The Spirit of Detroit jersey tradition: sources disagree on when jerseys go on.
- Murals in the Market didn't run every year.
- The meaning of the Heidelberg dots isn't in Guyton's own words, so it's left out.

Do the same for new stops. The Detroit map is compressed: real stops are 1–4 miles apart, and the in-game welcome card says so.
