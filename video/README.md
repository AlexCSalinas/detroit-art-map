# More than a pin: map animation

A 35-second, 1920x1080, 30 fps collage map animation for the site's landing page. One engraved paper map, one
flying camera, pushpins, yellow tags and marker ink. Everything is drawn in code (Python, numpy, OpenCV, Pillow)
and encoded with FFmpeg. No photos, no image model, no logos.

Output (written by `render.py`):

- `../public/video/more-than-a-pin.mp4`: H.264, yuv420p, faststart
- `../public/video/more-than-a-pin.jpg`: poster, the final resting frame
- `sheet.png`: contact sheet of the finished MP4

## It is silent on purpose

There is no voiceover. The typed title card in the top-left corner carries each line, so the video reads with the
sound off (it autoplays muted and loops). The timing in `timing.py` is hand-authored: each span is when the line
would be spoken at a calm reading pace, which keeps the skill's `cue(beat, "word")` mechanism working. The MP4 does
carry an audio track, but it only holds quiet synthesized foley (paper slap, marker, typing, whoosh) made in
`render.py`.

## Re-render

```bash
cd video
python3 -m venv .venv
.venv/bin/pip install numpy opencv-python-headless pillow imageio-ffmpeg
ln -sf "$(.venv/bin/python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())')" .venv/bin/ffmpeg

# fonts (Google Fonts) and map data (Natural Earth): both folders are git-ignored
mkdir -p fonts && cd fonts && B=https://raw.githubusercontent.com/google/fonts/main
curl -sfL -o caslon.ttf "$B/ofl/librecaslontext/LibreCaslonText%5Bwght%5D.ttf"
curl -sfL -o caslon_i.ttf "$B/ofl/librecaslontext/LibreCaslonText-Italic%5Bwght%5D.ttf"
curl -sfL -o marker.ttf "$B/apache/permanentmarker/PermanentMarker-Regular.ttf"
curl -sfL -o elite.ttf "$B/apache/specialelite/SpecialElite-Regular.ttf"
curl -sfL -o anton.ttf "$B/ofl/anton/Anton-Regular.ttf"
cd .. && mkdir -p geo && cd geo && B=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_50m_land ne_10m_lakes ne_50m_admin_0_boundary_lines_land ne_50m_admin_1_states_provinces_lines; do
  curl -sfL -o $f.geojson "$B/$f.geojson"; done
cd ..

.venv/bin/python timing.py                 # only after editing SPANS / BEATS
rm -rf atlas_cache                         # only after editing atlas.py (the map is rebuilt on the next run)
.venv/bin/python sheet.py 60,180,380,600,760,940,1053 qc.png     # quick stills, look before rendering
.venv/bin/python render.py                 # about 4 minutes; writes out/ and ../public/video/
.venv/bin/python render.py --encode        # only redo audio + final encode (e.g. after changing CRF)
.venv/bin/python sheet_mp4.py out/more-than-a-pin.mp4 sheet.png  # contact sheet from the MP4
```

`render.py` puts `.venv/bin` on `PATH`, so it finds the FFmpeg binary that ships with `imageio-ffmpeg`; a system
FFmpeg also works.

## Files

| File | What it does |
|---|---|
| `timing.py` | hand-authored spans -> word frames (`timing.json`) |
| `atlas.py` | draws the engraved map once, at four levels of detail (continent, Great Lakes, Ann Arbor-Detroit, Detroit) that share one projection |
| `figures.py` | code-drawn cut-outs: pushpin, house, museum front, money sack, archive box, bead string, paint brush |
| `lib.py`, `scene.py` | palette, paper, halftone cut-outs, marker ink, ransom letters, tags, `cue()` |
| `mapscene.py` | the story: places, camera keyframes, every element of every beat |
| `render.py` | parallel render, SFX track, final encode, poster, copy to `public/video/` |
| `sheet.py`, `still.py`, `sheet_mp4.py` | QC stills and contact sheets |

## Accuracy notes

- Coastlines and lake shores are simplified. Land, lakes and borders come from Natural Earth (public domain;
  1:50m land and borders, 1:10m lakes). Borders and names are present-day.
- The Detroit River banks, Belle Isle and Grosse Ile are hand-simplified in `atlas.py`, because Natural Earth's
  river arm sits up to about 1.5 km off at city zoom. The yellow "home region" is an approximate outline of
  Washtenaw and Wayne counties (Ann Arbor to Detroit).
- Pins sit on the coordinates listed in `mapscene.py`. Distances are great-circle and computed in code:
  UMMA to Campus Martius 36 mi, Canton (Miss.) to the bead museum 772 mi, Chihuahua to Playground Detroit 1,597 mi.
- Fonts: Libre Caslon Text and Anton (SIL Open Font License), Special Elite and Permanent Marker (Apache 2.0),
  all from Google Fonts.
- Built on the `map-story-collage` skill's reference scripts.
