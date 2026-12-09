"""Render frames (parallel workers, each to its own segment), synthesize the SFX track, encode for the web.
    python3 render.py            full render -> out/more-than-a-pin.mp4, copied to ../public/video/ with a poster JPG
    python3 render.py --encode   only redo the audio mix + final encode from the already rendered out/video.mp4
There is no voiceover: the only audio is quiet synthesized foley (slap / marker / type / whoosh)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
import sys, subprocess, json, shutil
import numpy as np
from multiprocessing import Process

sys.path.insert(0, HERE)
os.environ["PATH"] = os.path.join(HERE, ".venv", "bin") + os.pathsep + os.environ.get("PATH", "")
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
PUBLIC = os.path.join(HERE, "..", "public", "video")
NAME = "more-than-a-pin"
SR = 44100
WORKERS = 4
CRF = 29            # final H.264 quality; raise it if the file must be smaller
SFX_LEVEL = 0.16    # peak of a full-volume effect (the track is meant to be quiet)


def ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe: return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


FF = ffmpeg()


def worker(i, a, b):
    import mapscene as scene
    scene.setup()
    p = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1920x1080", "-r", "30", "-i", "-",
                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", f"{OUT}/seg{i}.mp4"], stdin=subprocess.PIPE)
    for f in range(a, b):
        p.stdin.write(scene.frame(f).tobytes())
        if f % 100 == 0: print(f"w{i} {f}", flush=True)
    p.stdin.close(); p.wait()


# ---------------------------------------------------------------- placeholder foley
def lp(x, k):
    c = np.cumsum(np.concatenate([[0], x])); return (c[k:] - c[:-k]) / k


def env(n, a, d):
    t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)


def make_sfx():
    r = np.random.default_rng(1); S = {}
    n = int(0.12 * SR); noise = r.normal(0, 1, n + 40)
    thump = np.sin(2 * np.pi * 95 * np.arange(n) / SR) * env(n, 0.002, 0.03)
    S["slap"] = 0.6 * lp(noise, 12)[:n] * env(n, 0.001, 0.025) * 3 + 0.5 * thump
    n = int(0.42 * SR); nz = r.normal(0, 1, n + 200)
    band = lp(nz, 3)[:n] - lp(nz, 30)[:n]
    am = 0.6 + 0.4 * np.sin(2 * np.pi * 9 * np.arange(n) / SR + r.uniform(0, 6))
    S["marker"] = band * am * np.minimum(1, np.arange(n) / (0.02 * SR)) * np.minimum(1, (n - np.arange(n)) / (0.12 * SR)) * 0.9
    n = int(0.5 * SR); t = np.zeros(n)
    for k in range(7):
        s0 = int((k * 0.065 + r.uniform(0, 0.015)) * SR); m = int(0.012 * SR)
        t[s0:s0 + m] += r.normal(0, 1, m) * env(m, 0.0005, 0.003) * 1.2
    S["type"] = lp(np.concatenate([t, np.zeros(4)]), 2)[:n]
    n = int(0.55 * SR); nz = r.normal(0, 1, n + 60)
    S["scribble"] = (lp(nz, 6)[:n] - lp(nz, 50)[:n]) * (0.55 + 0.45 * np.abs(np.sin(2 * np.pi * 11 * np.arange(n) / SR))) * np.hanning(n) * 1.4
    n = int(0.4 * SR); nz = r.normal(0, 1, n + 80)
    S["slide"] = lp(nz, 40)[:n] * np.hanning(n) * 4
    for k in S: S[k] = S[k] / (np.abs(S[k]).max() + 1e-9)
    return S


def mix(events, dur_frames):
    """SFX only (no voiceover to mix under)."""
    N = int(dur_frames / 30 * SR); bus = np.zeros(N + SR, np.float32)
    S = make_sfx(); last = {}
    for name, f, vol in sorted(events, key=lambda e: e[1]):
        if f - last.get(name, -99) < 3: continue     # merge near-simultaneous hits
        last[name] = f
        s0 = int(f / 30 * SR)
        if s0 >= N: continue
        clip = S[name] * vol * SFX_LEVEL
        bus[s0:s0 + len(clip)] += clip[:len(bus) - s0]
    bus = bus[:N]
    bus[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))      # the page loops the video: end on silence
    bus /= max(1.0, np.abs(bus).max() / 0.6)
    import wave
    with wave.open(f"{OUT}/mix.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((bus * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    import mapscene as scene
    scene.setup(); D = scene.DUR
    if "--encode" not in sys.argv:
        cuts = [int(round(D * k / WORKERS)) // 2 * 2 for k in range(WORKERS)] + [D]
        ps = [Process(target=worker, args=(i, cuts[i], cuts[i + 1])) for i in range(WORKERS)]
        [p.start() for p in ps]; [p.join() for p in ps]
        open(f"{OUT}/list.txt", "w").write("".join(f"file 'seg{i}.mp4'\n" for i in range(WORKERS)))
        subprocess.run([FF, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{OUT}/list.txt", "-c", "copy", f"{OUT}/video.mp4"], check=True)
    mix(scene.SFX, D)
    final = f"{OUT}/{NAME}.mp4"
    subprocess.run([FF, "-v", "error", "-y", "-i", f"{OUT}/video.mp4", "-i", f"{OUT}/mix.wav", "-c:v", "libx264", "-preset", "slow", "-crf", str(CRF),
                    "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", final], check=True)
    json.dump(scene.SFX, open(f"{OUT}/sfx_events.json", "w"))
    # poster = the final resting frame
    import cv2
    cv2.imwrite(f"{OUT}/{NAME}.jpg", cv2.cvtColor(scene.frame(D - 1), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 85])
    os.makedirs(PUBLIC, exist_ok=True)
    for ext in ("mp4", "jpg"): shutil.copyfile(f"{OUT}/{NAME}.{ext}", os.path.join(PUBLIC, f"{NAME}.{ext}"))
    print("done", D, "frames,", len(scene.SFX), "sfx events,", round(os.path.getsize(final) / 1e6, 2), "MB ->", os.path.normpath(PUBLIC))
