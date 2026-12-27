"""A featherweight copy of the hall for phones, which only ever show it out of focus.   python3 lite.py
Takes what bake.py made and keeps about one triangle in thirty, and the five windows at the size of a stamp."""
import hashlib, json, os
import numpy as np, pyfqmr
from PIL import Image
from scipy.spatial import cKDTree
OUT = f'{os.path.dirname(os.path.abspath(__file__))}/../../public/3d'
meta = json.load(open(f'{OUT}/hall.json')); raw = open(f'{OUT}/hall.bin', 'rb').read(); DT = np.dtype([('p', '<u2', 3), ('ao', 'u1'), ('x', 'u1'), ('n', '<i2', 2), ('s', 'u1', 4)])
va = np.frombuffer(raw, DT, meta['verts']); ix = np.frombuffer(raw, '<u2', meta['indices'], meta['verts'] * 16)
KEEP = {'table': 300, 'floor': 40, 'tray': 110, 'stag': 420, 'boar': 300, 'armour': 420, 'bearskin': 200, 'briar': 1300, 'chair': 260, 'lantern': 170, 'goblet': 130, 'sword': 110, 'hand': 260, 'handR': 260, 'bayWindow': 260, 'bayBlind': 200, 'column': 90, 'rib': 90, 'web': 110, 'roast': 110, 'jug': 110, 'shield': 60, 'round': 70, 'torch': 90, 'hammer': 90, 'cloak': 240, 'collar': 240, 'stole': 200, 'mantle': 320, 'pauldron': 90, 'pauldronR': 90, 'glove': 60, 'gloveR': 60}
for i in range(5): KEEP[f'candle{i}'] = 90
for i in range(10): KEEP[f'p{i}'] = 560
for k in ('robe', 'gown', 'broad', 'coat', 'stout', 'maiden'): KEEP[k] = 420
for i in range(3): KEEP[f'sleeve{i}'] = KEEP[f'sleeve{i}R'] = 250
def octa(e): e = e / 32767; z = 1 - np.abs(e).sum(1); v = np.column_stack([e, z]); k = z < 0; v[k, :2] = (1 - np.abs(e[k][:, ::-1])) * np.where(e[k] >= 0, 1, -1); return v / np.linalg.norm(v, axis=1, keepdims=True)
def pack(n): n = n / np.abs(n).sum(1, keepdims=True); e = n[:, :2].copy(); k = n[:, 2] < 0; e[k] = (1 - np.abs(n[k][:, 1::-1])) * np.where(n[k][:, :2] >= 0, 1, -1); return np.round(e * 32767).astype('<i2')
V, I, meshes = [], [], {}; nv = ni = 0
for name, m in meta['meshes'].items():
    if name == 'token': continue
    a = va[m['v']:m['v'] + m['verts']]; lo, size = np.array(m['lo']), np.array(m['size']); p = lo + a['p'] / 65535 * size; f = ix[m['i']:m['i'] + m['count']].reshape(-1, 3).astype(np.int64); n = octa(a['n'].astype(float))
    if name[0] == 'p' and name[1:].isdigit(): f = f[~np.isin(a['s'][f[:, 0], 0], (12, 14, 39))]; used = np.unique(f); back = np.full(len(a), -1); back[used] = np.arange(len(used)); a, p, n, f = a[used], p[used], n[used], back[f] # nobody sees teeth or eyes out of focus
    key, first, inv = np.unique(np.round(p * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); q, g = p[first], inv[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    want = KEEP.get(name, 70)
    if len(g) > want:
        s = pyfqmr.Simplify(); s.setMesh(q, g); s.simplify_mesh(target_count=want, aggressiveness=5, preserve_border=name in ('bayWindow', 'bayBlind', 'web'), verbose=False); q, g, _ = s.getMesh(); g = np.asarray(g).astype(np.int64)
    # one corner for each direction a surface faces there, so edges stay edges
    fn = np.cross(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12; tree = cKDTree(p); d, near = tree.query(q[g.ravel()] , k=min(12, len(p))); agree = (n[near] * np.repeat(fn, 3, 0)[:, None]).sum(2) - d * 12; best = near[np.arange(len(near)), agree.argmax(1)]
    c = np.column_stack([g.ravel(), np.round(n[best] * 1.1).astype(np.int64)]); _, first, inv = np.unique(c, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); src = best[first]; pos = q[g.ravel()[first]]
    lo = pos.min(0); size = np.maximum(pos.max(0) - lo, 1e-6); o = np.zeros(len(pos), DT); o['p'] = np.round((pos - lo) / size * 65535); o['ao'], o['x'], o['s'] = a['ao'][src], a['x'][src], a['s'][src]; o['n'] = pack(n[src])
    meshes[name] = dict(lo=[round(float(x), 5) for x in lo], size=[round(float(x), 5) for x in size], verts=len(o), count=len(inv), v=nv, i=ni); V.append(o.tobytes()); I.append(inv.astype('<u2').tobytes()); nv += len(o); ni += len(inv)
data = b''.join(V) + b''.join(I)
# the windows side by side, lead and all
W, H = 64, 128; sheet = Image.new('RGB', (W * 5, H))
for i in range(5):
    g = np.asarray(Image.open(f'{OUT}/window-{i + 1}-glass.webp').convert('RGB')).astype(float) / 255; l = np.asarray(Image.open(f'{OUT}/window-{i + 1}-lead.webp').convert('RGB').resize((g.shape[1], g.shape[0]))).astype(float) / 255
    g = g ** 2.2 * (1 - np.clip((l[..., 2:] - .25) * 6, 0, 1)); im = Image.fromarray((np.clip(g, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((W, H), Image.BOX); sheet.paste(im, (W * i, 0))
sheet.save(f'{OUT}/hall-lite.webp', quality=80, method=6); glass = open(f'{OUT}/hall-lite.webp', 'rb').read()
out = {k: v for k, v in meta.items() if k not in ('meshes', 'verts', 'indices', 'made')} | dict(made=hashlib.sha1(data + glass).hexdigest()[:10], verts=nv, indices=ni, meshes=meshes)
open(f'{OUT}/hall-lite.bin', 'wb').write(data); json.dump(out, open(f'{OUT}/hall-lite.json', 'w'), separators=(',', ':'))
print(len(meshes), 'meshes,', nv, 'corners,', ni // 3, 'triangles,', len(data) // 1024, 'KB; windows', len(glass) // 1024, 'KB')
