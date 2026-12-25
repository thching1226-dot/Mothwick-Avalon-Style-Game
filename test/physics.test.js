import test from 'node:test';
import assert from 'node:assert/strict';
import { World, Room, Lead, Stem, Swing, Flame, G, area, centroid, fracture, scatter, seeded, rotate } from '../public/physics.js';

const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a} should be within ${tolerance} of ${b}`);
const square = (x, y, s) => [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]];
const room = () => new Room([{ x: 0, y0: 1.5, y1: 4, half: 0.6 }]);

test('a pane dropped edge-on falls at 9.81 metres per second squared', () => {
  const w = new World(room()), b = w.plate(square(0, 6, 0.05), 2);
  w.advance(1);
  near(b.p[1], 6 - 0.5 * G, 0.03, 'height after one second');
  near(b.v[1], -G, 0.02, 'speed after one second');
});

test('a pane falling flat is slowed by the air towards its terminal speed', () => {
  const w = new World(new Room()), b = w.plate(square(0, 400, 0.05), 2);
  b.q = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // lying flat
  w.advance(8);
  const terminal = Math.sqrt((2 * b.m * G) / (1.2 * 1.17 * b.A));
  near(-b.v[1], terminal, 0.4, 'terminal speed');
});

test('nothing gains energy, and everything comes to rest on the floor', () => {
  const w = new World(room(), { seed: 4 }), rng = seeded(9);
  for (let i = 0; i < 60; i++) {
    const b = w.plate(square(rng() * 2 - 1, 1 + rng() * 2, 0.02 + rng() * 0.04), 0.5 + rng() * 2);
    b.v = [rng() * 4 - 2, rng() * 3, rng() * 3]; b.w = [rng() * 20 - 10, rng() * 20 - 10, rng() * 20 - 10];
  }
  let last = w.energy();
  for (let i = 0; i < 600; i++) {
    w.advance(1 / 60);
    const e = w.energy();
    assert.ok(e <= last * 1.002 + 1e-4, `energy rose from ${last} to ${e}`);
    last = e;
  }
  for (const b of w.bodies) {
    assert.ok(b.asleep, 'still moving after ten seconds');
    for (const [x, y] of b.local) assert.ok(rotate(b.q, [x, y, 0])[1] + b.p[1] > -0.004, 'sank into the floor');
    const up = rotate(b.q, [0, 0, 1])[1];
    assert.ok(Math.abs(up) > 0.95, `a pane came to rest standing on edge (${up})`);
  }
});

test('a stone bounces to the height its restitution allows', () => {
  const w = new World(new Room()), s = w.ball([0, 2.05, 3], [0, 0, 0], 0.05);
  let hit = 0, top = 0;
  for (let i = 0; i < 480; i++) {
    w.advance(1 / 240);
    if (w.events.length === 1) { hit = 1; top = Math.max(top, s.p[1] - 0.05); }
  }
  assert.ok(hit);
  near(top, 2 * 0.34 ** 2, 0.02, 'bounce height');
});

test('breaking a pane loses no glass', () => {
  const rng = seeded(3), poly = square(0, 0, 0.1), cells = fracture(poly, scatter(poly, 9, rng));
  near(cells.reduce((a, c) => a + Math.abs(area(c)), 0), 0.04, 1e-6, 'total area');
});

test('a plate that breaks on the floor keeps its mass and does not speed up', () => {
  const w = new World(new Room(), { seed: 2 }), poly = square(0, 3, 0.07), b = w.plate(poly, 2);
  w.weaken(b, fracture(poly, scatter(poly, 6, seeded(5))));
  const mass = b.m;
  while (!b.gone) w.advance(1 / 240);
  const live = w.bodies.filter((x) => x.active), before = 0.5 * mass * 2 * G * 3;
  near(live.reduce((a, x) => a + x.m, 0), mass, mass * 1e-3, 'mass');
  assert.ok(live.reduce((a, x) => a + 0.5 * x.m * (x.v[0] ** 2 + x.v[1] ** 2 + x.v[2] ** 2), 0) < before);
  assert.ok(w.events.some((e) => e.type === 'smash'));
});

test('glass thrown into the room carries less energy than the stone lost', () => {
  const w = new World(room(), { seed: 8 }), panes = [];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 24; j++) panes.push({ poly: square(-0.55 + i * 0.1, 1.6 + j * 0.1, 0.05), z: -0.18 });
  const v = [0.5, 1, 11], stone = 2600 * (4 / 3) * Math.PI * 0.06 ** 3;
  const list = w.strike(panes, [0, 2.7], v, { reach: 0.2, seed: 3 });
  assert.ok(list.length > 25);
  const glass = list.reduce((a, b) => a + 0.5 * b.m * b.v.reduce((s, x) => s + x * x, 0), 0);
  assert.ok(glass < 0.5 * stone * 122 * 0.6, `glass has ${glass} J`);
  const fast = list.filter((b) => Math.hypot(b.poly && centroid(b.poly)[0], centroid(b.poly)[1] - 2.7) < 0.1);
  assert.ok(fast.every((b) => b.v[2] > 0), 'pieces by the blow fly the way the stone was going');
});

test('lead stays bent after a blow and its fixed edge does not move', () => {
  const l = new Lead(-0.6, 1.5, 1.2, 2.4, -0.18, () => true);
  l.hit([0, 2.7], [0, 0, 7], 0.22);
  for (let i = 0; i < 720; i++) l.tick(1 / 240);
  const bulge = Math.max(...Array.from({ length: l.p.length / 3 }, (_, i) => l.p[i * 3 + 2])) + 0.18;
  assert.ok(bulge > 0.01 && bulge < 0.45, `bulge ${bulge}`);
  l.pin.forEach((k, i) => k && near(l.p[i * 3 + 2], -0.18, 1e-6, 'fixed edge'));
});

const briar = (o = {}) => new Stem([0.1, 2.6, -0.3], [0, 0.1, 1], 2.2, 0.02, seeded(o.seed ?? 6), { room: room(), flower: 1, ...o });
const raise = (s, seconds = 4, load = 0.03) => {
  for (let i = 0; i < seconds * 120; i++) { s.grow((s.length / seconds) * (1 / 120)); s.load = load; s.tick(1 / 120, 1.5, i / 120); }
  return s;
};
const joint = (s, i) => [s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]];
const apart = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

test('stems grow to length, never stretch, and never sink into the stone', () => {
  const r = room();
  for (let seed = 1; seed <= 12; seed++) {
    const s = raise(briar({ seed, room: r, heading: -1.57 + (seed - 6) * 0.5 }));
    let len = 0;
    for (let i = 1; i <= s.n; i++) { const d = apart(joint(s, i), joint(s, i - 1)); len += d; assert.ok(d < s.step + 1e-9, 'a length stretched'); }
    near(len, 2.2, 1e-6, 'length');
    for (let i = 0; i <= s.n; i++) { const c = r.probe(...joint(s, i), 0); assert.ok(!c || c.depth < 0.005, `joint ${i} is ${c?.depth} m inside the stone`); }
  }
});

test('a growing tip moves smoothly, and a grown stem stays still', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = briar({ seed, heading: seed * 0.52 }), pace = 2.2 / 4 / 120;
    let last = null, face = null;
    for (let i = 0; i < 7 * 120; i++) {
      s.grow(pace); s.load = 0.03; s.tick(1 / 120, 1.5 + Math.sin(i / 100), i / 120);
      const t = s.tip(), p = [...t.p], z = [...t.z];
      if (last) {
        const moved = apart(p, last), turned = Math.acos(Math.min(1, z[0] * face[0] + z[1] * face[1] + z[2] * face[2]));
        // it can't outrun its own growth by more than a little sway, or snap to a new angle
        assert.ok(moved < (i < 4 * 120 ? pace * 1.6 + 0.0004 : 0.0006), `seed ${seed}: the tip jumped ${(moved * 1000).toFixed(2)} mm in one step at ${(i / 120).toFixed(2)} s`);
        assert.ok(turned < 0.03, `seed ${seed}: the tip snapped round by ${turned} rad`);
      }
      last = p; face = z;
    }
  }
});

test('a heavier flower bends its stem further, and the bend balances the load', () => {
  const s = raise(briar({ clear: 9 })), settle = (load) => { s.load = load; for (let i = 0; i < 900; i++) s.tick(1 / 120); return s.tip().p[1]; }; // straight out into the room, touching nothing
  const light = settle(0.01), middle = settle(0.02), heavy = settle(0.03);
  assert.ok(middle < light - 0.0005 && heavy < middle - 0.0005, `${light}, ${middle}, ${heavy} should hang lower each time`);
  near((light - middle) / (middle - heavy), 1, 0.1, 'small bends are in proportion to the load');
  for (let k = 0; k < s.v.length; k++) near(s.v[k], 0, 2e-3, 'every joint has settled');
});

test('a flame leans with the draught, dies in a gust and its wick cools', () => {
  const f = new Flame();
  for (let i = 0; i < 240; i++) f.tick(1 / 240, 0.5);
  near(f.lean, 0.31, 0.02, 'lean');
  for (let i = 0; i < 120; i++) f.tick(1 / 240, 2);
  assert.equal(f.life, 0);
  const hot = f.heat;
  for (let i = 0; i < 216; i++) f.tick(1 / 240, 0);
  near(f.heat, hot * Math.exp(-1), 0.02, 'cooling');
});

test('a hammer left to fall swings like a pendulum and never gains energy', () => {
  const s = new Swing({ angle: 0.12 });
  let last = s.energy(), crossings = 0, before = s.angle, t = 0, first = 0;
  while (crossings < 2 && t < 10) {
    s.tick(1 / 960); t += 1 / 960;
    assert.ok(s.energy() <= last + 1e-3); last = s.energy();
    if (s.angle * before < 0) { crossings++; if (crossings === 1) first = t; }
    before = s.angle;
  }
  near((t - first) * 2, 2 * Math.PI * Math.sqrt((1.15 * 1.18) / G), 0.05, 'period');
});
