// Five short scenes in the chapel. Each one sets up real things (glass, stone,
// wax, a hammer) and lets the physics decide what happens next. Each also calls
// out its sounds at the moment they happen.

import { World, Room, Lead, Stem, Swing, Flame, seeded, area } from '/physics.js';
import { FEEL, glide, moving, settled } from '/motion.js';
import { Renderer, Shape, mat, preload, rosebud } from '/gl.js';
import { BODY, WING, batParts } from '/bats.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const span = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const deg = Math.PI / 180;
const sunDir = (az, el) => [Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg), -Math.cos(az * deg) * Math.cos(el * deg)];
// The view that just fits something w by h metres, d metres away.
const fit = (w, h, d, asp) => 2 * Math.atan(Math.max(h / 2, w / 2 / asp) / d);
const WZ = -0.18;

// ------------------------------------------------------------ building things

function triangulate(p) {
  const n = p.length, out = [], idx = [...Array(n).keys()];
  if (area(p) < 0) idx.reverse();
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (turn(p[a], p[b], p[c]) <= 1e-12) continue;
      if (idx.some((k) => k !== a && k !== b && k !== c && turn(p[a], p[b], p[k]) >= 0 && turn(p[b], p[c], p[k]) >= 0 && turn(p[c], p[a], p[k]) >= 0)) continue;
      out.push(a, b, c); idx.splice(i, 1); cut = true;
      break;
    }
    if (!cut) idx.splice(0, 1);
  }
  if (idx.length === 3) out.push(...idx);
  return out;
}

const archTest = (asp) => (u, v) => {
  const x = Math.abs(u * 2 - 1), y = (v * 2 - 1) * asp, w = 0.95, top = asp * 0.985, r = w * 2.1, rise = Math.sqrt(r * r - (r - w) ** 2);
  return x < w && y > -asp * 0.985 && (y < top - rise || Math.hypot(x + r - w, y - top + rise) < r);
};

class Pane3 {
  // Everything that makes up one window: glass, lead, and which panes are still in it.
  static async make(r, name, at, half, { round = false } = {}) {
    const [, , panes] = await preload(name);
    const w = new Pane3();
    Object.assign(w, { r, at, half, round, dirty: true, moved: false });
    [w.glass, w.lead, w.carved] = await Promise.all([r.texture(`/3d/${name}-glass.webp`), r.texture(`/3d/${name}-lead.webp`), round ? r.texture(`/3d/${name}-stone.webp`) : null]);
    const X = (u) => at[0] + (u * 2 - 1) * half[0], Y = (v) => at[1] - (v * 2 - 1) * half[1];
    w.list = panes.map((a) => { const poly = []; for (let i = 0; i < a.length; i += 2) poly.push([X(a[i] / 4096), Y(a[i + 1] / 4096)]); return { poly, z: WZ, broken: false }; });
    const v = [], ix = [];
    for (const p of w.list) {
      const k = v.length / 8;
      p.first = k;
      for (const [x, y] of p.poly) v.push(x, y, WZ, ...w.uv(x, y), 0, 0, 1);
      p.tri = triangulate(p.poly).map((i) => i + k);
      ix.push(...p.tri);
    }
    w.data = new Float32Array(v);
    w.panes = r.buffer(w.data, [3, 2, 3], 8, new Uint32Array(ix), true);
    const [x0, x1, y0, y1] = [at[0] - half[0], at[0] + half[0], at[1] - half[1], at[1] + half[1]];
    w.full = r.buffer(new Float32Array([x0, y0, WZ, 0, 1, 0, 0, 1, x1, y0, WZ, 1, 1, 0, 0, 1, x1, y1, WZ, 1, 0, 0, 0, 1, x0, y1, WZ, 0, 0, 0, 0, 1]), [3, 2, 3], 8, new Uint32Array([0, 1, 2, 0, 2, 3]));
    w.sheet = new Lead(x0, y0, half[0] * 2, half[1] * 2, WZ + 0.004, round ? () => true : archTest(half[1] / half[0]), round ? 2 : 22, round ? 2 : 44);
    w.net = r.buffer(w.netData(), [3, 2, 3], 8, w.netIndex(), true);
    return w;
  }
  uv(x, y) { return [(x - this.at[0]) / this.half[0] / 2 + 0.5, 0.5 - (y - this.at[1]) / this.half[1] / 2]; }
  netData() {
    const s = this.sheet, { nx, ny, p } = s, d = new Float32Array((nx + 1) * (ny + 1) * 8), P = (i, j) => { const k = (clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)) * 3; return [p[k], p[k + 1], p[k + 2]]; };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = P(i - 1, j), b = P(i + 1, j), c = P(i, j - 1), e = P(i, j + 1), u = b.map((x, k) => x - a[k]), v = e.map((x, k) => x - c[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
      d.set([...P(i, j), i / nx, 1 - j / ny, n[0] / l, n[1] / l, n[2] / l], (j * (nx + 1) + i) * 8);
    }
    return d;
  }
  netIndex() {
    const { nx, ny, torn } = this.sheet, ix = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!torn[j * nx + i]) { const k = j * (nx + 1) + i; ix.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    return new Uint32Array(ix);
  }
  // Take broken panes out of the window and keep the rest seated in the bent lead.
  refresh(broke) {
    if (broke) { this.r.update(this.panes, null, new Uint32Array(this.list.flatMap((p) => (p.broken ? [] : p.tri)))); this.r.update(this.net, null, this.netIndex()); this.dirty = true; }
    if (this.sheet.calm && !broke) return;
    this.r.update(this.net, this.netData());
    for (const p of this.list) {
      if (p.broken) continue;
      p.poly.forEach(([x, y], i) => { const s = this.sheet.at(x, y), k = (p.first + i) * 8; this.data.set([s.p[0], s.p[1], s.p[2] - 0.004, this.data[k + 3], this.data[k + 4], ...s.n], k); });
    }
    this.r.update(this.panes, this.data);
  }
}

// The four walls, with a deep opening for each window.
function building(r, wins) {
  const wall = new Shape().quad([-8, 0, 0], [8, 0, 0], [8, 10, 0], [-8, 10, 0], [1, 1, 1, 1], [0.9, 0]);
  const rest = new Shape().quad([-8, 0, 14], [8, 0, 14], [8, 0, 0], [-8, 0, 0], [1, 1, 1, 0], [0.5, 0]);
  rest.quad([-4.6, 0, 14], [-4.6, 0, 0], [-4.6, 10, 0], [-4.6, 10, 14], [1, 1, 1, 1], [0.9, 0]).quad([4.6, 0, 0], [4.6, 0, 14], [4.6, 10, 14], [4.6, 10, 0], [1, 1, 1, 1], [0.9, 0]);
  for (const w of wins) {
    const [x, y] = w.at, line = [];
    if (w.round) for (let i = 0; i <= 72; i++) line.push([x + Math.cos(-i / 72 * Math.PI * 2) * w.half[0] * 0.992, y + Math.sin(-i / 72 * Math.PI * 2) * w.half[0] * 0.992]);
    else {
      const hw = w.half[0] * 0.962, low = y - w.half[1] * 0.985 - 0.09, top = y + w.half[1] * 0.985 + w.half[0] * 0.012, R = hw * 2.1, rise = Math.sqrt(R * R - (R - hw) ** 2), a = Math.acos((R - hw) / R);
      line.push([x + hw, low], [x + hw, top - rise]);
      for (let i = 1; i <= 20; i++) line.push([x + hw - R + Math.cos((a * i) / 20) * R, top - rise + Math.sin((a * i) / 20) * R]);
      for (let i = 19; i >= 0; i--) line.push([x - hw + R - Math.cos((a * i) / 20) * R, top - rise + Math.sin((a * i) / 20) * R]);
      line.push([x - hw, low]);
      rest.quad([x - hw, low, 0], [x + hw, low, 0], [x + hw, low + 0.21, -0.42], [x - hw, low + 0.21, -0.42], [1, 1, 1, 1], [0.9, 0]);
    }
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1];
      rest.quad([ax, ay, 0.001], [ax, ay, -0.42], [bx, by, -0.42], [bx, by, 0.001], [0.9, 0.9, 0.9, 1], [0.9, 0]);
    }
  }
  return { wall: r.shape(wall), rest: r.shape(rest) };
}

const WAX = [0.86, 0.76, 0.58, 0.5], IRON = [0.045, 0.043, 0.042, 0.9];

// A beeswax candle that has burned a while: soft rim, a pool, and runs down the side.
function candle(r, rng, x, y, z, h, rad, { stand = 0 } = {}) {
  const s = new Shape(), runs = Array.from({ length: 5 }, () => [rng() * 6.28, 0.14 + rng() * 0.16, 0.15 + rng() * 0.6]), wave = rng() * 6;
  const lump = (a, yy) => { let q = 0.0009 * Math.sin(a * 3 + yy * 40 + wave); for (const [c, w, l] of runs) { const d = Math.abs(((a - c + 9.42) % 6.283) - 3.1416), end = y + h * (1 - l); q += (yy > end ? 0.0052 : 0.0052 * Math.exp(-(((yy - end) / 0.006) ** 2)) * 1.6 * (yy > end - 0.012 ? 1 : 0)) * Math.exp(-((d / w) ** 2)); } return q; };
  const top = y + h;
  s.turned([[rad * 1.02, y], [rad, y + h * 0.3], [rad, y + h * 0.7], [rad * 0.99, top - 0.012], [rad * 0.97, top - 0.004], [rad * 0.86, top], [rad * 0.72, top - 0.004], [rad * 0.42, top - 0.0085], [0.0005, top - 0.0095]], x, z, WAX, [0.42, 0], 40, (a, yy) => (yy < top - 0.002 ? lump(a, yy) : 0));
  const wick = new Shape().turned([[0.0013, top - 0.011], [0.0012, top + 0.004], [0.0015, top + 0.01], [0.0004, top + 0.0125]], x, z, [0.02, 0.016, 0.014, 0.1], [0.9, 0], 8);
  const meshes = [{ mesh: r.shape(s), wax: true }, { mesh: r.shape(wick) }];
  if (stand) {
    const b = y - stand;
    meshes.push({ mesh: r.shape(new Shape().turned([[0.13, b], [0.125, b + 0.02], [0.05, b + 0.045], [0.018, b + 0.09], [0.014, y - stand * 0.45], [0.028, y - stand * 0.42], [0.014, y - stand * 0.39], [0.014, y - 0.06], [0.03, y - 0.035], [0.085, y - 0.012], [0.088, y - 0.004], [0.07, y], [0.001, y]], x, z, IRON, [0.5, 0], 24)) });
  }
  const f = new Flame(0.009, rng() * 9);
  return { meshes, flame: f, wick: [x, top + 0.0085, z], x, z, top, size: 0.018, full: 0.32, get at() { return [x + f.lean * 0.014, top + 0.034, z]; }, get power() { return this.full * f.life * f.flicker; } };
}

function rock(r, rng, size) {
  const k = [rng() * 9, rng() * 9, rng() * 9], s = new Shape();
  s.sheet((u, v) => {
    const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    const q = size * (1 + 0.13 * Math.sin(d[0] * 3 + k[0]) + 0.12 * Math.sin(d[1] * 4 + k[1]) + 0.1 * Math.sin(d[2] * 5 + k[2]) + 0.04 * Math.sin(d[0] * 13 + d[1] * 11 + k[0]));
    return [d[0] * q, d[1] * q * 0.86, d[2] * q];
  }, 22, 14, [0.17, 0.155, 0.14, 0.2], [0.85, 0]);
  return r.shape(s);
}

// Someone in a hooded cloak. The hood is empty shadow, and stays that way.
function hooded(r, rng, x, z, tall, face = 0) {
  const s = new Shape(), k = rng() * 6, prof = [[0.36, 0], [0.33, 0.12], [0.285, 0.4], [0.25, 0.58], [0.245, 0.7], [0.235, 0.78], [0.185, 0.835], [0.105, 0.868], [0.108, 0.9], [0.118, 0.935], [0.108, 0.968], [0.075, 0.99], [0.02, 1.012], [0.001, 1.014]];
  s.sheet((u, v) => {
    const q = Math.min(prof.length - 1.001, v * (prof.length - 1)), i = Math.floor(q), t = smooth(q - i), h = mix(prof[i][1], prof[i + 1][1], q - i); let w = mix(prof[i][0], prof[i + 1][0], t);
    const a = u * Math.PI * 2, low = clamp(1 - h / 0.8), front = Math.cos(a - Math.PI / 2 - face);
    w *= 1 + low * (0.09 * Math.sin(a * 7 + k) + 0.05 * Math.sin(a * 13 + k * 2 + h * 4)) + 0.02 * Math.sin(a * 5 + h * 17 + k);
    const hood = clamp(1 - Math.abs(h - 0.915) / 0.05) * smooth(clamp((front - 0.55) / 0.3));
    w *= 1 - hood * 0.55;
    return [x + Math.cos(a) * w * (h < 0.84 ? 1 : 0.86) * tall / 1.75, h * tall, z + Math.sin(a) * w * (h < 0.84 ? 0.72 : 1.08) * tall / 1.75 + (h > 0.86 ? 0.03 : 0)];
  }, 72, 60, (u, v) => { const h = v; const f = Math.cos(u * Math.PI * 2 - Math.PI / 2 - face); return h > 0.55 && h < 0.8 && f > 0.74 ? [0.001, 0.001, 0.001, 0] : [0.032, 0.026, 0.03, 0.12]; }, [0.95, 1]);
  return r.shape(s);
}

const FUR = [0.12, 0.082, 0.062, 0.12], SKIN = [0.23, 0.12, 0.09, 0.3];
function batShapes(r) {
  const wing = (f) => { const s = new Shape(); for (const up of [1, -1]) s.sheet((u, v) => { const p = f(up > 0 ? u : 1 - u, v); p[1] += up * 0.0006; return p; }, 14, 6, (u, v) => (v > 0.9 ? FUR : SKIN), [0.6, 0]); return r.shape(s); };
  return { batBody: r.shape(new Shape().sheet(BODY, 18, 16, FUR, [0.95, 0.6])), batArm: wing(WING.batArm), batHand: wing(WING.batHand) };
}
const batMeshes = (shapes, bats, t) => bats.filter((b) => t > b.from && t < b.from + b.takes).flatMap((b) => batParts(b, t).map(([name, x, y, z, p]) => ({ mesh: shapes[name], at: mat.set(p, x, y, z, b.size) })));

// Loose pieces of one window, ready to draw.
function pieces(r, win, bodies) {
  const v = [], ix = [], T = 0.002;
  bodies.forEach((b, k) => {
    const n = b.local.length, uv = b.shape.map(([x, y]) => win.uv(x, y)), tri = triangulate(b.local);
    for (const [z, s] of [[T, 1], [-T, -1]]) {
      const at = v.length / 9;
      b.local.forEach(([x, y], i) => v.push(x, y, z, 0, 0, s, uv[i][0], uv[i][1], k));
      for (let i = 0; i < tri.length; i += 3) ix.push(at + tri[i], at + tri[i + (s > 0 ? 1 : 2)], at + tri[i + (s > 0 ? 2 : 1)]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [ax, ay] = b.local[i], [bx, by] = b.local[j], l = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / l, ny = -(bx - ax) / l, at = v.length / 9;
      for (const [x, y, z, q] of [[ax, ay, -T, i], [bx, by, -T, j], [bx, by, T, j], [ax, ay, T, i]]) v.push(x, y, z, nx, ny, 0, uv[q][0], uv[q][1], k + 0.25);
      ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  });
  return { glass: win.glass, bodies, mesh: r.buffer(new Float32Array(v), [3, 3, 3], 9, new Uint32Array(ix)) };
}

// Shared by every scene where a window breaks.
class Breakage {
  constructor(r, wins, seed) {
    this.r = r; this.wins = wins; this.shards = []; this.stones = []; this.rng = seeded(seed);
    this.world = new World(new Room(wins.map((w) => ({ x: w.at[0], y0: w.at[1] - w.half[1] * 0.985 - 0.09, y1: w.at[1] + w.half[1], half: w.half[0] * 0.955 }))), { seed });
    // remember the outline each plate was cut to, for its share of the picture
    const plate = this.world.plate.bind(this.world);
    this.world.plate = (poly, ...a) => { const b = plate(poly, ...a); b.shape = poly; return b; };
  }
  // Working out how a window will shatter takes longer than one frame. So the glass is
  // cut in advance, while nothing is moving, and only let go when the blow lands.
  cut(win, at, v, reach, seed) {
    const whole = win.list.filter((p) => !p.broken), before = this.world.bodies.length;
    this.world.strike(win.list, at, v, { reach, seed });
    const bodies = this.world.bodies.slice(before), panes = whole.filter((p) => p.broken), mesh = pieces(this.r, win, bodies), was = bodies.map((b) => [b.active, b.held]);
    for (const b of bodies) b.active = b.held = false;
    for (const p of panes) p.broken = false;
    this.r.pose(mesh);
    (this.ready ??= new Map()).set(win, { at, reach, panes, mesh, bodies, was });
  }
  strike(win, at, v, reach, seed) {
    const cut = this.ready?.get(win);
    if (cut) {
      this.ready.delete(win);
      cut.bodies.forEach((b, i) => { [b.active, b.held] = cut.was[i]; });
      for (const p of cut.panes) p.broken = true;
      win.sheet.hit(cut.at, v, cut.reach * 0.95);
      this.shards.push(cut.mesh);
      win.refresh(true);
      return;
    }
    const before = this.world.bodies.length;
    this.world.strike(win.list, at, v, { reach, seed });
    win.sheet.hit(at, v, reach * 0.95);
    this.shards.push(pieces(this.r, win, this.world.bodies.slice(before)));
    win.refresh(true);
  }
  // A stone that will pass through `at` at time `when`, having flown a true arc to get there.
  throw(at, v, when, size) {
    const lead = 0.55, up = v[1] + 9.81 * lead;
    const p = [at[0] - v[0] * lead, at[1] - up * lead + 0.5 * 9.81 * lead * lead, at[2] - v[2] * lead];
    const s = { ball: null, p, v: [v[0], up, v[2]], from: when - lead, at, size, mesh: rock(this.r, this.rng, size), through: false };
    this.stones.push(s);
    return s;
  }
  tick(h, t, onBreak) {
    for (const s of this.stones) {
      if (!s.ball && t >= s.from) s.ball = this.world.ball(s.p, s.v, s.size);
      if (s.ball && !s.through && s.ball.p[2] >= WZ) { s.through = true; onBreak(s); }
    }
    for (const b of this.world.bodies) if (b.held && b.pane) { const w = this.wins.find((q) => q.list.includes(b.pane)), c = w.sheet.at(b.home?.[0] ?? (b.home = [...b.p])[0], b.home[1]); b.p = [c.p[0], c.p[1], c.p[2] - 0.004]; }
    this.world.release(h);
    this.world.advance(h);
    for (const w of this.wins) if (!w.sheet.calm) { w.sheet.tick(h / 2); w.sheet.tick(h / 2); w.moved = true; }
  }
  meshes() { return this.stones.filter((s) => s.ball).map((s) => ({ mesh: s.mesh, at: mat.place(s.ball.p, s.ball.q) })); }
  frame() { for (const w of this.wins) if (w.moved) { w.refresh(false); w.moved = false; } }
}

// Pass the physics engine's knocks on as sounds, loudest first, and never more than a few at once.
function knocks(world, emit, t) {
  if (!world.events.length) return;
  const list = world.events.splice(0).sort((a, b) => b.speed * b.speed * b.mass - a.speed * a.speed * a.mass);
  for (const e of list.slice(0, 4)) {
    const energy = 0.5 * e.mass * e.speed * e.speed, pan = clamp(e.x / 2.4, -1, 1), far = 1 / (1 + Math.max(0, 5 - e.z) * 0.12);
    if (e.type === 'stone') emit('stone', { t, gain: clamp(Math.sqrt(energy) * 0.17, 0.05, 1) * far, pan, rate: 1 });
    else if (e.type === 'smash') emit('smash', { t, gain: clamp(Math.sqrt(energy) * 1.6, 0.05, 0.8) * far, pan, rate: clamp(0.075 / e.size, 0.7, 1.5) });
    else emit('tink', { t, gain: clamp(Math.sqrt(energy) * 2.6, 0.015, 0.6) * far, pan, rate: clamp(0.03 / e.size, 0.6, 1.9) });
  }
}

const NIGHT = { top: [0.006, 0.011, 0.028], low: [0.022, 0.032, 0.06], through: [0.028, 0.044, 0.085], glow: 0.10, cloud: 0.75, disc: 0 };
const MOON = [0.55, 0.72, 1.05];

// -------------------------------------------------------------------- scenes

const films = {
  // One window, at the end of its night. If it goes, the night itself comes in after the stone:
  // cold air that sinks as it enters, and then whatever was sheltering under the eaves.
  async window({ r, asp, emit, window: n, result }) {
    const w = await Pane3.make(r, `window-${n}`, [0, 2.75], [0.66, 1.32]), room = building(r, [w]), rng = seeded(n * 13);
    const held = result === 'held', brk = held ? null : new Breakage(r, [w], n * 7 + 1);
    const at = [0.1 - (n % 3) * 0.1, 2.9 + (n % 2) * 0.16, WZ];
    if (brk) { const v = [0.7 - (n % 2) * 1.4, -0.8, 10.5]; brk.throw(at, v, 1.15, 0.052); brk.cut(w, at, v, 0.27, n * 11); }
    const said = new Set(), once = (k, f) => { if (!said.has(k)) { said.add(k); f(); } };
    const tall = () => asp() < 0.9, dust = { count: 160, box: [[-1.4, 0.8, 0.05], [1.4, 4, 3.4]] };
    const fog = held ? null : { rect: [-2.5, 0, 5, 4.4], z: 0.34, grid: [300, 264], h: 1 / 60, due: 0, t: 0, gust: 0, wide: 0.085, sunny: 0.1, sources: [] };
    const bat = held ? null : batShapes(r), way = n % 2 ? 1 : -1;
    const bats = held ? [] : Array.from({ length: 13 }, (_, i) => {
      const k = i % 2 ? -way : way, out = [k * (0.5 + rng() * 1.3), 3.1 + rng() * 1.4], hole = [at[0] + (rng() - 0.5) * 0.2, at[1] - 0.08 + rng() * 0.3];
      return { from: 1.95 + i * 0.29 + rng() * 0.18, takes: 1.7 + rng() * 0.6, beat: 8.5 + rng() * 2.5, phase: rng() * 6, size: 1.45 + rng() * 0.5, path: [[hole[0] - k * 0.5, hole[1] - 0.6, -2.2], [hole[0], hole[1], -0.2], [k * (0.25 + rng() * 0.4), 2.5 + rng() * 0.7, 1.7], [-k * rng() * 0.5, 2.2 + rng() * 1.1, 3.6], [out[0], out[1], 5.6], [out[0] * 1.9, out[1] + 0.5, 8.4]] };
    });
    return {
      length: held ? 5.6 : 6.8, title: held ? 2.2 : 1.75, cut: true,
      step(h, t) {
        if (held && t >= 1.2) once('held', () => emit('held', { t, gain: 0.8, pan: 0 }));
        if (brk) {
          brk.tick(h, t, (s) => { emit('break', { t, gain: 1, pan: 0 }); emit('lost', { t, gain: 0.7, pan: 0, after: 0.45 }); brk.strike(w, [s.ball.p[0], s.ball.p[1]], s.ball.v, 0.27, n * 11); s.ball.v = s.ball.v.map((x) => x * 0.68); });
          knocks(brk.world, emit, t);
          if (t > 1.5) once('gust', () => emit('gust', { t, gain: 0.6, pan: 0.1, rate: 0.8 }));
          if (t > 2.15) once('bats', () => emit('bats', { t, gain: 0.8, pan: 0 }));
          const blow = smooth(span(t, 1.2, 1.7)) * (0.72 + 0.28 * Math.sin(t * 2.3)), k = smooth(span(t, 1.2, 2.4));
          fog.due = Math.min(fog.due + h, 0.1); fog.gust = 0.22 * way * Math.sin(t * 0.9) * k;
          fog.sources = [[-0.1, -0.12], [0.1, -0.1], [0, 0.05], [-0.17, 0.02], [0.18, 0.03], [0.02, -0.22]].map(([x, y], i) => ({ x: at[0] + x * 1.1 + 0.05 * Math.sin(t * 5 + i * 2), y: at[1] + y + 0.04 * Math.sin(t * 6.3 + i), smoke: 4.2 * blow, heat: -15 * blow }));
          dust.wind = (dust.wind ?? 0) + h * way * blow * 2.5;
        }
      },
      view(t) {
        brk?.frame();
        const k = held ? smooth(span(t, 0.75, 3.3)) : 0, day = held ? smooth(span(t, 0.9, 3.4)) : 0, high = tall(), kick = !held && t > 1.15 ? Math.exp(-(t - 1.15) * 5) : 0, windy = held ? 0 : smooth(span(t, 1.25, 1.6)) * (0.75 + 0.25 * Math.sin(t * 2.3));
        const camera = high
          ? { eye: [0.7 + Math.sin(t * 0.5) * 0.02 + kick * 0.012 * Math.sin(t * 70), 2.0 + kick * 0.012 * Math.cos(t * 61), 7.3 - t * 0.05], at: [0, 2.12, 0], fov: fit(2.5, 6.0, 7.3, asp()) }
          : { eye: [0.62 + Math.sin(t * 0.5) * 0.012, 2.35, 4.1 - t * 0.03], at: [0, 2.62, 0], fov: fit(1.75, 3.05, 4.1, asp()) };
        return {
          camera,
          sun: held ? { dir: sunDir(mix(24, high ? 9 : 15, k), mix(14, high ? 50 : 33, k)), colour: [mix(0.5, 8.5, day), mix(0.4, 6.4, day), mix(0.4, 4.1, day)], roof: [10, 7.05] } : { dir: sunDir(high ? 12 : 20, high ? 50 : 34), colour: MOON.map((x) => x * 1.7) },
          sky: held ? { top: mix3([0.03, 0.05, 0.11], [0.2, 0.32, 0.6], day), low: mix3([0.09, 0.1, 0.15], [0.9, 0.62, 0.42], day), through: mix3([0.05, 0.065, 0.11], [0.42, 0.4, 0.4], day), glow: 0.13, cloud: 0.5 } : NIGHT,
          ambient: held ? mix3([0.010, 0.012, 0.018], [0.16, 0.14, 0.12], day) : [0.011, 0.015, 0.024],
          candles: [
            { at: high ? [-1.75, 1.7, 1.9] : [-1.5, 1.5, 1.5], power: (high ? 1.45 : 0.42) * (1 + 0.04 * Math.sin(t * 17) + 0.03 * Math.sin(t * 29) - windy * (0.25 + 0.2 * Math.sin(t * 31) * Math.sin(t * 13))) },
            ...(high ? [{ at: [1.8, 1.35, 2.3], power: 1.05 * (1 + 0.04 * Math.sin(t * 19 + 1) + 0.03 * Math.sin(t * 27) - windy * (0.25 + 0.2 * Math.sin(t * 29 + 2) * Math.sin(t * 11))) }] : []),
          ],
          windows: [w], room, meshes: brk ? [...brk.meshes(), ...batMeshes(bat, bats, t)] : [], shards: brk?.shards, dust, air: held ? (high ? mix(0.05, 0.09, day) : 0.055) : 0.03, ...(fog && t > 1.2 && { smoke: fog }),
          exposure: held ? mix(1.9, 0.95, day) : 2.3, bloom: 0.1,
        };
      },
    };
  },

  // Sunrise, sped up: the sun clears the roofs and its light walks across the floor.
  async glazierSafe({ r, asp, emit }) {
    const w = await Pane3.make(r, 'rose', [0, 4.35], [1.75, 1.75], { round: true }), room = building(r, [w]), rng = seeded(5);
    const lights = [candle(r, rng, -1.32, 1.18, 1.0, 0.2, 0.03, { stand: 1.18 }), candle(r, rng, 1.32, 1.18, 1.0, 0.15, 0.03, { stand: 1.18 })];
    const dust = { count: 420, box: [[-2.6, 0.1, 0.1], [2.6, 5.4, 6.4]] };
    return {
      length: 9.5, title: 5.6,
      step(h) { for (const c of lights) c.flame.tick(h, 0.05 * Math.sin(c.flame.t * 0.9)); },
      view(t) {
        const k = smooth(span(t, 0.4, 9.5)), day = smooth(span(t, 1.2, 5.8)), el = mix(9, 58, k);
        return {
          camera: { eye: [mix(0.5, 0, k), 2.5, 8.6 - t * 0.1], at: [0, mix(3.0, 2.35, k), 0], fov: fit(3.95, 5.6, 8.2, asp()) },
          sun: { dir: sunDir(mix(19, -4, k), el), colour: [mix(1.2, 13, day), mix(0.55, 10.4, day), mix(0.25, 7.2, day)], roof: [16, 10.4] },
          sky: { top: mix3([0.02, 0.035, 0.09], [0.22, 0.4, 0.78], day), low: mix3([0.16, 0.085, 0.09], [1.0, 0.8, 0.6], day), through: mix3([0.045, 0.05, 0.085], [0.62, 0.6, 0.6], day), glow: 0.12, cloud: 0.55, drift: t * 0.03 },
          ambient: mix3([0.006, 0.007, 0.012], [0.42, 0.36, 0.31], day),
          candles: lights, windows: [w], room, meshes: lights.flatMap((c) => c.meshes), dust, air: mix(0.012, 0.062, day), exposure: mix(1.9, 0.86, smooth(span(t, 1.8, 6.2))), bloom: 0.12,
        };
      },
    };
  },

  // A shadow on the glass lifts a hammer. The rest is momentum.
  async glazierFound({ r, asp, emit }) {
    const w = await Pane3.make(r, 'glazier', [0, 2.12], [0.93, 1.24]), room = building(r, [w]), brk = new Breakage(r, [w], 3), rng = seeded(12);
    const S = [0.14, 1.98, -1.36], R = 1.3, UP = 0.42, body = hooded(r, rng, S[0], S[2] - 0.05, 1.84), light = candle(r, rng, -1.28, 1.05, 0.75, 0.17, 0.028, { stand: 1.05 });
    const tube = (a, b, ra, rb, c, m) => { const s = new Shape(); s.turned([[0.0005, -ra * 0.9], [ra * 0.7, -ra * 0.65], [ra, 0], [rb, 1], [rb * 0.7, 1 + rb * 0.65], [0.0005, 1 + rb * 0.9]], 0, 0, c, m, 14); return s; };
    const cloth = [0.03, 0.025, 0.028, 0.12], limb = r.shape(new Shape().turned([[0.0005, -0.06], [0.06, -0.03], [0.074, 0.1], [0.07, 0.5], [0.058, 0.95], [0.03, 1.02], [0.0005, 1.03]], 0, 0, cloth, [0.95, 1], 16));
    const shaft = r.shape(new Shape().turned([[0.0005, 0], [0.017, 0.005], [0.018, 0.3], [0.0155, 0.65], [0.018, 1], [0.0005, 1.001]], 0, 0, [0.24, 0.13, 0.06, 0.35], [0.5, 0], 12));
    const iron = new Shape(), I = [0.10, 0.10, 0.105, 1];
    iron.turned([[0.0005, -0.1], [0.035, -0.1], [0.047, -0.092], [0.049, -0.075], [0.042, -0.055], [0.043, 0.055], [0.049, 0.075], [0.047, 0.092], [0.035, 0.1], [0.0005, 0.1]], 0, 0, I, [0.36, 0], 8);
    const head = r.shape(iron);
    const swing = new Swing({ head: 4.2, reach: R, angle: 0.5 });
    let phase = 'lift', now = 0, hitAt = 0, set = 0, bite = 0;
    const T = { lift: 0.9, up: 2.35, go: 2.85 };
    { // where and how fast the hammer will arrive
      const s = new Swing({ head: 4.2, reach: R, angle: 3.72 }); s.torque = -31 * s.inertia;
      for (let i = 0; i < 600 && !(S[2] + Math.sin(s.angle) * R > WZ - 0.1 && s.angle < 2.5); i++) s.tick(1 / 120);
      brk.cut(w, [S[0] - 0.1, S[1] - Math.cos(s.angle) * R], [0.4, Math.sin(s.angle) * s.speed * R * 0.55, Math.abs(Math.cos(s.angle) * s.speed * R)], 0.3, 5);
    }
    const pose = () => { const a = swing.angle, d = [0.0, -Math.cos(a), Math.sin(a)], tip = [S[0] - 0.1 + d[0] * R, S[1] + d[1] * R, S[2] + d[2] * R]; return { d, tip }; };
    return {
      length: 10.5, title: 7.4,
      step(h, t) {
        // time itself slows for a moment as the glass goes
        const slow = hitAt ? mix(0.13, 1, smooth(span(t, hitAt + 1.25, hitAt + 1.9))) : 1, dt = h * slow;
        now += dt;
        if (phase === 'lift') {
          swing.angle = mix(0.5, 3.72, smooth(span(t, T.lift, T.up))); swing.speed = 0;
          if (t > T.go) { phase = 'swing'; swing.torque = -31 * swing.inertia; emit('whoosh', { t, gain: 0.8, pan: 0.1 }); }
        } else if (phase !== 'rest') {
          swing.tick(dt);
          const { tip } = pose();
          if (phase === 'swing' && tip[2] > WZ - 0.1 && swing.angle < 2.5) {
            phase = 'through'; hitAt = t;
            const v = [0.4, Math.sin(swing.angle) * swing.speed * R * 0.55, -Math.cos(swing.angle) * swing.speed * R];
            emit('hammer', { t, gain: 1, pan: 0 }); emit('break', { t, gain: 1, pan: 0, rate: 0.72 });
            brk.strike(w, [tip[0], tip[1]], [v[0], v[1], Math.abs(v[2])], 0.3, 5);
            // the glass and lead take their share of the hammer's momentum
            swing.speed *= 0.74; swing.torque = 0; bite = tip[1];
          } else if (phase === 'through' && tip[2] > WZ - 0.03 && bite - tip[1] > 0.13) {
            const v = swing.speed * R; bite = tip[1];
            brk.strike(w, [tip[0], tip[1]], [0.2, Math.sin(swing.angle) * v, Math.abs(Math.cos(swing.angle) * v) + 1.6], 0.17, 9 + Math.round(tip[1] * 20));
            emit('smash', { t, gain: 0.7, pan: 0, rate: 0.8 });
            swing.speed *= 0.86;
          }
          if (phase === 'through' && swing.angle < 0.96) { // the iron comes down on the sill
            swing.angle = 0.96; if (!set) { emit('stone', { t, gain: 0.9, pan: 0, rate: 0.6 }); set = 1; }
            swing.speed *= -0.16; if (Math.abs(swing.speed) < 0.35) phase = 'rest';
          }
        }
        light.flame.tick(dt, hitAt && t > hitAt ? 0.75 * Math.exp(-(t - hitAt) * 0.8) + 0.1 * Math.sin(now * 2) : 0.04 * Math.sin(now));
        brk.tick(dt, now, () => {});
        knocks(brk.world, (n, o) => emit(n, { ...o, rate: o.rate * mix(0.6, 1, clamp((slow - 0.13) / 0.5)) }), t);
      },
      view(t) {
        brk.frame();
        const { tip, d } = pose(), grip = [0, 1, 2].map((i) => S[i] + (tip[i] - S[i]) * 0.44), grip2 = [0, 1, 2].map((i) => S[i] + (tip[i] - S[i]) * 0.56), butt = [0, 1, 2].map((i) => S[i] + (tip[i] - S[i]) * 0.38);
        const arms = [[[S[0] + 0.2, S[1] - 0.06, S[2]], grip], [[S[0] - 0.2, S[1] - 0.06, S[2]], grip2]].map(([a, b]) => { const m = [0, 1, 2].map((i) => (a[i] + b[i]) / 2); m[1] -= 0.09; m[0] += (a[0] - S[0]) * 0.45; return [a, m, b]; });
        const put = (mesh, a, b, fat = 1) => { const v = [0, 1, 2].map((i) => b[i] - a[i]); return { mesh, at: mat.place(a, mat.along(v), [fat, Math.hypot(...v), fat]) }; };
        const side = [d[0], d[2], -d[1]]; // the head sits across the shaft, facing the way it moves
        const limbs = arms.flatMap(([a, m, b]) => [put(limb, a, m), put(limb, m, b, 0.72)]);
        const after = hitAt ? t - hitAt : -1, kick = after > 0 ? Math.exp(-after * 5) : 0, open = after > 0 ? smooth(span(after, 0, 3)) : 0;
        return {
          camera: { eye: [-0.32 + kick * 0.02 * Math.sin(t * 70), 1.72 + kick * 0.02 * Math.cos(t * 61), 4.05 - t * 0.035], at: [0.02, 1.78, 0], fov: fit(2.25, 2.9, 4, asp()) },
          sun: { dir: sunDir(-5, 11.5), colour: [9.5, 4.6, 1.8], roof: [10, -10] },
          sky: { top: [0.30, 0.16, 0.18], low: [2.3, 0.86, 0.26], through: [0.06, 0.036, 0.034], glow: 0.10, cloud: 0.7, disc: 5, drift: t * 0.004 },
          ambient: [0.022, 0.015, 0.014],
          candles: [light], windows: [w], room,
          caps: [
            { a: [S[0], 0.9, S[2]], b: [S[0], S[1] - 0.12, S[2]], ra: 0.28, rb: 0.24 }, { a: [S[0], S[1] + 0.06, S[2]], b: [S[0], S[1] + 0.2, S[2]], ra: 0.125, rb: 0.11 },
            ...arms.flatMap(([a, m, b]) => [{ a, b: m, ra: 0.075, rb: 0.065 }, { a: m, b, ra: 0.055, rb: 0.045 }]),
            { a: butt, b: tip, ra: 0.018, rb: 0.018 }, { a: tip.map((x, i) => x - side[i] * 0.075), b: tip.map((x, i) => x + side[i] * 0.075), ra: 0.05, rb: 0.05 },
          ],
          meshes: [{ mesh: body, at: mat.place([0, UP, 0]) }, ...limbs, put(shaft, butt, tip.map((x, i) => x + d[i] * 0.05)), { mesh: head, at: mat.place(tip, mat.along(side)) }, ...light.meshes, ...brk.meshes()],
          shards: brk.shards, dust: { count: 220, box: [[-1.6, 0.2, 0.05], [1.6, 3.6, 3.4]], ...(this.dust ??= {}) }, air: mix(0.010, 0.016, open), exposure: mix(1.0, 0.8, open), bloom: 0.10,
        };
      },
    };
  },

  // Three stones out of the dark, then weeks of briar in a few seconds. The three
  // windows the table lost are smashed; the stems push the other two in themselves.
  async threeBroken({ r, asp, emit, windows = [1, 3, 5] }) {
    const spots = [[-1.25, 2.42], [-0.64, 4.72], [0, 2.42], [0.64, 4.72], [1.25, 2.42]], half = [0.51, 1.02];
    const wins = await Promise.all(spots.map((p, i) => Pane3.make(r, `window-${i + 1}`, p, half)));
    const room = building(r, wins), brk = new Breakage(r, wins, 21), rng = seeded(77), hit = windows.slice(0, 3).map((n) => n - 1), last = [0, 1, 2, 3, 4].filter((i) => !hit.includes(i));
    const step = r.shape(new Shape().box([-0.62, 0, 0.02], [0.62, 0.34, 0.52], [0.95, 0.95, 0.95, 1], [0.9, 0]));
    const lights = [-0.4, -0.13, 0.15, 0.42].map((x, i) => candle(r, rng, x, 0.34, 0.27, [0.2, 0.3, 0.24, 0.16][i], 0.027));
    const times = [1.0, 2.05, 3.25], stones = hit.map((i, k) => {
      const [x, y] = spots[i], p = [x + (0.06 - x * 0.03), y + 0.12 + 0.05 * k, WZ], v = [-x * 0.6 + 0.25, -0.6 - 0.15 * k, 10.5 + k];
      brk.cut(wins[i], p, v, k === 2 ? 0.2 : 0.17, 5 + i * 3);
      return { i, k, p, s: brk.throw(p, v, times[k], k === 2 ? 0.062 : 0.05) };
    });
    const grow = 4.6, stems = [], broken = [];
    // each stem has a direction to spread in, shared out so they cover the wall between the windows
    wins.forEach((w, i) => {
      const hole = stones.find((q) => q.i === i)?.p ?? [w.at[0], w.at[1] - 0.05, WZ], late = last.indexOf(i), n = 9;
      for (let k = 0; k < n; k++) {
        const up = i % 2 ? 0 : 1, spread = -1.57 + ((k + 0.5) / n - 0.5) * (up ? 5.0 : 4.2) + (rng() - 0.5) * 0.35, trail = Math.abs(spread + 1.57);
        const at = [hole[0] + (rng() - 0.5) * 0.2, hole[1] + (rng() - 0.5) * 0.16, late < 0 ? -0.4 : -0.46];
        if (late >= 0 && !k) brk.cut(w, at, [0.1, -0.5, 2.1], 0.19, 5 + i * 3);
        const stem = new Stem(at, [(rng() - 0.5) * 0.3, 0.1, 1], (1.2 + rng() * 0.95) * (trail < 0.9 ? 1.35 : 1), 0.015 + rng() * 0.016, rng, { room: brk.world.room, heading: spread, clear: -0.1 + rng() * 0.16, hug: 0.045 + rng() * 0.12, flower: k % 3 === 2 ? 0 : 1, look: (rng() - 0.5) * 0.7 });
        stems.push({ id: stems.length, stem, i, from: grow + (late < 0 ? 0.1 + rng() * 1.1 : 0.55 + late * 0.75 + (k ? 0.25 + rng() * 0.9 : 0)), takes: 3.3 + rng() * 0.9, size: 0.1 + rng() * 0.036, open: 0, bud: 0 });
      }
    });
    const bark = briars(r, stems), bloom = rosebud(r), dust = { count: 200, box: [[-2.4, 0.1, 0.1], [2.4, 6, 5]] };
    let gust = 0, creak = grow;
    return {
      length: 11.5, title: 7.8,
      step(h, t) {
        const smash = (i, at, v, reach, gain, rate) => { emit('break', { t, gain, pan: wins[i].at[0] * 0.5, rate }); brk.strike(wins[i], at, v, reach, 5 + i * 3); broken.push(i); };
        brk.tick(h, t, (s) => {
          const { i, k } = stones.find((q) => q.s === s);
          smash(i, [s.ball.p[0], s.ball.p[1]], s.ball.v, k === 2 ? 0.2 : 0.17, k === 2 ? 1 : 0.85, k === 2 ? 0.92 : 1.04);
          s.ball.v = s.ball.v.map((x) => x * 0.66); gust = 1;
          if (k === 0) emit('gust', { t: t + 0.05, gain: 0.8, pan: -0.4 });
        });
        knocks(brk.world, emit, t);
        gust *= Math.exp(-h * 0.7);
        const n = stones.filter((q) => q.s.through).length;
        lights.forEach((c, i) => { const was = c.flame.life; c.flame.tick(h, gust * (n * 0.62 + 0.25 * Math.sin(t * 7 + i)) * (1 + i * 0.09)); if (was > 0 && c.flame.life <= 0) emit('puff', { t, gain: 0.5, pan: c.x }); });
        if (t < grow) return;
        const air = 1.5 + 0.9 * Math.sin(t * 0.9) + 0.5 * Math.sin(t * 1.7 + 1); // night air through the holes
        for (const s of stems) {
          const u = (t - s.from) / s.takes;
          if (u <= 0) continue;
          if (u < 1) s.stem.grow(((s.stem.length * 6 * u * (1 - u)) / s.takes) * h); // slow to start, slow to finish
          if (!broken.includes(s.i) && s.stem.tip().p[2] > WZ - 0.03) smash(s.i, s.stem.tip().p, [0.1, -0.5, 2.1], 0.19, 0.6, 1.12); // leaning on the glass until it gives
          s.bud = smooth(span(u, 0.45, 0.95)); s.open = smooth(span(t, s.from + s.takes * 0.86, s.from + s.takes * 0.86 + 3.4));
          s.stem.load = s.stem.flower ? 0.026 * s.bud * (0.4 + 0.6 * s.open) : 0;
          s.stem.tick(h, air, t);
        }
        if (t > creak && t < 9) { emit('creak', { t, gain: 0.35 + rng() * 0.3, pan: rng() * 1.4 - 0.7, rate: 0.75 + rng() * 0.5 }); creak = t + 0.35 + rng() * 0.6; }
      },
      view(t) {
        brk.frame();
        const g = smooth(span(t, grow, 9.5));
        if (t > grow) bark.update();
        const roses = stems.filter((s) => s.stem.flower && s.bud > 0.02).map((s) => { const q = s.stem.tip(), k = s.size * (0.3 + 0.7 * s.bud); return { id: s.id, mesh: bloom, open: s.open, at: mat.set([0, 1, 2].map((e) => q.p[e] + q.z[e] * k * 0.2), q.x, q.z, [-q.y[0], -q.y[1], -q.y[2]], k) }; });
        return {
          camera: { eye: [0.12 * Math.sin(t * 0.2), 2.05, 8.1 - t * 0.03 - g * 0.55], at: [0, 2.62, 0], fov: fit(4.0, 6.7, 7.9, asp()) },
          sun: { dir: sunDir(mix(16, 5, g), mix(40, 35, g)), colour: mix3(MOON.map((x) => x * 1.6), [3.9, 1.15, 0.8], g) },
          sky: { ...NIGHT, low: mix3(NIGHT.low, [0.14, 0.03, 0.03], g), top: mix3(NIGHT.top, [0.03, 0.008, 0.014], g), through: mix3(NIGHT.through, [0.10, 0.035, 0.05], g), drift: t * 0.02 + g * 1.2 },
          ambient: mix3([0.011, 0.014, 0.023], [0.05, 0.03, 0.032], g),
          candles: [...lights, { key: true, at: [-2.1, 3.7, 4.7], power: 5.6 * smooth(span(t, 3.6, 6.4)) * (1 + 0.012 * Math.sin(t * 5.1) + 0.009 * Math.sin(t * 8.3)) }], windows: wins, room, roses,
          meshes: [{ mesh: step, stone: true }, ...lights.flatMap((c) => c.meshes), ...brk.meshes(), { mesh: bark.mesh }], cast: t > grow ? [bark.mesh] : [], castBox: [-2.7, 0, 5.4, 6.75],
          shards: brk.shards, dust, air: mix(0.035, 0.019, g), exposure: mix(2.0, 1.9, g), bloom: 0.1,
        };
      },
    };
  },

  // Five candles, a draught, and what your eyes find once they get used to the dark.
  async noCandles({ r, asp, emit, thorns = 2 }) {
    const w = await Pane3.make(r, 'window-4', [0, 2.42], [0.66, 1.32]), room = building(r, [w]), rng = seeded(31);
    const table = r.shape(new Shape().box([-0.8, 0.86, 0.95], [0.8, 0.98, 1.65], [1.1, 1.06, 1, 1], [0.9, 0]).box([-0.68, 0, 1.03], [0.68, 0.86, 1.57], [0.85, 0.83, 0.8, 1], [0.9, 0]));
    const lights = [[-0.36, 0.13], [-0.18, 0.21], [0, 0.29], [0.18, 0.19], [0.36, 0.115]].map(([x, h], i) => candle(r, rng, x, 0.98, 1.3 + (i % 2 ? 0.05 : 0), h, 0.026));
    for (const c of lights) { c.full = 0.085; c.size = 0.0225; }
    const gusts = [[1, 1.25], [3, 2.2], [0, 3.1], [4, 4.0], [2, 6.0]];
    const n = clamp(thorns, 2, 4), people = Array.from({ length: n }, (_, i) => ({ mesh: hooded(r, rng, (i - (n - 1) / 2) * mix(0.62, 0.4, (n - 2) / 2), 0.42 + (i % 2) * 0.16, 1.62 + rng() * 0.2, (rng() - 0.5) * 0.25), hidden: true }));
    const smoke = { rect: [-0.7, 0.95, 1.4, 1.55], z: 1.3, grid: [224, 248], h: 1 / 60, due: 0, t: 0, gust: 0, sources: [] };
    let wind = 0, said = new Set();
    const dies = 6.0;
    return {
      length: 12, title: 9.2,
      step(h, t) {
        // every breath of wind comes from somewhere: it rises, passes, and leaves a little swirl
        wind = 0.05 * Math.sin(t * 1.3) + 0.03 * Math.sin(t * 2.9);
        for (const [i, at] of gusts) {
          const k = Math.exp(-(((t - at) / 0.17) ** 2)) * (i % 2 ? 1 : -1);
          if (t > at - 0.32 && !said.has(`g${i}`)) { said.add(`g${i}`); emit('gust', { t, gain: 0.4, pan: i % 2 ? -0.6 : 0.6, rate: 1.1 + i * 0.05 }); }
          wind += k * 0.8;
        }
        smoke.gust = wind * 0.5;
        lights.forEach((c, j) => {
          const mine = gusts.find((g) => g[0] === j)[1], own = t > mine - 0.12 && t < mine + 0.3 ? (j === 2 ? 2.7 : 1.9) : 1, gutter = j === 2 && t > 4.5 ? 0.22 * Math.sin(t * 19) * span(t, 4.5, 6) : 0;
          const was = c.flame.life;
          c.flame.tick(h, clamp(wind * own + gutter, own > 1 ? -9 : -1.25, own > 1 ? 9 : 1.25));
          if (c.flame.life > 0 && j === 2 && t > 4.4) c.flame.life = Math.min(c.flame.life, 1 - 0.5 * span(t, 4.4, 5.8));
          if (was > 0 && c.flame.life <= 0) { c.out = t; emit('puff', { t, gain: j === 2 ? 0.9 : 0.6, pan: c.x * 1.6 }); }
        });
        if (t > 6.6 && !said.has('step')) { said.add('step'); emit('steps', { t, gain: 0.55, pan: 0 }); }
        smoke.due = Math.min(smoke.due + h, 0.1);
        smoke.sources = lights.filter((c) => c.out && t - c.out < 5).map((c) => ({ x: c.wick[0], y: c.wick[1] + 0.006, smoke: 26 * Math.exp(-(t - c.out) / 1.5), heat: 30 * Math.exp(-(t - c.out) / 1.2) }))
          .concat(lights.filter((c) => c.flame.life > 0).map((c) => ({ x: c.wick[0] + c.flame.lean * 0.01, y: c.wick[1] + 0.05, smoke: 0.05, heat: 16 }))).slice(0, 6);
      },
      view(t) {
        const lit = lights.reduce((s, c) => s + c.flame.life, 0) / 5, see = smooth(span(t, 6.7, 9.8));
        for (const p of people) p.hidden = t < dies + 0.35;
        // the tip of each wick glows, then cools
        const embers = lights.filter((c) => c.out && c.flame.heat > 0.02).map((c) => ({ at: c.wick, power: 0.0006 * c.flame.heat ** 3, wick: c.wick }));
        return {
          camera: { eye: [0.05 * Math.sin(t * 0.25), 1.46, 2.98 + see * 0.12 - t * 0.012], at: [0, 1.42, 1.2], fov: fit(0.92, 1.35, 1.7, asp()) },
          sun: { dir: sunDir(mix(9, 4, span(t, 0, 12)), 33), colour: MOON.map((x) => x * mix(0.35, 3.4, see)) }, sky: { ...NIGHT, through: NIGHT.through.map((x) => x * mix(0.35, 1, see)), drift: t * 0.01 },
          ambient: [0.0016, 0.0019, 0.003],
          candles: [...lights, ...embers].filter((c) => c.power > 0), windows: [w], room,
          meshes: [{ mesh: table, stone: true }, ...lights.flatMap((c) => c.meshes), ...people],
          smoke, dust: { count: 70, box: [[-0.7, 1, 0.8], [0.7, 2.2, 1.8]], ...(this.dust ??= {}) }, air: 0.035,
          exposure: mix(mix(2.6, 1.25, clamp(lit * 1.6)), 6.5, see), nightEyes: 0.5 * see, bloom: mix(0.13, 0.07, see),
        };
      },
    };
  },
};

// Bark, thorns and leaves, wrapped round wherever the physics has put the stems.
// Every joint keeps its own place in the buffer, so settled wood is never redrawn.
function briars(r, stems) {
  const SIDES = 7, RING = SIDES, THORN = 5, LEAF = 15, F = 12, ix = [], most = stems.map(({ stem }) => Math.ceil(stem.length / stem.step) + 1);
  let count = 0;
  const slot = most.map((m) => { const at = []; for (let i = 0; i <= m; i++) { at.push(count); count += RING + (i % 2 ? LEAF : THORN); } return at; });
  slot.forEach((at, s) => {
    for (let i = 0; i <= most[s]; i++) {
      const a = at[i], e = a + RING;
      if (i) { const l = at[i - 1]; for (let j = 0; j < SIDES; j++) { const k = (j + 1) % SIDES; ix.push(l + j, l + k, a + k, l + j, a + k, a + j); } }
      if (i % 2) for (let q = 0; q < 3; q++) { const b = e + q * 5; ix.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 1, b + 4, b + 2, b + 3, b + 2, b + 4); } else ix.push(e, e + 3, e + 2, e + 3, e + 1, e + 2, e + 1, e + 4, e + 2, e + 4, e, e + 2);
    }
  });
  const v = new Float32Array(count * F), mesh = r.buffer(v, [3, 3, 4, 2], F, new Uint32Array(ix), true), clean = stems.map(() => 0);
  let k = 0;
  const put = (x, y, z, a, b, c, R, G, B, gloss, rough, kind) => { v[k] = x; v[k + 1] = y; v[k + 2] = z; v[k + 3] = a; v[k + 4] = b; v[k + 5] = c; v[k + 6] = R; v[k + 7] = G; v[k + 8] = B; v[k + 9] = gloss; v[k + 10] = rough; v[k + 11] = kind; k += F; };
  // One leaflet: two halves folded along the midrib, with a drooping point.
  const blade = (x, y, z, ax, ay, az, bx, by, bz, nx, ny, nz, g, c, tint) => {
    const P = (a, b, n) => put(x + (ax * a + bx * b + nx * n) * g, y + (ay * a + by * b + ny * n) * g, z + (az * a + bz * b + nz * n) * g, nx + bx * b * 0.7, ny + by * b * 0.7, nz + bz * b * 0.7, c * 0.075 * tint, c * 0.24, c * 0.055, 0.32, 0.55, 0.25);
    P(0, 0, 0); P(0.45, 0.33, 0.05); P(0.5, 0, -0.03); P(0.45, -0.33, 0.05); P(1.05, 0, -0.16);
  };
  return {
    mesh,
    update() {
      stems.forEach(({ stem: s }, q) => {
        if (s.grown <= 0) return;
        const { p, f, n } = s, from = clean[q], rate = s.seed * 20;
        for (let i = from; i <= most[q]; i++) {
          k = slot[q][i] * F;
          const j = Math.min(i, n) * 3, a = Math.min(i, n - 1) * 9, age = i > n ? 0 : s.age(i), x = p[j], y = p[j + 1], z = p[j + 2], old = clamp(age / 1.3), X0 = f[a], X1 = f[a + 1], X2 = f[a + 2], Y0 = f[a + 3], Y1 = f[a + 4], Y2 = f[a + 5], Z0 = f[a + 6], Z1 = f[a + 7], Z2 = f[a + 8];
          const w = s.thick(age) * (1 + 0.09 * Math.sin(i * 2.4 + rate) * old) * (s.flower ? 1 : clamp(age / 0.12)), R = mix(0.15, 0.17, old), G = mix(0.23, 0.165, old), B = mix(0.07, 0.085, old);
          for (let e = 0; e < SIDES; e++) { const c = Math.cos((e / SIDES) * 6.28319), d = Math.sin((e / SIDES) * 6.28319), nx = X0 * c + Y0 * d, ny = X1 * c + Y1 * d, nz = X2 * c + Y2 * d, m = e % 2 ? 0.86 : 1.1; put(x + nx * w, y + ny * w, z + nz * w, nx, ny, nz, R * m, G * m, B * m, 0.4, 0.62, 1); }
          const turn = i * 2.39996 + rate, c = Math.cos(turn), d = Math.sin(turn), ox = X0 * c + Y0 * d, oy = X1 * c + Y1 * d, oz = X2 * c + Y2 * d;
          if (i % 2 === 0) { // a hooked thorn, pointing back down the stem
            const g = i ? smooth(span(age, 0.05, 0.3)) : 0, h = (0.02 + w * 1.25) * g, l = 0.017 * g, bx = x + ox * w * 0.8, by = y + oy * w * 0.8, bz = z + oz * w * 0.8, sx = Z1 * oz - Z2 * oy, sy = Z2 * ox - Z0 * oz, sz = Z0 * oy - Z1 * ox, t = 0.008 * g;
            const T = (px, py, pz, a1, a2, a3) => put(px, py, pz, a1, a2, a3, 0.27, 0.11, 0.075, 0.35, 0.45, 0);
            T(bx + Z0 * l, by + Z1 * l, bz + Z2 * l, ox, oy, oz); T(bx - Z0 * l, by - Z1 * l, bz - Z2 * l, ox, oy, oz); T(bx + ox * h - Z0 * l * 1.2, by + oy * h - Z1 * l * 1.2, bz + oz * h - Z2 * l * 1.2, ox, oy, oz); T(bx + sx * t, by + sy * t, bz + sz * t, sx, sy, sz); T(bx - sx * t, by - sy * t, bz - sz * t, -sx, -sy, -sz);
          } else { // three leaflets on a stalk, opening once the tip has moved on, with their faces to the light
            const g = smooth(span(age, 0.13, 0.62)) * (0.078 + 0.03 * Math.sin(i * 1.7 + rate)) * (i > 3 ? 1 : 0), vary = Math.sin(i * 3.1 + rate), tint = 1 + 0.5 * Math.max(0, vary), bright = 0.85 + 0.25 * Math.sin(i * 5.3 + rate);
            let ax = ox * 0.8 + Z0 * 0.45, ay = oy * 0.8 + Z1 * 0.45 - 0.22, az = oz * 0.8 + Z2 * 0.45 + 0.12, l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
            let nx = 0.35 * vary, ny = 0.4, nz = 0.9; const m = nx * ax + ny * ay + nz * az; nx -= m * ax; ny -= m * ay; nz -= m * az; l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
            const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, S = w + g * 0.55, tx = x + ox * w * 0.7 + ax * S, ty = y + oy * w * 0.7 + ay * S, tz = z + oz * w * 0.7 + az * S;
            blade(tx, ty, tz, ax, ay, az, bx, by, bz, nx, ny, nz, g, bright, tint);
            for (const e of [1, -1]) { const ux = ax * 0.45 + bx * e * 0.89, uy = ay * 0.45 + by * e * 0.89, uz = az * 0.45 + bz * e * 0.89, vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux; blade(tx - ax * g * 0.12, ty - ay * g * 0.12, tz - az * g * 0.12, ux, uy, uz, vx, vy, vz, nx, ny, nz, g * 0.78, bright, tint); }
          }
        }
        r.patch(mesh, v, slot[q][from] * F, (slot[q][most[q]] + RING + (most[q] % 2 ? LEAF : THORN)) * F);
        while (clean[q] < s.fixed - 1 && s.age(clean[q]) > 2) clean[q]++;
      });
    },
  };
}

// -------------------------------------------------------------------- player

let shared = null; // one drawing surface, moved to wherever a film is showing
export function renderer() {
  if (shared?.lost) shared = null;
  return (shared ??= new Renderer());
}
const stones = async (r) => (r.stones ??= Promise.all(['wall', 'wall-n', 'floor', 'floor-n'].map((n) => r.texture(`/3d/${n}.webp`, true))));

export class Film {
  // sound: { play(name, options), now() } or null. now() returns seconds on the sound's own clock.
  constructor(host, name, options, { onTitle, onEnd, sound } = {}) {
    Object.assign(this, { host, name, options, onTitle, onEnd, sound, t: 0, step: 1 / 120, cues: [] });
  }
  async build() {
    await settled(); // setting up is heavy, so let anything that is moving finish first
    await prepare();
    if (this.stopped) return;
    const r = (this.r = renderer());
    if (shared.film && shared.film !== this) shared.film.stop();
    shared.film = this;
    r.clear();
    this.fitted();
    const emit = (n, o) => { this.cues.push({ name: n, ...o }); this.sound?.play(n, o); };
    const [stone] = await Promise.all([stones(r), this.sound?.ready?.(this.name)]);
    this.stone = stone;
    this.scene = await films[this.name]({ r, asp: () => this.asp, emit, ...this.options });
    if (this.stopped) return;
    r.canvas.className = 'film';
    r.canvas.motion?.cancel();
    r.canvas.style.opacity = 0;
    this.poster = [...this.host.children].filter((x) => x !== r.canvas); // what was here stays until the film can take over
    this.host.append(r.canvas);
    this.seek(0); // the first picture takes the longest, so it is drawn while nobody can see it
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    if (this.stopped) return;
    this.resize = () => { if (this.host.isConnected && this.scene) { this.fitted(); this.r.render && this.seek(this.t); } };
    addEventListener('resize', this.resize);
    return this;
  }
  fitted() {
    const w = this.host.clientWidth || 300, h = this.host.clientHeight || 300;
    this.asp = w / h;
    this.r.size(w, h, this.dpr ?? Math.min(2, devicePixelRatio || 1));
  }
  seek(t, draw = true) {
    while (this.t < t - 1e-9) {
      const h = Math.min(this.step, t - this.t);
      if (h < this.step * 0.5) break;
      this.scene.step(h, this.t);
      this.t += h;
    }
    if (draw) {
      const v = this.scene.view(this.t);
      this.r.render({ time: this.t, stone: this.stone, fade: this.scene.cut ? 1 : smooth(span(this.t, 0, 0.45)), ...v });
    }
    if (!this.titled && this.t >= (this.scene.title ?? Infinity)) { this.titled = true; this.onTitle?.(); }
    if (!this.ended && this.t >= this.scene.length) { this.ended = true; this.onEnd?.(); }
  }
  start() {
    let last = null, slow = 0, frames = 0, turn = false;
    glide(this.r.canvas, {}, { from: { opacity: 0 }, ...FEEL.enter }).then((there) => { if (there) for (const x of this.poster ?? []) x.remove(); });
    this.sound?.begin?.(this.name);
    let from = this.sound?.now?.() ?? null;
    const tick = (at) => {
      if (this.stopped || !this.host.isConnected || this.r.lost) return this.stop();
      const dt = last === null ? 0 : (at - last) / 1000;
      last = at;
      // Follow the music's clock when there is one, so glass and sound land together.
      let to = this.t + Math.min(0.1, dt);
      const clock = from === null ? null : this.sound.now(); // null if the sound was switched off meanwhile
      if (clock === null) from = null; else { const c = clock - from; if (Math.abs(c - to) < 0.6) to = mix(to, c, 0.25); else if (c > to) to += Math.min(0.12, c - to); }
      // While a pop-up is on the move, draw every other frame and leave it room.
      this.seek(to, !moving() || (turn = !turn));
      // Give up sharpness before smoothness on slower phones.
      if (dt > 0 && dt < 0.25) { slow = mix(slow || dt, dt, 0.08); if (++frames > 20 && slow > 0.024 && this.r.scale > 0.45) { this.r.scale *= 0.85; frames = 0; } }
      if (this.t < this.scene.length + 12) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop() {
    if (!this.stopped) this.sound?.end?.();
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
  }
}

// The first time a graphics chip meets a new kind of drawing it stops to think,
// sometimes for a whole second. So long before the first film, every program is
// compiled, and one small picture with a bit of everything in it is drawn where
// nobody can see. It is spread out, and gives way to anything moving on screen.
const KINDS = ['stone', 'mesh', 'rose', 'cast', 'pane', 'lead', 'cover', 'sky', 'shard', 'air', 'dust', 'flame', 'down', 'up', 'final', 'block', 'fluid', 'smoke'];
async function rehearse(r) {
  await r.warm(KINDS);
  await stones(r);
  await settled();
  if (shared.film && !shared.film.stopped) return; // a film is already on
  const rng = seeded(1), at = [0, 2.4], w = await Pane3.make(r, 'window-1', at, [0.5, 1]), room = building(r, [w]), brk = new Breakage(r, [w], 1), light = candle(r, rng, 0.4, 0.5, 0.6, 0.2, 0.03);
  await settled();
  brk.cut(w, at, [0, -0.5, 9], 0.2, 1);
  brk.strike(w, at, [0, -0.5, 9], 0.2, 1);
  brk.tick(1 / 60, 0, () => {});
  const stem = new Stem([0, 2.4, 0.1], [0, 0, 1], 0.6, 0.02, rng, { heading: 0, flower: 1 }), bark = briars(r, [{ stem }]);
  stem.grow(0.6); stem.tick(1 / 60);
  bark.update();
  await settled();
  if (shared.film && !shared.film.stopped) return;
  const tip = stem.tip();
  r.size(96, 160, 1);
  r.render({
    time: 0, stone: await stones(r), camera: { eye: [0, 2, 5], at: [0, 2, 0], fov: 1 }, sun: { dir: sunDir(10, 30), colour: [1, 1, 1] }, sky: NIGHT, ambient: [0.02, 0.02, 0.02],
    candles: [light, { key: true, at: [-1, 3, 4], power: 1 }], windows: [w], room, meshes: [...light.meshes, { mesh: bark.mesh }], cast: [bark.mesh], castBox: [-2, 0, 4, 5],
    roses: [{ mesh: rosebud(r), open: 0.5, at: mat.set(tip.p, tip.x, tip.z, tip.y, 0.1) }], caps: [{ a: [0, 1, -1], b: [0, 2, -1], ra: 0.1, rb: 0.1 }], shards: brk.shards, dust: { count: 4, box: [[-1, 0, 0], [1, 4, 3]] },
    smoke: { rect: [-0.5, 1, 1, 1], z: 1, grid: [16, 16], h: 1 / 60, due: 1 / 60, t: 0, gust: 0, sources: [{ x: 0, y: 1.5, smoke: 1, heat: 1 }] },
  });
  r.clear();
}
export async function prepare(window) {
  const r = renderer();
  await (r.ready ??= rehearse(r).catch((e) => { console.info('Could not warm up:', e.message); }));
  if (window) for (const kind of ['glass', 'lead']) { await settled(); await r.texture(`/3d/window-${window}-${kind}.webp`); await new Promise((ok) => setTimeout(ok, 8)); }
}
