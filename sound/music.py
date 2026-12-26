"""The score for Thornglass. Everything here is written for the game, in and around D."""
import sys, os
import numpy as np
from synth import *
import synth
from players import * # real instruments; leave this line out to hear the made-up ones

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sound'); PAD = .5
R = np.random.default_rng(8)
human = lambda s=.008: R.normal(0, s)

def vespers():
    """Waiting: a lute turning over by candlelight, and a whistle that joins it."""
    b = 60 / 72; x = Mix(16 * 4 * b)
    chords = ['D3 A3 D4 E4 F4 A4', 'D3 A3 C4 E4 F4 A4', 'F2 C3 A3 C4 G4 A4', 'C3 G3 C4 D4 E4 G4', 'G2 D3 Bb3 D4 F4 A4', 'D3 A3 D4 F4 A4 D5', 'Bb2 F3 Bb3 D4 E4 A4', 'A2 E3 A3 D4 E4 G4',
              'D3 A3 D4 E4 F4 A4', 'A2 E3 C4 E4 G4 B4', 'F2 C3 A3 C4 E4 A4', 'C3 G3 C4 E4 G4 D5', 'Bb2 F3 A3 D4 F4 A4', 'G2 D3 Bb3 D4 G4 A4', 'A2 E3 A3 C#4 E4 G4', 'D3 A3 D4 E4 F4 A4']
    pats = [(0, 2, 3, 5, 4, 3, 2, 3), (0, 1, 3, 4, 5, 4, 3, 2), (0, 2, 4, 3, 5, 3, 4, 2), (0, 3, 2, 4, 5, 4, 2, 3)]
    for i, c in enumerate(chords):
        n = [m(k) for k in c.split()]; at = i * 4 * b
        for k, j in enumerate(pats[(i * 3 + i // 4) % 4]):
            if k == 7 and i % 4 == 3: continue
            x.add(pluck(n[j], 3.4, .62 + .3 * (k in (0, 4)) + R.uniform(-.07, .07), .42), at + k * b / 2 + human(.011), .34, -.25 + .08 * j, .34)
        x.add(organ(n[0] - 0, 4 * b, (.7, .1, 0, 0, 0), .4, .9), at, .085, 0, .5)
        for q in n[1:4]: x.add(organ(q, 4 * b, (.5, .06, 0, .03, 0), .6, .9), at, .034, .15, .7)
    tune = [(33, 'A4', 3), (36, 'D5', 1.5), (37.5, 'C5', .5), (38, 'B4', 1), (39, 'G4', 1), (40, 'A4', 2.5), (42.5, 'G4', .5), (43, 'F4', 1), (44, 'E4', 2), (46, 'G4', 1), (47, 'E4', 1),
            (48, 'F4', 1.5), (49.5, 'G4', .5), (50, 'A4', 2), (52, 'Bb4', 1.5), (53.5, 'A4', .5), (54, 'G4', 2), (56, 'E4', 1.5), (57.5, 'F4', .5), (58, 'G4', 1), (59, 'E4', 1), (60, 'D4', 3.4)]
    for at, n, d in tune: x.add(flute(m(n) + 12, d * b * .94, .8), at * b + human(.012), .10, .3, .75)
    for at, f in ((0, 'D4'), (32, 'A3')): x.add(bell(hz(m(f)), 9, .7, .4), at * b, .16, -.5, 1.)
    return x, .062

def shutters():
    """Looking at your card: hushed, close, a little afraid."""
    b = 1.; x = Mix(40.)
    for i, (lo, up) in enumerate([('D3 A3', 'E4'), ('D3 A3', 'F4'), ('C3 G3', 'E4'), ('D3 A3', 'D4'), ('Bb2 F3', 'E4'), ('Bb2 G3', 'D4'), ('A2 E3', 'D4'), ('A2 E3', 'C#4')]):
        for n in lo.split(): x.add(choir(m(n), 5, 'oo', 6, 1.6, 2.), i * 5, .16, 0, .6)
        x.add(choir(m(up), 4.4, 'oo', 5, 1.8, 2.), i * 5 + .4, .10, 0, .8)
    for at, n, d in [(1, 'A5', 3), (4.6, 'G5', 2), (7, 'E5', 3.4), (11.6, 'F5', 2.6), (14.8, 'D5', 4), (21, 'A5', 2.4), (24, 'Bb5', 2.6), (27.4, 'G5', 3), (31.4, 'E5', 2.6), (34.8, 'C#5', 4)]: x.add(glass(m(n), d, .7, 1.8), at, .075, R.uniform(-.6, .6), .9)
    for i in range(20): x.add(drum(47, 1., .5, .05, 1.2), i * 2 + human(), .30, 0, .25); x.add(drum(47, .8, .33, .03, 1.1), i * 2 + .34 + human(), .26, 0, .25)
    return x, .05

def council():
    """Talking it over: low and steady, and it keeps out of the way of voices."""
    e = 60 / 66 / 3; bar = 12 * e; x = Mix(12 * bar)
    for i in range(12):
        at = i * bar; hv = .55 + .2 * (i % 4 == 3)
        for k, v, f in ((0, .85, 58), (3, .28, 150), (5, .22, 160), (6, .6, 60), (9, .3, 150), (10, .18, 165), (11, .24, 155)):
            if i % 4 == 2 and k in (5, 10): continue
            x.add(drum(f, .9, v * R.uniform(.88, 1.08) * hv * 1.5, .25 if f > 100 else .1, .8), at + k * e + human(.006), .36, .15 if f > 100 else 0, .3)
        root = ['D3', 'D3', 'C3', 'D3', 'F3', 'G3', 'A3', 'D3', 'D3', 'C3', 'Bb2', 'A2'][i]; r = m(root)
        x.add(strings(r - 12, bar * .96, .5, .5, 4, .12), at, .10, 0, .35); x.add(strings(r - 5, bar * .96, .7, .5, 3, .1), at, .045, .2, .5)
        riff = [((0, 0), (2, 7), (3, 10), (5, 12), (6, 15), (8, 14), (9, 12), (11, 7)), ((0, 0), (3, 7), (5, 10), (6, 12), (9, 10), (11, 7)), ((0, 0), (2, 7), (3, 12), (6, 14), (7, 12), (9, 7)), ((0, 0), (3, 12), (5, 10), (6, 7), (8, 5), (9, 7))][[0, 1, 1, 2, 0, 1, 3, 2, 0, 1, 1, 3][i]]
        for k, iv in riff:
            q = r + iv; q += {'C3': 1 if iv == 15 else 0, 'F3': 1 if iv == 15 else 0, 'G3': 0, 'A3': 0, 'Bb2': 1 if iv == 15 else 0, 'A2': 0}.get(root, 0)
            if iv == 10 and root in ('F3', 'Bb2'): q += 1
            x.add(pluck(q, 1.8, .7 + .2 * (k in (0, 6)), .3), at + k * e + human(.008), .27, -.3, .3)
    return x, .046

def ballot():
    """The vote: a clock, a pulse, and everyone watching everyone."""
    b = .6; x = Mix(64 * b); base = [62, 62, 63, 62, 65, 62, 63, 60]
    for i in range(16):
        at = i * 4 * b; k = i / 15; lift = [0, 0, 0, 0, 1, 1, 0, 0, 3, 3, 1, 1, 0, 0, -1, -1][i]
        for j in range(8):
            n = base[j] + (lift if j % 4 == 0 else 0); x.add(pluck(n, .5, .55 + .35 * (j % 4 == 0) + .15 * k, .55, True), at + j * b / 2 + human(.004), .22 + .07 * k, -.35 + .7 * (j % 2), .22)
        for j in range(4): x.add(tick(1500 if j % 2 else 1150, .7 - .3 * (j % 2)), at + j * b, .16, .25, .5)
        x.add(drum(49, 1.1, .8, .12, 1.), at, .42 + .1 * k, 0, .3); x.add(drum(49, .9, .5, .08, 1.), at + b * .55, .34 + .1 * k, 0, .3)
        if i >= 8: x.add(drum(49, 1., .6, .12, 1.), at + 2 * b, .4, 0, .3)
        root = ['D2', 'D2', 'D2', 'D2', 'Eb2', 'Eb2', 'D2', 'D2', 'F2', 'F2', 'Eb2', 'Eb2', 'D2', 'D2', 'C#2', 'C#2'][i]
        x.add(strings(m(root), 4 * b * .97, .25, .3, 5, .22 + .2 * k), at, .13 + .06 * k, 0, .3)
        if i % 2 == 0 and i >= 4: x.add(strings(m(root) + [24, 27, 22, 26, 25, 23][(i - 4) // 2] - (0 if i < 12 else 0), 8 * b * .95, 1.6, .6, 5, .25, 9), at, .035 + .04 * k, .3, .6)
    for at, n, d in ((32, 'A3', 3), (35, 'Bb3', 1), (36, 'A3', 2), (38, 'F3', 2), (40, 'G3', 3), (43, 'Bb3', 1), (44, 'G3', 4), (48, 'A3', 1.5), (49.5, 'Bb3', .5), (50, 'D4', 2), (52, 'C#4', 1), (53, 'Bb3', 1), (54, 'A3', 2), (56, 'E3', 3), (59, 'G3', 1), (60, 'C#3', 3.6)): x.add(strings(m(n), d * b * .98, .09, .3, 4, .45), at * b + human(.01), .15, -.25, .45) # one cello, asking
    for at in (0, 32): x.add(bell(hz(m('D4')), 7, .8, .7), at * b, .20, -.3, .8)
    return x, .058

def watch():
    """On guard, choosing: wind outside, breath held."""
    x = Mix(48.); n = 48 * SR; t = np.arange(n) / SR
    for f, g in ((hz(26), .5), (hz(38), .5), (hz(38) * 1.0035, .35), (hz(45), .16)): f = round(f * 48) / 48; x.add(np.sin(2 * np.pi * f * t) * (1 + .25 * np.sin(2 * np.pi * t * round(rng.uniform(3, 9)) / 48)), 0, .16 * g, 0, .1)
    w = gusty(54., 160, 800); w = w[:n] * np.clip(t / 6, 0, 1) + np.concatenate([w[n:n + 6 * SR], np.zeros(n - 6 * SR)]) * np.clip(1 - t / 6, 0, 1); x.add(w, 0, .075, 0, .4)
    for at, a, c in ((3, 'A4', 'Bb4'), (13, 'E5', 'F5'), (23, 'G4', 'Ab4'), (34, 'D5', 'Eb5')): x.add(glass(m(a), 5, 1.4, 2.4), at, .12, -.4, .9); x.add(glass(m(c), 3.6, 1.6, 2.4), at + 2.4, .10, .4, .9)
    for i in range(20): x.add(drum(44, 1., .5, .02, 1.3), i * 2.4 + human(), .40, 0, .2); x.add(drum(44, .8, .3, .02, 1.2), i * 2.4 + .36 + human(), .36, 0, .2)
    for at, f in ((8, 'A3'), (32, 'G3')): x.add(bell(hz(m(f)), 9, .5, .2), at, .13, .6, 1.4)
    for at, n_, d in ((0, 'D3', 10), (12, 'C3', 10), (24, 'Bb2', 10), (36, 'A2', 10)): x.add(choir(m(n_), d, 'oo', 5, 3., 3.), at, .14, 0, .8); x.add(choir(m(n_) + 7, d, 'oo', 5, 3.4, 3.), at, .07, .2, .9)
    return x, .05

def lastblow():
    """The Breaker's one swing: war drums and a grinding bass."""
    b = 60 / 112; x = Mix(64 * b)
    for i in range(16):
        at = i * 4 * b; hard = i % 4 == 3
        for k, v, f in ((0, 1., 50), (.75, .5, 52), (1.5, .75, 50), (2, .9, 54), (2.75, .45, 52), (3.25, .6, 54), (3.5, .7, 56)): x.add(drum(f, 1.2, v, .35, .9), at + k * b + human(.005), .46, -.15 + .3 * (k % 1 > 0), .28)
        for k in np.arange(0, 4, .5): x.add(drum(170, .4, .4 + .25 * (k % 1 == 0), .5, .5), at + k * b + human(.004), .15, .4, .3)
        if hard:
            for k in range(6): x.add(drum(88 + 8 * k, .6, .5 + .08 * k, .4, .7), at + (2.5 + k * .25) * b, .34, -.4 + .15 * k, .3)
        root = [38, 38, 36, 36, 41, 41, 39, 37][i // 2]
        for j, iv in enumerate((0, 0, 3, 0, 1, 0, -2, 0)): x.add(strings(root + iv, b * .4, .015, .08, 5, .75), at + j * b / 2 + human(.004), .26, .1, .25)
        if i % 2 == 0:
            for iv in ((24, 27, 31) if i % 4 == 0 else (24, 25, 31)): x.add(choir(root + iv, 1.5 * b, 'ah', 7, .06, .7, .08), at, .16, 0, .6)
        if i >= 8: x.add(strings(root + 36 + (i - 8) // 2, 4 * b, .3, .2, 6, .5, 13), at, .055, -.2, .5)
    return x, .075

# ------------------------------------------------------------- the four endings

def dawn():
    x = Mix(22., 5.); 
    x.add(organ(m('D2'), 3.6, (1., .3, .05, .1, 0), 1.2, .6), 0, .16, 0, .5)
    for n, a in (('D3', 0), ('A3', .6), ('E4', 1.4), ('F#4', 2.4), ('A4', 3.0)): x.add(choir(m(n), 4.2 - a, 'oo', 7, 1.4, .8), a, .12, 0, .8)
    for i, n in enumerate(('D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5')): x.add(glass(m(n), .5, .1, 1.5), 2.35 + i * .185, .05 + .006 * i, -.6 + .15 * i, .9)
    for at, bass, ch, d in ((4., 'D2', 'D3 A3 D4 F#4 A4', 2.5), (6.5, 'G2', 'D3 B3 D4 G4 B4', 2.), (8.5, 'E2', 'E3 B3 D4 G4 B4', 1.5), (10., 'A2', 'E3 A3 D4 E4 A4', 1.2), (11.2, 'A2', 'E3 A3 C#4 E4 A4', 1.3), (12.5, 'D2', 'D3 A3 D4 F#4 A4 D5', 6.5)):
        x.add(organ(m(bass), d, (1., .6, .2, .35, .1), .05, .5 if d < 4 else 2.4), at, .21, 0, .5)
        for n in ch.split(): x.add(organ(m(n), d, (.8, .55, .2, .32, .16), .04, .4 if d < 4 else 2.4), at, .075, 0, .6); x.add(choir(m(n) + (12 if m(n) < 57 else 0), d, 'ah', 7, .25, .6 if d < 4 else 2.6), at, .105, 0, .8)
    for at, n, d in ((4., 'F#5', 1.5), (5.5, 'A5', 1.), (6.5, 'B5', 1.4), (7.9, 'A5', .6), (8.5, 'G5', 1.), (9.5, 'F#5', .5), (10., 'E5', 1.2), (11.2, 'C#5', .7), (11.9, 'E5', .6), (12.5, 'D5', 4.5)): x.add(strings(m(n), d, .12, .3, 7, .45), at, .10, .1, .7)
    for k, n in enumerate((74, 69, 66, 62, 71, 69, 67, 62, 74, 71, 69, 64, 74, 69, 66, 62, 62)): x.add(bell(hz(n), 6, .8, 1.), 4 + k * .53 + human(.015), .16, -.5 + (k % 4) * .33, .8)
    x.add(drum(50, 2., 1., .2, 1.4), 4., .6, 0, .6); x.add(drum(50, 2., 1., .2, 1.4), 12.5, .6, 0, .6)
    return x, .105

def hammer(hit):
    x = Mix(20., 5.)
    for n, a in (('D3', 0), ('F3', .3), ('A3', .6), ('E4', 1.)): x.add(choir(m(n), hit - .5 - a, 'oo', 6, .9, .25), a, .13, 0, .7)
    for k, n in enumerate(('D4', 'F4', 'A4', 'E5')): x.add(pluck(m(n), 2., .6, .5), .3 + k * .42, .20, -.2 + .15 * k, .5)
    x.add(strings(m('D2'), hit - 1.1, 1.2, .05, 6, .3, 11), 1., .15, 0, .3); x.add(strings(m('Eb5'), hit - 1.7, 1.4, .05, 5, .3, 13), 1.6, .05, 0, .5)
    x.add(np.sin(2 * np.pi * 36 * T(3.) * (1 - .12 * T(3.) / 3)) * np.exp(-T(3.) / 1.1), hit, .5, 0, .2)
    x.add(glass(m('D6'), 1.7, .5, 1.6), hit + .25, .035, .3, 1.)
    s = hit + 2.
    for n in ('D1', 'D2', 'A2'): x.add(strings(m(n) if n != 'D1' else 26, 2.6, .05, 1.2, 6, .5), s, .22, 0, .4)
    x.add(drum(42, 2.4, 1., .3, 1.6), s, .8, 0, .6)
    for at, ch in ((s, 'D3 F3 A3 E4'), (7.4, 'Bb2 F3 Bb3 D4 E4'), (9.8, 'A2 E3 A3 C4 Eb4'), (12.2, 'D3 A3 D4 F4 A4')):
        d = 2.5 if at < 12 else 5.
        for n in ch.split(): x.add(choir(m(n), d, 'ah' if at > 7 else 'oh', 7, .3, .8 if at < 12 else 2.6), at, .13, 0, .8)
        x.add(strings(m(ch.split()[0]) - 12, d, .1, .8, 6, .4), at, .24, 0, .4); x.add(drum(46, 2., .9, .2, 1.4), at, .7, 0, .5)
    x.add(bell(hz(m('D3')), 9, 1., .5), 7.4, .3, 0, .8); x.add(bell(hz(m('D3')), 9, .8, .4), 12.2, .26, 0, .9)
    return x, .098

def briars(hits, grow):
    x = Mix(21., 5.); x.add(gusty(8., 170, 700), 0, .045, 0, .4)
    x.add(strings(26 + 12, 4.4, 1., .5, 5, .2), 0, .13, 0, .3); x.add(strings(39, 3., 1.5, .4, 4, .2), 1.2, .06, 0, .4)
    for k, h in enumerate(hits): x.add(drum(44, 2., 1., .15, 1.4), h, .6, 0, .5); x.add(strings(m(('A4', 'Bb4', 'Eb5')[k]), 1.2, .3, .5, 5, .5, 14), h + .12, .055, -.4 + .4 * k, .7)
    d = 7.8 - grow; n = int((d + 1) * SR); t = np.arange(n) / SR
    for k, (a, c) in enumerate(((50, 57), (53, 58), (57, 63), (62, 69), (65, 70), (69, 75))): # strings that climb the way the stems do
        f = hz(a + (c - a) * np.clip(t / d, 0, 1) ** 1.6 + .25 * np.sin(2 * np.pi * (.7 + k * .13) * t)); ph = np.cumsum(f) / SR; g = band(2 * (ph % 1) - 1 + rng.normal(0, .25, n), 200, 1700 + 200 * k)
        x.add(g * env(n, 1.4, .5) * (.5 + .5 * np.abs(np.sin(np.pi * (7 + k) * t))), grow + .18 * k, .05, -.7 + .28 * k, .6)
    for k in range(16): x.add(pluck(38 + (k * 7) % 13, .35, .7, .2), grow + .4 + k * .19 + human(.03), .16, R.uniform(-.7, .7), .4)
    for at, ch, dd in ((7.8, 'D3 A3 D4 F4 Bb4', 3.2), (11., 'C3 G3 Eb4 G4 B4', 2.4), (13.4, 'D3 A3 D4 F4 A4', 5.)):
        for q in ch.split(): x.add(choir(m(q), dd, 'ah', 8, .18, .8 if at < 13 else 2.6), at, .13, 0, .8)
        x.add(strings(m(ch.split()[0]) - 12, dd, .06, 1., 7, .55), at, .26, 0, .4); x.add(organ(m(ch.split()[0]) - 12, dd, (1., .5, .1, .3, .1), .05, 1.4), at, .16, 0, .5); x.add(drum(43, 2.4, 1., .3, 1.6), at, .8, 0, .6)
        for k in range(3): x.add(drum(48, 1.4, .6 + .1 * k, .3, 1.), at + dd - .75 + k * .25, .5, 0, .4)
    x.add(bell(hz(m('D3')), 9, 1., .6), 7.8, .3, -.2, .8)
    return x, .1

def candles(outs, dies):
    x = Mix(22., 5.)
    for n in ('D3', 'A3'): x.add(choir(m(n), dies - .6, 'oo', 5, 1.4, .3), 0, .085, 0, .7)
    for k, (h, n) in enumerate(zip(outs, ('A5', 'F5', 'E5', 'D5'))): x.add(glass(m(n), 1.3, .12, 1.8), h, .11, -.5 + .33 * k, 1.); x.add(pluck(m(n) - 24, 2.4, .6, .3), h, .16, .4 - .3 * k, .5)
    x.add(glass(m('C#5'), 1.2, .5, .25), dies - 1.4, .08, 0, .8)
    x.add(np.sin(2 * np.pi * 34 * T(5.5)) * env(int(5.5 * SR), 2.6, 1.2), dies + .7, .30, 0, .1)
    for k, n in enumerate((38, 39, 45, 46, 51)): x.add(choir(n + 12, 9.2 - dies - .9, 'oh', 6, 2.4, .5, .22), dies + 1. + .12 * k, .075, 0, .8)
    for k in range(5): x.add(drum(42, 1., .5 + .08 * k, .02, 1.3), dies + 1.2 + k * .52, .5, 0, .3); x.add(drum(42, .8, .35 + .06 * k, .02, 1.2), dies + 1.2 + k * .52 + .2, .45, 0, .3)
    for at, ch, d in ((9.2, 'D2 D3 A3 Eb4 F4', 3.4), (12.6, 'C#3 G3 E4 Bb4', 2.4), (15., 'D2 D3 A3 D4 F4', 4.2)):
        for q in ch.split(): x.add(choir(m(q) if m(q) > 45 else m(q) + 12, d, 'ah', 7, .35, .9 if at < 15 else 2.8), at, .12, 0, .85); x.add(organ(m(q), d, (.8, .3, .06, .12, 0), .08, 1.2), at, .10, 0, .6)
        x.add(drum(41, 2.6, 1., .2, 1.7), at, .8, 0, .6)
    x.add(bell(hz(m('D3')) * .5, 10, 1., .3), 9.2, .4, 0, .8)
    return x, .095

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); want = sys.argv[1:]
    for f in (vespers, shutters, council, ballot, watch, lastblow):
        if want and f.__name__ not in want: continue
        synth.rng = np.random.default_rng(len(f.__name__) * 7); x, r = f(); y = loud(x.loop(), r); p = int(PAD * SR)
        print(f.__name__, round(y.shape[1] / SR, 3), 's', write(f'{OUT}/{f.__name__}.mp3', np.concatenate([y[:, -p:], y, y[:, :p]], 1)), 'KB', flush=True)
    for name, f in (('dawn', lambda: dawn()), ('hammer', lambda: hammer(3.19)), ('briars', lambda: briars((1., 2.05, 3.25), 4.7)), ('candles', lambda: candles((1.25, 2.2, 3.1, 4.), 6.))):
        if want and name not in want: continue
        synth.rng = np.random.default_rng(len(name) * 11); x, r = f(); y = loud(x.out(), r); k = int(2.5 * SR); y[:, -k:] *= np.linspace(1, 0, k) ** 2
        print(name, round(y.shape[1] / SR, 2), 's', write(f'{OUT}/{name}.mp3', y), 'KB', flush=True)
