"""The light at the gate: a torch flame, as a strip of 32 pictures that loops, burned in a small simulation of hot air; and the rays
that pour through the doorway, drawn out from the real opening in public/art/gate.webp.   python3 art/gate_light.py"""
import os
import cv2, numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'art'); W, H = 80, 132

def flames(frames=32, seed=4):
    g = np.random.default_rng(seed); u, v, heat, soot = (np.zeros((H, W), np.float32) for _ in range(4)); yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); out = []; dt = 1.0; blend = 10
    at = lambda f, x, y: cv2.remap(f, x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    for i in range(260 + (frames + blend) * 3):
        x, y = xx - u * dt, yy - v * dt; u, v, heat = at(u, x, y), at(v, x, y), at(heat, x, y)
        # pitch-soaked rag in an iron basket, burning unevenly
        for k in range(5):
            cx = W / 2 + (k - 2) * 5.6 + 1.5 * np.sin(i * .11 + k * 2); s = .30 + .24 * np.sin(i * (.13 + .03 * k) + k * 1.9) + .16 * g.random(); heat += s * np.exp(-((xx - cx) ** 2 / 14 + (yy - (H - 12)) ** 2 / 20))
        heat = np.clip(heat, 0, 1.5); heat -= .0135 + .010 * heat ** 2; heat = np.clip(heat, 0, None); v -= heat * .175; u *= .985; v *= .985; u += (g.random((H, W)).astype(np.float32) - .5) * heat * .25
        # small eddies the coarse air would lose
        w = np.gradient(v, axis=1) - np.gradient(u, axis=0); m = np.abs(w); gy, gx = np.gradient(m); l = np.hypot(gx, gy) + 1e-5; u += gy / l * w * .32; v -= gx / l * w * .32
        d = np.gradient(u, axis=1) + np.gradient(v, axis=0); p = np.zeros_like(d)
        for _ in range(36): p = (np.roll(p, 1, 0) + np.roll(p, -1, 0) + np.roll(p, 1, 1) + np.roll(p, -1, 1) - d) * .25; p[0] = p[-1] = 0; p[:, 0] = p[:, -1] = 0
        u -= np.gradient(p, axis=1); v -= np.gradient(p, axis=0); heat = cv2.GaussianBlur(heat, (3, 1), .55)
        if i >= 260 and (i - 260) % 3 == 0: out.append(heat.copy())
    loop = [out[i] if i >= blend else out[i] * (i / blend) + out[i + frames] * (1 - i / blend) for i in range(frames)] # its end runs into its beginning
    strip = np.zeros((160, 96 * frames, 4), np.float32)
    for i, h in enumerate(loop):
        t = cv2.GaussianBlur(cv2.resize(h, (96, 160), interpolation=cv2.INTER_CUBIC), (0, 0), .8); t = np.clip(t, 0, 1.4); c = np.stack([np.clip(t * 2.6, 0, 1), np.clip((t - .10) * 1.55, 0, 1) ** 1.15, np.clip((t - .42) * 1.25, 0, 1) ** 1.5], 2); a = np.clip(t * 2.3 - .10, 0, 1) ** 1.1
        edge = np.minimum(1, np.minimum(np.arange(96), np.arange(95, -1, -1)) / 9)[None, :]; strip[:, i * 96:(i + 1) * 96] = np.dstack([c, a * edge])
    im = Image.fromarray((np.clip(strip, 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/flames.webp', quality=78, method=6, alpha_quality=80); print('flames', im.size, os.path.getsize(f'{OUT}/flames.webp') // 1024, 'KB')

def rays():
    a = np.asarray(Image.open(f'{OUT}/gate.webp').convert('RGBA'))[..., 3]; h, w = 780, round(780 * a.shape[1] / a.shape[0]); hole = 1 - cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    cx, cy = w / 2, h * (7.25 - 2.75) / 8; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); hole *= (np.abs(xx - cx) < w * .22) & (yy < h * .895)
    an = np.arctan2(xx - cx, cy - yy); g = np.random.default_rng(3); streak = np.interp((an + np.pi) / (2 * np.pi) * 512, np.arange(513), np.resize(cv2.GaussianBlur(g.random((1, 512)).astype(np.float32), (0, 0), 2.2).ravel(), 513)); streak = np.clip((streak - .36) * 3.4, .34, 1.2)
    src, acc = hole * streak, np.zeros((h, w), np.float32); n = 110
    for i in range(n): # the opening, drawn larger and larger and fainter and fainter
        k = 1 + 2.1 * (i / n) ** 1.25; M = np.float32([[1 / k, 0, cx - cx / k], [0, 1 / k, cy - cy / k]]); acc += cv2.warpAffine(src, M, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) * (1 - i / n) ** 1.6
    acc /= acc.max(); acc = cv2.GaussianBlur(acc, (0, 0), 1.6)
    # and what falls on the step and the cobbles, spreading as it comes towards us
    base, foot = h * (7.25 + .02) / 8 * .985, np.zeros((h, w), np.float32); y = np.clip((yy - base) / (h - base), 0, 1); half = w * (.195 + .17 * y); foot = np.clip((half - np.abs(xx - cx)) / (w * (.02 + .05 * y)), 0, 1) * (yy > base) * (1 - .55 * y); foot = cv2.GaussianBlur(foot.astype(np.float32), (0, 0), 3)
    r = np.hypot((xx - cx) / w, (yy - cy) / h * 1.6); acc = acc * np.clip((r - .05) / .30, 0, 1) ** .7 # the doorway itself is an even glow; the rays show once they are clear of it
    door = cv2.GaussianBlur(hole, (0, 0), 7); acc = np.maximum(acc * .95, door * .46); al = np.clip(acc + foot * .62, 0, 1); warm = np.clip(al * 1.3, 0, 1)[..., None]; rgb = (1 - warm) * np.array([1, .70, .34]) + warm * np.array([1, .93, .74]); fade = np.minimum(1, np.minimum(xx, w - 1 - xx) / (w * .10)); al *= fade
    im = Image.fromarray((np.dstack([rgb, al]) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/rays.webp', quality=70, method=6, alpha_quality=80); print('rays', im.size, os.path.getsize(f'{OUT}/rays.webp') // 1024, 'KB')

if __name__ == '__main__': flames(); rays()
