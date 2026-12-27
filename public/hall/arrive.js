// Someone new comes in out of the dark, pushing a chair before them with its back to them, tipped on to its
// hind legs. They set it down at the table, go round it, sit, and pull it in; then they lay their sword on
// the table and bring up their cup. Everything is worked out from the time since they joined, so every
// screen sees the same person at the same step.


import { PACE_LENGTH, SEAT, THINGS, clamp, ease, flat, lerp, near, sub, unit } from '/hall/people.js';

const GAP = 0.52, BEHIND = 0.945, TIP = 0.17; // how far back the chair is set down; how far behind it its owner walks; how far it is tipped
const PUSH = 1.18, ROUND = 0.95; // metres a second, with a chair and without
const polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];
const curve = (P, u) => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [0, 1].map((i) => k[0] * P[0][i] + k[1] * P[1][i] + k[2] * P[2][i] + k[3] * P[3][i]); };
const slope = (P, u) => { const v = 1 - u, k = [3 * v * v, 6 * v * u, 3 * u * u], d = [0, 1].map((i) => k[0] * (P[1][i] - P[0][i]) + k[1] * (P[2][i] - P[1][i]) + k[2] * (P[3][i] - P[2][i])), l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; };
// A curve measured along its length, so that people keep a steady pace round the bends.
function track(P) { const at = [curve(P, 0)], len = [0]; for (let i = 1; i <= 32; i++) { at.push(curve(P, i / 32)); len.push(len[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1])); } return { total: len[32], u: (s) => { let i = 1; while (i < 32 && len[i] < s) i++; return (i - 1 + clamp((s - len[i - 1]) / (len[i] - len[i - 1]))) / 32; } }; }

export class Arrival {
  // side: which end of the table they come in from. wait: seconds until they are in sight.
  constructor(p, { side = 1, wait = 0, play = () => {} } = {}) {
    Object.assign(this, { p, side, play, t: -wait, gone: 0, stage: 'in', walked: 0, speed: PUSH, tip: TIP });
    this.girth = { stout: 0.325, coat: 0.30, broad: 0.30 }[p.c?.body] ?? 0.262; // how far out the arm hangs, past the coat
    p.roams = true; p.fade = 0; p.cupFade = 0; p.wine = 1; p.rise.x = p.rise.to = 1; p.gait = { t: 0, k: 1 }; p.lean.x = 0.16; p.start('sword', 'hold'); this.place(0);
    for (const h of p.hands) if (!h.job) { h.p.forEach((m, i) => { m.x = m.to = [0.2, 1.2, 0.42][i]; m.v = 0; }); }
  }
  get done() { return this.stage === 'done'; }
  // The way in, for wherever the seat has got to by now: people shuffle along to make room.
  ways() {
    const a = this.p.angleNow, k = this.side, end = polar(a, SEAT + GAP), from = polar(a + k * 1.04, 4.6), T = [Math.cos(a + k * 1.04) * -k, Math.sin(a + k * 1.04) * -k], inward = [-Math.sin(a), Math.cos(a)], out = [Math.cos(a) * k, Math.sin(a) * k];
    const push = [from, [from[0] + T[0] * 1.5, from[1] + T[1] * 1.5], [end[0] - inward[0] * 1.5, end[1] - inward[1] * 1.5], end], seat = polar(a, SEAT), spot = (x, z) => [seat[0] + out[0] * x + inward[0] * z, seat[1] + out[1] * x + inward[1] * z];
    return { push, round: [spot(0, -GAP - BEHIND), spot(1.16, -1.52), spot(1.12, -0.04), spot(0, 0)], inward, out, a };
  }
  // One matrix for the chair: where it stands, the way it faces, how far it is tipped back.
  chair(at, face) {
    const c = Math.cos(this.tip), s = Math.sin(this.tip), [fx, fz] = face, hind = -0.245; // it turns about the feet of its hind legs
    const y = [-fx * s, c, -fz * s], z = [fx * c, s, fz * c], foot = [at[0] + fx * hind, 0, at[1] + fz * hind];
    this.p.chairAt = new Float32Array([fz, 0, -fx, 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, foot[0] - z[0] * hind, foot[1] - z[1] * hind, foot[2] - z[2] * hind, 1]);
  }
  place() {
    const p = this.p, w = this.ways();
    if (this.stage === 'in' || this.stage === 'set') {
      const T = track(w.push), u = T.u(this.stage === 'in' ? this.gone : T.total), at = curve(w.push, u), f = this.stage === 'in' ? slope(w.push, Math.min(u, 0.999)) : w.inward; this.total = T.total;
      this.chair(at, f); this.faces = f; p.put(at[0] - f[0] * BEHIND, at[1] - f[1] * BEHIND, f);
      // the right hand has hold of the chair by its nearer post
      const m = p.chairAt, h = [-0.25, 1.13, -0.315], q = [0, 1, 2].map((i) => m[i] * h[0] + m[4 + i] * h[1] + m[8 + i] * h[2] + m[12 + i]), l = p.local(q); this.grip = l;
      const fwd = unit([0.42, 0.10, 1]), back = unit([0.62, 0.72, -0.34]); p.hold = { p: [-l[0] - fwd[0] * 0.075 + 0.030, l[1] - 0.24 - 0.004, l[2] - 0.1 - fwd[2] * 0.075 - 0.036], f: fwd, u: unit(sub(back, fwd.map((v) => v * (back[0] * fwd[0] + back[1] * fwd[1] + back[2] * fwd[2])))), c: 1.0, i: 1.0, t: 0.75, e: [0.5, -0.9, -0.2] };
    } else {
      this.chair(polar(w.a, SEAT + GAP * this.back), w.inward);
      const T = track(w.round), u = T.u(this.stage === 'round' ? this.gone : T.total), at = curve(w.round, u); this.total = T.total;
      if (this.stage === 'round') { const d = slope(w.round, clamp(u, 0.001, 0.999)), k = 0.75 * ease(0, 0.12, u) * ease(1, 0.72, u), g = [w.inward[0] + d[0] * k, w.inward[1] + d[1] * k]; p.put(at[0], at[1], g); } else p.sit(w.a, SEAT);
    }
  }
  step(h, hurry = 1) {
    const p = this.p; h *= hurry; this.t += h; if (this.t < 0) { p.fade = 0; return; } p.fade = Math.min(1, p.fade + h * 2.5); const left = (v, stop) => Math.max(0.12, Math.min(v, Math.sqrt(2 * stop * Math.max(0, this.total - this.gone)))); let v = 0;
    const next = (stage) => { this.stage = stage; this.since = this.t; this.gone = 0; };
    this.back = 1; if (this.stage === 'in') { this.place(); v = left(PUSH, 0.9); this.gone += v * h; if (this.gone >= this.total - 0.004) { next('set'); this.play('stone', { gain: 0.35, rate: 0.75 }); } if (this.t > (this.scraped ?? 0)) { this.scraped = this.t + 1.1; this.play('scrape', { gain: 0.32 }); } }
    else if (this.stage === 'set') { this.tip = TIP * (1 - ease(0, 0.42, this.t - this.since)); this.place(); if (this.t - this.since > 0.6) { this.tip = 0; next('round'); } }
    else if (this.stage === 'round') { this.place(); v = left(ROUND, 0.8); this.gone += v * h; if (this.gone >= this.total - 0.004) next('sit'); }
    else if (this.stage === 'sit') { p.rise.to = 0; this.back = ease(0.18, 0.9, p.rise.x); this.place(); if (p.rise.x < 0.5) p.roams = false; if (p.rise.x < 0.02 && this.t - this.since > 1.2) { next('settle'); p.drop('sword'); this.play('creak', { gain: 0.22 }); } }
    else if (this.stage === 'settle') { this.back = 0; this.place(); const s = this.t - this.since; if (s > 0.75 && !this.cup && !p.busy(1)) { this.cup = true; p.start('cup', 'fetch'); } if (this.cup) p.cupFade = Math.min(1, p.cupFade + h * 5); if (s > 2.6 && !p.busy(1) && !p.busy(0)) { this.stage = 'done'; p.chairAt = null; p.gait = null; p.cupFade = 1; } }
    // the sword rides at the shoulder on the way in, well clear of the chair, and comes round to the front as they sit
    const j = p.hands[0].job; if (j?.name === 'sword' && j.stage === 'hold') { const k = this.stage === 'settle' ? 1 : this.stage === 'sit' ? ease(0.75, 0.1, p.rise.x) : 0, H = THINGS.sword.hold, o = p.extra?.out ?? 0; /* a thick fur holds it further off */ j.at = { p: lerp([CARRY.p[0] + o * 0.8, CARRY.p[1], CARRY.p[2] + o * 0.7], [H.p[0], H.p[1], H.p[2] + o], k), q: near(CARRY.q, H.q, k) }; }
    this.speed = v; p.gait && (p.gait.t += (v * h) / PACE_LENGTH, p.gait.k += (clamp(v / 1.0) - p.gait.k) * (1 - Math.exp(-h * 9)));
  }
  // What the hands and the back are doing meanwhile. h: how long since the last look.
  direct() {
    const p = this.p, t = this.t - (this.since ?? 0), swing = p.gait ? Math.cos(2 * Math.PI * (p.gait.t - 0.02)) * p.gait.k : 0; if (this.stage !== 'settle' && this.stage !== 'sit') p.rise.to = 1;
    if (this.stage === 'in' || (this.stage === 'set' && t < 0.45)) { p.leanTo = this.stage === 'in' ? 0.30 : 0.18; const H = p.hands[1]; p.hand(1, p.hold, 24); if (this.stage === 'in' && this.t < 0.2) p.hold.p.forEach((x, i) => { H.p[i].x = x; H.p[i].v = 0; }); }
    else if (this.stage === 'set' || this.stage === 'round') { p.leanTo = 0.08; p.hand(1, { ...SIDE, p: [this.girth, SIDE.p[1] + 0.02 * Math.abs(swing), SIDE.p[2] + 0.15 * swing] }, 7); }
    else if (this.stage === 'sit') { p.leanTo = 0.10 + 0.62 * p.rise.x * (1 - p.rise.x) * 4; p.hand(1, p.rise.x > 0.4 ? { ...SIDE, p: [this.girth, SIDE.p[1], SIDE.p[2]] } : 'table', 6); }
    else { p.leanTo = 0.10; if (!this.cup) p.hand(1, HIP, 8); else p.hand(1, 'table', 6); p.hand(0, 'table', 6); }
    p.mood = this.stage === 'settle' ? 'warm' : 'calm';
  }
}
const CARRY = { p: [0.285, 1.13, 0.15], q: flat([-0.06, -1, 0.34], [0, 0, 1]) };
const SIDE = { p: [0.255, 0.735, 0.03], f: unit([0.02, -1, 0.16]), u: unit([1, 0.02, 0.06]), c: 0.34, t: 0.25, e: [0.7, -0.3, -0.7] }, HIP = { p: [0.30, 0.92, 0.05], f: unit([0.05, -0.5, 1]), u: unit([1, 0.1, 0]), c: 0.5, t: 0.3, e: [0.6, -0.2, -0.8] };
