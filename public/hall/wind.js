// The night coming in through a broken window. Air can't be seen; what shows is the mist that forms where the cold meets the warm room, and that
// mist goes wherever the air takes it. So each breath of wind is a thin sheet of mist, let in along the edge of the hole and carried from there,
// corner by corner, by moving air: in over the sill, round along the wall behind the chairs, sinking because it is cold, shearing and rolling up as
// the draught breaks into eddies, and gone once it has warmed. A sheet seen flat is hardly there; where it folds and turns edge-on you look through
// more of it, and that is what draws the long fine lines. Nothing of it ever comes over the table.

import { clamp, ease } from '/hall/people.js';

export const NEAREST = 3.6; // metres from the middle of the room: the wind keeps to the wall side of this, and the chairs stand well inside it
export const COLS = 20, ROWS = 46, MOST = 20, EACH = 10; // corners across a sheet and along it; sheets at once; numbers for each corner
const GAP = 0.075, LIFE = 4.5, TAU = 2 * Math.PI; // seconds between one row of corners and the next; seconds before the mist has warmed away

// Sines from a table: several thousand corners ask for a dozen each, sixty times a second.
const N = 4096, SIN = Float32Array.from({ length: N + 1 }, (_, i) => Math.sin((i / N) * TAU)), K = N / TAU;
const sin = (a) => { const u = a * K + 65536, i = u | 0, j = i & (N - 1); return SIN[j] + (SIN[j + 1] - SIN[j]) * (u - i); }, cos = (a) => sin(a + TAU / 4);
const SIDES = Float32Array.from({ length: COLS }, (_, i) => (1 - ((i / (COLS - 1)) * 2 - 1) ** 2) ** 1.2); // thinning out towards both sides of a sheet

export class Wind {
  constructor(r = Math.random) { this.r = r; this.sheets = []; this.owed = new Map(); this.data = new Float32Array(MOST * ROWS * COLS * EACH); this.parts = []; }
  clear() { this.sheets = []; this.owed.clear(); }
  // open: the windows with a hole in them, as { a, R, cy }: which way each faces, how far off its wall is, how high its middle.
  // strong: 0 for the draught that never quite stops, up to 1 just after the glass has gone.
  step(h, open, strong = 0) {
    for (const w of open) { let owed = (this.owed.get(w) ?? 0.8) + h * (0.66 + 1.7 * strong) / Math.sqrt(open.length); while (owed > 1) { owed--; if (this.sheets.length < MOST) this.blow(w, strong); } this.owed.set(w, owed); }
    for (let left = h; left > 1e-6; left -= 1 / 30) { const q = Math.min(left, 1 / 30); for (const s of this.sheets) this.carry(s, q); }
    this.sheets = this.sheets.filter((s) => !s.done || s.t - s.born[s.rows - 1] < LIFE);
  }
  // One breath: two, three or four sheets let in close together, each along its own crooked line across the hole. They share the same air, so they
  // turn and roll together, but no two of them lie quite the same way in it.
  blow(w, strong = 0) {
    const r = this.r, many = 2 + Math.floor(r() * 1.8 + strong), k = Array.from({ length: 6 }, () => r() * TAU), air = { w, k, way: r() < 0.5 ? -1 : 1, U: (1.15 + r() * 0.5) * (1 + 0.5 * strong), fall: 0.24 + r() * 0.26, y0: w.cy - 0.55 + r() * 1.1 }, x = (r() - 0.5) * 0.3, deep = 0.7 + r() * 0.8, lasts = 1.6 + r() * 1.4;
    for (let q = 0; q < many && this.sheets.length < MOST; q++) {
      const half = 0.26 + r() * 0.26, turn = (r() - 0.5) * 2.4, c = Math.cos(turn), n = Math.sin(turn), y = air.y0 + (r() - 0.5) * 0.55, bow = (r() - 0.5) * 0.6, f = r() * TAU, late = r() * 0.5;
      this.sheets.push({ ...air, deep: deep + (r() - 0.5) * 0.35, lasts: lasts * (0.8 + 0.4 * r()), a: (0.45 + 0.55 * r()) * (0.8 + 0.3 * strong), seed: r() * 40, p: new Float32Array(ROWS * COLS * 3), born: new Float32Array(ROWS), rows: 0, t: -late, next: 0, done: false, late,
        from: Array.from({ length: COLS }, (_, i) => { const u = (i / (COLS - 1)) * 2 - 1, b = bow * (u * u - 0.4) * half + 0.05 * Math.sin(u * 5 + f); return [x + u * half * c - b * n, y + u * half * n + b * c, -0.42 + 0.06 * Math.sin(u * 3 + f)]; }) });
    }
  }
  // Where the moving air takes every corner in the next moment. x: along the wall; y: up; z: in from the wall.
  carry(s, h) {
    s.t += h; const { p, way, k, w } = s, most = w.R - NEAREST - 0.25;
    while (!s.done && s.t >= s.next) { if (s.rows === ROWS || s.next > s.lasts) { s.done = true; break; } const o = s.rows * COLS * 3; for (let i = 0; i < COLS; i++) p.set(s.from[i], o + i * 3); s.born[s.rows++] = s.next; s.next += GAP; }
    const t = s.t, now = t + s.late, drift = way * s.U * 0.62 * now; if (t < 0) return;
    for (let j = 0; j < s.rows; j++) {
      const age = t - s.born[j]; if (age > LIFE) continue; const calm = Math.exp(-age / 2.4), low = s.y0 - s.fall * age * 0.6, U = s.U * (0.42 + 0.58 * Math.exp(-age / 2.2)), rough = 0.04 + 0.25 * ease(0.2, 3.0, age) * s.U, sink = s.fall * (0.35 + 0.65 * calm);
      for (let i = 0; i < COLS; i++) {
        const o = (j * COLS + i) * 3, x = p[o], y = p[o + 1], z = p[o + 2], X = x - drift, turned = z > -0.38 ? 1 - 1 / (1 + (z + 0.38) * (1.5 + 1.8 * (z + 0.38))) : 0, off = (y - low) / 0.75;
        // the draught itself: straight in at first, then round along the wall, quickest down its middle
        let u = way * U * turned / (1 + 0.55 * off * off), v = -sink * turned * ease(1.35, 2.0, y), q = U * 1.05 * (1 - turned) + (s.deep - z) * 0.75 * turned;
        // and the eddies in it, three sizes of them, each pouring as much out of any place as into it
        const a1 = rough * 0.62, k1 = 2.3, a2 = rough * 0.42, k2 = 5.6, a3 = rough * 0.17, k3 = 12.3;
        u += a1 * (sin(k1 * z + k[0] + now * 0.5) + cos(k1 * y + k[1])) + a2 * (sin(k2 * z + k[2] - now * 0.8) + cos(k2 * y + k[3])) + a3 * (sin(k3 * z + k[4]) + cos(k3 * y + k[5]));
        v += a1 * (sin(k1 * X + k[2]) + cos(k1 * z + k[0] + now * 0.5)) * 0.8 + a2 * (sin(k2 * X + k[4]) + cos(k2 * z + k[2] - now * 0.8)) + a3 * (sin(k3 * X + k[1]) + cos(k3 * z + k[4]));
        q += (a1 * (sin(k1 * y + k[1]) + cos(k1 * X + k[2])) * 0.7 + a2 * (sin(k2 * y + k[3]) + cos(k2 * X + k[4])) * 0.8 + a3 * (sin(k3 * y + k[5]) + cos(k3 * X + k[1]))) * turned;
        if (z > most - 0.4 && q > 0) q *= clamp((most - z) / 0.4); if (z < 0.35 && q < 0 && age > 0.6) q *= clamp((z - 0.08) / 0.27); // the table side it never reaches, and the wall it slides along
        p[o] = x + u * h; p[o + 1] = clamp(y + v * h, 1.25, 4.55); p[o + 2] = Math.min(most, z + q * h);
      }
    }
  }
  // Ten numbers a corner: where it is, which way the sheet faces there, how much mist, and where in the sheet it is (across, along), and how old.
  draw() {
    const d = this.data; this.parts.length = 0; let base = 0;
    for (const s of this.sheets) {
      if (s.rows < 3) continue; const { p, w } = s, at = base * EACH, row = COLS * EACH;
      for (let j = 0; j < s.rows; j++) for (let i = 0; i < COLS; i++) { const o = (j * COLS + i) * 3, n = at + (j * COLS + i) * EACH, R = w.R - p[o + 2], a = w.a + p[o] / (w.R - 0.9); d[n] = Math.sin(a) * R; d[n + 1] = p[o + 1]; d[n + 2] = -Math.cos(a) * R; }
      for (let j = 0; j < s.rows; j++) {
        const age = s.t - s.born[j], along = s.born[j] / Math.max(s.lasts, 0.1), body = ease(0, 0.28, along) * ease(1.02, 0.55, along) * ease(0.15, 0.9, age) * ease(LIFE, LIFE * 0.5, age) * s.a, J0 = Math.max(0, j - 1), J1 = Math.min(s.rows - 1, j + 1);
        for (let i = 0; i < COLS; i++) {
          const n = at + j * row + i * EACH, l = at + j * row + Math.max(0, i - 1) * EACH, r = at + j * row + Math.min(COLS - 1, i + 1) * EACH, b = at + J0 * row + i * EACH, f = at + J1 * row + i * EACH, across = i > 0 && i < COLS - 1 ? 0.5 : 1, ahead = j > 0 && j < s.rows - 1 ? 0.5 : 1;
          const ax = (d[r] - d[l]) * across, ay = (d[r + 1] - d[l + 1]) * across, az = (d[r + 2] - d[l + 2]) * across, bx = (d[f] - d[b]) * ahead, by = (d[f + 1] - d[b + 1]) * ahead, bz = (d[f + 2] - d[b + 2]) * ahead, nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, big = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9;
          d[n + 3] = nx / big; d[n + 4] = ny / big; d[n + 5] = nz / big; d[n + 6] = body * SIDES[i] * Math.min(1.5, Math.sqrt(0.0030 / Math.max(big, 2e-4))); d[n + 7] = i / (COLS - 1) + s.seed; d[n + 8] = s.born[j] + s.seed; d[n + 9] = age / LIFE; // the same mist, spread thinner as the sheet is drawn out
        }
      }
      this.parts.push([base, s.rows]); base += s.rows * COLS;
    }
    return { data: d, corners: base, parts: this.parts };
  }
}
