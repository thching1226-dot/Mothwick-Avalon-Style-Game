"""The eight people in Thornglass, each as a lancet window."""
import sys, os
import numpy as np
from glass import *

W, H = 480, 640
FLESH = '#DDA877'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'art')

def quarry(size, skew=1.35):
    """Diamond panes, the usual filling behind medieval figures."""
    def f(x, y):
        u, v = (x + y / skew) / size, (x - y / skew) / size
        return (np.floor(u).astype(int) + 60) * 200 + np.floor(v).astype(int) + 60
    return f

def rays(cx, cy, n, rings=(), off=0.):
    def f(x, y):
        a = np.floor(((np.arctan2(y - cy, x - cx) / (2 * np.pi)) % 1) * n + off).astype(int) % n
        r = np.hypot(x - cx, y - cy)
        return a + 1 + 1000 * sum((r > q).astype(int) for q in rings)
    return f

def base(seed, bg, edge, sky=None, size=58):
    win = Window(W, H, seed, lancet(6, 6, W - 12, H - 12))
    win.add(lancet(6, 6, W - 12, H - 12), edge, vary=.05, cells=lambda x, y: (np.floor(y / 30).astype(int) + 1) * 2 + (x > 240))
    inner = lancet(34, 44, W - 68, H - 44)
    win.add(inner, bg, vary=.05, cells=quarry(size) if sky is None else sky)
    win.inner = inner
    return win

def halo(win, cx, cy, r, inner, outer, n=16):
    win.add(ellipse(cx, cy, r, r), outer, cells=rays(cx, cy, n), vary=.05, glow=1.15)
    win.add(ellipse(cx, cy, r * .8, r * .8), inner, cells=rays(cx, cy, n // 2, off=.5), vary=.04, glow=1.2)

def face(win, cx, cy, s=1., look=0, mood='calm', beard=None, flesh=FLESH, age=0):
    """Long gothic face: almond eyes, one line from brow to nose, small mouth."""
    P = lambda pts: [(cx + x * s, cy + y * s, *r) for x, y, *r in pts]
    win.add(curve(P([(0, -54), (30, -44), (39, -12), (35, 18), (20, 44), (0, 56), (-20, 44), (-35, 18), (-39, -12), (-30, -44)])), flesh, vary=.02, glow=.98)
    win.shade(curve(P([(20, -30), (37, -10), (33, 20), (12, 52), (22, 14)])), .34, 5)
    win.shade(curve(P([(-20, -30), (-37, -10), (-33, 20), (-14, 50), (-25, 14)])), .2, 5)
    slant = {'calm': 0, 'stern': 5, 'sly': 3, 'kind': -3}[mood]
    for d in (-1, 1):
        ex = d * 17
        win.line(P([(ex - 12, -5 + (slant if d > 0 else -slant) * .0), (ex, -13), (ex + 12, -5)]), 2.3 * s)
        win.line(P([(ex - 11, -5), (ex, 1), (ex + 11, -5)]), 1.5 * s)
        win.fillpaint(ellipse(cx + (ex + look * 4) * s, cy - 6 * s, 4.6 * s, 5.4 * s), .95)
        win.lift(ellipse(cx + (ex + look * 4 + 1.6) * s, cy - 8 * s, 1.4 * s, 1.4 * s))
        win.line(P([(d * 5, -19 + slant), (d * 17, -25), (d * 31, -19 - slant * .4)]), 2.8 * s, taper=True)
        win.line(P([(ex - 9, 7), (ex, 9.5), (ex + 9, 6)]), .9 * s, .5)
    win.line(P([(6, -18), (4, 0), (9, 15), (4, 20), (-5, 18)]), 1.9 * s)
    m = {'calm': [(-11, 31), (0, 29), (11, 31)], 'stern': [(-13, 33), (0, 29), (13, 33)], 'sly': [(-12, 30), (2, 32), (15, 25)], 'kind': [(-13, 28), (0, 32), (13, 28)]}[mood]
    win.line(P(m), 2.2 * s, taper=True)
    win.line(P([(-6, 38), (0, 40), (6, 38)]), 1.1 * s, .6)
    if age:
        for d in (-1, 1):
            win.line(P([(d * 31, -2), (d * 36, 2)]), .9 * s, .6); win.line(P([(d * 30, 3), (d * 34, 8)]), .9 * s, .6)
            win.line(P([(d * 11, 16), (d * 18, 27)]), 1.1 * s, .55)
        win.line(P([(-16, -36), (0, -39), (16, -36)]), .9 * s, .5)
    if beard:
        win.add(curve(P([(-35, 14, 1), (-22, 22), (-14, 24), (0, 22), (14, 24), (22, 22), (35, 14, 1), (31, 48), (14, 78), (0, 92), (-14, 78), (-31, 48)])), beard, split=30, vary=.05)
        win.add(curve(P([(-10, 29), (0, 27), (10, 29), (6, 36), (-6, 36)])), '#B9564A', vary=.01, lead=.5)
        for k in range(-3, 4): win.line(P([(k * 7, 42), (k * 6.4, 58), (k * 4, 76)]), 1.2 * s, .6, taper=True)

def hand(win, x, y, a=0, s=1., flesh=FLESH, flip=1):
    c, si = np.cos(np.radians(a)), np.sin(np.radians(a))
    T = lambda pts: [(x + (p[0] * flip * c - p[1] * si) * s, y + (p[0] * flip * si + p[1] * c) * s, *p[2:]) for p in pts]
    win.add(curve(T([(-14, 20, 1), (-17, 0), (-14, -18), (0, -24), (13, -19), (17, -4), (24, -8), (24, 2), (13, 21, 1)])), flesh, vary=.02, glow=.98)
    for k in (-7, 0, 7): win.line(T([(k, -20), (k * .95, -4)]), 1.3 * s, .75, smooth=False)
    win.line(T([(12, -14), (13, 0)]), 1.3 * s, .7, smooth=False)

def folds(win, lines, w=2., d=.7):
    for l in lines: win.line(l, w, d, taper=True)

def robe(win, main, side, trim, neck=292, wide=1., split=74):
    m = lambda pts: [(240 + (x - 240) * wide, y, *r) for x, y, *r in pts]
    win.add(curve(m([(240, neck, 1), (296, neck + 14), (350, neck + 52), (384, neck + 130), (404, 640, 1), (76, 640, 1), (96, neck + 130), (130, neck + 52), (184, neck + 14)])), side, split=split, vary=.05, inside=win.inner)
    win.add(curve(m([(240, neck, 1), (278, neck + 16), (296, neck + 110), (308, 640, 1), (172, 640, 1), (184, neck + 110), (202, neck + 16)])), main, split=split, vary=.05, inside=win.inner)
    win.add(curve(m([(198, neck + 2), (240, neck + 34), (282, neck + 2), (292, neck + 20), (240, neck + 62), (188, neck + 20)])), trim, split=26, vary=.05, glow=1.1)
    folds(win, [m([(216, neck + 80), (210, 520), (198, 636)]), m([(262, neck + 80), (268, 520), (284, 636)]), m([(240, neck + 90), (240, 636)]),
                m([(150, neck + 70), (132, 520), (120, 636)]), m([(330, neck + 70), (348, 520), (360, 636)]), m([(174, neck + 60), (164, 540), (156, 636)]), m([(306, neck + 60), (316, 540), (324, 636)])])

def briar(win, pts, colours=('#2E6B3A', '#23552F'), width=13, seed=3):
    rng = np.random.default_rng(seed)
    c = curve(pts, False, 24)
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-6
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    w = np.linspace(width, width * .45, len(c))[:, None] / 2
    for k in range(10, len(c) - 6, 17):
        d = 1 if (k // 17) % 2 else -1
        a = c[k] + nrm[k] * d * w[k]
        win.add(np.array([a - t[k] * 7, a + t[k] * 7, a + nrm[k] * d * 17 + t[k] * 9]), '#B9A05A', vary=.03, lead=.4)
    win.add(np.concatenate([c + nrm * w, (c - nrm * w)[::-1]]), list(colours), split=46, vary=.05)

def rose(win, x, y, r, col=('#D21F45', '#B3143A', '#E83A5C')):
    win.add(ellipse(x, y, r, r), list(col), cells=rays(x, y, 5), vary=.05, glow=1.3, lead=.5)
    win.add(ellipse(x, y, r * .62, r * .62), list(col), cells=rays(x, y, 5, off=.5), vary=.07, glow=1.4, lead=.5)
    win.add(ellipse(x, y, r * .26, r * .26), '#F2B33A', glow=1.2)

# ---------------------------------------------------------------- the people

def warden():
    w = base(11, ['#1E4FBF', '#1A44A8', '#2A5FD0'], ['#C61F3B', '#E9A22B'])
    halo(w, 240, 208, 104, ['#F2C04A', '#EFB437'], ['#D8761F', '#E58A28'])
    w.add(curve([(240, 126), (296, 146), (312, 214), (306, 280), (330, 324), (240, 352), (150, 324), (174, 280), (168, 214), (184, 146)]), ['#8E9BB0', '#7C8AA2', '#A3AFC1'], cells=lambda x, y: (np.floor(y / 26).astype(int)) * 30 + np.floor((x + (np.floor(y / 26) % 2) * 15) / 30).astype(int), vary=.05)
    robe(w, ['#F0E3C2', '#E9D9B2'], ['#C61F3B', '#AD1733', '#D93350'], ['#8E9BB0', '#7C8AA2'], 300)
    face(w, 240, 218, 1.08, mood='stern', age=1)
    # tabard sun
    w.add(ellipse(240, 440, 42, 42), ['#F2B33A', '#E99B24'], cells=rays(240, 440, 12), glow=1.15); w.add(ellipse(240, 440, 20, 20), '#F7D77A', glow=1.25)
    # spear and shield
    w.add(np.array([[95, 150], [105, 150], [108, 640], [96, 640]]), ['#8A5A2C', '#9B6833'], split=70)
    w.add(curve([(100, 70, 1), (120, 124), (100, 156, 1), (80, 124)]), ['#C9D3E2', '#AEBBD0'], cells=lambda x, y: (x > 100).astype(int) + 1, glow=1.1)
    w.add(curve([(300, 404, 1), (350, 416), (400, 404, 1), (400, 500), (350, 588, 1), (300, 500)]), ['#1F57C9', '#F0E3C2'], cells=lambda x, y: ((x > 350).astype(int) + (y > 480).astype(int)) % 2 + 1 + 2 * (x > 350) + 4 * (y > 480), glow=1.05)
    w.add(np.concatenate([ellipse(350, 480, 22, 22)]), '#F2B33A', glow=1.2)
    hand(w, 102, 372, 80, .95)
    return w

def glazier():
    w = base(21, ['#127A6B', '#0F6B5E', '#17907C'], ['#E9A22B', '#7A2FA8'], size=54)
    halo(w, 228, 200, 112, ['#FBE08A', '#F7D26A'], ['#F2A51D', '#E98B1B'], 20)
    w.add(curve([(228, 110), (286, 132), (300, 200), (292, 276), (322, 330), (228, 352), (134, 330), (164, 276), (156, 200), (170, 132)]), ['#F6F0DE', '#EDE3CB'], split=52, vary=.03)
    robe(w, ['#F2A51D', '#E8951A', '#F6B63C'], ['#7A2FA8', '#6A2596', '#8C40BA'], ['#F6E3A6', '#F2D57E'], 296)
    face(w, 228, 206, 1.08, look=1, mood='calm', age=1)
    # the clear roundel, held up to look through
    w.add(curve([(352, 640, 1), (404, 640, 1), (398, 470), (374, 396), (338, 380), (322, 420), (346, 500)]), ['#7A2FA8', '#8C40BA'], split=70, inside=w.inner)
    w.add(ellipse(350, 262, 62, 62), ['#B9ECF5', '#D8F6FA', '#9ADDEB'], cells=rays(350, 262, 8, (26,)), vary=.03, glow=1.3)
    w.add(ellipse(350, 262, 24, 24), '#FFFFFF', glow=1.4)
    for k in range(8):
        a = k / 8 * 2 * np.pi + .39
        w.line([(350 + np.cos(a) * 32, 262 + np.sin(a) * 32), (350 + np.cos(a) * 52, 262 + np.sin(a) * 52)], 1.2, .35, smooth=False)
    hand(w, 344, 344, 6, 1.12)
    # tools in the belt
    w.add(np.array([[170, 470], [312, 470], [314, 494], [168, 494]]), ['#8A4B20', '#7A3F19'], split=36)
    for x, c in ((196, '#C9D3E2'), (226, '#D21F45'), (256, '#C9D3E2')): w.add(np.array([[x, 484], [x + 14, 484], [x + 11, 548], [x + 3, 548]]), c, glow=1.1)
    return w

def apprentice():
    w = base(31, ['#C22A2F', '#A81F2B', '#D43A35'], ['#18966A', '#F0D9A0'], size=60)
    halo(w, 246, 214, 100, ['#BFE6C8', '#A6DAB6'], ['#18966A', '#22A878'], 14)
    w.add(curve([(246, 122), (296, 138), (318, 196), (306, 262), (246, 284), (186, 262), (174, 196), (196, 138)]), ['#6F3A17', '#5C2F12'], split=40)
    curls = [(300, 258), (192, 258), (314, 224), (178, 224), (314, 188), (178, 188), (298, 156), (194, 156), (272, 136), (220, 136), (246, 128)]
    for i, (x, y) in enumerate(curls): w.add(ellipse(x, y, 24, 22, i * 30), ['#8A4B20', '#A35C28', '#7A4019'], vary=.06, lead=.8)
    robe(w, ['#F0E3C2', '#E6D5AC'], ['#18966A', '#128058', '#22A878'], ['#F2B33A', '#E8A028'], 304)
    face(w, 246, 222, 1.0, look=-1, mood='kind', flesh='#C98F62')
    for x in (222, 230, 262, 270): w.fillpaint(ellipse(x, 234 + (x % 4), 1.4, 1.4), .7)
    # a lantern held low, and a ladder of glass samples on the shoulder strap
    w.add(np.array([[188, 326], [208, 318], [322, 560], [302, 572]]), ['#8A4B20', '#7A3F19'], split=40)
    for k, c in enumerate(('#2A5BD7', '#F2A51D', '#D21F45', '#8C40BA')):
        x, y = 214 + k * 25, 366 + k * 52
        w.add(np.array([[x - 11, y], [x + 7, y - 9], [x + 16, y + 9], [x - 2, y + 18]]), c, glow=1.2)
    w.add(curve([(88, 440, 1), (120, 420), (152, 440, 1)], False).tolist() + [[148, 446], [120, 430], [92, 446]], '#6F3A17', lead=.6)
    w.add(np.array([[92, 452], [148, 452], [156, 470], [84, 470]]), '#C9A24A')
    w.add(np.array([[90, 470], [150, 470], [144, 556], [96, 556]]), ['#F9D56A', '#F2A51D'], cells=rays(120, 520, 7), glow=1.35)
    w.add(curve([(120, 484, 1), (131, 512), (120, 536), (109, 512)]), '#FFF6D8', glow=1.45)
    w.add(np.array([[86, 556], [154, 556], [160, 574], [80, 574]]), '#C9A24A')
    hand(w, 120, 414, 176, 1.0, '#C98F62')
    return w

def thorn():
    w = base(41, ['#5E1026', '#74142E', '#4A0C1E'], ['#3A2A4A', '#8E1836'], size=52)
    briar(w, [(58, 640), (92, 520), (54, 420), (96, 320), (82, 220), (140, 140), (212, 96)], seed=4)
    briar(w, [(424, 640), (388, 540), (428, 430), (384, 330), (402, 230), (344, 146), (276, 92)], seed=5)
    w.add(curve([(240, 116, 1), (296, 152), (322, 226), (330, 312), (352, 360), (240, 380), (128, 360), (150, 312), (158, 226), (184, 152)]), ['#40305C', '#352650', '#4C3A6C'], split=54, vary=.05)
    robe(w, ['#40305C', '#352650'], ['#2C2044', '#372955', '#251A3A'], ['#B3143A', '#8E1836'], 316)
    w.add(curve([(240, 146), (280, 172), (292, 226), (278, 288), (240, 314), (202, 288), (188, 226), (200, 172)]), '#150F1F', glow=.8)
    face(w, 240, 236, .86, mood='sly', flesh='#C99A7A')
    w.shade(curve([(186, 160), (294, 160), (292, 226), (240, 210), (188, 226)]), .72, 9)
    rose(w, 240, 400, 36)
    # the hand offers a rose and hides a thorn
    w.add(np.array([[322, 470], [330, 468], [318, 330], [312, 330]]), '#2E6B3A', lead=.6)
    rose(w, 315, 308, 34)
    hand(w, 322, 440, -8, 1.02, '#C99A7A', -1)
    hand(w, 158, 520, 70, .95, '#C99A7A')
    w.add(np.array([[176, 512], [182, 524], [262, 566]]), ['#DDE6F2'], glow=1.3)
    return w

def breaker():
    w = base(51, ['#E07A1C', '#C9601A', '#F09A2E'], ['#241A30', '#8E1836'], sky=rays(240, 214, 22, (150, 250, 360)))
    w.add(curve([(240, 128), (288, 144), (304, 196), (298, 262), (182, 262), (176, 196), (192, 144)]), ['#241A30', '#2F2340'], split=44)
    robe(w, ['#7A1530', '#8E1836', '#67102A'], ['#3B3F52', '#4A4F66', '#313446'], ['#A9B4C8', '#8E9BB0'], 296, 1.1)
    face(w, 240, 214, 1.1, mood='stern', beard=['#241A30', '#33264A'], flesh='#C48A62')
    # iron half-mask
    w.add(curve([(198, 176, 1), (240, 168), (282, 176, 1), (280, 214), (262, 226), (246, 208), (240, 206), (234, 208), (218, 226), (200, 214)]), ['#8E9BB0', '#A9B4C8'], cells=lambda x, y: (x > 240).astype(int) + 1, glow=1.05)
    for x in (219, 261):
        w.fillpaint(curve([(x - 12, 208), (x, 200), (x + 12, 208), (x, 215)]), .97)
        w.lift(ellipse(x + 1, 207, 2.4, 2.4))
    for x, y in ((206, 184), (240, 178), (274, 184)): w.fillpaint(ellipse(x, y, 2.2, 2.2), .8)
    # the hammer
    w.add(np.array([[352, 640], [336, 640], [350, 210], [364, 210]]), ['#8A5A2C', '#9B6833', '#7A4C22'], split=64)
    w.add(np.array([[300, 128], [408, 116], [418, 206], [310, 218]]), ['#6E7C96', '#8E9BB0', '#5C6982'], cells=lambda x, y: (x > 340).astype(int) + (x > 378).astype(int) + 1, glow=1.05)
    w.add(np.array([[288, 122], [304, 121], [313, 224], [297, 226]]), '#C9D3E2', glow=1.15)
    w.add(np.array([[404, 109], [420, 108], [429, 213], [413, 214]]), '#C9D3E2', glow=1.15)
    hand(w, 350, 300, 4, 1.18, '#C48A62', -1); hand(w, 344, 420, 4, 1.18, '#C48A62', -1)
    for x in (150, 186, 222): w.add(ellipse(x, 476 + (x - 150) * .3, 13, 13), '#F2B33A', glow=1.1)
    return w

def forger():
    w = base(61, ['#7A8C1E', '#66781A', '#90A32A'], ['#7A2FA8', '#E9A22B'], size=54)
    halo(w, 252, 200, 112, ['#E7D98A', '#D6C46A'], ['#A98A1E', '#94761A'], 20)
    w.add(curve([(252, 110), (310, 132), (324, 200), (316, 276), (346, 330), (252, 352), (158, 330), (188, 276), (180, 200), (194, 132)]), ['#3A2A4A', '#4A375E'], split=52, vary=.04)
    robe(w, ['#B8860F', '#C99A1C', '#A6760A'], ['#5A2A7A', '#4A2068', '#6B348E'], ['#D6C46A', '#C2AE52'], 296)
    face(w, 252, 206, 1.08, look=-1, mood='sly', flesh='#CDA074')
    # the counterfeit roundel: same pose as the Glazier, wrong colour, and cracked
    w.add(curve([(128, 640, 1), (76, 640, 1), (82, 470), (106, 396), (142, 380), (158, 420), (134, 500)]), ['#5A2A7A', '#6B348E'], split=70, inside=w.inner)
    w.add(ellipse(130, 262, 62, 62), ['#8FD07A', '#A8DC8E', '#74BC62'], cells=rays(130, 262, 8, (26,)), vary=.03, glow=1.15)
    w.add(ellipse(130, 262, 24, 24), '#D9F2B0', glow=1.25)
    w.line([(96, 216), (112, 238), (108, 252), (134, 264), (142, 286), (164, 304)], 2.4, .95, smooth=False)
    w.line([(134, 264), (156, 250), (178, 246)], 1.8, .9, smooth=False)
    hand(w, 136, 344, -6, 1.12, '#CDA074', -1)
    w.add(curve([(230, 470, 1), (300, 462), (340, 486, 1), (330, 520), (262, 520), (232, 506)]), ['#F0E3C2'], glow=1.05)
    for k in range(4): w.line([(244, 482 + k * 9), (282, 478 + k * 9), (322, 486 + k * 8)], 1.1, .6)
    return w

def shroud():
    w = base(71, ['#26425E', '#1F3650', '#31526F'], ['#5C6B80', '#26304A'], sky=lambda x, y: (np.floor((y + 16 * np.sin(x / 42)) / 40).astype(int) + 5) * 50 + np.floor((x + 40 * (np.floor(y / 40) % 2)) / 84).astype(int))
    w.add(ellipse(300, 150, 66, 66), ['#D8E4EE', '#C3D3E2'], cells=rays(300, 150, 7, (30,)), glow=1.25)
    veil = curve([(240, 112), (292, 134), (318, 204), (326, 300), (374, 372), (410, 640, 1), (70, 640, 1), (106, 372), (154, 300), (162, 204), (188, 134)])
    w.add(veil, ['#93A6BC', '#7D92AB', '#A9BACC', '#6B809A'], cells=lambda x, y: (np.floor((x - 240) / (12 + y * .075) + 20).astype(int)) * 40 + np.floor((y + 30 * (np.floor((x - 240) / (12 + y * .075)) % 2)) / 150).astype(int), vary=.05, inside=w.inner, glow=.95)
    # only the hollow of a face behind the cloth
    w.shade(ellipse(240, 220, 38, 54), .3, 12)
    for x in (222, 258): w.shade(ellipse(x, 208, 13, 9), .8, 4)
    w.shade(ellipse(240, 262, 14, 5), .55, 4)
    w.line([(196, 170), (216, 156), (240, 152), (264, 156), (284, 170)], 2.6, .6, taper=True)
    folds(w, [[(200, 200), (186, 380), (150, 630)], [(280, 200), (296, 380), (334, 630)], [(230, 290), (222, 460), (204, 632)], [(252, 290), (262, 460), (282, 632)], [(170, 300), (140, 440), (104, 630)], [(312, 300), (344, 440), (380, 630)]], 2.4, .55)
    w.add(curve([(210, 128, 1), (240, 112), (270, 128, 1), (284, 144), (240, 130), (196, 144)]), ['#3A2A4A', '#4A375E'], split=18)
    hand(w, 214, 430, 40, 1.0, '#B9C6D4'); hand(w, 268, 430, -40, 1.0, '#B9C6D4', -1)
    w.add(curve([(241, 384, 1), (254, 420), (241, 452), (228, 420)]), '#5BD0E6', glow=1.4)
    return w

def splinter():
    rng = np.random.default_rng(5)
    s = np.stack([rng.uniform(20, 460, 34), rng.uniform(20, 640, 34)], 1)
    w = base(81, ['#1B2E6B', '#152453', '#26408C', '#0F1A3E'], ['#5E1026', '#1B2E6B'], sky=lambda x, y: cKDTree(s).query(np.stack([x, y * .8 + x * .3], 1))[1] + 1)
    w.add(np.array([[336, 96], [372, 180], [352, 262], [318, 176]]), ['#D21F45', '#F2A51D'], cells=lambda x, y: (y > 180).astype(int) + 1, glow=1.25)
    # hooded and turned away from the rest
    w.add(curve([(226, 122, 1), (282, 150), (304, 214), (296, 286), (344, 356), (230, 384), (116, 350), (140, 292), (142, 214), (170, 152)]), ['#A8752A', '#8E5F1F', '#BC8836'], split=52)
    robe(w, ['#6F4A1C', '#83581F'], ['#8E5F1F', '#A8752A', '#744C17'], ['#1B2E6B', '#26408C'], 320)
    w.add(curve([(196, 156), (240, 158), (262, 200), (252, 276), (210, 308), (170, 280), (164, 206)]), '#1A1210', glow=.8)
    w.add(curve([(178, 196), (212, 172), (244, 190), (250, 232), (238, 280), (206, 300), (186, 286), (184, 268), (178, 258), (180, 250), (164, 243, 1), (175, 222)]), '#C08A5E', vary=.02, glow=.95)
    w.shade(curve([(214, 176), (250, 190), (252, 260), (222, 292)]), .55, 8)
    w.shade(curve([(170, 180), (250, 178), (246, 206), (176, 212)]), .6, 7)
    w.line([(178, 218), (194, 210), (212, 217)], 2.4); w.line([(182, 222), (196, 227), (210, 221)], 1.4)
    w.fillpaint(ellipse(191, 218, 4.4, 5), .95)
    w.line([(176, 204), (194, 196), (216, 204)], 3, taper=True); w.line([(180, 264), (192, 262), (203, 266)], 2.2, taper=True); w.line([(166, 243), (172, 247), (179, 245)], 1.6, .8)
    w.line([(222, 210), (214, 232), (220, 252)], 1.6, .75)
    # a shard of a broken window, kept as a knife
    w.add(np.array([[322, 292], [346, 372], [330, 432], [300, 420], [304, 352]]), ['#8FE0F0', '#D8F6FA', '#5BC0DA'], cells=lambda x, y: (x * .4 + y > 498).astype(int) + (x > 322).astype(int) * 2 + 1, glow=1.35)
    hand(w, 316, 448, -4, 1.12, '#C08A5E', -1)
    for a, b in (((60, 420), (170, 470)), ((400, 330), (360, 520)), ((120, 90), (190, 40))): w.line([a, ((a[0] + b[0]) / 2 + 12, (a[1] + b[1]) / 2 - 10), b], 2.2, .9, smooth=False)
    return w

# ------------------------------------------------------------- and one thing

def lantern():
    """A horn lantern on its hook, held up in the dark by a gloved hand."""
    w = base(91, ['#26205E', '#1E1A4C', '#322A74'], ['#5A2A7A', '#E9A22B'], size=52)
    cx, cy = 240, 346
    # the light it throws: warm close in, thinning out towards the edge of the window
    w.add(ellipse(cx, cy, 190, 206), ['#7C3B1C', '#8E4A1E', '#6A3020'], cells=rays(cx, cy, 24, (150,)), vary=.06, glow=1.05, inside=w.inner)
    w.add(ellipse(cx, cy, 148, 162), ['#D9791C', '#E58F25', '#C96A18'], cells=rays(cx, cy, 24, off=.5), vary=.06, glow=1.15, inside=w.inner)
    w.add(ellipse(cx, cy, 108, 122), ['#F4BE46', '#F0AE33'], cells=rays(cx, cy, 24), vary=.05, glow=1.2, inside=w.inner)
    iron, pale = ['#59616F', '#48505E', '#6B7484'], ['#8C97AA', '#7A869A']
    # sleeve, hand and ring
    w.add(curve([(300, 44, 1), (404, 150, 1), (420, 250, 1), (330, 176), (268, 128, 1)]), ['#8E1B34', '#A8233F', '#741329'], split=34, vary=.05, inside=w.inner)
    w.add(curve([(280, 112, 1), (306, 100), (330, 150), (300, 172, 1)]), ['#F0E3C2', '#DCCB9F'], split=20, glow=1.05, inside=w.inner)
    ring = ellipse(cx, 176, 40, 44); w.add(np.concatenate([ring, ellipse(cx, 176, 27, 31)[::-1]]), pale, cells=rays(cx, 176, 10), vary=.05)
    hand(w, 256, 142, -58, 1.12)
    # cap, with the smoke holes a real one needs
    w.add(np.array([[cx - 16, 212], [cx + 16, 212], [cx + 24, 232], [cx - 24, 232]]), pale, vary=.03)
    w.add(curve([(cx - 24, 232, 1), (cx + 24, 232, 1), (cx + 50, 258), (cx + 86, 282, 1), (cx - 86, 282, 1), (cx - 50, 258)]), iron, cells=lambda x, y: (np.floor((x - cx + 86) / 29)).astype(int) + 1, vary=.05)
    for k in (-44, -15, 15, 44): w.add(ellipse(cx + k, 266, 5.5, 7), '#FFD873', glow=1.4, lead=.5)
    w.add(np.array([[cx - 92, 282], [cx + 92, 282], [cx + 92, 296], [cx - 92, 296]]), pale, split=30, vary=.04)
    # horn panes and the candle behind them
    w.add(np.array([[cx - 78, 296], [cx + 78, 296], [cx + 78, 442], [cx - 78, 442]]), ['#F6C24A', '#F3B536', '#F9CE63'], cells=lambda x, y: (np.floor((x - cx + 78) / 52)).astype(int) * 4 + (y > 372).astype(int) + 1, vary=.05, glow=1.12)
    w.add(np.array([[cx - 13, 396], [cx + 13, 396], [cx + 14, 442], [cx - 14, 442]]), '#F7EFDA', glow=1.15)
    w.add(curve([(cx, 314, 1), (cx + 17, 356), (cx + 13, 384), (cx, 394), (cx - 13, 384), (cx - 17, 356)]), '#EE5A14', glow=1.1)
    w.add(curve([(cx, 340, 1), (cx + 8, 368), (cx, 386), (cx - 8, 368)]), '#FFF0B8', glow=1.4, lead=.4)
    for x in (cx - 82, cx - 27, cx + 27, cx + 82): w.add(np.array([[x - 4.5, 296], [x + 4.5, 296], [x + 4.5, 442], [x - 4.5, 442]]), iron, split=60, vary=.04)
    w.add(np.array([[cx - 92, 442], [cx + 92, 442], [cx + 100, 462], [cx - 100, 462]]), pale, split=30, vary=.04)
    w.add(np.array([[cx - 80, 462], [cx + 80, 462], [cx + 70, 478], [cx - 70, 478]]), iron, split=34, vary=.04)
    # what the light falls on
    w.add(curve([(34, 640, 1), (34, 560, 1), (130, 540), (240, 534), (350, 540), (446, 560, 1), (446, 640, 1)]), ['#8A6A3A', '#A17C42', '#6E5230'], cells=lambda x, y: (np.floor(y / 34)).astype(int) * 30 + np.floor((x + (np.floor(y / 34) % 2) * 36) / 72).astype(int), vary=.07, glow=1.0, inside=w.inner)
    return w

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    todo = sys.argv[1:] or ['warden', 'glazier', 'apprentice', 'thorn', 'breaker', 'forger', 'shroud', 'splinter', 'lantern']
    for name in todo:
        save(f'{OUT}/{name}.webp', globals()[name]().render(), 86)
        print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
