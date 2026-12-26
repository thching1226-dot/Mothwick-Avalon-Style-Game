"""Makes the wax seals under the votes: a gold one with a whole window pressed into it, a red one with a broken window.
Warm wax is poured, spreads unevenly, and is squeezed up into a rim round the matrix. Lit from the upper left.   python3 seals.py"""
import os
import cv2, numpy as np
from PIL import Image
S = 384  # drawn large, saved at half
here = os.path.dirname(os.path.abspath(__file__))

def noise(r, cell, n=3):
    out = np.zeros((S, S), np.float32)
    for i in range(n):
        c = cell / 2 ** i; k = int(S / c) + 3; out += .5 ** i * cv2.resize(r.standard_normal((k, k)).astype(np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
    return out

def arch(img, k, w):  # a pointed window: the sides, two arcs, a rail, a mullion
    c, t, b, h = S / 2, S * .30, S * .70, S * .115 * k
    p = [(c - h, b), (c - h, t + h * 1.25)] + [(c - h + (1 - np.cos(a)) * h * 2 * .5 * 1.0 + 0, t + h * 1.25 - np.sin(a) * h * 1.45) for a in np.linspace(0, np.pi / 2, 12)]
    q = [(2 * c - x, y) for x, y in reversed(p)]
    pts = (np.array(p + q) * 16).astype(np.int32); cv2.polylines(img, [pts], True, 1., w, cv2.LINE_AA, 4)
    return c, t, b, h

def seal(name, seed, wax, broken):
    r = np.random.default_rng(seed); y, x = np.mgrid[0:S, 0:S].astype(np.float32); X, Y = x - S / 2, y - S / 2; a = np.arctan2(Y, X)
    edge = S * .405 + sum(S * k * np.sin(a * n + r.uniform(0, 6.28)) for n, k in ((2, .012), (3, .016), (5, .010), (8, .005)))  # how far it ran
    d = edge - np.hypot(X, Y); blob = np.clip(d / 1.5, 0, 1); R = np.hypot(X, Y)
    h = 15 * np.sqrt(np.clip(1 - np.clip(1 - d / (S * .075), 0, 1) ** 2, 0, 1))  # a fat, rounded edge
    face = 1 / (1 + np.exp((R - S * .300) / 2.2)); h -= 8.5 * face  # the matrix pressed the middle down
    h += 1.8 * np.exp(-((R - S * .275) / 2.6) ** 2) + 1.2 * np.exp(-((R - S * .253) / 1.6) ** 2)
    m = np.zeros((S, S), np.float32); c, t, b, w = arch(m, 1.35, 7)
    cv2.line(m, (int(c), int(t - 6)), (int(c), int(b)), 1., 4, cv2.LINE_AA)
    for v in (.47, .585): cv2.line(m, (int(c - w), int(S * v)), (int(c + w), int(S * v)), 1., 4, cv2.LINE_AA)
    if broken:
        hole = np.array([(c - 6, S * .37), (c + 14, S * .43), (c + 34, S * .42), (c + 17, S * .51), (c + 30, S * .60), (c + 4, S * .565), (c - 22, S * .62), (c - 15, S * .515), (c - 33, S * .45), (c - 13, S * .445)], np.float32)
        cv2.fillPoly(m, [(hole * 16).astype(np.int32)], 0, cv2.LINE_AA, 4); cv2.polylines(m, [(hole * 16).astype(np.int32)], True, .9, 3, cv2.LINE_AA, 4)
    else:  # rays round a window that holds
        for k in range(16):
            u = k / 16 * 2 * np.pi; cv2.line(m, (int(c + np.cos(u) * S * .213), int(S / 2 + np.sin(u) * S * .213)), (int(c + np.cos(u) * S * .238), int(S / 2 + np.sin(u) * S * .238)), .8, 3, cv2.LINE_AA)
    h += cv2.GaussianBlur(m, (0, 0), 1.6) * 5.2; h += noise(r, 60) * .8 + noise(r, 14, 2) * .16
    if broken:  # and the wax itself is cracked across
        p = [np.array([c + S * .40, S * .30])]
        for k in range(7): p.append(p[-1] + np.array([-S * .052, S * .026]) + r.normal(0, 5, 2))
        g = np.zeros((S, S), np.float32); cv2.polylines(g, [(np.array(p) * 16).astype(np.int32)], False, 1., 3, cv2.LINE_AA, 4); h -= cv2.GaussianBlur(g, (0, 0), .9) * 6
    h = cv2.GaussianBlur(h.astype(np.float32), (0, 0), 1.1); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=.125), cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=.125)
    n = np.dstack([-gx, -gy, np.full_like(gx, .95)]); n /= np.linalg.norm(n, axis=2, keepdims=True); L = np.array([-.48, -.62, .62]); L /= np.linalg.norm(L); H = L + [0, 0, 1]; H /= np.linalg.norm(H)
    dif = np.clip(n @ L, 0, 1); spec = np.clip(n @ H, 0, 1); ao = np.clip(1 - (cv2.GaussianBlur(h, (0, 0), 7) - h) * .055, .45, 1.15)
    col = np.array(wax)[None, None] * (.24 + .92 * dif)[..., None] * ao[..., None] * (1 + noise(r, 40)[..., None] * .025) + (spec[..., None] ** 42 * .55 + spec[..., None] ** 9 * .10) * np.array([1., .93, .80])
    sh = np.roll(cv2.GaussianBlur(blob, (0, 0), 7), (7, 4), (0, 1)) * .5; al = blob + sh * (1 - blob); rgb = np.clip(col, 0, 1) * blob[..., None] + np.array([.16, .08, .03]) * (sh * (1 - blob))[..., None]; rgb /= np.maximum(al, 1e-4)[..., None]
    out = cv2.resize((np.clip(np.dstack([rgb, al]), 0, 1) * 255).astype(np.uint8), (S // 2, S // 2), interpolation=cv2.INTER_AREA); path = f'{here}/../public/art/seal-{name}.webp'; Image.fromarray(out, 'RGBA').save(path, quality=86, method=6); print(name, os.path.getsize(path) // 1024, 'KB')

seal('held', 3, (.86, .56, .15), False); seal('broken', 8, (.66, .075, .09), True)
