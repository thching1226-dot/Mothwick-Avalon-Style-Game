import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RUSHES, across, everything, go, room, rush, stage } from './stage.mjs';
import { beside } from '../src/rooms.js';

const { BONES, CAST, HANDS, LIPS, PACE_LENGTH, Person, RING, SEAT, THINGS, TOP, TOUCH, add, dice, joints, mul, qr, stride, sub, unit } = await import('/hall/people.js');
const { COLS, EACH, MOST, NEAREST, ROWS, Wind } = await import('/hall/wind.js');

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url));
const meta = JSON.parse(read('3d/hall.json'));

const lite = JSON.parse(read('3d/hall-lite.json'));

for (const [file, list, most] of [['hall', meta, 9.8e6], ['hall-lite', lite, 6e5]]) test(`the sculptures in ${file} match their list`, () => {
  const data = read(`3d/${file}.bin`);
  assert.equal(data.byteLength, list.verts * 16 + list.indices * 2);
  const index = new Uint16Array(data.buffer.slice(data.byteOffset + list.verts * 16, data.byteOffset + data.byteLength));
  for (const [name, m] of Object.entries(list.meshes)) {
    let top = 0;
    for (let i = m.i; i < m.i + m.count; i++) top = Math.max(top, index[i]);
    assert.ok(top < m.verts, `${name} points past its own corners`);
    for (let v = m.v; v < m.v + m.verts; v += 7) {
      const at = v * 16;
      assert.ok(data[at + 12] < 40 && data[at + 13] < BONES && data[at + 14] < BONES, `${name} uses a material or bone that doesn't exist`);
    }
  }
  assert.ok(data.byteLength < most, `${file}.bin has grown to ${data.byteLength} bytes`);
});

test('every part a person needs has been sculpted, for screens and for phones', () => {
  assert.equal(CAST.length, 10);
  assert.equal(new Set(CAST.map((c) => c.head)).size, 10, 'ten different faces');
  for (const list of [meta, lite]) for (const c of CAST) for (const k of [c.head, c.body, `sleeve${c.sleeve}`, `sleeve${c.sleeve}R`, 'hand', 'handR', ...c.wear, 'goblet', 'sword', 'lantern', 'hammer']) assert.ok(list.meshes[k], k);
});

const bones = new Float32Array(BONES * 12 * 12);
const seat = (row = 0) => { const p = new Person(meta.arm, row, bones, row); p.sit(0.4, SEAT); p.at = [0, 1.36, 0]; return p; };
const run = (p, s) => { for (let i = 0; i < s * 60; i++) p.update(1 / 60); };

test('hands get where they are going, and arms keep their length', () => {
  for (const [name, pose] of Object.entries(HANDS)) for (const s of [0, 1]) { // one hand at a time: where both would be in the same place, they give way to each other
    if (s && /^hide/.test(name)) continue; // the cup stands there; only the left hand is ever put up round a card
    const p = seat(); p.hand(s, pose); p.hand(1 - s, 'table'); run(p, 2.5);
    const h = p.hands[s], off = Math.hypot(h.p[0].x - h.wrist[0], h.p[1].x - h.wrist[1], h.p[2].x - h.wrist[2]);
    assert.ok(off < 0.06, `${name}: the wrist stops ${(off * 100).toFixed(1)} cm short`);
    for (const h of p.hands) if (h.wrist[2] > 0.37) assert.ok(h.wrist[1] > 0.995, `${name}: a wrist is inside the table`);
    assert.ok(bones.every(Number.isFinite), name);
    for (let b = 0; b < BONES; b++) { // bones turn; they never stretch or skew
      const r = [0, 1, 2].map((i) => [...bones.subarray(b * 12 + i * 4, b * 12 + i * 4 + 3)]);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(r[i][0] * r[j][0] + r[i][1] * r[j][1] + r[i][2] * r[j][2] - (i === j)) < 1e-3, `${name}, bone ${b}`);
    }
  }
});

test('nobody twitches: going from any gesture to any other is smooth', () => {
  const names = Object.keys(HANDS), p = seat(3); let last = null, before = null, worst = 0;
  for (let k = 0; k < 40; k++) {
    p.both(names[(k * 7) % names.length], names[(k * 11 + 3) % names.length]);
    for (let i = 0; i < 40; i++) {
      p.update(1 / 60);
      const now = p.hands.map((h) => [...h.wrist]);
      if (last) for (const s of [0, 1]) { const d = Math.hypot(...now[s].map((v, j) => v - last[s][j])); worst = Math.max(worst, d); }
      before = last; last = now;
    }
  }
  assert.ok(worst < 0.09, `a wrist jumped ${(worst * 100).toFixed(1)} cm in one frame`);
  assert.ok(before);
});

test('people look at whoever they are told to', () => {
  const a = seat(1), b = seat(2); b.sit(-0.9, SEAT); run(b, 1); a.at = b.world(b.eyeAt); run(a, 2);
  const from = a.world(a.eyeAt), to = b.world(b.eyeAt), d = to.map((v, i) => v - from[i]), l = Math.hypot(...d), eye = a.look.subarray(0, 3);
  assert.ok((d[0] * eye[0] + d[1] * eye[1] + d[2] * eye[2]) / l > 0.97);
});

test('a sip: the cup is held, not worn, meets the lips, and goes back exactly where it was', () => {
  const p = seat(2), cup = p.held.cup, home = [...cup.p], stages = []; run(p, 1); p.take('cup', 'drink');
  let grip = null, nearest = 9, tip = 0;
  for (let i = 0; i < 60 * 8 && p.busy(1); i++) {
    p.update(1 / 60); const j = p.hands[1].job; if (j && j.stage !== stages.at(-1)) stages.push(j.stage);
    assert.ok(cup.p[1] > TOP - 1e-6, 'the cup sinks into the table');
    if (!j || !/lift|hold|lower/.test(j.stage)) { grip = null; continue; }
    const w = p.hands[1].wrist, hand = [-w[0], w[1], w[2]], off = Math.hypot(...sub(hand, add(cup.p, qr(cup.q, [0, 0.108, 0])))); // from the wrist to where the palm meets the cup
    if (grip != null) assert.ok(Math.abs(off - grip) < 0.004, 'the cup slides in the hand'); grip = off;
    if (j.stage === 'hold') { const rim = add(cup.p, qr(cup.q, [0, 0.18, -0.046])), lips = add(qr(p.headQ, LIPS), p.headP); nearest = Math.min(nearest, Math.hypot(...sub(rim, lips))); tip = Math.max(tip, Math.acos(qr(cup.q, [0, 1, 0])[1])); }
  }
  assert.deepEqual(stages, ['reach', 'close', 'lift', 'hold', 'lower', 'open']);
  assert.ok(nearest < 0.012, `the rim stops ${(nearest * 1000).toFixed(0)} mm from the lips`); assert.ok(tip > 0.5, 'nobody drinks from a level cup');
  assert.deepEqual([...cup.p], home);
});

// How an arm is bent, in degrees, worked out from the bones as they are drawn.
const bent = (p, s) => { const H = p.hands[s], A = p.arm, d = 180 / Math.PI, j = joints(H.S0, H.elbow, H.wrist, qr(H.q, unit(A.side)), qr(H.q, unit(A.up)), qr(H.q, unit(A.fwd))); return { elbow: j.elbow * d, turned: j.turned * d, back: j.back * d, aside: j.aside * d, lift: j.lift * d, out: Math.atan2(j.u[0], -j.u[1]) * d }; };

// Measured in people drinking from a glass (Murphy and others, 2006): the elbow bends to about 136 degrees, and the upper arm goes 39 (give or take 13) out to the side.
test('drinking is done with the elbow, not by lifting the whole arm', () => {
  for (let who = 0; who < 10; who++) {
    const p = seat(who); p.reach = 0.349; run(p, 1); p.take('cup', 'drink'); let elbow = 0, out = 0, aside = 0, back = 0, turned = 0, last = null, fast = 0;
    for (let i = 0; i < 60 * 9 && p.busy(1); i++) { p.update(1 / 60); const b = bent(p, 1); elbow = Math.max(elbow, b.elbow); out = Math.max(out, b.out); aside = Math.max(aside, Math.abs(b.aside)); back = Math.max(back, Math.abs(b.back)); turned = Math.max(turned, Math.abs(b.turned)); if (last) fast = Math.max(fast, Math.hypot(...sub(p.hands[1].elbow, last)) * 60); last = [...p.hands[1].elbow]; }
    assert.ok(elbow > 118 && elbow < 145, `the elbow bends ${elbow.toFixed(0)}`); assert.ok(out < 72, `the arm is lifted ${out.toFixed(0)} out to the side`); assert.ok(aside < 40 && back < 60 && turned < 80, `the wrist goes ${aside.toFixed(0)} sideways and ${back.toFixed(0)} back, the forearm ${turned.toFixed(0)} round`); assert.ok(fast < 1.2, `the elbow is flung at ${fast.toFixed(1)} m/s`);
  }
});

test('nothing anybody does bends a joint further than it goes', () => {
  for (const reach of [0.5, 0.349]) for (const [name, pose] of Object.entries(HANDS)) {
    const p = seat(3); p.reach = reach; p.hand(0, pose); p.hand(1, pose.cross ? (name === 'fold' ? 'fold2' : 'fold') : pose.pair ? pose : 'table'); run(p, 2.5); const b = bent(p, 0);
    assert.ok(b.aside < 40 && b.aside > -30 && b.back < 70 && b.back > -60 && Math.abs(b.turned) < 95 && b.elbow < 152 && b.lift < 118, `${name}: ${JSON.stringify(b, (k, v) => (typeof v === 'number' ? Math.round(v) : v))}`);
  }
  for (const [name, T] of Object.entries(THINGS)) { const p = seat(3); p.reach = 0.349; run(p, 1); p.take(name); run(p, 4); const b = bent(p, T.side); assert.ok(b.aside < 40 && b.aside > -30 && Math.abs(b.back) < 60 && Math.abs(b.turned) < 95 && b.lift < 100, `holding the ${name}: ${JSON.stringify(b, (k, v) => (typeof v === 'number' ? Math.round(v) : v))}`); }
});

test('walking: the foot that is down stays where it was put', () => {
  const foot = (t) => { const [hip, knee] = stride(t); return 0.43 * Math.sin(hip) + 0.48 * Math.sin(hip - knee); }, put = foot(0.02) + PACE_LENGTH * 0.02; let slip = 0, folds = 0, jump = 0;
  for (let t = 0.02; t < 0.56; t += 0.02) slip = Math.max(slip, Math.abs(foot(t) + PACE_LENGTH * t - put)); assert.ok(slip < 0.02, `it slides ${(slip * 100).toFixed(1)} cm`);
  for (let t = 0; t < 1; t += 0.01) { const [h, k] = stride(t), [h2, k2] = stride(t + 0.01); folds = Math.max(folds, k); assert.ok(k > -0.01, 'a knee bends backwards'); jump = Math.max(jump, Math.abs(h2 - h), Math.abs(k2 - k)); } assert.ok(folds > 0.75 && folds < 1.35, `the knee folds ${(folds * 57).toFixed(0)} degrees`); assert.ok(jump < 0.15, `a joint jumps ${(jump * 57).toFixed(0)} degrees`);
});

test('pointing comes from the elbow, in front of your own chest, and never into a neighbour', () => {
  for (const reach of [1.257, 0.785, 0.628]) for (let who = 0; who < 10; who += 3) for (let turn_ = reach; turn_ < 2 * Math.PI - 0.1; turn_ += reach) { // everyone at a table of five, eight or ten
    const p = seat(who); p.reach = reach; run(p, 1); const other = [Math.sin(0.4 + turn_) * SEAT, 1.3, -Math.cos(0.4 + turn_) * SEAT]; let side = 0; p.at = other; for (let i = 0; i < 84; i++) { side = p.point(other); p.update(1 / 60); }
    const h = p.hands[side], b = bent(p, side), l = p.local(other), k = side ? -1 : 1, where = `${Math.round((turn_ * 180) / Math.PI)} degrees round, person ${who}: ${JSON.stringify(b, (_, v) => (typeof v === 'number' ? Math.round(v) : v))}`;
    assert.ok(h.wrist[1] < 1.24 && h.wrist[1] > 1.06, `the hand is at chest height, not ${h.wrist[1].toFixed(2)}: ${where}`); assert.ok(h.elbow[1] < h.wrist[1] - 0.03, `the elbow stays under the hand: ${where}`); assert.ok(b.elbow > 45 && b.lift < 62, `the arm is bent and close: ${where}`); assert.ok(b.aside < 40 && b.aside > -30 && Math.abs(b.back) < 50 && Math.abs(b.turned) < 95, `no joint is forced: ${where}`);
    assert.ok(h.wrist[0] < (SEAT - h.wrist[2]) * Math.tan(reach / 2), `the hand stays at its owner's place: ${where}`); assert.ok(l[0] * k > -0.35, `with the nearer hand: ${where}`);
  }
});

test('a lantern is held out on your feet, below the shoulder, with the elbow down and your own face clear of it', () => {
  for (let who = 0; who < 10; who++) for (const a of [-0.9, -0.4, 0, 0.12]) {
    const p = seat(who); p.reach = 0.628; p.lantern = true; run(p, 1); p.take('lantern'); let highest = -9;
    for (let i = 0; i < 60 * 4; i++) { const j = p.hands[1].job; if (/lift|hold/.test(j.stage)) { p.rise.to = 1; j.at ??= { p: [...j.T.hold.p], q: [0, 0, 0, 1] }; const to = [-0.17 + 0.41 * Math.sin(a), 1.24 - RING, 0.07 + 0.41 * Math.cos(a)]; j.at.p = j.at.p.map((v, q) => v + (to[q] - v) * 0.045); } p.update(1 / 60); if (/lift|hold/.test(j.stage)) highest = Math.max(highest, p.hands[1].wrist[1] - p.eyeAt[1]); const o = p.held.lantern.p, c = p.held.cup.p; assert.ok(o[1] > TOP - 0.004, 'it sinks into the table'); if (o[1] < c[1] + 0.19) assert.ok(Math.hypot(o[0] - c[0], o[2] - c[2]) > 0.108, `it knocks the cup over at ${(i / 60).toFixed(1)} s`); }
    const h = p.hands[1], b = bent(p, 1), flame = add(p.held.lantern.p, [0, 0.1, 0]), where = `${a}, person ${who}: ${JSON.stringify(b, (_, v) => (typeof v === 'number' ? Math.round(v) : v))}`; assert.ok(highest < -0.03, `the hand goes up past the eyes by ${highest.toFixed(3)}: ${where}`); assert.ok(h.elbow[1] < h.wrist[1] - 0.05, `the elbow is under the hand: ${where}`);
    assert.ok(Math.hypot(...sub(flame, p.eyeAt)) > 0.42, `the flame is ${Math.hypot(...sub(flame, p.eyeAt)).toFixed(2)} m from your own face: ${where}`); assert.ok(b.aside < 40 && b.aside > -30 && Math.abs(b.back) < 60 && Math.abs(b.turned) < 95 && b.lift < 85, `no joint is forced: ${where}`);
  }
});

test('the wind keeps to the wall, never jumps, never quite stops, and is all gone once the hole is', () => {
  const many = [0.6, -0.5, 1.4].map((a) => ({ a, R: 6, cy: 3.35 }));
  for (const holes of [many.slice(0, 1), many]) {
    const w = new Wind(dice(`wind${holes.length}`)), had = new Map(); let still = 0, fallen = 0, seen = 0;
    for (let i = 0; i < 2400; i++) {
      w.step(1 / 60, holes, i % 600 < 150 ? 1 : 0); const f = w.draw(); assert.ok(f.corners <= MOST * ROWS * COLS); let mist = 0;
      for (let c = 0; c < f.corners; c++) { const o = c * EACH, x = f.data[o], y = f.data[o + 1], z = f.data[o + 2], m = f.data[o + 6]; for (let q = 0; q < EACH; q++) if (!Number.isFinite(f.data[o + q])) assert.fail(`corner ${c} is lost`); if (m < 0.01) continue; mist++; if (Math.hypot(x, z) < NEAREST) assert.fail(`it comes ${Math.hypot(x, z).toFixed(2)} m from the middle of the table`); if (y < 1.2 || y > 4.6) assert.fail(`it is ${y.toFixed(1)} m up`); }
      if (i > 120) { still = mist > 60 ? 0 : still + 1; assert.ok(still < 180, `nothing stirs for three seconds, ${holes.length} open`); }
      for (const s of w.sheets) { const was = had.get(s) ?? { p: new Float32Array(s.p.length), rows: 0 }; for (let q = 0; q < was.rows * COLS * 3; q += 3) { const d = Math.hypot(s.p[q] - was.p[q], s.p[q + 1] - was.p[q + 1], s.p[q + 2] - was.p[q + 2]); if (d > 0.09) assert.fail(`it jumps ${d.toFixed(2)} m in one picture`); fallen += s.p[q + 1] - was.p[q + 1]; seen++; } was.p.set(s.p); was.rows = s.rows; had.set(s, was); }
    }
    assert.ok((fallen / seen) * 60 < -0.05, 'cold air sinks');
    for (let i = 0; i < 600; i++) w.step(1 / 60, [], 0); assert.equal(w.draw().parts.length, 0);
  }
});

// art/hall/check.py measures the real sculptures against one another; this is the quick version, run every time.
test('through a whole game, no hand goes into the table, a cup, or the other arm', () => {
  const worst = {}, note = (k, d, where) => { if (d > (worst[k]?.[0] ?? 0)) worst[k] = [d, where]; };
  const rod = (p, a, b) => { const d = sub(b, a), t = Math.min(1, Math.max(0, sub(p, a).reduce((s, v, i) => s + v * d[i], 0) / d.reduce((s, v) => s + v * v, 0))); return Math.hypot(...sub(p, add(a, mul(d, t)))); };
  for (const n of [5, 10]) everything(n, `CODE${n}`, (hall, name) => {
    for (const p of hall.people.values()) for (const s of [0, 1]) {
      const H = p.hands[s], A = p.arm, m = (v) => (s ? [-v[0], v[1], v[2]] : v), J = p.bend({ q: H.q, p: sub(H.wrist, qr(H.q, A.W)) }, H.c.x, H.i.x, H.t.x), where = `${n} people, ${name}, ${hall.time.toFixed(1)} s, seat ${p.order}, ${H.job?.name ?? 'free'}`, O = p.hands[1 - s], mo = (v) => (s ? v : [-v[0], v[1], v[2]]);
      TOUCH.forEach(([b, x, y, z], i) => {
        const v = m(add(qr(J[b].q, add(A.W, add(mul(A.side, x), add(mul(A.up, y), mul(A.fwd, z))))), J[b].p)); if (!i) return;
        if (Math.hypot(v[0], SEAT - v[2]) < 1.7 && v[1] > 0.85) note('table', TOP + 0.004 - v[1], where);
        if (H.job?.name !== 'cup') { const c = p.held.cup; note('cup', 0.042 - rod(v, c.p, add(c.p, qr(c.q, [0, 0.18, 0]))), where); }
        if (O.elbow) note('arm', 0.030 - rod(v, mo(O.elbow), mo(O.wrist)), where);
      });
    }
  }, 0.5);
  for (const [k, [d, where]] of Object.entries(worst)) assert.ok(d < 0.006, `a hand goes ${(d * 1000).toFixed(0)} mm into the ${k}: ${where}`);
});

test('on a slow device nobody shakes themselves to pieces', () => {
  for (const step of [1 / 29.5, 1 / 18, 0.1]) everything(7, 'SLOW', (hall, name) => {
    for (const p of hall.people.values()) {
      const at = p.row * BONES * 12, b = hall.gfx.bones; for (let i = 0; i < BONES * 12; i++) assert.ok(Math.abs(b[at + i]) < (i % 4 === 3 ? 2.6 : 1.001), `${name}: a bone has gone to ${b[at + i]} at ${(1 / step).toFixed(0)} pictures a second`);
      for (const k of p.face) assert.ok(Math.abs(k) < 1.8, `${name}: a face has come apart`);
    }
  }, 0.4, step);
});

test('two devices that joined at different times and run at different speeds show the same scene', () => {
  const S = room(8, 'SYNC'); S.players.forEach((p, i) => (p.face = i)); let clock = 0;
  const a = stage(), b = stage(), now = () => clock, opts = () => ({ elapsed: clock, now }); a.show(S, opts());
  const both = (s, late) => { for (let t = 0; t < s; t += 0.2) { go(a, 0.199); if (late) for (let i = 0; i < 5; i++) b.tick(0.04); clock += 0.2; } };
  both(37, false); b.show(S, opts()); both(14, true); // a phone that arrives half a minute late, drawing 25 pictures a second
  let talks = 0, seen = 0, apart = 0;
  for (let k = 0; k < 60; k++) {
    both(0.4, true); const said = (h) => h.talks.filter((t) => clock > t.from + 0.4 && clock < t.until - 0.4).map((t) => `${t.p.id} to ${t.to.id} from ${t.from.toFixed(3)}`).sort(); assert.deepEqual(said(a), said(b)); talks += said(a).length;
    for (const [id, p] of a.people) { const q = b.people.get(id); assert.equal(p.cast, q.cast); for (const s of [0, 1]) { seen++; const d = Math.hypot(...sub(p.hands[s].wrist, q.hands[s].wrist)); if (d > 0.08) apart++; } }
  }
  assert.ok(talks > 60, 'nobody said much');
  assert.ok(apart / seen < 0.06, `hands are somewhere else ${((apart / seen) * 100).toFixed(1)}% of the time`);
});

test('phones only ever fetch the light copy, and the hall never asks for a role before the end', () => {
  const app = read('app.js').toString(), hall = read('hall/hall.js').toString(), light = hall.slice(hall.indexOf('async loadLite()'), hall.indexOf('async load()'));
  assert.ok(!/^import .*hall\//m.test(app) && /new Hall\(veilBox, \{ lite: true \}\)/.test(app));
  assert.ok(light.includes('/3d/hall-lite.bin') && !/hall\.bin|gfx\.js|window-/.test(light), 'the light copy loads something heavy');
  assert.match(hall, /async load\(\) \{\n\s+if \(this\.lite\) \{[^\n]*return this\.open\(\); \}/);
  assert.ok(!/\.me\b/.test(hall), 'the hall must never look at anyone’s own card');
  for (const line of hall.split('\n')) if (/\broles\b/.test(line)) assert.match(line, /ph === 'end'/);
});

test('someone new brings a chair: they walk in, set it down, go round it, sit, and are then like everybody else', () => {
  for (const [n, seat] of [[1, 0], [5, 4], [7, 2], [10, 9]]) {
    const S = room(n, 'NEW' + n), hall = stage(), [comer] = S.players.splice(seat, 1); if (n > 1) { hall.show(S); go(hall, 1); }
    S.players.splice(seat, 0, { ...comer, came: 0 }); hall.show(S); const p = hall.people.get(comer.id); assert.ok(p.arrival, 'they do not just appear'); const stages = [], first = [...p.place]; let was = null, chair = null, worst = 0, slid = 0, laid = null;
    go(hall, 16, () => {
      if (!p.arrival) laid ??= !p.held.sword.out && !p.held.cup.out && p.cupFade === 1;
      if (p.arrival && stages.at(-1) !== p.arrival.stage) stages.push(p.arrival.stage);
      const at = [p.m[12], p.m[14]]; if (was && p.fade > 0.05) worst = Math.max(worst, Math.hypot(at[0] - was[0], at[1] - was[1])); was = at;
      const c = p.chairAt; if (c) { const foot = [c[12], c[14]]; if (chair && p.fade > 0.05) slid = Math.max(slid, Math.hypot(foot[0] - chair[0], foot[1] - chair[1])); chair = foot; }
    }, 1 / 60);
    assert.deepEqual(stages, ['in', 'set', 'round', 'sit', 'settle'], `${n} people: ${stages}`); assert.ok(!p.arrival && p.rise.x < 0.02 && !p.roams, 'seated in the end');
    assert.ok(worst < 0.055, `${n} people: they move ${(worst * 100).toFixed(1)} cm in one frame`); assert.ok(slid < 0.055, `${n} people: the chair moves ${(slid * 100).toFixed(1)} cm in one frame`); void first;
    assert.ok(laid, 'sword and cup are on the table by the time they have settled');
  }
});

test('a crowd comes in at once: nobody walks into anybody, into anybody\'s chair, or has to move out of the way', () => {
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const kind of Object.keys(RUSHES)) {
    const kept = new Map(), near = { chairs: [9], people: [9], 'somebody and another\'s chair': [9] }; let seated = 0;
    const note = (k, d, a, b, t) => { if (d < near[k][0]) near[k] = [d, `${kind}, ${t.toFixed(1)} s: ${a.id} (${a.arrival?.stage ?? 'seated'}) and ${b.id} (${b.arrival?.stage ?? 'seated'})`]; };
    const hall = rush(kind, (hall) => {
      const P = [...hall.people.values()].filter((p) => p.fade > 0.05 && !p.waits), at = (p) => [p.m[12], p.m[14]], chair = (p) => (p.chairAt ? [p.chairAt[12], p.chairAt[14]] : at(p));
      for (const p of P) {
        if (p.arrival) seated = hall.time; if (!p.arrival?.planted) { kept.delete(p.id); continue; }
        if (kept.has(p.id)) assert.ok(Math.abs(kept.get(p.id) - p.angleNow) < 1e-6, `${kind}: ${p.id}'s place moves while they are going round their chair`); kept.set(p.id, p.angleNow);
      }
      for (const a of P) for (const b of P) if (a !== b) { note('chairs', apart(chair(a), chair(b)), a, b, hall.time); note('people', apart(at(a), at(b)), a, b, hall.time); note('somebody and another\'s chair', apart(at(a), chair(b)), a, b, hall.time); }
    }, 0.1, 1 / 30);
    for (const [k, [d, where]] of Object.entries(near)) assert.ok(d > 0.69, `${k} are ${(d * 100).toFixed(0)} cm apart: ${where}`);
    const left = [...hall.people.values()].filter((p) => !p.leaving); assert.ok(left.length >= 9 && left.every((p) => !p.arrival && p.fade === 1), `${kind}: everybody has a seat in the end`); assert.ok(seated < 50, `${kind}: the last one is still finding their seat after ${seated.toFixed(0)} s`);
  }
});

test('someone new sits down at the end with fewer people, and the game goes round in the order they sit', () => {
  const S = room(10); assert.deepEqual(S.players.map((p) => p.place), [0, -1, 1, -2, 2, -3, 3, -4, 4, -5]); assert.deepEqual(across(S), ['p9', 'p7', 'p5', 'p3', 'p1', 'p0', 'p2', 'p4', 'p6', 'p8']);
  S.players = S.players.filter((p) => ![1, -2].includes(p.place)); assert.equal(beside(S.players), 5, 'never into a gap between two people'); assert.equal(beside([]), 0);
});

// How far a wrist, a forearm and an elbow go in a healthy adult: about 60 degrees back and forward at the wrist, 20 towards the thumb, 30 towards the little finger, 80 each way in the forearm, 145 at the elbow (American Academy of
// Orthopaedic Surgeons). A startled hand moves at some 2 metres a second, and no faster here.
test('through a crowd coming in and a whole game, every joint stays within reach and no hand darts about', () => {
  const worst = {}, most = { elbow: 148, turned: 82, bent: 60, aside: 32, lift: 125, speed: 2.4, twist: 700 }, note = (k, v, where) => { if (v > (worst[k]?.[0] ?? 0)) worst[k] = [v, where]; };
  const look = () => { const was = new Map(); return (hall, name) => { for (const p of hall.people.values()) for (const s of [0, 1]) {
    if (p.fade < 0.05) continue; const H = p.hands[s], b = bent(p, s), key = p.id + s, w = was.get(key), where = `${name}, ${hall.time.toFixed(1)} s, seat ${p.order}, ${s ? 'right' : 'left'} hand, ${H.job ? `${H.job.name}:${H.job.stage}` : p.arrival?.stage ?? 'free'}`;
    note('elbow', b.elbow, where); note('turned', Math.abs(b.turned), where); note('bent', Math.abs(b.back), where); note('aside', Math.abs(b.aside), where); note('lift', b.lift, where);
    if (w && hall.time - w.t < 0.02) { const h = hall.time - w.t; note('speed', Math.hypot(...sub(H.wrist, w.at)) / h, where); note('twist', Math.abs(b.turned - w.turned) / h, where); } was.set(key, { at: [...H.wrist], turned: b.turned, t: hall.time });
  } }; };
  rush('ten at once', look(), 0); rush('the game begins', look(), 0); everything(8, 'BEND', look(), 0);
  for (const [k, [v, where]] of Object.entries(worst)) assert.ok(v < most[k], `${k}: ${v.toFixed(1)} in ${where}`);
});

test('people who were here before you opened the page are already seated, and nobody walks in on a game', () => {
  const S = room(6, 'OLD'), hall = stage(); S.players.forEach((p) => { p.came = 60_000; }); hall.show(S); assert.ok([...hall.people.values()].every((p) => !p.arrival && p.rise.x < 0.02));
  const L = room(6, 'LATE'), late = stage(); L.players.forEach((p) => { p.came = 500; }); L.game = { phase: 'propose', seats: L.players.map((p) => p.id), leader: 'p0', window: 0, windows: Array.from({ length: 5 }, () => ({ result: null, party: [], proposals: [], size: 3 })), candles: { total: 5, left: 5 }, picks: [], waiting: [], lantern: null }; late.show(L);
  assert.ok([...late.people.values()].every((p) => !p.arrival));
});

test('every sculpture has lighter versions, made from the same corners, that keep the whole face', () => {
  const far = JSON.parse(read('3d/hall-lod.json')), data = read('3d/hall-lod.bin'), index = new Uint16Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)); assert.equal(far.of, meta.made, 'they go with these sculptures and no others'); assert.deepEqual(Object.keys(far.meshes), Object.keys(meta.meshes)); assert.ok(data.byteLength < 3.8e6);
  let full = 0, light = 0;
  for (const [name, levels] of Object.entries(far.meshes)) {
    const m = meta.meshes[name]; let count = m.count, last = 0;
    for (const [n, at, stray] of levels.filter(Boolean)) { assert.ok(n % 3 === 0 && n > 0 && n < count && stray >= last - 1e-4 && stray <= far.strays.at(-1) * 1.01, `${name} gets lighter step by step`); count = n; last = stray; let top = 0; for (let i = at; i < at + n; i++) top = Math.max(top, index[i]); assert.ok(at + n <= index.length && top < m.verts, `${name} uses only its own corners`); }
    full += m.count; light += count; if (/^p\d$/.test(name)) assert.ok(count > 3 * 4000, `${name} keeps a face to look at`);
  }
  assert.ok(light < full * 0.2, 'far off, the hall is a fifth of the work');
});

test('a slow device gets a smaller picture, but only where that helps', async () => {
  const { Hall } = await import('/hall/hall.js'), play = (time, n = 1600) => { const h = { pace: {}, gfx: { scale: 1, dot: 1.6 }, resize() {}, fail(e) { this.failed = e; }, keepUp: Hall.prototype.keepUp }; for (let i = 0; i < n; i++) h.keepUp(time(h.gfx.scale) + (i % 37 ? 0 : 90)); return h; };
  assert.equal(play(() => 16.7).gfx.scale, 1, 'an odd hiccup changes nothing');
  { const s = play((k) => Math.max(16.7, 42 * k * k)).gfx.scale; assert.ok(s < 0.75 && s > 0.55, `it settles at ${s}`); }
  { const h = play(() => 33.3); assert.equal(h.gfx.scale, 1, 'thirty a second to save the battery is left alone'); assert.equal(h.gfx.dot, 1.6); }
  { const h = play(() => 45); assert.equal(h.gfx.scale, 1); assert.ok(h.gfx.dot > 2, 'lighter shapes where size is not the trouble'); assert.ok(!h.failed); }
  assert.ok(play(() => 140, 3000).failed, 'and one that cannot cope at all gets the plain view');
});
