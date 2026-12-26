// Everything that moves on screen, apart from the films.
//
// Two rules keep it smooth on any phone. Only position, size and opacity ever
// change, because those are handled by the graphics chip without laying the page
// out again. And each movement is worked out in full before it starts, then
// handed to the browser to play, so a busy moment in the game can't make it
// stutter. The movements are damped springs, solved exactly: things speed up,
// settle, and can be caught and sent back halfway.

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let busy = 0, waiting = [];
export const moving = () => busy > 0;
// Resolves once nothing is moving: heavy work, like setting up a film, waits for this.
export const settled = () => (busy ? new Promise((ok) => waiting.push(ok)) : Promise.resolve());
const done = () => {
  if (--busy) return;
  const list = waiting;
  waiting = [];
  for (const ok of list) ok();
};

// How far a spring still has to go at time t, having started 1 away and moving at speed v.
export function spring(t, { stiffness = 260, damping = 30, v = 0 } = {}) {
  const w = Math.sqrt(stiffness), z = damping / (2 * w);
  if (z < 0.999) {
    const d = w * Math.sqrt(1 - z * z);
    return Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w + v) / d) * Math.sin(d * t));
  }
  return Math.exp(-w * t) * (1 + (w + v) * t);
}

const place = ({ x = 0, y = 0, scale = 1 }) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)${scale === 1 ? '' : ` scale(${scale.toFixed(4)})`}`;
// Where something is right now, even in the middle of a movement.
export function now(el) {
  const s = getComputedStyle(el), m = s.transform === 'none' ? null : s.transform.match(/-?[\d.e-]+/g).map(Number);
  return m ? { x: m.length > 6 ? m[12] : m[4], y: m.length > 6 ? m[13] : m[5], scale: m[0], opacity: +s.opacity } : { x: 0, y: 0, scale: 1, opacity: +s.opacity };
}

// Move something from where it is (or from `from`) to `to`. Resolves true if it got there,
// or false if another movement took over first.
export function glide(el, to, { from = now(el), delay = 0, ...feel } = {}) {
  const a = { x: 0, y: 0, scale: 1, opacity: 1, ...from }, b = { x: 0, y: 0, scale: 1, opacity: 1, ...to };
  el.motion?.cancel();
  const rest = () => { el.style.transform = b.x || b.y || b.scale !== 1 ? place(b) : ''; el.style.opacity = b.opacity === 1 ? '' : b.opacity; };
  if (calm() || !el.animate || !el.isConnected) { rest(); return Promise.resolve(true); }
  const keys = [], step = 1 / 60;
  for (let t = 0; t < 1.5; t += step) {
    const k = spring(t, feel);
    if (t > 0.05 && Math.abs(k) < 0.0015 && Math.abs(spring(t + step, feel)) < 0.0015) break;
    const at = (n) => b[n] + (a[n] - b[n]) * k;
    keys.push({ transform: place({ x: at('x'), y: at('y'), scale: at('scale') }), opacity: Math.min(1, Math.max(0, at('opacity'))) });
  }
  keys.push({ transform: place(b), opacity: b.opacity });
  busy++;
  const run = (el.motion = el.animate(keys, { duration: (keys.length - 1) * step * 1000, delay, easing: 'linear', fill: 'both' }));
  return new Promise((ok) => {
    run.onfinish = () => { rest(); run.oncancel = null; run.cancel(); if (el.motion === run) el.motion = null; done(); ok(true); };
    run.oncancel = () => { done(); ok(false); };
  });
}
export const FEEL = {
  sheet: { stiffness: 300, damping: 33 }, // a heavy panel on a good hinge
  leave: { stiffness: 620, damping: 50 }, // out of the way quickly
  enter: { stiffness: 240, damping: 30 },
  veil: { stiffness: 70, damping: 17 }, // the lights going down
};

// A dialog that slides, can be swiped away, and never blocks what comes next.
export class Popup {
  constructor(dialog, { onClose } = {}) {
    this.dialog = dialog; this.shade = dialog.querySelector('.shade'); this.panel = dialog.querySelector('.panel'); this.body = dialog.querySelector('.body');
    this.onClose = onClose; this.up = false;
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.hide(); });
    dialog.addEventListener('scroll', () => { dialog.scrollTop = dialog.scrollLeft = 0; });
    dialog.addEventListener('close', () => { if (this.up) { this.up = false; this.onClose?.(); } }); // some browsers insist on closing at once
    this.shade.addEventListener('click', () => this.hide());
    this.grip();
  }
  // On a wide screen it appears in place. On a phone it comes up from the bottom edge, under your thumb.
  away() { return matchMedia('(min-width: 48rem)').matches ? { y: 28, scale: 0.97, opacity: 0 } : { y: this.panel.offsetHeight + 24 }; }
  show() {
    const from = this.dialog.open ? undefined : null;
    // Safari follows whatever takes the focus, and would drag the whole pop-up out of place after a button that is
    // still below the screen. So the panel itself takes it, and nothing is allowed to scroll but what is inside.
    if (from === null) { this.dialog.showModal(); this.panel.focus({ preventScroll: true }); this.dialog.scrollTop = 0; }
    this.up = true;
    glide(this.shade, { opacity: 1 }, { ...(from === null && { from: { opacity: 0 } }), ...FEEL.sheet });
    return glide(this.panel, {}, { ...(from === null && { from: this.away() }), ...FEEL.sheet });
  }
  async hide(v = 0) {
    if (!this.up) return;
    this.up = false;
    this.onClose?.();
    glide(this.shade, { opacity: 0 }, FEEL.leave);
    const there = await glide(this.panel, this.away(), { ...FEEL.leave, v });
    if (there && !this.up) { this.dialog.close(); this.panel.style.transform = this.panel.style.opacity = ''; }
  }
  // Take hold of the top of the panel and throw it down to close it.
  grip() {
    let hold = null;
    const { panel, shade } = this;
    panel.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.grip') || e.button || matchMedia('(min-width: 48rem)').matches) return;
      const at = now(panel).y;
      panel.motion?.cancel(); shade.motion?.cancel();
      hold = { id: e.pointerId, from: e.clientY - at, y: at, v: 0, t: e.timeStamp, tall: panel.offsetHeight };
      panel.style.transform = place({ y: at });
      try { panel.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
    });
    panel.addEventListener('pointermove', (e) => {
      if (!hold || e.pointerId !== hold.id) return;
      const raw = e.clientY - hold.from, y = raw < 0 ? -12 * (1 - Math.exp(raw / 60)) : raw, dt = Math.max(1, e.timeStamp - hold.t), keep = Math.exp(-dt / 35);
      hold.v = hold.v * keep + ((y - hold.y) / dt) * (1 - keep); hold.y = y; hold.t = e.timeStamp;
      panel.style.transform = place({ y });
      shade.style.opacity = Math.max(0, 1 - Math.max(0, y) / hold.tall);
    });
    const drop = (e) => {
      if (!hold || e.pointerId !== hold.id) return;
      const { y, tall } = hold, v = hold.v * Math.exp(-Math.max(0, e.timeStamp - hold.t) / 45); // a finger that has stopped isn't throwing anything
      hold = null;
      if (e.type === 'pointerup' && (v > 0.55 || (y > tall * 0.33 && v > -0.2))) return this.hide((-v * 1000) / Math.max(60, tall + 24 - y)); // it keeps the speed you threw it at
      glide(shade, { opacity: 1 }, FEEL.sheet);
      glide(panel, {}, { ...FEEL.sheet, v: y ? (v * 1000) / Math.max(40, y) : 0 });
    };
    panel.addEventListener('pointerup', drop);
    panel.addEventListener('pointercancel', drop);
  }
}

// Trade one screen for the next. The old one drifts the way the game is going, and the new one follows it in.
export function trade(old, box, next, layer, way = 1) {
  if (calm() || !next) return Promise.resolve();
  if (old && box) {
    const ghost = document.createElement('div');
    ghost.className = 'ghost';
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = `top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px`;
    ghost.append(old);
    layer.append(ghost);
    glide(ghost, { x: -18 * way, opacity: 0 }, { from: {}, ...FEEL.leave }).then(() => ghost.remove());
  }
  return glide(next, {}, { from: { x: 26 * way, opacity: 0 }, delay: old && box ? 50 : 0, ...FEEL.enter });
}
