"""Paints the dark brick wall a player can choose to have behind the game: one tall piece, with no two bricks alike,
lit from above by a torch just out of sight and, faintly, by the night.   python3 bricks.py"""
import ctypes, os, subprocess, tempfile
import cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../public/art'; so = f'{tempfile.mkdtemp()}/bricks.so'; N = 4096

def build():
    subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-std=c++17', '-o', so, f'{HERE}/bricks.cpp'], check=True)
    L = ctypes.CDLL(so); F = ctypes.POINTER(ctypes.c_float); L.build()
    def lit(x, y, up, tint, ambient):
        o = np.zeros((N, N, 3), np.float32); t = np.array(tint, np.float32); L.light(ctypes.c_float(x), ctypes.c_float(y), ctypes.c_float(up), t.ctypes.data_as(F), ctypes.c_float(ambient), o.ctypes.data_as(F)); return o[:, 1000:1000 + N // 2]
    return lit(-.75, -1, .40, (1., .60, .31), 0), lit(.8, -.6, .55, (.46, .58, 1.), .30)

def picture(torch, night, size=(1080, 2160), q=62):
    a, b = (cv2.resize(x, size, interpolation=cv2.INTER_AREA) for x in (torch, night)); w, h = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = x / w; y = y / w  # both in widths of the picture
    far = np.hypot(x - .16, y + .02); fall = 1 / (1 + (far / .42) ** 2)  # the torch hangs just above the left corner
    edge = 1 - .45 * np.clip(np.abs(x - .5) * 2, 0, 1) ** 3
    o = a * (fall * .62 + .022)[..., None] + b * (.105 * edge)[..., None]
    o = np.clip(1 - np.exp(-o * 1.5), 0, 1) ** (1 / 2.2)
    Image.fromarray((o * 255 + .5).astype(np.uint8)).save(f'{OUT}/bricks.webp', quality=q, method=6); print('bricks', os.path.getsize(f'{OUT}/bricks.webp') // 1024, 'KB', 'mean', round(float(o.mean()), 3))

if __name__ == '__main__': picture(*build())
