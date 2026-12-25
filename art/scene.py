"""Everything the 3D chapel needs: layered windows, pane outlines and stone surfaces."""
import json, os
import numpy as np, cv2
from glass import *
import chapel, roles
from roles import OUT, rays

DIR = os.path.join(OUT, '..', '3d')

def export(name, win, w, h, q=88, extra=None):
    glass, lead, panes = layers(win, w, h, extra)
    save(f'{DIR}/{name}-glass.webp', glass, q); save(f'{DIR}/{name}-lead.webp', lead, 90)
    json.dump(panes, open(f'{DIR}/{name}.json', 'w'), separators=(',', ':'))
    print(name, len(panes), 'panes', sum(os.path.getsize(f'{DIR}/{name}{e}') for e in ('-glass.webp', '-lead.webp', '.json')) // 1024, 'KB')

def wrap(a, s):
    p = int(s * 4) + 2
    return cv2.GaussianBlur(np.pad(a, p, mode='wrap'), (0, 0), s)[p:-p, p:-p]

def tnoise(n, cell, rng, octaves=5, fall=.55, sx=1, sy=1):
    out, amp = np.zeros((n, n), np.float32), 1.
    for _ in range(octaves):
        gx, gy = max(2, int(n / (cell * sx))), max(2, int(n / (cell * sy)))
        g = np.pad(rng.random((gy, gx)).astype(np.float32) - .5, 3, mode='wrap')
        kx, ky = n / gx, n / gy
        X, Y = np.meshgrid((np.arange(n) + .5) / kx + 2.5, (np.arange(n) + .5) / ky + 2.5)
        out += amp * cv2.remap(g, X.astype(np.float32), Y.astype(np.float32), cv2.INTER_CUBIC); amp *= fall; cell = max(2., cell / 2)
    return out

def stone(n, blocks, seed, base, joint, worn=False, tool=1.):
    """Dressed stone: blocks are (x0, y0, x1, y1) in 0..1 and may run past the edge."""
    rng = np.random.default_rng(seed)
    warpx, warpy = tnoise(n, 70, rng, 4) * 5, tnoise(n, 70, rng, 4) * 5
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    dist, bid = np.full((n, n), -1e3, np.float32), np.zeros((n, n), np.int32)
    for i, (x0, y0, x1, y1) in enumerate(blocks):
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                X, Y = xx + warpx + ox, yy + warpy + oy
                e = np.minimum(np.minimum(X - x0 * n, x1 * n - X), np.minimum(Y - y0 * n, y1 * n - Y))
                m = e > dist; dist = np.where(m, e, dist); bid = np.where(m, i, bid)
    k = len(blocks)
    tone, warm, lift = rng.normal(0, .085, k)[bid], rng.normal(0, .035, k)[bid], rng.normal(0, .5, k)[bid]
    chips = tnoise(n, 26, rng, 4)
    edge = np.clip((dist - joint * .5 + chips * 9) / (9 if worn else 6), 0, 1); edge = edge * edge * (3 - 2 * edge)
    ang = rng.uniform(-.9, .9, k)[bid]
    marks = np.sin((xx * np.cos(ang) + yy * np.sin(ang)) * .62 + tnoise(n, 60, rng, 3) * 14) * np.clip(tnoise(n, 90, rng, 3) + .45, 0, 1)
    grain, pits = tnoise(n, 7, rng, 3), tnoise(n, 12, rng, 3)
    pit = np.clip(-pits - .32, 0, 1)
    swell = tnoise(n, 130, rng, 4)
    height = edge * (4.6 + lift * .8) + swell * (2.4 if worn else 3.4) + grain * (.45 if worn else .9) - pit * (3 if worn else 7) + marks * (.1 if worn else .42) * tool
    crack = np.abs(tnoise(n, 150, rng, 5)); cr = np.clip(1 - crack / .006, 0, 1) * np.clip(tnoise(n, 200, rng, 2) * 5, 0, 1)
    height -= cr * 2
    lum = 1 + tone * 1.1 + swell * .22 + grain * .16 - pit * .7 - cr * .5
    lum *= .5 + .5 * edge
    stain = np.clip(tnoise(n, 170, rng, 4, sy=2.6) * 1.6 + .1, 0, 1)
    lum *= 1 - stain * .28
    col = lum[..., None] * np.array(base) * np.dstack([1 + warm, 1 + warm * .3, 1 - warm])
    mortar = np.array([.30, .27, .235]) * (1 + grain[..., None] * .8)
    col = col * edge[..., None] + mortar * .55 * (1 - edge[..., None])
    nm = normal_map(np.pad(height.astype(np.float32), 2, mode='wrap'), .19)[2:-2, 2:-2]
    rough = np.clip((.36 if worn else .82) + grain * .3 + stain * .15 + (1 - edge) * .5 - swell * (.35 if worn else 0), .05, 1)
    return np.clip(col, 0, 1), np.dstack([nm, rough])

def ashlar(rows, seed):
    rng = np.random.default_rng(seed); out = []
    for r in range(rows):
        cuts = np.cumsum(np.concatenate([[rng.uniform(0, .2)], rng.uniform(.8, 1.35, 4)])); cuts = np.concatenate([cuts, [cuts[0] + (cuts[-1] - cuts[0]) * 1.0]])[:5]
        span = cuts[-1] - cuts[0]
        c = (cuts - cuts[0]) / span + rng.uniform(0, 1)
        for a, b in zip(c[:-1], c[1:]): out.append((a % 1, r / rows, a % 1 + (b - a), (r + 1) / rows))
    return out

if __name__ == '__main__':
    os.makedirs(DIR, exist_ok=True)
    for i, f in enumerate((chapel.sun, chapel.tree, chapel.rosewin, chapel.moon, chapel.crown), 1):
        win = f(); win.render(lead=2.3, light=(.5, .42)); export(f'window-{i}', win, 480, 960)
    g = roles.glazier(); g.render(); export('glazier', g, 768, 1024)
    # the rose keeps its carved tracery in the lead layer
    keep = {}
    old = chapel.Window
    class Spy(old):
        def __init__(self, *a, **k): super().__init__(*a, **k); keep['win'] = self
    chapel.Window = Spy; img = chapel.rose_window(960); chapel.Window = old
    win = keep['win']; S = win.w; k = S / 480; m = np.zeros((S, S), np.float32); c = 240
    pol = lambda r, a: (c + r * np.cos(np.radians(a)), c + r * np.sin(np.radians(a)))
    ring = lambda x, y, r, t: cv2.circle(m, (int(x * k * 16), int(y * k * 16)), int(r * k * 16), 1., max(1, int(t * k)), cv2.LINE_AA, 4)
    ring(c, c, 232, 10); ring(c, c, 172, 7); ring(c, c, 78, 6.5)
    for i in range(16):
        a = i * 22.5 + 11.25; x, y = pol(203, a); ring(x, y, 30, 5); p, q = pol(80, a), pol(150, a)
        cv2.line(m, (int(p[0] * k), int(p[1] * k)), (int(q[0] * k), int(q[1] * k)), 1., int(5 * k), cv2.LINE_AA)
        for s in (-1, 1): cv2.polylines(m, [np.round(curve([pol(150, a), pol(163, a + s * 3), pol(171, a + s * 11.25)], False) * k).astype(np.int32)], False, 1., int(4.4 * k), cv2.LINE_AA)
    dt = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5)
    bar = np.clip(dt / (2.6 * k), 0, 1)
    export('rose', win, 1024, 1024, 88, lambda prof, cover: (np.where(m > .4, bar * 3.2 + tnoise(S, 9, np.random.default_rng(1), 3) * .16 + .4, prof), np.maximum(cover, m)))
    # mark carved stone (rather than lead) in its own small mask
    save(f'{DIR}/rose-stone.webp', np.repeat(cv2.resize(m, (512, 512), interpolation=cv2.INTER_AREA)[..., None], 3, 2), 85)
    a, n = stone(1024, ashlar(7, 4), 11, (.56, .515, .45), 7); save(f'{DIR}/wall.webp', a, 82); save(f'{DIR}/wall-n.webp', n, 88)
    slabs = [(0, 0, .42, .3), (.42, 0, .72, .3), (.72, 0, 1, .3), (.2, .3, .55, .62), (.55, .3, .9, .62), (.9, .3, 1.2, .62), (0.05, .62, .38, 1), (.38, .62, .74, 1), (.74, .62, 1.05, 1)]
    a, n = stone(1024, slabs, 23, (.40, .375, .34), 6, True); save(f'{DIR}/floor.webp', a, 82); save(f'{DIR}/floor-n.webp', n, 88)
    print({f: os.path.getsize(f'{DIR}/{f}') // 1024 for f in ('wall.webp', 'wall-n.webp', 'floor.webp', 'floor-n.webp', 'rose-stone.webp')})
