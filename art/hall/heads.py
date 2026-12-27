"""Ten faces -> heads.npz, which bake.py and people.cpp build on.   python3 heads.py path/to/makehuman/data

The faces start from the MakeHuman base figure and its shape targets, which are released under CC0 1.0. Only that data is
read (base.obj, *.target, default_weights.mhw); nothing of the MakeHuman program is used. Each person is a mix of targets of
our own choosing. What comes out: a skin with lips, lids and teeth that follow the hall's bones, and a grid that says how far
any point is from that skin, so that hair, beards and hoods can be sculpted to fit."""
import json, os, sys
import numpy as np, pyfqmr
from scipy.ndimage import binary_dilation, label, maximum_filter
from scipy.spatial import cKDTree
D = sys.argv[1] if len(sys.argv) > 1 else 'makehuman/data'
HC = np.array([0, 1.428, .022]); EYE = np.array([.0310, .0010, .0672]) # the middle of the head, and an eye seen from there
HEAD, JAW, LID, NECK, CHEST = 4, 5, 6, 3, 2; SHUT = .0016
LO, STEP, DIM = np.array([-.125, -.300, -.150]), .0025, (101, 187, 119) # the grid

# ---- reading
def read():
    global raw, quads, group, W, low, lid, lips, eyeL, earL, body
    raw, quads, group, cur = [], [], [], ''
    for l in open(f'{D}/3dobjs/base.obj'):
        if l.startswith('v '): raw.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): cur = l.split()[1]
        elif l.startswith('f '):
            q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]; quads.append(q if len(q) == 4 else q + q[-1:]); group.append(cur)
    raw = np.array(raw) * .1; quads = np.array(quads); group = np.array(group); W = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
    low = weight('jaw', 'oris01', 'oris02', 'oris06.L', 'oris06.R', 'oris07.L', 'oris07.R', 'special04', *[k for k in W if k.startswith('tongue')]); lid = weight('orbicularis03.L', 'orbicularis03.R'); lips = np.zeros(len(raw))
    for k in ('mouth-upperlip-volume-incr', 'mouth-lowerlip-volume-incr'): i, d = target(f'mouth/{k}'); s = np.linalg.norm(d, axis=1); lips[i] = np.maximum(lips[i], np.clip(s / s.max() * 1.9 - .30, 0, 1))
    eyeL = np.unique(part('helper-l-eye')); i, d = target('ears/l-ear-lobe-incr'); earL = i[np.linalg.norm(d, axis=1) > .0004]; body = part('body')
def target(name):
    a = np.array([[float(x) for x in l.split()[:4]] for l in open(f'{D}/targets/{name}.target') if l.strip() and l[0] != '#']).reshape(-1, 4); return a[:, 0].astype(int), a[:, 1:] * .1
def weight(*names):
    w = np.zeros(len(raw))
    for k in names:
        for i, x in W.get(k, []): w[i] += x
    return np.clip(w, 0, 1)
part = lambda k: quads[group == k]

# ---- who
def kind(race, sex, age, muscle='average', weight='average', k=1.):
    return {f'macrodetails/{race}-{sex}-{age}': k, f'macrodetails/universal-{sex}-{age}-{muscle}muscle-{weight}weight': k}
def both(name, k): return {f'{name.split("/")[0]}/{s}-{name.split("/")[1]}': k for s in 'lr'}
def mix(*parts):
    o = {}
    for p in parts:
        for k, x in p.items(): o[k] = o.get(k, 0) + x
    return o
C, A, Y = 'caucasian', 'african', 'asian'
# What sets a man's face apart from a woman's, whoever they are: the ridge over the eyes, the jaw and chin, the nose, the lips.
def man(k): return mix({'chin/chin-width-incr': .45 * k, 'chin/chin-bones-incr': .40 * k, 'chin/chin-prominent-incr': .30 * k, 'chin/chin-height-incr': .20 * k, 'head/head-square': .25 * k, 'eyebrows/eyebrows-trans-down': .30 * k, 'eyebrows/eyebrows-trans-forward': .55 * k, 'forehead/forehead-trans-backward': .25 * k, 'nose/nose-volume-incr': .15 * k, 'nose/nose-scale-vert-incr': .15 * k, 'mouth/mouth-scale-horiz-incr': .20 * k, 'mouth/mouth-upperlip-volume-decr': .25 * k}, both('eyes/eye-height2-decr', .30 * k), both('cheek/cheek-volume-decr', .20 * k))
def woman(k): return mix({'chin/chin-width-decr': .45 * k, 'chin/chin-bones-decr': .35 * k, 'chin/chin-prominent-decr': .15 * k, 'chin/chin-height-decr': .25 * k, 'head/head-oval': .20 * k, 'eyebrows/eyebrows-trans-up': .35 * k, 'eyebrows/eyebrows-trans-backward': .35 * k, 'nose/nose-volume-decr': .25 * k, 'nose/nose-scale-horiz-decr': .15 * k, 'nose/nose-point-up': .15 * k, 'mouth/mouth-upperlip-volume-incr': .30 * k, 'mouth/mouth-lowerlip-volume-incr': .30 * k, 'mouth/mouth-cupidsbow-incr': .30 * k}, both('eyes/eye-scale-incr', .25 * k), both('eyes/eye-height2-incr', .20 * k), both('eyes/eye-corner2-up', .20 * k))
PEOPLE = [
    # the old seer, from the north: long and thin, hollow cheeks, a hooked nose
    mix(man(0.7), kind(C, 'male', 'old', 'min', 'average', .85), kind(C, 'male', 'young', 'average', 'min', .15), {'nose/nose-hump-incr': .55, 'nose/nose-point-down': .35, 'nose/nose-scale-vert-incr': .25, 'head/head-oval': .4, 'forehead/forehead-scale-vert-incr': .1, 'eyebrows/eyebrows-trans-forward': .3}, both('cheek/cheek-bones-incr', .5), both('cheek/cheek-volume-decr', .5), both('ears/ear-scale-incr', .3)),
    # the shield-maiden with a crown of braids, from Ireland
    mix(woman(1), kind(C, 'female', 'young', 'average', 'average', 1), {'head/head-oval': .3, 'nose/nose-greek-incr': .15, 'mouth/mouth-upperlip-volume-incr': .15}, both('cheek/cheek-bones-incr', .4), both('eyes/eye-scale-incr', .10)),
    # the hooded wanderer, from West Africa: a strong brow, a broad nose, full lips
    mix(man(0.8), kind(A, 'male', 'young', 'max', 'average', .75), kind(A, 'male', 'old', 'max', 'average', .30), {'head/head-rectangular': .25, 'chin/chin-prominent-incr': .2, 'eyebrows/eyebrows-trans-down': .2, 'nose/nose-flaring-incr': .25, 'nose/nose-scale-horiz-incr': .15, 'mouth/mouth-upperlip-volume-incr': .25, 'mouth/mouth-lowerlip-volume-incr': .25}, both('cheek/cheek-bones-incr', .45)),
    # the old soldier in mail, from the Levant: a high-bridged nose, heavy brows, a long face
    mix(man(1), kind(C, 'male', 'young', 'max', 'average', .60), kind(C, 'male', 'old', 'max', 'average', .30), kind(A, 'male', 'young', 'max', 'average', .10), {'head/head-rectangular': .35, 'chin/chin-width-incr': .2, 'chin/chin-bones-incr': .3, 'nose/nose-hump-incr': .65, 'nose/nose-point-down': .35, 'nose/nose-scale-depth-incr': .35, 'nose/nose-scale-vert-incr': .15, 'eyebrows/eyebrows-trans-down': .35, 'eyebrows/eyebrows-trans-forward': .25, 'mouth/mouth-lowerlip-volume-incr': .2}, both('cheek/cheek-bones-incr', .4), both('eyes/eye-scale-incr', .15)),
    # the healer in a veil, from India: large eyes, a rounded nose, full lips
    mix(woman(1), kind(C, 'female', 'young', 'average', 'average', .52), kind(C, 'female', 'old', 'average', 'average', .18), kind(A, 'female', 'young', 'average', 'average', .20), kind(Y, 'female', 'young', 'average', 'average', .10), {'nose/nose-hump-incr': .2, 'nose/nose-point-width-incr': .3, 'nose/nose-flaring-incr': .15, 'head/head-oval': .35, 'mouth/mouth-upperlip-volume-incr': .25, 'mouth/mouth-lowerlip-volume-incr': .35}, both('cheek/cheek-bones-incr', .3), both('eyes/eye-scale-incr', .40)),
    # the young skald with thick curls, from the Horn of Africa: a high forehead, a long narrow nose, fine bones
    mix(man(1), kind(A, 'male', 'young', 'max', 'average', .72), kind(C, 'male', 'young', 'max', 'average', .28), {'head/head-oval': .20, 'head/head-scale-horiz-decr': .15, 'forehead/forehead-scale-vert-incr': .15, 'nose/nose-scale-horiz-decr': .35, 'nose/nose-scale-vert-incr': .2, 'nose/nose-greek-incr': .2, 'mouth/mouth-lowerlip-volume-incr': .15}, both('cheek/cheek-bones-incr', .5), both('eyes/eye-scale-incr', .25)),
    # the shaven-headed smith with the great moustache, from the Mongolian steppe: a broad face, high wide cheekbones, folded lids
    mix(man(1), kind(Y, 'male', 'young', 'max', 'max', .62), kind(Y, 'male', 'old', 'max', 'max', .42), {'head/head-round': .45, 'nose/nose-scale-horiz-incr': .30, 'nose/nose-point-width-incr': .3, 'eyebrows/eyebrows-trans-down': .15, 'neck/neck-scale-horiz-incr': .2}, both('cheek/cheek-bones-incr', .75), both('cheek/cheek-volume-incr', .35), both('ears/ear-scale-incr', .25)),
    # the huntress with long dark hair, from China: an oval face, a soft low bridge, folded lids
    mix(woman(1), kind(Y, 'female', 'young', 'average', 'average', .75), kind(Y, 'female', 'young', 'average', 'min', .30), {'head/head-oval': .35, 'mouth/mouth-lowerlip-volume-incr': .2, 'nose/nose-scale-horiz-decr': .15}, both('cheek/cheek-bones-incr', .25), both('eyes/eye-scale-incr', .10)),
    # the raider with the fair beard, from Norway
    mix(man(1.2), kind(C, 'male', 'young', 'max', 'average', .90), kind(C, 'male', 'old', 'max', 'average', .10), {'head/head-rectangular': .35, 'nose/nose-compression-uncompress': .25, 'nose/nose-width2-incr': .3, 'chin/chin-prominent-incr': .3, 'eyebrows/eyebrows-trans-down': .35}, both('cheek/cheek-bones-incr', .55), both('cheek/cheek-inner-decr', .3)),
    # the grey matriarch, from the Malay islands: a wide soft nose, full lips, round cheeks grown thin
    mix(woman(1.15), kind(Y, 'female', 'old', 'average', 'average', .42), kind(Y, 'female', 'young', 'average', 'average', .20), kind(A, 'female', 'old', 'average', 'average', .22), kind(C, 'female', 'old', 'average', 'average', .16), {'nose/nose-scale-horiz-incr': .25, 'nose/nose-point-width-incr': .25, 'head/head-oval': .15, 'mouth/mouth-lowerlip-volume-incr': .3, 'mouth/mouth-upperlip-volume-incr': .25}, both('cheek/cheek-bones-incr', .45), both('eyes/eye-scale-incr', .15)),
]
WOMEN = {1, 4, 7, 9}

# ---- shaping
def finer(X, q):
    """One round of Catmull and Clark. X holds places and whatever else rides along."""
    n = len(X); e = np.stack([q, np.roll(q, -1, 1)], 2).reshape(-1, 2); keep = e[:, 0] != e[:, 1]; es = np.sort(e, 1); u, inv, cnt = np.unique(es, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel(); f = X[q].mean(1)
    owner = np.repeat(np.arange(len(q)), 4); mid = (X[u[:, 0]] + X[u[:, 1]]) / 2; fs = np.zeros((len(u), X.shape[1])); np.add.at(fs, inv, f[owner]); edge = cnt == 1; E = np.where(edge[:, None], mid, mid * .5 + fs / np.maximum(cnt, 1)[:, None] * .5)
    val = np.zeros(n); np.add.at(val, q.ravel(), 1); F = np.zeros_like(X); np.add.at(F, q.ravel(), np.repeat(f, 4, 0)); R = np.zeros_like(X); rv = np.zeros(n)
    for k in (0, 1): np.add.at(R, u[:, k], mid); np.add.at(rv, u[:, k], 1)
    m = np.maximum(val, 1)[:, None]; V = (F / m + 2 * R / np.maximum(rv, 1)[:, None] + (m - 3) * X) / m; rim = np.zeros(n, bool); rim[u[edge].ravel()] = True
    B = np.zeros_like(X); np.add.at(B, u[edge][:, 0], X[u[edge][:, 1]]); np.add.at(B, u[edge][:, 1], X[u[edge][:, 0]]); V[rim] = X[rim] * .75 + B[rim] * .125; V[val == 0] = X[val == 0]
    k = inv.reshape(-1, 4) + n; c = np.arange(len(q)) + n + len(u); out = np.stack([np.stack([q[:, i], k[:, i], c, k[:, (i + 3) % 4]], 1) for i in range(4)], 1).reshape(-1, 4); return np.concatenate([V, E, f]), out
def tris(q): t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
def facing(v, t):
    n = np.zeros_like(v); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def tidy(X, q): u, inv = np.unique(q, return_inverse=True); return X[u], inv.reshape(q.shape)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def person(i):
    v = raw.copy()
    for k, w in PEOPLE[i].items(): j, d = target(k); v[j] += d * w
    e = (v[eyeL].max(0) + v[eyeL].min(0)) / 2; half = (v[eyeL].max(0) - v[eyeL].min(0)) / 2; s = (1.045 if i in WOMEN else 1.025) * (.0296 / e[0]) ** .5; v = (v - [0, e[1], e[2]]) * s; r = half[:2].mean() * s
    # the eyes go where the hall's animation expects them, and the lids come along
    d = EYE[0] - e[0] * s
    for g in (1, -1): c = np.array([g * e[0] * s, 0, 0]); w = 1 - step(.019, .040, np.linalg.norm(v - c, axis=1)); v[:, 0] += w * d * g
    v += [0, EYE[1], EYE[2]]
    # a neck that stands where the collars are, as thick as suits its owner
    on = np.zeros(len(v), bool); on[np.unique(body)] = True; y = v[:, 1]; slices = []
    for h in np.arange(-.125, -.176, -.005):
        q = v[on & (np.abs(y - h) < .012) & (np.abs(v[:, 0]) < .1) & (v[:, 2] < .045)]; mid = (q[:, 2].max() + q[:, 2].min()) / 2; q = q[np.abs(q[:, 2] - mid) < .032]
        if len(q): slices.append((np.abs(q[:, 0]).max(), mid, h))
    wide, cz, h = min(slices); k = step(-.095, h, y); g = 1 + ((.0445 if i in WOMEN else .067 if i in (3, 6, 8) else .062) / wide - 1) * k; v[:, 0] *= g; v[:, 2] = np.where(k > 0, (v[:, 2] - cz) * g + cz + (-.024 - cz) * k, v[:, 2])
    rim = np.clip(lips * 2.2, 0, 1); jaw = low * (1 - rim) + step(.12, .55, low) * rim # the whole lower lip goes with the jaw, right to its corners
    # shut lips meet right into the corners: without this you see the teeth there
    mid = v[(lips > .5) & (np.abs(v[:, 0]) < .003) & (v[:, 2] > .07)][:, 1].mean(); end = np.abs(v[lips > .35][:, 0]).max(); v[:, 1] += (2 * jaw - 1) * SHUT * np.exp(-((np.abs(v[:, 0]) - end) / .0055) ** 2 - ((v[:, 1] - mid) / .008) ** 2) * (v[:, 2] > .05)
    X = np.concatenate([v, jaw[:, None], lid[:, None], lips[:, None]], 1)
    f = body[(v[body][:, :, 1].max(1) > -.262) & (np.abs(v[body][:, :, 0]).min(1) < .125)]; X1, f1 = tidy(X, f); X1, f1 = finer(X1, f1); t1 = tris(f1); n1 = facing(X1[:, :3], t1)
    m = pyfqmr.Simplify(); m.setMesh(X1[:, :3], t1); m.simplify_mesh(target_count=9800, aggressiveness=3, preserve_border=True, verbose=False); P, T, _ = m.getMesh(); P = P.astype(float); T = np.asarray(T, np.int64); N = facing(P, T)
    _, at = cKDTree(np.concatenate([X1[:, :3], n1 * .003], 1)).query(np.concatenate([P, N * .003], 1), k=3); w = 1 / (np.linalg.norm(X1[at][:, :, :3] - P[:, None], axis=2) + 1e-5); w /= w.sum(1, keepdims=True); Q = (X1[at] * w[..., None]).sum(1); N = (n1[at] * w[..., None]).sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)
    a = np.abs(P[:, 0]); y, z = P[:, 1], P[:, 2]; jaw, up, lp = Q[:, 3], Q[:, 4], Q[:, 5]
    # the lips and what else blood shows through
    seam = X1[(X1[:, 5] > .5) & (np.abs(X1[:, 0]) < .003)]; hi, lo = seam[seam[:, 3] < .5], seam[seam[:, 3] > .5]; front = max(hi[:, 2].max(), lo[:, 2].max()); sy = (hi[hi[:, 2] > front - .008][:, 1].min() + lo[lo[:, 2] > front - .008][:, 1].max()) / 2; corner = np.abs(X1[(X1[:, 5] > .35)][:, 0]).max()
    tip = X1[(np.abs(X1[:, 0]) < .004) & (X1[:, 1] > sy + .012)]; tip = tip[tip[:, 2].argmax()]
    red = np.maximum.reduce([.42 * step(.032, .006, np.linalg.norm(np.stack([a, y, z], 1) - [.040, -.034, .072], axis=1)), .45 * step(.020, .006, np.linalg.norm(P - tip[:3], axis=1)), .45 * step(.070, .078, a) * step(.040, .02, np.abs(y + .005))]); extra = np.maximum(np.clip(red, 0, .45), lp * (z > .045) * 1.0)
    # bones
    nk = step(-.055, -.155, y) * step(.055, .010, z + (y + .055) * .2); A_, B_, w_ = np.full(len(P), HEAD), np.full(len(P), JAW), 1 - jaw
    k = nk > np.maximum(jaw, .02); B_[k] = NECK; w_[k] = 1 - nk[k]; k = (y < -.15) & (nk > .02); B_[k] = CHEST; A_[k] = NECK; w_[k] = 1 - .9 * step(-.15, -.215, y[k]); k = up > .03; A_[k], B_[k], w_[k] = LID, HEAD, up[k]
    pieces = [dict(v=P, n=N, f=T, mat=np.zeros(len(P), np.uint8), skin=np.stack([A_, B_, w_ * 255, extra * 255], 1).clip(0, 255).astype(np.uint8))]
    # teeth, tongue, and lashes cut short
    for k, mat, bone in (('helper-upper-teeth', 14, HEAD), ('helper-lower-teeth', 14, JAW), ('helper-tongue', 39, JAW)):
        x, f = tidy(X, part(k)) if 'tongue' in k else finer(*tidy(X, part(k))); t = tris(f); pieces.append(dict(v=x[:, :3], n=facing(x[:, :3], t), f=t, mat=np.full(len(x), mat, np.uint8), skin=np.tile(np.uint8([bone, bone, 255, 0]), (len(x), 1))))
    tree = cKDTree(X1[:, :3])
    for k in [k for k in np.unique(group) if 'eyelashes' in k and i in WOMEN]: # a man's are too fine to see
        x, f = tidy(X, part(k)); t = tris(f); d, at = tree.query(x[:, :3]); u = X1[at, 4]
        if u.mean() < .3: continue # the lower ones are too fine to see
        p = X1[at, :3] + (x[:, :3] - X1[at, :3]) * .50 + n1[at] * .0002; pieces.append(dict(v=p, n=facing(p, t), f=t, mat=np.full(len(p), 3, np.uint8), skin=np.stack([np.full(len(p), LID), np.full(len(p), HEAD), np.maximum(u, .9) * 255, np.full(len(p), 255)], 1).astype(np.uint8)))
    info = dict(eye=r, seam=sy, lip=front, corner=corner, nose=tip[:3].round(4).tolist(), chin=float(X1[(np.abs(X1[:, 0]) < .004) & (X1[:, 2] > .06) & (X1[:, 1] > -.16)][:, 1].min()), top=float(X1[:, 1].max()), wide=float(np.abs(X1[(X1[:, 1] > .03)][:, 0]).max()), neck=(float(wide), float(cz)), scale=float(s), lobe=v[earL][v[earL][:, 1].argmin()].round(4).tolist())
    return pieces, info, X1[:, :3], f1

def field(X, q, about):
    """How far each point of the grid is from the skin, and on which side. The mouth is filled in, and so are the eyes."""
    fine, ff = finer(X, q); t = tris(ff); n = facing(fine, t); a, y, z = np.abs(fine[:, 0]), fine[:, 1], fine[:, 2]; sy, r = about['seam'], about['eye']
    # whatever lies behind the lips and gums doesn't count
    ix, iy = ((fine[:, 0] + .06) / .002).astype(int).clip(0, 59), ((y + .20) / .002).astype(int).clip(0, 99); near = np.full((60, 100), -1.); np.maximum.at(near, (ix, iy), np.where(a < .055, z, -1)); near = maximum_filter(near, 3); front = near[ix, iy]
    hid = (a < .036) & (z > 0) & (y > about['chin'] + .018) & (y < -.015) & np.where(y < sy + .012, z < front - .006, z < .076)
    ball = np.random.default_rng(5).normal(size=(9000, 3)); ball /= np.linalg.norm(ball, axis=1, keepdims=True); ball = ball[ball[:, 2] > .1]; el = np.minimum(np.linalg.norm(fine - EYE, axis=1), np.linalg.norm(fine - EYE * [-1, 1, 1], axis=1)); keep = ~hid & (el > r * .995)
    S = np.concatenate([fine[keep]] + [ball * r + EYE * [g, 1, 1] for g in (1, -1)]); N = np.concatenate([n[keep], ball, ball]); G = np.stack(np.meshgrid(*[LO[k] + STEP * np.arange(DIM[k]) for k in range(3)], indexing='ij'), -1).reshape(-1, 3)
    d, at = cKDTree(S).query(G, k=4, workers=-1); side = np.einsum('ijk,ijk->ij', G[:, None] - S[at], N[at]); out = ((side / (d + 1e-6)).mean(1) > 0).reshape(DIM)
    seen, _ = label(out & (d[:, 0].reshape(DIM) > .0040)); out &= binary_dilation(seen == seen[0, -1, 0], np.ones((3, 3, 3)), 3) # rooms that only a crack leads to are not outside
    dist = np.where(d[:, 0] < .003, np.minimum(np.abs(side).mean(1), d[:, 0]), d[:, 0]); return (dist * np.where(out.ravel(), 1, -1)).reshape(DIM).transpose(2, 1, 0).astype(np.float32)
small = lambda x: np.round(x / .32 * 32767).astype(np.int16)
def big(x, k): x = x / 32767 * .32 if k in 'vx' else x / 127 if k == 'n' else x; return x
def everyone():
    """What bake.py needs: each head's pieces, its measures and its grid. Working out the grids takes a minute, so they are kept."""
    here = os.path.dirname(os.path.abspath(__file__)); z = np.load(f'{here}/heads.npz'); about = json.loads(str(z['about'])); kept = f'{here}/heads-grid.npy'
    if os.path.exists(kept) and os.path.getmtime(kept) > os.path.getmtime(f'{here}/heads.npz'): g = np.load(kept)
    else: g = np.stack([field(big(z[f'x{i}'], 'x'), z[f'q{i}'].astype(np.int64), about[i]) for i in range(10)]); np.save(kept, g)
    return [{k: big(z[f'{k}{i}'], k) for k in ('v', 'n', 'mat', 'skin', 'f')} for i in range(10)], about, g
if __name__ == '__main__':
    read(); out, info = {}, []
    for i in range(10):
        pieces, about, x, q = person(i); base = 0; info.append(about); out[f'x{i}'], out[f'q{i}'] = small(x), q.astype(np.uint16); print(i, {k: np.round(x, 4).tolist() if not isinstance(x, list) else x for k, x in about.items()}, [len(p['f']) for p in pieces], flush=True)
        for k in ('v', 'n', 'mat', 'skin'): a = np.concatenate([p[k] for p in pieces]); out[f'{k}{i}'] = small(a) if k == 'v' else np.round(a * 127).astype(np.int8) if k == 'n' else a.astype(np.uint8)
        f = []
        for p in pieces: f.append(p['f'] + base); base += len(p['v'])
        out[f'f{i}'] = np.concatenate(f).astype(np.uint16)
    out['about'] = np.array(json.dumps(info)); np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'heads.npz'), **out)
