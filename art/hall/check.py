"""Looks for anything passing through anything else.

    node rehearse.mjs 10 2 /tmp/look.json && python3 check.py hall.so /tmp/look.json
The first command acts out a whole game with nobody watching and writes down where everything was. This reads it back,
bends every person into place, and measures how deep any corner of one thing sits inside another.
The same for a crowd coming in: node rehearse.mjs 'ten at once' 0.3 /tmp/look.json"""
import base64, ctypes, json, sys, os, collections
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
HERE = os.path.dirname(os.path.abspath(__file__)); L = ctypes.CDLL(os.path.abspath(sys.argv[1])); F = ctypes.POINTER(ctypes.c_float); sys.path.insert(0, HERE); import bake; bake.begin(L)
meta = json.load(open(f'{HERE}/../../public/3d/hall.json')); raw = open(f'{HERE}/../../public/3d/hall.bin', 'rb').read()
ix = np.frombuffer(raw, '<u2', meta['indices'], meta['verts'] * 16)
va = np.frombuffer(raw, dtype=[('p', '<u2', 3), ('ao', 'u1'), ('x', 'u1'), ('n', '<i2', 2), ('s', 'u1', 4)], count=meta['verts'])
SOFT = 0.004 # cloth and skin give this much
PART, PARTS = map(int, os.environ.get('PART', '0/1').split('/')) # to share the work out: PART=0/4, 1/4 and so on
def octa(e):
    e = e / 32767; z = 1 - np.abs(e).sum(1); v = np.column_stack([e, z]); k = z < 0; v[k, :2] = (1 - np.abs(e[k][:, ::-1])) * np.where(e[k] >= 0, 1, -1); return v / np.linalg.norm(v, axis=1, keepdims=True)
G = {}
def mesh(k):
    if k not in G:
        m = meta['meshes'][k]; a = va[m['v']:m['v'] + m['verts']]; t = ix[m['i']:m['i'] + m['count']].reshape(-1, 3); _, c = connected_components(coo_matrix((np.ones(len(t) * 2), (t[:, [0, 1]].ravel(), t[:, [1, 2]].ravel())), (len(a),) * 2), False); a = a[np.bincount(c)[c] > 7]; # loose hairs bend out of the way
        G[k] = dict(p=np.array(m['lo']) + a['p'] / 65535 * np.array(m['size']), n=octa(a['n'].astype(float)), s=a['s'], lo=np.array(m['lo']), hi=np.array(m['lo']) + np.array(m['size']))
    return G[k]
M = lambda m: np.array(m).reshape(4, 4).T
def probe(g, pts):
    p = np.ascontiguousarray(pts, np.float32); o = np.zeros(len(p), np.float32); L.probe(g.encode(), p.ctypes.data_as(F), len(p), o.ctypes.data_as(F)); return o
def into(pts, m): R = m[:3, :3]; k = np.linalg.norm(R[:, 0]); return (pts - m[:3, 3]) @ R / k / k, k
table = lambda p: np.where(p[:, 1] > .84, np.maximum(np.hypot(p[:, 0], p[:, 2]) - 1.725, np.maximum(p[:, 1] - .98, .902 - p[:, 1])), 1.) # the top, seen from above or the side
def inside(k, m, pts):
    """Depth of the deepest of these points inside a solid thing standing at m."""
    if k == 'table': return -table(pts).min()
    q, s = into(pts, m); g = mesh(k); near = ((q > g['lo'] - .02) & (q < g['hi'] + .02)).all(1)
    if not near.any(): return -1
    return -(probe(k, q[near]) * s).min()
def bend(k, m, bones, row, keep=None, step=1):
    g = mesh(k); p, n, s = g['p'][::step], g['n'][::step], g['s'][::step]
    if row >= 0:
        B = bones[row].reshape(29, 3, 4); w = s[:, 3:4] / 255; r = np.clip((.055 - p[:, 0]) / .11, 0, 1); r = (r * r * (3 - 2 * r))[:, None, None]; J = lambda b: np.where(((b == 25) | (b == 26))[:, None, None], B[b] * (1 - r) + B[np.minimum(b + 2, 28)] * r, B[b]) # two legs from one sculpture, as gfx.js does
        A = J(s[:, 1].astype(int)) * w[..., None] + J(s[:, 2].astype(int)) * (1 - w[..., None]); p = np.einsum('ijk,ik->ij', A[:, :, :3], p) + A[:, :, 3]; n = np.einsum('ijk,ik->ij', A[:, :, :3], n)
    w = p @ m[:3, :3].T + m[:3, 3]
    if row >= 0: arm = (s[:, 1] >= 7) & (s[:, 1] <= 24) & (np.hypot(w[:, 0], w[:, 2]) < 1.73) & (w[:, 1] > .88); w[arm, 1] = np.maximum(w[arm, 1], .9845) # as gfx.js does
    if keep: # cloth pushed off whatever the hand is holding, as gfx.js does
        a, b, wr = np.array(keep[:3]), np.array(keep[4:7]), np.array(keep[8:11]); d = b - a; t = np.clip((w - a) @ d / (d @ d), 0, 1)[:, None]; R = (keep[3] + (keep[7] - keep[3]) * t)[:, 0]; v = w - a - d * t; L = np.linalg.norm(v, axis=1); u = wr - a - d * t; u = v + (u - d * ((u @ d) / (d @ d))[:, None]) * .35; u /= np.linalg.norm(u, axis=1, keepdims=True); c = (v * u).sum(1); i = L < R; w[i] += u[i] * (np.sqrt(c[i] ** 2 + R[i] ** 2 - L[i] ** 2) - c[i])[:, None]
    return w, n @ m[:3, :3].T
ARM = {k: np.array(v) for k, v in meta['arm'].items()}
def lower(k, P): # what can be seen of the arm below the elbow; above it, one layer of cloth is meant to lie on another
    if 'hand' in k: return P
    p = mesh(k)['p'] * ([-1, 1, 1] if k.endswith('R') else [1, 1, 1]); d = ARM['W'] - ARM['E']; return P[np.isin(mesh(k)['s'][:, 1], (9, 18)) & ((p - ARM['E']) @ d / (d @ d) > .38)]
def cloud(P, N, pts, reach=.05, only=None):
    """Points inside a bent body: behind the nearest patch of its surface."""
    lo, hi = P.min(0) - .01, P.max(0) + .01; k = ((pts > lo) & (pts < hi)).all(1)
    if not k.any(): return -1
    q = pts[k]; d, i = cKDTree(P).query(q, k=4); v = q[:, None] - P[i]; s = (v * N[i]).sum(2); ok = (s < 0).all(1) & (d[:, 0] < reach)
    if only is not None: ok &= only[i[:, 0]]
    return float((-s.max(1))[ok].max()) if ok.any() else -1

worst = collections.defaultdict(lambda: (-1, '')); THINGS = ('goblet', 'sword', 'lantern', 'hammer', 'card'); BODY = ('robe', 'gown', 'broad', 'coat', 'stout', 'maiden', 'cloak', 'collar', 'stole', 'mantle')
def note(pair, depth, where):
    if depth > worst[pair][0]: worst[pair] = (depth, where)
for path in sys.argv[2:]:
    D = json.load(open(path)); still = [(i['mesh'], M(i['m'])) for i in D['still'] if i['mesh'] not in ('bayWindow', 'bayBlind', 'web', 'rib', 'floor', 'boss', 'table')]
    fixed = [(k, m) for k, m in still if k not in ('column', 'wine')]
    if path == sys.argv[2] and not PART: # the room itself
        for a in range(len(fixed)):
            ka, ma = fixed[a]; pa = mesh(ka)['p'] @ ma[:3, :3].T + ma[:3, 3]; note(f'{ka} in table', -table(pa).min() if ka not in ('bearskin', 'armour') else -1, 'room')
            for b in range(len(fixed)):
                if a == b: continue
                kb, mb = fixed[b]
                if np.linalg.norm(ma[:3, 3] - mb[:3, 3]) > 2.6: continue
                if {ka, kb} <= {'tray', 'candle0', 'candle1', 'candle2', 'candle3', 'candle4'} or {ka, kb} in ({'plate', 'roast'}, {'plate', 'bread'}): continue
                note(f'{ka} in {kb}', inside(kb, mb, pa), 'room')
    for f in D['frames'][PART::PARTS]:
        bones = np.frombuffer(base64.b64decode(f['bones']), np.float32).reshape(12, -1); at = f"{len(f['people'])} people, {f['name']}, {f['t']:.1f}s"; ps = []
        for q in f['people']:
            if q['fade'] < .5: continue
            o = dict(q=q, parts={}, things=[]); ps.append(o)
            for i in q['items']:
                m = M(i['m'])
                if i['row'] >= 0: o['parts'][i['mesh']] = bend(i['mesh'], m, bones, i['row'], i.get('keep'))
                elif i['mesh'] != 'wine': o['things'].append((i['mesh'], m, None if i['mesh'] in ('chair', 'card') else mesh(i['mesh'])['p'] @ m[:3, :3].T + m[:3, 3]))
        for a, A in enumerate(ps):
            who = f"{at}, seat {A['q']['who']} {A['q'].get('comes') or ''} {A['q']['up']:.2f} {[j for j in A['q']['jobs'] if j]}"; arms = {k: v for k, v in A['parts'].items() if 'hand' in k or 'sleeve' in k}; head = next(k for k in A['parts'] if k[0] == 'p' and k[1:].isdigit()); skull = np.isin(mesh(head)['s'][:, 1], (3, 4, 5, 6)) & (mesh(head)['s'][:, 3] > 160); body = [k for k in A['parts'] if k in BODY]
            for k, (P, N) in arms.items():
                note(f'{k} in table', -table(P).min(), who)
                for kb, mb in fixed:
                    if np.hypot(*(mb[[0, 2], 3] - P[:, [0, 2]].mean(0))) < 1.1: note(f'{k} in {kb}', inside(kb, mb, P), who)
                for kb, mb, Pb in A['things']:
                    if kb == 'card': continue
                    stage = next((j.split(':')[-1] for j in A['q']['jobs'] if j and j.split(':')[0] == kb.replace('goblet', 'cup')), ''); note(f'{k} letting go of {kb}' if stage in ('open', 'close') else f'{k} turning {kb}' if stage in ('lift', 'lower') and kb in ('sword', 'hammer') and k[:4] == 'hand' else f'{k} in own {kb}', inside(kb, mb, P), who)
                tail = P[mesh(k)['s'][:, 1] % 9 >= 0] if 'hand' in k else lower(k, P)
                if len(tail): note(f'{k} in own head', cloud(*A['parts'][head], tail, only=skull), who); [note(f'{k} in own {b}', cloud(*A['parts'][b], tail), who) for b in body]
            for k in arms: # one arm and the other
                for o in arms:
                    if k.endswith('R') != o.endswith('R'): note(f'{k} in own {o}', cloud(*arms[o], lower(k, arms[k][0]), .03), who)
            for k in body + [head]:
                P, N = A['parts'][k]; up = P[P[:, 1] > .6]; note(f'body in table' if k in BODY else 'head in table', -table(up if A['q']['up'] < .5 else P[P[:, 1] > .9]).min(), who); note('body in own chair', inside('chair', [m for n, m, _ in A['things'] if n == 'chair'][0], P[P[:, 1] > .80]), who)
            for k, m, P in A['things']:
                if P is None: continue
                note(f'{k} in table', -table(P).min(), who)
                for kb, mb in fixed:
                    if np.hypot(*(mb[[0, 2], 3] - m[[0, 2], 3])) < 1.5: note(f'{k} in {kb}', inside(kb, mb, P), who)
                for kb, mb, Pb in A['things']:
                    if kb != k and kb != 'card': note(f'{k} in own {kb}', inside(kb, mb, P), who)
                note(f'{k} in own head', cloud(*A['parts'][head], P), who); [note(f'{k} in own {b}', cloud(*A['parts'][b], P), who) for b in body]
            # someone on their way in: all of them, legs and coat too, against every chair and everybody near; and their chair against the others
            stage = A['q'].get('comes'); chair = lambda o: next(m for n, m, _ in o['things'] if n == 'chair')
            if stage:
                for k in body:
                    P = A['parts'][k][0]; note('body in own chair, on their feet' if A['q']['up'] > .9 else 'shins in own chair, sitting down', inside('chair', chair(A), P if A['q']['up'] > .9 else P[P[:, 1] < .42]), who)
                seat = mesh('chair')['p'] @ chair(A)[:3, :3].T + chair(A)[:3, 3]; note('chair in table', -table(seat).min(), who)
                for B in ps:
                    if B is A or np.hypot(*(chair(B)[[0, 2], 3] - chair(A)[[0, 2], 3])) > 3: continue
                    note(f"chair in another chair", inside('chair', chair(B), seat), who)
                    for k in body + [head, *arms]: note(f"{k if k in arms else 'newcomer'} in another's chair", inside('chair', chair(B), A['parts'][k][0]), who)
                    for k in [b for b in B['parts'] if b in BODY]:
                        note("newcomer's chair in somebody", max(inside('chair', chair(A), B['parts'][k][0]), cloud(*B['parts'][k], seat)), who)
                        for ka in body + list(arms): note('newcomer in somebody', cloud(*B['parts'][k], A['parts'][ka][0]), who)
            for B in ps:
                if B is A or abs(B['q']['who'] - A['q']['who']) > 1: continue
                for k, (P, N) in {**arms, head: A['parts'][head]}.items():
                    for kb, mb, Pb in B['things']:
                        if kb != 'card': note(f"{'head' if k == head else k} in neighbour's {kb}", inside(kb, mb, P), who)
                    for kb, (Pb, Nb) in B['parts'].items():
                        if 'hand' in kb or 'sleeve' in kb or kb in BODY: note(f"{'head' if k == head else k} in neighbour's {'arm' if kb not in BODY else 'body'}", cloud(Pb, Nb, P), who)
                for k, m, P in A['things']:
                    if P is None: continue
                    for kb, mb, Pb in B['things']:
                        if kb != 'card': note(f"{k} in neighbour's {kb}", inside(kb, mb, P), who)
                    for kb, (Pb, Nb) in B['parts'].items(): note(f"{k} in neighbour", cloud(Pb, Nb, P), who)
give = lambda k: SOFT * 7 if k.startswith('shins') else SOFT * 3 if 'letting go' in k else SOFT * 2 if ' turning ' in k else SOFT * 3 if k.endswith(('collar', 'stole', 'mantle')) else SOFT * 3 if 'sleeve' in k and k.endswith(('own broad', 'own stout', 'own cloak')) else SOFT * 2 if 'sleeve' in k and any(b in k.split(' in ')[1] for b in BODY) else SOFT * 1.65 if 'hand' in k and any(b in k.split(' in ')[1] for b in ('head', 'hand')) else SOFT # the hem of a coat is swept along by the chair as it is pulled in, down where the table hides it; fingers slide over what they let go of, and a hilt turns in them for a tenth of a second; fur gives most; then wool on wool; skin and hair
bad = sorted(((d, k, w) for k, (d, w) in worst.items() if d > give(k)), reverse=True)
for d, k, w in bad: print(f'{d * 1000:6.1f} mm  {k:38s} {w}')
print(len(worst), 'kinds of contact looked at,', len(bad), 'deeper than', SOFT * 1000, 'mm'); sys.exit(bool(bad))
