// A seat at the table. This decides what everyone in the hall is doing, where you are
// looking, and what the wind does to the candles. A big screen draws it in full (gfx.js);
// a phone draws a light copy, out of focus, behind its page (veil.js). Both work out the
// same scene from the same moment of the game, so they keep step with each other.
//
// It never looks at anything secret: only at what every phone and big screen is told.

import { mat } from '/gl.js';
import { Flame, fracture, seeded } from '/physics.js';
import { BONES, CAST, HANDS, LAMP, Muscle, Person, RING, SEAT, THINGS, TOP, TORCHES, add, clamp, cross, dice, dot, ease, mul, qm, qr, say, sub, turn, unit } from '/hall/people.js';
import { Arrival, EVERY, LASTS, lay, mayCome, shuffle } from '/hall/arrive.js';
import { batParts, batPose } from '/bats.js';
import { Wind } from '/hall/wind.js';

const STEP = (2 * Math.PI) / 13;
const BEHIND = [[0.62, 0.68, 0.94], [1, 0.86, 0.60], [1, 0.62, 0.56], [0.74, 0.62, 0.96], [0.60, 0.88, 0.74]]; // what each window's glass does to the light
const SUN = unit([-0.21, 0.80, -0.98]); // the way to the sun: one sun for every window, high behind the far wall and a little to the left
const mix = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
const file = (path) => fetch(path).then((r) => { if (!r.ok) throw new Error(path); return r; });
const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
const canvasOf = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d', { willReadFrequently: false }).drawImage(img, 0, 0); return c; };
// looking along the light: everything within r of c, for a shadow map
const above = (z, c, r, back, o = new Float32Array(16)) => { const x = unit(cross([0, 1, 0], z)), y = cross(z, x), n = 0.5, f = back * 2, e = add(c, mul(z, back)), k = -2 / (f - n); for (let i = 0; i < 3; i++) { o[i * 4] = x[i] / r; o[i * 4 + 1] = y[i] / r; o[i * 4 + 2] = k * z[i]; } o[12] = -dot(x, e) / r; o[13] = -dot(y, e) / r; o[14] = -k * dot(z, e) - (f + n) / (f - n); o[15] = 1; return o; };
// a matrix from a place and three directions
const at = (p, x, y, z, s = 1) => new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, p[0], p[1], p[2], 1]);
const posed = (p, o) => at(p.world(o.p), p.dir(qr(o.q, [1, 0, 0])), p.dir(qr(o.q, [0, 1, 0])), p.dir(qr(o.q, [0, 0, 1])));
// something standing at an angle round the room, facing the middle
const ring = (a, r, y = 0, dx = 0, dz = 0, s = 1) => { const sn = Math.sin(a), c = Math.cos(a); return at([sn * r + c * dx - sn * dz, y, -c * r + sn * dx + c * dz], [c, 0, sn], [0, 1, 0], [-sn, 0, c], s); };
const spun = (m, axis, a) => { const c = Math.cos(a), s = Math.sin(a), r = axis === 'z' ? [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; return mat.mul(m, new Float32Array(r)); };
const pal = (over = {}) => new Float32Array([0.5, 0.3, 0.2, ...(over.a ?? [0.1, 0.1, 0.1]), ...(over.b ?? [0.1, 0.1, 0.1]), 0.1, 0.1, 0.1, ...(over.metal ?? [0.66, 0.43, 0.15]), ...(over.leather ?? [0.10, 0.045, 0.022]), ...(over.cushion ?? [0.16, 0.012, 0.022]), ...(over.fur ?? [0.62, 0.52, 0.34])]);
const PLAIN = pal(), DEER = pal({ fur: [0.20, 0.13, 0.08] }), PLUME = pal({ fur: [0.42, 0.02, 0.025] }), BAT = pal({ leather: [0.105, 0.052, 0.040] });

export class Hall {
  constructor(host, { sound = null, lite = false } = {}) {
    this.host = host; this.sound = sound; this.lite = lite; this.canvas = document.createElement('canvas'); this.canvas.setAttribute('aria-hidden', 'true'); host.prepend(this.canvas);
    this.people = new Map(); this.time = 0; this.cues = []; this.rng = seeded(7); this.tags = new Map(); this.puffs = []; this.talks = []; this.wind = 0; this.air = new Wind(); this.gusts = []; this.free = []; this.bats = [];
    this.see = { yaw: new Muscle(0, 1.7, 1), pitch: new Muscle(0.05, 1.7, 1), zoom: new Muscle(1, 1.6, 1), x: new Muscle(0, 1.5, 1), y: new Muscle(1.72, 1.5, 1), z: new Muscle(2.5, 1.5, 1), sx: new Muscle(0, 2.6, 1), sy: new Muscle(0, 2.6, 1) };
    this.dim = new Muscle(1, 1.6, 1); this.red = new Muscle(0, 1.2, 1); this.moonUp = new Muscle(0, 1.6, 1); this.moonWin = 0; this.pace = {};
  }

  // The light copy: a twentieth of the size, no textures but the five windows.
  async loadLite() {
    const meta = await fetch('/3d/hall-lite.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('hall-lite.json'); return r.json(); });
    const [{ Veil }, buffer, sheet] = await Promise.all([import('/hall/veil.js'), file(`/3d/hall-lite.bin?${meta.made}`).then((r) => r.arrayBuffer()), picture(`/3d/hall-lite.webp?${meta.made}`)]); if (this.stopped) return;
    const g = (this.gfx = new Veil(this.canvas)); g.onLost = () => this.fail(new Error('the graphics chip was taken away')); this.meta = meta; await g.build(); if (this.stopped) return; g.load(buffer, meta); this.tex = null;
    const w = sheet.width / 5; this.glass = [0, 1, 2, 3, 4].map((i) => { const c = document.createElement('canvas'); c.width = w; c.height = sheet.height; c.getContext('2d').drawImage(sheet, -i * w, 0); return c; }); g.glass(this.glass);
    // panes to knock out: a rough net of them will do
    const rng = seeded(3), net = Array.from({ length: 7 * 13 }, (_, k) => [((k % 7) / 6) * 4096 + (rng() - 0.5) * 420, (Math.floor(k / 7) / 12) * 4096 + (rng() - 0.5) * 220]), cell = (k) => [net[k], net[k + 1], net[k + 8], net[k + 7]].flat(); this.panes = this.glass.map(() => net.flatMap((_, k) => (k % 7 < 6 && k < 84 ? [cell(k)] : [])));
  }
  async load() {
    if (this.lite) { await this.loadLite(); if (this.stopped) return; this.furnish(); return this.open(); }
    const { Gfx } = await import('/hall/gfx.js');
    // the list is always asked for afresh, and names the sculptures it goes with, so an update can't mix old with new
    const meta = await fetch('/3d/hall.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('hall.json'); return r.json(); });
    const further = fetch('/3d/hall-lod.json', { cache: 'no-cache' }).then((r) => r.json()).then(async (m) => (m.of === meta.made ? { ...m, buffer: await file(`/3d/hall-lod.bin?${m.made}`).then((r) => r.arrayBuffer()) } : null)).catch(() => null);
    const small = fetch('/3d/hall-lite.json', { cache: 'no-cache' }).then((r) => r.json()).then(async (m) => [await file(`/3d/hall-lite.bin?${m.made}`).then((r) => r.arrayBuffer()), m]).catch(() => null);
    const [buffer, ...rest] = await Promise.all([file(`/3d/hall.bin?${meta.made}`).then((r) => r.arrayBuffer()), ...['wall', 'wall-n', 'floor', 'floor-n'].map((n) => picture(`/3d/${n}.webp`)), ...[1, 2, 3, 4, 5].map((i) => picture(`/3d/window-${i}-glass.webp`)), ...[1, 2, 3, 4, 5].map((i) => picture(`/3d/window-${i}-lead.webp`)), ...[1, 2, 3, 4, 5].map((i) => file(`/3d/window-${i}.json`).then((r) => r.json()))]);
    if (this.stopped) return;
    const g = (this.gfx = new Gfx(this.canvas)); g.onLost = () => this.fail(new Error('the graphics chip was taken away')); this.meta = meta; await g.build();
    g.load(buffer, meta, false, await further); { const l = await small; if (this.stopped) return; if (l) g.load(...l, true); } this.tex = { wallC: g.image(rest[0], true), wallN: g.image(rest[1], true), floorC: g.image(rest[2], true), floorN: g.image(rest[3], true) };
    this.glass = rest.slice(4, 9).map(canvasOf); g.glass(this.glass, rest.slice(9, 14).map(canvasOf)); this.panes = rest.slice(14, 19);
    this.furnish(); this.open();
  }
  open() { this.resize(); this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(this.host); this.ready = true; if (this.S) this.show(this.S, this.opts); }
  fail(e) { if (this.stopped) return; this.stop(); this.onFail?.(e); }

  // ---------------------------------------------------------------- the room
  furnish() {
    const R = this.meta.R, out = [], [hw, hh, cy] = this.meta.window, put = (mesh, m, more = {}) => out.push({ mesh, m, pal: PLAIN, ...more });
    this.winBox = new Float32Array([hw, hh, cy, R]); this.winA = new Float32Array(10); this.rays = new Float32Array(20); this.windows = []; this.briars = []; this.wins = [];
    for (let k = 0; k < 13; k++) {
      const j = k > 6 ? k - 13 : k, a = j * STEP, win = Math.abs(j) <= 2, c = (j + 0.5) * STEP; put(win ? 'bayWindow' : 'bayBlind', ring(a, R), { emblem: k * 0.37 }); put('web', ring(a, 0), { emblem: k * 0.21 }); put('rib', ring(c, 0)); put('column', ring(c, R / Math.cos(Math.PI / 13) - 0.03));
      if (win) { const i = j + 2; this.winA[i * 2] = Math.sin(a); this.winA[i * 2 + 1] = Math.cos(a); this.rays.set(SUN, i * 4); const m = ring(a, R); this.windows[i] = { i, m, state: new Float32Array(4) }; this.wins[i] = { a, m, warm: 0, flash: 0, broken: 0, grow: 0, centre: [Math.sin(a) * R, cy, -Math.cos(a) * R] }; this.briars[i] = { mesh: 'briar', m, pal: PLAIN, grow: 0, glow: 0.05 }; }
    }
    put('boss', ring(0, 0)); put('floor', ring(0, 0)); put('table', ring(0, 0)); put('tray', ring(0, 0, TOP)); this.casters0 = [{ mesh: 'table', m: ring(0, 0) }];
    // arms and trophies, one group to a pier
    const wall = (c, dz = 0.2) => (x, y, z = 0) => ring(c * STEP, R / Math.cos(Math.PI / 13) - 0.03, y, x, dz + z), crossed = (w, y, mesh, tilt, lift) => { for (const s of [-1, 1]) put(mesh, spun(w(s * lift, y, s * 0.012 - 0.03), 'z', s * tilt)); };
    for (const s of [-1, 1]) {
      const w = wall(s * 0.5, 0.17); crossed(w, 3.62, 'sword', 0.62, 0.26); put('shield', w(0, 3.36, 0.05), { emblem: s < 0 ? 0 : 1, glow: 0.03 });
      const v = wall(s * 1.5, 0.16); put(s < 0 ? 'stag' : 'boar', s < 0 ? v(0, 3.16) : ring(1.5 * STEP, R / Math.cos(Math.PI / 13) - 0.03, 3.42, 0, 0.16, 1.25), { pal: DEER, glow: s < 0 ? 0.075 : 0.12 });
      const u = wall(s * 2.5, 0.17); put('round', u(0, 3.45, 0.04)); for (const q of [-1, 1]) put('axe', spun(u(q * -0.26, 2.98, q * 0.022 - 0.03), 'z', q * -0.55));
      put('armour', ring(s * 1.5 * STEP, 5.42, 0.12), { pal: PLUME, cast: 1 });
      put('barrel', ring(s * 2.72 * STEP, 5.1), { cast: 1 }); put('barrel', ring(s * 2.96 * STEP, 5.3)); put('halberd', spun(ring(s * 2.18 * STEP, 5.72), 'x', -0.07)); put('halberd', spun(ring(s * 2.32 * STEP, 5.72), 'x', -0.07));
      put('round', ring(s * 3 * STEP, R - 0.03, 2.9)); put('shield', ring(s * 4 * STEP, R - 0.04, 3.2), { emblem: s < 0 ? 2 : 3 }); put(s < 0 ? 'boar' : 'stag', ring(s * 5 * STEP, R - 0.03, 3.2), { pal: DEER });
    }
    // the day's hunt hangs beside the windows
    const side = (i, x, y) => ring((i - 2) * STEP, R, y, x, 0.03);
    for (const [i, x, y, a, b] of [[1, 1.13, 3.5, 'pheasant', 'hare'], [3, -1.13, 3.5, 'hare', 'pheasant']]) { put('hook', side(i, x, y)); [a, b].forEach((n, k) => put(n, ring((i - 2) * STEP, R, y - 0.03, x + (k ? 0.105 : -0.105), 0.105, 0.92), { glow: 0.06 })); }
    for (const [i, x] of [[0, 1.14], [4, -1.14], [2, 1.13], [2, -1.13]]) put('sword', side(i, x, 3.35), { glow: 0.02 });
    put('bearskin', ring(-0.72, 4.15, 0.02, 0, 0), { cast: 1 });
    this.banners = [-3, 3, -4, 4, -5.5, 5.5].map((c, i) => ({ mesh: 'banner', m: ring(c * STEP, R - 0.16, 4.62), pal: PLAIN, emblem: 4 + (i % 4), pattern: new Float32Array([0.62, 1.5]), wave: new Float32Array([0.5, 0, i * 1.7, 0]) }));
    for (const s of [-1, 1]) this.banners.push({ mesh: 'banner', m: ring(s * 2.5 * STEP, 5.55, 4.35, 0, 0, 0.8), pal: PLAIN, emblem: s < 0 ? 4 : 6, pattern: new Float32Array([0.62, 1.5]), wave: new Float32Array([0.5, 0, s, 0]) });
    // Supper has been pushed down to your end, clear of everyone's swords and elbows.
    const lay = (mesh, x, z, r = 0, y = 0, more = {}) => { const m = spun(ring(0, 0, TOP + y), 'y', r); m[12] = x; m[14] = z; out.push({ mesh, m, pal: PLAIN, laid: true, ...more }); this.casters0.push({ mesh, m, at: [x, 0, z] }); };
    lay('plate', -0.66, 0.74, 0.3); lay('roast', -0.66, 0.74, 0.6, 0.0085); lay('jug', 0.44, 0.52, 2.4); lay('plate', 0.82, 0.76, 0); lay('bread', 0.82, 0.76, 0.5, 0.0085); lay('knife', 0.60, 0.80, 1.35); lay('scroll', -0.70, 1.12, 0.42); lay('apple', -0.98, 0.72, 1); lay('apple', -0.93, 0.80, 2.1); lay('apple', -1.02, 0.80, 4); lay('scroll', 0.52, 1.14, -0.30); lay('knife', -0.36, 0.72, 1.75); lay('apple', 0.24, 0.92, 1); lay('tankard', 1.08, 0.60, 0.8);
    // light
    this.torchAt = [-0.5, 0.5, -2.5, 2.5, -3.5, 3.5, -5.5, 5.5].slice(0, TORCHES).map((c) => { const r = R / Math.cos(Math.PI / 13) - 0.03, m = ring(c * STEP, r, 2.42, 0, 0.17, 1.15); put('torch', m); return [m[12] + m[8] * 0.15, 2.52, m[14] + m[10] * 0.15]; });
    this.torchFlames = this.torchAt.map((_, i) => new Flame(0.05, i * 2.1));
    const H = [0.225, 0.3, 0.355, 0.285, 0.2]; this.candles = H.map((h, k) => { const x = (k - 2) * 0.178, z = 0.045 * Math.abs(k - 2) - 0.05, item = { mesh: `candle${k}`, m: at([x, TOP + 0.078, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]), pal: PLAIN }; out.push(item); return { item, tip: [x + 0.006, TOP + 0.078 + h + 0.018, z + 0.002], flame: new Flame(0.011, k * 1.9), lit: true, life: 1 }; });
    this.still = out; this.stands = out.filter((it) => /column|stag|boar|round|shield|halberd|hare|pheasant/.test(it.mesh) && !it.cast && it.m[14] < -1); // these only ever stand in the sun's way
    this.chairs = new Map();
    for (const it of out) if (it.cast) this.casters0.push(it);
    // your own hands, at the bottom of what you see
    this.own = new Person(this.meta.arm, 11, this.gfx.bones, 11); this.own.sit(Math.PI, 1.98); this.own.leanTo = 0.26; this.own.both(OWN, OWN2, 5); { const me = new Person(this.meta.arm, 11, this.gfx.bones, 11); me.sit(Math.PI); out.push({ mesh: 'goblet', m: posed(me, THINGS.cup.home), pal: PLAIN, laid: true }, { mesh: 'wine', m: posed(me, { ...THINGS.cup.home, p: add(THINGS.cup.home.p, [0, 0.142, 0]) }), pal: PLAIN }, { mesh: 'sword', m: posed(me, THINGS.sword.home), pal: PLAIN, laid: true }); } this.ownPal = pal({ a: [0.11, 0.055, 0.075], fur: [0.21, 0.135, 0.08] }); this.ownPal.set([0.40, 0.235, 0.15], 0);
    this.dustP = Array.from({ length: 70 }, () => ({ p: [rnd(-3, 3), rnd(0.9, 4.4), rnd(-4.5, 1.6)], k: Math.random() * 9 }));
    this.puffData = new Float32Array(320 * 8);
  }

  resize() {
    if (!this.gfx) return; const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.w = w; this.h = h; if (this.lite) return this.gfx.resize(w, h);
    this.gfx.resize(w, h, Math.min(devicePixelRatio || 1, Math.sqrt((matchMedia('(pointer: coarse)').matches ? 2.3e6 : 2.9e6) / (w * h)))); // more dots than this and nobody could tell
  }

  // ---------------------------------------------------------------- what the game says
  // S: the room as the server describes it. told: may the result of tonight's window be shown yet?
  show(S, opts = {}) {
    this.S = S; this.opts = opts; if (!this.ready) return;
    const g = S.game, ids = g ? g.seats : [...S.players].sort((a, b) => (a.place ?? 0) - (b.place ?? 0)).map((p) => p.id), first = !this.key;
    const used = new Set(); for (const [id, p] of this.people) if (ids.includes(id)) used.add(p.cast); else if (!p.leaving) { p.leaving = true; this.room = this.time + 0.6; }
    const fresh = []; for (const q of g ? ids.map((id) => ({ id, ...S.players.find((x) => x.id === id) })) : S.players) { // in the order they joined
      const id = q.id; if (this.people.has(id)) continue; const face = S.faces?.[id] ?? q.face, cast = face != null && !used.has(face) ? face : [...Array(10).keys()].find((c) => !used.has(c)) ?? 0, all = [...this.people.values()];
      let row = [...Array(11).keys()].find((r) => !all.some((x) => x.row === r)); if (row === undefined) { const last = all.filter((x) => x.leaving).sort((a, b) => a.fade - b.fade)[0] ?? all[0]; row = last.row; this.people.delete(last.id); } // no room left for someone's goodbye
      const p = new Person(this.meta.arm, row, this.gfx.bones, cast), age = (q.came ?? (first ? 1e9 : 0)) / 1000; Object.assign(p, { cast, id, c: CAST[cast], fade: 1, angleNow: 0, came: this.time - age, side: (q.place ?? 0) < 0 ? -1 : 1 }); p.extra = p.c.extra; p.cuff = p.c.cuff; p.lips = p.c.lips; used.add(cast);
      // one after another, at each end of the table
      const ahead = Math.max(-1e9, ...all.filter((x) => x.side === p.side && !x.leaving).map((x) => x.from)); p.from = Math.max(p.came, ahead + EVERY); if (g || this.time - p.from > LASTS) p.from = Math.min(p.from, this.time - LASTS); this.people.set(id, p); fresh.push(p);
    }
    const seats = ids.map((id) => this.people.get(id)); for (const p of seats) p.leaving = false; this.seat(seats, fresh, !!g);
    const key = !g ? 'lobby' : `${g.phase}:${g.window}:${g.windows[g.window].proposals.length}`, was = this.key; this.key = key; this.g = g; if (key !== was) { this.phase0 = this.time - Math.min(opts.elapsed ?? 0, first ? 1e6 : 3); this.plan = null; for (const p of this.people.values()) p.plan = null; }
    if (!g) { if (was !== 'lobby') { this.clean(first); this.moonWin = 2; this.moonUp.to = 1; this.moonFor = null; if (first) this.moonUp.x = 1; } this.stage('lobby'); return this.settle(ids); }
    if (first || was === 'lobby' || was?.startsWith('end')) this.clean(true);
    // windows whose night is over, without a show
    g.windows.forEach((w, i) => { if (i === g.window && g.phase === 'nightResult' && !first) return; const q = this.wins[i]; if (w.result === 'broken' && !q.broken) this.smash(i, true); if (w.result === 'held') q.warmTo = 1; });
    if (key !== was) this.turnTo(g, was, first);
    if (g.phase === 'propose') { const before = this.picks ?? []; for (const id of g.picks) if (!before.includes(id)) this.chosen(id); this.picks = [...g.picks]; } else if (g.phase !== 'vote') this.picks = [];
    this.settle(ids);
  }
  // Who sits where, and who is still on the way. A page that opens in the middle of it all goes over the last few seconds first, so that
  // it shows everybody just where they are on every other screen.
  seat(seats, fresh, game) {
    const now = this.time, coming = fresh.filter((p) => now - p.from < LASTS), begin = Math.min(now, ...coming.map((p) => p.from)), there = (t) => seats.filter((p) => p.came <= t + 1e-6 || !fresh.includes(p));
    for (const p of coming) { p.waits = true; p.arrival = new Arrival(p, { side: p.side, play: (n, o) => this.time >= now && this.play(n, { pan: Math.sin(p.angleNow) * 0.6, ...o }) }); }
    if (fresh.length < seats.length) { lay(seats, game); for (const p of coming) if (now > p.from) { p.angleNow = p.angleTo; p.waits = false; for (let t = p.from; t < now; t += 0.05) p.arrival.step(Math.min(0.05, now - t)); } }
    else if (coming.length) { lay(there(begin), false); for (const p of seats) p.angleNow = p.angleTo ?? 0; for (let t = begin; t < now; t += 0.05) { const list = there(t); lay(list, false); this.crowd(list, Math.min(0.05, now - t), t, 1); for (const p of coming) if (!p.waits && p.arrival) { p.arrival.direct(); p.update(0.05); } } }
    lay(seats, game); for (const p of fresh) { if (p.arrival) continue; p.angleNow = p.angleTo; p.sit(p.angleNow, SEAT); }
  }
  // Making room and walking in, h seconds of it.
  crowd(list, h, t, hurry) {
    shuffle(list, h, t, t < (this.room ?? 0));
    list.forEach((p, i) => {
      if (p.waits && !this.g) { if (t >= p.from && mayCome(list, i, t)) { p.waits = false; p.from = t; } }
      else if (p.waits && this.g) { const q = list[i - p.side]; if (!q?.waits && !(q?.arrival && /in|set|round/.test(q.arrival.stage))) { p.waits = false; p.arrival = null; p.fade = 0; p.chairAt = p.gait = null; p.roams = false; p.cupFade = 1; p.rise.x = p.rise.to = 0; p.hands.forEach((H) => (H.job = null)); p.settled(); p.sit(p.angleNow, SEAT); } } // the game has begun: whoever was still outside is simply there
      if (p.waits) p.fade = 0; else p.arrival?.step(h, hurry);
    });
  }
  // Clear the table for another room.
  reset() { this.people.clear(); this.bats = []; this.key = this.S = this.g = null; this.framed = false; this.talks = []; this.plan = null; this.focus = null; this.shards = null; this.moonFor = null; }
  clean(sudden) {
    if (this.wins.some((w) => w.broken)) { this.glass.forEach((c, i) => { if (this.wins[i].broken) this.gfx.reglass(i, c); }); }
    for (const w of this.wins) { w.warm = w.warmTo = w.flash = w.broken = w.grow = 0; } this.shards = null; this.bats = []; this.air.clear(); for (const p of this.people.values()) p.fright = null; this.candles.forEach((c) => this.light(c, sudden)); this.cues = []; this.picks = []; this.dim.to = 1; this.red.to = 0;
  }
  stage(name) { this.phase = name; }
  since() { return this.time - (this.phase0 ?? 0); }
  // The server says when this moment began. Phones that slept, stuttered or joined late catch up with everyone else.
  keepStep() { const now = this.opts?.now; if (!now) return; const off = now() - this.since(), late = Math.abs(off); if (late > 0.3 || (late > 0.04 && this.time >= (this.stepAt ?? 0))) { this.phase0 -= off; this.stepAt = this.time + 1; } }
  later(s, fn) { this.cues.push({ t: s ? this.phase0 + s : this.time, fn, key: this.key }); }
  play(name, o) { this.sound?.play(name, o); }
  who(id) { return this.people.get(id); }
  // A new moment in the game: where to look, how dark it is, and who does what.
  turnTo(g, was, first) {
    this.stage(g.phase); this.talks = []; this.cues = this.cues.filter((c) => c.always); const all = [...this.people.values()], w = g.windows[g.window]; this.focus = null; this.dim.to = 1; this.red.to = g.phase === 'strike' ? 0.32 : 0; this.verdict = null;
    // whatever else happens, the number burning ends up being the number left
    if (g.phase !== 'voteResult' || first) this.candles.forEach((c, i) => { const on = i < g.candles.left; if (on && !c.lit) this.cues.push({ t: this.time + (first ? 0 : 0.5 + i * 0.22), always: true, fn: () => { if (i < (this.g?.candles.left ?? 5)) this.light(c, first); } }); else if (!on && c.lit) this.snuff(c, first); });
    if (this.moonFor !== g.window || first) { const to = g.window; if (first) { this.moonWin = to; this.moonUp.x = 1; } else { this.moonUp.to = 0; this.cues.push({ t: this.time + 1.6, always: true, fn: () => { this.moonWin = to; this.moonUp.to = 1; } }); } this.moonFor = to; if (first) this.moonUp.to = 1; }
    if (g.phase === 'voteResult') {
      const p = w.proposals.at(-1), order = [...all].sort((a, b) => a.order - b.order); this.votes = p.votes; this.shown = new Set(); this.counted = false; order.forEach((q, i) => this.later(first ? 0 : 0.9 + i * 0.10, () => { this.shown.add(q.id); this.onStep?.(); if (this.votes && !first) this.play('seal', { gain: 0.5, pan: Math.sin(q.angleNow) * 0.6 }); })); this.later(first ? 0 : 1.25 + order.length * 0.10, () => { this.counted = true; this.onCount?.(); this.onCount = null; this.onStep?.(); });
      if (!p.approved) { this.later(first ? 0 : 2.4, () => { this.focus = { at: [0, 1.34, 0], zoom: 0.86 }; for (const q of all) q.watch = [0, 1.36, 0]; }); this.later(first ? 0 : 2.6, () => { this.gust(1.0); this.play('gust', { gain: 0.6 }); }); this.later(first ? 0 : 3.15, () => { const c = this.candles.filter((x) => x.lit)[g.candles.left] ?? this.candles.findLast((x) => x.lit); if (c && this.candles.filter((x) => x.lit).length > g.candles.left) { this.snuff(c); this.play('puff', { gain: 0.9 }); } }); this.later(4.7, () => { this.focus = null; for (const q of all) q.watch = null; this.sigh = this.time; }); }
      else this.later(2.4, () => { this.glad = this.time; });
    }
    if (g.phase === 'night') { this.dim.to = 0.42; this.focus = { window: g.window, share: 0.5, zoom: 0.94 }; if (!first) this.play('steps', { gain: 0.35 }); }
    if (g.phase === 'nightResult') this.reveal(g, w, first);
    if (g.phase === 'lantern') { this.dim.to = 0.62; }
    if (g.phase === 'lit') { const l = g.lantern.lights.at(-1); this.dim.to = 0.45; this.focus = { pair: [l.by, l.on], zoom: 0.84 }; }
    if (g.phase === 'strike') { this.dim.to = 0.6; this.focus = { person: g.waiting[0] ?? g.shownThorns?.[0], zoom: 0.84 }; }
    if (g.phase === 'end') { this.dim.to = g.winner === 'vigil' ? 1.15 : 0.55; if (g.reason === 'noCandles') this.candles.forEach((c) => c.lit && this.snuff(c)); }
  }
  // Dawn, or the end of a window.
  reveal(g, w, first) {
    const i = g.window, held = w.result === 'held'; this.dim.to = 0.4; this.focus = { window: i, share: 1, zoom: 0.66 };
    if (first) { if (held) this.wins[i].warmTo = 1; else this.smash(i, true); return this.tell(); }
    for (const q of this.people.values()) q.watch = [...this.wins[i].centre.slice(0, 1), 3.0, this.wins[i].centre[2]];
    if (held) { this.later(1.9, () => { this.wins[i].warmTo = 1; this.wins[i].flash = 1; this.play('held', { gain: 0.8 }); this.glad = this.time + 0.5; }); this.later(2.6, () => this.tell()); }
    else { this.later(1.75, () => { this.smash(i); this.startle = this.time; this.gust(0.75); }); this.later(2.05, () => { this.flock(i, 13); this.play('bats', { gain: 0.8, pan: Math.sin(this.wins[i].a) * 0.5 }); }); this.later(2.6, () => this.tell()); this.later(3.5, () => { this.focus = { window: i, share: 0.40, zoom: 0.98 }; this.dim.to = 0.6; }); this.later(3.3, () => { this.gust(0.6); this.play('gust', { gain: 0.4 }); }); }
    this.later(7.2, () => { this.focus = null; this.dim.to = 0.8; for (const q of this.people.values()) q.watch = null; });
  }
  tell() { const f = this.onTell; f?.(this.key); }
  chosen(id) { const p = this.who(id), lead = this.who(this.g.leader); if (!p) return; if (lead && lead !== p) { lead.pointing = { id, until: this.time + 1.5 }; } p.proud = this.time + 0.5; }

  // ---------------------------------------------------------------- wind, fire and glass
  gust(strength) { this.gusts.push({ t: this.time, k: strength }); }
  light(c, sudden) { if (!c.lit || sudden) { c.lit = true; c.flame.life = sudden ? 1 : 0.05; c.flame.heat = 1; c.flame.lean = c.flame.speed = 0; } }
  snuff(c, sudden) { c.lit = false; c.out = this.time; c.flame.life = 0; if (!sudden) { for (let i = 0; i < 6; i++) this.puffs.push({ p: [...c.tip], v: [rnd(0.25, 0.7), rnd(0.05, 0.25), rnd(-0.1, 0.1)], age: 0, life: rnd(1.6, 2.6), size: 0.03, k: Math.random() * 9, a: 0.9 }); c.smoke = this.time + 4.5; } }
  smash(i, sudden) {
    const [hw, hh, cy] = this.meta.window, q = this.wins[i], rng = seeded(i * 77 + 5), hit = [(rng() - 0.5) * 0.45, cy + (rng() - 0.4) * 0.6], list = this.panes[i], c = document.createElement('canvas'), src = this.glass[i]; c.width = src.width; c.height = src.height; const x2 = c.getContext('2d'); x2.drawImage(src, 0, 0); x2.globalCompositeOperation = 'destination-out'; q.broken = 1;
    const bodies = [], verts = [], index = []; q.grow = sudden ? 1 : 0; q.growing = sudden ? 0 : this.time + 0.9;
    for (const a of list) {
      const poly = []; let cx = 0, cyy = 0; for (let k = 0; k < a.length; k += 2) { const p = [(a[k] / 4096 - 0.5) * 2 * hw, cy - (a[k + 1] / 4096 - 0.5) * 2 * hh]; poly.push(p); cx += p[0]; cyy += p[1]; } cx /= poly.length; cyy /= poly.length;
      const d = Math.hypot(cx - hit[0], (cyy - hit[1]) * 0.62), stay = d > 0.52 + rng() * 0.42; if (stay) continue;
      x2.beginPath(); for (let k = 0; k < a.length; k += 2) x2[k ? 'lineTo' : 'moveTo']((a[k] / 4096) * c.width, (a[k + 1] / 4096) * c.height); x2.closePath(); x2.lineWidth = 3; x2.fill(); x2.stroke();
      if (sudden) continue;
      let area = 0; for (let k = 0; k < poly.length; k++) { const p = poly[k], r = poly[(k + 1) % poly.length]; area += p[0] * r[1] - r[0] * p[1]; } if (area < 0) poly.reverse(); area = Math.abs(area) / 2;
      const seeds = Array.from({ length: Math.min(5, 1 + Math.floor(area / (d < 0.2 ? 0.0022 : 0.007))) }, () => { const k = Math.floor(rng() * poly.length), t = rng() * 0.8; return [mix(cx, poly[k][0], t), mix(cyy, poly[k][1], t)]; }); const bits = seeds.length > 1 ? fracture(poly, seeds) : [poly];
      for (const b of bits) { if (!b || b.length < 3 || bodies.length >= 1000) continue; let mx = 0, my = 0; for (const p of b) { mx += p[0]; my += p[1]; } mx /= b.length; my /= b.length; const id = bodies.length, base = verts.length / 7; let r = 0; for (const p of b) { verts.push(p[0] - mx, p[1] - my, 0, p[0] / hw / 2 + 0.5, 0.5 - (p[1] - cy) / hh / 2, i, id); r = Math.max(r, Math.hypot(p[0] - mx, p[1] - my)); } for (let k = 1; k + 1 < b.length; k++) index.push(base, base + k, base + k + 1);
        const e = Math.hypot(mx - hit[0], my - hit[1]), push = 4.6 * Math.exp(-e * 2.6) + 0.35 * rng(); bodies.push({ p: [mx, my, -0.2], v: [(mx - hit[0]) * push * 1.1 + (rng() - 0.5) * 0.5, (my - hit[1]) * push * 0.8 + rng() * 0.7, push * (0.75 + rng() * 0.5)], q: [0, 0, 0, 1], w: [(rng() - 0.5) * 14, (rng() - 0.5) * 14, (rng() - 0.5) * 9], from: e * 0.05 + (e > 0.35 ? rng() * 0.55 : 0), r }); }
    }
    this.gfx.reglass(i, c); if (sudden) return;
    this.gfx.shards(new Float32Array(verts), new Uint16Array(index)); this.shards = { bodies, m: q.m, a: q.a, t: 0, data: new Float32Array(256 * 8 * 4), pan: Math.sin(q.a) }; this.play('break', { gain: 1, pan: this.shards.pan * 0.6 }); this.play('lost', { gain: 0.7, after: 0.45 });
    for (let k = 0; k < 12; k++) { const l = [hit[0] + rnd(-0.4, 0.4), hit[1] + rnd(-0.7, 0.7), 0]; this.puffs.push({ p: this.toWorld(q, l), v: mul([-Math.sin(q.a), 0.1, Math.cos(q.a)], rnd(0.3, 1.1)), age: 0, life: rnd(1.4, 3), size: 0.05, k: Math.random() * 9, a: 0.10 }); }
  }
  // What was sheltering under the eaves comes in through window i, round over the table and off into the dark of the vault.
  // Everyone it comes near gets a fright, each in their own way. The same bats fly on every screen.
  flock(i, n) {
    const w = this.wins[i], r = dice(`${this.S.code}${this.key}bats${this.flown = (this.flown ?? 0) + 1}`), f = [-Math.sin(w.a), 0, Math.cos(w.a)], l = [f[2], 0, -f[0]], c = w.centre, on = (fw, side, y) => [c[0] + f[0] * fw + l[0] * side, y, c[2] + f[2] * fw + l[2] * side], few = n < 6;
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, spin = r() < 0.5 ? 1 : -1, wide = 0.7 + r() * 1.3, y = 2.2 + r() * 0.75, round = (q, m = 1, up = 0) => [Math.sin(a + spin * q) * wide * m, y + up, -Math.cos(a + spin * q) * wide * m + 0.2], close = !few && k % 4 === 1;
      const path = [on(-1.6, (r() - 0.5) * 0.5, 2.4 + r()), on(0.1, (r() - 0.5) * 0.5, 3.0 + r() * 0.6), on(2.1, (r() - 0.5) * 1.6, 2.5 + r() * 0.8), round(0), round(1.3, 1.1, 0.1), ...(few ? [] : [round(2.7, 1.2, 0.25 * r())]), ...(close ? [[(r() - 0.5) * 0.9, 2.02 + r() * 0.25, 1.9], [(r() - 0.5) * 1.6, 2.5, 4.2], [0, 3.4, 6]] : [[Math.sin(a) * 3, 4.3 + r() * 0.7, -Math.cos(a) * 3], [Math.sin(a) * 4, 5.8, -Math.cos(a) * 4]])];
      let long = 0; for (let q = 1; q < path.length; q++) long += Math.hypot(...sub(path[q], path[q - 1])); this.bats.push({ from: this.time + (few ? r() * 0.8 : k * 0.13 + r() * 0.12), takes: long / (5.0 + r() * 1.2), beat: 8.5 + r() * 2.5, phase: r() * 6, size: 1.05 + r() * 0.4, path });
    }
    for (const p of this.order ?? []) { if (p.arrival) continue; const at = p.world([0, 1.7, 0]); let near = 9, when = 0; for (const b of this.bats) for (let q = 0; q < b.takes; q += 0.12) { const d = Math.hypot(...sub(batPose(b, b.from + q).p, at)); if (d < near) { near = d; when = b.from + q; } } const k = dice(`${this.key}${p.id}${this.flown}`)(); if (!few || near < 1.15) p.fright = { from: few ? when - 0.45 : this.time + 0.15 + k * 0.5, until: few ? when + 0.75 : this.time + 3.3 + k * 1.2, kind: Math.floor(k * 3), side: k * 7 % 1 < 0.5 ? 0 : 1 }; }
  }
  nearestBat(at) { let best = null, near = 1e9; for (const b of this.bats) { if (this.time < b.from || this.time > b.from + b.takes) continue; const p = batPose(b, this.time).p, d = Math.hypot(...sub(p, at)); if (d < near) { near = d; best = p; } } return best; }
  // A broken window lets the night in for the rest of the game: a cold wind that slips through the hole and away along the wall behind
  // the chairs (wind.js). It never comes over the table. There is a draught that never quite stops, now and then a gust, and sometimes
  // another bat or two.
  nightAir(h) {
    const open = this.wins.filter((w) => w.broken); this.bats = this.bats.filter((b) => this.time < b.from + b.takes);
    if (!this.lite) this.air.step(h, open.map((w) => (w.gap ??= { a: w.a, R: this.winBox[3], cy: this.winBox[2] })), clamp(Math.max(this.startle ? 1 - (this.time - this.startle) / 4 : 0, ...this.gusts.map((g) => g.k * 1.1 * ease(2.4, 1, this.time - g.t)), 0)));
    if (!open.length) return 0;
    const T = this.since(); if (this.airFor !== this.key) { this.airFor = this.key; const r = dice(`${this.S.code}${this.key}air`); this.next = { r, at: (this.phase === 'nightResult' ? 11 : 3) + r() * 7 }; while (this.next.at < T) this.next.at += 9 + r() * 8; }
    if (T > this.next.at) { const r = this.next.r; this.next.at += 9 + r() * 8; this.gust(0.30 + 0.12 * open.length); this.play('gust', { gain: 0.2 }); if (r() < 0.45 && !/night|voteResult/.test(this.phase)) { const i = this.wins.indexOf(open[Math.floor(r() * open.length)]); this.flock(i, 1 + Math.floor(r() * 3)); this.play('bats', { gain: 0.2, pan: Math.sin(this.wins[i].a) * 0.5 }); } }
    return open.length * (0.06 * Math.sin(this.time * 0.9 + 2) + 0.05 * Math.sin(this.time * 2.3) + 0.05);
  }
  toWorld(q, l) { const m = q.m; return [m[0] * l[0] + m[8] * l[2] + m[12], l[1], m[2] * l[0] + m[10] * l[2] + m[14]]; }
  // Every piece falls, tumbles, bounces and comes to rest on its own.
  fall(h) {
    const s = this.shards; if (!s) return; s.t += h; const n = 3, dt = h / n; let loud = 0;
    s.bodies.forEach((b, i) => {
      if (s.t < b.from || b.rest) { if (!b.rest) this.pose(s, b, i); return; }
      for (let k = 0; k < n; k++) {
        const sp = Math.hypot(...b.v), drag = 0.35 + sp * 0.10; b.v[1] -= 9.81 * dt; for (let j = 0; j < 3; j++) { b.v[j] -= b.v[j] * drag * dt; b.p[j] += b.v[j] * dt; b.w[j] *= 1 - 0.5 * dt; } const a = Math.hypot(...b.w); if (a > 0.01) { b.q = qm(turn(mul(b.w, 1 / a), a * dt), b.q); }
        const nrm = qr(b.q, [0, 0, 1]), low = b.r * Math.sqrt(Math.max(0, 1 - nrm[1] * nrm[1])) * 0.75 + 0.002; // how far its lowest corner hangs
        if (b.p[2] < 0.03 && b.p[1] < 1.86 && b.p[1] > 1.7 && b.v[1] < 0) { b.v[1] *= -0.2; b.v[2] += 0.5; b.p[1] = 1.86; }
        if (b.p[1] < low) { b.p[1] = low; const hitV = -b.v[1]; if (hitV > 0.7) { loud = Math.max(loud, hitV); b.v[1] = hitV * 0.22; b.v[0] *= 0.62; b.v[2] *= 0.62; b.w = [b.v[2] / b.r * 0.5 + rnd(-4, 4), rnd(-3, 3), -b.v[0] / b.r * 0.5 + rnd(-4, 4)]; } else { b.v[1] = 0; b.v[0] *= 1 - 7 * dt; b.v[2] *= 1 - 7 * dt; const flat = nrm[1] >= 0 ? 1 : -1, ax = cross(nrm, [0, flat, 0]); b.w = add(mul(b.w, 1 - 9 * dt), mul(ax, 60 * dt * 4)); if (Math.abs(nrm[1]) > 0.998 && Math.hypot(b.v[0], b.v[2]) < 0.04) { b.rest = true; b.p[1] = 0.003 + (i % 7) * 0.0006; } } }
      }
      this.pose(s, b, i);
    });
    if (loud && this.time > (this.tinkAt ?? 0)) { this.tinkAt = this.time + rnd(0.03, 0.09); this.play(loud > 3.4 ? 'smash' : 'tink', { gain: clamp(loud * 0.09, 0.04, 0.4), pan: s.pan * 0.7 }); }
  }
  pose(s, b, i) { const o = i * 8, w = this.toWorld(s, b.p), q = qm(turn([0, 1, 0], -s.a), b.q); s.data.set([w[0], w[1], w[2], 1, q[0], q[1], q[2], q[3]], o); }

  // ---------------------------------------------------------------- what people do
  settle(ids) { this.order = ids.map((id) => this.people.get(id)); }
  // Who talks to whom, and with what gestures. Written from the room's code and this moment of the
  // game, so the big screen and every phone play out the same conversation at the same time.
  chatter() {
    const ph = this.phase, all = this.order.filter((p) => !p.leaving && !p.arrival), g = this.g, T = this.since(), late = ph === 'voteResult' ? 5 : ph === 'nightResult' ? 7.6 : 0;
    const more = all.length > 6 ? 1 : 0, lanes = { lobby: 2 + more, propose: 2 + more, lantern: 2, lit: 1, end: 3 + more, strike: 1 + more, voteResult: 2 + more, nightResult: 2 }[ph] ?? 0;
    if (!this.plan || this.plan.n !== all.length) { for (const k of this.talks) k.p.hush(); const r = dice(`${this.S.code}${this.key}${all.length}`); this.talks = []; this.plan = { n: all.length, r, lanes: Array.from({ length: lanes }, (_, i) => ({ free: late + 0.25 + i * 0.8 + r() * 0.8 })) }; }
    this.talks = this.talks.filter((k) => { const on = T < k.until && !k.p.leaving; if (!on && k.p.talk === k) { k.p.talk = null; k.p.hush(); if (k.laugh) for (const q of [k.p, k.to]) q.laughs = this.time + 1.1; } return on; });
    if (all.length < 2) return;
    for (let guard = 0; guard < 40; guard++) {
      const lane = this.plan.lanes.reduce((a, b) => (a && a.free <= b.free ? a : b), null); if (!lane || lane.free > T) break;
      const r = this.plan.r, from = lane.free, main = lane === this.plan.lanes[0], live = this.plan.lanes.filter((l) => l !== lane && l.talk && l.talk.until > from).flatMap((l) => [l.talk.p, l.talk.to]), open = all.filter((p) => !live.includes(p)), one = (list) => list[Math.floor(r() * list.length)];
      if (open.length < 2) { lane.free = from + 0.6; continue; }
      const lead = g && this.who(g.leader), p = main && ph === 'propose' && open.includes(lead) && r() < 0.5 ? lead : one(open), rest = open.filter((q) => q !== p), close = rest.filter((q) => Math.abs(q.order - p.order) <= 2), to = main || !close.length ? one(rest) : one(close), length = 2.2 + r() * 3.6, seed = Math.floor(r() * 1e9), k = { p, to, from, until: from + length, main, loud: main ? 1 : 0.65, seed, laugh: r() < (ph === 'end' ? 0.4 : 0.16) && /lobby|propose|end/.test(ph), acts: [] };
      // People talk with one hand, mostly the right, and keep to one way of doing it: up, held while the point is made, and down to rest. Now and then both.
      const side = r() < 0.78 ? 1 : 0, way = r(), plain = way < 0.62 ? 0 : way < 0.8 ? 1 : 2; for (let t = 0.3 + r() * 0.5, i = 0; t < length - 0.7; i++) { const holds = 0.75 + r() * 0.7, s = r(), a = r(), next = t + holds + 0.7 + r() * 0.9; k.acts.push({ t: from + t, s, side, a, plain, i }); if (next > length - 0.7 || r() < 0.65) k.acts.push({ t: from + Math.min(t + holds, length - 0.1), side, rest: true }); t = next; }
      lane.talk = k; lane.free = k.until + 0.2 + r() * 0.7; if (k.until > T) { this.talks.push(k); if (p.talk) p.hush(); p.talk = k; p.speak(say(seed, length), k.loud); p.saidAt = p.t - (T - from); }
    }
    for (const k of this.talks) while (k.acts.length && k.acts[0].t <= T) {
      const { s, side, a, plain, i, rest } = k.acts.shift(), p = k.p; if (!p.free) continue; p.shrugTo = 0;
      if (rest) { const up = p.beatSide ?? side; p.hand(up, up ? 'table2' : 'table', 5.5); if (p.bothUp) p.hand(1 - up, up ? 'table' : 'table2', 5.5); p.bothUp = false; continue; }
      p.beatSide = side;
      if (s < 0.12 && !p.bothUp) p.beatSide = p.point(k.to.world([0, 1.3, 0.1]));
      else if (s < 0.2) p.hand(side, 'heart', 6);
      else if (plain === 0) p.hand(side, (i + (a < 0.5 ? 1 : 0)) % 2 ? 'beat' : 'beat2', 7.5);
      else if (plain === 1) p.hand(side, 'open', 7);
      else { p.bothUp = true; if (s < 0.45) { p.both('shrug', 'shrug', 7); p.shrugTo = 0.7; } else p.both('open', 'open', 7); }
    }
  }
  // Down with your hands over your head: you look straight ahead, the hands go up, then the head goes down under them; and it stays down until they have let go.
  tuck(p) {
    const F = p.fright, t = this.time, on = F && F.kind < 2 && !p.arrival && p.cowers, off = on ? ease(0.6, 0.2, t - F.until) : 0; p.tucked = on ? ease(0, 0.12, t - F.from) * off : 0; if (!on || F.kind) return;
    const under = ease(0.12, 0.5, t - F.from) * off; p.leanTo = Math.max(p.leanTo, 0.07 + 0.29 * under); p.bow = Math.max(p.bow, 0.34 * under);
  }
  // What this one is up to, given only what everyone can see.
  direct(p) {
    const g = this.g, t = this.time, ph = this.phase, id = p.id, waits = g?.waiting.includes(id), on = p.talk, sipping = p.hands[1].job?.name === 'cup'; p.free = false; p.bow = 0; p.leanTo = 0.07; p.tiltTo = 0; p.gape = 0; p.sleepy = 0; p.rollTo = 0; p.twistTo = 0; p.rise.to = 0; if (!on) p.shrugTo = 0;
    const laughing = p.laughs > t; p.laugh = (p.laugh ?? 0) + ((laughing ? 1 : 0) - (p.laugh ?? 0)) * 0.12; p.mood = laughing ? 'glad' : on ? (on.main ? 'calm' : 'warm') : 'calm';
    const guard = g && ((ph === 'propose' || ph === 'vote' || ph === 'voteResult') ? (g.picks.length ? g.picks : g.windows[g.window].proposals.at(-1)?.party ?? []) : /^night/.test(ph) ? g.windows[g.window].party : []).includes(id);
    // things are always picked up and always put back
    // Nobody holds a sword while there is still something to decide: those chosen take theirs up once the vote has gone through.
    const armed = guard && (/^night/.test(ph) || (ph === 'voteResult' && g.windows[g.window].proposals.at(-1)?.approved && this.sigh > p.phaseAt && t > this.sigh + 0.9 + p.order * 0.09));
    if (armed) p.take('sword'); else p.drop('sword', 1.15);
    const carries = g?.lantern && (ph === 'lit' ? g.lantern.lights.at(-1).by : g.lantern.holder) === id; p.lantern = !!carries; const shines = carries && ph === 'lit'; if (shines) { p.drop('cup', 1.8); if (!p.busy(1)) p.take('lantern'); } else p.drop('lantern', 1.3);
    const strikes = ph === 'strike' && waits; if (strikes) { if (!p.busy(0)) p.take('hammer'); } else p.drop('hammer', 1.4);
    const reads = ph === 'reveal' && waits; if (reads) { p.drop('cup', 1.8); if (!p.busy(1) && this.since() > 0.5 + p.order * 0.12) p.take('card'); } else p.drop('card', 1.25);
    if (sipping && (carries || /vote|night|strike|lantern/.test(ph))) p.drop('cup', 1.8);
    const F = shines ? null : p.fright; /* whoever holds up the lantern stands firm */ if (!F || t < F.from) p.cowers = false; if (F && t > F.until + 1.6) p.fright = null; if (F && t > F.from && t < F.until && !p.arrival) { // bats
      p.mood = 'shock'; p.drop('cup', 2); p.drop('card', 2); const free = (s) => !p.busy(s), a = F.side, b = 1 - a, beat = Math.sin((t - F.from) * 7 + p.seed);
      if (guard) { p.rise.to = /^night/.test(ph) ? 1 : 0; if (free(1)) p.hand(1, 'shield', 11.5); p.leanTo = 0.16; p.bow = 0.12; p.twistTo = 0.12; return; }
      p.cowers = true; if (F.kind === 0) { for (const s of [0, 1]) if (free(s)) p.hand(s, 'cover', 11); p.shrugTo = 0.9; } // down, with both hands over the head: see tuck()
      else if (F.kind === 1) { if (free(a)) p.hand(a, 'shield', 11.5); if (free(b)) p.hand(b, 'cover', 10); p.leanTo = 0.20; p.twistTo = a ? 0.16 : -0.16; p.tiltTo = a ? -0.08 : 0.08; p.gape = 0.45; } // turned away behind an arm
      else { if (free(a)) p.hand(a, beat > 0 ? 'swat' : 'swat2', 11.5); if (free(b)) p.hand(b, 'fist', 10); p.leanTo = -0.05; p.gape = 0.6; p.twistTo = 0.06 * beat; } // batting them off
      return; }
    if (F && t >= F.until && on && !F.over) { F.over = true; for (const k of [0, 1]) if (!p.busy(k)) p.hand(k, k ? 'table2' : 'table', 6); } // whoever is speaking takes their hands down too
    if (F && t >= F.until && !guard && !on && !/^vote/.test(ph)) { p.mood = 'worried'; if (!p.busy(1)) p.hand(1, 'heart', 6); if (!p.busy(0)) p.hand(0, 'table', 6); p.leanTo = 0.04; return; } // getting their breath back
    if (g && p.stun > t) { p.hand(1, 'shield', 12); if (!guard) p.hand(0, 'shield', 12); p.leanTo = -0.06; p.mood = 'shock'; p.gape = 0.5; return; }
    if (ph === 'reveal') { if (reads) { p.hand(0, p.busy(1) ? 'hide' : 'table', 7); p.bow = p.has('card') ? 0.24 : 0; p.mood = 'think'; p.leanTo = 0.1; } else this.idle(p, 'calm'); return; }
    if (ph === 'vote') { p.mood = waits ? 'think' : 'calm'; if (waits) { const k = Math.floor(p.seed) % 3; p.hand(0, k ? 'table' : 'chin', 6); p.hand(1, k ? 'chin' : 'table2', 6); p.leanTo = 0.12; p.rollTo = 0.07 * (k - 1); } else { p.hand(1, 'fist', 8); p.hand(0, 'table', 8); } return; }
    if (ph === 'voteResult') {
      const v = this.votes?.[id], up = this.shown?.has(id), after = this.sigh ?? 0, past = after > p.phaseAt && t > after + p.order * 0.05;
      if (up && this.votes && !past) this.votes_(p, v, t);
      else if (!past && !this.sigh) { p.hand(1, 'fist', 8); p.hand(0, 'table', 8); } else { this.idle(p, 'worried'); } return; }
    if (/^night/.test(ph)) {
      const told = ph === 'nightResult' && (this.glad > p.phaseAt && t > this.glad), broke = ph === 'nightResult' && this.wins[g.window].broken;
      if (guard) { p.rise.to = 1; p.hand(1, 'heart', 6); p.leanTo = 0.05; if (ph === 'night') p.bow = waits ? 0.22 : 0.05; p.mood = told ? 'glad' : broke ? 'sad' : 'worried'; } else { const k = Math.floor(p.seed * 3) % 4; if (told) this.idle(p, 'glad'); else { p.both(['clasp', 'pray', 'table', 'fold'][k], ['clasp', 'pray', 'cheek', 'fold2'][k], 5); p.leanTo = 0.05; p.mood = broke ? 'sad' : 'wary'; } } return; }
    if (ph === 'lantern' || ph === 'lit') {
      const last = g.lantern.lights.at(-1); if (carries) {
        // First, who shall it be? The lantern stands lit in front of you and you think it over. Then you get up with it and hold it out towards them.
        const j = p.hands[1].job, lifts = j?.name === 'lantern' && /lift|hold/.test(j.stage); p.mood = 'think'; if (ph === 'lantern') { p.hand(0, 'cheek', 6); p.hand(1, 'table', 6); p.leanTo = 0.12; return; }
        p.hand(0, lifts ? 'hang' : 'table', 6); if (lifts) { p.rise.to = 1; p.leanTo = 0.10; const q = this.who(last.on); if (q) { const d = p.local(q.world([0, 1.3, 0.1])), whole = Math.atan2(d[0], Math.max(d[2], 0.05)), a = clamp(whole, -0.95, 0.12), to = [-0.17 + 0.41 * Math.sin(a), 1.24 - RING, 0.07 + 0.41 * Math.cos(a)], room = Math.max(0.2, (SEAT - to[2]) * Math.tan(p.reach / 2) - 0.12); to[0] = clamp(to[0], -room, room); p.twistTo = clamp(whole * 0.2, -0.16, 0.16); /* past the middle it is the body that turns, not the wrist */ j.at ??= { p: [...j.T.hold.p], q: [0, 0, 0, 1] }; j.at.p = j.at.p.map((v, i) => v + (to[i] - v) * 0.045); } } return; }
      if (ph === 'lit' && id === last.on) { p.hand(1, 'mouth', 7); p.hand(0, 'table', 7); p.leanTo = -0.02; p.mood = 'worried'; return; } }
    if (ph === 'strike') { if (strikes) { p.hand(1, 'table', 7); p.leanTo = 0.15; p.mood = 'stern'; return; } if (g.shownThorns?.includes(id)) { p.leanTo = 0.15; p.bow = 0.08; p.mood = 'stern'; if (on) p.free = true; else p.both('clasp', 'clasp', 5); return; } p.free = true; if (!on) this.idle(p, 'worried'); p.mood = 'worried'; return; }
    if (ph === 'end') { const won = (g.winner === 'vigil') === !['thorn', 'breaker', 'forger', 'shroud', 'splinter'].includes(g.roles?.[id]); if (won) { if (!p.busy(1) && this.since() > 0.3 + p.order * 0.07) p.take('cup', 'toast'); p.hand(0, (Math.floor(p.seed) % 2) ? 'open' : 'table', 5); p.mood = 'glad'; p.leanTo = 0.02; if (Math.sin(t * 0.7 + p.seed) > 0.6) p.laughs = t + 0.2; return; } p.drop('cup', 1.5); p.both('table', 'brow', 4); p.bow = 0.26; p.leanTo = 0.15; p.mood = 'sad'; return; }
    if (p.pointing && t < p.pointing.until) { p.drop('cup', 1.8); const q = this.who(p.pointing.id); if (q) { const side = p.point(q.world([0, 1.25, 0.1])); p.hand(1 - side, 'table', 7); } p.leanTo = 0.12; p.mood = 'warm'; return; }
    if (p.pointing) { p.pointing = null; p.both('table', 'table', 5); } // and the hand goes down again
    if (guard) { if (!on) { p.hand(1, t < p.proud + 1.6 ? 'heart' : 'table', 7); p.mood = t < p.proud + 2 ? 'warm' : 'calm'; } else { p.free = true; p.beatSide = 1; } return; }
    p.free = true; if (!on) this.idle(p, ph === 'lobby' ? 'warm' : 'calm'); else p.leanTo = 0.12;
    if (ph === 'propose' && id === g.leader) p.leanTo = 0.15;
  }
  // Showing how you voted. Everyone has their own way of doing it, and it is the same on every screen. The hand comes up from the
  // elbow and stops; the head says the same thing, two or three times, less each time; and the body goes a little with it.
  votes_(p, yes, t) {
    const w = (p.way ??= {}); if (w.key !== this.key) { const r = dice(`${this.S.code}${this.key}${p.id}vote`); Object.assign(w, { key: this.key, at: t + r() * 0.35, k: r(), beat: 0.9 + r() * 0.25, big: 0.8 + r() * 0.4 }); }
    const s = t - w.at, bulky = p.cast === 3 || p.cast === 6; p.hand(0, w.k > 0.5 ? 'table' : 'table2', 6); p.mood = yes ? 'warm' : 'stern'; p.nodX = p.nodY = 0; if (s < 0) { p.hand(1, 'fist', 8); return; }
    const said = (hz, from, last) => { const q = s - from; return q < 0 || q > last ? 0 : Math.sin(2 * Math.PI * hz * w.beat * q) * ease(0, 0.18, q) * ease(last, last * 0.45, q); };
    if (yes) { p.hand(1, w.k < 0.45 ? 'aye' : w.k < 0.8 ? 'aye2' : 'aye3', 6.4); p.leanTo = 0.10; p.tiltTo = 0.02; p.nodX = 0.05 * ease(0.2, 0.6, s) * ease(1.9, 1.2, s) + 0.085 * w.big * said(1.5, 0.35, 1.45); return; }
    p.leanTo = -0.01; p.nodY = 0.17 * w.big * said(1.35, 0.3, 2.1);
    if (w.k < 0.4) { const push = -0.05 * Math.max(0, said(1.15, 0.6, 2.2)); p.hand(1, { ...HANDS.nay, p: add(HANDS.nay.p, [0, push, 0.2 * push]) }, 9); }
    else if (w.k < 0.75 || bulky) { const x = s < 2.3 ? 0.075 * said(1.15, 0.55, 1.9) : 0; if (s < 2.6) p.hand(1, { ...HANDS.wave, p: add(HANDS.wave.p, [x, 0.012 * Math.abs(x) / 0.075, 0]), f: [-0.26 - x * 3.2, 0.12, 1] }, 8.5); else p.hand(1, 'table2', 5); }
    else { p.hand(0, 'fold', 5.5); p.hand(1, 'fold2', 5.5); p.leanTo = -0.03; }
  }
  // Hands find something to do, though not often: people at a table mostly leave them where they are. Each person has a list of their own,
  // the same on every screen.
  idle(p, mood) {
    p.free = true; if (mood && !p.talk && !(p.laughs > this.time)) p.mood = mood; const T = this.since(), late = this.phase === 'voteResult' ? 5 : 0; if (!p.plan) { const r = dice(`${this.S.code}${this.key}${p.id}`); p.plan = { r, at: late + r() * 1.6, n: 0 }; }
    if (T < p.plan.at) return; const r = p.plan.r; let act = null, n = 0; for (let i = 0; i < 400 && p.plan.at <= T; i++) { act = [r(), r(), r()]; n = p.plan.n++; p.plan.at += n && act[0] < 0.26 ? 7 : 6 + act[2] * 8; }
    if (n && act[0] < 0.26 && !/vote|night|strike/.test(this.phase) && !p.talk && !p.lantern) { if (p.take('cup', 'drink')) { p.hand(0, 'table', 5); p.hand(1, 'table', 5); return; } }
    const calm = [['table', 'table2'], ['table2', 'table'], ['clasp', 'clasp'], ['table', 'table2']], [a, b] = n ? [...calm, ...calm, ['table2', 'chin'], ['cheek', 'table'], ['fold', 'fold2']][Math.floor(act[1] * 11)] : calm[Math.floor(act[1] * 4)]; p.both(a, b, 4 + act[2] * 1.5);
  }
  gaze(p) {
    const comer = this.order.find((q) => q.arrival && q !== p && q.fade > 0.3); // heads turn when somebody new walks in
    if (p.arrival) { const A = p.arrival, m = A.stage; p.nodY = p.nodX = 0; p.at = p.busy(1) ? p.world(p.held.cup.p) : m === 'in' ? p.world([0, 1.2, 2.4]) : m === 'settle' && p.busy(0) ? p.world([0, 1, 0.7]) : (this.time * 0.6 + p.seed) % 2 < 1 ? [0, 1.36, 0] : this.order[0]?.eyeAt && this.order[0] !== p ? this.order[0].world(this.order[0].eyeAt) : [0, 1.36, 0]; return; }
    if (comer && !p.watch && !p.hands.some((x) => x.job) && Math.sin(this.time * 0.9 + p.seed * 2.3) > -0.45) { p.at = comer.eyeAt ? comer.world(comer.eyeAt) : [comer.place[0], 1.6, comer.place[2]]; p.nodY = 0; p.nodX = 0; return; }
    const t = this.time; if (p.fright && t > p.fright.from && t < p.fright.until) { const b = p.fright.kind ? this.nearestBat(p.world([0, 1.5, 0])) : null; p.at = b ?? p.world([0, 0.9, 0.8]); p.nodY = p.nodX = 0; return; } if (p.watch) { p.at = p.watch; return; } if (p.hands[1].job?.name === 'card') { p.at = p.world(p.held.card.p); return; }
    const on = p.talk; p.eyes ??= { r: dice(`${this.S.code}${this.key}${p.id}eyes`), at: 0 }; const T = this.since(), due = T > p.eyes.at, r = p.eyes.r, one = () => this.order[Math.floor(r() * this.order.length)]; let s = 0, n1 = 0, who = null; for (let i = 0; i < 400 && T > p.eyes.at; i++) { p.eyes.at += on ? 0.8 + r() * 1.4 : 1.1 + r() * 3.4; s = r(); n1 = r(); who = one(); }
    if (on) { if (due || p.eyeFor !== on) { p.eyeOn = s < 0.72 ? on.to : who; p.eyeFor = on; } }
    else if (due) {
      p.eyeFor = null; const main = this.talks.find((k) => k.to === p) ?? this.talks.find((k) => k.main) ?? this.talks[0], g = this.g, ph = this.phase;
      const star = ph === 'propose' ? this.who(g.leader) : ph === 'strike' ? this.who(g.waiting[0]) : ph === 'lantern' ? this.who(g.lantern.holder) : ph === 'lit' ? this.who(s < 0.5 ? g.lantern.lights.at(-1).on : g.lantern.lights.at(-1).by) : null;
      p.eyeOn = main && s < 0.68 ? main.p : star && s < 0.85 ? star : s < 0.93 ? who : null; if (p.eyeOn === p) p.eyeOn = null; if (main && n1 < 0.35) p.nodAt = t; }
    if (/^night$/.test(this.phase)) { p.at = this.g.waiting.includes(p.id) ? p.world([0, 1.0, 0.9]) : p.order % 3 ? [this.wins[this.g.window].centre[0], 2.6, this.wins[this.g.window].centre[2]] : [0, 1.35, 0]; return; }
    // you look at what your hand is going for, then back to the company, or at whoever you are pointing at or shining the lantern on
    const j = p.hands.find((x) => x.job && /reach|close|lower/.test(x.job.stage) && x.job.name !== 'sword')?.job; if (j) { p.at = p.world(p.held[j.name].p); return; }
    const mark = this.phase === 'lit' && p.hands[1].job?.name === 'lantern' ? this.who(this.g.lantern.lights.at(-1).on) : p.pointing && t < p.pointing.until ? this.who(p.pointing.id) : null; if (mark?.eyeAt && mark !== p) { p.at = mark.world(mark.eyeAt); p.nodY = p.nodX = 0; return; }
    p.at = p.eyeOn?.eyeAt ? p.eyeOn.world(p.eyeOn.eyeAt) : (p.order + Math.floor(t / 7)) % 4 ? [0, 1.36, 0] : p.world([0, 1.0, 0.8]);
    if (this.phase !== 'voteResult') { p.nodY = 0; p.nodX = p.nodAt && t - p.nodAt < 0.95 ? 0.07 * Math.sin((t - p.nodAt) * 11) * ease(0.95, 0.4, t - p.nodAt) : 0; }
  }

  // ---------------------------------------------------------------- one moment
  tick(h) {
    this.gone = Math.min(0.1, (this.drawn ? 0 : this.gone ?? 0) + h); this.drawn = false; this.time += h; const t = this.time; for (const c of this.cues.filter((x) => x.t <= t)) { this.cues.splice(this.cues.indexOf(c), 1); if (c.always || c.key === this.key) c.fn(); }
    if (this.key !== this.lastKey) { this.lastKey = this.key; for (const p of this.people.values()) { p.phaseAt = this.phase0; p.nodY = p.nodX = 0; p.eyes = null; } this.sigh = this.glad = this.startle = null; }
    // a draught through old stone, and now and then something stronger
    let wind = 0.10 * Math.sin(t * 0.6) + 0.07 * Math.sin(t * 1.7 + 1) + this.nightAir(h); this.gusts = this.gusts.filter((g) => t - g.t < 2.4); for (const g of this.gusts) { const s = t - g.t; wind += g.k * ease(0, 0.35, s) * ease(2.3, 0.7, s) * (1 + 0.25 * Math.sin(s * 23)); } this.wind = wind;
    for (const c of this.candles) { c.flame.tick(h, clamp(wind + 0.04 * Math.sin(t * 3 + c.tip[0] * 9), -1.25, 1.25)); if (!c.lit && c.smoke > t && Math.random() < h * 26) this.puffs.push({ p: [...c.tip], v: [wind * 0.35 + rnd(-0.02, 0.02), rnd(0.16, 0.26), rnd(-0.02, 0.02)], age: 0, life: rnd(2.2, 3.4), size: 0.016, k: Math.random() * 9, a: 0.75 * clamp((c.smoke - t) / 3) }); }
    for (const f of this.torchFlames) f.tick(h, clamp(wind * 0.7, -1, 1));
    if (this.startle && !this.startled) { this.startled = true; for (const p of this.people.values()) p.stun = t + 0.75 + ((p.order * 0.37) % 1) * 0.55; } if (!this.startle) this.startled = false;
    this.keepStep(); this.chatter(); this.crowd(this.order.filter((p) => this.people.has(p.id)), h, t, this.g ? 1.25 : 1); for (const p of [...this.people.values()]) {
      if (p.leaving) { p.fade -= h * 1.6; if (p.fade <= 0) { this.people.delete(p.id); continue; } p.arrival?.step(h); } else if (!p.arrival) p.fade = Math.min(1, p.fade + h * 1.1);
      if (p.waits) continue; if (p.arrival) { if (p.arrival.done) { p.arrival = null; p.nodAt = t; p.plan = null; } else p.arrival.direct(); } if (!p.arrival) this.direct(p); this.tuck(p); this.gaze(p); p.update(h); }
    this.own.at = [0, 1.3, -1]; this.own.update(h);
    this.wins.forEach((w, i) => { w.warm += ((w.warmTo ?? 0) - w.warm) * (1 - Math.exp(-h * 2.4)); w.flash *= Math.exp(-h * 1.1); if (w.growing && t > w.growing) { w.grow = Math.min(1, w.grow + h / 4.2); if (w.grow >= 1) w.growing = 0; } this.briars[i].grow = w.grow; });
    this.fall(h);
    for (const p of this.puffs) { p.age += h; const s = p.p, n = (a, b) => Math.sin(s[0] * 7 + a + p.k) * Math.cos(s[1] * 6 - b + p.k * 2); p.v[0] += (wind * 0.4 + n(t * 1.3, t) * 0.22 - p.v[0]) * h * 2.2; p.v[1] += ((p.a > 0.2 ? 0.20 : 0.02) + n(t, t * 1.2) * 0.07 - p.v[1]) * h * 2; p.v[2] += (n(t * 0.9 + 4, t * 0.7) * 0.18 - p.v[2]) * h * 2; for (let i = 0; i < 3; i++) s[i] += p.v[i] * h; p.size += h * (p.a > 0.2 ? 0.035 : 0.16); } this.puffs = this.puffs.filter((p) => p.age < p.life).slice(-230);
    for (const k of ['dim', 'red', 'moonUp']) this[k].step(h); this.watchFrom(h);
  }
  // Where your head turns.
  watchFrom(h) {
    const v = this.see, asp = this.w / this.h, f = this.focus, tall = asp < 1.05, lobby = this.phase === 'lobby', t = this.time; let look = [0, 1.36, -1.6], zoom = 1, share = 1; let eye = [0, 1.72, 2.5];
    if (lobby) { eye = [0.35 * Math.sin(t * 0.05), 1.86, 2.75]; look = [1.1 * Math.sin(t * 0.071), 1.62, -3]; zoom = 1.12; const comers = [...this.people.values()].filter((p) => p.arrival && p.fade > 0.1 && !/sit|settle/.test(p.arrival.stage)); if (comers.length) look[0] = clamp(comers.reduce((x, p) => x + p.place[0], 0) / comers.length * 0.75, -2.4, 2.4) * clamp(this.w / this.h / 1.35, 0.4, 1); }
    if (f?.at) { look = f.at; zoom = f.zoom; eye = [0, 1.68, 2.34]; }
    if (f?.window != null) { const c = this.wins[f.window].centre; share = f.share; look = [mix(0, c[0], tall ? Math.max(share, 0.7) : share * 0.74), mix(1.5, 2.72, share), mix(-1.6, c[2], share)]; zoom = f.zoom; }
    if (f?.pair) { const [a, b] = f.pair.map((id) => this.who(id)); if (a && b) { look = [(a.place[0] + b.place[0]) * 0.36, 1.50, (a.place[2] + b.place[2]) * 0.36 - 0.6]; zoom = f.zoom; } }
    if (f?.person) { const a = this.who(f.person); if (a) { look = [a.place[0] * 0.55, 1.42, a.place[2] * 0.7 - 0.4]; zoom = f.zoom; } }
    if (!f && (!lobby || this.lite)) { const main = this.talks.find((k) => k.main)?.p ?? (this.phase === 'propose' ? this.who(this.g.leader) : null); if (main && this.lite) look[2] = main.place[2] * 0.8; if (main) look[0] = main.place[0] * (tall ? 0.8 : 0.16); }
    if (this.lite && tall) { eye = [eye[0] * 0.6, 1.76, 1.95]; zoom *= 0.70; if (f?.window == null) look[1] = 1.34; } // on a phone, leaning in past the supper: faces, not furniture
    const d = sub(look, eye); v.yaw.to = Math.atan2(d[0], -d[2]); v.pitch.to = Math.atan2(d[1], Math.hypot(d[0], d[2])); v.zoom.to = zoom; v.x.to = eye[0]; v.y.to = eye[1]; v.z.to = eye[2]; const s = this.shift ?? [0, 0]; v.sx.to = s[0]; v.sy.to = s[1];
    if (!this.framed) { this.framed = true; for (const m of Object.values(v)) { m.x = m.to; m.v = 0; } } for (const m of Object.values(v)) m.step(h);
  }
  camera() {
    const v = this.see, t = this.time, asp = this.w / this.h, eye = [v.x.x + 0.006 * Math.sin(t * 0.8), v.y.x + 0.005 * Math.sin(t * 1.45), v.z.x], y = v.yaw.x + 0.004 * Math.sin(t * 0.51), p = v.pitch.x + 0.003 * Math.sin(t * 0.67), d = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
    const wide = Math.min((72 * Math.PI) / 180, Math.max((48 * Math.PI) / 180, 2 * Math.atan(Math.tan((43.5 * Math.PI) / 180) / asp))), fov = 2 * Math.atan(Math.tan(wide / 2) * v.zoom.x), L = mat.look(eye, add(eye, d)), near = 0.08, far = 24, P = mat.persp(fov, asp, near, far); P[8] = v.sx.x; P[9] = v.sy.x;
    const ty = Math.tan(fov / 2); return { eye, x: L.x, y: L.y, z: L.z, vp: mat.mul(P, L.m), near, far, tx: ty * asp, ty, sx: v.sx.x, sy: v.sy.x };
  }
  scene() {
    this.drawn = true;
    const t = this.time, cam = this.camera(), dim = this.dim.x, items = [], casters = [...this.casters0], flames = [], s = this.frameData ??= { torches: new Float32Array(TORCHES * 4), candle: new Float32Array(4), flamePos: new Float32Array(20), winC: new Float32Array(15), lantern: new Float32Array(4), lanternC: new Float32Array([1, 0.72, 0.38]), moonD: new Float32Array(3), moonC: new Float32Array(3), sky: new Float32Array(3), ambU: new Float32Array(3), ambD: new Float32Array(3), tint: new Float32Array([1, 1, 1]) };
    // ---- fire
    let sum = 0, cx = 0, cy = 0, cz = 0; this.candles.forEach((c, i) => { const f = c.flame, life = c.lit ? f.life : 0, w = life * f.flicker; sum += w; const lean = f.lean * 0.012; cx += (c.tip[0] + lean) * w; cy += c.tip[1] * w; cz += c.tip[2] * w; s.flamePos.set([c.tip[0] + lean, c.tip[1] + 0.03, c.tip[2], w], i * 4); if (life > 0.02) flames.push({ at: [c.tip[0], c.tip[1] - 0.004, c.tip[2], 0.034], f: [f.lean, life, f.flicker, t + i * 3] }); else if (f.heat > 0.05 && c.out) flames.push({ at: [c.tip[0], c.tip[1] - 0.003, c.tip[2], 0.006], f: [0, f.heat * 0.35, 0.6, t] }); });
    const power = sum * 0.70 * mix(1, dim, 0.45); s.candle.set(sum > 0.01 ? [cx / sum, cy / sum + 0.05, cz / sum, power] : [0, 1.4, 0, 0.0001]);
    this.torchAt.forEach((p, i) => { const f = this.torchFlames[i], q = 1 + (f.flicker - 1) * 2.4; s.torches.set([p[0], p[1] + 0.16, p[2], 1.25 * q * mix(0.10, 1, dim)], i * 4); flames.push({ at: [p[0], p[1] + 0.015, p[2], 0.135], f: [f.lean * 0.7 + 0.12 * Math.sin(t * 2 + i), mix(0.6, 1, dim), 1 + (f.flicker - 1) * 2, t * 0.7 + i * 5], big: true }); });
    // ---- moon and sky
    const mw = this.wins[this.moonWin], to = [mw.centre[0] * 0.70, 0.1, mw.centre[2] * 0.70], D = unit(sub(mw.centre, to)), up = this.moonUp.x; s.moonD.set(D); s.moonWin = up > 0.01 ? this.moonWin : -1; const mk = (mw.broken ? 1.0 : 2.7) * up * mix(1.35, 1, dim); s.moonC.set([0.62 * mk, 0.80 * mk, 1.12 * mk]); s.sky.set([0.085, 0.115, 0.19]); const am = mix(0.55, 1, dim); s.ambU.set([0.0135 * am, 0.0125 * am, 0.0155 * am]); s.ambD.set([0.0085 * am, 0.0055 * am, 0.0045 * am]);
    s.moonM = above(D, [0, 0.9, 0], 3.6, 4.5, s.moonM); s.sunM ??= above(SUN, [-0.5, 1.3, -1.9], 4.3, 6);
    this.wins.forEach((w, i) => { const now = i === this.moonWin ? up : 0, night = 0.75 + now * 1.6 * mix(1.35, 1, dim); this.windows[i].state.set([night * (1 - w.warm * 0.4), w.warm * 1.9, w.flash * 1.7, 0]); const tint = [[1, 0.55, 0.5], [0.6, 0.75, 1], [0.8, 0.9, 0.75], [0.9, 0.7, 0.5], [0.8, 0.6, 0.95]][i], k = (0.07 + now * 0.30) * (w.broken ? 1.6 : 1); s.winC.set([0, 1, 2].map((c) => (w.broken ? 0.9 : tint[c]) * [0.5, 0.7, 1][c] * k * (1 - w.warm * 0.4) + BEHIND[i][c] * (w.warm * 2.3 + w.flash * 2.2)), i * 3); });
    this.wins.forEach((w, i) => { this.rays[i * 4 + 3] = w.broken ? 0 : w.warm * mix(0.62, 1, dim) * (1 + 0.05 * Math.sin(t * 0.37 + i * 2)) + w.flash * 1.2; }); s.rays = this.rays; s.sunny = false; let day = 0; for (let i = 3; i < 20; i += 4) { day += this.rays[i]; if (this.rays[i] > 0.01) s.sunny = true; } [0.0050, 0.0040, 0.0028].forEach((x, i) => { s.ambU[i] += x * day * 0.7; s.ambD[i] += x * day; }); // what the floor and the walls throw back
    // ---- people, their chairs and what they hold
    s.lantern.fill(0); const parts = (p, c, list) => { for (const mesh of list) { const it = { mesh, m: p.m, row: p.row, pal: c.pal, fade: p.fade, look: p.look, iris: c.iris, head: c.shape, brow: c.brow, fit: c.fit, face: p.face, pattern: c.pattern ?? undefined, at: p.place, glow: p.glow }; if (mesh.startsWith('sleeve')) it.keep = p.keep(mesh.endsWith('R') ? 1 : 0); items.push(it); if (p.fade > 0.5 && !/^(glove|collar)/.test(mesh)) casters.push(it); } }; // what lies close on something else adds nothing to its shadow
    for (const p of this.people.values()) {
      if (p.fade < 0.02) continue;
      if (p.lantern || p.lanternFade > 0) { // the lantern swings from the hand that carries it
        const o = p.held.lantern, j = p.hands[1].job, swings = j?.name === 'lantern' && o.out, sw = p.swing ??= [new Muscle(0, 5.2, 0.13), new Muscle(0, 5.2, 0.13), null], hook = p.world(add(o.p, [0, RING, 0])); let dn = [0, 1, 0]; if (swings) { sw[2] ??= hook; const v = sub(hook, sw[2]); sw[2] = hook; sw[0].v += v[0] * 7; sw[1].v += v[2] * 7; sw[0].step(this.gone ?? 1 / 60); sw[1].step(this.gone ?? 1 / 60); dn = unit([-sw[0].x * 0.5, 1, -sw[1].x * 0.5]); } else sw[2] = null;
        p.hangs = [sub(hook, mul(dn, RING)), dn];
      }
      const c = p.c, sl = `sleeve${c.sleeve}`, holds = p.has('sword'); p.glow = (p.glow ?? 0) + ((holds ? 0.012 : 0) - (p.glow ?? 0)) * 0.05; parts(p, c, [c.body, c.head, sl, `${sl}R`, 'hand', 'handR', ...c.wear]);
      // the chair goes back as its owner stands
      const away = p.chairAt ? 0 : 0.3 * ease(0.02, 0.75, p.rise.x), cm = p.chairAt ?? (away > 0.001 ? p.m.slice() : p.m); if (away > 0.001) { cm[12] -= p.f[0] * away; cm[14] -= p.f[2] * away; } const ch = { mesh: 'chair', m: cm, pal: PLAIN, fade: p.fade, at: p.place }; items.push(ch); if (p.fade > 0.5) casters.push(ch);
      const show = (mesh, m, more = {}) => { const it = { mesh, m, pal: PLAIN, fade: p.fade, at: p.place, ...more }; if (it.fade < 0.02) return; items.push(it); if (it.fade > 0.5) casters.push(it); };
      const cup = p.held.cup, axis = qr(cup.q, [0, 1, 0]), slope = clamp(axis[1], 0.5, 1), run = unit([axis[0] + 1e-5, 0, axis[2]]), deep = 0.098 + 0.044 * p.wine; const cj = p.hands[1].job; show('goblet', posed(p, cj?.name === 'cup' && cj.roll ? { p: cup.p, q: qm(cup.q, turn([0, 1, 0], THINGS.cup.spin(cj.roll))) } : cup), { pal: c.pal, fade: p.fade * (p.cupFade ?? 1) }); // it turns with the hand that holds it
      { const o = add(cup.p, add(mul(axis, deep), [0, 0, 0])), a = p.dir(run), b = cross(a, [0, 1, 0]), k = 0.86 + 0.14 * p.wine; const m = at(p.world(o), mul(a, k / slope), [0, 1, 0], mul(b, k)); show('wine', m, { fade: p.fade * (p.cupFade ?? 1) }); }
      show('sword', posed(p, p.held.sword));
      const fade = (k, on) => (p[`${k}Fade`] = clamp((p[`${k}Fade`] ?? 0) + (on ? 0.03 : -0.03)));
      const lit = fade('lantern', p.lantern); if (lit > 0) {
        const o = p.held.lantern, [base, dn] = p.hangs, sw = p.swing; const lx = unit(cross(dn, [0, 0, 1])); show('lantern', at(base, lx, dn, cross(lx, dn), LAMP), { fade: Math.min(p.fade, lit) }); const L = add(base, mul(dn, 0.115 * LAMP)), fl = (1 + 0.06 * Math.sin(t * 13) + 0.04 * Math.sin(t * 29)) * lit, strong = o.out ? 0.56 : this.phase === 'lantern' ? 0.36 : 0.2; p.lampNow = (p.lampNow ?? 0.2) + (strong - (p.lampNow ?? 0.2)) * 0.06; s.lantern.set([L[0], L[1], L[2], p.lampNow * fl]); flames.push({ at: [L[0], L[1] - 0.018 * LAMP, L[2], 0.026 * LAMP], f: [sw[0].x * -0.4, lit, fl, t] }); }
      const ham = fade('hammer', (this.phase === 'strike' && this.g?.waiting.includes(p.id)) || p.hands[0].job?.name === 'hammer'); if (ham > 0) show('hammer', posed(p, p.held.hammer), { fade: Math.min(p.fade, ham) });
      const card = fade('card', this.phase === 'reveal' && (this.g?.waiting.includes(p.id) || p.hands[1].job?.name === 'card')); if (card > 0) show('card', posed(p, p.held.card), { fade: Math.min(p.fade, card) });
    }
    for (const b of this.bats) if (t > b.from) for (const [mesh, x, y, z, p] of batParts(b, t)) { const it = { mesh, m: at(p, x, y, z, b.size), pal: BAT, glow: 0.02 }; items.push(it); if (Math.hypot(p[0], p[2]) < 3.4) casters.push(it); }
    if (!this.lite) { const n = casters.length; parts(this.own, { pal: this.ownPal }, ['sleeve1', 'sleeve1R', 'hand', 'handR', 'glove', 'gloveR']); casters.length = n; } // yours cast no shadow: nobody else can see you
    for (const b of this.banners) { b.wave[1] = t; b.wave[3] = clamp(this.wind, -1, 1); }
    if (this.lite) { s.still = this.still; s.who ??= new Float32Array(44); s.who.fill(0); let k = 0; for (const p of this.people.values()) if (k < 11 && p.crown) { const w = p.world(p.crown); s.who.set([p.place[0], w[1] - 0.02, p.place[2], p.fade], k++ * 4); } } else items.push(...this.still); items.push(...this.banners); for (let i = 0; i < 5; i++) if (this.wins[i].grow > 0) items.push(this.briars[i]);
    if (this.lite) return Object.assign(s, { cam, items, flames, windows: this.windows, winA: this.winA, winBox: this.winBox, time: t % 1000, shards: this.shards?.data ?? null, puffs: this.puffs, exposure: 2.25 * (this.gain ?? 1), red: clamp(this.red.x) });
    // ---- smoke and dust
    const d = this.puffData; let n = 0; const order = this.puffs.map((p) => ({ p, k: dot(sub(p.p, cam.eye), cam.z) })).sort((a, b) => a.k - b.k); for (const { p } of order) { const k = p.age / p.life; d.set([p.p[0], p.p[1], p.p[2], p.size, p.a * Math.min(1, p.age * 9) * (1 - k) ** 2, p.k + t * 0.1, 0, p.k], n++ * 8); }
    for (const p of this.dustP) { const w = [p.p[0] + 0.25 * Math.sin(t * 0.13 + p.k), p.p[1] + 0.2 * Math.sin(t * 0.09 + p.k * 2), p.p[2] + 0.25 * Math.cos(t * 0.11 + p.k)]; d.set([...w, 0.0045, 1.6 * (0.5 + 0.5 * Math.sin(t * 0.7 + p.k * 5)), 0, 1, 0], n++ * 8); }
    return Object.assign(s, { cam, items, casters, stands: this.stands, flames, windows: this.windows, winA: this.winA, winBox: this.winBox, tex: this.tex, time: t % 1000, shards: this.shards?.data ?? null, puffs: { data: d, count: n }, wind: this.air.draw(), dust: 0.06, exposure: 2.25 * (this.gain ?? 1), bloom: 0.045, red: clamp(this.red.x) });
  }
  // Names float above heads; the page draws them, this says where.
  label() {
    if (!this.onPlace || !this.cam) return; const c = this.cam, out = [];
    for (const p of this.people.values()) { if (!p.crown) continue; const w = p.world(p.crown), q = [w[0], Math.max(w[1], 1.52 + 0.24 * p.rise.x) + 0.10, w[2]], m = c.vp, W = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15], x = (m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12]) / W, y = (m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13]) / W; out.push({ id: p.id, order: p.order, x: (x * 0.5 + 0.5) * this.w, y: (0.5 - y * 0.5) * this.h, near: W, on: W > 0.3 && p.fade > 0.5 && !p.leaving }); }
    this.wins.forEach((w, i) => { const R = this.meta.R - 0.1, q = [Math.sin(w.a) * R, 4.42, -Math.cos(w.a) * R], m = c.vp, W = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15]; out.push({ id: `w${i}`, x: ((m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12]) / W * 0.5 + 0.5) * this.w, y: (0.5 - (m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13]) / W * 0.5) * this.h, near: W, on: W > 0.3 }); });
    this.onPlace(out);
  }
  render() { const s = this.scene(); this.cam = s.cam; this.gfx.draw(s); if (!this.warmed) { this.warmed = true; this.gfx.warm?.(s); } this.label(); }

  start() {
    if (this.going || this.stopped) return; this.going = true; let last = 0; const loop = (now) => {
      if (this.stopped) return; this.raf = requestAnimationFrame(loop); if (document.hidden || !this.ready || !this.w || this.paused) { last = 0; return; } if (this.lite && last && now - last < 38) return; const h = last ? Math.min(0.5, (now - last) / 1000) : 1 / 60; if (last) this.keepUp(now - last); last = now;
      try { for (let left = h; left > 1e-4; left -= 0.034) this.tick(Math.min(left, 0.034)); if (this.blind) return; /* something else fills the screen just now */ this.render(); if (this.onFirst) { this.onFirst(); this.onFirst = null; } } catch (e) { this.fail(e); }
    }; this.raf = requestAnimationFrame(loop);
  }
  // If this device can't keep up, draw a little smaller rather than stutter. It goes by the usual picture, not by the odd hiccup; and if smaller pictures
  // come no faster, as when a tablet saves its battery by showing thirty a second, it goes back to the full size and leaves it there.
  keepUp(ms) {
    const p = this.pace; if (ms > 400) return; if (this.lite) { p.slow = (p.slow ?? 0) * 0.98 + (ms > 130 ? 1 : 0); if (p.slow > 30) this.fail(new Error('too slow for 3D')); return; }
    (p.list ??= []).push(ms); if (p.list.length < 40) return; const usual = p.list.sort((a, b) => a - b)[20]; p.list = []; if (!p.begun) { p.begun = true; return; }
    const g = this.gfx; if (usual <= Math.max(21.5, (p.clock ?? 0) * 1.25)) { p.late = 0; p.last = null; return; }
    p.late = (p.late ?? 0) + 1; if (p.late < 2 && usual < 34) return; p.late = 0; p.full ??= g.scale;
    if (p.last && usual > p.last * 0.93 && (p.vain = (p.vain ?? 0) + 1) >= 2 && usual < 85) { p.clock = usual; p.last = null; p.vain = 0; g.scale = p.full; if (usual > 36) g.dot = Math.max(g.dot, 3); /* it isn't the size, so lighter shapes instead */ this.resize(); return; }
    if (g.scale > 0.45) { p.last = usual; g.scale = Math.max(0.45, g.scale * (usual > 34 ? 0.74 : 0.86)); this.resize(); } else if (usual > 85 && (p.bad = (p.bad ?? 0) + 1) > 2) this.fail(new Error('too slow for 3D'));
  }
  stop() { this.stopped = true; cancelAnimationFrame(this.raf); this.watch?.disconnect(); if (this.gfx) { this.gfx.onLost = null; this.gfx.dispose(); } this.canvas.remove(); }
}
const OWN = { p: [0.36, 1.014, 0.56], f: [-0.3, -0.03, 1], u: [0.08, 1, 0.04], c: 0.34 }, OWN2 = { p: [0.34, 1.014, 0.57], f: [-0.38, -0.03, 0.95], u: [0.05, 1, 0.05], c: 0.42 };
for (const h of [OWN, OWN2]) { h.f = unit(h.f); h.u = unit(sub(h.u, mul(h.f, dot(h.u, h.f)))); }
