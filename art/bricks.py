"""Paints the brick wall behind the front page: the same bricks twice, lit by a torch on the left and a torch on the right.
The page adds the two together and lets each flicker by itself.   python3 bricks.py"""
import ctypes, os, subprocess, tempfile
import cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../public/art'; so = f'{tempfile.mkdtemp()}/bricks.so'
subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-std=c++17', '-o', so, f'{HERE}/bricks.cpp'], check=True)
L = ctypes.CDLL(so); F = ctypes.POINTER(ctypes.c_float); L.build(); N = 2048
def lit(x, y, up, tint, ambient):
    o = np.zeros((N, N, 3), np.float32); t = np.array(tint, np.float32); L.light(ctypes.c_float(x), ctypes.c_float(y), ctypes.c_float(up), t.ctypes.data_as(F), ctypes.c_float(ambient), o.ctypes.data_as(F)); return o
def save(name, a, size, q):
    a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA); a = 1 - np.exp(-a * 1.55); a = np.clip(a, 0, 1) ** (1 / 2.2); im = Image.fromarray((a * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
if __name__ == '__main__':
    save('bricks-l', lit(-1, -.55, .42, (1., .60, .30), .16), 1200, 58); save('bricks-r', lit(1, -.75, .36, (1., .55, .26), 0), 1200, 50)
