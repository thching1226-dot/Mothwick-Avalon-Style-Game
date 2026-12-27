// The people round the table: a skeleton each, muscles made of springs, and a
// small vocabulary of things to do with their hands.

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qr = (q, v) => { const x = q[1] * v[2] - q[2] * v[1] + q[3] * v[0], y = q[2] * v[0] - q[0] * v[2] + q[3] * v[1], z = q[0] * v[1] - q[1] * v[0] + q[3] * v[2]; return [v[0] + 2 * (q[1] * z - q[2] * y), v[1] + 2 * (q[2] * x - q[0] * z), v[2] + 2 * (q[0] * y - q[1] * x)]; };
const qc = (q) => [-q[0], -q[1], -q[2], q[3]], turn = (axis, a) => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
export const BONES = 29, TOP = 0.98, SEAT = 2.08, TORCHES = 8; // bones in a person, height of the table, how far out the chairs stand
// the turn that carries three upright directions onto three others
function frame(a, b) {
  const m = [0, 1, 2].map((r) => [0, 1, 2].map((c) => b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c])), t = m[0][0] + m[1][1] + m[2][2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]; } else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]; } else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]; }
  return q;
}
const near = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i] * s - v) * t), l = Math.hypot(...q); return q.map((v) => v / l); };

// Reaching, as people do it: a slow start, a slow finish, and no jerk in between.
export const glideTo = (x) => { const t = clamp(x); return t * t * t * (10 - 15 * t + 6 * t * t); };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Chance that comes out the same on every screen that starts from the same seed.
export function dice(seed) { let s = (typeof seed === 'string' ? [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) : seed | 0) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Walking. The foot that is down stays put while the body goes over it, for a bit more than half of each stride; then it is picked up, folded
// under, and swung through to be set down in front, already moving back at the speed of the floor. The hip and knee are worked out from that.
export const PACE_LENGTH = 1.1; // metres in one stride
const DOWN = 0.57, THIGH = 0.43, SHIN = 0.48, HIPS = 0.878;
export const step = (t) => { // where the foot is, ahead of the hip and above the floor
  t -= Math.floor(t); const front = 0.29, rear = front - PACE_LENGTH * DOWN; if (t < DOWN) return [front - PACE_LENGTH * t, 0];
  const u = (t - DOWN) / (1 - DOWN), v = -PACE_LENGTH * (1 - DOWN), u2 = u * u, u3 = u2 * u; return [(2 * u3 - 3 * u2 + 1) * rear + (u3 - 2 * u2 + u) * v + (3 * u2 - 2 * u3) * front + (u3 - u2) * v, 0.115 * Math.sin(Math.PI * u ** 0.8) ** 1.5];
};
export const stride = (t, ahead = 1) => { // how far the thigh swings forward, and the knee folds. ahead: less than 1 for someone going partly sideways
  const s = step(t), x = s[0] * ahead, y = s[1], h = HIPS - 0.016 * Math.cos(4 * Math.PI * t) - y, d = Math.min(Math.hypot(x, h), (THIGH + SHIN) * 0.998); return [Math.atan2(x, h) + Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1)), Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1))];
};

// A joint under muscle: pulled toward where it wants to be, slowed by its own drag.
export class Muscle {
  constructor(x = 0, rate = 7, drag = 0.95) { this.x = x; this.v = 0; this.to = x; this.rate = rate; this.drag = drag; }
  // Solved exactly rather than step by step, so it moves the same at 20 pictures a second as at 120, and can never fly off.
  step(h) {
    const w = this.rate, z = Math.min(this.drag, 0.9999), y = this.x - this.to, v = this.v; if (!w) { this.x += v * h; return this.x; }
    const d = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * h), c = Math.cos(d * h), s = Math.sin(d * h) / d;
    this.x = this.to + e * (y * c + (v + z * w * y) * s); this.v = e * (v * c - (z * w * v + w * w * y) * s); return this.x;
  }
}
// One muscle that follows another. A single spring starts with a jerk; a person's arm gathers speed, is fastest half way, and slows down again.
class Reach {
  constructor(x = 0) { this.a = new Muscle(x, 9, 0.999); this.b = new Muscle(x, 9, 0.999); this.to = x; }
  get x() { return this.b.x; }
  get v() { return this.b.v; }
  // most: as fast as this can go
  step(h, rate, most) { const { a, b } = this, x = a.x; a.rate = b.rate = rate * 1.65; a.to = this.to; a.step(h); if (Math.abs(a.x - x) > most * h) { a.v = Math.sign(a.x - x) * most; a.x = x + a.v * h; } b.to = a.x; return b.step(h); }
  // Carried there by something else; whatever comes next goes on from here.
  put(x, h, most) { const v = clamp((x - this.b.x) / Math.max(h, 1e-3), -most, most); this.a.x = this.b.x = this.to = x; this.a.v = this.b.v = v * 0.5; }
  shift(d) { this.a.x += d; this.b.x += d; this.to += d; }
  hold(x) { for (const m of [this.a, this.b]) { m.x = m.to = x; m.v = 0; } this.to = x; }
}

// Where a left hand goes. p: wrist, f: where the fingers point, u: which way the back of the hand faces,
// over: the hand is lifted first, over what lies on the table. c: how far the fingers curl, i: the first finger, if different, t: the thumb. Right hands are the mirror image.
export const HANDS = {
  table: { p: [0.205, 1.018, 0.375], f: [-0.3, -0.03, 1], u: [0.06, 1, 0.04], c: 0.22 },
  table2: { p: [0.195, 1.018, 0.37], f: [-0.46, -0.03, 1], u: [0.1, 1, 0.05], c: 0.34 },
  wide: { p: [0.236, 1.018, 0.375], f: [-0.14, -0.03, 1], u: [0.05, 1, 0.04], c: 0.26 }, // for someone broad
  fist: { p: [0.2, 1.036, 0.4], f: [-0.3, 0, 1], u: [0.15, 1, 0], c: 1, t: 0.8 },
  clasp: { p: [0.087, 1.09, 0.33], f: [-0.26, 0.42, 0.86], u: [0.94, 0.22, 0.18], c: 0.1, t: 0.1, e: [0.75, -1, 0.2], pair: 1 },
  pray: { p: [0.061, 1.12, 0.315], f: [-0.17, 0.88, 0.42], u: [0.97, 0.12, 0.2], c: 0.06, t: 0.05, e: [0.75, -1, 0.2], pair: 1 },
  chin: { p: [0.062, 1.182, 0.178], f: [-0.2, 1, -0.16], u: [0.3, 0.12, 0.95], c: 0.86, t: 0.4, b: 1, e: [0.4, -1, 0.35] },
  cheek: { p: [0.128, 1.235, 0.125], f: [-0.14, 1, -0.1], u: [0.95, 0.12, 0.35], c: 0.62, t: 0.2, b: 1, e: [0.45, -1, 0.4] },
  mouth: { p: [0.085, 1.235, 0.215], f: [-0.42, 0.86, -0.28], u: [0.34, 0.25, 0.95], c: 0.5, t: 0.3, b: 1, e: [0.45, -0.9, 0.3] },
  // For: a hand put up from the elbow, which stays low and in front, the way people do at a table. Three ways of doing it.
  aye: { p: [0.225, 1.335, 0.285], f: [0.05, 1, 0.10], u: [0.30, 0.10, -1], c: 0.13, t: 0.12, e: [0.35, -1, 0.1] },
  aye2: { p: [0.255, 1.39, 0.235], f: [0.12, 1, 0.06], u: [0.16, 0.08, -1], c: 0.09, t: 0.1, e: [0.45, -1, 0.05] },
  aye3: { p: [0.205, 1.31, 0.30], f: [0.0, 1, 0.16], u: [0.42, 0.16, -0.95], c: 0.98, i: 0.08, t: 0.85, e: [0.35, -1, 0.1] }, // one finger up
  // Against: a flat hand pressed down on the air, or waved from side to side over the table.
  nay: { p: [0.195, 1.135, 0.40], f: [-0.22, 0.20, 1], u: [0.16, 1, -0.16], c: 0.10, t: 0.12, e: [0.55, -0.9, -0.1] },
  wave: { p: [0.19, 1.105, 0.405], f: [-0.26, 0.12, 1], u: [0.10, 1, -0.06], c: 0.14, t: 0.15, e: [0.6, -0.8, -0.2] },
  hang: { p: [0.268, 0.765, 0.075], f: [0.0, -1, 0.16], u: [1, 0.0, -0.18], c: 0.36, t: 0.25, e: [0.25, -0.2, -1] }, // the free hand of someone on their feet
  beat: { p: [0.17, 1.15, 0.35], f: [-0.2, 0.42, 1], u: [0.62, 0.75, -0.25], c: 0.34, i: 0.12 },
  beat2: { p: [0.2, 1.11, 0.375], f: [-0.28, 0.1, 1], u: [0.6, 0.8, 0], c: 0.3, i: 0.15 },
  over: { p: [0.15, 1.24, 0.32], f: [-0.15, 0.25, 1], u: [0.75, 0.62, 0], c: 0.25, e: [0.15, -1, 0] }, // drawn back above whatever stands on the table
  apart: { p: [0.215, 1.12, 0.35], f: [-0.35, 0.1, 1], u: [0.6, 0.8, 0.1], c: 0.3 }, // arms open before they fold, and before they do anything else afterwards
  off: { p: [0.29, 1.1, 0.35], f: [0.2, 0.08, 1], u: [0.9, 0.42, -0.1], c: 0.08 }, // drawing back from a cup
  open: { p: [0.255, 1.115, 0.34], f: [0.1, 0.24, 1], u: [0.4, -0.9, 0.2], c: 0.2 },
  shrug: { p: [0.285, 1.175, 0.25], f: [0.3, 0.34, 0.86], u: [0.3, -0.92, 0.3], c: 0.24, e: [0.35, -1, -0.1] },
  heart: { p: [0.1, 1.108, 0.197], f: [-1, 0.42, 0.1], u: [0.12, 0.14, 1], c: 0.16, b: 1, e: [0.55, -0.9, 0] },
  heart2: { p: [0.118, 1.108, 0.219], f: [-1, 0.42, 0.1], u: [0.12, 0.14, 1], c: 0.16, b: 1, e: [0.55, -0.9, 0] }, // over a quilted coat
  fold: { p: [0.012, 1.056, 0.336], f: [-1, 0.08, -0.22], u: [0, 0.5, 0.88], c: 0.32, b: 1, e: [0.6, -0.8, 0.35], cross: 0.34 },
  fold2: { p: [0.024, 1.14, 0.223], f: [-1, 0.0, -0.1], u: [0, 0.4, 0.92], c: 0.42, b: 1, e: [0.6, -0.8, 0.3], cross: 0.1 },
  shield: { p: [0.17, 1.38, 0.255], f: [-0.3, 1, 0.05], u: [0.15, 0.05, -1], c: 0.18, e: [0.5, -0.8, 0.1] },
  cover: { p: [0.126, 1.558, 0.075], f: [-0.52, 0.42, -0.74], u: [0.42, 0.88, 0.2], c: 0.3, t: 0.2, b: 1, e: [0.75, -0.2, 0.5], crown: 1 }, // over the head
  swat: { p: [0.27, 1.50, 0.22], f: [-0.25, 1, 0.25], u: [0.35, 0.2, -1], c: 0.14, e: [0.6, -0.7, 0.1] },
  swat2: { p: [0.15, 1.40, 0.355], f: [-0.75, 0.6, 0.35], u: [0.45, 0.35, -0.8], c: 0.2, e: [0.7, -0.6, 0.1] },
  hide: { p: [0.157, 1.088, 0.50], f: [-0.93, 0.20, 0.34], u: [0.30, 0.34, 0.90], c: 0.12, t: 0.3, e: [0.6, -0.8, -0.1], over: 1 }, // a hand put up round a card
  hide2: { p: [0.168, 1.088, 0.51], f: [-0.93, 0.20, 0.34], u: [0.30, 0.34, 0.90], c: 0.12, t: 0.3, e: [0.6, -0.8, -0.1], over: 1 }, // the same, further round
  brow: { p: [0.062, 1.3, 0.198], f: [-0.22, 1, -0.32], u: [0.25, 0.28, 0.95], c: 0.25, b: 1, e: [0.4, -1, 0.35] },
};
const BELT = { p: [-0.215, 0.815, 0.262], q: [0, 0, 0, 1] }; // where someone's cup hangs as they come in: at the front of the belt, on the right
for (const h of Object.values(HANDS)) { h.f = unit(h.f); h.u = unit(sub(h.u, mul(h.f, dot(h.u, h.f)))); }

// Places on a hand that feel for things: which joint, then across, up and along it. The first is the wrist.
export const TOUCH = [[10, 0, 0, -0.035], [10, 0, -0.016, 0.045], [10, 0.01, 0.012, 0.07], [11, 0.01, -0.006, 0.1], [12, -0.01, -0.012, 0.158], [12, 0.014, -0.01, 0.15], [12, 0.03, -0.008, 0.135], [14, -0.034, -0.01, 0.146], [15, -0.06, -0.008, 0.086], [15, -0.066, -0.002, 0.05], [15, -0.048, -0.002, 0.034]];
const J = { root: [0, 0.74, 0], spine: [0, 0.9, -0.01], chest: [0, 1.06, -0.02], neck: [0, 1.285, -0.032], head: [0, 1.374, -0.006], jaw: [0, 1.418, 0.008], lid: [0, 1.429, 0.0892], clav: [0.03, 1.25, 0], hip: [0, 0.745, 0.02], knee: [0, 0.715, 0.43] };
export const LIPS = [0, 1.3585, 0.1125], STAND = [0, 0.24, 0.1]; // where a cup meets the mouth; how the hips move when someone stands

// ---------------------------------------------------------------- things in the hand
// The object leads and the hand follows it, so nothing slides through anybody's fingers.
// home: where it lives on the table, in front of its owner. grasp: where the hand sits on it.
// leads: on its way up and down it goes where the arm takes it, rather than the arm going where it is.
// bow: how its way up and down is curved. rod: the part a cuff could touch, as two heights and two half-widths.
// A long thing is first pinched where it lies, then settles across the palm as it comes up: two holds, and the turn between them.
const settle = (home, hold, first, last) => { const rel = (o, v) => qr(qc(o.q), unit(v)), a = [rel(home, first[0]), rel(home, first[1])], b = [rel(hold, last[0]), rel(hold, last[1])]; return (o, k) => { const f = unit(qr(o.q, lerp(a[0], b[0], k))), w = qr(o.q, lerp(a[1], b[1], k)); return { f, u: unit(sub(w, mul(f, dot(w, f)))) }; }; };
const mixed = (a, b, k) => a + (b - a) * k;
// Hooked in the fingers while it turns, held firmly once it is upright.
const firm = (roll) => glideTo((roll - 0.45) / 0.4);
const flat = (axis, z = Y) => { const y = unit(axis), x = unit(cross(y, z)); return frame([X, Y, Z], [x, y, cross(x, y)]); };
export const LAMP = 0.8, RING = 0.352 * LAMP; // a hand lantern: how big it is drawn, and how high its ring stands
const LAID = frame([X, Y, Z], [X, Z, [0, -1, 0]]), PEEK = 0.82; // face down on the table; how far its edge is lifted
const SWORD = { home: { p: [0.028, TOP + 0.0165, 0.68], q: flat([0.045, 0.0095, -1]) }, hold: { p: [0.168, 1.235, 0.42], q: flat([0, -1, 0.22], Z) } };
const HAMMER = { home: { p: [0.205, TOP + 0.0215, 0.84], q: flat([0, 0.004, 1], Y) }, hold: { p: [0.19, 1.31, 0.40], q: flat([0.03, 1, -0.05], [1, 0, 0]) } };
const onSword = settle(SWORD.home, SWORD.hold, [[-0.56, -0.2, 0.80], Y], [[-0.36, 0.30, 1], [1, 0.03, 0.36]]), onHammer = settle(HAMMER.home, HAMMER.hold, [[-0.40, -0.2, 0.90], Y], [[-0.34, 0.24, 1], [1, 0.05, 0.34]]);
export const THINGS = {
  cup: {
    side: 1, rod: [0, 0.046, 0.185, 0.05], home: { p: [-0.165, TOP, 0.555], q: [0, 0, 0, 1] }, lean: 0.2, near: [0.045, 0.012, -0.03], shut: (k) => [0.42 + 0.11 * k, 0.42 + 0.11 * k, 0.25 * k], bow: [0, 0.012, 0.035],
    // Taken as you would a glass: thumb up, palm beside it, fingers a little uphill round the bowl. As the elbow bends the forearm swings in and
    // the cup turns with it, held just as it was, so the elbow can stay low and the wrist nearly straight. roll is how far round it has come.
    spin: (roll) => CUPTURN * roll,
    grasp(o, roll) { const y = qr(o.q, Y), a = -0.32 + CUPTURN * roll, dip = 0.44, f = qr(o.q, [-Math.sin(a) * Math.cos(dip), Math.sin(dip), Math.cos(a) * Math.cos(dip)]), u = unit(cross(y, f)); return { at: add(o.p, mul(y, 0.108)), f, u, gap: 0.0635, palm: 0.062 }; },
    pace: { reach: 1.1, close: 0.32, lift: 1.3, lower: 1.25, open: 0.28, back: 0.35 },
  },
  sword: {
    side: 0, leads: true, rod: [0, 0.028, 0.235, 0.028], ...SWORD, lean: 0.32, bow: [0.01, 0.09, 0.02], ends: [-0.858, 0.234, 0.008], held: 0.095, near: [0, 0.05, -0.01], shut: (roll) => { const c = firm(roll), loose = 0.9 * ease(0.3, 0.46, roll) * ease(0.85, 0.65, roll); /* the fingers ease while it turns in them */ return [mixed(1.1, 0.8, c) - loose, mixed(1.1, 0.76, c) - loose, mixed(1, 0, c)]; },
    grasp(o, roll) { const k = glideTo(roll * 1.35), { f, u } = onSword(o, k); return { at: add(o.p, qr(o.q, [0, 0.095, 0])), f, u, gap: mixed(0.066, 0.038, firm(roll)) + 0.009 * ease(0.3, 0.5, roll) * ease(0.95, 0.7, roll), palm: mixed(0.05, 0.055, firm(roll)) }; },
  },
  lantern: {
    // It is lifted on your feet: you lean over and take the ring, stand up with it, and hold it out a little below the shoulder with the elbow down.
    side: 1, rod: [0.03 * LAMP, 0.09 * LAMP, 0.3 * LAMP, 0.064 * LAMP], home: { p: [-0.176, TOP, 0.70], q: [0, 0, 0, 1] }, lean: 0.56, near: [0.02, 0.05, -0.02], pace: { reach: 0.9, close: 0.3, lift: 1.5, lower: 1.5, open: 0.28, back: 0.3 }, bow: [0, 0, 0], hold: { p: [-0.19, 1.24 - RING, 0.44], q: [0, 0, 0, 1] }, shut: () => [1.1, 1.05, 0.7],
    grasp(o, roll) { const f = unit([0.12, mixed(-0.3, 0.52, roll), 1]); return { at: add(o.p, qr(o.q, [0, RING, 0])), f, u: unit(sub(Y, mul(f, f[1]))), gap: 0.02, palm: 0.06 }; },
  },
  hammer: {
    side: 0, leads: true, rod: [-0.38, 0.02, -0.04, 0.02], ...HAMMER, lean: 0.2, bow: [0, 0.14, 0.02], ends: [-0.322, 0.022, 0.02], head: [0.077, 0.0215], held: -0.255, near: [0, 0.05, -0.01], shut: (roll) => { const c = firm(roll); const loose = 0.95 * ease(0.2, 0.4, roll) * ease(0.95, 0.75, roll); return [mixed(1.05, 0.84, c) - loose, mixed(1.05, 0.8, c) - loose, mixed(1, 0.2, c)]; },
    grasp(o, roll) { const k = glideTo(roll * 1.35), { f, u } = onHammer(o, k); return { at: add(o.p, qr(o.q, [0, -0.255, 0])), f, u, gap: mixed(0.06, 0.0365, firm(roll)) + 0.013 * ease(0.3, 0.5, roll) * ease(0.95, 0.7, roll), palm: mixed(0.07, 0.055, firm(roll)) }; },
  },
  // a card stays on the table: the fingers rest on it, the thumb lifts the near edge, and its owner looks under
  card: {
    side: 1, home: { p: [-0.045, TOP + 0.004, 0.49], q: LAID }, lean: 0.2, bow: [0, 0.09, 0], near: [0, 0.045, -0.02], shut: (roll) => [0.30, 0.26, mixed(0.15, 0.75, roll)], pace: { reach: 0.8, close: 0.3, lift: 0.7, lower: 0.6, open: 0.24, back: 0.3 },
    hold: { p: add([-0.045, TOP + 0.004, 0.58], qr(qm(turn(X, PEEK), LAID), [0, -0.09, 0])), q: qm(turn(X, PEEK), LAID) },
    grasp(o, roll) { const near_ = add(o.p, qr(o.q, [0.012, -0.086, 0])), f = unit([-0.42, mixed(-0.10, 0.10, roll), 0.9]), u = unit([0.30, 0.95, 0.10]); return { at: near_, f, u: unit(sub(u, mul(f, dot(u, f)))), gap: 0.026, palm: 0.062 }; },
  },
};
// The four things a hand does with one, and how long each takes in seconds.
const CUPTURN = 1.25, PACE = { reach: 0.7, close: 0.26, lift: 1.0, lower: 0.95, open: 0.34, back: 0.3 };
{ const g = THINGS.cup.grasp({ p: [-BELT.p[0], BELT.p[1], BELT.p[2]], q: BELT.q }, 0); HANDS.belt = { p: add(sub(g.at, mul(g.f, g.palm)), mul(g.u, g.gap)), f: g.f, u: g.u, c: 0.42, t: 0.1, e: [0.9, -0.5, -0.2] }; } // the hand on it

// ---------------------------------------------------------------- speech
// Mouth shapes, not a flapping jaw: how open, how wide, how rounded.
const VOWELS = [[1, 0.25, 0], [0.62, 0.75, 0], [0.34, 1, 0], [0.72, 0, 0.75], [0.36, 0, 1], [0.5, 0.2, 0.1], [0.85, 0.5, 0]];
// how each syllable starts: lips together, lip under teeth, teeth together, or simply half open
const STARTS = [{ shut: 1 }, { bite: 1 }, { teeth: 1 }, { teeth: 0.6 }, { half: 1 }, { half: 0.7 }];
export function say(seed, seconds) {
  const r = dice(seed), out = []; let t = 0.12, left = 4 + Math.floor(r() * 6), word = 1 + Math.floor(r() * 3), first = true;
  while (t < seconds - 0.15) {
    const stress = first && r() < 0.6, len = (0.125 + r() * 0.085) * (stress ? 1.35 : 1); out.push({ t, len, v: VOWELS[Math.floor(r() * VOWELS.length)], s: STARTS[Math.floor(r() * STARTS.length)], stress }); t += len; first = false;
    if (--word <= 0) { word = 1 + Math.floor(r() * 3); first = true; t += 0.02 + r() * 0.05; }
    if (--left <= 0) { left = 4 + Math.floor(r() * 7); t += 0.3 + r() * 0.35; out.push({ t: t - 0.3, len: 0.24, breath: true }); }
  }
  return out;
}

const MOODS = { calm: {}, warm: { smile: 0.55, cheek: 0.2 }, glad: { smile: 1, cheek: 0.6, browOut: 0.35 }, wary: { frown: 0.45, smile: -0.2 }, stern: { frown: 0.85, smile: -0.35, cheek: 0.15 }, worried: { browIn: 0.9, frown: 0.25, smile: -0.45 }, wonder: { browIn: 0.7, browOut: 0.8 }, shock: { browIn: 1, browOut: 1, low: 0.5, round: 0.25 }, sad: { browIn: 1, smile: -0.9, frown: 0.2 }, think: { frown: 0.3, browOut: 0.35, round: 0.2 } };
const MIMIC = ['smile', 'wide', 'round', 'top', 'low', 'browIn', 'browOut', 'frown', 'cheek', 'nose', 'puff'];

// ---------------------------------------------------------------- joints
// How far each joint of a (left) arm is bent, in radians: the elbow; the forearm, palm down or up; the wrist, back and towards the little finger; the upper arm, away from hanging.
export function joints(S, E, W, side, up, fwd) {
  const u = unit(sub(E, S)), f = unit(sub(W, E)), n = unit(cross(f, u)), b = unit(sub(up, mul(f, dot(up, f))));
  return { elbow: Math.acos(clamp(dot(u, f), -1, 1)), turned: Math.atan2(dot(cross(n, b), f), dot(n, b)), back: Math.atan2(-dot(f, up), dot(f, fwd)), aside: Math.atan2(-dot(f, side), dot(f, fwd)), lift: Math.acos(clamp(-u[1], -1, 1)), u };
}
// How far they go, in a person who is not straining: the forearm turned palm up and palm down, the wrist forward and back, the wrist towards
// the thumb and towards the little finger, the elbow out from the body.
export const GOES = { turned: [-1.25, 1.35], back: [-0.8, 1.0], aside: [-0.34, 0.52], swing: [-0.12, 1.35] };
const KEYS = ['turned', 'back', 'aside'];
// How uncomfortable that is. Every joint has a middle it likes, and a limit it won't go past.
const over = (x, lo, hi) => Math.max(0, lo - x, x - hi), sq = (x) => x * x;
export const strain = (j) => sq((j.turned - 0.1) / 0.8) + sq((j.back - 0.2) / 0.4) + 1.2 * sq((j.aside - 0.1) / 0.25) + sq((j.lift - 0.7) / 0.5) + 60 * (sq(over(j.aside, -0.28, 0.45)) + sq(over(j.back, -0.5, 0.75)) + 0.6 * sq(over(j.turned, -1.05, 1.25)));

export class Person {
  constructor(arm, row, bones, seed = row) {
    this.arm = arm; this.row = row; this.bones = bones; this.seed = seed * 17.31 + 3; this.t = this.seed; this.rand = dice(seed * 7919 + 11);
    const M = (x, r, d) => new Muscle(x, r, d);
    this.lean = M(0.07, 4.2, 0.9); this.tilt = M(0, 3.6, 0.85); this.twist = M(0, 4, 0.9); this.yaw = M(0, 8, 0.85); this.pitch = M(0, 8, 0.9); this.roll = M(0, 5, 0.8); this.rise = M(0, 3.4, 1); this.jaw = M(0, 38, 0.85); this.shrug = M(0, 9, 0.8);
    this.eye = [0, 0, 1]; this.lid = 0; this.blink = 1 + (seed * 0.77) % 3; this.dart = [0, 0]; this.dartAt = 0; this.loud = 0; this.fade = 1; this.stress = 0; this.mood = 'calm'; this.reach = 9; this.wine = 1;
    this.mimic = Object.fromEntries(MIMIC.map((k) => [k, M(0, /brow|frown|smile|cheek/.test(k) ? 9 : 30, 0.9)])); this.face = new Float32Array(12);
    this.hands = [0, 1].map(() => ({ p: [new Reach(0.2), new Reach(1.02), new Reach(0.38)], swing: new Reach(0.5), turned: new Reach(0.8), back: new Reach(0.2), aside: new Reach(0.1), q: [0, 0, 0, 1], c: M(0.3, 13, 0.9), i: M(0.3, 13, 0.9), t: M(0.2, 13, 0.9), pose: HANDS.table, rate: 9.5, job: null, wrist: [0.2, 1.02, 0.38] }));
    this.held = {}; // where each thing is now, in front of this person
    for (const [k, T] of Object.entries(THINGS)) this.held[k] = { p: [...T.home.p], q: [...T.home.q], out: 0 };
    this.look = new Float32Array(6); this.at = [0, 1.4, 5]; this.m = new Float32Array(16); this.m[15] = 1; this.grip = [null, null];
    const A = arm, u = unit(sub(A.E, A.S)), f = unit(sub(A.W, A.E)), n = unit(cross(u, f)); this.bind = { u: [u, n, cross(u, n)], f: [f, n, cross(f, n)], h: [A.side, A.up, A.fwd], L1: Math.hypot(...sub(A.E, A.S)), L2: Math.hypot(...sub(A.W, A.E)), hs: unit(A.side), hu: unit(A.up), hf: unit(A.fwd) };
    for (const h of this.hands) h.q = this.palm(HANDS.table.f, HANDS.table.u);
  }
  // Sitting at the table with both hands on it, as if they had always been there.
  settled() { this.both('table', 'table'); for (let i = 0; i < 40; i++) this.update(1 / 30); }
  palm(f, u) { return frame(this.bind.h, [cross(u, f), u, f]); }
  // Sit facing the middle of the table.
  sit(angle, r = SEAT) { const s = Math.sin(angle), c = Math.cos(angle); this.angle = angle; this.place = [s * r, 0, -c * r]; const f = [-s, 0, c], l = [c, 0, s]; this.m.set([l[0], 0, l[2], 0, 0, 1, 0, 0, f[0], 0, f[2], 0, this.place[0], 0, this.place[2], 1]); this.f = f; this.l = l; }
  // Or stand anywhere, facing any way. toward: a direction across the floor, as [x, z].
  put(x, z, toward) { const l = Math.hypot(toward[0], toward[1]) || 1, fx = toward[0] / l, fz = toward[1] / l; this.place = [x, 0, z]; this.f = [fx, 0, fz]; this.l = [fz, 0, -fx]; this.m.set([fz, 0, -fx, 0, 0, 1, 0, 0, fx, 0, fz, 0, x, 0, z, 1]); }
  local(p) { const d = sub(p, this.place); return [dot(d, this.l), d[1], dot(d, this.f)]; }
  world(p) { return [this.place[0] + this.l[0] * p[0] + this.f[0] * p[2], p[1], this.place[2] + this.l[2] * p[0] + this.f[2] * p[2]]; }
  dir(v) { return [this.l[0] * v[0] + this.f[0] * v[2], v[1], this.l[2] * v[0] + this.f[2] * v[2]]; }
  // side: 0 for the left hand, 1 for the right
  hand(side, pose, rate = 9.5) { const h = this.hands[side], was = h.pose; if (typeof pose === 'string') pose = HANDS[this.extra?.instead?.[pose] ?? pose]; if (pose !== was && !h.job && (pose.cross || was.cross) && !(pose.cross && was.cross)) { h.wait = pose.cross ? pose.cross : 0.32; h.via = HANDS.apart; } else if (pose !== was && pose.over !== was.over && !h.job) { h.wait = 0.3; h.via = HANDS.apart; } h.pose = pose; h.rate = rate; }
  both(a, b = a, rate) { this.hand(0, a, rate); this.hand(1, b, rate); }
  // Point someone out, with whichever arm is nearer. The upper arm stays by the side and the forearm comes up from the elbow, so the hand is in
  // front of your own chest, never in a neighbour's face; the finger does the rest, with two small taps on the air. Nobody points a finger at the
  // person right beside them: for them it is an open hand, turned their way.
  point(target, rate = 7.5) {
    const p = this.local(target), side = p[0] > 0 ? 0 : 1, k = side ? -1 : 1, round = Math.atan2(p[0] * k, p[2]), beside = round > 0.85, t = this.t; if (!(t - this.pointed < 0.3)) this.pointAt = t; this.pointed = t; const s = t - this.pointAt;
    const out = clamp(round * 0.62, -0.1, beside ? 0.62 : 0.5), up = beside ? 0.36 : 0.56, elbow = [0.215, 1.045, 0.15], way = [Math.sin(out) * Math.cos(up), Math.sin(up), Math.cos(out) * Math.cos(up)], tap = beside ? 0 : 0.022 * (Math.sin(Math.PI * clamp((s - 0.45) / 0.22)) + Math.sin(Math.PI * clamp((s - 0.72) / 0.22)));
    const finger = clamp(round, out - 0.2, out + (beside ? 0.30 : 0.26)), rise = beside ? 0.18 : 0.20, f = [Math.sin(finger) * Math.cos(rise), Math.sin(rise), Math.cos(finger) * Math.cos(rise)], w = beside ? [0.42, -0.78, 0.1] : [0.62, 0.78, 0], at = add(elbow, add(mul(way, 0.262), mul(f, tap)));
    this.hand(side, { p: at, f, u: unit(sub(w, mul(f, dot(w, f)))), ...(beside ? { c: 0.16, t: 0.1 } : { c: 0.86, i: 0.05, t: 0.62 }), e: [0.35, -1, -0.1] }, rate); return side;
  }

  // ---- picking things up. until: 'hold' keeps it, 'drink' takes a sip and puts it back.
  take(name, until = 'hold') { const T = THINGS[name], H = this.hands[T.side]; if (H.job) return H.job.name === name; this.give?.[T.side].forEach((g, i) => { H.p[i].shift(g.x); g.x = g.to = g.v = 0; }); /* it sets off from where the hand really is */ H.job = { name, T, until, stage: 'reach', t: 0, from: null, quick: 1 }; return true; }
  // Put it back. Someone in a hurry does it faster, but never lets go in mid-air.
  drop(name, quick = 1) { const j = this.hands[THINGS[name].side].job; if (!j || j.name !== name) return; j.quick = Math.max(j.quick, quick); if (/reach|close/.test(j.stage)) this.stage(j, 'back'); else if (/lift|hold/.test(j.stage)) this.stage(j, 'lower'); }
  has(name) { const j = this.hands[THINGS[name].side].job; return !!j && j.name === name && /lift|hold/.test(j.stage); }
  busy(side) { return !!this.hands[side].job; }
  // Already holding it, or bringing it up from below.
  start(name, stage) { const T = THINGS[name], H = this.hands[T.side], o = this.held[name]; H.job = { name, T, until: 'hold', stage, t: 0, from: null, quick: 1, roll: stage === 'hold' ? 1 : 0, held: 0 }; if (stage === 'hold') { const g = this.carry(H.job); o.p = [...g.p]; o.q = [...g.q]; } else { o.p = [BELT.p[0] - (this.hip ?? 0), BELT.p[1], BELT.p[2]]; o.q = [...BELT.q]; } o.out = 1; }
  stage(j, s) { j.stage = s; j.t = 0; j.from = null; }
  work(H, s, h) {
    const j = H.job, T = j.T, o = this.held[j.name], flip = (v) => (s ? [-v[0], v[1], v[2]] : v), flipQ = (q) => (s ? [q[0], -q[1], -q[2], q[3]] : q); j.t += h * j.quick; j.from ??= { p: H.p.map((m) => m.x), v: H.p.map((m) => m.v), bends: KEYS.map((k) => H[k].x), q: H.q, c: [H.c.x, H.i.x, H.t.x], o: { p: [...o.p], q: [...o.q] }, roll: j.roll ?? 0 };
    // in the mirror for a right hand, so there is only one kind of hand to think about
    const seen = (ob) => ({ p: flip(ob.p), q: flipQ(ob.q) }), wrist = (g) => add(sub(g.at, mul(g.f, g.palm)), mul(g.u, g.gap)), pace = T.pace ?? PACE, x = glideTo(j.t / (pace[j.stage] ?? 1)), shut = T.shut(j.roll ?? 0), open = shut.map((v) => Math.min(v, 0.12));
    const pre = () => { const g = T.grasp(seen(o), 0); return { p: add(wrist(g), add(mul(g.u, T.near[0]), add([0, T.near[1], 0], mul(g.f, T.near[2])))), q: this.palm(g.f, g.u) }; }, on = () => { const g = T.grasp(seen(o), j.roll ?? 0); return { p: wrist(g), q: this.palm(g.f, g.u) }; };
    let want, curl, sure = 1; // how much of the turn of the hand is the thing's say already, and not still the arm's own
    // whatever the arm was doing, it doesn't stop dead
    const still = (g, x) => add(lerp(j.from.p, g.p, x), mul(j.from.v, j.t * clamp(1 - j.t / 0.35) ** 2));
    if (j.stage === 'reach') { const g = pre(); sure = x; want = { p: add(still(g, x), [0, 0.05 * Math.sin(Math.PI * clamp(j.t / pace.reach)) ** 2, 0]), q: g.q }; curl = open.map((v, i) => j.from.c[i] + (v - j.from.c[i]) * x); if (j.t >= pace.reach) this.stage(j, 'close'); }
    else if (j.stage === 'close') { const a = pre(), b = on(); want = { p: lerp(a.p, b.p, x), q: near(a.q, b.q, x) }; curl = open.map((v, i) => v + (shut[i] - v) * glideTo(j.t / pace.close * 1.25 - 0.25)); if (j.t >= pace.close) { this.stage(j, 'lift'); o.out = 1; } }
    else if (j.stage === 'fetch') { // up from the hip, over the edge of the table, and down in its place
      const u = j.t / 1.4, a = j.from.o, k = glideTo((u - 0.18) / 0.82); o.p = [mixed(a.p[0], T.home.p[0], glideTo(u * 1.6)) + 0.034 * ease(0.40, 0.36, this.reach) * Math.sin(Math.PI * clamp(u)) ** 2, /* closer in at a full table */ mixed(a.p[1], T.home.p[1], glideTo(u * 1.7)) + 0.16 * Math.sin(Math.PI * clamp(u)) ** 2, mixed(a.p[2], T.home.p[2], k)]; o.q = near(a.q, T.home.q, k); o.out = 1; j.roll = 0; want = on(); sure = glideTo(j.t / 0.35); want.p = lerp(j.from.p, want.p, sure); curl = shut.map((v, i) => j.from.c[i] + (v - j.from.c[i]) * sure); if (j.t >= 1.4) { o.p = [...T.home.p]; o.q = [...T.home.q]; o.out = 0; this.stage(j, 'open'); } }
    else if (j.stage === 'lift' || j.stage === 'hold' || j.stage === 'lower') {
      const up = j.stage === 'lift', goal = j.stage === 'lower' ? { p: T.home.p, q: T.home.q, roll: 0 } : { roll: 1, ...this.carry(j) }, k = j.stage === 'hold' ? 1 : x, late = !T.leads || j.stage === 'hold' ? k : glideTo(up ? (j.t / pace.lift - 0.14) / 0.86 : j.t / pace.lower / 0.86), /* off the table first, and only then turned upright; the same way back */ mid = j.stage === 'hold' ? 0 : Math.sin(Math.PI * k);
      const a = j.from.o; j.roll = j.stage === 'hold' ? goal.roll : j.from.roll + (goal.roll - j.from.roll) * late; curl = shut;
      if (T.leads && j.stage !== 'hold') { const g = T.grasp(seen(goal), goal.roll); H.led = true; sure = late; want = { p: add(still({ p: wrist(g) }, k), mul(T.bow, mid * mid)), q: this.palm(g.f, g.u) }; want.p[1] += (wrist(g)[1] - j.from.p[1]) * ((up ? 1 - (1 - k) ** 2.2 : k ** 2.2) - k); /* up first, down last */ }
      else {
        o.p = add(lerp(a.p, goal.p, k), mul(T.bow, mid)); o.q = near(a.q, goal.q, k);
        if (j.name === 'lantern' && j.stage !== 'hold') { const up_ = up ? k : 1 - k, away = up ? glideTo(j.t / pace.lift * 1.6 - 0.6) : glideTo(j.t / pace.lower * 1.6), c = this.held.cup.p; o.p = lerp(a.p, goal.p, away); o.p[1] = Math.max(mixed(a.p[1], goal.p[1], glideTo(up ? k * 2 : k * 2 - 1)), TOP + 0.215 * glideTo(up_ * 2.4) * glideTo((up ? 1 - away : away) * 2), TOP + 0.195 * ease(0.135, 0.115, Math.hypot(o.p[0] - c[0], o.p[2] - c[2]))); } // straight up, then back over the cup, not through it
        want = on();
      }
      if (up && j.t >= pace.lift) { this.stage(j, 'hold'); j.held = 0; } else if (j.stage === 'hold') { j.held += h * j.quick; if (j.until === 'drink' && j.held > 1.75) { this.wine = Math.max(0.3, this.wine - 0.12); this.stage(j, 'lower'); } }
      if (j.stage === 'lower' && j.t >= pace.lower) { o.p = [...T.home.p]; o.q = [...T.home.q]; o.out = 0; j.roll = 0; this.stage(j, 'open'); }
    } else if (j.stage === 'open') { const a = on(), b = pre(); want = { p: lerp(a.p, b.p, glideTo(j.t / pace.open * 1.2 - 0.2)), q: near(a.q, b.q, x) }; curl = shut.map((v, i) => v + (open[i] - v) * glideTo(j.t / pace.open * 1.5)); if (j.t >= pace.open) { H.job = null; if (j.name === 'cup') { H.wait = 0.4; H.via = HANDS.off; } else if (j.name === 'lantern') { H.wait = 0.45; H.via = HANDS.over; } /* back over the cup, not out round it */ } }
    else { want = { p: j.from.p, q: j.from.q }; curl = j.from.c; H.job = null; }
    for (let i = 0; i < 3; i++) H.p[i].put(want.p[i], h, 2.5);
    H.sure = sure; H.want = want.q; [H.c, H.i, H.t].forEach((m, i) => { m.x = m.to = curl[i]; m.v = 0; });
  }
  // Where a thing is carried to. The cup goes to the lips, wherever the head has got to, and tips up as it empties.
  carry(j) {
    const up = clamp(this.rise.x), lift = mul(STAND, up);
    if (j.name !== 'cup') return { p: add(j.at?.p ?? add(j.T.hold.p, [0, 0, this.extra?.out ?? 0]), lift), q: j.at?.q ?? j.T.hold.q, roll: 1 };
    if (j.until === 'toast') return { p: add([-0.2, 1.30 + 0.018 * Math.sin(this.t * 2.6), 0.46], lift), q: turn(X, 0.06 * Math.sin(this.t * 2.1)), roll: 0.8 };
    const s = j.held ?? 0, tip = 0.12 + 0.34 * glideTo(s / 0.8) - 0.34 * glideTo((s - 1.2) / 0.5), lip = add(qr(this.headQ ?? [0, 0, 0, 1], this.lips ?? LIPS), this.headP ?? [0, 0, 0]), face = qm(this.headQ ?? [0, 0, 0, 1], turn(X, -tip)), axis = qr(face, Y), in_ = qr(face, [0, 0, -1]);
    return { p: sub(lip, add(mul(axis, 0.18), mul(in_, 0.051))), q: face, roll: 1 };
  }

  // The joints of a hand, numbered as bones 10 to 15: the hand itself, two for the fingers, two for the first finger, one for the thumb.
  bend(hand, c, i, t) {
    const A = this.arm, inHand = (x, y, z) => add(A.W, add(mul(A.side, x), add(mul(A.up, y), mul(A.fwd, z)))), child = (par, j, q) => { const at = add(qr(par.q, j), par.p), Q = qm(par.q, q); return { q: Q, p: sub(at, qr(Q, j)) }; };
    const fa = child(hand, inHand(0.01, 0.003, 0.082), turn(A.side, c * 1.18)), fb = child(fa, inHand(0.01, -0.002, 0.117), turn(A.side, c * 1.42)), ia = child(hand, inHand(-0.03, 0.003, 0.083), turn(A.side, i * 1.15)), ib = child(ia, inHand(-0.03, -0.002, 0.114), turn(A.side, i * 1.4)), th = child(hand, inHand(-0.036, -0.006, 0.032), qm(turn(A.up, t * 0.75), turn(A.side, t * 0.45)));
    const out = []; out[10] = hand; out[11] = fa; out[12] = fb; out[13] = ia; out[14] = ib; out[15] = th; return out;
  }

  // What a sleeve has to hang clear of: the thing in that hand, and the wrist.
  keep(s) { const j = this.hands[s].job, r = j?.T.rod; if (!r || j.stage === 'back') return undefined; const o = this.held[j.name], k = (this.keeps ??= [new Float32Array(12), new Float32Array(12)])[s], w = this.hands[s].wrist; const up = this.hangs && j.name === 'lantern' ? (y) => add(this.hangs[0], mul(this.hangs[1], y)) : (y) => this.world(add(o.p, qr(o.q, [0, y, 0]))); k.set(up(r[0])); k[3] = r[1]; k.set(up(r[2]), 4); k[7] = r[3]; k.set(this.world([s ? -w[0] : w[0], w[1], w[2]]), 8); return k; }

  // Flesh doesn't pass through wood, beards, neighbours or the other arm. A few points on the hand are watched, and the wrist gives way.
  clear(H, s, flip, flipQ, C, head, room, h) {
    const A = this.arm, J = this.bend({ q: H.q, p: sub([0, 0, 0], qr(H.q, A.W)) }, H.c.x, H.i.x, H.t.x), pts = TOUCH.map(([b, x, y, z]) => add(qr(J[b].q, add(A.W, add(mul(A.side, x), add(mul(A.up, y), mul(A.fwd, z))))), J[b].p)), rods = [], solids = [], back = qr(H.q, mul(A.fwd, -0.085)), thick = this.extra?.front ? 0.044 : 0; // the bracer behind the wrist has to clear a fur as well
    if (!H.job) { // the other arm, then whatever stands on the table within reach, the head and whatever grows on it, the chest and whatever it wears
      const O = this.hands[1 - s], m = (v) => [-v[0], v[1], v[2]]; if (O.elbow) { const w0 = m(O.wrist), give = O.job ? 1 : 0.6; rods.push([m(O.elbow), w0, this.cuff ?? 0.066, give], [w0, m(add(O.wrist, qr(O.q, mul(A.fwd, 0.13)))), 0.033, give]); }
      for (const name of this.roams ? [] : this.lantern ? ['cup', 'lantern'] : ['cup']) { const o = this.held[name], at = flip(o.p); rods.push([at, add(at, flip(qr(o.q, [0, name === 'cup' ? 0.18 : 0.24 * LAMP, 0]))), name === 'cup' ? 0.05 : 0.08 * LAMP, 1, s === 1]); }
      const hq = flipQ(head.q), hp = flip(head.p); solids.push([hq, hp, [0, 1.42, 0.015], [0.092, 0.128, 0.108]], ...(this.extra?.head ?? []).map((e) => [hq, hp, e[0], e[1]]), [C.q, C.p, [0, 1.1, 0], this.extra?.chest ?? [0.175, 0.25, 0.142]], ...(this.extra?.front ?? []).map((e) => [C.q, C.p, e[0], e[1]]));
    }
    // how far a wrist at w has to give way
    const pushed = (w) => {
      const push = [0, 0, 0];
      if (!this.roams) for (const v of pts) { const p = add(w, v); if (Math.hypot(p[0], SEAT - p[2]) < 1.745 && p[1] < TOP + 0.013 && p[1] > 0.8) push[1] = Math.max(push[1], TOP + 0.013 - p[1]); if (!H.job) { const out = p[0] - ((SEAT - p[2]) * room - 0.026); if (out > 0) push[0] = Math.min(push[0], -out); } }
      for (const [i, v] of pts.entries()) for (const [a, b, r, give, aside] of rods) { const p = add(add(w, push), v), d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d)), e = sub(p, add(a, mul(d, t))), l = Math.hypot(...e), R = r + (i ? 0.015 : 0.036); if (l < R && l > 1e-4) { if (aside) push[0] += Math.sqrt(R * R - e[2] * e[2]) - e[0]; else for (let q = 0; q < 3; q++) push[q] += e[q] / l * (R - l) * give; } }
      if (solids.length) for (const v of thick ? [...pts, back] : pts) for (const [q, o, c, r] of solids) { const R = v === back ? thick : 0.021, l = sub(qr(qc(q), sub(add(add(w, push), v), o)), c), e = Math.hypot(l[0] / (r[0] + R), l[1] / (r[1] + R), l[2] / (r[2] + R)); if (e < 1 && e > 0.05) { const n = unit([l[0] / r[0] ** 2, l[1] / r[1] ** 2, l[2] / r[2] ** 2]), d = (1 / e - 1) * Math.hypot(...l) * 0.9, g = qr(q, mul(n, d)); for (let i = 0; i < 3; i++) push[i] += g[i]; } }
      return push;
    };
    // seen a moment ahead, so that it is already giving way when it gets there
    const w0 = H.p.map((m) => m.x + m.v * 0.045); let w = w0; for (let i = 0; i < 3; i++) { const push = pushed(w); if (Math.hypot(...push) < 1e-4) break; w = add(w, push); }
    this.give ??= [0, 1].map(() => [0, 1, 2].map(() => new Muscle(0, 26, 0.999))); this.give[s].forEach((g, i) => { g.to = w[i] - w0[i]; const x = g.x; g.step(h); if (Math.abs(g.x - x) > 1.5 * h) { g.v = Math.sign(g.x - x) * 1.5; g.x = x + g.v * h; } });
    return H.p.map((m, i) => m.x + this.give[s][i].x);
  }

  // ---- talking
  speak(script, loud) { this.script = script; this.saidAt = this.t; this.loud = loud; this.word = 0; }
  hush() { this.script = null; this.loud = 0; }
  mouth() {
    const m = { open: 0, wide: 0, round: 0, shut: 0, bite: 0, teeth: 0, breath: 0 }; if (!this.script) return m;
    const t = this.t - this.saidAt; while (this.word < this.script.length && t > this.script[this.word].t + this.script[this.word].len) this.word++; const s = this.script[this.word]; if (!s || t < s.t) return m; const x = (t - s.t) / s.len; if (s.breath) { m.breath = Math.sin(Math.PI * x); return m; }
    const start = 1 - ease(0.12, 0.42, x), vowel = ease(0.08, 0.45, x) * (1 - 0.65 * ease(0.62, 1, x)); [m.open, m.wide, m.round] = s.v.map((v) => v * vowel); m.shut = (s.s.shut ?? 0) * start; m.bite = (s.s.bite ?? 0) * start; m.teeth = (s.s.teeth ?? 0) * start; m.open = Math.max(m.open, (s.s.half ?? 0) * 0.3 * start + m.teeth * 0.12); if (s.stress && x < 0.5 && s !== this.hit) { this.hit = s; this.stress = 1; } return m;
  }

  update(h) {
    this.t += h; const t = this.t, A = this.arm, out = this.bones, base = this.row * BONES * 12;
    // ---- where to look: eyes first, then the head, then the shoulders come round
    const eyes = [0, 1.43, 0.08], g = sub(this.local(this.at), eyes), yaw = Math.atan2(g[0], Math.max(g[2], 0.02) * 1), pitch = Math.atan2(-g[1], Math.hypot(g[0], g[2])), far = clamp(yaw, -1.9, 1.9), cup = this.hands[1].job?.name === 'cup' ? this.hands[1].job : null, CP = THINGS.cup.pace, sip = cup && cup.until === 'drink' ? (cup.stage === 'lift' ? glideTo(cup.t / CP.lift) : cup.stage === 'hold' ? 1 : cup.stage === 'lower' ? 1 - glideTo((cup.t / CP.lower) * 1.8) : 0) : 0, back = cup?.stage === 'hold' && sip ? glideTo((cup.held ?? 0) / 0.85) - glideTo(((cup.held ?? 0) - 1.2) / 0.5) : 0;
    this.stress *= Math.exp(-h / 0.17); const calm_ = 1 - 0.85 * sip; // nobody waves their head about with a cup at their lips
    this.yaw.to = clamp(far * 0.62, -1.05, 1.05) * calm_ * (1 - 0.9 * (this.tucked ?? 0)) + (this.nodY ?? 0); this.pitch.to = clamp(pitch * 0.7 + (this.bow ?? 0), -0.5, 0.62) * calm_ + (this.nodX ?? 0) + this.stress * 0.05 * Math.min(1, this.loud * 1.4) - 0.17 * back + 0.05 * (sip - back); this.twist.to = (clamp(far * 0.24, -0.36, 0.36) + (this.twistTo ?? 0)) * calm_; this.roll.to = (this.rollTo ?? 0) * calm_ + 0.02 * Math.sin(t * 0.7);
    let lean = this.leanTo ?? 0.07; for (const H of this.hands) if (H.job) { const j = H.job, pc = j.T.pace ?? PACE, k = j.stage === 'reach' ? glideTo(j.t / pc.reach * 1.3) : /close|open/.test(j.stage) ? 1 : j.stage === 'lift' ? 1 - glideTo(j.t / pc.lift * 1.2) : j.stage === 'lower' ? glideTo(j.t / pc.lower * 1.3) : 0; lean += (Math.max(lean, j.T.lean) - lean) * k; }
    this.lean.to = lean * (1 - 0.55 * clamp(this.rise.x)) + 0.018 * Math.sin(t * 0.53) * (1 - sip); this.tilt.to = (this.tiltTo ?? 0) + 0.024 * Math.sin(t * 0.41 + this.seed) * (1 - sip);
    for (const k of ['lean', 'tilt', 'twist', 'yaw', 'pitch', 'roll', 'rise', 'shrug']) this[k].step(h);
    for (const H of this.hands) if (H.pose === HANDS.hang && !this.rise.to) { H.pose = HANDS.table; H.rate = 6; } // sitting down again: the free hand finds the table first
    // ---- the face: whatever the mood is, with speech laid over it
    const mo = MOODS[this.mood] ?? MOODS.calm, sp = this.mouth(), L_ = this.loud > 0 ? 0.55 + 0.45 * this.loud : 0, F = this.mimic, laugh = this.laugh ?? 0, ha = laugh * (0.5 + 0.5 * Math.sin(t * 29)), breath = Math.sin(t * 1.45) * 0.5 + 0.5 + sp.breath * 0.8;
    this.jaw.to = (sp.open * 0.165 * (1 - sp.shut) + sp.breath * 0.05) * L_ + (this.gape ?? 0) * 0.17 + laugh * 0.09 + ha * 0.07 + (cup?.stage === 'hold' && sip ? 0.07 : cup?.stage === 'lift' && sip ? 0.07 * sip : 0); this.jaw.step(h);
    F.smile.to = Math.min(1.25, (mo.smile ?? 0) * (1 - 0.4 * sp.round) + laugh * 0.9); F.wide.to = sp.wide * L_ * 0.9 + laugh * 0.4; F.round.to = Math.max(sp.round * L_, sp.shut * 0.25, mo.round ?? 0) + (sip > 0.6 ? 0.55 : 0); F.top.to = (sp.bite * 0.5 + sp.teeth * 0.45 + sp.open * 0.4) * L_ + laugh * 0.6 - sp.shut * 0.2; F.low.to = (sp.open * 0.55 + sp.teeth * 0.6 - sp.bite * 0.7 - sp.shut * 0.25) * L_ + (mo.low ?? 0) * 0.6; F.browIn.to = (mo.browIn ?? 0) + this.stress * 0.45 * L_; F.browOut.to = (mo.browOut ?? 0) + this.stress * 0.55 * L_ + laugh * 0.3; F.frown.to = (mo.frown ?? 0) * (1 - laugh); F.cheek.to = Math.min(1.1, (mo.cheek ?? 0) + laugh * 0.8); F.nose.to = sp.breath * 0.8; F.puff.to = sip > 0.9 && back > 0.5 ? 0.35 + 0.35 * Math.sin(t * 9) : 0;
    MIMIC.forEach((k, i) => { this.face[i] = F[k].step(h); }); this.shrug.to = (this.shrugTo ?? 0) + laugh * 0.16 * Math.sin(t * 29);
    this.dartAt -= h; if (this.dartAt < 0) { this.dartAt = 0.25 + this.rand() * 1.6; this.dart = [(this.rand() - 0.5) * 0.09, (this.rand() - 0.5) * 0.05]; }
    this.blink -= h; if (this.blink < -0.17) this.blink = 1.6 + this.rand() * 4.2; const shut = this.blink < 0 ? Math.sin(clamp(-this.blink / 0.17) * Math.PI) ** 0.7 : 0;

    const bone = (i, q, p) => { const x = q[0], y = q[1], z = q[2], w = q[3], o = base + i * 12; out[o] = 1 - 2 * (y * y + z * z); out[o + 1] = 2 * (x * y - z * w); out[o + 2] = 2 * (x * z + y * w); out[o + 3] = p[0]; out[o + 4] = 2 * (x * y + z * w); out[o + 5] = 1 - 2 * (x * x + z * z); out[o + 6] = 2 * (y * z - x * w); out[o + 7] = p[1]; out[o + 8] = 2 * (x * z - y * w); out[o + 9] = 2 * (y * z + x * w); out[o + 10] = 1 - 2 * (x * x + y * y); out[o + 11] = p[2]; };
    const child = (par, j, q) => { const at = add(qr(par.q, j), par.p), Q = qm(par.q, q); return { q: Q, p: sub(at, qr(Q, j)) }; };
    const L = this.lean.x, up = clamp(this.rise.x), tl = this.tilt.x, tw = this.twist.x, lift = mul(STAND, up);
    // walking: the hips ride over whichever leg is down, sway towards it, and turn with the stride; the shoulders turn the other way
    const G = this.gait, gk = G ? G.k * up : 0, gt = G ? G.t : 0, wag = -0.075 * gk * Math.cos(2 * Math.PI * gt);
    const root = { q: qm(turn(Y, wag), turn(X, L * 0.25)), p: lift }; root.p = add(root.p, sub(J.root, qr(root.q, J.root))); if (gk) root.p = add(root.p, [0.021 * gk * Math.sin(2 * Math.PI * gt), -0.016 * gk * Math.cos(4 * Math.PI * gt) - 0.008 * gk, 0]);
    const spine = child(root, J.spine, qm(turn(Y, tw * 0.45 - wag * 0.9), qm(turn(X, L * 0.4), turn(Z, tl * 0.5)))), chest = child(spine, J.chest, qm(turn(Y, tw * 0.55 - wag * 0.8), qm(turn(X, L * 0.35 - breath * 0.012), turn(Z, tl * 0.5))));
    // the neck undoes the body's lean, so faces stay up
    const undo = L * 0.78, neck = child(chest, J.neck, qm(turn(Y, this.yaw.x * 0.4 + wag * 0.7), turn(X, (this.pitch.x - undo) * 0.45))), head = child(neck, J.head, qm(turn(Y, this.yaw.x * 0.6), qm(turn(X, (this.pitch.x - undo) * 0.55), turn(Z, this.roll.x - tl * 0.6))));
    bone(0, root.q, root.p); bone(1, spine.q, spine.p); bone(2, chest.q, chest.p); bone(3, neck.q, neck.p); bone(4, head.q, head.p);
    const jaw = child(head, J.jaw, turn(X, Math.max(0, this.jaw.x))); bone(5, jaw.q, jaw.p);
    // legs: folded under the table, or straight beneath someone who has stood up
    const aside_ = G?.aside ?? 0; // sideways, the feet go apart and together, and never cross
    for (const k of [0, 1]) { const [hf, kf] = gk ? stride(gt + k * 0.5, Math.cos(aside_)) : [0, 0], out = gk ? Math.atan2(gk * (step(gt + k * 0.5)[0] * 0.6 * Math.sin(aside_) + (k ? -0.075 : 0.075) * Math.sin(aside_) ** 2), HIPS) : 0, hip = child({ q: qm(turn(Y, wag), turn(X, L * 0.05)), p: root.p }, J.hip, qm(turn(Z, out), turn(X, up * 1.46 - hf * gk - 0.03 * (1 - up)))), knee = child(hip, J.knee, turn(X, -up * 1.46 + kf * gk + 0.03 * (1 - up))); bone(25 + k * 2, hip.q, hip.p); bone(26 + k * 2, knee.q, knee.p); }
    // eyes, in world directions for the shader
    const E = add(qr(head.q, [0, 1.429, 0.089]), head.p); this.eyeAt = E; const aim = unit(sub(this.local(this.at), E)), inv = qr(qc(head.q), aim); let ey = clamp(Math.atan2(inv[0], Math.max(inv[2], 0.05)), -0.62, 0.62) + this.dart[0], ep = clamp(Math.asin(clamp(-inv[1], -1, 1)), -0.36, 0.42) + this.dart[1] + 0.2 * back;
    const conv = clamp(0.032 / Math.max(0.4, Math.hypot(...sub(this.local(this.at), E))), 0, 0.09); [0, 1].forEach((s) => { const a = ey - (s ? -1 : 1) * conv, d = this.dir(qr(head.q, [Math.sin(a) * Math.cos(ep), -Math.sin(ep), Math.cos(a) * Math.cos(ep)])); this.look.set(d, s * 3); });
    this.lid += (clamp(ep * 0.62 - 0.08 + (this.sleepy ?? 0) + F.smile.x * 0.05 + 0.22 * back - F.browOut.x * 0.05, -0.2, 0.6) - this.lid) * Math.min(1, h * 16); const lid = child(head, J.lid, turn(X, Math.max(this.lid, shut * 0.74))); bone(6, lid.q, lid.p);
    this.headQ = head.q; this.headP = head.p; this.crown = add(qr(head.q, [0, 1.6, 0]), head.p);

    // ---- arms: decide where the wrist goes, find the arm that gets it there most easily, and let every joint go there in its own time
    const room = this.roams && !this.tight ? 9 : Math.tan(this.reach / 2); // everyone keeps to their own slice of the table
    const { L1, L2, hs, hu, hf } = this.bind;
    for (let s = 0; s < 2; s++) {
      const H = this.hands[s], P = (H.wait = (H.wait ?? 0) - h) > 0 ? H.via ?? HANDS.apart : H.pose.cross && this.lean.x > 0.17 ? HANDS.apart : H.pose, /* nobody folds their arms before they have sat back */ flip = (v) => (s ? [-v[0], v[1], v[2]] : v), flipQ = (q) => (s ? [q[0], -q[1], -q[2], q[3]] : q), C = { q: flipQ(chest.q), p: flip(chest.p) }, bound = (z, r) => (SEAT - z) * room - r;
      const shoulder = (y) => child(C, J.clav, turn(Z, this.shrug.x * 0.32 + breath * 0.012 + clamp((y - 1.25 - lift[1]) * 0.9, 0, 0.35))), socket = (clav) => add(qr(clav.q, A.S), clav.p);
      // With the hand at T an elbow can still swing round, from straight below the arm out to the side. Nothing else about the arm is left open.
      const arm = (S, T) => { const d = sub(T, S), dir = unit(d), D = clamp(Math.hypot(...d), NEAREST, (L1 + L2) * 0.99), a = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), low = unit(cross(X, dir)); return { S, tip: add(S, mul(dir, D)), mid: add(S, mul(dir, L1 * Math.cos(a))), out: L1 * Math.sin(a), low, side: cross(dir, low) }; };
      const elbow = (a, q) => add(a.mid, add(mul(a.low, a.out * Math.cos(q)), mul(a.side, a.out * Math.sin(q))));
      // It settles where the joints are easiest: the arm low, the forearm not wrung, the wrist nearly straight, clear of the ribs and the table,
      // and tucked in before it bumps a neighbour.
      const easiest = (a, q, want) => {
        const S = qr(q, hs), U = qr(q, hu), F = qr(q, hf), wish = clamp(Math.atan2(dot(want, a.side), dot(want, a.low)), 0, 1.1);
        const cost = (k) => { const el = elbow(a, k), low = TOP + 0.066 - el[1], far = bound(el[2], 0.09); return strain(joints(a.S, el, a.tip, S, U, F)) + 0.8 * sq(k - wish) + (el[2] > 0.31 && low > 0 && !this.roams ? 60 * low + 6000 * low * low : 0) + (el[0] > far ? 40 * (el[0] - far) + 4000 * (el[0] - far) ** 2 : 0) + (el[2] - a.S[2] < 0.17 && el[1] < a.S[1] && el[0] < 0.235 ? 2500 * (0.235 - el[0]) ** 2 : 0) + (el[0] < 0.12 ? 60 * (0.12 - el[0]) + 3000 * (0.12 - el[0]) ** 2 : 0); }; // nor does an elbow ever swing in front of the breastbone
        const [lo, hi] = GOES.swing, N = 10, w = (hi - lo) / N; let best = 1e9, n = 0; const all = []; for (let i = 0; i <= N; i++) { all.push(cost(lo + i * w)); if (all[i] < best) { best = all[i]; n = i; } }
        const [l, m, r] = [all[Math.max(0, n - 1)], all[n], all[Math.min(N, n + 1)]], bow = l + r - 2 * m, k = lo + (n + (n > 0 && n < N && bow > 1e-6 ? clamp((l - r) / (2 * bow), -0.5, 0.5) : 0)) * w, j = joints(a.S, elbow(a, k), a.tip, S, U, F); return { swing: k, ...j };
      };
      H.round = (H.round ?? s) + 1; const due = H.round % 3 === 0 || H.seen !== P || H.was !== H.job; H.seen = P; H.was = H.job; // three times a frame's work is spared by looking only now and then: what it finds is smoothed anyway
      let clav, a;
      if (H.job) {
        H.led = false; const name = H.job.name, o = this.held[name], e = name === 'cup' ? [0.6, -0.8, 0.05] : name === 'lantern' ? [0.45, -0.9, -0.1] : [0.5, -0.9, -0.1]; this.work(H, s, h); const from = H.job?.from?.bends ?? KEYS.map((k) => H[k].x), T = this.clear(H, s, flip, flipQ, C, head, room, h);
        clav = shoulder(T[1]); a = arm(socket(clav), T); if (due) H.swing.to = easiest(a, H.want, e).swing; H.swing.step(h, 8, 3.5);
        const el = elbow(a, H.swing.x), j = joints(a.S, el, a.tip, qr(H.want, hs), qr(H.want, hu), qr(H.want, hf)); KEYS.forEach((k, i) => { const x = clamp(j[k], ...GOES[k]); H[k].put(from[i] + (x - from[i]) * (H.sure ?? 1), h, 6); });
        H.q = this.turned(a.S, el, a.tip, H.turned.x, H.back.x, H.aside.x); H.short = Math.hypot(...sub(a.tip, T));
        if (H.led && /lift|hold|lower/.test(H.job?.stage)) { const T_ = H.job.T, g = T_.grasp({ p: [0, 0, 0], q: [0, 0, 0, 1] }, H.job.roll), w = add(sub(g.at, mul(g.f, g.palm)), mul(g.u, g.gap)), by = qm(H.q, qc(this.palm(g.f, g.u))); o.p = flip(sub(a.tip, qr(by, w))); o.q = flipQ(by); const swing = (to) => { const ax = qr(o.q, Y), n = cross(ax, to), l = Math.hypot(...n); if (l < 1e-6) return; o.q = qm(turn(mul(n, 1 / l), Math.atan2(l, dot(ax, to))), o.q); o.p = add(o.p, mul(sub(ax, to), T_.held)); }; // turned in the fingers
          { const ax = qr(o.q, Y), x = clamp(ax[0], -0.05 - 0.12 * Math.abs(ax[1]), 0.05 + 0.12 * Math.abs(ax[1])); if (x !== ax[0]) swing(unit([x, ax[1], ax[2]])); } // never swung round at a neighbour
          // it goes with the hand; but if either end of it touches the table first it slides there, and turns in the fingers
          const ax = qr(o.q, Y), [lo, hi, thick] = T_.ends, room_ = o.p[1] - TOP - thick, y1 = clamp(ax[1], -room_ / hi, room_ / -lo); if (y1 !== ax[1] && Math.abs(y1) < 0.995) { const k = Math.sqrt((1 - y1 * y1) / Math.max(1e-6, 1 - ax[1] * ax[1])); swing([ax[0] * k, y1, ax[2] * k]); }
          if (T_.head) { const deep = TOP + T_.head[0] * Math.abs(qr(o.q, X)[1]) + T_.head[1] * Math.abs(qr(o.q, Z)[1]) - o.p[1] - qr(o.q, Y)[1] * hi; if (deep > 0) o.p[1] += deep; } } // nor does a corner of it
        // or with the hand if that can't quite get to where the thing would have liked to be
        else if (o.out && H.job && H.sure === 1) { const w = H.p.map((m) => m.x), k = clamp((o.p[1] - TOP) / 0.05), by = near([0, 0, 0, 1], qm(H.q, qc(H.want)), k), at = add(qr(by, sub(flip(o.p), w)), add(w, sub(a.tip, T))); o.p = flip(at); o.q = flipQ(qm(by, flipQ(o.q))); }
      } else {
        let p = P.p, f = P.f, u = P.u; if (P.b) { p = add(qr(C.q, p), C.p); f = qr(C.q, f); u = qr(C.q, u); } else if (up) p = add(p, lift);
        if (this.script && s === (this.beatSide ?? 0) && P.p[1] > 1.06 && !P.b && !P.pair) { const b = this.loud; p = add(p, [0.012 * b * Math.sin(t * 2.7), 0.05 * b * this.stress + 0.012 * b * Math.sin(t * 2.1), 0.028 * b * this.stress]); }
        p = [Math.min(p[0], bound(p[2], 0.07)), p[1], p[2]]; if (!this.roams) for (const [name, r, top] of [['cup', 0.1, 1.2], ['lantern', 0.095, 1.28]]) { const o = this.held[name]; if (name === 'lantern' ? !this.lantern : false) continue; if (THINGS[name].side !== s) continue; const c = flip(o.p), palm = add(p, mul(f, 0.1)), dx = palm[0] - c[0], dz = palm[2] - c[2], d = Math.hypot(dx, dz); if (d < r + 0.02 && palm[1] < top && !o.out) p = [p[0], p[1], p[2] - (r + 0.02 - d)]; }
        const q = this.palm(f, u), fast = H.rate > 9.6 ? 1.45 : 1; /* in a fright */ if (due) { const g = easiest(arm(socket(shoulder(p[1])), p), q, P.e ?? [0.5, -1, -0.35]); H.swing.to = g.swing; for (const k of KEYS) H[k].to = clamp(g[k], ...GOES[k]); }
        // between the table and the lap, a hand goes round the edge
        if (!this.roams) { const [x, y, z] = H.p.map((m) => m.x), over_ = (p) => Math.hypot(p[0], SEAT - p[2]) < 1.80; if (y < TOP + 0.06 && p[1] > TOP - 0.05 && over_(p) && !over_([x, y, z])) p = [Math.max(0.23, p[0]), TOP + 0.15, 0.25]; else if (p[1] < TOP - 0.05 && y > TOP - 0.05 && over_([x, y, z])) p = [0.25, Math.max(y, TOP + 0.07), 0.21]; }
        // up to the head and down again it goes beside the face, not through it
        { const y = H.p[1].x, wide = P.crown ? ease(p[1] - 0.03, p[1] - 0.16, y) : p[1] < 1.32 ? ease(1.32, 1.42, y) : 0; if (wide > 0 && !this.roams) p = [p[0] + mixed(0.082, 0.115, ease(0.36, 0.42, this.reach)) * wide, p[1], p[2]]; }
        for (let i = 0; i < 3; i++) { const m = H.p[i]; m.to = p[i]; m.step(h, H.rate, 1.5 * fast); } H.swing.step(h, H.rate, 3 * fast); H.turned.step(h, H.rate, 6 * fast); H.back.step(h, H.rate, 4 * fast); H.aside.step(h, H.rate, 3 * fast);
        H.c.to = P.c; H.i.to = P.i ?? P.c; H.t.to = P.t ?? P.c * 0.4; H.c.step(h); H.i.step(h); H.t.step(h);
        const T = this.clear(H, s, flip, flipQ, C, head, room, h); clav = shoulder(T[1]); a = arm(socket(clav), T); H.q = this.turned(a.S, elbow(a, H.swing.x), a.tip, H.turned.x, H.back.x, H.aside.x); H.short = Math.hypot(...sub(a.tip, T));
      }
      const S0 = a.S, tip = a.tip, el = elbow(a, H.swing.x), u1 = unit(sub(el, S0)), f1 = unit(sub(tip, el)); let n1 = cross(u1, f1); n1 = Math.hypot(...n1) < 1e-4 ? [1, 0, 0] : unit(n1); const qU = frame(this.bind.u, [u1, n1, cross(u1, n1)]), qF = frame(this.bind.f, [f1, n1, cross(f1, n1)]);
      const upper = { q: qU, p: sub(S0, qr(qU, A.S)) }, fore = { q: qF, p: sub(el, qr(qF, A.E)) }, hand = { q: H.q, p: sub(tip, qr(H.q, A.W)) }, [fa, fb, ia, ib, th] = this.bend(hand, H.c.x, H.i.x, H.t.x).slice(11);
      [clav, upper, fore, hand, fa, fb, ia, ib, th].forEach((b, i) => bone(7 + s * 9 + i, flipQ(b.q), flip(b.p))); H.wrist = tip; H.elbow = el; H.S0 = S0;
    }
  }
  // The hand at the end of a bent arm, from how far the forearm is turned and the wrist bent: joints() the other way round.
  turned(S, E, W, turned, back, aside) {
    const { hs, hu, hf } = this.bind, u = unit(sub(E, S)), f = unit(sub(W, E)), c = cross(f, u), n = Math.hypot(...c) < 1e-4 ? [1, 0, 0] : unit(c), b = add(mul(n, Math.cos(turned)), mul(cross(f, n), Math.sin(turned)));
    const l = unit([-Math.tan(aside), -Math.tan(back), 1]), fh = add(mul(hs, l[0]), add(mul(hu, l[1]), mul(hf, l[2]))), bh = unit(sub(hu, mul(fh, dot(hu, fh)))); return frame([fh, bh, cross(fh, bh)], [f, b, cross(f, b)]);
  }
}
const NEAREST = 0.165; // from shoulder to wrist, with the elbow bent as far as sleeve and flesh let it

// ---------------------------------------------------------------- who is who
// Ten people. A seat's face comes from where it is in the room's list, never from its card.
const P = (o) => ({ metal: [0.62, 0.4, 0.13], leather: [0.13, 0.065, 0.03], teeth: [0.5, 0.45, 0.36], fur: [0.2, 0.12, 0.065], iris: [0.10, 0.055, 0.02], pattern: null, scale: 1, ...o });
// Each face: its age and stubble (none at all means a woman, and gfx.js paints her lips, lashes and brows accordingly); its brows (thickness, slant, height); its hairline (front, side); then what heads.py measured: how high the
// mouth is, how far out the lips come, and the size of the eyes.
const FACES = [[1, 0.3, 1.75, 0.15, 0.0165, 0.1, 0.004, -0.0736, 0.0948, 0.0148], [0, 0, 0.74, 0.05, 0.0215, 0.07, -0.006, -0.0633, 0.1059, 0.0155], [0.35, 0.9, 1.4, 0.35, 0.0155, 0, 0, -0.0741, 0.1064, 0.0149], [0.5, 1, 1.65, 0.45, 0.015, 0, 0, -0.0727, 0.0994, 0.0148], [0.12, 0, 0.76, 0.05, 0.0215, 0, 0, -0.0637, 0.1067, 0.0154], [0.12, 0.95, 1.4, 0.25, 0.016, 0.08, 0.012, -0.074, 0.1061, 0.0146], [0.6, 0.6, 1.35, 0.4, 0.015, 0, 0, -0.0758, 0.0949, 0.0147], [0, 0, 0.74, 0.12, 0.0215, 0.064, 0.004, -0.067, 0.096, 0.014], [0.25, 1, 1.45, 0.35, 0.015, 0.08, 0.004, -0.0724, 0.1001, 0.0149], [0.62, 0, 0.7, 0.0, 0.021, 0.08, -0.004, -0.0669, 0.0999, 0.0146]].map((f) => ({ shape: new Float32Array([1, 1, f[0], f[1]]), brow: new Float32Array([f[2], f[3], f[5], f[6]]), fit: new Float32Array([0.0615 / -f[7], f[8] - 0.0905, f[4], f[9]]), lips: [0, 1.428 + f[7] - 0.0080, f[8] + 0.022] }));
// Beards, hoods and fur that a hand has to go round: middle and half-sizes. Then how deep the chest is with everything on, the fur that lies
// on it, and what someone under a heavy fur does instead of the things he can't reach round it to do.
const SOFT = { shrug: 'open' }, FUR = [[[0, 1.215, 0.055], [0.115, 0.135, 0.130]]], PELT = [[[0, 1.215, 0.045], [0.21, 0.135, 0.145]]], HEAVY = { chin: 'fist', cheek: 'table2', mouth: 'fist', brow: 'table2', heart: 'fist', fold: 'table', fold2: 'table2', clasp: 'table', pray: 'table2', ...SOFT };
const BROAD = { ...HEAVY, hide: 'hide2', table: 'wide', table2: 'wide', cheek: 'wide', brow: 'wide', fold: 'wide', fold2: 'wide', clasp: 'wide', pray: 'wide' };
const EXTRA = {
  0: { head: [[[0, 1.29, 0.075], [0.075, 0.13, 0.055]], [[0, 1.36, 0], [0.118, 0.2, 0.108]]], chest: [0.215, 0.25, 0.155], front: FUR, instead: { ...SOFT, cheek: 'table2' } }, 1: { head: [[[0, 1.45, 0], [0.108, 0.10, 0.125]]], chest: [0.19, 0.25, 0.155], front: FUR, instead: { ...SOFT, brow: 'chin' } },
  2: { head: [[[0, 1.42, -0.01], [0.122, 0.145, 0.13]], [[0, 1.27, 0.035], [0.17, 0.09, 0.105]]], chest: [0.208, 0.25, 0.166], out: 0.012, instead: { heart: 'heart2' } }, 3: { head: [[[0, 1.4, 0.0], [0.108, 0.14, 0.118]]], chest: [0.24, 0.27, 0.185], front: PELT, instead: HEAVY, out: 0.035 },
  4: { head: [[[0, 1.4, -0.01], [0.115, 0.15, 0.125]], [[0, 1.24, 0.03], [0.16, 0.10, 0.125]]] }, 5: { head: [[[0, 1.44, 0], [0.106, 0.12, 0.115]]], chest: [0.208, 0.25, 0.166], out: 0.012, instead: { heart: 'heart2' } },
  6: { head: [[[0, 1.30, 0.07], [0.078, 0.11, 0.062]]], chest: [0.21, 0.25, 0.20], front: PELT, instead: BROAD, out: 0.03 }, 7: { head: [[[0, 1.36, 0], [0.122, 0.2, 0.108]]], chest: [0.19, 0.25, 0.155], front: FUR, instead: SOFT, out: 0.02 },
  8: { head: [[[0, 1.31, 0.07], [0.075, 0.12, 0.064]]], chest: [0.222, 0.26, 0.172], front: PELT, instead: BROAD, out: 0.02 }, 9: { head: [[[0, 1.43, -0.005], [0.110, 0.130, 0.122]]], chest: [0.235, 0.26, 0.165], front: FUR, instead: SOFT, out: 0.02 },
};
const ARMOUR = ['pauldron', 'pauldronR', 'glove', 'gloveR'], GLOVES = ['glove', 'gloveR'];
export const CAST = [
  P({ body: 'robe', sleeve: 0, wear: ['collar'], skin: [0.54, 0.345, 0.255], a: [0.050, 0.062, 0.095], b: [0.030, 0.040, 0.075], hair: [0.56, 0.53, 0.48], leather: [0.105, 0.052, 0.024], fur: [0.30, 0.27, 0.235], iris: [0.1, 0.16, 0.22] }),
  P({ body: 'maiden', sleeve: 1, wear: [...ARMOUR, 'stole'], skin: [0.61, 0.385, 0.285], a: [0.055, 0.105, 0.068], b: [0.34, 0.24, 0.075], hair: [0.26, 0.115, 0.040], leather: [0.122, 0.056, 0.027], fur: [0.27, 0.185, 0.115], iris: [0.05, 0.11, 0.05], scale: 0.95 }),
  P({ body: 'coat', sleeve: 1, wear: ARMOUR, skin: [0.092, 0.044, 0.025], a: [0.115, 0.075, 0.042], b: [0.052, 0.044, 0.036], hair: [0.012, 0.009, 0.008], leather: [0.095, 0.045, 0.021], fur: [0.16, 0.105, 0.065], iris: [0.034, 0.016, 0.008], scale: 1.02 }),
  P({ body: 'broad', sleeve: 2, wear: [...GLOVES, 'cloak', 'collar'], skin: [0.375, 0.218, 0.122], a: [0.23, 0.205, 0.165], b: [0.20, 0.020, 0.021], hair: [0.026, 0.016, 0.011], leather: [0.080, 0.036, 0.018], fur: [0.115, 0.085, 0.065], metal: [0.46, 0.44, 0.42], scale: 1.03, iris: [0.085, 0.042, 0.014] }),
  P({ body: 'gown', sleeve: 0, wear: [], skin: [0.255, 0.135, 0.07], a: [0.150, 0.034, 0.040], b: [0.055, 0.060, 0.090], hair: [0.014, 0.01, 0.009], leather: [0.110, 0.050, 0.024], scale: 0.95, iris: [0.045, 0.021, 0.01] }),
  P({ body: 'coat', sleeve: 1, wear: ARMOUR, skin: [0.15, 0.073, 0.04], a: [0.215, 0.080, 0.022], b: [0.44, 0.25, 0.055], hair: [0.016, 0.011, 0.009], leather: [0.098, 0.044, 0.021], fur: [0.21, 0.145, 0.09], iris: [0.05, 0.024, 0.011], scale: 1.02 }),
  P({ body: 'stout', sleeve: 1, wear: [...ARMOUR, 'mantle'], skin: [0.43, 0.262, 0.15], a: [0.085, 0.040, 0.075], b: [0.36, 0.24, 0.09], hair: [0.105, 0.098, 0.092], leather: [0.110, 0.046, 0.021], fur: [0.225, 0.185, 0.145], scale: 1.02, iris: [0.04, 0.019, 0.01] }),
  P({ body: 'maiden', sleeve: 1, wear: [...ARMOUR, 'stole'], skin: [0.49, 0.318, 0.208], a: [0.050, 0.070, 0.150], b: [0.42, 0.41, 0.42], hair: [0.012, 0.01, 0.011], leather: [0.070, 0.040, 0.028], fur: [0.34, 0.32, 0.30], metal: [0.50, 0.50, 0.52], scale: 0.95, iris: [0.045, 0.021, 0.01] }),
  P({ body: 'broad', sleeve: 1, wear: [...ARMOUR, 'mantle'], skin: [0.575, 0.355, 0.262], a: [0.085, 0.098, 0.040], b: [0.055, 0.105, 0.035], hair: [0.235, 0.138, 0.058], leather: [0.118, 0.053, 0.025], fur: [0.185, 0.125, 0.078], iris: [0.09, 0.17, 0.25], scale: 1.03 }),
  P({ body: 'gown', sleeve: 0, wear: ['stole'], skin: [0.315, 0.18, 0.098], a: [0.075, 0.062, 0.066], b: [0.33, 0.115, 0.095], hair: [0.25, 0.24, 0.235], leather: [0.100, 0.046, 0.024], fur: [0.20, 0.17, 0.15], metal: [0.62, 0.42, 0.15], scale: 0.93, iris: [0.045, 0.023, 0.012] }),
].map((c, i) => ({ ...c, head: `p${i}`, cuff: [0.084, 0.064, 0.068][c.sleeve], ...FACES[i], extra: EXTRA[i], pal: new Float32Array([...c.skin, ...c.a, ...c.b, ...c.hair, ...c.metal, ...c.leather, ...c.teeth, ...c.fur]), iris: new Float32Array(c.iris), pattern: c.pattern && new Float32Array(c.pattern) }));
export { add, sub, mul, dot, cross, unit, clamp, ease, lerp, flat, turn, qr, qm, near };
