// Rigid glass, thrown stones, soft lead and climbing stems, in metres, seconds
// and kilograms. No drawing in here, so the tests can check it against the
// textbook answers.

export const G = 9.81;
const AIR = 1.2; // kg per cubic metre
const GLASS = 2500, THICK = 0.004;

export function seeded(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ polygons

export function area(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

export function centroid(p) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], c = x0 * y1 - x1 * y0;
    a += c; x += (x0 + x1) * c; y += (y0 + y1) * c;
  }
  return Math.abs(a) < 1e-12 ? p[0].slice() : [x / (3 * a), y / (3 * a)];
}

// Keep the part of a polygon on the side of a line where n.p <= d.
export function clip(p, nx, ny, d) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

// Break a pane into the cells nearest each seed point.
export function fracture(poly, seeds) {
  const cells = [];
  for (const s of seeds) {
    let c = poly;
    for (const o of seeds) {
      if (o === s) continue;
      const nx = o[0] - s[0], ny = o[1] - s[1];
      c = clip(c, nx, ny, (nx * (o[0] + s[0]) + ny * (o[1] + s[1])) / 2);
      if (c.length < 3) break;
    }
    if (c.length >= 3 && Math.abs(area(c)) > 2e-6) cells.push(c);
  }
  return cells;
}

export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 4) return p;
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

// --------------------------------------------------------------- the building

// Which surface a point has sunk into, if any. The wall's inner face is z = 0,
// the room is z > 0, and each opening has a sloping stone sill.
export class Room {
  constructor(openings = []) {
    this.openings = openings; // { x, y0, y1, half, round }
    this.slope = 0.5;
    this.depth = 0.42;
    const l = Math.hypot(1, this.slope);
    this.sill = [0, 1 / l, this.slope / l];
    this.hit = { nx: 0, ny: 0, nz: 0, depth: 0 };
  }
  opening(x, y) {
    for (const o of this.openings) {
      if (o.round) {
        if (Math.hypot(x - o.x, y - o.y) < o.half) return o;
      } else if (Math.abs(x - o.x) < o.half + 0.02 && y > o.y0 - 0.35 && y < o.y1) return o;
    }
    return null;
  }
  // Returns the hit record, or null. r is how thick the thing touching is.
  probe(x, y, z, r) {
    const h = this.hit;
    if (z < r) {
      const o = this.opening(x, y);
      if (z < -this.depth - 0.1) return null; // outside in the night air
      if (!o) {
        if (z < -0.12) return null;
        h.nx = 0; h.ny = 0; h.nz = 1; h.depth = r - z;
        return h;
      }
      if (!o.round) {
        const y0 = o.y0 - this.slope * z, d = (y0 - y) * this.sill[1] + r;
        if (d > 0 && z < 0.02) { h.nx = 0; h.ny = this.sill[1]; h.nz = this.sill[2]; h.depth = d; return h; }
      }
    }
    if (y < r && z > -this.depth) { h.nx = 0; h.ny = 1; h.nz = 0; h.depth = r - y; return h; }
    return null;
  }
}

// ----------------------------------------------------------------- the glass

export class World {
  constructor(room, { seed = 1 } = {}) {
    this.room = room;
    this.rng = seeded(seed);
    this.bodies = [];
    this.balls = [];
    this.events = [];
    this.wind = [0, 0, 0];
    this.time = 0;
    this.step = 1 / 240;
    this.left = 0;
  }

  // A flat plate from a polygon in window coordinates (metres), standing upright at plane z.
  plate(poly, z, { active = true } = {}) {
    const c = centroid(poly), A = Math.abs(area(poly));
    let xx = 0, yy = 0, xy = 0;
    const s = Math.sign(area(poly)) || 1;
    for (let i = 0; i < poly.length; i++) {
      const x0 = poly[i][0] - c[0], y0 = poly[i][1] - c[1], q = poly[(i + 1) % poly.length], x1 = q[0] - c[0], y1 = q[1] - c[1];
      const k = (x0 * y1 - x1 * y0) * s;
      xx += k * (x0 * x0 + x0 * x1 + x1 * x1) / 12;
      yy += k * (y0 * y0 + y0 * y1 + y1 * y1) / 12;
      xy += k * (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) / 24;
    }
    // turn the body frame to its principal axes so the inertia is three numbers
    const a = 0.5 * Math.atan2(2 * xy, xx - yy), ca = Math.cos(a), sa = Math.sin(a);
    const m = A * THICK * GLASS, sigma = GLASS * THICK;
    const pxx = ca * ca * xx + 2 * sa * ca * xy + sa * sa * yy, pyy = sa * sa * xx - 2 * sa * ca * xy + ca * ca * yy;
    const lx = Math.max(sigma * pyy, m * 1e-6), ly = Math.max(sigma * pxx, m * 1e-6);
    const local = poly.map(([x, y]) => [ca * (x - c[0]) + sa * (y - c[1]), -sa * (x - c[0]) + ca * (y - c[1])]);
    const touch = local.length > 7 ? hull(local) : local;
    const b = {
      p: [c[0], c[1], z], v: [0, 0, 0], q: [0, 0, Math.sin(a / 2), Math.cos(a / 2)], w: [0, 0, 0],
      m, A, I: [lx, ly, lx + ly], local, touch, size: Math.sqrt(A), r: THICK / 2 + this.rng() * 0.006,
      active, held: false, asleep: false, stir: 1, touched: -1, parts: null, gone: false, id: this.bodies.length,
    };
    this.bodies.push(b);
    return b;
  }

  // Pieces that travel as one until the plate hits something hard enough.
  weaken(b, polys) {
    if (polys.length < 2) return;
    b.parts = polys.map((poly) => {
      const c = this.plate(poly, b.p[2], { active: false });
      const d = rotateBack(b.q, [c.p[0] - b.p[0], c.p[1] - b.p[1], 0]);
      return { body: c, at: d, turn: mulQ(conj(b.q), c.q) };
    });
  }

  ball(p, v, r, density = 2600) {
    const b = { p: [...p], v: [...v], w: [v[1] * 6, 3, -v[0] * 6], q: [0, 0, 0, 1], r, m: density * (4 / 3) * Math.PI * r ** 3, on: false };
    this.balls.push(b);
    return b;
  }

  advance(dt) {
    this.left += dt;
    while (this.left >= this.step - 1e-9) {
      this.tick(this.step);
      this.left -= this.step;
    }
  }

  tick(h) {
    this.time += h;
    // pieces added while looping (a plate that breaks) wait for the next tick
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      if (b.active && !b.held && !b.asleep) this.move(b, h);
    }
    for (const b of this.balls) this.roll(b, h);
  }

  move(b, h) {
    const { p, v, q, w, I, room = this.room } = b;
    v[1] -= G * h;
    // a falling plate pushes against the air it meets face-on
    const n = axisZ(q), rx = v[0] - this.wind[0], ry = v[1] - this.wind[1], rz = v[2] - this.wind[2];
    const vn = rx * n[0] + ry * n[1] + rz * n[2];
    const f = Math.min(0.5 * AIR * 1.17 * b.A * Math.abs(vn) * h / b.m, 0.5) * vn;
    v[0] -= f * n[0]; v[1] -= f * n[1]; v[2] -= f * n[2];
    const spin = Math.max(0, 1 - 0.35 * h);
    w[0] *= spin; w[1] *= spin; w[2] *= spin;
    // free rotation in the body's own axes (Euler's equations)
    const l = rotateBack(q, w);
    l[0] += (h * (I[1] - I[2]) * l[1] * l[2]) / I[0];
    l[1] += (h * (I[2] - I[0]) * l[2] * l[0]) / I[1];
    l[2] += (h * (I[0] - I[1]) * l[0] * l[1]) / I[2];
    const top = 90, big = Math.hypot(l[0], l[1], l[2]);
    if (big > top) { l[0] *= top / big; l[1] *= top / big; l[2] *= top / big; }
    const o = rotate(q, l);
    w[0] = o[0]; w[1] = o[1]; w[2] = o[2];

    // find corners that are touching stone
    let count = 0, deepest = 0, dn = null, hit = 0;
    const [qx, qy, qz, qw] = q, X0 = 1 - 2 * (qy * qy + qz * qz), X1 = 2 * (qx * qy + qz * qw), X2 = 2 * (qx * qz - qy * qw), Y0 = 2 * (qx * qy - qz * qw), Y1 = 1 - 2 * (qx * qx + qz * qz), Y2 = 2 * (qy * qz + qx * qw);
    const reach = b.reach ??= Math.max(...b.touch.map((t) => Math.hypot(t[0], t[1]))) + b.r;
    if (p[1] > reach && p[2] > reach) { /* out in the open, nothing near enough to touch */ } else for (const t of b.touch) {
      const x = X0 * t[0] + Y0 * t[1], y = X1 * t[0] + Y1 * t[1], z = X2 * t[0] + Y2 * t[1];
      if (p[1] + y > b.r && p[2] + z > b.r) continue; // this corner is clear of the floor and the wall
      const c = room.probe(p[0] + x, p[1] + y, p[2] + z, b.r);
      if (!c) continue;
      const r = [x, y, z];
      const k = contacts[count++] ?? (contacts[count - 1] = {});
      k.r = r; k.nx = c.nx; k.ny = c.ny; k.nz = c.nz; k.jn = 0; k.jx = 0; k.jy = 0; k.jz = 0;
      const u = cross(w, r), s = (v[0] + u[0]) * c.nx + (v[1] + u[1]) * c.ny + (v[2] + u[2]) * c.nz;
      k.bounce = s < -0.5 ? -0.22 * s : 0;
      hit = Math.max(hit, -s);
      if (c.depth > deepest) { deepest = c.depth; dn = [c.nx, c.ny, c.nz]; }
      if (count === 12) break;
    }
    if (count) {
      if (hit > 0.7) {
        this.events.push({ type: b.parts && hit > 2.6 ? 'smash' : 'glass', t: this.time, x: p[0], y: p[1], z: p[2], speed: hit, mass: b.m, size: b.size });
        if (b.parts && hit > 2.6) return this.smash(b, hit);
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < count; i++) {
          const k = contacts[i], r = k.r, u = cross(w, r);
          const vx = v[0] + u[0], vy = v[1] + u[1], vz = v[2] + u[2], s = vx * k.nx + vy * k.ny + vz * k.nz;
          const jn = Math.max(0, k.jn + (k.bounce - s) / this.give(b, r, k.nx, k.ny, k.nz));
          this.push(b, r, k.nx, k.ny, k.nz, jn - k.jn);
          k.jn = jn;
          // Coulomb friction, opposing whatever is still sliding
          const u2 = cross(w, r), tx0 = v[0] + u2[0], ty0 = v[1] + u2[1], tz0 = v[2] + u2[2], s2 = tx0 * k.nx + ty0 * k.ny + tz0 * k.nz;
          const tx = tx0 - s2 * k.nx, ty = ty0 - s2 * k.ny, tz = tz0 - s2 * k.nz, slide = Math.hypot(tx, ty, tz);
          if (slide < 1e-6) continue;
          const j = slide / this.give(b, r, tx / slide, ty / slide, tz / slide);
          let jx = k.jx - (j * tx) / slide, jy = k.jy - (j * ty) / slide, jz = k.jz - (j * tz) / slide;
          const lim = 0.45 * k.jn, len = Math.hypot(jx, jy, jz);
          if (len > lim) { jx *= lim / len; jy *= lim / len; jz *= lim / len; }
          const dx = jx - k.jx, dy = jy - k.jy, dz = jz - k.jz, dl = Math.hypot(dx, dy, dz);
          if (dl > 0) this.push(b, r, dx / dl, dy / dl, dz / dl, dl);
          k.jx = jx; k.jy = jy; k.jz = jz;
        }
      }
      const fix = Math.max(0, deepest - 0.0006) * 0.5;
      p[0] += dn[0] * fix; p[1] += dn[1] * fix; p[2] += dn[2] * fix;
    }
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    spinQ(q, w, h);
    const e = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] + (w[0] * w[0] + w[1] * w[1] + w[2] * w[2]) * b.A;
    if (count) { b.touched = this.time; const rub = 1 - 5 * h; w[0] *= rub; w[1] *= rub; w[2] *= rub; } // a rattling chip soon wears itself out
    b.stir += (e - b.stir) * 14 * h; // how lively it has been lately
    if (b.stir < 0.004 && this.time - b.touched < 0.03) { b.asleep = true; v.fill(0); w.fill(0); }
    if (p[1] < -4) { b.active = false; b.gone = true; }
  }

  // How much a corner yields to a push along n: 1/m + (r x n) . I^-1 (r x n)
  give(b, r, nx, ny, nz) {
    const c = rotateBack(b.q, [r[1] * nz - r[2] * ny, r[2] * nx - r[0] * nz, r[0] * ny - r[1] * nx]);
    return 1 / b.m + (c[0] * c[0]) / b.I[0] + (c[1] * c[1]) / b.I[1] + (c[2] * c[2]) / b.I[2];
  }
  push(b, r, nx, ny, nz, j) {
    b.v[0] += (nx * j) / b.m; b.v[1] += (ny * j) / b.m; b.v[2] += (nz * j) / b.m;
    const l = rotateBack(b.q, [(r[1] * nz - r[2] * ny) * j, (r[2] * nx - r[0] * nz) * j, (r[0] * ny - r[1] * nx) * j]);
    const o = rotate(b.q, [l[0] / b.I[0], l[1] / b.I[1], l[2] / b.I[2]]);
    b.w[0] += o[0]; b.w[1] += o[1]; b.w[2] += o[2];
  }

  // The plate gives way; its pieces keep the momentum they had, less what the break used up.
  smash(b, speed) {
    b.active = false; b.gone = true;
    for (const { body: c, at, turn } of b.parts) {
      const r = rotate(b.q, at), u = cross(b.w, r);
      c.active = true;
      c.q = mulQ(b.q, turn);
      c.p = [b.p[0] + r[0], Math.max(0.004, b.p[1] + r[1]), b.p[2] + r[2]];
      const out = Math.hypot(r[0], r[2]) || 1, k = speed * (0.1 + this.rng() * 0.26);
      c.v = [(b.v[0] + u[0]) * 0.55 + (r[0] / out) * k, Math.abs(b.v[1]) * (0.04 + this.rng() * 0.2), (b.v[2] + u[2]) * 0.55 + (r[2] / out) * k];
      c.w = [b.w[0] + (this.rng() - 0.5) * 26, b.w[1] + (this.rng() - 0.5) * 12, b.w[2] + (this.rng() - 0.5) * 26];
    }
  }

  roll(b, h) {
    const { p, v, w } = b;
    if (b.asleep) return;
    v[1] -= G * h;
    const sp = Math.hypot(...v), drag = (0.5 * AIR * 0.47 * Math.PI * b.r * b.r * sp * h) / b.m;
    v[0] -= v[0] * drag; v[1] -= v[1] * drag; v[2] -= v[2] * drag;
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    const c = p[2] > -0.05 || p[1] > 0.5 ? this.room.probe(p[0], p[1], p[2], b.r) : null;
    if (c) {
      p[0] += c.nx * c.depth; p[1] += c.ny * c.depth; p[2] += c.nz * c.depth;
      const s = v[0] * c.nx + v[1] * c.ny + v[2] * c.nz;
      if (s < 0) {
        const e = s < -0.35 ? 0.34 : 0, jn = -(1 + e) * s;
        if (s < -0.35) this.events.push({ type: 'stone', t: this.time, x: p[0], y: p[1], z: p[2], speed: -s, mass: b.m, size: b.r });
        v[0] += c.nx * jn; v[1] += c.ny * jn; v[2] += c.nz * jn;
        // friction at the point of contact turns sliding into rolling
        const r = [-c.nx * b.r, -c.ny * b.r, -c.nz * b.r], u = cross(w, r);
        const up = (v[0] + u[0]) * c.nx + (v[1] + u[1]) * c.ny + (v[2] + u[2]) * c.nz;
        const tx = v[0] + u[0] - up * c.nx, ty = v[1] + u[1] - up * c.ny, tz = v[2] + u[2] - up * c.nz, t = Math.hypot(tx, ty, tz);
        if (t > 1e-5) {
          const j = Math.min(0.6 * jn, t / 3.5);
          v[0] -= (tx / t) * j; v[1] -= (ty / t) * j; v[2] -= (tz / t) * j;
          const k = cross(r, [-(tx / t) * j, -(ty / t) * j, -(tz / t) * j]);
          for (let i = 0; i < 3; i++) w[i] += (2.5 * k[i]) / (b.r * b.r);
        }
      }
      const rr = Math.exp(-1.5 * h); // an uneven stone doesn't roll for long
      v[0] *= rr; v[2] *= rr; for (let i = 0; i < 3; i++) w[i] *= rr;
      if (c.ny > 0.9 && Math.hypot(...v) < 0.05 && Math.hypot(...w) < 0.8) { v.fill(0); w.fill(0); b.asleep = true; }
    }
    spinQ(b.q, w, h);
  }

  // Something at `at` moving with velocity `v` goes through the glass. Panes
  // close by burst; those further out are knocked loose or only cracked.
  strike(panes, at, v, { reach = 0.2, spread = 0.5, seed = 1 } = {}) {
    const rng = seeded(seed), speed = Math.hypot(...v), hitList = [];
    for (const pane of panes) {
      if (pane.broken) continue;
      const c = centroid(pane.poly), d = Math.hypot(c[0] - at[0], c[1] - at[1]), k = d / reach;
      const near = Math.exp(-k * k * 0.55), big = Math.sqrt(Math.abs(area(pane.poly)));
      if (k > 1 && rng() > near * 1.9) continue;
      pane.broken = true;
      const toward = [at[0], at[1]], pieces = k < 1.25 ? Math.round(3 + (big / 0.03) * (1.7 - k) * (0.7 + rng() * 0.6)) : k < 2.2 && rng() < 0.6 ? 2 + Math.floor(rng() * 2) : 1;
      const polys = pieces > 1 ? fracture(pane.poly, scatter(pane.poly, Math.min(14, pieces), rng, k < 1.25 ? toward : null)) : [pane.poly];
      for (const poly of polys) {
        const b = this.plate(poly, pane.z), g = centroid(poly), dx = g[0] - at[0], dy = g[1] - at[1], r = Math.hypot(dx, dy) || 1e-3;
        const drive = speed * (0.62 * Math.exp(-((r / reach) ** 2)) + 0.05 * near) * (0.6 + rng() * 0.6), out = speed * spread * 0.32 * Math.exp(-r / reach) * (0.4 + rng() * 0.9);
        b.v = [(v[0] / speed) * drive + (dx / r) * out, (v[1] / speed) * drive + (dy / r) * out + rng() * 0.4 * near, (v[2] / speed) * drive];
        // a blow off to one side makes the piece spin about the far edge
        const s = (Math.min(30, drive / Math.max(0.05, r + b.size)) * (0.5 + rng())) / 1.4;
        b.w = [(-dy / r) * s + (rng() - 0.5) * 6, (dx / r) * s + (rng() - 0.5) * 6, (rng() - 0.5) * 8];
        // loosened panes hang for a moment before they slip out of the lead
        b.wait = k < 1.1 ? r / 900 : 0.03 + (k - 1.1) * (0.1 + rng() * 0.75);
        if (b.wait > 0.02) { b.held = true; b.v = b.v.map((x) => x * 0.5); }
        b.pane = pane; b.poly = poly;
        if (b.size > 0.035) this.weaken(b, fracture(poly, scatter(poly, 3 + Math.floor(b.size / 0.02), rng)));
        hitList.push(b);
      }
    }
    return hitList;
  }

  release(dt) {
    for (const b of this.bodies) {
      if (!b.held) continue;
      b.wait -= dt;
      if (b.wait <= 0) b.held = false;
    }
  }

  energy() {
    let e = 0;
    for (const b of this.bodies) {
      if (!b.active) continue;
      const l = rotateBack(b.q, b.w);
      e += 0.5 * b.m * (b.v[0] ** 2 + b.v[1] ** 2 + b.v[2] ** 2) + b.m * G * b.p[1] + 0.5 * (b.I[0] * l[0] ** 2 + b.I[1] * l[1] ** 2 + b.I[2] * l[2] ** 2);
    }
    return e;
  }
}

// Seed points for a break. Pieces are finer near the blow, as in real glass.
export function scatter(poly, n, rng, toward = null) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), out = [];
  for (let i = 0; i < n; i++) {
    let x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0);
    if (toward && rng() < 0.6) {
      const k = rng() * 0.6, tx = Math.min(x1, Math.max(x0, toward[0])), ty = Math.min(y1, Math.max(y0, toward[1]));
      x += (tx - x) * k; y += (ty - y) * k;
    }
    out.push([x, y]);
  }
  return out;
}

const contacts = [];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
export const mulQ = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export function rotate(q, v) {
  const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]);
  return [v[0] + q[3] * tx + q[1] * tz - q[2] * ty, v[1] + q[3] * ty + q[2] * tx - q[0] * tz, v[2] + q[3] * tz + q[0] * ty - q[1] * tx];
}
const rotateBack = (q, v) => rotate([-q[0], -q[1], -q[2], q[3]], v);
const axisZ = (q) => [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
function spinQ(q, w, h) {
  const a = 0.5 * h, x = q[0], y = q[1], z = q[2], s = q[3];
  q[0] += a * (w[0] * s + w[1] * z - w[2] * y);
  q[1] += a * (w[1] * s + w[2] * x - w[0] * z);
  q[2] += a * (w[2] * s + w[0] * y - w[1] * x);
  q[3] += a * (-w[0] * x - w[1] * y - w[2] * z);
  const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]);
  q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
}

// ------------------------------------------------------------------- the lead

// The lattice of lead: soft, heavy metal that bends, stays bent, and tears.
export class Lead {
  constructor(x, y, w, h, z, inside, nx = 18, ny = 36) {
    Object.assign(this, { x, y, w, h, z, nx, ny });
    const n = (nx + 1) * (ny + 1);
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.pin = new Uint8Array(n); this.in = new Uint8Array(n);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      this.p.set([x + (w * i) / nx, y + (h * j) / ny, z], k * 3);
      this.in[k] = inside(i / nx, j / ny) ? 1 : 0;
    }
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i, at = (a, b) => a >= 0 && b >= 0 && a <= nx && b <= ny && this.in[b * (nx + 1) + a];
      this.pin[k] = !this.in[k] || !at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1) ? 1 : 0;
    }
    const list = [];
    const link = (a, b, k) => {
      if ((!this.in[a] && !this.in[b]) || (this.pin[a] && this.pin[b])) return; // nothing here can move
      list.push([a * 3, b * 3, k, this.dist(a, b), this.pin[a] ? 0 : 1, this.pin[b] ? 0 : 1]);
    };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      if (i < nx) link(k, k + 1, 1);
      if (j < ny) link(k, k + nx + 1, 1);
      if (i < nx && j < ny) { link(k, k + nx + 2, 0.4); link(k + 1, k + nx + 1, 0.4); }
      if (i < nx - 1) link(k, k + 2, 0.12);
      if (j < ny - 1) link(k, k + 2 * (nx + 1), 0.12);
    }
    const n1 = list.length;
    this.a = Int32Array.from(list, (c) => c[0]); this.b = Int32Array.from(list, (c) => c[1]);
    this.stiff = Float64Array.from(list, (c) => c[2] / (c[4] + c[5])); this.wa = Float64Array.from(list, (c) => c[4]); this.wb = Float64Array.from(list, (c) => c[5]);
    this.l = Float64Array.from(list, (c) => c[3]); this.l0 = this.l.slice(); this.links = n1; // torn links are dropped off the end
    this.torn = new Uint8Array(nx * ny);
    this.calm = true;
    this.rest = this.p.slice();
  }
  dist(a, b) {
    const p = this.p;
    return Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  }
  hit(at, v, reach) {
    this.calm = false; this.awake = 0;
    const { nx, ny } = this;
    for (let k = 0; k < this.pin.length; k++) {
      if (this.pin[k]) continue;
      const d = Math.hypot(this.p[k * 3] - at[0], this.p[k * 3 + 1] - at[1]), f = 0.5 * Math.exp(-((d / reach) ** 2));
      for (let i = 0; i < 3; i++) this.v[k * 3 + i] += v[i] * f;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = this.x + (this.w * (i + 0.5)) / nx, cy = this.y + (this.h * (j + 0.5)) / ny, a = Math.atan2(cy - at[1], cx - at[0]);
      if (Math.hypot(cx - at[0], cy - at[1]) < reach * (0.78 + 0.26 * Math.sin(a * 3 + reach * 40) + 0.16 * Math.sin(a * 7))) this.torn[j * nx + i] = 1;
    }
  }
  tick(h) {
    if (this.calm) return;
    const { p, v, pin } = this, keep = Math.exp(-7 * h), prev = this.prev ?? (this.prev = new Float32Array(p.length));
    prev.set(p);
    for (let k = 0; k < pin.length; k++) {
      if (pin[k]) continue;
      v[k * 3 + 1] -= G * h;
      for (let i = 0; i < 3; i++) { v[k * 3 + i] *= keep; p[k * 3 + i] += v[k * 3 + i] * h; }
    }
    const { a: A, b: B, stiff, wa, wb, l, l0 } = this;
    for (let it = 0; it < 6; it++) {
      for (let c = 0; c < this.links; c++) {
        const a = A[c], b = B[c], dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const s = ((d - l[c]) / d) * stiff[c], sa = s * wa[c], sb = s * wb[c];
        p[a] += dx * sa; p[a + 1] += dy * sa; p[a + 2] += dz * sa;
        p[b] -= dx * sb; p[b + 1] -= dy * sb; p[b + 2] -= dz * sb;
        // past its yield point lead takes the new length for good, then parts
        if (it === 5) {
          if (d > l[c] * 1.012) l[c] += (d - l[c] * 1.012) * 0.6;
          else if (d < l[c] * 0.985) l[c] += (d - l[c] * 0.985) * 0.35;
          if (l[c] > l0[c] * 1.5) { const e = --this.links; for (const q of [A, B, stiff, wa, wb, l, l0]) q[c] = q[e]; c--; }
        }
      }
    }
    let fast = 0;
    for (let i = 0; i < p.length; i++) {
      v[i] = (p[i] - prev[i]) / h;
      const s = v[i] < 0 ? -v[i] : v[i];
      if (s > fast) fast = s;
    }
    this.awake += h;
    if (this.awake > 0.4 && fast < 0.06) this.calm = true;
  }
  // Where a point that was at (x, y) in the flat lattice is now, and how the lattice tilts there.
  at(x, y) {
    const { nx, ny, p } = this, fx = Math.min(nx - 1e-4, Math.max(0, ((x - this.x) / this.w) * nx)), fy = Math.min(ny - 1e-4, Math.max(0, ((y - this.y) / this.h) * ny));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, t = fy - j, k = (j * (nx + 1) + i) * 3, r = (nx + 1) * 3, out = [0, 0, 0];
    for (let a = 0; a < 3; a++) out[a] = (p[k + a] * (1 - u) + p[k + 3 + a] * u) * (1 - t) + (p[k + r + a] * (1 - u) + p[k + r + 3 + a] * u) * t;
    const ex = [0, 1, 2].map((a) => p[k + 3 + a] - p[k + a]), ey = [0, 1, 2].map((a) => p[k + r + a] - p[k + a]), n = cross(ex, ey), l = Math.hypot(...n) || 1;
    return { p: out, n: [n[0] / l, n[1] / l, n[2] / l], cell: j * nx + i };
  }
}

// --------------------------------------------------------------- the briars

// A climbing stem is a tapering elastic rod, made of short straight lengths. Each
// joint has the bend it grew with, plus whatever bend its load puts on it: its own
// weight, the flower, a draught, or stone it leans on. The load at a joint is the
// turning force of everything further out, and its stiffness goes with the fourth
// power of its thickness, so old wood barely moves and young tips nod.
//
// Lengths can't stretch, because only the angles are ever solved for.
export class Stem {
  constructor(start, dir, length, radius, rng, { step = 0.06, room = null, clear = 0.05, hug = 0.06, heading = -1.57, flower = 0, look = 0 } = {}) {
    Object.assign(this, { length, radius, step, room, clear, hug, heading, flower, look });
    const most = Math.ceil(length / step) + 1;
    this.p = new Float64Array((most + 1) * 3); // where each joint is
    this.f = new Float64Array(most * 9); // which way each length faces: two sides, then along
    this.b0 = new Float64Array(most * 2); this.b = new Float64Array(most * 2); this.v = new Float64Array(most * 2);
    this.p.set(start);
    const l = Math.hypot(...dir), z = dir.map((x) => x / l), q = Math.hypot(z[1], z[2]);
    this.f.set([q, (-z[0] * z[1]) / q, (-z[0] * z[2]) / q, 0, z[2] / q, -z[1] / q, ...z]);
    this.n = 1; this.grown = 0; this.fixed = 0; this.out = false; this.load = 0;
    this.phase = rng() * 6.28; this.phase2 = rng() * 6.28; this.seed = rng();
    this.place();
  }
  // How long ago, in metres of growth, this joint was the tip.
  age(i) { return Math.max(0, this.grown - i * this.step); }
  thick(age) { return this.radius * (0.2 + 0.8 * (1 - Math.exp(-1.9 * age))); }

  grow(amount) {
    this.grown = Math.min(this.length, this.grown + amount);
    while (this.grown > this.n * this.step + 1e-9) this.joint();
    this.place();
  }

  // Start a new length, turning towards wherever the tip wants to go.
  joint() {
    const { f, n } = this, i = n;
    this.placed(i);
    const k = i * 3, a = (i - 1) * 9, want = this.steer(this.p[k], this.p[k + 1], this.p[k + 2], f[a + 6], f[a + 7], f[a + 8]);
    const dot = (o) => want[0] * f[a + o] + want[1] * f[a + o + 1] + want[2] * f[a + o + 2];
    const x = dot(0), y = dot(3), s = Math.hypot(x, y) || 1e-9, turn = Math.min(0.19, Math.atan2(s, dot(6)));
    this.b0[i * 2] = this.b[i * 2] = (-y / s) * turn;
    this.b0[i * 2 + 1] = this.b[i * 2 + 1] = (x / s) * turn;
    this.n++;
    // Hooked thorns hold where a stem has settled on the wall, and old wood is as good as rigid.
    for (let j = this.n - 1; j > this.fixed; j--) {
      const away = this.age(j), z = this.p[j * 3 + 2];
      if (away > 1.4 || (away > 0.45 && this.out && Math.abs(z - this.hug) < 0.035 && !this.room?.opening(this.p[j * 3], this.p[j * 3 + 1]))) { this.fixed = j; break; }
    }
  }
  steer(x, y, z, dx, dy, dz) {
    const s = this.grown, left = this.length - s;
    if (z > this.clear) this.out = true;
    let e;
    if (!this.out) e = [0.25 * Math.sin(this.phase), 0.12 * Math.cos(this.phase2), 1.4];
    else {
      const a = this.heading + 0.5 * Math.sin(s * 1.7 + this.phase) + 0.28 * Math.sin(s * 4.1 + this.phase2), off = z - this.hug, R = this.step / 0.17;
      // come back to the wall no more steeply than it can still pull out of
      let ez = off > 0 ? -Math.sin(Math.min(0.75, Math.acos(Math.max(-1, 1 - off / R)))) : Math.min(0.8, -off * 9);
      let ey = Math.sin(a);
      const low = 1 - Math.min(1, Math.max(0, (y - 0.05) / 0.4)); // the floor: turn and run along it
      if (ey < 0) { ey *= 1 - low; ez += low * 0.7; }
      if (y < 0.06) ey = 0.4;
      e = [Math.cos(a), ey, ez];
      if (this.flower) { const k = Math.min(1, Math.max(0, 1 - left / 0.5)), w = k * k * (3 - 2 * k) * 1.6; e = [e[0] * (1 - k) + this.look * w, e[1] * (1 - k) + 0.3 * w, e[2] * (1 - k) + w]; }
    }
    // shoots search in slow circles as they climb
    const m = Math.hypot(...e), c = 0.13;
    return [e[0] / m + c * Math.cos(s * 8 + this.phase), e[1] / m + c * Math.sin(s * 8 + this.phase), e[2] / m];
  }

  // Work out where everything is from the angles, starting at the last joint that can move.
  place() { for (let i = Math.max(1, this.fixed); i < this.n; i++) this.placed(i); this.placed(this.n); }
  placed(i) {
    const { p, f, b, n, step } = this;
    if (i < n && i > 0) {
      const part = i === n - 1 ? Math.min(1, Math.max(0, (this.grown - i * step) / step)) : 1; // a new length bends as it lengthens
      const rx = b[i * 2] * part, ry = b[i * 2 + 1] * part, t = Math.hypot(rx, ry), a = (i - 1) * 9, o = i * 9;
      if (t < 1e-9) for (let k = 0; k < 9; k++) f[o + k] = f[a + k];
      else {
        const x = rx / t, y = ry / t, s = Math.sin(t), c = Math.cos(t), u = 1 - c;
        for (let k = 0; k < 3; k++) {
          const X = f[a + k], Y = f[a + 3 + k], Z = f[a + 6 + k];
          f[o + k] = X * (c + x * x * u) + Y * x * y * u - Z * y * s;
          f[o + 3 + k] = X * x * y * u + Y * (c + y * y * u) + Z * x * s;
          f[o + 6 + k] = X * y * s - Y * x * s + Z * c;
        }
      }
    }
    if (i > 0) {
      const l = i === n ? Math.max(0, this.grown - (n - 1) * step) : step, q = i * 3, z = (i - 1) * 9 + 6;
      for (let k = 0; k < 3; k++) p[q + k] = p[q - 3 + k] + f[z + k] * Math.min(step, l);
    }
  }

  tick(h, wind = 0, t = 0) {
    const { p, f, b, b0, v, n, step, room } = this;
    let F0 = 0, F1 = 0, F2 = 0, M0 = 0, M1 = 0, M2 = 0;
    for (let i = n - 1; i > this.fixed; i--) {
      const q = (i + 1) * 3, age = this.age(i), r = this.thick(age);
      // weight and drag of the length beyond this joint, and of what grows on it
      const l = i === n - 1 ? this.grown - i * step : step;
      F1 -= G * (1000 * Math.PI * r * r * l + 0.0022 + (i === n - 1 ? this.load : 0));
      const gust = wind * (0.6 + 0.4 * Math.sin(t * 2.3 + this.phase + i * 0.12));
      F0 += 0.5 * AIR * 1.1 * (2 * r * step + 0.0035 + (i === n - 1 ? this.load * 0.5 : 0)) * gust * Math.abs(gust);
      const c = room?.probe(p[q], p[q + 1], p[q + 2], r);
      if (c) { const push = 160 * Math.min(0.05, c.depth); F0 += c.nx * push; F1 += c.ny * push; F2 += c.nz * push; }
      const x = p[q] - p[q - 3], y = p[q + 1] - p[q - 2], z = p[q + 2] - p[q - 1];
      M0 += y * F2 - z * F1; M1 += z * F0 - x * F2; M2 += x * F1 - y * F0;
      // green shoots are soft; wood takes about a metre of growth to harden
      const old = Math.min(1, age / 1.2), E = (0.3 + 3 * old * old) * 1e9, bendy = step / (E * 0.785398 * r ** 4), a = (i - 1) * 9, w = 7 + 9 * old;
      for (let k = 0; k < 2; k++) {
        const m = M0 * f[a + k * 3] + M1 * f[a + k * 3 + 1] + M2 * f[a + k * 3 + 2], j = i * 2 + k;
        const to = b0[j] + Math.max(-0.12, Math.min(0.12, m * bendy));
        v[j] += (w * w * (to - b[j]) - 1.1 * w * v[j]) * h;
        b[j] += v[j] * h;
      }
    }
    this.place();
  }
  // Where a flower sits, and which way it faces.
  tip() { const a = (this.n - 1) * 9, q = this.n * 3; return { p: this.p.subarray(q, q + 3), x: this.f.subarray(a, a + 3), y: this.f.subarray(a + 3, a + 6), z: this.f.subarray(a + 6, a + 9) }; }
}

// ----------------------------------------------------- hammers and flames

// A long hammer swung about the shoulder. Muscle gives a steady torque, gravity
// helps or hinders, and whatever it hits takes some of the speed away.
export class Swing {
  constructor({ head = 4.5, reach = 1.15, angle = 2.5, torque = 0 } = {}) {
    Object.assign(this, { head, reach, angle, torque, speed: 0 });
    this.inertia = head * reach * reach * 1.18; // the shaft adds a little
  }
  // angle 0 hangs straight down, half a turn is straight up
  tick(h) {
    this.speed += ((this.torque - this.head * G * this.reach * Math.sin(this.angle)) / this.inertia - this.speed * 0.25) * h;
    this.angle += this.speed * h;
  }
  energy() { return 0.5 * this.inertia * this.speed ** 2 - this.head * G * this.reach * Math.cos(this.angle); }
}

// A candle flame is hot gas: it follows the draught with a short lag and
// flickers at the rate its size gives (about 1.5 / sqrt(width) times a second).
export class Flame {
  constructor(width = 0.009, phase = 0) {
    this.rate = 1.5 / Math.sqrt(width); this.phase = phase; this.lean = 0; this.speed = 0; this.life = 1; this.heat = 1; this.t = phase;
  }
  tick(h, wind) {
    this.t += h;
    const k = 260, c = 15;
    this.speed += (k * (wind * 0.62 - this.lean) - c * this.speed) * h;
    this.lean += this.speed * h;
    if (this.life > 0 && Math.abs(wind) > 1.35) this.life = Math.max(0, this.life - h * 9);
    else if (this.life < 1 && this.life > 0) this.life = Math.min(1, this.life + h * 3);
    // the wick keeps glowing and cools the way hot things do
    this.heat = this.life > 0 ? 1 : this.heat * Math.exp(-h / 0.9);
  }
  get flicker() {
    const w = this.rate * 2 * Math.PI * 0.32;
    return 1 + 0.045 * Math.sin(this.t * w) + 0.035 * Math.sin(this.t * w * 0.43 + 1.7) + 0.02 * Math.sin(this.t * w * 1.9 + this.phase);
  }
}
