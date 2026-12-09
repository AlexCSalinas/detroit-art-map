# More Than a Pin: Detroit Art In & Out of UMMA

An annotated map of Detroit art for *Detroit Art In & Out of UMMA* (Dr. Darcy Brandel, University of Michigan, December 2026). It's a single static web page: a scrolling list of entries beside a sticky Leaflet map.

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # what's still unwritten, and any citation key that doesn't resolve
npm run build    # typecheck + static build into dist/
npm run smoke    # headless Chrome: loads the page, screenshots to .smoke/page/, reports console errors (needs `npm run dev` running)
```

## Who writes what

| File | Contents | Author |
|---|---|---|
| `src/content/entries.json` | facts, places, quotes, connections, research flags | research, cited |
| `src/content/citations.json` | Works Cited entries (Chicago author-date) | research + my bibliography, corrected |
| `src/content/finds.json`, `classmates.json` | classmates' sources placed on the map, and who found each | classmates' bibliographies, checked against the sources |
| `src/content/writing/**/*.md` | annotations, questions, ethics notes, intro, ethics guide, reflection | **me** (sections marked `DRAFT` in a hidden comment still need my own revision) |

Any empty writing section shows up on the page as a dashed yellow "To write" box with the prompt in it. When it's filled in, the box disappears.

### Writing in the Markdown files

- Each `## Heading` is one section. Keep the headings exactly as they are.
- Anything inside `<!-- … -->` is a note to myself and never appears on the page. The prof's prompts and my bibliography notes are kept there.
- To cite, write `(Author Year)`, optionally with a page: `(Christian 2022, 18)`. Matching keys turn into links to the Works Cited. `npm run check` reports any key that doesn't match.

## Interactive features

- **Opening film** (`public/video/more-than-a-pin.mp4`): a code-drawn collage animation of the map's argument. Its source is in `video/` (see `video/README.md` to re-render).
- **Scroll sync:** the map flies to each entry, pulses its places and inks in its lines.
- **Play the map:** the tour bar on the map steps through every stop; `←` / `→` (or `j` / `k`) move by hand, `⤮` jumps somewhere at random. Nothing is scored or collected.
- **Found by the class:** sources from classmates' annotated bibliographies, drawn as yellow diamonds. Data in `src/content/finds.json`; each has `foundBy` ids from `src/content/classmates.json`, and the same ids go in a citation's `via` list. Names appear on the card, on the related entry, in the Credit section and in the Works Cited.
- **A question to carry** (ethics section) and the **version 1 / version 2 slider** (reflection). The slider's right-hand image is `public/img/v2/map.png`, re-made by `node scripts/shots.mjs`.

## Map conventions

- **Five geographies** (physical, social, historical, material, representational): every place gets one, and the filter chips show a single geography across all entries.
- **Precision:**
  - `exact` is for public sites only.
  - `area` draws a dashed circle about 650 m across.
  - `withhold` draws nothing and lists the place under "Not pinned", with the reason. Homes, studios, the neighborhoods in the firearm-injury data, and historical sites with no single location are all withheld.
- **Connections:**
  - A solid line means a cited source supports the link.
  - A dashed line marked *needs research* is a link I see but haven't sourced yet.
- **Present vs. past:** claims about the present sit in a separate "Now, as of …" box with the date.

## Adding an entry

1. Add an object to `entries.json`. `src/content/types.ts` documents the shape.
2. Add any new sources to `citations.json`, with `"origin": "additional"` if they aren't from my bibliography.
3. Create `src/content/writing/entries/<id>.md` with the sections `## Annotation`, `## Question for continued engagement` and `## Ethics note`. Copying an existing file is easiest.
4. Run `npm run check`.

## Deploy

The site is static. Vercel reads `vercel.json`. On Cloudflare Pages or Netlify, use the build command `npm run build` and the output directory `dist`.

## Version 1

The first version was a 3D walking game from the Diag into Detroit. It's archived in `legacy/3d-walk/` (it has its own README and runs from there), and its screenshots in `public/img/v1/` appear in the reflection.
