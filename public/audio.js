// Music and sound. By default the host's phone is the table's speaker, so ten
// phones in one room don't all play at once. Anyone can change it for their own.
//
// Nothing here may give a secret away: guarding and breaking make the same
// sound, and so does every card.

import { seeded } from '/physics.js';

// Loop lengths in seconds. Each file carries half a second of its own other end
// either side, so the join lands inside identical music on every browser.
const LOOPS = { vespers: 160 / 3, shutters: 40, council: 480 / 11, ballot: 38.4, watch: 48, lastblow: 240 / 7 };
const PAD = 0.5;
const SCORES = { glazierSafe: 'dawn', glazierFound: 'hammer', threeBroken: 'briars', noCandles: 'candles' };
const KINDS = { tink: 6, smash: 4, break: 2, stone: 3, puff: 2, gust: 2, creak: 4 };
const QUIET = { tap: 0.35, shutter: 0.55, shut: 0.55, yours: 0.7, seal: 0.55, gate: 0.8 }; // these belong to one phone, and stay on it
const KEY = 'thornglass-sound';

// Rounds off peaks that would otherwise crackle, like the moment the hammer lands.
export function limit(c, to) {
  const pre = c.createGain(), shape = c.createWaveShaper(), curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) curve[i] = 0.94 * Math.tanh((i / 1024 - 1) * 3);
  pre.gain.value = 1 / 3; shape.curve = curve; shape.oversample = '2x';
  pre.connect(shape).connect(to);
  return pre;
}

const RECORDED = { effects: 3 }; // go up by one when a sound file changes, so that no phone plays an old copy
export class Sound {
  constructor() {
    try { this.prefs = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { this.prefs = {}; }
    this.speaker = true; // is this phone meant to be heard by the table?
    this.want = null; this.buffers = new Map(); this.place = {}; this.voices = 0; this.recent = {}; this.rng = seeded(41);
    const wake = () => this.unlock();
    for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wake, { passive: true });
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }
  get music() { return this.prefs.music ?? this.speaker; }
  get effects() { return this.prefs.effects ?? this.speaker; }
  set(key, on) {
    this.prefs[key] = on;
    try { localStorage.setItem(KEY, JSON.stringify(this.prefs)); } catch { /* it just won't be remembered */ }
    this.apply();
  }
  hear(speaker) {
    if (this.speaker === speaker) return;
    this.speaker = speaker;
    this.apply();
  }

  // Browsers only allow sound after a touch.
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return;
      const c = (this.ctx = new Ctx({ latencyHint: 'interactive' }));
      this.out = c.createDynamicsCompressor();
      this.out.threshold.value = -9; this.out.ratio.value = 5; this.out.attack.value = 0.004; this.out.release.value = 0.2;
      this.out.connect(limit(c, c.destination));
      this.tune = c.createGain(); this.tune.connect(this.out);
      this.fx = c.createGain(); this.fx.connect(this.out);
      const room = c.createConvolver(), wet = c.createGain();
      room.buffer = this.chapel(c); wet.gain.value = 0.42;
      this.fx.connect(room).connect(wet).connect(this.out);
      this.apply();
    }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume();
  }
  // The echo of a stone room: a few early slaps, then a tail that loses its brightness first.
  chapel(c) {
    const n = Math.floor(c.sampleRate * 2.6), b = c.createBuffer(2, n, c.sampleRate), r = seeded(9);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let low = 0, sum = 0;
      for (let i = 0; i < n; i++) { const t = i / c.sampleRate, k = 0.09 + 0.7 * Math.exp(-t * 3.2); low += k * ((r() * 2 - 1) - low); d[i] = low * Math.exp(-t * 2.6) * Math.min(1, t / 0.02 + 0.1); }
      for (let k = 0; k < 9; k++) d[Math.floor((0.008 + r() * 0.07) * c.sampleRate)] += (r() - 0.5) * 1.6;
      for (let i = 0; i < n; i++) sum += d[i] * d[i];
      for (let i = 0; i < n; i++) d[i] /= Math.sqrt(sum);
    }
    return b;
  }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tune.gain.setTargetAtTime(this.music ? 0.8 : 0, t, 0.15);
    this.fx.gain.setTargetAtTime(1, t, 0.05);
    if (this.effects || this.prefs.effects !== false) this.table();
    if (this.music) this.loop(this.want); else this.hush(0.4);
  }

  async load(name) {
    if (!this.buffers.has(name)) {
      this.buffers.set(name, fetch(`/sound/${name}.mp3${RECORDED[name] ? `?${RECORDED[name]}` : ''}`).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then((a) => this.ctx.decodeAudioData(a)).catch((e) => { this.buffers.delete(name); throw e; }));
      // decoded music is large, so keep only the last few pieces
      const held = [...this.buffers.keys()].filter((k) => k !== 'effects');
      if (held.length > 4) this.buffers.delete(held.find((k) => k !== name && k !== this.want));
    }
    return this.buffers.get(name);
  }
  table() { return (this.sheet ??= Promise.all([this.load('effects'), fetch(`/sound/effects.json?${RECORDED.effects}`).then((r) => r.json())]).then(([buffer, at]) => (this.set1 = { buffer, at })).catch(() => { this.sheet = null; })); }

  // Which piece belongs to this moment. Pieces share a key, so they can melt into each other.
  scene(name) {
    if (this.want === name) return;
    this.want = name;
    if (this.ctx && this.music) this.loop(name);
  }
  async loop(name) {
    if (this.now1?.name === name) return;
    if (!name) return this.hush(1.6);
    let buffer;
    try { buffer = await this.load(name); } catch { return; }
    if (this.want !== name || !this.music || this.now1?.name === name) return;
    this.hush(1.6);
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, L = LOOPS[name], from = this.place[name] ?? 0;
    s.buffer = buffer; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + L;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (name === 'ballot' || name === 'lastblow' ? 0.5 : 1.8));
    s.connect(g).connect(this.tune); s.start(t, PAD + from);
    this.now1 = { name, s, g, began: t - from, L };
  }
  hush(seconds) {
    const n = this.now1;
    if (!n) return;
    const t = this.ctx.currentTime;
    this.place[n.name] = (t - n.began) % n.L; // carry on from here next time
    n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + seconds);
    n.s.stop(t + seconds + 0.05);
    this.now1 = null;
  }

  // One sound. Small knocks are thinned out, as the ear does.
  play(name, { gain = 1, pan = 0, rate = 1, after = 0 } = {}) {
    const own = QUIET[name];
    if (this.prefs.effects === false || (!own && !this.effects) || !this.ctx || this.ctx.state !== 'running' || !this.set1) return;
    const t = this.ctx.currentTime, apart = { tink: 0.013, smash: 0.03, stone: 0.05 }[name] ?? 0.02;
    if (t - (this.recent[name] ?? -1) < apart || (this.voices > 26 && gain < 0.4)) return;
    this.recent[name] = t;
    const at = this.set1.at[KINDS[name] ? name + Math.floor(this.rng() * KINDS[name]) : name];
    if (!at) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner?.();
    s.buffer = this.set1.buffer; s.playbackRate.value = rate * (KINDS[name] ? 0.94 + this.rng() * 0.12 : 1); g.gain.value = gain * (own ?? 1);
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(g).connect(p).connect(this.fx); } else s.connect(g).connect(this.fx);
    this.voices++; s.onended = () => this.voices--;
    s.start(t + after, Math.max(0, at[0] - 0.004), at[1] + 0.03);
    return (fade = 0.3) => { const n = this.ctx.currentTime; g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + fade); s.stop(n + fade); }; // hush it early
  }

  // Films keep time by the sound clock, so what you see and hear stay together.
  now() { return this.ctx && this.ctx.state === 'running' && (this.music || this.effects) ? this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0) : null; }
  async ready(film) {
    if (!this.ctx || !(this.music || this.effects)) return;
    const wait = new Promise((r) => setTimeout(r, 3000));
    await Promise.race([Promise.all([this.table(), this.music && SCORES[film] ? this.load(SCORES[film]) : null]).catch(() => {}), wait]);
  }
  async begin(film) {
    this.end(0.2);
    const name = SCORES[film];
    if (!name || !this.ctx || !this.music) return;
    this.hush(0.5);
    const c = this.ctx, t = c.currentTime;
    let b; try { b = await this.load(name); } catch { return; }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = 1.05; s.connect(g).connect(this.tune);
    s.start(c.currentTime, Math.max(0, c.currentTime - t)); this.score = { s, g };
  }
  end(seconds = 0.8) {
    if (!this.score) return;
    const { s, g } = this.score, t = this.ctx.currentTime;
    g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + seconds); s.stop(t + seconds + 0.05); this.score = null;
  }
}
