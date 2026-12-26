"""The people who play the score: recordings of real instruments, standing in for the ones synth.py makes up. Same names, same arguments, so music.py
is the same music either way. The recordings are Frank Wen's Fluid (R3) General MIDI set, which he gives away under the MIT licence.
    apt install fluidsynth fluid-soundfont-gm && pip install pyfluidsynth"""
import os, functools
import numpy as np, fluidsynth
import synth
from synth import SR, T, band, env, hz, rng

FONT = os.environ.get('SOUNDFONT', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
_s = fluidsynth.Synth(gain=.5, samplerate=float(SR)); _s.setting('synth.reverb.active', 0); _s.setting('synth.chorus.active', 0); _f = _s.sfload(FONT)

@functools.lru_cache(maxsize=600)
def _note(bank, prog, key, vel, dur, ring):
    """One note as it was recorded: held for so long, then let go and left to ring."""
    _s.system_reset(); _s.program_select(0, _f, bank, prog); _s.cc(0, 91, 0); _s.cc(0, 93, 0); _s.noteon(0, int(key), int(vel)); a = _s.get_samples(int(dur * SR)); _s.noteoff(0, int(key)); b = _s.get_samples(int(ring * SR))
    y = np.concatenate([a, b]).reshape(-1, 2).T.astype(np.float64) / 32768; k = int(.05 * SR); y[:, -k:] *= np.linspace(1, 0, k); return y

def play(prog, note, dur, vel=.7, ring=1.5, bank=0, attack=0., level=.16):
    """level: how loud a middling note comes out, so that every player starts from the same place."""
    key = int(round(note)); y = _note(bank, prog, key, int(np.clip(vel, .08, 1) * 118 + 8), round(max(dur, .05), 3), ring).copy(); bend = 2 ** ((note - key) / 12)
    if abs(bend - 1) > 1e-4: n = y.shape[1]; at = np.arange(int(n / bend)) * bend; y = np.stack([np.interp(at, np.arange(n), c) for c in y])
    if attack: k = min(int(attack * SR), y.shape[1]); y[:, :k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 1.4
    return y * level / _loud(prog, bank)

@functools.lru_cache(maxsize=None)
def _loud(prog, bank=0):
    v = [np.sqrt((_note(bank, prog, k, 84, 1.2, .2)[:, int(.03 * SR):int(.8 * SR)] ** 2).mean()) for k in ((41, 45, 48) if bank else (50, 57, 64))]; return max(np.mean(v), 1e-4)

def mix(*ys):
    n = max(y.shape[-1] for y in ys); o = np.zeros((2, n))
    for y in ys: y = np.atleast_2d(y); o[:, :y.shape[1]] += y
    return o

def human(y, note, rate=5.1, depth=.0022):
    """A hand is never quite still: a slow, uneven shake that comes in once the note has settled."""
    n = y.shape[1]; t = np.arange(n) / SR; at = np.arange(n) + depth * SR / rate / 2 / np.pi * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6)) * np.clip((t - .35) / .6, 0, 1); return np.stack([np.interp(at, np.arange(n), c) for c in y])

def pluck(note, dur=3., vel=1., bright=.5, body=True):
    if dur < .6: return mix(play(45, note, dur, .45 + .4 * vel, 1., level=.105), play(24, note, dur * .6, .5 + .3 * vel, .5, level=.055)) # short: fiddles plucked in the lap
    y = mix(play(24, note, dur, .35 + .5 * vel, 1.2, level=.105), play(46, note, dur, .3 + .4 * vel, 1.2, level=.028)); return y * (.55 + .45 * vel) # a lute, with a harp somewhere behind it

def organ(note, dur, stops=(1., .55, .22, .3, .08), attack=.09, release=.25):
    full = sum(stops[1:]); y = play(19, note, dur, .6, max(release, .4) + .5, attack=max(attack, .03), level=.12)
    if full < .5: y = np.stack([band(c, None, 900 + 1600 * full) for c in y]) * 1.25 # only the soft pipes drawn
    return y

def choir(note, dur, vowel='oo', voices=7, attack=.7, release=1., breath=.05):
    y = play(53 if vowel == 'oo' else 52, note, dur, .5 if vowel == 'oo' else .78, max(release, .5) + .4, attack=attack * .8, level=.125); y = human(y, note, 4.7, .0016)
    if vowel != 'oo': y = mix(y, play(48, note, dur, .4, .8, attack=attack, level=.022))
    return mix(y, .20 * np.atleast_2d(synth.choir(note, dur, vowel, max(3, voices // 2), attack, release, breath)))

def strings(note, dur, attack=.12, release=.25, players=5, bite=.5, trem=0):
    low = note < 45; v = .35 + .55 * bite
    if trem: return play(44, note, dur, v, max(release, .4) + .3, attack=attack, level=.13)
    if dur < .45: return mix(play(48, note + 12 * (note < 36), dur, v + .1, .35, level=.10), play(43 if low else 42, note, dur, v + .15, .3, level=.10), .35 * np.atleast_2d(synth.strings(note, dur, attack, release, 3, bite))) # short and hard: bows dug in
    y = mix(play(43 if note < 40 else 42, note, dur, v, release + .5, attack=attack, level=.085), play(48, note, dur, v, release + .6, attack=attack, level=.07)); return human(y, note, 5.3, .0018)

def flute(note, dur, vel=1., release=.18):
    return human(play(74, note, dur, .55 + .25 * vel, .5, attack=.03, level=.12), note, 5.2, .0030) # a recorder

def bell(f, dur=7., vel=1., bright=1.):
    note = 69 + 12 * np.log2(f / 440.); a = play(14, note, dur * .8, .5 + .4 * vel, dur * .3, level=.05 * vel); return mix(a, .6 * np.atleast_2d(synth.bell(f, dur, vel, bright * .7)))

def drum(f=62, dur=1.6, vel=1., snap=.4, tone=1.):
    v = float(np.clip(vel, .1, 1.)); jitter = rng.uniform(-.2, .2)
    if f > 100: return mix(play(117, 57 + jitter + 12 * np.log2(f / 160), .5, .3 + .6 * v, .5, level=.10 * vel), .5 * np.atleast_2d(synth.drum(f, dur, vel, snap, tone))) # fingers on a frame drum
    deep = play(116, 45 + jitter + 12 * np.log2(max(f, 30) / 50), 1.4, .25 + .7 * v, 1.2, level=.17 * vel) # a great skin drum, and a kettle drum under it
    kettle = play(47, 38 + (f > 52) * 3, 1.1, .2 + .6 * v, 1.2, level=.022 * vel); return mix(deep, kettle, .55 * np.atleast_2d(synth.drum(f, dur, vel, snap * .6, tone)))

def tick(f=1900, vel=1.): return mix(play(115, 76 if f > 1300 else 71, .1, .35 + .4 * vel, .3, level=.045 * vel), .5 * np.atleast_2d(synth.tick(f, vel)))

# ---- keeping the balance: each player comes in exactly as loud as the part was written, however loudly the instrument happened to be recorded
def _heard(y):
    y = np.atleast_2d(y); y = np.concatenate([y * .707, y * .707]) * 1.2 if y.shape[0] == 1 else y; k = sum(band(c, 130, None, 1) ** 2 for c in y); w = int(.08 * SR); e = np.convolve(k, np.ones(w) / w, 'same')[::256]; return np.sqrt(e[e > e.max() * .05].mean() + 1e-14)
_level = {}
def _fitted(name, f):
    old = getattr(synth, name)
    @functools.wraps(f)
    def g(*a, **k):
        key = (name, *(tuple(round(q, 2) for q in v) if isinstance(v, tuple) else v if isinstance(v, (str, bool)) else round(float(v), 1) for v in a), *sorted(k.items())); y = f(*a, **k)
        if key not in _level: held, synth.rng = synth.rng, np.random.default_rng(5); _level[key] = _heard(old(*a, **k)) / _heard(y); synth.rng = held
        return y * _level[key]
    return g
for _n in ('pluck', 'organ', 'choir', 'strings', 'flute', 'bell', 'drum', 'tick'): globals()[_n] = _fitted(_n, globals()[_n])
__all__ = ['pluck', 'organ', 'choir', 'strings', 'flute', 'bell', 'drum', 'tick']
