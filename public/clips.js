// The films, for phones. Working out how glass shatters while drawing it is more than many phones can do
// smoothly, so art/films.py has filmed each scene once, from the same physics, and a phone just plays it.
// The pictures come from the video chip and the sounds from the list that goes with them, kept in step.

import { FEEL, glide } from '/motion.js';

const has = (() => { let can; return () => (can ??= !!document.createElement('video').canPlayType?.('video/mp4; codecs="avc1.640029"')); })();
const kept = new Map(), TAKE = 1; // go up by one when the scenes are filmed again, so that no phone plays an old copy

// Which film shows this: a window and its fate, or an ending and what led to it.
export const clipFor = (name, { window: n, result, windows, thorns } = {}) =>
  name === 'window' ? `window-${n}-${result}` : name === 'threeBroken' ? `threeBroken-${[...(windows ?? [1, 3, 5])].slice(0, 3).sort().join('')}` : name === 'noCandles' ? `noCandles-${Math.min(4, Math.max(2, thorns ?? 2))}` : name;

// Fetch one ahead of time, all of it, so that nothing has to arrive while it plays. Keeps the last few.
export function fetchClip(name) {
  if (!has()) return Promise.reject(new Error('this browser can’t play these films'));
  if (!kept.has(name)) {
    const get = (ext) => fetch(`/film/${name}.${ext}?${TAKE}`).then((r) => { if (!r.ok) throw new Error(`Missing film: ${name}`); return r; });
    const job = Promise.all([get('mp4').then((r) => r.blob()), get('json').then((r) => r.json())]).then(([b, about]) => ({ url: URL.createObjectURL(b), about }));
    kept.set(name, job); job.catch(() => kept.delete(name));
    while (kept.size > 9) { const [old, was] = kept.entries().next().value; kept.delete(old); was.then((c) => setTimeout(() => URL.revokeObjectURL(c.url), 30_000)).catch(() => {}); }
  }
  return kept.get(name);
}

export class Clip {
  // from: seconds already gone, for someone who joins halfway. early: how long before the end to say it is ending. sound: the same as for a live film.
  constructor(host, file, { name = file, from = 0, early = 0.12, sound, onTitle, onEnd } = {}) { Object.assign(this, { host, file, name, from, early, sound, onTitle, onEnd }); }
  async build() {
    const late = new Promise((_, no) => setTimeout(() => no(new Error('the film is taking too long to arrive')), 6000)), { url, about } = await Promise.race([fetchClip(this.file), late]);
    if (this.stopped) return this;
    this.about = about; const v = (this.video = document.createElement('video')); v.muted = v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.className = 'film'; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true'); v.src = url; v.style.opacity = 0;
    this.host.append(v); await Promise.all([Promise.race([new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('the film would not play')); if (v.readyState > 1) ok(); }), late]), this.sound?.ready?.(this.name)]);
    if (this.from > 0.3) v.currentTime = Math.min(this.from, about.length - 0.1);
    return this;
  }
  // Rejects if the phone won't start it by itself, as when it is saving power.
  async start() {
    const v = this.video; if (!v || this.stopped) return; await v.play(); if (this.stopped) return v.pause();
    glide(v, {}, { from: { opacity: 0 }, ...FEEL.enter }); this.sound?.begin?.(this.name); let next = 0; const { cues, title, length } = this.about; while (cues[next]?.t < v.currentTime - 0.2) next++;
    const look = () => {
      if (this.stopped) return; const t = v.currentTime;
      while (cues[next]?.t <= t + 0.02) { const c = cues[next++]; if (c.t > t - 0.25) this.sound?.play(c.name, c); }
      if (!this.titled && t >= title) { this.titled = true; this.onTitle?.(); }
      if (!this.ended && (t >= length - this.early || v.ended)) { this.ended = true; this.onEnd?.(); }
      if (!this.ended || next < cues.length) this.raf = requestAnimationFrame(look);
    }; look();
  }
  stop() { if (this.stopped) return; this.stopped = true; cancelAnimationFrame(this.raf); this.sound?.end?.(); const v = this.video; if (v) { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); } }
}
