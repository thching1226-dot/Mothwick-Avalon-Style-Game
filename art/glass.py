"""Turns flat coloured shapes into stained glass: panes, lead, paint and light.

Draw shapes in 480 x 640 units; everything is worked at SS times that size."""
import numpy as np, cv2
from scipy.spatial import cKDTree

SS = 2

def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255

def curve(pts, closed=True, n=14):
    """Smooth line through points (Catmull-Rom). A point given as (x, y, 1) stays a sharp corner."""
    P = [np.array(p[:2], float) for p in pts]
    sharp = [len(p) > 2 for p in pts]
    m, out = len(P), []
    for i in range(m if closed else m - 1):
        p1, p2 = P[i], P[(i + 1) % m]
        p0 = P[i - 1] if (closed or i > 0) else p1
        p3 = P[(i + 2) % m] if (closed or i + 2 < m) else p2
        if sharp[i]: p0 = p1
        if sharp[(i + 1) % m]: p3 = p2
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed: out.append(P[-1][None])
    return np.concatenate(out)

def ellipse(cx, cy, rx, ry, a=0, n=72):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    x, y = np.cos(t) * rx, np.sin(t) * ry
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.stack([cx + x * c - y * s, cy + x * s + y * c], 1)

def lancet(x, y, w, h, n=40):
    """A pointed gothic arch."""
    r = w * 1.05
    top = np.sqrt(r * r - (r - w / 2) ** 2)
    th = np.linspace(0, np.arccos((r - w / 2) / r), n)
    left = np.stack([x + r - r * np.cos(th), y + top - r * np.sin(th)], 1)
    right = np.stack([x + w - (left[:, 0] - x), left[:, 1]], 1)[::-1]
    return np.concatenate([[[x, y + h]], left, right, [[x + w, y + h]]])

def noise(h, w, scale, rng, stretch=(1, 1), octaves=4):
    out, amp, tot = np.zeros((h, w), np.float32), 1., 0.
    for _ in range(octaves):
        gh, gw = max(2, int(h / scale / stretch[1])) + 2, max(2, int(w / scale / stretch[0])) + 2
        out += amp * cv2.resize(rng.random((gh, gw)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        tot += amp; amp *= .5; scale = max(2, scale / 2)
    return out / tot

class Window:
    def __init__(self, w=480, h=640, seed=1, outline=None):
        self.w, self.h = w * SS, h * SS
        self.rng = np.random.default_rng(seed)
        self.shape = np.zeros((self.h, self.w), np.int32)
        self.cell = np.zeros((self.h, self.w), np.int32)
        self.specs, self.next = {}, 1
        self.paint = np.zeros((self.h, self.w), np.float32)
        self.scratch = np.zeros((self.h, self.w), np.float32)
        self.outline = outline

    def mask(self, poly):
        m = np.zeros((self.h, self.w), np.uint8)
        polys = poly if isinstance(poly, list) else [poly]
        cv2.fillPoly(m, [np.round(np.asarray(p) * SS).astype(np.int32) for p in polys], 1)
        return m.astype(bool)

    def add(self, poly, colour, split=0, vary=.07, glow=1., cells=None, inside=None, lead=1.):
        """One piece of the picture. split = rough pane size; cells = own function (x, y) -> pane number."""
        m = self.mask(poly)
        if inside is not None: m &= self.mask(inside)
        i = self.next; self.next += 1
        self.specs[i] = dict(colours=[hexc(c) for c in (colour if isinstance(colour, (list, tuple)) else [colour])], vary=vary, glow=glow, lead=lead)
        self.shape[m] = i
        self.cell[m] = 0
        if cells is not None or split:
            ys, xs = np.nonzero(m)
            if cells is not None:
                self.cell[ys, xs] = cells(xs / SS, ys / SS)
            else:
                s = split * SS
                x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
                gx, gy = np.meshgrid(np.arange(x0, x1 + s, s), np.arange(y0, y1 + s, s))
                seeds = np.stack([gx.ravel(), gy.ravel()], 1) + self.rng.uniform(-.42, .42, (gx.size, 2)) * s
                self.cell[ys, xs] = cKDTree(seeds).query(np.stack([xs, ys], 1))[1] + 1
        return i

    def line(self, pts, width=2., dark=.9, closed=False, smooth=True, taper=False, layer=None):
        """Painted detail, like the brown enamel used for faces and folds."""
        p = curve(pts, closed) if smooth and len(pts) > 2 else np.asarray([q[:2] for q in pts], float)
        p = np.round(p * SS * 16).astype(np.int32)
        layer = np.zeros((self.h, self.w), np.uint8)
        if taper:
            n = len(p) - 1
            for k in range(n):
                t = np.sin(np.pi * (k + .5) / n) ** .7
                cv2.line(layer, tuple(p[k].tolist()), tuple(p[k + 1].tolist()), 255, max(1, int(round(width * SS * t))), cv2.LINE_AA, 4)
        else:
            cv2.polylines(layer, [p], closed, 255, max(1, int(round(width * SS))), cv2.LINE_AA, 4)
        self.paint = np.maximum(self.paint, layer.astype(np.float32) / 255 * dark)

    def fillpaint(self, poly, dark=.9):
        self.paint = np.maximum(self.paint, cv2.GaussianBlur(self.mask(poly).astype(np.float32), (0, 0), .7 * SS) * dark)

    def shade(self, poly, dark=.45, blur=10):
        """Soft shadow washed over the glass."""
        m = cv2.GaussianBlur(self.mask(poly).astype(np.float32), (0, 0), blur * SS) * dark
        self.scratch = np.maximum(self.scratch, m)

    def lift(self, poly):
        self.paint[self.mask(poly)] = 0

    def render(self, lead=2.7, light=(.5, .4), out=1):
        h, w, rng = self.h, self.w, self.rng
        full = self.shape.astype(np.int64) * 100003 + self.cell
        _, ids = np.unique(full, return_inverse=True)
        ids = ids.reshape(h, w); n = ids.max() + 1
        owner = np.zeros(n, np.int64); owner[ids.ravel()] = self.shape.ravel()

        def edges(a):
            e = np.zeros((h, w), np.uint8)
            dx = a[:, 1:] != a[:, :-1]; dy = a[1:] != a[:-1]
            e[:, 1:] |= dx; e[:, :-1] |= dx; e[1:] |= dy; e[:-1] |= dy
            return cv2.distanceTransform(1 - e, cv2.DIST_L2, 5)
        d_major, d_minor = edges(self.shape), edges(ids)
        width = lead * SS
        wmap = np.ones(n, np.float32)
        for i, s in self.specs.items(): wmap[owner == i] = s['lead']
        wobble = .85 + .3 * noise(h, w, 60 * SS, rng)
        d = np.minimum(d_major / (width * wobble), d_minor / (width * .66 * wobble * wmap[ids] + 1e-3))

        # colour of each pane
        base = np.zeros((n, 3), np.float32); glow = np.ones(n, np.float32)
        for k in range(n):
            s = self.specs.get(owner[k])
            if not s: continue
            c = s['colours'][rng.integers(len(s['colours']))]
            v = s['vary']
            hsv = cv2.cvtColor(c.reshape(1, 1, 3), cv2.COLOR_RGB2HSV)[0, 0]
            hsv = hsv + np.array([rng.normal(0, v * 60), rng.normal(0, v), rng.normal(0, v * 1.6)])
            hsv[0] %= 360; hsv[1:] = np.clip(hsv[1:], 0, 1)
            base[k] = cv2.cvtColor(hsv.astype(np.float32).reshape(1, 1, 3), cv2.COLOR_HSV2RGB)[0, 0]
            glow[k] = s['glow'] * rng.uniform(.88, 1.12)
        col = base[ids]

        # hand-made glass is streaky, seedy and thicker in places
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        ang = rng.uniform(0, 2 * np.pi, n).astype(np.float32)[ids]
        cx = np.bincount(ids.ravel(), xx.ravel(), n) / np.bincount(ids.ravel(), minlength=n)
        cy = np.bincount(ids.ravel(), yy.ravel(), n) / np.bincount(ids.ravel(), minlength=n)
        tilt = ((xx - cx[ids].astype(np.float32)) * np.cos(ang) + (yy - cy[ids].astype(np.float32)) * np.sin(ang)) / (70 * SS)
        streak = noise(h, w, 26 * SS, rng, (3.2, .7), 5) - .5
        fine = noise(h, w, 5 * SS, rng, (1, 1), 3) - .5
        seeds = np.zeros((h, w), np.float32)
        for _ in range(int(w * h / 5200)):
            cv2.circle(seeds, (int(rng.integers(w)), int(rng.integers(h))), int(rng.integers(1, 3)), float(rng.uniform(.4, 1)), -1, cv2.LINE_AA)
        seeds = cv2.GaussianBlur(seeds, (0, 0), .6 * SS)
        rad = np.sqrt(((xx / w - light[0]) / .75) ** 2 + ((yy / h - light[1]) / .8) ** 2)
        lum = (1.12 - .42 * rad ** 1.6) * glow[ids] * (1 + .24 * np.clip(tilt, -1, 1) + .5 * streak + .16 * fine + .28 * seeds)
        # grime gathers against the lead
        grime = 1 - .5 * np.exp(-np.clip(d_minor - width * .6, 0, None) / (4.2 * SS))
        lum = lum * grime * (1 - self.scratch)
        img = np.clip(col, .012, 1) ** (1.12 - .22 * streak[..., None]) * lum[..., None]
        hot = np.clip(lum - .98, 0, 1)[..., None]
        img = img + hot * .5 * (1 - img)
        ink = np.array([.075, .04, .045], np.float32)
        img = img * (1 - self.paint[..., None]) + ink * self.paint[..., None]

        self.clear = np.clip(img, 0, 1)  # the glass alone, before any lead or glare
        self.came = (d, width)

        # light spilling round the lead
        glassy = np.where((d > 1)[..., None], img, 0)
        bloom = sum(cv2.GaussianBlur(glassy, (0, 0), s * SS) * k for s, k in ((3, .22), (12, .2), (34, .16)))

        # rounded lead came with a cold highlight
        prof = np.sqrt(np.clip(1 - np.clip(d, 0, 1) ** 2, 0, 1))
        soft = cv2.GaussianBlur(prof, (0, 0), .8 * SS)
        gx, gy = cv2.Sobel(soft, cv2.CV_32F, 1, 0), cv2.Sobel(soft, cv2.CV_32F, 0, 1)
        spec = np.clip((gx * .55 + gy * .85) * 1.5, 0, 1) ** 1.4
        tone = np.array([.085, .078, .095], np.float32) * (.8 + .7 * fine[..., None]) + spec[..., None] * np.array([.42, .4, .45], np.float32)
        a = np.clip((1 - d) * width * .8 + .5, 0, 1)[..., None]
        img = img * (1 - a) + tone * a + bloom * (1 - .45 * a)

        alpha = np.ones((h, w), np.float32)
        if self.outline is not None:
            alpha = cv2.GaussianBlur(self.mask(self.outline).astype(np.float32), (0, 0), .5 * SS)
        rgba = np.dstack([np.clip(img, 0, 1), alpha])
        self.ids, self.d = ids, d
        return cv2.resize(rgba, (int(w / SS * out), int(h / SS * out)), interpolation=cv2.INTER_AREA)

def normal_map(height, strength):
    gx = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) * strength; gy = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) * strength
    l = np.sqrt(gx * gx + gy * gy + 1)
    return np.dstack([-gx / l * .5 + .5, gy / l * .5 + .5])

def layers(win, w, h, extra=None):
    """Split a rendered window for the 3D scene: glass colour, lead (normal + coverage) and pane outlines."""
    d, width = win.came
    prof = np.sqrt(np.clip(1 - np.clip(d, 0, 1) ** 2, 0, 1))
    cover = np.clip((1 - d) * width * .8 + .5, 0, 1)
    if extra is not None: prof, cover = extra(prof, cover)
    # solder blobs and the marks of the vice, so the lead isn't perfectly smooth
    rough = noise(win.h, win.w, 7, win.rng, (1, 1), 3) - .5
    nm = normal_map(cv2.GaussianBlur(prof, (0, 0), 1.0) * 1.7 + rough * .35, 1.0)
    inside = np.ones((win.h, win.w), np.float32) if win.outline is None else win.mask(win.outline).astype(np.float32)
    glass = cv2.resize(win.clear, (w, h), interpolation=cv2.INTER_AREA)
    # blue holds coverage below a half and the height of the lead above it
    lead = cv2.resize(np.dstack([nm, cover * (.5 + .5 * np.clip(prof, 0, 1))]), (w, h), interpolation=cv2.INTER_AREA)
    panes = []
    solid = inside > .5
    for k in range(win.ids.max() + 1):
        ys, xs = np.nonzero((win.ids == k) & solid)
        if len(xs) < 90: continue
        x0, y0 = xs.min(), ys.min()
        m = np.zeros((ys.max() - y0 + 3, xs.max() - x0 + 3), np.uint8); m[ys - y0 + 1, xs - x0 + 1] = 1
        for c in cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
            if cv2.contourArea(c) < 80: continue
            p = cv2.approxPolyDP(c, 1.5, True)[:, 0, :] + [x0 - .5, y0 - .5]
            if len(p) >= 3: panes.append([int(v) for q in p for v in (round(q[0] / win.w * 4096), round(q[1] / win.h * 4096))])
    return glass, lead, panes

def save(path, rgba, q=84):
    b = (np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8)
    b = cv2.cvtColor(b, cv2.COLOR_RGBA2BGRA) if b.shape[2] == 4 else cv2.cvtColor(b, cv2.COLOR_RGB2BGR)
    cv2.imwrite(path, b, [cv2.IMWRITE_WEBP_QUALITY, q] if path.endswith('webp') else [])
