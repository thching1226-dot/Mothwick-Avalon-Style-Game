// Someone new comes in out of the dark, pushing a chair before them with its back to them, tipped on to its
// hind legs. They set it down at the table, go round it, sit, and pull it in; then they lay their sword on
// the table and bring up their cup. Everything is worked out from the time since they joined, so every
// screen sees the same person at the same step.


import { HANDS, PACE_LENGTH, SEAT, THINGS, clamp, ease, flat, lerp, near, sub, unit } from '/hall/people.js';

const GAP = 0.57, BEHIND = 0.965, TIP = 0.17; // how far back the chair is set down; how far behind it its owner walks; how far it is tipped
const PUSH = 1.2, ROUND = 1.08; // metres a second, with a chair and without
export const EVERY = 3.7, LASTS = 14; // seconds between two people coming in at the same end of the table; the longest anyone takes to be seated
const TIGHT = (Math.PI / 9) * 0.985; // as close together as chairs ever stand
const polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];
const curve = (P, u) => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [0, 1].map((i) => k[0] * P[0][i] + k[1] * P[1][i] + k[2] * P[2][i] + k[3] * P[3][i]); };
const slope = (P, u) => { const v = 1 - u, k = [3 * v * v, 6 * v * u, 3 * u * u], d = [0, 1].map((i) => k[0] * (P[1][i] - P[0][i]) + k[1] * (P[2][i] - P[1][i]) + k[2] * (P[3][i] - P[2][i])), l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; };
// A curve measured along its length, so that people keep a steady pace round the bends.
function track(P) { const at = [curve(P, 0)], len = [0]; for (let i = 1; i <= 32; i++) { at.push(curve(P, i / 32)); len.push(len[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1])); } return { total: len[32], u: (s) => { let i = 1; while (i < 32 && len[i] < s) i++; return (i - 1 + clamp((s - len[i - 1]) / (len[i] - len[i - 1]))) / 32; } }; }

export class Arrival {
  // side: which end of the table they come in from. wait: seconds until they are in sight.
  constructor(p, { side = 1, wait = 0, play = () => {} } = {}) {
    Object.assign(this, { p, side, play, t: -wait, gone: 0, stage: 'in', speed: PUSH, tip: TIP, back: 1 });
    this.girth = { stout: 0.335, coat: 0.31, broad: 0.312 }[p.c?.body] ?? 0.298; // how far out the arm hangs, past the coat
    p.hip = this.girth > 0.3 ? 0.05 : 0; this.belt = { ...HANDS.belt, p: [HANDS.belt.p[0] + p.hip, HANDS.belt.p[1], HANDS.belt.p[2]] };
    p.roams = true; p.fade = 0; p.cupFade = 0; p.wine = 1; p.rise.x = p.rise.to = 1; p.gait = { t: 0, k: 1 }; p.lean.x = 0.16; p.start('sword', 'hold'); 
    this.place(); this.carries(); for (let i = 0; i < 45; i++) { this.direct(); p.update(1 / 30); } // both hands are where they belong before anyone sees them
  }
  get done() { return this.stage === 'done'; }
  // Is there a chair on the floor, or about to be, that nobody is sitting on yet? Then it stays where it is.
  get planted() { return this.stage === 'in' ? this.total - this.gone < 1.3 : /set|round|sit/.test(this.stage); }
  // The way in, for wherever the seat has got to by now: people shuffle along to make room.
  ways() {
    const a = this.p.angleNow, k = this.side, end = polar(a, SEAT + GAP), from = polar(a + k * 1.04, 4.6), T = [Math.cos(a + k * 1.04) * -k, Math.sin(a + k * 1.04) * -k], inward = [-Math.sin(a), Math.cos(a)], out = [Math.cos(a) * k, Math.sin(a) * k];
    const push = [from, [from[0] + T[0] * 1.5, from[1] + T[1] * 1.5], [end[0] - inward[0] * 1.5, end[1] - inward[1] * 1.5], end], seat = polar(a, SEAT), spot = (x, z) => [seat[0] + out[0] * x + inward[0] * z, seat[1] + out[1] * x + inward[1] * z];
    return { push, round: [spot(0, -GAP - BEHIND), spot(1.18, -1.5), spot(1.34, 0.2), spot(0, 0)], inward, out, a };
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
      const fwd = unit([0.42, 0.10, 1]), back = unit([0.62, 0.72, -0.34]); p.hold = { p: [-l[0] - fwd[0] * 0.075 + 0.032, l[1] - 0.24 - 0.004, l[2] - 0.1 - fwd[2] * 0.075 - 0.040], f: fwd, u: unit(sub(back, fwd.map((v) => v * (back[0] * fwd[0] + back[1] * fwd[1] + back[2] * fwd[2])))), c: 0.98, i: 0.98, t: 0.68, e: [0.5, -0.9, -0.2] };
    } else {
      this.chair(polar(w.a, SEAT + GAP * this.back), w.inward);
      const T = track(w.round), u = T.u(this.stage === 'round' ? this.gone : T.total), at = curve(w.round, u); this.total = T.total;
      if (this.stage === 'round') { const d = slope(w.round, clamp(u, 0.001, 0.999)), k = 1.4 * ease(0, 0.2, u) * ease(0.74, 0.45, u), g = [w.inward[0] + d[0] * k, w.inward[1] + d[1] * k]; p.put(at[0], at[1], g); if (p.gait) p.gait.aside = Math.atan2(d[0] * p.l[0] + d[1] * p.l[2], d[0] * p.f[0] + d[1] * p.f[2]); } // turned the way they are going, as far as there is room; then sideways between chair and table else p.sit(w.a, SEAT);
    }
  }
  step(h, hurry = 1) {
    const p = this.p; h *= hurry; this.t += h; if (this.t < 0) { p.fade = 0; return; } if (!p.leaving) p.fade = Math.min(1, p.fade + h * 2.5);
    // nobody sets off, or stops, all at once
    const pace = (most, stop) => Math.max(0.12, Math.min(most, this.speed + 1.7 * h, Math.sqrt(2 * stop * Math.max(0, this.total - this.gone)))); let v = 0;
    const next = (stage) => { this.stage = stage; this.since = this.t; this.gone = 0; };
    this.back = 1; if (this.stage === 'in') { this.place(); v = pace(PUSH, 0.9); this.gone += v * h; if (this.gone >= this.total - 0.004) { next('set'); this.play('stone', { gain: 0.35, rate: 0.75 }); } if (this.t > (this.scraped ?? 0)) { this.scraped = this.t + 1.1; this.play('scrape', { gain: 0.32 }); } }
    else if (this.stage === 'set') { this.tip = TIP * (1 - ease(0, 0.4, this.t - this.since)); this.place(); if (this.t - this.since > 0.5) { this.tip = 0; next('round'); } }
    else if (this.stage === 'round') { this.place(); v = pace(ROUND, 0.8); this.gone += v * h; if (this.gone >= this.total - 0.004) { next('sit'); p.roams = false; } }
    else if (this.stage === 'sit') { p.rise.to = 0; this.back = ease(0.05, 0.72, p.rise.x); this.place(); if (p.rise.x < 0.02 && this.t - this.since > 1.2) { next('settle'); p.drop('sword'); this.play('creak', { gain: 0.22 }); } }
    else if (this.stage === 'settle') { this.back = 0; this.place(); const s = this.t - this.since; if (s > 0.45 && !this.cup && !p.busy(1)) { this.cup = true; p.start('cup', 'fetch'); } if (this.cup && s > 0.75) p.cupFade = Math.min(1, p.cupFade + h * 5); if (s > 2.4 && !p.busy(1) && !p.busy(0)) { this.stage = 'done'; p.chairAt = null; p.gait = null; p.cupFade = 1; } }
    this.carries();
    this.speed = v; p.gait && (p.gait.t += (v * h) / PACE_LENGTH, p.gait.k += (clamp(v / 1.0) - p.gait.k) * (1 - Math.exp(-h * 9)));
  }
  // The sword rides at the shoulder on the way in, well clear of the chair, and comes round to the front before they are beside anybody
  carries() {
    const p = this.p, j = p.hands[0].job; if (j?.name === 'sword' && j.stage === 'hold') { const k = this.stage === 'settle' ? 1 : this.stage === 'sit' ? 0.65 + 0.35 * ease(0.75, 0.1, p.rise.x) : this.stage === 'round' ? 0.65 * ease(0.62, 0.92, this.gone / this.total) : 0, H = THINGS.sword.hold, o = p.extra?.out ?? 0; /* a thick fur holds it further off */ j.at = { p: lerp([CARRY.p[0] + o * 0.8, CARRY.p[1], CARRY.p[2] + o * 0.7], [H.p[0], H.p[1], H.p[2] + o], k), q: near(CARRY.q, H.q, k) }; }
  }
  // What the hands and the back are doing meanwhile. h: how long since the last look.
  direct() {
    const p = this.p, t = this.t - (this.since ?? 0), swing = p.gait ? Math.cos(2 * Math.PI * (p.gait.t - 0.02)) * p.gait.k : 0; if (this.stage !== 'settle' && this.stage !== 'sit') p.rise.to = 1;
    if (this.stage === 'in' || (this.stage === 'set' && t < 0.45)) { p.leanTo = this.stage === 'in' ? 0.26 : 0.16; p.hand(1, p.hold, 16); }
    else if (this.stage === 'set' || this.stage === 'round') { p.leanTo = 0.08; const wide = p.gait ? 0.07 * Math.sin(p.gait.aside ?? 0) ** 2 * p.gait.k : 0; p.tight = this.stage === 'round' && this.gone > this.total * 0.72; if (p.tight) p.hand(1, this.belt, 7); else p.hand(1, { ...SIDE, p: [this.girth + wide, SIDE.p[1] + 0.02 * Math.abs(swing), SIDE.p[2] + 0.15 * swing] }, 7); }
    else if (this.stage === 'sit') { p.leanTo = 0.10 + 0.62 * p.rise.x * (1 - p.rise.x) * 4; p.hand(1, p.hip ? { ...this.belt, p: [this.belt.p[0] + 0.035 * ease(0.03, 0.3, p.rise.x), this.belt.p[1], this.belt.p[2]] } : this.belt, 8); }
    else { p.leanTo = 0.10; p.hand(1, this.cup ? 'table' : this.belt, 8); p.hand(0, 'table', 6); }
    p.mood = this.stage === 'settle' ? 'warm' : 'calm';
  }
}
const CARRY = { p: [0.298, 1.13, 0.15], q: flat([-0.06, -1, 0.34], [0, 0, 1]) };
const SIDE = { p: [0.255, 0.735, 0.03], f: unit([0.02, -1, 0.16]), u: unit([1, 0.02, 0.06]), c: 0.34, t: 0.25, e: [0.7, -0.3, -0.7] };

// Whose chair belongs where. Someone new sits down at whichever end has fewer people (rooms.js says which), so those who are already
// there can stay put; once a game begins the ring is closed up evenly.
export function lay(people, even) {
  const n = people.length, mid = (n - 1) / 2, left = people.filter((p) => p.side < 0).length, c = even ? mid : clamp(left - 0.5, Math.max(mid - 0.5, n - 5.5), Math.min(mid + 0.5, 4.5)), gap = Math.min(Math.PI / 6, Math.PI / 2 / Math.max(c, n - 1 - c, 1));
  people.forEach((p, i) => { p.angleTo = (i - c) * gap; p.order = i; p.gap = Math.max(gap, 0.35); });
}
// May the next one come in yet? Not while the one before them at that end is still outside or only just on the way, nor, when somebody has
// left and everyone has further to go, before the one beside them has moved up.
export function mayCome(people, i, t) {
  const p = people[i], q = people[i - p.side]; if (!q || q.side !== p.side) return true; if (q.waits || t < q.from + EVERY) return false;
  return (q.angleNow - p.angleTo) * p.side + TIGHT < 0.36;
}
// People shuffle along to make room, a hitch of the chair at a time: never while there is an empty chair to be walked round, and never into
// anybody beside them. still: nobody moves just now, because someone is only just leaving.
export function shuffle(people, h, t, still) {
  people.forEach((p, i) => {
    const A = p.arrival; if (p.waits) { p.angleNow = p.angleTo; return; } if (A?.planted) { p.veer = 0; return; }
    const l = people[i - 1], r = people[i + 1], stands = (q, inner) => q && !q.waits && (inner || !q.arrival || q.arrival.planted || q.arrival.stage === 'settle'); // someone still walking in keeps clear by themselves
    const lo = stands(l, !A || A.side > 0) ? l.angleNow + TIGHT : -9, hi = stands(r, !A || A.side < 0) ? r.angleNow - TIGHT : 9, to = A?.stage === 'in' ? Math.max(lo, Math.min(hi, p.angleTo)) : clamp(p.angleTo, Math.min(lo, p.angleNow), Math.max(hi, p.angleNow)), off = to - p.angleNow;
    if ((Math.abs(off) < 1e-4 && !p.veer) || (still && !A)) return;
    if (A?.stage === 'in') { // on foot and out in the open they bear round to it, no faster than a person walks sideways
      const most = 0.8 / Math.max(1, Math.hypot(p.m[12], p.m[14])), go = clamp(off * 2.5, -most, most) * ease(1.3, 2, A.total - A.gone); p.veer = (p.veer ?? 0) + (go - (p.veer ?? 0)) * Math.min(1, h * 6); p.angleNow += p.veer * h; return;
    }
    const go = clamp(off * 2.5, -0.24, 0.24) * (0.5 + 0.5 * Math.sin(t * 5.2 + p.order) ** 2);
    p.angleNow += Math.abs(go * h) > Math.abs(off) ? off : go * h; if (!A) p.sit(p.angleNow, SEAT);
  });
  people.forEach((p, i) => { const near_ = (q) => (q && !q.waits ? Math.abs(q.angleNow - p.angleNow) : 9); p.reach = clamp(Math.min(near_(people[i - 1]), near_(people[i + 1])), 0.35, p.gap); });
}
