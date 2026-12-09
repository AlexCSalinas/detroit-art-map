"""More than a pin - map animation for "Detroit Art In & Out of UMMA".
One engraved map (four levels of detail), a keyframed camera, collage pieces pinned to places.
Silent-first: the timing in timing.py is hand-authored, there is no voiceover."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
import math
import numpy as np, cv2
from lib import *
import figures as fg
import atlas
import scene as base     # timing, cue(), pieces, cards, sfx helpers

cue, STARTS, DUR = base.cue, base.STARTS, base.DUR
SFX = []


def sfx(name, at, vol=1.0): SFX.append((name, int(at), vol))


A = atlas
LV = None
PAPER = SPECKS = None
P = base.P

# ------------------------------------------------------------------ places (lon, lat)
UMMA = (-83.7400, 42.2757)            # University of Michigan Museum of Art, Ann Arbor
STAMPS = (-83.743881, 42.280231)
DETC = (-83.0466, 42.3317)            # Campus Martius, the centre of Detroit
HEID = (-83.021502, 42.358917); MBAD = (-83.108122, 42.355667); SHEP = (-82.984651, 42.360627)
MOCAD = (-83.061581, 42.353695); WRIGHT = (-83.060828, 42.359127); WAYNE = (-83.070944, 42.35719)
LSC = (-83.04707, 42.33463); PLAY = (-83.030744, 42.355073); MURAL = (-82.93172, 42.405474)
GRAM = (-85.670903, 42.965033); FLINT = (-83.677567, 43.022237); TROY = (-83.191584, 42.56057); CRAN = (-83.250135, 42.568914)
CANTON = (-90.036751, 32.612602); CHIH = (-106.076745, 28.636867)


def miles(a, b):
    """Great-circle distance in statute miles."""
    lo1, la1, lo2, la2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 3958.7613 * math.asin(math.sqrt(h))


MI_AA_DET = round(miles(UMMA, DETC))          # 36
MI_CANTON = round(miles(CANTON, MBAD))        # 772, from the bead museum
MI_CHIH = round(miles(CHIH, PLAY))            # 1,597, from the gallery


# ------------------------------------------------------------------ camera: (world x, world y, screen px per degree of latitude)
def C(lon, lat, s):
    x, y = A.M(lon, lat); return (x, y, float(s))


# the camera holds still inside a beat (pieces still boil): a slow push over the fine hatching costs ~4x the bitrate
HOOK0 = C(-83.62, 42.37, 640); HOOK1 = HOOK0
AD = C(-83.36, 42.37, 1550); AD2 = AD
DET = C(-83.0645, 42.372, 6800); DET2 = DET
MI = C(-84.45, 42.68, 485); MI2 = MI
WIDE = C(-93.0, 34.5, 45); WIDE2 = WIDE

KEYS = [(0, HOOK0), (STARTS[1], HOOK1), (STARTS[1] + 26, AD), (STARTS[2], AD2), (STARTS[2] + 30, DET), (STARTS[3], DET2),
        (STARTS[3] + 30, MI), (STARTS[6], MI2), (STARTS[6] + 36, WIDE), (DUR, WIDE2)]


def cam(f):
    for (f0, a), (f1, b) in zip(KEYS, KEYS[1:]):
        if f0 <= f <= f1:
            t = ease((f - f0) / max(1, f1 - f0))
            s = math.exp(math.log(a[2]) + (math.log(b[2]) - math.log(a[2])) * t)
            # pan in zoom-corrected space, so a 100x zoom doesn't throw the subject off screen
            u = (1 / s - 1 / a[2]) / (1 / b[2] - 1 / a[2]) if abs(b[2] - a[2]) > 1e-6 * a[2] else t
            return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, s)
    return KEYS[-1][1]


def S(lon, lat, c, dx=0, dy=0):
    x, y = A.M(lon, lat)
    return ((x - c[0]) * c[2] + W / 2 + dx, (y - c[1]) * c[2] + H / 2 + dy)


# ------------------------------------------------------------------ the map: blend the levels of detail around the camera scale
LOD_FADE = [(130, 200), (800, 1100), (2600, 3800)]      # camera scales over which level 1, 2, 3 take over
PAINT_AT = 20                                            # frame the home region starts to paint yellow


def _rect(i, c):
    lon0, lon1, lat0, lat1 = A.LEVELS[i]["box"]
    return ((lon0 * A.COS - c[0]) * c[2] + W / 2, (-lat1 - c[1]) * c[2] + H / 2, (lon1 * A.COS - c[0]) * c[2] + W / 2, (-lat0 - c[1]) * c[2] + H / 2)


def draw_map(cv, c, f):
    cx, cy, s = c
    wt = [1.0] + [ease((math.log(s) - math.log(a)) / (math.log(b) - math.log(a))) for a, b in LOD_FADE]
    i = max(k for k in range(4) if wt[k] > 0.004); order = [i]
    while i > 0:
        x0, y0, x1, y1 = _rect(i, c)
        if wt[i] > 0.996 and x0 <= 0 and y0 <= 0 and x1 >= W and y1 >= H: break
        i -= 1; order.append(i)
    g = ya = ys = None
    for i in order[::-1]:
        lv = A.LEVELS[i]; z = s / lv["K"]; x0, y0, x1, y1 = _rect(i, c)
        L = int(min(3, max(0, math.floor(math.log2(1 / z) + 0.15)))); Az = z * 2 ** L
        gi = cv2.warpAffine(LV[i]["mips"][L], np.float32([[Az, 0, x0], [0, Az, y0]]), (W, H), flags=cv2.INTER_LINEAR, borderValue=255).astype(np.float32) / 255
        if LV[i]["yo"] is not None and f >= PAINT_AT:
            u0, v0 = LV[i]["yo"]; My = np.float32([[z * 2, 0, x0 + u0 * z], [0, z * 2, y0 + v0 * z]])
            ai = cv2.warpAffine(LV[i]["ya"], My, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
            si = cv2.warpAffine(LV[i]["ys"], My, (W, H), flags=cv2.INTER_LINEAR, borderValue=1)
        else:
            ai = np.zeros((H, W), np.float32); si = np.ones((H, W), np.float32)
        if g is None:
            g, ya, ys = gi, ai, si; continue
        fe = 40.0   # feather where a finer level stops short of the frame edge
        mx = np.clip((np.arange(W, dtype=np.float32) - x0) / fe, 0, 1) * np.clip((x1 - np.arange(W, dtype=np.float32)) / fe, 0, 1)
        my = np.clip((np.arange(H, dtype=np.float32) - y0) / fe, 0, 1) * np.clip((y1 - np.arange(H, dtype=np.float32)) / fe, 0, 1)
        m = (my[:, None] * mx[None, :]) * wt[i]
        g += (gi - g) * m; ya += (ai - ya) * m; ys += (si - ys) * m
    cv[:] = BOARD[None, None] * g[..., None] + INK[None, None] * (1 - g[..., None])
    # the home region paints yellow, south -> north
    if f >= PAINT_AT and ya.max() > 0:
        p = min(1, (f - PAINT_AT) / 16)
        if p < 1:
            y_lo = (-A.HOME_LAT[0] - cy) * s + H / 2; y_hi = (-A.HOME_LAT[1] - cy) * s + H / 2; thr = y_lo + (y_hi - y_lo) * p
            ya = ya * np.clip((np.arange(H, dtype=np.float32)[:, None] - thr) / 40 + 0.5, 0, 1)
        a = (ya * 0.9)[..., None]
        col = YEL[None, None] / 255 * ys[..., None]
        cv[:] = cv * (1 - a) + cv * col * a


# ------------------------------------------------------------------ elements
ZDEF = {"ink": 1, "pin": 2, "piece": 3, "fig": 4, "note": 4, "sheet": 5, "title": 6, "ransom": 6}


def E(kind, at, **k):
    k.update(kind=kind, at=int(at)); k.setdefault("z", ZDEF[kind]); return k


def anchor(el, c):
    if "ll" in el: return S(*el["ll"], c, el.get("dx", 0), el.get("dy", 0))
    return el["x"], el["y"]


def draw_el(el, cv, f, c):
    at = el["at"]
    if f < at or f >= el.get("until", 10 ** 9): return
    t = f - at; key = el["id"]
    bx, by, br = boil(key, f, el.get("boil", 1.3))
    k = el["kind"]
    if k in ("piece", "sheet", "fig"):
        x, y = anchor(el, c)
        if x < -500 or x > W + 500 or y < -500 or y > H + 500: return
        if k == "piece": img = P[el["name"]]["img"]
        elif k == "sheet": img = base.plain_sheet(el["w"], el["h"], el.get("seed", 3), el.get("color", "beige"))
        else: img = base.fig_tag(el["text"], el.get("size", 24))
        sc = (slap(t) if el.get("slap", True) else 1.0) * el.get("scale", 1.0)
        place(cv, img, x + bx, y + by, el.get("ang", 0) + br, sc)
    elif k == "pin":       # a pushpin whose TIP stays on the place
        x, y = anchor(el, c)
        if x < -300 or x > W + 300 or y < -300 or y > H + 300: return
        pc = P[el["name"]]; img = pc["img"]; h, w = img.shape[:2]; tx, ty = pc["pts"]["tip"]
        sc = slap(t) if el.get("slap", True) else 1.0
        ang = el.get("ang", 0) + br * 2; a = math.radians(ang); vx, vy = (tx - w / 2) * sc, (ty - h / 2) * sc
        place(cv, img, x - (vx * math.cos(a) + vy * math.sin(a)) + bx * .5, y - (-vx * math.sin(a) + vy * math.cos(a)) + by * .5, ang, sc)
    elif k == "title":
        x, y = anchor(el, c); n = int(t * el.get("cps", 1.0)) + 1
        draw_text(cv, el["text"], x, y, el.get("font", "serif"), el["size"], n=n, spacing=el.get("sp", 0), anchor=el.get("anchor", "lt"))
    elif k == "note":
        x, y = anchor(el, c); lines = el["text"].split("\n"); n = int(t * 1.3) + 1
        for i, l in enumerate(lines):
            draw_text(cv, l, x + bx * .5, y + i * el["size"] * 1.05 + by * .5, "marker", el["size"], n=n, ang=el.get("ang", 0))
            n -= len(l)
            if n <= 0: break
    elif k == "ink":
        dur = el.get("dur", 12); frac = min(1.0, (t + 1) / dur)
        if "paths" in el:
            st = [spline([S(lo, la, c) for lo, la in p], 30) for p in el["paths"]]
        elif "path" in el:
            st = [spline([S(lo, la, c) for lo, la in el["path"]], 30)]
            if el.get("arrow"): st = arrow_strokes(st[0], el.get("head", 26))
        elif "circle" in el:
            x, y = S(*el["circle"], c, el.get("dx", 0), el.get("dy", 0)); rx, ry = el["r"]
            st = [ellipse_pts(x, y, rx, ry, seed=el.get("seed", 1))]
        elif "cross" in el:
            x, y = (S(*el["cross"], c) if el["cross"] else (el["x"], el["y"])); r = el.get("r", 22)
            st = [np.array([(x - r, y - r), (x + r, y + r)]), np.array([(x + r, y - r), (x - r, y + r)])]
        else:
            st = [spline(el["pts"], 20)]
        if max(np.abs(s_).max() for s_ in st) > 6000: return
        ink(cv, st, frac, f, weight=el.get("w", 5), key=key, color=el.get("color", INK), kind=el.get("style", "marker"), dashed=el.get("dashed", False))
    elif k == "ransom":
        x, y = anchor(el, c)
        ransom(cv, el["text"], x, y, el["size"], f, at, seed=el.get("seed", 3), every=el.get("every", 3))


def card(b, lines, until, h=None, note=None, fig=None):
    """Title card, top-left: a beige sheet with typed serif lines."""
    s = STARTS[b]
    h = h or (90 + len(lines) * 78 + (100 if note else 0))
    els = [E("sheet", s, x=330, y=40 + h / 2, w=560, h=h, seed=80 + b, ang=-1.2, until=until, z=7),
           E("fig", s + 2, x=110, y=72, text=fig or f"FIG. {b + 1:02d}", until=until, z=8)]
    for i, (text, at) in enumerate(lines):
        els.append(E("title", at, x=78, y=100 + i * 78, text=text, size=68, until=until, z=8))
    if note:
        els.append(E("note", note[1], x=90, y=100 + len(lines) * 78 + 4, text=note[0], size=74, ang=-3, until=until, z=8))
    return els


def arc(a, b, k=0.2, n=9):
    """Control points for a bowed line from a to b (a parabola; k = bow height as a fraction of the length)."""
    ax, ay = A.M(*a); bx, by = A.M(*b); dx, dy = bx - ax, by - ay; out = []
    for t in np.linspace(0, 1, n):
        h = 4 * k * t * (1 - t)
        out.append(((ax + dx * t - dy * h) / A.COS, -(ay + dy * t + dx * h)))
    out[0], out[-1] = a, b
    return out


def mid(p): return p[len(p) // 2]


def pins(ll, at, sched, ang=0, **kw):
    """A pin that changes size with the shot: sched = [(piece name, until frame or None), ...]."""
    out = []; t0 = at
    for i, (name, until) in enumerate(sched):
        e = E("pin", t0, name=name, ll=ll, ang=ang, slap=(i == 0), silent=(i > 0), **kw)
        if until is not None: e["until"] = until; t0 = until
        out.append(e)
    return out


def build():
    global LV
    pin = fg.pushpin()
    for name, sc in [("pin_l", 0.64), ("pin_b", 0.46), ("pin_m", 0.34), ("pin_s", 0.24), ("pin_xs", 0.17), ("pin_xl", 0.95)]:
        P[name] = base.piece_from(pin, sc, edge=min(26, int(round(4.2 / sc))), seed=3)
    for name, pic, sc in [("house", fg.house(), 0.62), ("museum", fg.museum(), 0.5), ("bag", fg.grant_bag(), 0.46),
                          ("beads", fg.bead_string(), 0.5), ("brush", fg.brush(), 0.44), ("box", fg.archive_box(), 0.45)]:
        P[name] = base.piece_from(pic, sc, edge=int(round(4.5 / sc)), seed=len(name))
    LV = atlas.build()
    els = []
    b1, b2, b3, b4, b5, b6, b7, b8, b9 = STARTS[1:10]

    # ---- beat 1: start with one pin (Ann Arbor; the home region paints yellow)
    t = cue(0, "pin", -2)
    els += card(0, [("Start with", 4), ("one pin.", cue(0, "one", -2))], b1)
    els += pins(UMMA, t, [("pin_l", b2 + 14), ("pin_m", b6 + 12), ("pin_xs", None)])
    els += [
        E("fig", t + 6, ll=UMMA, dx=24, dy=-214, text="UMMA · ANN ARBOR", size=28, until=b1 + 4),
        E("fig", b1 + 8, ll=UMMA, dx=-150, dy=58, text="UMMA · ANN ARBOR", size=28, until=b2 + 10),
        E("ink", t + 12, circle=UMMA, r=(62, 36), dy=4, seed=3, w=5, dur=10, until=b1 + 6),
    ]
    # ---- beat 2: Detroit is 36 miles east
    t = cue(1, "36", -6)
    els += card(1, [("Detroit is", b1 + 6), (f"{MI_AA_DET} miles east.", cue(1, "36", -4))], b2)
    els += pins(DETC, b1 + 22, [("pin_l", b2 + 14)])
    els += [
        E("fig", b1 + 28, ll=DETC, dx=96, dy=54, text="DETROIT", size=26, until=b2 + 10),
        E("ink", t, path=arc(UMMA, DETC, -0.3), dashed=True, w=5, dur=cue(1, "east", 2) - t, until=b2 + 10),
        E("fig", cue(1, "miles", -4), ll=mid(arc(UMMA, DETC, -0.3)), dy=-34, text=f"{MI_AA_DET} MILES", size=30, until=b2 + 10),
    ]
    # ---- beat 3: but the art won't stay on its pin (Detroit: pins slap in, then marker ink ties them together)
    els += card(2, [("But the art", b2 + 6), ("won't stay", cue(2, "wont", -4)), ("on its pin.", cue(2, "on", -4))], b3)
    d0 = b2 + 30
    spots = [  # place, frame, pin, tag, tag offset
        (HEID, d0 + 0, "pin_b", "HEIDELBERG PROJECT 1986", (-27, -160)),
        (MBAD, d0 + 16, "pin_b", "MBAD AFRICAN BEAD MUSEUM 1998", (-89, -140)),
        (SHEP, d0 + 32, "pin_b", "THE SHEPHERD 2024", (218, -36)),
        (MOCAD, d0 + 48, "pin_m", "MOCAD", (-18, 60)),
        (WRIGHT, d0 + 56, "pin_m", None, None),
        (WAYNE, d0 + 62, "pin_m", None, None),
        (LSC, d0 + 70, "pin_b", "LIBRARY STREET COLLECTIVE 2019", (52, 50)),
        (PLAY, d0 + 84, "pin_b", "PLAYGROUND DETROIT 2022", (240, 66)),
        (MURAL, d0 + 98, "pin_b", "LET'S BUILD A COMMUNITY 2019", (-31, 54)),
    ]
    web = d0 + 112
    els += [E("ink", web, paths=[[MBAD, WAYNE, WRIGHT, PLAY, HEID, SHEP, MURAL], [WRIGHT, MOCAD, LSC], [LSC, PLAY]], w=6, dur=34, until=b6 + 12)]
    for i, (ll, at, name, tag, off) in enumerate(spots):
        els += pins(ll, at, [(name, b3 + 12)], ang=(-6 if i % 2 else 5))
        if tag: els.append(E("fig", at + 4, ll=ll, dx=off[0], dy=off[1], text=tag, size=26, until=b3 + 6))
    els += [E("piece", d0 + 102, name="brush", ll=MURAL, dx=170, dy=-80, ang=-24, until=b3 + 6),
            E("note", web + 22, x=150, y=690, text="it travels.", size=70, ang=-4, until=b3 + 6)]
    # one pin stands for the city once we pull out
    els += pins(DETC, b3 + 12, [("pin_m", b6 + 12), ("pin_s", None)])
    els += [E("fig", b3 + 26, ll=DETC, dx=112, dy=44, text="DETROIT", size=28, until=b6 + 6)]
    # ---- beat 4: shown in Grand Rapids (and Flint)
    t = cue(3, "shown", 0)
    els += card(3, [("Shown in", b3 + 6), ("Grand Rapids.", cue(3, "grand", -6))], b4)
    els += [E("ink", t, path=arc(DETC, GRAM, 0.16), arrow=True, w=5, dur=16)]
    els += pins(GRAM, t + 16, [("pin_m", b6 + 12), ("pin_xs", None)], ang=4)
    els += [
        E("fig", t + 20, ll=GRAM, dx=176, dy=40, text="GRAND RAPIDS ART MUSEUM", size=26, until=b6 + 6),
        E("fig", t + 26, ll=GRAM, dx=212, dy=78, text="PILLARS OF THE FRONTIER 2024", size=26, until=b6 + 6),
        E("piece", t + 30, name="museum", ll=GRAM, dx=-110, dy=200, ang=-4, until=b6 + 6),
    ]
    t = cue(3, "rapids", 8)
    els += [E("ink", t, path=arc(DETC, FLINT, 0.22), arrow=True, w=5, dur=12)]
    els += pins(FLINT, t + 12, [("pin_m", b6 + 12), ("pin_xs", None)], ang=-5)
    els += [E("fig", t + 16, ll=FLINT, dx=236, dy=-34, text="FLINT INSTITUTE OF ARTS", size=26, until=b6 + 6)]
    # ---- beat 5: funded in Troy (and Cranbrook next door)
    t = cue(4, "funded", 0)
    els += card(4, [("Funded", b4 + 6), ("in Troy.", cue(4, "in", -4))], b5)
    els += [E("ink", t, path=arc(DETC, TROY, -0.28), arrow=True, head=18, w=5, dur=10)]
    els += pins(TROY, t + 10, [("pin_s", b6 + 12)], ang=6)
    els += [
        E("fig", t + 14, ll=TROY, dx=250, dy=-26, text="KRESGE FOUNDATION, TROY", size=26, until=b6 + 6),
        E("piece", t + 20, name="bag", ll=TROY, dx=330, dy=84, ang=6, until=b6 + 6),
    ]
    t = cue(4, "troy", 10)
    els += [E("ink", t, path=arc(DETC, CRAN, 0.3), arrow=True, head=18, w=5, dur=10)]
    els += pins(CRAN, t + 10, [("pin_s", b6 + 12)], ang=-8)
    els += [E("fig", t + 14, ll=CRAN, dx=-70, dy=-92, text="CRANBROOK", size=26, until=b6 + 6)]
    # ---- beat 6: archived in Ann Arbor (the line comes home)
    t = cue(5, "archived", 0)
    els += card(5, [("Archived", b5 + 6), ("in Ann Arbor.", cue(5, "in", -4))], b6)
    els += [
        E("ink", t, path=arc(DETC, STAMPS, -0.3), arrow=True, w=5, dur=14),
        E("fig", t + 16, ll=STAMPS, dx=-120, dy=140, text="STAMPS GALLERY, ANN ARBOR", size=26, until=b6 + 6),
        E("piece", t + 22, name="box", ll=STAMPS, dx=-360, dy=190, ang=-5, until=b6 + 6),
    ]
    # ---- beat 7: it starts in Mississippi. In Chihuahua.
    t = cue(6, "mississippi", -2)
    els += card(6, [("It starts in", b6 + 6), ("Mississippi.", cue(6, "mississippi", -4)), ("In Chihuahua.", cue(6, "chihuahua", -8))], b7)
    els += [E("fig", b6 + 38, ll=DETC, dx=96, dy=-8, text="DETROIT", size=28)]
    a1 = arc(DETC, CANTON, -0.16); a2 = arc(DETC, CHIH, 0.14)
    els += [E("ink", t, path=a1, w=5, dur=18)]
    els += pins(CANTON, t + 18, [("pin_s", None)], ang=5)
    els += [
        E("fig", t + 22, ll=CANTON, dx=-150, dy=-12, text="CANTON, MISS.", size=28),
        E("fig", t + 28, ll=CANTON, dx=236, dy=36, text="OLAYAMI DABLS BORN 1948", size=26, until=b7),
        E("fig", t + 12, ll=mid(a1), dx=110, dy=0, text=f"{MI_CANTON} MILES", size=28, until=b7),
        E("piece", t + 34, name="beads", ll=CANTON, dx=520, dy=-80, ang=-6, until=b7),
    ]
    t = cue(6, "chihuahua", -4)
    els += [E("ink", t, path=a2, w=5, dur=22)]
    els += pins(CHIH, t + 22, [("pin_s", None)], ang=-5)
    els += [
        E("fig", t + 26, ll=CHIH, dx=64, dy=40, text="CHIHUAHUA", size=28),
        E("fig", t + 32, ll=CHIH, dx=176, dy=78, text="IVAN MONTOYA BORN HERE", size=26, until=b7),
        E("fig", t + 14, ll=mid(a2), dx=-40, dy=-34, text=f"{MI_CHIH:,} MILES", size=28, until=b7),
    ]
    # ---- beat 8: the number
    els += card(7, [("Add it up:", b7 + 6)], b8)
    els += [
        E("sheet", cue(7, "eleven", -8), x=1420, y=815, w=900, h=330, seed=55, ang=1.2, until=b9, z=7),
        E("ransom", cue(7, "eleven", -2), x=1420, y=742, text="11 WORKS", size=98, seed=4, every=3, until=b9, z=8),
        E("ransom", cue(7, "twenty", -2), x=1420, y=880, text="25 PLACES", size=98, seed=7, every=3, until=b9, z=8),
        E("ink", cue(7, "places", 12), pts=[(1060, 956), (1420, 949), (1780, 958)], w=22, color=YEL, style="highlight", dur=10, until=b9, z=8),
    ]
    # ---- beat 9: 13 more, left off on purpose
    t = cue(8, "left", -2)
    els += card(8, [("13 more are", b8 + 6), ("left off the map", cue(8, "left", -6))], b9, note=("on purpose.", cue(8, "on", -2)))
    els += [
        E("piece", cue(8, "thirteen", 2), name="house", x=250, y=590, ang=-3, until=b9),
        E("ink", t + 2, cross=None, x=250, y=596, r=84, w=9, dur=8, until=b9, z=4),
        E("fig", t + 12, x=250, y=722, text="NOT PINNED", size=30, ang=-3, until=b9),
        E("fig", cue(8, "off", 2), x=520, y=520, text="HOMES", size=28, ang=2, until=b9),
        E("fig", cue(8, "the", 2), x=548, y=582, text="STUDIOS", size=28, ang=-2, until=b9),
        E("fig", cue(8, "map", 2), x=590, y=644, text="NEIGHBORHOODS", size=28, ang=1.5, until=b9),
    ]
    # ---- beat 10: payoff
    els += card(9, [("Each work is", b9 + 6), ("a web of places.", b9 + 22)], DUR + 1)
    els += [
        E("ransom", cue(9, "more", -2), x=1500, y=520, text="MORE THAN", size=78, seed=8, every=2, z=8),
        E("ransom", cue(9, "a", -2), x=1470, y=665, text="A PIN", size=128, seed=9, every=3, z=8),
        E("piece", cue(9, "pin", 6), name="pin_xl", x=1810, y=690, ang=-6, z=8),
        E("sheet", cue(9, "pin", 0), x=960, y=962, w=900, h=120, seed=90, ang=0.8, z=7),
        E("title", cue(9, "pin", 4), x=960, y=930, text="an annotated map of Detroit art", size=52, font="italic", cps=1.6, anchor="mt", z=8),
        E("ink", cue(9, "pin", 26), pts=[(580, 992), (960, 986), (1340, 994)], w=22, color=YEL, style="highlight", dur=10, z=8),
    ]
    for i, e in enumerate(els): e["id"] = ("m", i)
    for e in els:
        k, at = e["kind"], e["at"]
        if e.get("silent"): continue
        if k in ("piece", "pin") and e.get("slap", True): sfx("slap", at, 0.45)
        elif k in ("sheet", "fig"): sfx("slap", at, 0.35)
        elif k == "title": sfx("type", at, 0.45)
        elif k == "note": sfx("marker", at, 0.55)
        elif k == "ink": sfx("scribble" if e.get("style") == "highlight" else "marker", at, 0.35 if e.get("style") == "highlight" else 0.45)
        elif k == "ransom":
            for i, ch in enumerate(e["text"]):
                if ch not in " .,": sfx("slap", at + i * e.get("every", 3), 0.38)
    for (f0, a), (f1, b) in zip(KEYS, KEYS[1:]):
        if a != b and f1 - f0 < 40: sfx("slide", f0, 0.35)
    sfx("scribble", PAINT_AT, 0.4)
    els.sort(key=lambda e: e["z"])      # stable: map ink < pins < props < tags < sheets < type
    return els


ELS = []


def frame(f):
    global PAPER, SPECKS, ELS
    if PAPER is None:
        PAPER = make_paper(); SPECKS = [make_specks(s) for s in (1, 2, 3)]
    sf = (f // 2) * 2
    c = cam(sf)
    cv = np.empty((H, W, 3), np.float32)
    draw_map(cv, c, sf)
    for el in ELS: draw_el(el, cv, sf, c)
    cv *= PAPER[..., None]
    cv *= SPECKS[(f // 8) % 3][..., None] * 0.35 + 0.65
    return np.clip(cv, 0, 255).astype(np.uint8)


def setup():
    global ELS
    ELS = build()
