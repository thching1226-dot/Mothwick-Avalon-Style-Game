"""Sculptures and stonework -> public/3d/hall.bin + hall.json.

    g++ -O3 -march=native -ffast-math -fopenmp -shared -fPIC -std=c++17 -o hall.so *.cpp && python3 bake.py hall.so
Needs numpy, scipy and pyfqmr. Takes a few minutes; nothing here runs in the game. The faces come from heads.py."""
import ctypes, json, sys, os, time
import numpy as np, pyfqmr
import heads

L = ctypes.CDLL(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'hall.so'))
L.group.restype = ctypes.c_char_p; L.drop.argtypes = [ctypes.c_void_p]
F, I, B = ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_uint8)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/3d')
S, E, W = np.array([.182, 1.235, -.012]), np.array([.250, .985, .118]), np.array([.196, 1.000, .362])
fwd = (W - E) / np.linalg.norm(W - E); side = np.cross([0, 1, 0], fwd); side /= np.linalg.norm(side); up = np.cross(fwd, side)

FACES, ABOUT, GRIDS = heads.everyone(); GRIDS = np.ascontiguousarray(GRIDS, np.float32)
MARKS = np.array([[a['eye'], a['seam'], a['lip'], a['nose'][1], a['nose'][2], a['chin'], a['top'], a['wide'], *a['lobe']] for a in ABOUT], np.float32)
def begin(lib=L): lib.heads(GRIDS.ctypes.data_as(F), MARKS.ctypes.data_as(F)); return lib.start()

# ---- loose hair and fur: thin tapered blades, rooted in the sculpture and lying the way it grows
#        how many, how long, how wide, how far it stands off, how unruly
TUFTS = {1: (2100, .040, .0092, .36, .30), 2: (300, .018, .0055, .50, .35), 3: (640, .026, .0050, .17, .20), 4: (560, .042, .0066, .07, .10), 5: (420, .052, .0070, .08, .11), 6: (480, .034, .0056, .05, .10), 7: (1050, .040, .0112, .36, .30)}
def flow(kind, p, n):
    x, y, z = p.T; o = np.zeros_like(p)
    if kind in (1, 7): o[:] = np.stack([x * 3.2, -np.ones_like(x), (z + .02) * 3.2], 1)
    elif kind == 2: o[:] = -fwd * .9 + [0, -.25, 0]
    elif kind == 3: top = (y > 1.428 - .068) & (np.abs(x) < .034); o[:] = np.stack([np.where(top, np.sign(x) * 1.3, x * 5), np.where(top, -.55, -1.), np.where(top, -.35, .12)], 1)
    elif kind == 4: o[:] = np.stack([-x * 3.5, .12 - np.clip((-.02 - z) * 6, 0, 1.), -np.ones_like(x)], 1)
    elif kind == 5: o[:] = np.stack([x * 1.5, -np.ones_like(x), 0 * x], 1)
    else: o[:] = np.stack([x * 6, -.25 - 9 * np.clip(1.50 - y, 0, .15), -(z - .0) * 0 - .8], 1)
    o -= n * (o * n).sum(1, keepdims=True); return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-6)
def tufts(p, kind, seed):
    rng = np.random.default_rng(seed); many, L_, wide, lift, wild = TUFTS[kind]; v, f, n = p['v'].astype(float), p['f'], p['n'].astype(float); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * np.clip(p['ao'][f].mean(1) - .12, 0, .5); many = int(many * min(1, area.sum() / {1: .10, 2: .010, 3: .018, 4: .025, 5: .030, 6: .025, 7: .10}[kind] * 2.2)) if area.sum() > 0 else 0
    t = rng.choice(len(f), many, p=area / area.sum()); r = rng.dirichlet((1, 1, 1), many); at = np.einsum('ij,ijk->ik', r, v[f[t]]); m = np.einsum('ij,ijk->ik', r, n[f[t]]); m /= np.linalg.norm(m, axis=1, keepdims=True); src = f[t][np.arange(many), r.argmax(1)]
    d = flow(kind, at, m) + rng.normal(size=(many, 3)) * wild; d -= m * (d * m).sum(1, keepdims=True); d /= np.linalg.norm(d, axis=1, keepdims=True); side_ = np.cross(d, m); size = L_ * rng.uniform(.55, 1.25, many) * (np.where((at[:, 1] > 1.428 - .068) & (np.abs(at[:, 0]) < .034), .42, 1) if kind == 3 else 1); w = wide * rng.uniform(.7, 1.25, many); drop = rng.uniform(.4, 1, many)
    P, N, A, X, F_ = [], [], [], [], []; rows = ((0, 1.), (.38, .95), (.72, .60), (1, 0))
    for s, k in rows:
        c = at - m * .0035 * (1 - s) + d * (size * s)[:, None] + m * (size * lift * (s - .75 * drop * s * s) - (size * s) ** 2 * {3: 4., 4: 6.4, 5: 2., 6: 6.4}.get(kind, 0))[:, None] - np.array([0, 1, 0]) * (size * .16 * drop * s * s)[:, None]
        for g in ((-1, 1) if k else (0,)): P.append(c + side_ * (w * k * .5 * g)[:, None]); q = m + side_ * .55 * g + d * .15 * (1 if s > .5 else 0); N.append(q / np.linalg.norm(q, axis=1, keepdims=True)); A.append(np.clip(p['ao'][src] * (.55 + .65 * s) + .10 * s, 0, 1)); X.append(np.full(many, s * 100))
    M_ = many; i = np.arange(M_)
    for k in range(2): a, b, c, e = i + 2 * k * M_, i + (2 * k + 1) * M_, i + (2 * k + 2) * M_, i + (2 * k + 3) * M_; F_ += [np.stack([a, b, e], 1), np.stack([a, e, c], 1)]
    F_.append(np.stack([i + 4 * M_, i + 5 * M_, i + 6 * M_], 1)); sk = np.tile(p['skin'][src], (7, 1)); sk[:, 3] = np.concatenate(X); return dict(v=np.concatenate(P).astype(np.float32), n=np.concatenate(N).astype(np.float32), ao=np.concatenate(A).astype(np.float32), skin=sk.astype(np.uint8), mat=np.full(7 * M_, p['mat'][0], np.uint8), f=np.concatenate(F_).astype(np.int32))

def sculpt(i):
    if L.tris(i) < 0: # a face, ready made: only its shelter is worked out here
        h = FACES[int(L.group(i).decode()[1:])]; v = (h['v'] + heads.HC).astype(np.float32); n = len(v); ao, a, b = np.zeros(n, np.float32), np.zeros((n, 3), np.float32), np.zeros((n, 4), np.uint8); L.finish(i, v.ctypes.data_as(F), n, a.ctypes.data_as(F), ao.ctypes.data_as(F), b.ctypes.data_as(B))
        ao = np.where((h['mat'] == 14) | (h['mat'] == 39), .75, np.where(h['mat'] == 3, .8, ao)).astype(np.float32); return L.group(i).decode(), dict(v=v, n=h['n'].astype(np.float32), ao=ao, skin=h['skin'], mat=h['mat'], f=h['f'].astype(np.int32))
    pv, nv, pf, nf = F(), ctypes.c_int(), I(), ctypes.c_int()
    L.build(i, ctypes.byref(pv), ctypes.byref(nv), ctypes.byref(pf), ctypes.byref(nf))
    v = np.ctypeslib.as_array(pv, (nv.value, 3)).astype(np.float64).copy(); f = np.ctypeslib.as_array(pf, (nf.value, 3)).copy(); L.drop(pv); L.drop(pf)
    g = L.group(i).decode(); goal = L.tris(i)
    if g[0] == 'p' and g[1:].isdigit(): goal = int(goal * .80)
    if len(f) > goal:
        m = pyfqmr.Simplify(); m.setMesh(v, f); m.simplify_mesh(target_count=goal, aggressiveness=4, preserve_border=False, verbose=0); v, f, _ = m.getMesh()
    v = v.astype(np.float32); f = np.asarray(f, np.int32); n = len(v)
    nrm, ao, skin = np.zeros((n, 3), np.float32), np.zeros(n, np.float32), np.zeros((n, 4), np.uint8)
    L.finish(i, v.ctypes.data_as(F), n, nrm.ctypes.data_as(F), ao.ctypes.data_as(F), skin.ctypes.data_as(B))
    # seams in the sculpture can leave a face pointing backwards; drop slivers
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; fn = np.cross(b - a, c - a); keep = np.linalg.norm(fn, axis=1) > 1e-10; f, fn = f[keep], fn[keep]
    if (np.einsum('ij,ij->i', fn, nrm[f[:, 0]]) < 0).mean() > .5: f = f[:, ::-1]
    p = dict(v=v, n=nrm, ao=ao, skin=skin, mat=np.full(n, L.mat(i), np.uint8), f=f); return g, join([p, tufts(p, L.tuft(i), i)]) if L.tuft(i) else p

def join(parts):
    o, base = {k: [] for k in ('v', 'n', 'ao', 'skin', 'mat', 'f')}, 0
    for p in parts:
        for k in ('v', 'n', 'ao', 'skin', 'mat'): o[k].append(p[k])
        o['f'].append(p['f'] + base); base += len(p['v'])
    return {k: np.concatenate(x) for k, x in o.items()}

def mirrored(p):
    q = {k: x.copy() for k, x in p.items()}; q['v'][:, 0] *= -1; q['n'][:, 0] *= -1; q['f'] = q['f'][:, ::-1].copy()
    for k in (0, 1): q['skin'][:, k] += ((q['skin'][:, k] >= 7) & (q['skin'][:, k] < 16)).astype(np.uint8) * 9
    return q

def pack(p, blob, index):
    """16 bytes a corner: place, shelter, extra, facing, material, two bones and their share."""
    f = p['f'].astype(np.int64); first = np.full(len(p['v']), -1, np.int64); order = f.reshape(-1); u, at = np.unique(order, return_index=True); u = u[np.argsort(at)]; first[u] = np.arange(len(u)); f = first[f]
    v, n, ao, sk, mat = p['v'][u], p['n'][u], p['ao'][u], p['skin'][u], p['mat'][u]; lo, hi = v.min(0), v.max(0); size = np.maximum(hi - lo, 1e-6); m = len(v)
    a = np.zeros(m, dtype=[('p', '<u2', 3), ('ao', 'u1'), ('x', 'u1'), ('n', '<i2', 2), ('s', 'u1', 4)])
    a['p'] = np.round((v - lo) / size * 65535); a['ao'] = np.clip(ao * 255, 0, 255); a['x'] = sk[:, 3]
    k = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); o = k[:, :2].copy(); neg = k[:, 2] < 0; o[neg] = ((1 - np.abs(k[:, 1::-1])) * np.where(k[:, :2] >= 0, 1, -1))[neg]
    a['n'] = np.round(np.clip(o, -1, 1) * 32767); a['s'] = np.stack([mat, sk[:, 0], sk[:, 1], sk[:, 2]], 1); blob.append(a.tobytes()); wide = m > 65535; assert not wide, m
    i = f.astype('<u2').tobytes(); index.append(i); return dict(lo=[round(float(x), 5) for x in lo], size=[round(float(x), 5) for x in size], verts=m, count=int(f.size))

# ------------------------------------------------------------------ stonework
def grid(P, mat=8, ao=None, flip=False):
    """A sheet of points (rows, columns, xyz) -> triangles with smooth normals."""
    P = np.asarray(P, np.float64); r, c = P.shape[:2]; i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    f = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, e], 1)]); v = P.reshape(-1, 3)
    if flip: f = f[:, ::-1]
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    # corners that share a place share a normal, so closed shapes have no seam
    key = np.round(v * 2e4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); acc = np.zeros((inv.max() + 1, 3))
    for k in range(3): np.add.at(acc, inv[f[:, k]], fn)
    n = acc[inv]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); keep = np.linalg.norm(fn, axis=1) > 1e-12; m = len(v)
    s = np.zeros((m, 4), np.uint8); s[:, 2] = 255
    return dict(v=v.astype(np.float32), n=n.astype(np.float32), ao=np.ones(m, np.float32) if ao is None else np.asarray(ao, np.float32).ravel(), skin=s, mat=np.full(m, mat, np.uint8), f=f[keep])

def lathe(prof, n=48, mat=8, lobes=None, ao=None, sharp=True):
    out = []; prof = [tuple(p) for p in prof]; runs = [[prof[0]]]
    for i in range(1, len(prof)):
        runs[-1].append(prof[i])
        if sharp and 0 < i < len(prof) - 1:
            a, b = np.subtract(prof[i], prof[i - 1]), np.subtract(prof[i + 1], prof[i]); c = np.dot(a, b) / (np.hypot(*a) * np.hypot(*b) + 1e-12)
            if c < .77: runs.append([prof[i]])
    t = np.linspace(0, 2 * np.pi, n + 1); g = np.ones(n + 1) if lobes is None else lobes(t)
    for r in runs: out.append(grid([[(p[0] * k * np.sin(a), p[1], p[0] * k * np.cos(a)) for a, k in zip(t, g)] for p in r], mat, ao=None if ao is None else [[ao(p[0], p[1])] * (n + 1) for p in r], flip=True))
    return join(out)

BAYS = 13; R = 6.0; HALF = R * np.tan(np.pi / BAYS); HW, HH, CY = .74, 1.48, 3.35
def arch(hw, hh, cy, n=40, base=None):
    """Outline of a pointed opening, from the bottom left, over the top, to the bottom right."""
    w, top = hw, cy + hh; r = w * 2.1; rise = np.sqrt(r * r - (r - w) ** 2); a = np.linspace(0, np.arccos((r - w) / r), n // 2)
    left = [(-(np.cos(k) * r - (r - w)), top - rise + np.sin(k) * r) for k in a]; foot = cy - hh if base is None else base
    side_ = [(-w, y) for y in np.linspace(foot, top - rise, 12)[:-1]]
    l = side_ + left; return np.array(l + [(-x, y) for x, y in l[-2::-1]])
def sweep(path, prof, closed=False, mat=8, ao=None):
    """prof: (out from the opening's edge, toward the room). path: x, y in the wall."""
    d = np.gradient(path, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); out = np.stack([-d[:, 1], d[:, 0]], 1); m = len(path) // 2; k = 1 / max(np.dot(out[m], out[m - 1]), .5) if abs(path[m, 0]) < 1e-9 else 1; P = []
    if abs(path[m, 0]) < 1e-9: out[m] = [0, 1 / max(out[m - 1][1], .4)]
    runs = [[prof[0]]]
    for i in range(1, len(prof)):
        runs[-1].append(prof[i])
        if i < len(prof) - 1:
            a, b = np.subtract(prof[i], prof[i - 1]), np.subtract(prof[i + 1], prof[i])
            if np.dot(a, b) / (np.hypot(*a) * np.hypot(*b) + 1e-12) < .6: runs.append([prof[i]])
    return join([grid([[(p[0] + o[0] * u, p[1] + o[1] * u, z) for p, o in zip(path, out)] for u, z in r], mat, ao=None if ao is None else [[ao(u, z)] * len(path) for u, z in r]) for r in runs])
def roll(cx, cz, r, a0, a1, n=7): return [(cx + r * np.cos(a), cz + r * np.sin(a)) for a in np.linspace(np.radians(a0), np.radians(a1), n)]
def run(prof, x0, x1, n=2, mat=8, ao=None):
    """A moulding that runs along the wall. prof: (height, toward the room)."""
    runs = [[prof[0]]]
    for i in range(1, len(prof)):
        runs[-1].append(prof[i])
        if i < len(prof) - 1:
            a, b = np.subtract(prof[i], prof[i - 1]), np.subtract(prof[i + 1], prof[i])
            if np.dot(a, b) / (np.hypot(*a) * np.hypot(*b) + 1e-12) < .7: runs.append([prof[i]])
    return join([grid([[(x, y, z) for x in np.linspace(x0, x1, n)] for y, z in r], mat, ao=None if ao is None else [[ao(y, z)] * n for y, z in r], flip=True) for r in runs])

def stonework():
    out = {}; pil = 4.35; top = 8.35; T = .36
    # wall sheets: enough points for the corners to darken properly
    ys = np.concatenate([np.linspace(0, .6, 5), np.linspace(.8, 6.2, 19)]); xs = np.linspace(-HALF, HALF, 17)
    shade = [[(.42 + .58 * min(1, max(0, (HALF - abs(x) - .10) / .38))) * (.55 + .45 * min(1, y / .5)) * (1 - .30 * max(0, (y - 4.2) / 2)) for x in xs] for y in ys]
    wall = grid([[(x, y, 0) for x in xs] for y in ys], 30, shade)
    win = arch(HW * .955, HH * .985, CY)
    reveal = sweep(win, [(-.012, -T), (0, -T), (.0, -T + .02), (.055, -.02), (.055, 0)][1:], ao=lambda u, z: .55 + .45 * (z + T) / T)
    mould = sweep(win, [(.055, 0), (.060, .016), *roll(.092, .020, .030, 170, 10), (.128, .020), (.140, .010), (.162, .012), *roll(.196, .024, .036, 180, 0), (.240, .022), (.246, 0)], ao=lambda u, z: .6 + .4 * min(1, max(0, z / .04)))
    y0 = CY - HH * .985
    sill = join([run([(y0 + .010, -T), (y0 - .020, .03), *[(y0 - .055 + .032 * np.cos(a), .055 + .030 * np.sin(a)) for a in np.linspace(0, np.pi, 8)], (y0 - .120, .035), (y0 - .150, .0)], -HW * 1.32, HW * 1.32)])
    bench = lambda x: run([(1.62, 0), (1.60, .05), *[(1.565 + .030 * np.cos(a), .058 + .030 * np.sin(a)) for a in np.linspace(.3, np.pi, 7)], (1.500, .025), (1.47, .0)], -x, x)
    seat = run([(.50, .0), (.50, .40), (.485, .43), (.455, .43), (.44, .40), (.42, .36), (.10, .36), (.09, .39), (.0, .39)], -HALF * .97, HALF * .97, 9, ao=lambda y, z: .45 + .55 * min(1, y / .4 + .15))
    rail = bench(HALF * .97)
    # one bay with a window, one with a blind arch
    out['bayWindow'] = join([wall, reveal, mould, sill, seat, rail]); out['bayWindow']['mat'][: len(wall['v'])] = 31
    blind = arch(.92, 1.62, 3.42); out['bayBlind'] = join([wall, sweep(blind, [(.0, 0), (.004, .02), *roll(.045, .024, .034, 170, 10), (.085, .02), (.105, .010), *roll(.140, .022, .030, 180, 0), (.176, 0)], ao=lambda u, z: .6 + .4 * min(1, max(0, z / .04))), seat, rail])
    # a cluster of shafts at each corner, with a leafy capital
    lob = lambda k, d, ph=0: (lambda t: 1 + d * np.abs(np.cos(t * k / 2 + ph)) ** .8 - d * .5)
    shaft = lathe([(.118, .74), (.118, pil - .34)], 72, lobes=lob(8, .26), ao=lambda r, y: .82)
    base = lathe([(.225, 0), (.225, .50), (.215, .52), (.205, .53), (.205, .58), (.178, .60), (.176, .625), (.186, .650), (.176, .675), (.150, .69), (.146, .71), (.156, .725), (.148, .745), (.118, .76)], 40, ao=lambda r, y: .5 + .5 * min(1, y / .4))
    cap = lathe([(.120, pil - .36), (.146, pil - .350), (.150, pil - .335), (.146, pil - .320), (.118, pil - .305), (.122, pil - .25), (.150, pil - .15), (.205, pil - .075), (.196, pil - .065)], 72, lobes=lob(12, .16))
    top_ = lathe([(.215, pil - .07), (.232, pil - .055), (.232, pil - .02), (.205, pil), (.0, pil)], 8, ao=lambda r, y: .9)
    leaves = [] # two rings of curling leaves
    for ring, (n, y, r, h) in enumerate(((10, pil - .290, .128, .13), (10, pil - .200, .142, .125))):
        for i in range(n):
            a = (i + .5 * ring) * 2 * np.pi / n; P = []
            for t in np.linspace(0, 1, 7):
                w = .040 * np.sin(np.pi * min(1, .16 + t * .80)) ** .8; rr = r + .050 * t + .055 * max(0, t - .55) ** 1.0 * 1.6; yy = y + h * (np.sin(min(t, .86) / .86 * np.pi / 2) - .55 * max(0, t - .72)); row = []
                for u in np.linspace(-1, 1, 5): c = np.array([np.sin(a), np.cos(a)]) * (rr - .012 * (1 - abs(u)) * (t > .1) - .014 * u * u) + np.array([np.cos(a), -np.sin(a)]) * u * w; row.append((c[0], yy + .006 * np.cos(u * 6), c[1]))
                P.append(row)
            leaves.append(grid(P, 8, flip=False))
    out['column'] = join([shaft, base, cap, top_, *leaves])
    # ribs rise from every capital to a carved boss; the webs between them are plain rubble
    s = np.linspace(0, 1, 30); rad = lambda t: R * 1.0 / np.cos(np.pi / BAYS) * (1 - t); hgt = lambda t: pil + (top - pil) * np.sqrt(np.clip(1 - ((1 - t) * .995) ** 2, 0, 1)) ** .92
    rib = []; pr = [(-.085, .0), (-.080, -.045), *[(.050 * np.sin(a) * 1.0, -.075 - .052 * np.cos(a)) for a in np.linspace(-np.pi / 2 - .5, np.pi / 2 + .5, 9)], (.080, -.045), (.085, .0)]
    for t in s:
        dt = 1e-3; g = np.array([rad(min(1, t + dt)) - rad(t - 0), hgt(min(1, t + dt)) - hgt(t)]) if t < 1 else np.array([-1, 0]); g = g / np.linalg.norm(g); nn = np.array([-g[1], g[0]]); nn = nn if nn[1] > 0 or nn[0] > 0 else -nn  # points up and out
        rib.append([(u, hgt(t) + nn[1] * z, -(rad(t) + nn[0] * z)) for u, z in pr])
    out['rib'] = grid(rib, 8, flip=False)
    a = np.pi / BAYS; us = np.linspace(-1, 1, 25); web = []
    w2 = arch(HALF * .99, 1.0, 0, 48); crown = lambda u: 1.62 * (1 - abs(u) ** 1.9) ** .75
    for t in np.linspace(0, .985, 22):
        web.append([(rad(t) * np.sin(a) * u, hgt(t) + crown(u) * (1 - t) ** 1.4 * (1 if t > 0 else 1), -rad(t) * np.cos(a)) for u in us])
    out['web'] = grid(web, 30, [[.72 - .30 * t + .0 * u for u in us] for t in np.linspace(0, 1, 22)], flip=True)
    out['boss'] = join([lathe([(.0, top - .20), (.10, top - .19), (.24, top - .13), (.33, top - .04), (.34, top + .06)], 40, lobes=lob(10, .12), sharp=False)])
    # the table: planks on a ring of iron-bound oak, with a turned foot
    Tt, Tr = .98, 1.73
    tr = [(.0, Tt), (.3, Tt), (.58, Tt), (.62, Tt), (.9, Tt), (1.2, Tt), (1.44, Tt), (1.48, Tt), (1.64, Tt), (Tr - .018, Tt), *[(Tr - .018 + .018 * np.sin(k), Tt - .018 + .018 * np.cos(k)) for k in np.linspace(.3, np.pi / 2, 5)], (Tr, Tt - .062), *[(Tr - .014 + .014 * np.cos(k), Tt - .062 - .014 * np.sin(k)) for k in np.linspace(.3, np.pi / 2, 4)], (Tr - .055, Tt - .078), (Tr - .075, Tt - .10), (Tr - .085, Tt - .118), (Tr - .070, Tt - .130), (Tr - .085, Tt - .145), (1.2, Tt - .145)]
    out['table'] = join([lathe(tr, 144, 32, ao=lambda r, y: 1 if y > .9 else .55), lathe([(.72, 0), (.72, .07), (.68, .10), (.50, .13), (.44, .20), (.30, .27), (.24, .36), (.33, .46), (.34, .54), (.25, .64), (.30, .74), (.50, .835)], 48, 32, ao=lambda r, y: .35)])
    out['floor'] = grid([[(x, 0, z) for x in np.linspace(-6.4, 6.4, 33)] for z in np.linspace(-6.4, 6.4, 33)], 33, [[1] * 33] * 33, flip=True)
    out['briar'] = briar()
    return out

def briar(seed=4):
    """Stems that climb in through a broken window. The extra byte says how late each bit grows."""
    rng = np.random.default_rng(seed); parts = []; edge = arch(HW * .95, HH * .97, CY, 60)
    def tag(p, g, mat): p['skin'][:, 3] = np.clip(np.asarray(g) * 255, 0, 255).astype(np.uint8); p['mat'][:] = mat; parts.append(p)
    def leaf(at, d, n, size, g):
        s = np.cross(n, d); s /= np.linalg.norm(s) + 1e-9; P = [[at + d * size * t + s * size * .36 * np.sin(np.pi * min(1, t * .92 + .04)) ** .8 * u + n * (.10 * size * abs(u) - .22 * size * t * t) for u in (-1, 0, 1)] for t in np.linspace(0, 1, 5)]; tag(grid(P), g, 37)
    def rose(at, n, size, g):
        a = np.cross(n, [.3, 1, .2]); a /= np.linalg.norm(a); b = np.cross(n, a)
        for ring, (k, r0, r1, h, op) in enumerate(((3, .10, .16, .62, .15), (5, .16, .34, .58, .45), (5, .22, .62, .46, .9), (6, .26, .88, .26, 1.3))):
            for i in range(k):
                th = (i + ring * .5) * 2 * np.pi / k; P = []
                for t in np.linspace(0, 1, 6):
                    row = []
                    for u in np.linspace(-1, 1, 5):
                        f = th + u * (.62 if k > 3 else 1.1) * (1 - .35 * t * t); rr = r0 + (r1 - r0) * t ** 1.3 + .05 * op * t * t * u * u; y = h * np.sin(min(1, t * 1.05) * np.pi / 2) - .16 * op * max(0, t - .72) * 3 - .05 * u * u * t
                        row.append(at + size * (a * np.cos(f) * rr + b * np.sin(f) * rr + n * y))
                    P.append(row)
                p = grid(P); p['ao'][:] = np.repeat(np.linspace(.35, .75 + .25 * (ring > 0), 6), 5); tag(p, g, 36)
        for i in range(5): f = i * 1.2566 + .4; leaf(at - n * size * .05, (a * np.cos(f) + b * np.sin(f)) * .9 + n * .1, n, size * .85, g - .02)
    for v in range(15):
        j = int(rng.uniform(.04, .96) * (len(edge) - 1)); p = np.array([edge[j][0] * .86, edge[j][1] * 1.0 - (.05 if edge[j][1] > CY else -.06), -.30]); out = np.array([edge[j][0], (edge[j][1] - CY) * .55, 0]); out /= np.linalg.norm(out); start = rng.uniform(0, .30); L = rng.uniform(.75, 1.75); n = int(L / .035); w = rng.uniform(0, 6.28); pts = [p.copy()]; d = np.array([0, 0, 1.])
        for i in range(n):
            t = i / n; want = np.array([0, .05, 1.]) if p[2] < .055 else out * (1 - .5 * t) + np.array([.75 * np.sin(w + i * .19), .55 * np.cos(w * 1.7 + i * .15) + .10, 0]) + np.array([0, 0, (.075 + .035 * np.sin(i * .5 + w) - p[2]) * 6]); d = d + (want / np.linalg.norm(want) - d) * .32; d /= np.linalg.norm(d); p = p + d * .035
            if abs(p[0]) > HALF - .16: p[0] = np.sign(p[0]) * (HALF - .16); d[0] *= -.4
            pts.append(p.copy())
        pts = np.array(pts); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); s = np.cross(T, [.2, .3, 1.]); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(T, s); m = len(pts); gr = start + (1 - start - .12) * np.arange(m) / m; rad = np.linspace(.0230, .0075, m)
        an = np.linspace(0, 2 * np.pi, 7); tag(grid([[pts[i] + rad[i] * (s[i] * np.cos(k) + u[i] * np.sin(k)) for k in an] for i in range(m)]), np.repeat(gr, 7), 38)
        for i in range(4, m - 1, 2):
            k = rng.uniform(0, 6.28); o = s[i] * np.cos(k) + u[i] * np.sin(k); o = o if o[2] > -.3 else -o; tip = pts[i] + o * (rad[i] + .030) - T[i] * .010; r = .0092
            tag(grid([[pts[i] + o * rad[i] * .6 + r * (T[i] * np.cos(q) * 1.6 + np.cross(o, T[i]) * np.sin(q)) for q in np.linspace(0, 2 * np.pi, 5)], [tip] * 5]), gr[i] + .02, 38)
        for i in range(8, m, 6):
            k = rng.uniform(0, 6.28); o = s[i] * np.cos(k) + u[i] * np.sin(k); o[2] = abs(o[2]) + .3; o /= np.linalg.norm(o); nn = np.array([o[1] * .3, .3, 1.]); nn /= np.linalg.norm(nn); leaf(pts[i], o * np.array([1, 1, .5]), nn, rng.uniform(.075, .115), gr[i] + .05)
        if v % 4 < 3: nn = np.array([T[-1][0] * .5, T[-1][1] * .5 + .1, 1.]); nn /= np.linalg.norm(nn); rose(pts[-1], nn, rng.uniform(.115, .160), .93 + .05 * rng.random())
    return join(parts)

if __name__ == '__main__':
    t0 = time.time(); only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
    cache = os.environ.get('CACHE'); n = begin(); groups = {}
    for i in range(n):
        g = L.group(i).decode()
        key = cache and os.path.join(cache, f'{i}_{g}.npy')
        if key and os.path.exists(key) and not (only and g in only): p = np.load(key, allow_pickle=True).item()
        else:
            g, p = sculpt(i)
            if key: np.save(key, p, allow_pickle=True)
        groups.setdefault(g, []).append(p)
    groups = {g: join(p) for g, p in groups.items()}
    for h in (groups['hand'], groups['glove']): h['v'] = (W + h['v'][:, :1] * side + h['v'][:, 1:2] * up + h['v'][:, 2:] * fwd).astype(np.float32); h['n'] = (h['n'][:, :1] * side + h['n'][:, 1:2] * up + h['n'][:, 2:] * fwd).astype(np.float32)
    for g in list(groups):
        p = groups[g]
        if g in ('hand', 'glove', 'pauldron') or g.startswith('sleeve'): groups[g + 'R'] = mirrored(p)
        elif g in ('robe', 'gown', 'maiden', 'broad', 'coat', 'stout', 'cloak', 'collar', 'stole', 'mantle') or g[1:].isdigit():
            for k in (0, 1): p['skin'][:, k] = np.where(p['skin'][:, k] >= 64, p['skin'][:, k] - 64 + 9, p['skin'][:, k])
    groups.update(stonework())
    blob, index, meta = [], [], {}
    for g in sorted(groups): meta[g] = pack(groups[g], blob, index)
    v0 = i0 = 0
    for g in sorted(groups): meta[g]['v'] = v0; meta[g]['i'] = i0; v0 += meta[g]['verts']; i0 += meta[g]['count']
    data = b''.join(blob) + b''.join(index); os.makedirs(OUT, exist_ok=True); open(f'{OUT}/hall.bin', 'wb').write(data)
    import hashlib; json.dump(dict(made=hashlib.sha256(data).hexdigest()[:10], verts=v0, indices=i0, bays=BAYS, R=R, half=round(float(HALF), 5), window=[HW, HH, CY], arm=dict(S=S.tolist(), E=E.tolist(), W=W.tolist(), side=side.round(5).tolist(), up=up.round(5).tolist(), fwd=fwd.round(5).tolist()), meshes=meta), open(f'{OUT}/hall.json', 'w'), separators=(',', ':'))
    import gzip; print(f'{len(groups)} meshes, {v0} corners, {i0 // 3} triangles, {len(data) / 1e6:.2f} MB, gzipped {len(gzip.compress(data, 6)) / 1e6:.2f} MB, {time.time() - t0:.0f}s')
