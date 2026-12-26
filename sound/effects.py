"""Sound effects, laid end to end in one file with a table of where each begins."""
import json, os
import numpy as np
from synth import *
import synth

def shard(f0, vel=1., dur=.5, bounces=3, g=None):
    """A bit of plate glass knocked on stone: free-plate modes, and the quick rattle as it settles."""
    g = g or synth.rng; n = int(dur * SR); y = np.zeros(n); at = 0.; v = vel; gap = g.uniform(.03, .07)
    modes = [(r * g.uniform(.96, 1.04), a, d) for r, a, d in ((1, 1, .055), (1.73, .8, .042), (2.33, .7, .034), (3.03, .5, .026), (3.89, .42, .02), (4.98, .3, .014), (6.1, .2, .01))]
    for b in range(bounces):
        i = int(at * SR); k = n - i
        if k < 100: break
        t = np.arange(k) / SR
        for r, a, d in modes:
            f = f0 * r
            if f > 17000: continue
            y[i:] += a * v * np.sin(2 * np.pi * f * t + g.uniform(0, 6.28)) * np.exp(-t / (d * g.uniform(.7, 1.4) * (3000 / max(f0, 1500)) ** .4)) * g.uniform(.4, 1)
        c = int(.0016 * SR); y[i:i + c] += g.normal(0, 1, c) * np.hanning(c) * v * .9
        at += gap; gap *= g.uniform(.45, .7); v *= g.uniform(.4, .62)
    return y

def shower(count, spread, lo, hi, dur, seed, size=1.):
    g = np.random.default_rng(seed); n = int(dur * SR); L, R = np.zeros(n), np.zeros(n)
    for _ in range(count):
        at = g.exponential(spread); s = shard(np.exp(g.uniform(np.log(lo), np.log(hi))), g.uniform(.2, 1) ** 1.6, g.uniform(.12, .4), g.integers(1, 4), g); i = int(at * SR); k = min(len(s), n - i)
        if k <= 0: continue
        p = g.uniform(0, np.pi / 2); L[i:i + k] += s[:k] * np.cos(p); R[i:i + k] += s[:k] * np.sin(p)
    return np.stack([L, R]) * size

def crash(seed, dur=1.7):
    g = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR
    y = shower(260, .055, 1500, 9000, dur, seed) * .30 + shower(120, .26, 2300, 11000, dur, seed + 1) * .20
    crack = band(g.normal(0, 1, (2, n)), 2200, None) * np.exp(-t / .028) * 1.5 + band(g.normal(0, 1, (2, n)), 600, 3500) * np.exp(-t / .016) * 1.2
    thud = (np.sin(2 * np.pi * 118 * t * (1 - .1 * t)) * np.exp(-t / .05) + .6 * np.sin(2 * np.pi * 73 * t) * np.exp(-t / .09)) * 1.3
    lead = sum(np.sin(2 * np.pi * f * t + p) * np.exp(-t / d) * a for f, d, a, p in ((310, .05, .4, 0), (520, .035, .3, 1), (790, .03, .22, 2)))
    return y + crack + thud + lead

def rock(f=210, seed=0, dur=.6):
    g = np.random.default_rng(seed); t = T(dur); y = np.zeros(len(t))
    for r, a, d in ((1, 1, .035), (1.9, .7, .022), (2.7, .6, .016), (4.3, .5, .010), (6.4, .35, .007), (9.1, .2, .004)): y += a * np.sin(2 * np.pi * f * r * g.uniform(.95, 1.05) * t + g.uniform(0, 6)) * np.exp(-t / d)
    y += band(g.normal(0, 1, len(t)) * np.exp(-t / .006), 700, 7000) * 1.4; grit = band(g.normal(0, 1, len(t)), 2000, 8000) * np.exp(-t / .07) * (g.random(len(t)) > .985) * 5
    return y + band(grit, 1500, None) * .8

def iron(dur=1.1):
    t = T(dur); y = np.sin(2 * np.pi * 64 * t * (1 - .15 * t)) * np.exp(-t / .13) * 1.6 + np.sin(2 * np.pi * 131 * t) * np.exp(-t / .06)
    for f, a, d in ((418, .5, .12), (967, .42, .16), (1534, .36, .11), (2290, .3, .1), (3405, .2, .07), (4720, .14, .05)): y += a * np.sin(2 * np.pi * f * t + synth.rng.uniform(0, 6)) * np.exp(-t / d)
    return y + band(synth.rng.normal(0, 1, len(t)) * np.exp(-t / .01), 400, 6000) * 1.5

def swish(dur=.62, peak=.66, lo=260, hi=1500):
    n = int(dur * SR); t = np.linspace(0, 1, n); x = synth.rng.normal(0, 1, n); e = np.exp(-((t - peak) / .17) ** 2) ; y = np.zeros(n); B = 256; ph = 0; z1 = z2 = 0.
    c = lo + (hi - lo) * np.exp(-((t - peak) / .2) ** 2)
    for i in range(n): # a resonance that rides up and down with the speed of the hammer
        w = 2 * np.pi * c[i] / SR; r = 1 - w / 5; z0 = x[i] * w * .6 + 2 * r * np.cos(w) * z1 - r * r * z2; y[i] = z0; z2, z1 = z1, z0
    return y * e

def puff(dur=.5, seed=0):
    g = np.random.default_rng(seed); t = T(dur); return band(g.normal(0, 1, len(t)), 90, 900) * np.exp(-t / .06) * np.clip(t / .012, 0, 1) * 1.2 + band(g.normal(0, 1, len(t)), 3000, 9000) * np.exp(-t / .13) * (g.random(len(t)) > .93) * .9 * np.clip(t / .05, 0, 1)

def breeze(dur, seed, whistle=0):
    synth.rng = np.random.default_rng(seed); n = int(dur * SR); t = np.linspace(0, 1, n); y = gusty(dur, 200, 900) * np.sin(np.pi * t ** .6) ** 1.7
    if whistle: y += band(synth.rng.normal(0, 1, n), whistle * .985, whistle * 1.015) * 3 * np.sin(np.pi * t ** .7) ** 4
    return y

def creak(dur, seed, f=(24, 58), body=(330, 610, 980, 1650)):
    """Wood under load sticks, slips and sticks again; the timber rings with every slip."""
    g = np.random.default_rng(seed); n = int(dur * SR); x = np.zeros(n); i = 0; t = 0.
    while i < n: k = t / dur; r = f[0] + (f[1] - f[0]) * np.sin(np.pi * k) ** 1.3 * (1 + .25 * np.sin(9 * k)); x[i] = g.uniform(.4, 1) * np.sin(np.pi * min(1, k * 1.02)) ** .7; s = 1 / (r * g.uniform(.8, 1.25)); t += s; i += int(s * SR)
    s = g.uniform(.85, 1.2); return sum(reson(x, q * s, 9 + 4 * j, 1 / (1 + .4 * j)) for j, q in enumerate(body)) * 14 + band(x, 1500, 6000) * .5

def step(seed):
    g = np.random.default_rng(seed); t = T(.34); return band(g.normal(0, 1, len(t)), 60, 420) * np.exp(-t / .035) * 1.3 + band(g.normal(0, 1, len(t)), 900, 4200) * np.exp(-((t - .05) / .035) ** 2) * .22

def chord(notes, kind, length, gap=.0, **k):
    x = Mix(length, .1)
    for i, n in enumerate(notes): x.add(kind(n, **k), i * gap, 1, -.5 + i / max(1, len(notes) - 1), 0)
    return x.dry[:, :x.n]

def build():
    s = {}
    for i, f in enumerate((2100, 2700, 3300, 4100, 5000, 6200)): s[f'tink{i}'] = shard(f, 1, .42, 4, np.random.default_rng(i))
    for i in range(4): s[f'smash{i}'] = shower(26, .035, 1900, 8000, .8, 40 + i) * .9
    s['break0'], s['break1'] = crash(3), crash(9)
    for i, f in enumerate((190, 235, 160)): s[f'stone{i}'] = rock(f, i)
    s['hammer'] = iron(); s['whoosh'] = swish(); s['puff0'], s['puff1'] = puff(.5, 1), puff(.5, 2)
    s['gust0'], s['gust1'] = breeze(2.6, 5, 620), breeze(2.0, 6)
    for i in range(4): s[f'creak{i}'] = creak(.45 + .16 * i, 60 + i, (18 + 5 * i, 44 + 9 * i))
    st = np.zeros(int(3.2 * SR))
    for i in range(6): a = step(80 + i); k = int((i * .47 + (.03 if i % 2 else 0)) * SR); st[k:k + len(a)] += a * (.55 + .09 * i)
    s['steps'] = st
    # the interface: wood, wax, iron, and the bell that calls a vote
    s['tap'] = tick(820, 1.)[:int(.09 * SR)] + band(synth.rng.normal(0, 1, int(.09 * SR)) * np.exp(-T(.09) / .004), 500, 3000) * .15
    t = T(.35); s['seal'] = np.sin(2 * np.pi * 96 * t * (1 - .3 * t)) * np.exp(-t / .045) + band(synth.rng.normal(0, 1, len(t)) * np.exp(-t / .018), 200, 1800) * .8
    sh = creak(.62, 91, (16, 40), (260, 520, 860, 1400)) * .8; th = rock(120, 6, .4) * .5; s['shutter'] = np.concatenate([sh, np.zeros(int(.12 * SR))]); k = int(.40 * SR); q = min(len(th), len(s['shutter']) - k); s['shutter'][k:k + q] += th[:q]
    a = rock(105, 7, .35) * .8; c = rock(130, 8, .2) * .4; k = int(.045 * SR); a[k:k + len(c)] += c; s['shut'] = a
    s['toll'] = bell(hz(m('D4')), 5.5, 1.1, .7); s['deal'] = chord([m('D4'), m('A4'), m('D5')], pluck, 2.4, .09, dur=2.2, vel=.9, bright=.55)
    s['send'] = chord([m('A4'), m('D5'), m('F#5')], pluck, 2.4, .10, dur=2.2, vel=.9, bright=.6); s['held'] = None
    lo = Mix(2.6, .1); lo.add(strings(m('Eb3'), .5, .03, .3, 4, .4), 0, .5, -.2, 0); lo.add(strings(m('D3'), 1.2, .03, .7, 4, .4), .42, .5, .1, 0); lo.add(drum(52, 1.2, .8, .1, 1.), .42, .7, 0, 0); s['back'] = lo.dry[:, :lo.n]
    x = Mix(5.2, .1) # sunlight taking hold of a window
    for i, n in enumerate(('D4', 'A4', 'D5', 'F#5', 'A5', 'D6')): x.add(glass(m(n), 2.4, .5, 1.7), i * .16, .5, -.6 + .24 * i, 0)
    for i, n in enumerate(('D3', 'A3', 'D4', 'F#4')): x.add(choir(m(n), 2.6, 'ah', 6, .8, 1.6), .5, .55, 0, 0)
    x.add(bell(hz(m('D5')), 4.5, .8, .8), 1.05, .7, .2, 0); s['held'] = x.dry[:, :x.n]
    x = Mix(4.2, .1)
    for n in ('D2', 'Eb2', 'A2'): x.add(strings(m(n), 2.4, .04, 1.3, 5, .45), .05, .6, 0, 0)
    for n in ('D3', 'Ab3', 'Eb4'): x.add(choir(m(n), 2., 'oh', 6, .3, 1.6), .1, .5, 0, 0)
    x.add(drum(42, 2.2, 1., .2, 1.5), 0, 1.2, 0, 0); s['lost'] = x.dry[:, :x.n]
    s['yours'] = chord([m('A4'), m('D5')], pluck, 1.6, .13, dur=1.5, vel=.7, bright=.45)
    # the lantern: an iron handle, a small door, and a flame drawing breath
    x = Mix(3.6, .1); q = creak(.34, 97, (34, 70), (720, 1240, 2100, 3300)); x.add(q, 0, .30, -.2, 0); x.add(rock(610, 12, .25), .30, .16, .1, 0); x.add(puff(.5, 14), .42, .32, 0, 0)
    for i, n in enumerate(('D4', 'A4', 'E5', 'A5')): x.add(glass(m(n), 1.7, .35, 1.3), .5 + i * .13, .32, -.4 + .26 * i, 0)
    s['lantern'] = x.dry[:, :x.n]
    # a cloud of bats: leather wings beating nine or ten times a second, and voices at the very top of what people can hear
    g = np.random.default_rng(71); n = int(3.6 * SR); L, R = np.zeros(n), np.zeros(n); t = np.arange(n) / SR
    for b in range(11):
        at, dur, rate, pan = .05 + .19 * b + g.uniform(0, .1), g.uniform(.9, 1.5), g.uniform(8.5, 11), g.uniform(-.9, .9); near = np.exp(-((t - at - dur / 2) / (dur * .30)) ** 2); beat = np.clip(np.sin(2 * np.pi * rate * (t - at)), 0, 1) ** 3
        y = band(g.normal(0, 1, n), 180, 1500) * beat * near * g.uniform(.6, 1.1)
        for _ in range(g.integers(3, 7)):
            c = at + g.uniform(.1, dur); k = int(c * SR); w = int(g.uniform(.018, .045) * SR)
            if k + w > n: continue
            q = np.arange(w) / w; f = g.uniform(6200, 9800) * (1 - .32 * q); y[k:k + w] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * q) ** .7 * g.uniform(.10, .30)
        pp = (pan + 1) * np.pi / 4; L += y * np.cos(pp); R += y * np.sin(pp)
    s['bats'] = np.stack([L, R])
    # a heavy chair pushed over flagstones on two of its legs
    d = 1.25; q = creak(d, 77, (46, 92), (190, 420, 870, 1700)); e = np.sin(np.pi * np.linspace(0, 1, len(q))) ** .5; r = band(np.random.default_rng(78).normal(0, 1, len(q)), 500, 3800) * (.5 + .5 * np.abs(band(np.random.default_rng(79).normal(0, 1, len(q)), 4, 22) * 3)); s['scrape'] = q * .7 * e + r * .35 * e
    # going in at the castle gate, in time with the film of it: the bar comes up, the hinges take the weight, tons of oak swing back against the
    # wall, and you walk in over wet cobbles and then flagstones, with the passage answering more with every step and a great fire getting nearer
    d = 5.25; n = int(d * SR); y = np.zeros(n); far = np.zeros(n); t = np.arange(n) / SR; g = np.random.default_rng(90)
    def lay(to, a, at, v=1.): k = int(at * SR); a = a[:n - k]; to[k:k + len(a)] += a * v
    lay(y, iron(.7), 0, .35); lay(y, rock(88, 14, .4), .16, .8)
    for at, dur, f, body, v in ((.34, 1.95, (7, 19), (92, 168, 300, 540), 1.), (.62, 1.55, (12, 30), (140, 262, 470, 900), .55)): a = creak(dur, int(200 * dur), f, body) * v; lay(y, a / max(1e-9, np.abs(a).max()), at, v)
    y += band(np.random.default_rng(80).normal(0, 1, n), 28, 95) * 3.2 * np.clip((t - .3) / .5, 0, 1) * np.clip((2.6 - t) / .5, 0, 1); lay(y, rock(58, 15, .6), 2.34, 1.3); lay(y, iron(.9), 2.36, .16); lay(far, rock(58, 15, .6), 2.34, .9); lay(far, creak(1.6, 311, (7, 19), (92, 168, 300, 540)), .5, .05)
    for i, at in enumerate((1.78, 2.22, 2.65, 3.09, 3.52, 3.95, 4.39, 4.82)):
        a = step(140 + i); k = np.arange(len(a)) / SR; wet = band(g.normal(0, 1, len(a)), 1800, 7500) * np.exp(-((k - .035) / .022) ** 2) * (.30 if at < 4.2 else .08); flag = rock(150 + 14 * (i % 2), 300 + i, .3) * (.10 if at < 4.2 else .24); a = a * .95 + wet; a[:len(flag)] += flag[:len(a)]; lay(y, a, at, .95 + .07 * i); lay(far, a, at, .16 + .10 * i)
    ir = g.normal(0, 1, (2, int(1.1 * SR))) * np.exp(-np.arange(int(1.1 * SR)) / SR / .22); ir = band(ir, 180, 3600); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True)); N = 1 << int(np.ceil(np.log2(n + ir.shape[1]))); room = np.fft.irfft(np.fft.rfft(far, N) * np.fft.rfft(ir, N), N)[:, :n]
    roar = band(g.normal(0, 1, (2, n)), 60, 520) * (1 + .5 * np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * 1.3 * t)); snap = np.zeros((2, n))
    for _ in range(46): k = g.uniform(1.4, 5.1); q = int(.012 * SR); i = int(k * SR); c = g.normal(0, 1, q) * np.exp(-np.arange(q) / SR / g.uniform(.0008, .003)); p_ = g.uniform(.2, 1.37); snap[0, i:i + q] += c[:n - i] * np.cos(p_) * g.uniform(.1, 1); snap[1, i:i + q] += c[:n - i] * np.sin(p_) * g.uniform(.1, 1)
    near = np.clip((t - .9) / 4.0, 0, 1) ** 1.7 * np.clip((d - t) / .55, 0, 1); s['gate'] = np.stack([y, y]) * np.clip((d - t) / .12, 0, 1) + room * 2.0 * np.clip((d - t) / .3, 0, 1) + roar * near * .75 + band(snap, 900, 9000) * near * .5
    return s

LEVEL = dict(bats=.5, scrape=.34, gate=.75, lantern=.55, tink=.55, smash=.6, stone=.75, puff=.5, gust=.45, creak=.5, tap=.4, seal=.6, shutter=.5, shut=.55, toll=.55, deal=.5, send=.5, back=.6, held=.62, lost=.72, yours=.42, steps=.5, whoosh=.7, hammer=.85)
if __name__ == '__main__':
    out, table, at = [], {}, .25
    out.append(np.zeros((2, int(.25 * SR))))
    for name, y in build().items():
        y = np.atleast_2d(y); y = np.repeat(y, 2, 0) if y.shape[0] == 1 else y; k = name.rstrip('0123456789'); f = int(.004 * SR); y = y.copy(); y[:, -f:] *= np.linspace(1, 0, f)
        y = y / np.abs(y).max() * LEVEL.get(k, .9); y = np.tanh(y * 1.05) / np.tanh(1.05); d = y.shape[1] / SR; gap = .12 - (d + .12) % .001
        table[name] = [round(at, 4), round(d, 4)]; out += [y, np.zeros((2, int(round(gap * SR))))]; at += (y.shape[1] + int(round(gap * SR))) / SR
    y = np.concatenate(out, 1); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sound'); print('effects', round(at, 1), 's', write(f'{D}/effects.mp3', y, 128), 'KB', len(table)); json.dump(table, open(f'{D}/effects.json', 'w'), separators=(',', ':'))
