"""Draws the castle gate for the front page, from art/gate.cpp: the wall with a hole where the doors go, once for phones and once for wide
screens; the two doors; and, small, the part of the light that comes from each torch, so the page can let them flicker.   python3 art/gate.py"""
import ctypes, os, subprocess, sys, tempfile, time
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../public/art'; KEEP = os.environ.get('KEEP')
F = ctypes.POINTER(ctypes.c_float); f = ctypes.c_float
TOP, TALL = 7.25, 8.0 # the picture covers 8 metres, up to 7.25
def library():
    so = f'{tempfile.mkdtemp()}/gate.so'; subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-std=c++17', '-o', so, f'{HERE}/gate.cpp'], check=True)
    L = ctypes.CDLL(so); L.draw.argtypes = [f, f, f, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, F]; L.carve(); return L
def draw(L, name, x0, y1, px, w, h, spp, mode):
    if KEEP and os.path.exists(f'{KEEP}/{name}.npy'): return np.load(f'{KEEP}/{name}.npy')
    o = np.zeros((h, w, 10), np.float32); t = time.time(); (L() if callable(L) else L).draw(x0, y1, px, w, h, spp, mode, o.ctypes.data_as(F)); print(name, w, h, round(time.time() - t), 's', flush=True)
    if KEEP: os.makedirs(KEEP, exist_ok=True); np.save(f'{KEEP}/{name}.npy', o)
    return o
def tone(c, gain=1): return (np.clip(1 - np.exp(-c * 1.5 * gain), 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)
def save(name, rgb, alpha, q, size=None):
    im = Image.fromarray(rgb if alpha is None else np.dstack([rgb, (np.clip(alpha, 0, 1) * 255 + .5).astype(np.uint8)]))
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=90); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
if __name__ == '__main__':
    made = []; lib = lambda: made[0] if made else made.append(library()) or made[0]
    for name, high, wide, spp in (('gate', 1560, .64, 16), ('gate-wide', 1200, 1.72, 10)):
        w = int(high * wide); px = TALL / high; a = draw(lib, name, -w * px / 2, TOP, px, w, high, spp, 0); moon, l, r = a[..., 0:3], a[..., 3:6], a[..., 6:9]
        save(name, tone(moon + .78 * (l + r)), a[..., 9], 72 if wide < 1 else 66)
    h = 1300; px = 5.0 / h; d = draw(lib, 'gate-door', -1.11, 4.95, px, int(2.22 / px), h, 16, 1); save('gate-door', tone(d[..., 0:3] * 1.3 + (d[..., 3:6] + d[..., 6:9]), 1.7), d[..., 9], 74)
