"""Contact sheet from the finished MP4: python3 sheet_mp4.py out/more-than-a-pin.mp4 sheet.png [n=12]"""
import sys, numpy as np, cv2
cap = cv2.VideoCapture(sys.argv[1]); n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); k = int(sys.argv[3]) if len(sys.argv) > 3 else 12
fr = [int(x) for x in sys.argv[4].split(",")] if len(sys.argv) > 4 else [int(round((i + 0.9) * n / k)) - 1 for i in range(k)]
tiles = []
for f in fr:
    cap.set(cv2.CAP_PROP_POS_FRAMES, min(f, n - 1)); ok, im = cap.read()
    im = cv2.resize(im, (640, 360), interpolation=cv2.INTER_AREA)
    cv2.putText(im, f"{f}  {f / 30:.1f}s", (8, 352), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 255), 2)
    tiles.append(im)
while len(tiles) % 3: tiles.append(np.full_like(tiles[0], 255))
cv2.imwrite(sys.argv[2], np.vstack([np.hstack(tiles[i:i + 3]) for i in range(0, len(tiles), 3)]))
print(n, "frames;", fr)
