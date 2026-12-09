"""One engraved paper map of North America, drawn at four levels of detail so a single camera can fly from a
continental shot down to Detroit's streets-scale without the engraving going soft.

All levels share one projection (equirectangular, standard parallel 40 N) and the same engraving recipe, each in its
own pixel grid:  L0 continent - L1 Great Lakes / Michigan - L2 Ann Arbor-Detroit - L3 Detroit.
Coastlines: Natural Earth (public domain) 1:50m land + 1:10m lakes. The Detroit River banks, Belle Isle, Grosse Ile and
the two-county "home region" outline are hand-simplified, so everything is an approximation at this scale."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
import math, json
import numpy as np, cv2
from PIL import Image, ImageDraw
from lib import INK, BOARD, YEL, font

COS = math.cos(math.radians(40))
GEO = os.path.join(HERE, "geo")

# (px per degree of latitude, lon0, lon1, lat0, lat1, graticule step in degrees)
LEVELS = [
    dict(K=80.0, box=(-140.0, -46.0, 8.0, 62.0), grat=10.0),
    dict(K=600.0, box=(-91.0, -78.5, 38.8, 46.5), grat=1.0),
    dict(K=2400.0, box=(-84.9, -82.0, 41.6, 43.1), grat=0.5),
    dict(K=9000.0, box=(-83.55, -82.6, 42.17, 42.56), grat=0.1),
]
for _l in LEVELS:
    _a, _b, _c, _d = _l["box"]
    _l["w"] = int(round((_b - _a) * COS * _l["K"])); _l["h"] = int(round((_d - _c) * _l["K"]))


def M(lon, lat):
    """World coordinates: degrees of latitude, x to the east, y to the south."""
    return (lon * COS, -lat)


def px(lv, lon, lat):
    a, b, c, d = lv["box"]
    return ((np.asarray(lon, np.float64) - a) * COS * lv["K"], (d - np.asarray(lat, np.float64)) * lv["K"])


# ------------------------------------------------------------------ hand-simplified local detail (lon, lat)
# Detroit River: US bank (lake -> Lake Erie) and Canadian bank (Lake Erie -> lake). Replaces the coarse river arm that
# Natural Earth attaches to Lake St. Clair / Lake Erie, which sits up to 1.5 km off at city zoom.
RIVER_US = [(-82.925, 42.3735), (-82.94, 42.3615), (-82.955, 42.355), (-82.985, 42.3505), (-83.003, 42.344), (-83.02, 42.3355),
            (-83.04, 42.3275), (-83.055, 42.3245), (-83.075, 42.316), (-83.095, 42.301), (-83.108, 42.286), (-83.118, 42.271),
            (-83.13, 42.25), (-83.14, 42.22), (-83.15, 42.19), (-83.172, 42.16), (-83.185, 42.126), (-83.19, 42.10),
            (-83.199, 42.065), (-83.199, 42.038), (-83.195, 42.02)]
RIVER_CA = [(-83.10, 42.02), (-83.118, 42.06), (-83.122, 42.09), (-83.113, 42.14), (-83.108, 42.19), (-83.103, 42.24),
            (-83.097, 42.265), (-83.088, 42.285), (-83.073, 42.303), (-83.05, 42.3155), (-83.03, 42.320), (-83.0, 42.3235),
            (-82.975, 42.328), (-82.95, 42.332), (-82.925, 42.340)]
RIVER_ZONE = [(-83.26, 42.028), (-83.105, 42.028), (-83.105, 42.06), (-83.0, 42.2), (-82.93, 42.30), (-82.93, 42.40), (-83.26, 42.40)]
BELLE_ISLE = [(-83.000, 42.3355), (-82.990, 42.3415), (-82.975, 42.346), (-82.958, 42.3485), (-82.953, 42.345), (-82.962, 42.340),
              (-82.980, 42.335), (-82.993, 42.3325)]
GROSSE_ILE = [(-83.152, 42.18), (-83.14, 42.175), (-83.135, 42.15), (-83.138, 42.11), (-83.152, 42.09), (-83.165, 42.10),
              (-83.167, 42.14), (-83.16, 42.165)]
# featured "home region": Washtenaw + Wayne counties (Ann Arbor to Detroit). West/north/south edges are the survey-straight
# county lines; the east edge runs down the middle of the river and is clipped by the water mask.
HOME = [(-84.132, 42.072), (-84.132, 42.435), (-83.55, 42.435), (-83.55, 42.447), (-82.87, 42.447), (-82.90, 42.37),
        (-82.95, 42.336), (-82.985, 42.329), (-83.02, 42.324), (-83.045, 42.3215), (-83.073, 42.3095), (-83.09, 42.293),
        (-83.102, 42.27), (-83.115, 42.24), (-83.125, 42.19), (-83.124, 42.14), (-83.135, 42.06), (-83.15, 42.03),
        (-83.19, 42.03), (-83.27, 42.072)]
HOME_LAT = (42.03, 42.447)

LABELS = {
    0: [("UNITED  STATES", -97.5, 37.6, "serif", 130, 30), ("CANADA", -100, 54.5, "serif", 130, 40), ("MEXICO", -102.3, 21.3, "serif", 100, 30),
        ("GULF  OF  MEXICO", -90.2, 25.6, "italic", 80, 14), ("HUDSON  BAY", -85.5, 59.6, "italic", 70, 12)],
    1: [("MICHIGAN", -84.2, 43.55, "serif", 110, 34), ("ONTARIO", -81.0, 43.45, "serif", 90, 26), ("OHIO", -82.9, 41.05, "serif", 90, 30),
        ("INDIANA", -86.1, 41.0, "serif", 90, 26), ("WISCONSIN", -89.3, 44.6, "serif", 90, 26), ("ILLINOIS", -89.3, 40.9, "serif", 90, 26),
        ("LAKE", -87.0, 44.75, "italic", 70, 14), ("MICHIGAN", -87.0, 44.6, "italic", 70, 14), ("LAKE  HURON", -82.5, 44.75, "italic", 80, 14),
        ("LAKE  ERIE", -82.5, 41.92, "italic", 56, 10), ("LAKE  ONTARIO", -78.9, 43.75, "italic", 60, 10)],
    2: [("MICHIGAN", -83.2, 42.66, "serif", 110, 40), ("ONTARIO", -82.82, 42.17, "serif", 80, 26), ("OHIO", -83.75, 41.69, "serif", 80, 30),
        ("LAKE", -82.69, 42.49, "italic", 54, 12), ("ST. CLAIR", -82.69, 42.46, "italic", 54, 12), ("LAKE  ERIE", -82.75, 41.86, "italic", 70, 14)],
    3: [("DETROIT", -83.06, 42.4125, "serif", 110, 44), ("WINDSOR", -82.985, 42.3075, "serif", 90, 34)],
}


def _polys(name):
    for ft in json.load(open(os.path.join(GEO, name + ".geojson")))["features"]:
        g = ft["geometry"]
        if g is None: continue
        for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
            yield ft["properties"], poly


def _lines(name):
    for ft in json.load(open(os.path.join(GEO, name + ".geojson")))["features"]:
        g = ft["geometry"]
        if g is None: continue
        for ln in ([g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]):
            yield np.array(ln, np.float64)[:, :2]


def _ring(lv, ring):
    r = np.asarray(ring, np.float64); x, y = px(lv, r[:, 0], r[:, 1]); return np.stack([x, y], 1)


def _inside(lv, q, pad=60):
    return q[:, 0].max() > -pad and q[:, 0].min() < lv["w"] + pad and q[:, 1].max() > -pad and q[:, 1].min() < lv["h"] + pad


def _land_mask(i):
    """True where land. L0: Natural Earth land minus lakes. Finer levels have no sea coast: everything minus lakes."""
    lv = LEVELS[i]; w, h = lv["w"], lv["h"]
    im = Image.new("L", (w, h), 255 if i else 0); d = ImageDraw.Draw(im)
    if i == 0:
        for _, poly in _polys("ne_50m_land"):
            q = _ring(lv, poly[0])
            if _inside(lv, q): d.polygon([tuple(p) for p in q], fill=255)
        for _, poly in _polys("ne_50m_land"):
            for hole in poly[1:]:
                q = _ring(lv, hole)
                if _inside(lv, q): d.polygon([tuple(p) for p in q], fill=0)
    isl = []
    for _, poly in _polys("ne_10m_lakes"):
        q = _ring(lv, poly[0])
        if not _inside(lv, q) or max(np.ptp(q[:, 0]), np.ptp(q[:, 1])) < (16 if i == 0 else 8): continue
        d.polygon([tuple(p) for p in q], fill=0)
        isl += [_ring(lv, hole) for hole in poly[1:]]
    for q in isl:
        if len(q) >= 3: d.polygon([tuple(p) for p in q], fill=255)
    if i >= 1:   # swap Natural Earth's river arm for the hand-simplified Detroit River
        d.polygon([tuple(p) for p in _ring(lv, RIVER_ZONE)], fill=255)
        d.polygon([tuple(p) for p in _ring(lv, RIVER_US + RIVER_CA)], fill=0)
        for isle in (BELLE_ISLE, GROSSE_ILE): d.polygon([tuple(p) for p in _ring(lv, isle)], fill=255)
    return np.asarray(im) > 127


def _dash(d, lv, q, wd, on_len=22, period=40):
    res = np.asarray(q, np.float64)
    if len(res) < 2: return
    seg = np.hypot(*np.diff(res, axis=0).T); L = np.concatenate([[0], np.cumsum(seg)])
    if L[-1] < 2: return
    s = np.arange(0, L[-1], 2.0); x, y = np.interp(s, L, res[:, 0]), np.interp(s, L, res[:, 1])
    ok = ((s % period) < on_len) & (x > -10) & (x < lv["w"] + 10) & (y > -10) & (y < lv["h"] + 10)
    ok[0] = False
    for k in np.nonzero(ok)[0]:
        d.line([(x[k - 1], y[k - 1]), (x[k], y[k])], fill=255, width=wd)


def _compass(d, cx, cy, R):
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=255, width=4); d.ellipse([cx - R * .8, cy - R * .8, cx + R * .8, cy + R * .8], outline=255, width=2)
    for k in range(8):
        a = k * math.pi / 4 - math.pi / 2; rr = R * (1.3 if k % 2 == 0 else 0.8)
        tip = (cx + math.cos(a) * rr, cy + math.sin(a) * rr)
        l = (cx + math.cos(a + 0.35) * R * .2, cy + math.sin(a + 0.35) * R * .2); r_ = (cx + math.cos(a - 0.35) * R * .2, cy + math.sin(a - 0.35) * R * .2)
        d.polygon([tip, l, (cx, cy)], fill=255); d.line([tip, r_, (cx, cy)], fill=255, width=3)


def build_level(i, cache):
    lv = LEVELS[i]; w, h = lv["w"], lv["h"]; lon0, lon1, lat0, lat1 = lv["box"]
    land = _land_mask(i)
    cm = Image.new("L", (w, h), 0); ImageDraw.Draw(cm).polygon([tuple(p) for p in _ring(lv, HOME)], fill=255)
    col = (np.asarray(cm) > 127) & land; del cm
    if i == 3: col[:] = False              # at city zoom the whole US bank would be "featured": keep it plain there
    # sea: 4 coast-parallel lines + wavy lines further out
    dist = cv2.distanceTransform((~land).astype(np.uint8), cv2.DIST_L2, 5)
    inkm = np.zeros((h, w), np.float32)
    for d0, wd in [(8, 2.2), (19, 1.8), (32, 1.5), (48, 1.3)]:
        np.maximum(inkm, np.clip(1 - np.abs(dist - d0) / wd, 0, 1) * 0.85, out=inkm)
    yy = np.arange(h, dtype=np.float32)[:, None]; xx = np.arange(w, dtype=np.float32)[None, :]
    wav = np.abs(((yy + 4 * np.sin(xx / 46)) % 22) - 11) < 1.1
    np.maximum(inkm, wav * (dist > 64) * np.float32(0.42), out=inkm); del wav, dist
    # land hatch every 22 px; featured region cross-hatch every 13 px
    h1 = np.abs(((xx + yy) % 13) - 6.5) < 1.2
    np.maximum(inkm, (col & h1) * np.float32(0.7), out=inkm); del h1
    h2 = np.abs(((xx - yy) % 13) - 6.5) < 1.1
    np.maximum(inkm, (col & h2) * np.float32(0.45), out=inkm); del h2
    h3 = np.abs(((xx + yy * 0.3) % 22) - 11) < 1.0
    np.maximum(inkm, (land & ~col & h3) * np.float32(0.38), out=inkm); del h3
    # 6 px coast, straight from the land mask so lakes, river and islands all get the same line
    k7 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)); lu = land.astype(np.uint8)
    coast = cv2.GaussianBlur((cv2.dilate(lu, k7) - cv2.erode(lu, k7)).astype(np.float32), (0, 0), 0.8); del lu
    np.maximum(inkm, np.clip(coast * 1.3, 0, 1), out=inkm); del coast
    im = Image.fromarray((inkm * 255).astype(np.uint8)); del inkm
    d = ImageDraw.Draw(im)
    # graticule, fine dotted
    g = lv["grat"]
    for lon in np.arange(math.ceil(lon0 / g) * g, lon1 + 1e-6, g):
        _dash(d, lv, np.stack(px(lv, [lon, lon], [lat0, lat1]), 1), 2)
    for lat in np.arange(math.ceil(lat0 / g) * g, lat1 + 1e-6, g):
        _dash(d, lv, np.stack(px(lv, [lon0, lon1], [lat, lat]), 1), 2)
    # modern borders: countries (dashed), states and provinces (lighter dash)
    if i <= 2:
        for ln in _lines("ne_50m_admin_0_boundary_lines_land"):
            q = np.stack(px(lv, ln[:, 0], ln[:, 1]), 1)
            if _inside(lv, q): _dash(d, lv, q, 4)
        for ln in _lines("ne_50m_admin_1_states_provinces_lines"):
            q = np.stack(px(lv, ln[:, 0], ln[:, 1]), 1)
            if _inside(lv, q): _dash(d, lv, q, 2, 12, 26)
    if i == 0:
        _compass(d, *[float(v) for v in px(lv, -71.5, 25.0)], 170)
    if i == 1:
        _compass(d, *[float(v) for v in px(lv, -82.35, 45.55)], 150)

    for text, lon, lat, fname, size, sp in LABELS[i]:
        f = font(fname, size); x, y = [float(v) for v in px(lv, lon, lat)]
        tw = sum(f.getlength(c) for c in text) + sp * (len(text) - 1); x -= tw / 2
        for c in text:
            d.text((x, y), c, font=f, fill=235); x += f.getlength(c) + sp
    a = np.asarray(im, np.float32) / 255
    cv2.imwrite(f"{cache}/map{i}.png", (255 - a * 230).astype(np.uint8)); del a
    # yellow paint for the home region: a half-resolution crop, multiplied over the map
    meta = None
    if col.any():
        ys_, xs_ = np.nonzero(col); pad = 60
        u0, v0 = max(0, xs_.min() - pad) // 2 * 2, max(0, ys_.min() - pad) // 2 * 2
        u1, v1 = min(w, xs_.max() + pad), min(h, ys_.max() + pad)
        crop = col[v0:v1, u0:u1].astype(np.uint8) * 255
        c2 = cv2.resize(crop, (crop.shape[1] // 2, crop.shape[0] // 2), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        r = np.random.default_rng(5)
        st = cv2.blur(r.normal(0, 1, c2.shape).astype(np.float32), (61, 3)); st /= st.std()
        rough = cv2.GaussianBlur(r.normal(0, 1, c2.shape).astype(np.float32), (0, 0), 4)
        am = np.clip(cv2.GaussianBlur(c2, (0, 0), 1.5) * 1.2 + rough * 0.25 - 0.1, 0, 1)
        am *= 1 - 0.35 * (cv2.GaussianBlur(r.normal(0, 1, c2.shape).astype(np.float32), (0, 0), 1.0) > 0.7)
        shade = np.clip(1 + 0.05 * st, 0.85, 1.1)
        np.save(f"{cache}/yel_a{i}.npy", am.astype(np.float16)); np.save(f"{cache}/yel_s{i}.npy", shade.astype(np.float16))
        meta = [int(u0), int(v0)]
    return meta


def build(cache=None):
    cache = cache or os.path.join(HERE, "atlas_cache")
    os.makedirs(cache, exist_ok=True)
    if not os.path.exists(f"{cache}/meta.json"):
        meta = [build_level(i, cache) for i in range(len(LEVELS))]
        json.dump(meta, open(f"{cache}/meta.json", "w"))
    return load(cache)


def load(cache=None):
    """-> per level: dict(mips=[4 gray images], ya, ys, yo=(u0, v0) or None)."""
    cache = cache or os.path.join(HERE, "atlas_cache")
    meta = json.load(open(f"{cache}/meta.json")); out = []
    for i, lv in enumerate(LEVELS):
        g0 = cv2.imread(f"{cache}/map{i}.png", cv2.IMREAD_GRAYSCALE); mips = [g0]
        for _ in range(3): mips.append(cv2.resize(mips[-1], (mips[-1].shape[1] // 2, mips[-1].shape[0] // 2), interpolation=cv2.INTER_AREA))
        e = dict(mips=mips, yo=None)
        if meta[i]:
            e.update(ya=np.load(f"{cache}/yel_a{i}.npy").astype(np.float32), ys=np.load(f"{cache}/yel_s{i}.npy").astype(np.float32), yo=tuple(meta[i]))
        out.append(e)
    return out


if __name__ == "__main__":
    import time; t = time.time()
    lv = build(); print([(l["w"], l["h"], round(l["w"] * l["h"] / 1e6, 1)) for l in LEVELS], round(time.time() - t, 1), "s")
    for i, e in enumerate(lv): cv2.imwrite(os.path.join(HERE, f"out_atlas_preview{i}.png"), e["mips"][2])
