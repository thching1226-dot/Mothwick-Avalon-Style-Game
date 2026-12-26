"""Makes the sheet of parchment the votes are written on: calfskin, scraped, stained, folded twice and kept too near a candle.
Its edges are uneven, and its shadow is part of the picture.   python3 parchment.py"""
import os
import cv2, numpy as np
from PIL import Image
W, H, M = 1000, 1400, 34  # M: room round it for the shadow
r = np.random.default_rng(1342)

def cloud(w, h, cell, octaves=5, fall=.55):
    out = np.zeros((h, w), np.float32); a = 1; t = 0
    for i in range(octaves):
        c = max(2, cell / 2 ** i); g = r.standard_normal((int(h / c) + 3, int(w / c) + 3)).astype(np.float32); out += a * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); t += a * a; a *= fall
    return out / np.sqrt(t)

y, x = np.mgrid[0:H, 0:W].astype(np.float32); inner = np.minimum.reduce([x - M, W - M - x, y - M, H - M - y])
ragged = inner + cloud(W, H, 90) * 5 + cloud(W, H, 22, 3) * 2.6; bite = cloud(W, H, 150, 3); ragged -= np.clip(bite - 1.5, 0, 9) * 16 * np.exp(-np.clip(inner, 0, 999) / 40)
sheet = np.clip(ragged / 1.6, 0, 1)
tone = cloud(W, H, 330) * .055 + cloud(W, H, 60) * .024 + cloud(W, H, 7, 2) * .014
# hair side: fine pores and a few long scrapes from the knife
pores = cv2.GaussianBlur((r.random((H, W)) > .9965).astype(np.float32), (0, 0), .9) * 1.3; scrape = np.zeros((H, W), np.float32)
for _ in range(150):
    a = r.normal(.35, .12); p = r.random(2) * (W, H); l = r.uniform(60, 260); cv2.line(scrape, tuple(int(v) for v in p), (int(p[0] + l * np.cos(a)), int(p[1] + l * np.sin(a))), float(r.choice([-1, 1]) * r.uniform(.3, 1)), 1, cv2.LINE_AA)
scrape = cv2.GaussianBlur(scrape, (0, 0), 1.1) * .035
old = np.exp(-np.clip(ragged, 0, 999) / 46) * (.42 + .10 * cloud(W, H, 120, 3)) + np.exp(-np.clip(ragged, 0, 999) / 9) * .30  # brown towards the edges
stain = np.zeros((H, W), np.float32)  # a cup stood here, twice
for cx, cy, R, k in ((805, 1165, 88, .16), (190, 285, 70, .07)):
    d = np.hypot(x - cx, (y - cy) * 1.03) + cloud(W, H, 60, 3) * 2.4; stain += k * np.exp(-((d - R) / 3.4) ** 2) * (.6 + .5 * np.sin(np.arctan2(y - cy, x - cx) * 1.5 + 1)) + k * .22 * (d < R)
fold = np.zeros((H, W), np.float32)  # folded in three: a dark valley beside a pale ridge
for f in (H * .345, H * .668):
    d = y - f - cloud(W, H, 260, 2) * 1.6; fold += -.13 * np.exp(-(d / 2.2) ** 2) + .07 * np.exp(-((d - 5) / 4) ** 2) - .035 * np.exp(-((d + 14) / 16) ** 2)
light = 1 + tone + scrape + fold - pores * .30 + .05 * (1 - y / H) - .03
col = np.array([.835, .735, .560], np.float32) * light[..., None]; brown = np.array([.36, .215, .095], np.float32)
dark = np.clip(old + stain + np.clip(cloud(W, H, 210) - 1.1, 0, 2) * .13, 0, .93)[..., None]; col = col * (1 - dark) + brown * light[..., None] * dark
edge = np.clip(1 - ragged / 3.5, 0, 1)[..., None]; col = col * (1 - edge * .55) + np.array([.90, .80, .60], np.float32) * edge * .25  # the cut edge catches the light
shadow = np.roll(cv2.GaussianBlur(sheet, (0, 0), 11), 8, 0) * .55; alpha = sheet + shadow * (1 - sheet); rgb = np.clip(col, 0, 1) * (sheet / np.maximum(alpha, 1e-4))[..., None]
out = np.dstack([rgb, alpha]); out = (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8); path = f'{os.path.dirname(os.path.abspath(__file__))}/../public/art/parchment.webp'
Image.fromarray(out, 'RGBA').save(path, quality=76, method=6); print(os.path.getsize(path) // 1024, 'KB')
