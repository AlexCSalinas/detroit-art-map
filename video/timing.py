"""Hand-authored timing. There is no voiceover: each span is when the line WOULD be spoken at a calm reading pace,
so cue(beat, "word") still works and every piece lands on a word. Words are spread inside a span by syllable weight."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
import json, re

FPS = 30
SPANS = [
    (0.40, 2.00, "Start with one pin."),                          # 0
    (3.40, 5.40, "Detroit is 36 miles east."),                    # 1
    (6.90, 9.30, "But the art won't stay on its pin."),           # 2
    (13.00, 15.00, "It gets shown in Grand Rapids."),             # 3
    (16.10, 17.30, "Funded in Troy."),                            # 4
    (18.40, 19.90, "Archived in Ann Arbor."),                     # 5
    (21.00, 22.70, "It starts in Mississippi."),                  # 6
    (23.80, 24.80, "In Chihuahua."),                              # 7
    (26.40, 28.40, "Eleven works. Twenty-five places."),          # 8
    (29.30, 31.60, "Thirteen more left off the map on purpose."),  # 9
    (32.60, 33.70, "More than a pin."),                           # 10
]
# span index where each beat (one title card) starts
BEATS = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10]
DURATION = 33.70
SYL = {"36": 4, "detroit": 2, "miles": 1, "rapids": 2, "funded": 2, "archived": 2, "arbor": 2, "mississippi": 4, "chihuahua": 4,
       "eleven": 3, "twentyfive": 3, "places": 2, "thirteen": 2, "purpose": 2, "more": 1, "shown": 1}


def syl(w):
    w = re.sub(r"[^a-z0-9]", "", w.lower())
    if w in SYL: return SYL[w]
    return max(1, len(re.findall(r"[aeiouy]+", w)) - (1 if w.endswith("e") and len(w) > 3 else 0))


words = []
for i, (a, b, text) in enumerate(SPANS):
    ws = text.split(); wt = [syl(w) for w in ws]; tot = sum(wt); t = a
    for w, k in zip(ws, wt):
        words.append({"w": re.sub(r"[^a-z0-9]", "", w.lower()), "raw": w, "t": round(t, 3), "f": round(t * FPS), "span": i})
        t += (b - a) * k / tot

json.dump({"words": words, "beats": BEATS, "spans": SPANS, "duration": DURATION}, open(os.path.join(HERE, "timing.json"), "w"), indent=1)
if __name__ == "__main__":
    for w in words: print(f'{w["f"]:4d} {w["raw"]}')
