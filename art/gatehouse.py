"""Draws the gatehouse and films the walk in.   python3 gatehouse.py still tall|wide, or: film tall|wide out.mp4, or: torch tall
The light is worked out once and kept beside this file's build folder ($WORK), so later pictures start quickly."""
import ctypes as C, math, os, subprocess, sys, time
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.environ.get('WORK', '/tmp/gatehouse'); os.makedirs(WORK, exist_ok=True)
NAMES = ['floor', 'wall', 'towl', 'towr', 'steps', 'tunnel', 'ribs', 'end']
f4 = np.float32

class Shot(C.Structure):
    _fields_ = [('eye', C.c_float * 3)] + [(k, C.c_float) for k in 'yaw pitch roll tanh tanv leaf time torchL torchR inside mist flames leaf2 shut'.split()] + [('eye2', C.c_float * 3)] + [(k, C.c_float) for k in 'yaw2 pitch2 roll2'.split()]

def load(quick=False):
    so = f'{WORK}/gatehouse.so'; src = f'{HERE}/gatehouse.cpp'
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src): subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-fopenmp', '-shared', '-fPIC', '-o', so, src], check=True)
    lib = C.CDLL(so); P = C.POINTER(C.c_float); lib.frame.argtypes = [C.POINTER(Shot), C.c_int, C.c_int, C.c_int, C.c_int, P, P]; lib.torch.argtypes = [C.c_float, C.c_int, C.c_int, C.c_int, C.c_float, C.c_float, C.c_float, C.c_int, P]; lib.settle.argtypes = [C.POINTER(Shot), P, C.POINTER(Shot), P, P, C.c_int, C.c_int, C.c_float, P]; lib.lights.argtypes = [C.c_int, P, P, C.POINTER(C.c_int), C.c_int]
    t = time.time(); lib.carve(); print('carved', round(time.time() - t, 1), flush=True); keep = f'{WORK}/light{"-quick" if quick else ""}.npz'; size = (C.c_int * 4)()
    if os.path.exists(keep) and os.environ.get('BAKE') != '1':
        d = np.load(keep)
        for i, n in enumerate(NAMES): L, I, s = d[n + 'L'].astype(f4), d[n + 'I'].astype(f4), d[n + 's']; size[:] = [int(v) for v in s]; lib.lights(i, L.ctypes.data_as(P), I.ctypes.data_as(P), size, 1)
        print('light read back', flush=True); return lib
    for i, n in enumerate(NAMES): t = time.time(); lib.bake(i, 1 if quick else 4); print('light on', n, round(time.time() - t, 1), flush=True)
    for k in range(2):
        for i, n in enumerate(NAMES): lib.gather(i, 24 if quick else 140, k)
    print('and round corners', flush=True); out = {}
    for i, n in enumerate(NAMES):
        lib.lights(i, None, None, size, 0); L, I = np.zeros(size[0], f4), np.zeros(size[1], f4); lib.lights(i, L.ctypes.data_as(P), I.ctypes.data_as(P), size, 0); out[n + 'L'] = L.astype(np.float16); out[n + 'I'] = I; out[n + 's'] = np.array(size[:])
    np.savez(keep, **out); return lib

ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
SHAPE = {'tall': (0.5625, 74.0, 10.5), 'wide': (1.7778, 52.0, 8.0)}  # width to height, how much is seen from top to bottom, how far up you look (degrees)

# A heavy door as it really goes: the bar comes up, the leaves are pushed off their latch, gather way, and are stopped by the wall with a small shudder.
WIDE, STEP = math.radians(84), 1 / 480
def swing(seconds):
    a = v = 0.; out = []
    for i in range(int(seconds / STEP) + 2):
        t = i * STEP; out.append(a)
        if t < .34: a = math.radians(.55) * math.sin(t / .34 * math.pi) ** 2; continue
        push = 1.95 * ease(.34, 1.0, t) * ease(2.25, 1.55, t); v += (push - 1.05 * v) * STEP; a += v * STEP
        if a > WIDE: a = WIDE; v *= -.10
    return out
SWING = swing(9)
leaf = lambda t: SWING[min(len(SWING) - 1, max(0, int(t / STEP)))]

START, LONG = 6.35, 5.0  # how far off you stand, and how long it all takes
def speed(t): return 2.12 * ease(.75, 1.95, t)
DIST = np.cumsum([speed(i / 480) / 480 for i in range(480 * 9)])
def body(t):
    """Where your eyes are. You stand a moment, then walk: each step lifts you a little, sways you a little, and the head steadies what it looks at."""
    went = float(DIST[min(len(DIST) - 1, max(0, int(t * 480)))]); k = ease(.75, 1.5, t); ph = went / .92 * math.pi  # one step every .92 m, a brisk walk
    y = 1.66 + k * .024 * (1 - math.cos(2 * ph)) - k * .012 + .003 * math.sin(t * 1.7); x = k * .020 * math.sin(ph) + .02 * math.sin(t * .6); return went, x, y, k, ph
def shot(kind, t, dt=0., flames=1.):
    s = Shot(); aspect, seen, up = SHAPE[kind]; s.tanv = math.tan(math.radians(seen / 2)); s.tanh = s.tanv * aspect
    for i, u in enumerate((t, t + dt)):
        went, x, y, k, ph = body(u); near = ease(.8, 4.2, u); pitch = math.radians(up + (-.3 - up) * near) + k * .0028 * math.cos(2 * ph + .6); yaw = -x * .10 + k * .0035 * math.sin(ph + .4); roll = k * .0035 * math.sin(ph)
        (s.eye if i == 0 else s.eye2)[:] = [x, y, START - went]
        if i == 0: s.yaw, s.pitch, s.roll = yaw, pitch, roll
        else: s.yaw2, s.pitch2, s.roll2 = yaw, pitch, roll
    fl = lambda p: 1 + .10 * math.sin(t * 11.3 + p) * math.sin(t * 4.1 + p * 2) + .07 * math.sin(t * 17.9 + p * 3) + .05 * math.sin(t * 6.7 + p)
    s.leaf = leaf(t); s.time = t + 20; s.torchL, s.torchR = fl(0.3), fl(2.1); s.inside = 1.; s.mist = 1. - .42 * ease(1.7, 2.9, t); s.flames = flames; return s

def develop(c, t, gain=1.):
    """From light to a picture: glare from anything bright, eyes that open and close, and a curve like film's."""
    h, w = c.shape[:2]; near = ease(3.75, 5.0, t); expo = 1.65 * gain * (1 - .30 * ease(.9, 2.0, t) * (1 - near)) * (1 + 1.6 * near ** 2); glare = np.zeros_like(c); q = np.minimum(c, 14.); tot = 0
    for k in range(6):
        q = cv2.resize(q, (max(2, q.shape[1] // 2), max(2, q.shape[0] // 2)), interpolation=cv2.INTER_AREA); g = cv2.GaussianBlur(q, (0, 0), 1.6); a = (1.0, .8, .7, .6, .55, .5)[k]; glare += cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC) * a; tot += a
    c = c * (1 - .10) + glare / tot * (.16 + .30 * near); c = np.maximum(c, 0) * expo; A = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]], f4); B = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]], f4)
    c = c @ A.T; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); c = np.clip(c @ B.T, 0, 1); c = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    y, x = np.mgrid[0:h, 0:w].astype(f4); d = ((x / w - .5) ** 2 + (y / h - .5) ** 2) * 2; return c * (1 - .42 * (1 - near) * np.clip(d, 0, 1) ** 1.2)[..., None]

ptr = lambda a: a.ctypes.data_as(C.POINTER(C.c_float))
def picture(lib, s, w, h, spp, seed=0, far=None):
    out = np.zeros((h, w, 3), f4); lib.frame(C.byref(s), w, h, spp, seed, ptr(out), None if far is None else ptr(far)); return out
grain = np.random.default_rng(5).normal(0, 1, (64, 512, 512)).astype(f4)
def finish(c, i=0, k=.0045):
    h, w = c.shape[:2]; g = np.tile(grain[i % 64], (h // 512 + 1, w // 512 + 1))[:h, :w, None]; return (np.clip(c + g * k, 0, 1) * 255 + .5).astype(np.uint8)
if __name__ == '__main__':
    mode, kind = sys.argv[1], sys.argv[2]; quick = os.environ.get('QUICK') == '1'; lib = load(quick)
    if mode == 'try':  # try tall 0,1.2,2 height spp out
        hh, spp = int(sys.argv[4]), int(sys.argv[5]); ims = []
        for t in [float(v) for v in sys.argv[3].split(',')]: a = time.time(); w = int(round(hh * SHAPE[kind][0] / 2)) * 2; ims.append(finish(develop(picture(lib, shot(kind, t), w, hh, spp), t))); print(t, round(time.time() - a, 1), 's', flush=True)
        c = int(os.environ.get('COLS', '4')); r = (len(ims) + c - 1) // c; o = np.zeros((hh * r, ims[0].shape[1] * c, 3), np.uint8)
        for i, m in enumerate(ims): o[i // c * hh:i // c * hh + hh, i % c * m.shape[1]:(i % c + 1) * m.shape[1]] = m
        cv2.imwrite(sys.argv[6], o[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 92]); print(o.shape)

    if mode == 'still':  # still tall|wide [height] [looks]: the front page, twice: torches low, torches high
        from PIL import Image
        hh = int(sys.argv[3]) if len(sys.argv) > 3 else (1920 if kind == 'tall' else 1440); spp = int(sys.argv[4]) if len(sys.argv) > 4 else 24; w = int(round(hh * SHAPE[kind][0] / 2)) * 2
        for name, k in (('', .80), ('-high', 1.32)):
            s = shot(kind, 0, flames=0.); s.torchL = s.torchR = k; path = f'{HERE}/../public/art/gate-{kind}{name}.webp'; a = time.time(); Image.fromarray(finish(develop(picture(lib, s, w, hh, spp), 0), 3, .004)).save(path, quality=90, method=6); print(path, os.path.getsize(path) // 1024, 'KB', round(time.time() - a), 's', flush=True)
    if mode == 'film':  # film tall|wide out.mp4 [height] [looks a dot] [from] [to]
        FPS = int(os.environ.get('FPS', '60')); hh = int(sys.argv[4]) if len(sys.argv) > 4 else (1280 if kind == 'tall' else 720); spp = int(sys.argv[5]) if len(sys.argv) > 5 else 3; a, b = (float(sys.argv[6]), float(sys.argv[7])) if len(sys.argv) > 7 else (0., LONG + .25); w = int(round(hh * SHAPE[kind][0] / 2)) * 2
        ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{hh}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', os.environ.get('CRF', '23'), '-profile:v', 'high', '-level', '4.0', '-pix_fmt', 'yuv420p', '-x264-params', 'aq-mode=3:aq-strength=1.0:keyint=60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart', sys.argv[3]], stdin=subprocess.PIPE)
        before = old = None; far = np.zeros((hh, w), f4); began = time.time(); n0, n1 = round(a * FPS), round(b * FPS)
        for i in range(n0 - 3, n1):  # three goes at the first picture, so that it is as smooth as the rest
            t = max(n0, i) / FPS; s = shot(kind, t, .5 / FPS); c = picture(lib, s, w, hh, spp, i + 40, far)
            if before is not None: d = np.empty_like(c); lib.settle(C.byref(old), ptr(before), C.byref(s), ptr(c), ptr(far), w, hh, .84, ptr(d)); c = d
            before, old = c, s
            if i >= n0: ff.stdin.write(finish(develop(c, t), i, .0035).tobytes())
            if i % 30 == 0: print(i, round(time.time() - began), 's', flush=True)
        ff.stdin.close(); ff.wait(); import json; json.dump({'length': round(b - a, 3), 'title': round(b - a, 3), 'lands': round(next(i for i, v in enumerate(SWING) if v >= WIDE) * STEP, 3), 'cues': []}, open(sys.argv[3][:-3] + 'json', 'w')); print('film', os.path.getsize(sys.argv[3]) // 1024, 'KB', round(time.time() - began), 's')
    if mode == 'torch':  # a strip of 32 pictures of a flame that ends where it began, developed like the film
        from PIL import Image
        w, h, n, T = 112, 154, 32, 2.; o = np.zeros((h, w * n, 4), f4)
        def burn(t): a = np.zeros((h, w, 3), f4); lib.torch(t + 20, 21, w, h, .54, .74, .026, 6, ptr(a)); return a
        for i in range(n):
            t = i / n * T; k = ease(0, 1, i / n); c = burn(t + T) * (1 - k) + burn(t) * k; d = develop(np.pad(c, ((64, 64), (64, 64), (0, 0))), 1.)[64:-64, 64:-64]; m = np.clip(d.max(-1), 0, 1); a = np.where(m < .012, 0, m ** .85)
            o[:, i * w:i * w + w, :3] = d / np.maximum(a, 1e-3)[..., None]; o[:, i * w:i * w + w, 3] = a
        path = f'{HERE}/../public/art/torch.webp'; Image.fromarray((np.clip(o, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(path, quality=84, method=6); print('torch', os.path.getsize(path) // 1024, 'KB')
