"""The five vigil windows (whole and broken), the rose window, stone and shutters."""
import os, sys
import numpy as np, cv2
from glass import *
from roles import OUT, rays, quarry, rose, briar, W, H

w5, h5 = 240, 480

def frame(seed, bg, edge, size=40):
    win = Window(w5, h5, seed, lancet(5, 5, w5 - 10, h5 - 10))
    win.add(lancet(5, 5, w5 - 10, h5 - 10), edge, vary=.05, cells=lambda x, y: (np.floor(y / 22).astype(int) + 1) * 2 + (x > w5 / 2))
    win.inner = lancet(22, 28, w5 - 44, h5 - 50)
    win.add(win.inner, bg, vary=.06, cells=quarry(size))
    return win

def medal(win, cx, cy, r, ring, fill, n=12):
    win.add(ellipse(cx, cy, r, r), ring, cells=rays(cx, cy, n), vary=.05, glow=1.1)
    win.add(ellipse(cx, cy, r * .82, r * .82), fill, cells=rays(cx, cy, 6, off=.3), vary=.05)

def star(cx, cy, r, k, inner=.5, a0=-90):
    a = np.radians(a0 + np.arange(k * 2) * 180 / k); q = np.where(np.arange(k * 2) % 2, r * inner, r)
    return np.stack([cx + np.cos(a) * q, cy + np.sin(a) * q], 1)

def sun():
    w = frame(101, ['#1E4FBF', '#2A5FD0', '#1A44A8'], ['#F2A51D', '#C61F3B'])
    medal(w, 120, 214, 80, ['#C61F3B', '#AD1733'], ['#163A94', '#1E4FBF'])
    w.add(star(120, 214, 64, 12, .62), ['#F2A51D', '#F6B63C'], cells=rays(120, 214, 24), glow=1.2)
    w.add(ellipse(120, 214, 34, 34), ['#FBE08A'], glow=1.35)
    for d in (-1, 1):
        w.line([(120 + d * 6 , 207), (120 + d * 13, 203), (120 + d * 20, 207)], 1.6); w.line([(120 + d * 7, 211), (120 + d * 13, 214), (120 + d * 19, 211)], 1.2)
    w.line([(120, 206), (117, 221), (122, 222)], 1.3); w.line([(110, 230), (120, 233), (130, 230)], 1.6, taper=True)
    for y in (352, 408): w.add(star(120, y, 26, 4, .45), ['#F2A51D'], cells=rays(120, y, 4), glow=1.15)
    return w

def tree():
    w = frame(102, ['#F0D9A0', '#E9C77E', '#F4E6BE'], ['#18966A', '#8A4B20'])
    w.add(curve([(112, 452, 1), (112, 300), (92, 262), (120, 240), (148, 262), (128, 300), (128, 452, 1)]), ['#8A4B20', '#6F3A17'], split=40)
    rng = np.random.default_rng(3)
    for x, y in [(120, 128), (84, 168), (156, 168), (120, 178), (66, 216), (174, 216), (98, 222), (142, 222), (78, 262), (162, 262)]:
        w.add(ellipse(x, y, 28, 25, rng.uniform(0, 90)), ['#18966A', '#22A878', '#0F7A53', '#3DB36B'], split=26, vary=.07)
    for x, y in [(100, 150), (146, 190), (72, 232), (164, 244), (118, 206)]: w.add(ellipse(x, y, 8, 8), '#D21F45', glow=1.3)
    w.add(curve([(40, 456, 1), (80, 420), (120, 412), (160, 420), (200, 456, 1)]), ['#0F7A53', '#18966A'], split=34)
    return w

def rosewin():
    w = frame(103, ['#B3143A', '#C61F3B', '#961030'], ['#F0D9A0', '#18966A'])
    medal(w, 120, 206, 84, ['#F0D9A0', '#E9C77E'], ['#6A1030', '#7E1438'])
    for r, n, c in ((64, 8, ['#E83A5C', '#D21F45']), (44, 6, ['#F2617C', '#E83A5C']), (25, 5, ['#F9A3B2', '#F2617C'])):
        for k in range(n):
            a = 2 * np.pi * k / n + r
            w.add(ellipse(120 + np.cos(a) * r * .62, 206 + np.sin(a) * r * .62, r * .5, r * .4, np.degrees(a) + 90), c, vary=.05, glow=1.15, lead=.8)
    w.add(ellipse(120, 206, 11, 11), '#F2B33A', glow=1.3)
    w.add(curve([(117, 290, 1), (112, 360), (118, 456, 1), (125, 456, 1), (120, 360), (124, 290, 1)]), ['#18966A', '#0F7A53'], split=40)
    for d, y in ((-1, 340), (1, 384)): w.add(curve([(119, y, 1), (119 + d * 26, y - 26), (119 + d * 56, y - 20, 1), (119 + d * 34, y + 4)]), ['#22A878', '#18966A'], split=22, glow=1.1)
    return w

def moon():
    w = frame(104, ['#5A2A7A', '#4A2068', '#6B348E'], ['#C3D3E2', '#1E4FBF'])
    medal(w, 120, 200, 82, ['#C3D3E2', '#A9BACC'], ['#152453', '#1B2E6B'])
    t = np.linspace(-1.9, 1.9, 40)
    out = np.stack([112 - np.cos(t) * 54 + 0, 200 + np.sin(t) * 54], 1); inn = np.stack([130 - np.cos(t[::-1] * .78) * 46 + 4, 200 + np.sin(t[::-1] * .92) * 48], 1)
    w.add(np.concatenate([out, inn]), ['#F4EFD8', '#E6EEF6', '#F9F6E6'], split=30, vary=.03, glow=1.35)
    for x, y, r in ((146, 188, 17), (160, 226, 10), (128, 160, 9), (76, 330, 18), (164, 352, 14), (120, 402, 20)): w.add(star(x, y, r, 4, .36), '#F2C04A', glow=1.3, lead=.7)
    return w

def crown():
    w = frame(105, ['#127A6B', '#0F6B5E', '#17907C'], ['#7A2FA8', '#F2A51D'])
    medal(w, 120, 208, 82, ['#7A2FA8', '#6A2596'], ['#C61F3B', '#AD1733'])
    w.add(np.array([[70, 244], [62, 172], [92, 204], [120, 152], [148, 204], [178, 172], [170, 244]]), ['#F2B33A', '#E99B24', '#F7C757'], split=30, glow=1.2)
    w.add(np.array([[70, 244], [170, 244], [168, 262], [72, 262]]), ['#F7D77A', '#E99B24'], split=20, glow=1.15)
    for x, y, c in ((62, 170, '#2A5BD7'), (120, 148, '#F6F0DE'), (178, 170, '#2A5BD7'), (96, 228, '#18966A'), (120, 224, '#D21F45'), (144, 228, '#18966A')): w.add(ellipse(x, y, 8, 8), c, glow=1.35, lead=.8)
    for y, c in ((344, '#F2B33A'), (404, '#F2B33A')): w.add(star(120, y, 24, 6, .55), c, cells=rays(120, y, 6), glow=1.15)
    return w

def shatter_map(h, w, cx, cy, rng, spokes=17):
    """Radial cracks crossed by jagged rings, as real glass breaks round a blow."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a, r = np.arctan2(yy - cy, xx - cx), np.hypot(xx - cx, yy - cy)
    a = a + .16 * np.sin(r / 37 + 2 * a) + (noise(h, w, 60, rng) - .5) * .5
    cuts = np.sort(rng.uniform(-np.pi, np.pi, spokes))
    s = np.searchsorted(cuts, (a + np.pi) % (2 * np.pi) - np.pi) % spokes
    k = rng.uniform(.75, 1.3, spokes)[s]
    ring = np.searchsorted([26, 58, 96, 140, 200], r * k)
    return s * 10 + ring, ring, s

def broken(win, rgba, seed, cx=.5, cy=.42, size=1.):
    """The same window after a traitor has been at it."""
    rng = np.random.default_rng(seed); h, w = rgba.shape[:2]
    ids, ring, s = shatter_map(h, w, w * cx, h * cy, rng)
    lost = np.zeros((h, w), bool)
    reach = rng.choice([2, 3, 3, 4], 17)
    for k in range(17): lost |= (s == k) & (ring < reach[k])
    lost &= rgba[..., 3] > .5
    e = np.zeros((h, w), np.uint8)
    e[:, 1:] |= ids[:, 1:] != ids[:, :-1]; e[1:] |= ids[1:] != ids[:-1]
    crack = cv2.GaussianBlur(e.astype(np.float32), (0, 0), .7) * 1.6
    img = rgba[..., :3].copy()
    grey = img.mean(2, keepdims=True)
    img = (grey * .45 + img * .55) * np.array([.5, .5, .62])
    img = img + np.clip(crack, 0, 1)[..., None] * np.array([.5, .55, .62]) * .8
    rim = np.clip(1 - cv2.distanceTransform(1 - lost.astype(np.uint8), cv2.DIST_L2, 3) / 3.5, 0, 1) * ~lost
    img += rim[..., None] * np.array([.6, .68, .75])
    yy = np.linspace(0, 1, h)[:, None]
    sky = np.dstack([.10 + .1 * yy, .04 + .02 * yy, .09 + .04 * yy]) * np.ones((h, w, 1)) * (.7 + .8 * noise(h, w, 70, rng, (2.4, .7))[..., None])
    hole = cv2.GaussianBlur(lost.astype(np.float32), (0, 0), .8)[..., None]
    img = img * (1 - hole) + sky * hole
    # briars push in through the gap
    t = Window(w5, h5, seed, None)
    for pts in ([(20, 470), (70, 380), (60, 290), (120, 230), (150, 150), (210, 120)], [(226, 440), (170, 360), (190, 280), (120, 260), (80, 180), (28, 150)], [(120, 474), (140, 400), (100, 330), (128, 250), (110, 170)]):
        c = curve(pts, False, 30); g = np.gradient(c, axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; nr = np.stack([-g[:, 1], g[:, 0]], 1)
        t.fillpaint(np.concatenate([c + nr * np.linspace(6.5, 2, len(c))[:, None], (c - nr * np.linspace(6.5, 2, len(c))[:, None])[::-1]]), 1)
        for k in range(8, len(c) - 4, 13):
            d = 1 if (k // 13) % 2 else -1
            t.fillpaint(np.array([c[k] - g[k] * 5, c[k] + g[k] * 5, c[k] + nr[k] * d * 19 + g[k] * 6]), 1)
    v = cv2.resize(t.paint, (w, h), interpolation=cv2.INTER_AREA)
    gx = cv2.Sobel(cv2.GaussianBlur(v, (0, 0), 1.6), cv2.CV_32F, 1, 1)
    hi = np.clip(-(cv2.Sobel(cv2.GaussianBlur(v, (0, 0), 1.3), cv2.CV_32F, 1, 0) * -.6 + cv2.Sobel(cv2.GaussianBlur(v, (0, 0), 1.3), cv2.CV_32F, 0, 1) * -.7), 0, 1)
    vine = np.array([.045, .07, .06]) + hi[..., None] * np.array([.30, .42, .34])
    img = img * (1 - v[..., None]) + vine * v[..., None]
    return np.dstack([img, rgba[..., 3]])

def rose_window(size=900):
    R = 236; c = 240
    win = Window(480, 480, 7, ellipse(c, c, R, R))
    stone = ['#B9AE9E']
    win.add(ellipse(c, c, R, R), ['#1E4FBF', '#1A44A8', '#2A5FD0'], cells=rays(c, c, 48, (190,)), vary=.05)
    pol = lambda r, a: (c + r * np.cos(np.radians(a)), c + r * np.sin(np.radians(a)))
    # outer ring of roundels
    for k in range(16):
        a = k * 22.5 + 11.25; x, y = pol(203, a)
        win.add(ellipse(x, y, 30, 30), ['#C61F3B', '#D93350'] if k % 2 else ['#F2A51D', '#E98B1B'], cells=rays(x, y, 8), vary=.05, glow=1.1)
        win.add(ellipse(x, y, 15, 15), ['#F6E3A6'] if k % 2 else ['#7A2FA8'], cells=rays(x, y, 4), glow=1.2)
    win.add(ellipse(c, c, 172, 172), ['#6A1030', '#7E1438', '#5A0C28'], cells=rays(c, c, 32, (150,)), vary=.05)
    # sixteen long petals
    for k in range(16):
        a = k * 22.5
        pts = [(*pol(70, a), 1), pol(100, a - 7), pol(138, a - 8.6), (*pol(170, a), 1), pol(138, a + 8.6), pol(100, a + 7)]
        pal = [['#F2A51D', '#F6B63C', '#E98B1B'], ['#18966A', '#22A878', '#0F7A53'], ['#2A5BD7', '#1E4FBF', '#4C7BE8'], ['#D21F45', '#B3143A', '#E83A5C']][k % 4]
        win.add(curve(pts), pal, cells=lambda x, y: (np.hypot(x - c, y - c) // 26).astype(int) + 1, vary=.05, glow=1.15)
        x, y = pol(144, a); win.add(ellipse(x, y, 8, 8), '#FBE9B0', glow=1.35)
    win.add(ellipse(c, c, 78, 78), ['#7A2FA8', '#6A2596'], cells=rays(c, c, 16), vary=.05)
    for k in range(8):
        x, y = pol(50, k * 45 + 22.5); win.add(ellipse(x, y, 24, 17, k * 45 + 22.5), ['#F2A51D', '#F7C757'], cells=rays(x, y, 2), glow=1.2)
    win.add(ellipse(c, c, 36, 36), ['#D21F45', '#B3143A', '#E83A5C'], cells=rays(c, c, 8), glow=1.2)
    win.add(ellipse(c, c, 17, 17), '#FFF1BF', glow=1.45)
    img = win.render(lead=2.4, light=(.5, .5), out=size / 480)
    # carved stone tracery laid over the glass
    S = size * 2; k = S / 480; m = np.zeros((S, S), np.float32)
    def ring(x, y, r, t): cv2.circle(m, (int(x * k * 16), int(y * k * 16)), int(r * k * 16), 1., max(1, int(t * k)), cv2.LINE_AA, 4)
    ring(c, c, 233, 9); ring(c, c, 172, 6.5); ring(c, c, 78, 6)
    for i in range(16):
        x, y = pol(203, i * 22.5 + 11.25); ring(x, y, 30, 4.5)
        a = i * 22.5 + 11.25; p, q = pol(80, a), pol(150, a)
        cv2.line(m, (int(p[0] * k), int(p[1] * k)), (int(q[0] * k), int(q[1] * k)), 1., int(4.4 * k), cv2.LINE_AA)
        for d in (-1, 1):
            arc = curve([pol(150, a), pol(163, a + d * 3), pol(171, a + d * 11.25)], False); cv2.polylines(m, [np.round(arc * k).astype(np.int32)], False, 1., int(4 * k), cv2.LINE_AA)
    rng = np.random.default_rng(2)
    height = cv2.GaussianBlur(m, (0, 0), 1.1 * k) + .1 * cv2.GaussianBlur(m, (0, 0), .4 * k)
    gx, gy = cv2.Sobel(height, cv2.CV_32F, 1, 0), cv2.Sobel(height, cv2.CV_32F, 0, 1)
    lit = np.clip(.42 + (gx * .5 + gy * .9) * 5.5, .1, 1.25)
    st = np.array([.44, .4, .42]) * (lit * (.75 + .5 * noise(S, S, 14, rng)))[..., None]
    st, a = cv2.resize(st.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA), cv2.resize(m, (size, size), interpolation=cv2.INTER_AREA)[..., None]
    halo = cv2.GaussianBlur(img[..., :3], (0, 0), 9) * .28
    rgb = img[..., :3] * (1 - a) + (st + halo) * a
    return np.dstack([rgb, np.maximum(img[..., 3], a[..., 0] * (np.hypot(*np.mgrid[-1:1:size * 1j, -1:1:size * 1j]) < .995))])

def wall(w=1024, h=1024):
    """Tileable chapel stone."""
    rng = np.random.default_rng(9); m = np.zeros((h, w), np.float32); tone = np.zeros((h, w), np.float32)
    rows = 8; rh = h // rows
    for r in range(rows):
        x, xs = int(rng.integers(0, 90)), []
        cuts = np.sort(np.concatenate([[0], np.cumsum(rng.uniform(.8, 1.3, 5))])); cuts = cuts / cuts[-1] * w
        for a, b in zip(cuts[:-1], cuts[1:]):
            t = rng.uniform(-.13, .13)
            for o in (-w, 0, w):
                p, q = (int(a + x + o + 4), r * rh + 4), (int(b + x + o - 4), (r + 1) * rh - 4)
                cv2.rectangle(m, p, q, 1., -1); cv2.rectangle(tone, p, q, float(t), -1)
    def tnoise(s, o): # wraps at the edges
        n = np.zeros((h, w), np.float32); amp = 1.
        for _ in range(o):
            g = rng.random((max(2, h // s), max(2, w // s))).astype(np.float32); g = np.pad(g, 2, mode='wrap')
            k = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)[2 * s:2 * s + h, 2 * s:2 * s + w]
            n += amp * k; amp *= .55; s = max(2, s // 2)
        return n / n.mean() / 2
    wrap = lambda a, s: cv2.GaussianBlur(np.pad(a, 40, mode='wrap'), (0, 0), s)[40:-40, 40:-40]
    height = wrap(m, 3.2) + .55 * tnoise(64, 5)
    gx, gy = cv2.Sobel(np.pad(height, 1, mode='wrap'), cv2.CV_32F, 1, 0)[1:-1, 1:-1], cv2.Sobel(np.pad(height, 1, mode='wrap'), cv2.CV_32F, 0, 1)[1:-1, 1:-1]
    lum = (.72 + tone * wrap(m, 2) + (gx * .3 + gy * .5) * .8) * (.5 + .5 * wrap(m, 2)) * (.72 + .56 * tnoise(128, 3))
    return np.clip(lum[..., None] * np.array([.27, .22, .285]), 0, 1)

def shutter(w=300, h=960):
    """One oak leaf of a pair; the page mirrors it for the other side."""
    rng = np.random.default_rng(12); planks = 3; pw = w / planks
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); p = (xx // pw).astype(int)
    img = np.zeros((h, w), np.float32)
    for k in range(planks):
        warp = noise(h, w, 170, rng, (.5, 1.6)) * 90
        ringy = .5 + .5 * np.sin((xx * 1.15 + warp + k * 71) / 5.2)
        grain = noise(h, w, 9, rng, (.35, 14), 4)
        img = np.where(p == k, (.46 + .2 * ringy ** 2 + .46 * (grain - .5) + rng.uniform(-.05, .05)), img)
    e = np.abs((xx + pw / 2) % pw - pw / 2)
    img *= np.clip(.25 + e / 7, 0, 1); img += np.exp(-((e - 7) / 2.4) ** 2) * .08
    rgb = img[..., None] * np.array([.56, .35, .2]) + np.array([.02, .012, .012])
    # wrought-iron straps
    m = np.zeros((h * 2, w * 2), np.float32)
    for y in (h * .16, h * .5, h * .84):
        Y = int(y * 2); cv2.rectangle(m, (0, Y - 24), (int(w * 1.45), Y + 24), 1., -1)
        for d in (-1, 1): cv2.polylines(m, [np.round(curve([(w * 1.4, Y), (w * 1.62, Y + d * 10), (w * 1.7, Y + d * 52), (w * 1.54, Y + d * 66), (w * 1.5, Y + d * 44)], False)).astype(np.int32)], False, 1., 17, cv2.LINE_AA)
        cv2.fillPoly(m, [np.array([[int(w * 1.44), Y - 24], [int(w * 1.86), Y], [int(w * 1.44), Y + 24]])], 1., cv2.LINE_AA)
    cv2.circle(m, (int(w * 2 - 74), int(h * 1.18)), 38, 1., 13, cv2.LINE_AA)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)
    sh = cv2.GaussianBlur(np.roll(m, (6, 4), (0, 1)), (0, 0), 5)[..., None]; rgb = rgb * (1 - .65 * sh)
    b = cv2.GaussianBlur(m, (0, 0), 2.2); g = cv2.Sobel(b, cv2.CV_32F, 1, 0) * .5 + cv2.Sobel(b, cv2.CV_32F, 0, 1) * .85
    iron = np.array([.115, .11, .135]) * (.7 + .7 * noise(h, w, 7, rng))[..., None] + np.clip(g * 1.3, 0, 1)[..., None] * np.array([.42, .42, .5])
    rgb = rgb * (1 - m[..., None]) + iron * m[..., None]
    for y in (h * .16, h * .5, h * .84):
        for x in (w * .12, w * .4, w * .66):
            cv2.circle(rgb, (int(x), int(y)), 6, (.2, .19, .23), -1, cv2.LINE_AA); cv2.circle(rgb, (int(x) - 1, int(y) - 2), 2, (.6, .6, .68), -1, cv2.LINE_AA)
    return np.clip(rgb, 0, 1)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); size = lambda n: print(n, os.path.getsize(f'{OUT}/{n}') // 1024, 'KB')
    for i, f in enumerate((sun, tree, rosewin, moon, crown), 1):
        win = f(); img = win.render(lead=2.3, light=(.5, .42))
        save(f'{OUT}/window-{i}.webp', img, 86); size(f'window-{i}.webp')
        save(f'{OUT}/broken-{i}.webp', broken(win, img, 200 + i), 84); size(f'broken-{i}.webp')
    save(f'{OUT}/rose.webp', rose_window(), 84); size('rose.webp')
    for px in (192, 512):
        im = cv2.resize(rose_window(900), (int(px * .92),) * 2, interpolation=cv2.INTER_AREA); bg = np.ones((px, px, 3)) * hexc('#1B1621'); o = (px - im.shape[0]) // 2
        a = im[..., 3:]; bg[o:o + im.shape[0], o:o + im.shape[0]] = im[..., :3] * a + bg[o:o + im.shape[0], o:o + im.shape[0]] * (1 - a); save(f'{OUT}/icon-{px}.png', bg)
    save(f'{OUT}/wall.webp', wall(), 72); size('wall.webp')
    save(f'{OUT}/shutter.webp', shutter(), 78); size('shutter.webp')
