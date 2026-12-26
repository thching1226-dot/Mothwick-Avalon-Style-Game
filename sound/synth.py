"""Instruments built from physical models, and the stone room they are heard in."""
import numpy as np, subprocess, os
from scipy.signal import lfilter, fftconvolve, butter, sosfilt

SR = 44100
rng = np.random.default_rng(20)
hz = lambda m: 440. * 2 ** ((m - 69) / 12)
NOTE = dict(zip(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], range(12))); NOTE['C#'] = 1; NOTE['F#'] = 6; NOTE['G#'] = 8
def m(s):
    """'Eb3' -> 51"""
    return 12 * (int(s[-1]) + 1) + NOTE[s[:-1]]
T = lambda d: np.arange(int(d * SR)) / SR

def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)

def reson(x, f, q, g=1.):
    w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q)
    return g * lfilter([a, 0, -a], [1 + a, -2 * np.cos(w), 1 - a], x)

def env(n, a, r, hold=None, power=1.5):
    e = np.ones(n); a, r = int(a * SR), int(r * SR)
    a, r = min(a, n // 2), min(r, n)
    if a: e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** power
    if r: e[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** power
    return e

def drift(n, rate, depth):
    k = max(4, int(n / SR * rate) + 4)
    return np.interp(np.linspace(0, k - 1, n), np.arange(k), rng.normal(0, depth, k))

def pluck(note, dur=3., vel=1., bright=.5, body=True):
    """Gut string: a travelling wave that loses its highs at each reflection."""
    f = hz(note); D = SR / f; N = int(D - 1); fr = D - 1 - N; a = .06 + .2 * (1 - bright)
    loop = np.convolve([a, 1 - 2 * a, a], [1 - fr, fr]) * (.9985 - .0007 * (note - 50) / 12) ** (1 + note / 60)
    n = int(dur * SR); x = np.zeros(n); e = rng.uniform(-1, 1, int(D) + 2); e = lfilter([1], [1, -(.72 - .4 * bright * vel)], e)
    p = int(D * .17); c = e.copy(); c[p:] -= e[:-p] * .85; x[:len(c)] = c * np.hanning(len(c) * 2)[len(c):] ** .2
    y = lfilter([1], np.concatenate([[1], np.zeros(N - 1), -loop]), x)
    if body: y = y * .75 + reson(y, 112, 5, .7) + reson(y, 218, 7, .55) + reson(y, 410, 7, .3) + reson(y, 1250, 3, .15)
    y += band(rng.normal(0, 1, n) * np.exp(-T(dur) * 260), 1200, 5000) * .05 * vel
    y = y / (np.abs(y).max() + 1e-9) * vel
    return y * env(n, .0005, min(.3, dur * .3))

def organ(note, dur, stops=(1., .55, .22, .3, .08), attack=.09, release=.25):
    """Flue pipes: each rank slightly out of tune with the others, wind that isn't quite steady."""
    n = int((dur + release) * SR); t = np.arange(n) / SR; f = hz(note); y = np.zeros(n)
    wind = 1 + drift(n, 5, .0011); ph = 2 * np.pi * np.cumsum(wind) / SR
    for r, g in zip((1, 2, 3, 4, 8), stops):
        det = 1 + rng.normal(0, .0009)
        for h, k in ((1, 1.), (2, .16), (3, .22), (4, .05), (5, .07)):
            if f * r * h > 9000: continue
            y += g * k * np.sin(ph * f * r * h * det + rng.uniform(0, 6.28)) * (1 - np.exp(-t / (attack / (1 + .25 * h))))
    chiff = band(rng.normal(0, 1, n), f * 1.8, min(f * 7, 15000)) * np.exp(-t / .045) * .16
    return (y + chiff + band(rng.normal(0, 1, n), 500, 4000) * .004) * env(n, .012, release) * .3

VOWEL = {'oo': ((310, 5, 1.), (760, 8, .22), (2300, 12, .04)), 'ah': ((640, 5, 1.), (1080, 7, .6), (2600, 11, .22), (3300, 12, .12)), 'oh': ((430, 5, 1.), (820, 7, .45), (2400, 12, .08))}
def choir(note, dur, vowel='oo', voices=7, attack=.7, release=1., breath=.05):
    n = int((dur + release) * SR); L, R = np.zeros(n), np.zeros(n); t = np.arange(n) / SR; f = hz(note)
    for v in range(voices):
        vib = .0052 * np.sin(2 * np.pi * (rng.uniform(4.7, 5.9)) * t + rng.uniform(0, 6)) * np.clip(t / 1.2, 0, 1)
        ph = np.cumsum(f * (1 + rng.normal(0, .0035) + vib + drift(n, 6, .0019))) / SR
        g = 2 * (ph % 1) - 1; g = lfilter([1], [1, -.86], g - np.mean(g)) * .2 + breath * band(rng.normal(0, 1, n), 600, 5000)
        s = sum(reson(g, fr * rng.uniform(.95, 1.05), q, a) for fr, q, a in VOWEL[vowel])
        s *= env(n, attack * rng.uniform(.7, 1.3), release * rng.uniform(.7, 1.)); p = rng.uniform(.15, .85); d = int(rng.uniform(0, .02) * SR)
        s = np.concatenate([np.zeros(d), s[:n - d]]); L += s * np.cos(p * np.pi / 2); R += s * np.sin(p * np.pi / 2)
    return np.stack([L, R]) / voices ** .6 * 1.5

def strings(note, dur, attack=.12, release=.25, players=5, bite=.5, trem=0):
    """Bowed: a saw-toothed string with bow noise, a wooden body and human hands."""
    n = int((dur + release) * SR); t = np.arange(n) / SR; f = hz(note); L, R = np.zeros(n), np.zeros(n)
    for v in range(players):
        ph = np.cumsum(f * (1 + rng.normal(0, .0026) + .0036 * np.sin(2 * np.pi * rng.uniform(5, 6.2) * t + rng.uniform(0, 6)) * np.clip(t / .5, 0, 1) + drift(n, 8, .0013))) / SR
        g = 2 * (ph % 1) - 1 + band(rng.normal(0, 1, n), 900, 6000) * (.09 + .25 * bite * np.exp(-t / .06))
        g = band(g, None, 900 + 3600 * bite, 1); s = g * .45 + reson(g, 240, 4, .5) + reson(g, 480, 5, .4) + reson(g, 1100, 4, .28) + reson(g, 2700, 5, .12)
        s *= env(n, attack * rng.uniform(.8, 1.3), release)
        if trem: s *= .55 + .45 * np.abs(np.sin(np.pi * trem * t + rng.uniform(0, 3))) ** .6
        p = rng.uniform(.2, .8); L += s * np.cos(p * np.pi / 2); R += s * np.sin(p * np.pi / 2)
    return np.stack([L, R]) / players ** .6 * .5

def flute(note, dur, vel=1., release=.18):
    n = int((dur + release) * SR); t = np.arange(n) / SR; f = hz(note)
    vib = np.sin(2 * np.pi * 4.9 * t) * np.clip((t - .25) / .6, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * (1 + .0042 * vib + drift(n, 5, .0012) - .012 * np.exp(-t / .03))) / SR
    y = np.sin(ph) + .22 * np.sin(2 * ph + .4) + .09 * np.sin(3 * ph) + .03 * np.sin(4 * ph)
    air = band(rng.normal(0, 1, n), f * .9, min(f * 5, 12000)) * (.07 + .22 * np.exp(-t / .04))
    return (y * (1 + .1 * vib) + air) * env(n, .06, release) * vel * .4

def glass(note, dur, attack=.5, release=1.2, beat=None):
    """Wet finger on a rim: nearly pure, slowly breathing."""
    n = int((dur + release) * SR); t = np.arange(n) / SR; f = hz(note); b = beat or rng.uniform(.6, 1.6)
    y = sum(g * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6) + .4 * np.sin(2 * np.pi * b * t * (1 + k * .13))) for k, (r, g) in enumerate(((1, 1), (2.004, .09), (2.32, .05), (4.25, .025))))
    y *= 1 + .16 * np.sin(2 * np.pi * b * t); y += band(rng.normal(0, 1, n), f * .97, f * 1.03) * .8
    return y * env(n, attack, release) * .4

def bell(f, dur=7., vel=1., bright=1.):
    t = T(dur); y = np.zeros(len(t))
    for r, g, d in ((.5, .75, 1.), (1., .8, .72), (1.19, .72, .6), (1.5, .35, .42), (2., 1., .38), (2.51, .3, .24), (2.66, .28, .22), (3.01, .35, .17), (4.17, .28 * bright, .11), (5.43, .2 * bright, .07), (6.8, .14 * bright, .05)):
        for s in (-1, 1): y += g * .5 * np.sin(2 * np.pi * f * r * (1 + s * .0007) * t + rng.uniform(0, 6)) * np.exp(-t / (d * dur * .42))
    y += band(rng.normal(0, 1, len(t)) * np.exp(-t * 130), 1500, 9000) * .25 * bright
    return y * vel * .22 * env(len(t), .001, .4)

def drum(f=62, dur=1.6, vel=1., snap=.4, tone=1.):
    """A skin over a deep frame: its pitch falls as the stretch relaxes."""
    t = T(dur); y = np.zeros(len(t)); ph = 2 * np.pi * np.cumsum(f * (1 + .42 * vel * np.exp(-t / .028))) / SR
    for r, g, d in ((1, 1, .34), (1.59, .5, .17), (2.14, .32, .11), (2.3, .22, .1), (2.65, .16, .07), (2.92, .12, .06)): y += g * np.sin(ph * r + rng.uniform(0, .5)) * np.exp(-t / (d * tone))
    y += band(rng.normal(0, 1, len(t)) * np.exp(-t / .012), 300, 5000) * snap * 1.3
    return y * vel * .55 * env(len(t), .0008, .2)

def tick(f=1900, vel=1.):
    t = T(.09); return sum(np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) * g for r, d, g in ((1, 95, 1), (1.62, 130, .6), (2.71, 190, .35))) * vel * .3

def gusty(dur, lo=180, hi=900, seed=1):
    n = int(dur * SR); x = rng.normal(0, 1, n); e = np.clip(.45 + drift(n, .55, .3), .05, 1.3); c = np.clip(.5 + drift(n, .4, .3), 0, 1)
    a, b = band(x, lo, lo * 2.4), band(x, hi * .7, hi * 1.7); return (a * (1.2 - c) * 1.5 + b * c * .7) * e

def room_ir(seconds=4.2, seed=3, wet_hi=1.5):
    """Impulse response of a tall stone chapel: a few early echoes, then a tail that darkens."""
    g = np.random.default_rng(seed); n = int(seconds * SR); t = np.arange(n) / SR; out = []
    for ch in range(2):
        tail = np.zeros(n); w = g.normal(0, 1, n)
        for lo, hi, rt in ((30, 250, seconds * .95), (250, 1000, seconds * .85), (1000, 3500, seconds * .55), (3500, 9000, wet_hi * .5)): tail += band(w, lo, hi) * 10 ** (-3 * t / rt)
        tail *= 1 - np.exp(-t / .045)
        for k in range(14): d = int(g.uniform(.011, .085) * SR); tail[d] += g.choice([-1, 1]) * g.uniform(2, 6) * np.exp(-d / SR / .05)
        out.append(tail)
    ir = np.stack(out); return ir / np.sqrt((ir ** 2).sum(1).mean())
IR = room_ir()

class Mix:
    def __init__(self, dur, tail=6.): self.n = int(round(dur * SR)); self.N = self.n + int(tail * SR); self.dry = np.zeros((2, self.N)); self.wet = np.zeros((2, self.N))
    def add(self, y, at, gain=1., pan=0., send=.3):
        y = np.atleast_2d(y); i = int(round(at * SR))
        a = (pan + 1) * np.pi / 4; y = np.concatenate([y * np.cos(a), y * np.sin(a)]) * 1.2 if y.shape[0] == 1 else np.stack([y[0] * np.cos(a), y[1] * np.sin(a)]) * 1.414
        if i < 0: y = y[:, -i:]; i = 0
        k = min(y.shape[1], self.N - i)
        if k > 0: self.dry[:, i:i + k] += y[:, :k] * gain; self.wet[:, i:i + k] += y[:, :k] * gain * send
    def out(self):
        w = np.stack([fftconvolve(self.wet[c], IR[c])[:self.N] for c in (0, 1)]); return self.dry + w * .9
    def loop(self):
        """Fold the ringing-on back into the start, so the end meets the beginning."""
        y = self.out(); o = y[:, :self.n].copy(); r = y[:, self.n:]
        while r.shape[1]: k = min(r.shape[1], self.n); o[:, :k] += r[:, :k]; r = r[:, k:]
        return o

def pocket(y, amount=1.):
    """Phone speakers stop near 200 Hz. The ear rebuilds a missing bass note from its overtones, so give it those."""
    out = []
    for c in y:
        low = band(c, None, 170, 2); k = np.sqrt((low ** 2).mean()) * 2.2 + 1e-9; q = low / k
        over = band(np.tanh(q * 1.6) + .55 * np.abs(q) - .25 * q ** 3 * (np.abs(q) < 1.6), 190, 1100, 2) * k
        out.append(c - .42 * band(c, None, 110, 2) + over * .85 * amount)
    return np.stack(out)

def loud(y, rms=.085, peak=.84):
    y = pocket(y); k = band(y[0] + y[1], 170, None) * .5; b = int(.4 * SR); p = np.sqrt(np.convolve(k ** 2, np.ones(b) / b, 'same')); level = np.sqrt((p[p > p.max() * .1] ** 2).mean())
    y = y * rms / level; return np.tanh(y / peak) * peak

def write(path, y, kbps=96):
    y = np.atleast_2d(y); raw = (np.clip(y.T, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', str(y.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', path], input=raw, check=True)
    return os.path.getsize(path) // 1024
