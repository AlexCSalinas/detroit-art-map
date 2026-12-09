"""QC: full-resolution stills. python3 still.py 60,340 out_dir"""
import sys, os, cv2, mapscene as ms
ms.setup(); os.makedirs(sys.argv[2], exist_ok=True)
for f in [int(x) for x in sys.argv[1].split(",")]:
    cv2.imwrite(os.path.join(sys.argv[2], f"f{f:04d}.jpg"), cv2.cvtColor(ms.frame(f), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
