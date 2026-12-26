// The castle gate. It stands behind the front page; when you go in, the bar comes up, the doors swing back on their
// hinges, light pours out between them, and you walk through it into the hall. Only positions, turns and
// opacity change, worked out in full beforehand, so the browser plays it smoothly whatever else is going on.

import { calm } from '/motion.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const WIDE_OPEN = 81;

// A heavy door as it really goes: pushed off its latch, slow to start, gathering way, then stopped by the wall, with a small shudder back.
export function swing(seconds = 3.4, step = 1 / 60) {
  const out = []; let a = 0, v = 0; for (let t = 0; t <= seconds; t += step) {
    out.push(a); if (t < 0.3) { a = 1.1 * Math.sin((t / 0.3) * Math.PI) ** 2; continue; }
    const push = 150 * ease(0.3, 0.9, t) * ease(1.95, 1.45, t), drag = 0.9; v += (push - drag * v) * step; a += v * step; if (a > WIDE_OPEN) { a = WIDE_OPEN; v *= -0.09; }
  } return out;
}
const DOORS = swing(), LANDS = DOORS.findIndex((a) => a >= WIDE_OPEN) / 60;
export const ENTER = { lands: LANDS, page: 2.25, done: 3.4 }; // when the doors hit the wall, when the next page may come in, when it is all over

export class Gate {
  constructor(root) { this.root = root; this.yard = root.querySelector('.yard'); this.doors = [...root.querySelectorAll('.door')]; this.shaft = root.querySelector('.shaft'); this.blaze = root.querySelector('.blaze'); this.seam = root.querySelector('.seam'); this.shut = true; this.runs = []; }
  play(el, frames, seconds, delay = 0) { const run = el.animate(frames, { duration: seconds * 1000, delay: delay * 1000, easing: 'linear', fill: 'both' }); this.runs.push(run); return run; }
  clear() { for (const r of this.runs) r.cancel(); this.runs = []; }
  // behind: what is seen through the doorway, which comes up to full size as you walk in. quick: for someone coming back to a game that is running.
  open(behind = [], { quick = 1 } = {}) {
    this.shut = false; clearTimeout(this.gone); this.root.classList.remove('waiting');
    if (calm() || !this.yard.animate) { this.root.classList.add('through'); return Promise.resolve(); }
    this.clear(); this.root.classList.remove('through'); this.root.classList.add('opening'); const n = DOORS.length, all = (f) => DOORS.map((a, i) => f(i / 60, a)), T = (n - 1) / 60;
    this.doors.forEach((d, k) => this.play(d, all((t, a) => ({ transform: `rotateY(${((k ? -1 : 1) * a).toFixed(2)}deg)` })), T));
    this.doors.forEach((d) => this.play(d.querySelector('b'), all((t, a) => ({ opacity: (0.62 * ease(4, 62, a)).toFixed(3) })), T));
    const gap = (a) => 1 - Math.cos((a * Math.PI) / 180); // how much of the doorway is clear
    this.play(this.shaft, all((t, a) => ({ opacity: (ease(0.0, 0.16, gap(a)) * 0.95 * ease(3.0, 2.3, t)).toFixed(3), transform: `scaleX(${(0.10 + 0.90 * ease(0, 0.85, gap(a))).toFixed(3)})` })), T);
    // first standing still, then walking through
    const walk = (t) => { const x = Math.max(0, t - 1.15); return 1 + 0.50 * x ** 2.1 + 0.42 * x ** 4; }; this.play(this.yard, all((t) => ({ transform: `scale(${walk(t).toFixed(4)}) translate3d(0,${(0.35 * Math.sin(Math.max(0, t - 1.15) * 8.6) * ease(1.15, 1.6, t)).toFixed(2)}%,0)`, opacity: ease(2.62, 2.08, t).toFixed(3) })), T);
    this.play(this.blaze, all((t, a) => ({ opacity: (0.9 * ease(0.15, 1.0, gap(a)) * ease(0.9, 2.05, t) * ease(3.3, 2.15, t)).toFixed(3) })), T);
    for (const el of behind) this.play(el, all((t) => ({ transform: `scale(${(1 - 0.18 * ease(2.0, 0.5, t)).toFixed(4)})` })), T);
    for (const r of this.runs) r.playbackRate = quick;
    return new Promise((ok) => { setTimeout(ok, (ENTER.page * 1000) / quick); this.gone = setTimeout(() => { this.root.classList.add('through'); this.root.classList.remove('opening'); this.clear(); }, (T * 1000) / quick + 60); });
  }
  // Out again: the doors come to behind you.
  close() {
    if (this.shut) return; this.shut = true; clearTimeout(this.gone); this.clear(); this.root.classList.remove('through', 'opening'); if (calm() || !this.yard.animate) return;
    const n = 66, all = (f) => Array.from({ length: n + 1 }, (_, i) => f(i / 60)), at = (t) => 58 * (1 - ease(0.05, 0.86, t)) ** 1.3 + 1.2 * Math.exp(-Math.max(0, t - 0.86) * 14) * Math.abs(Math.sin(Math.max(0, t - 0.86) * 30));
    this.doors.forEach((d, k) => this.play(d, all((t) => ({ transform: `rotateY(${((k ? -1 : 1) * at(t)).toFixed(2)}deg)` })), n / 60));
    this.play(this.yard, all((t) => ({ transform: `scale(${(1 + 0.16 * (1 - ease(0, 1.05, t))).toFixed(4)})`, opacity: ease(0, 0.42, t).toFixed(3) })), n / 60);
    this.gone = setTimeout(() => this.clear(), 1200);
  }
  // Barred, with light showing round the edges, while what is behind it is got ready.
  wait(on) { this.root.classList.toggle('waiting', on); }
}
