// The gatehouse. It stands behind the front page, torches burning. When you go in, the doors swing back, light comes out over the
// cobbles, and you walk under the portcullis and down the passage into it: five seconds, filmed beforehand by art/gatehouse.py from the
// same stones, so the video chip does the work and it runs smoothly on any phone. Where a film can't play, the picture itself comes nearer.

import { calm } from '/motion.js';
import { fetchClip } from '/clips.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ENTER = { lands: 2.34, page: 4.55, done: 5.2 }; // when the doors hit the wall, when the next page may come in, when the film is over
export const gateFilm = () => (innerWidth >= innerHeight ? 'gate-wide' : 'gate-tall');

export class Gate {
  constructor(root) { this.root = root; this.yard = root.querySelector('.yard'); this.blaze = root.querySelector('.blaze'); this.shut = true; this.runs = []; }
  play(el, frames, seconds, delay = 0) { const run = el.animate(frames, { duration: seconds * 1000, delay: delay * 1000, easing: 'linear', fill: 'both' }); this.runs.push(run); return run; }
  clear() { for (const r of this.runs) r.cancel(); this.runs = []; if (this.video) { this.video.pause(); this.video.remove(); this.video.removeAttribute('src'); this.video.load(); this.video = null; } }
  // Fetch the walk while people are typing their name, and have its first picture ready to go.
  ready() { if (calm() || this.film === gateFilm()) return; const name = (this.film = gateFilm()); fetchClip(name).catch(() => { if (this.film === name) this.film = null; }); }
  // Put the film in place, stopped at its first picture. Not having it yet is only waited for a moment; having it and being too busy to start, for longer.
  async lay() {
    const wait = (s) => new Promise((_, no) => setTimeout(() => no(new Error('the walk is not ready')), s * 1000)), { url } = await Promise.race([fetchClip(gateFilm()), wait(1.5)]); if (this.video) return this.video;
    const v = (this.video = document.createElement('video')); v.muted = v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.className = 'walk'; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.src = url;
    this.yard.append(v); return v;
  }
  async roll() { const v = await this.lay(), late = new Promise((_, no) => setTimeout(() => setTimeout(() => no(new Error('the walk would not start')), 1500), 3500)); await Promise.race([v.play(), late]); return v; }
  // behind: what is through the doorway, which settles into place as you come in. begun: told when the doors start to move, and how fast;
  // it may give back a way to hush the sound it started. nearly: told just before what is behind can be seen again.
  // quick: for someone coming back to a game that is running.
  open(behind = [], { quick = 1, begun, nearly } = {}) {
    this.shut = false; clearTimeout(this.gone); this.root.classList.remove('waiting');
    if (calm() || !this.yard.animate) { this.root.classList.add('through'); nearly?.(); return Promise.resolve(); }
    const laid = this.video; this.video = null; this.clear(); this.video = laid; this.root.classList.remove('through'); this.root.classList.add('opening');
    return new Promise((ok) => {
      const go = (this.go = {}); let inside = false, hush = null; this.reveal = () => { this.reveal = null; nearly?.(); };
      const over = () => { if (this.go !== go) return; this.go = null; this.unhook?.(); this.root.classList.add('through'); this.root.classList.remove('opening'); this.clear(); };
      const enter = (seconds = 0.75) => { // out of the glare and into the hall
        if (inside || this.go !== go) return ok(); inside = true; this.reveal?.(); const n = 30, all = (f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
        this.play(this.yard, all((k) => ({ opacity: ease(1, 0.12, k).toFixed(3) })), seconds); for (const el of behind) this.play(el, all((k) => ({ transform: `scale(${(1.10 - 0.10 * ease(0, 1, k)).toFixed(4)})` })), seconds + 0.5);
        setTimeout(ok, seconds * 480); this.gone = setTimeout(over, (seconds + 0.55) * 1000); // the page itself waits for the glare to go down
      };
      const skip = () => { if (this.video && this.video.currentTime > 0.5 && !inside) { hush?.(0.5); enter(0.45); } }; // seen it before: a tap takes you straight in
      this.roll().then((v) => {
        if (this.go !== go) return; v.playbackRate = quick; hush = begun?.(quick); addEventListener('pointerdown', skip); this.unhook = () => { removeEventListener('pointerdown', skip); this.unhook = null; }; this.play(v, [{ opacity: 0 }, { opacity: 1 }], 0.14);
        const look = () => { if (this.go !== go || inside) return; if (v.currentTime >= ENTER.page - 0.5) this.reveal?.(); if (v.currentTime >= ENTER.page || v.ended) enter(); else requestAnimationFrame(look); }; look(); setTimeout(() => enter(), (ENTER.page * 1000) / quick + 2500);
      }).catch(() => { // no film: walk up to the doors, and the light takes over
        if (this.go !== go) return; if (this.video) this.clear(); hush = begun?.(quick); setTimeout(() => hush?.(0.8), 1900); const T = 2.6, n = 90, all = (f) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * T)), step = (t) => Math.max(0, t - 0.4);
        this.play(this.yard, all((t) => ({ transform: `scale(${(1 + 0.10 * step(t) ** 2 + 0.05 * step(t) ** 3).toFixed(4)}) translate3d(0,${(0.22 * Math.sin(step(t) * 13.6) * ease(0.4, 1, t)).toFixed(2)}%,0)` })), T); this.play(this.blaze, all((t) => ({ opacity: (0.96 * ease(0.5, 2.3, t) * ease(4, 2.4, t)).toFixed(3) })), T);
        setTimeout(() => { if (this.go === go) { this.play(this.blaze, [{ opacity: 0.96 }, { opacity: 0 }], 0.75); enter(); } }, (2200) / quick);
      });
    });
  }
  // Out again: you are back in front of it.
  close() {
    if (this.shut) return; this.shut = true; this.go = null; this.unhook?.(); this.reveal?.(); clearTimeout(this.gone); this.clear(); this.root.classList.remove('through', 'opening'); if (calm() || !this.yard.animate) return;
    const n = 40, all = (f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)); this.play(this.yard, all((k) => ({ transform: `scale(${(1 + 0.10 * (1 - ease(0, 1, k)) ** 2).toFixed(4)})`, opacity: ease(0, 0.6, k).toFixed(3) })), 0.9); this.gone = setTimeout(() => this.clear(), 1000);
  }
  // Barred, with light showing round the edges, while what is behind it is got ready.
  wait(on) { this.root.classList.toggle('waiting', on); if (on && !calm()) this.lay().catch(() => {}); }
}
