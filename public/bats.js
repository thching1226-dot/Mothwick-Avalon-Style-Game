// Bats. How one flies, and what it is made of; the films and the hall both use this.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

// A smooth line through its points, u from 0 to 1.
export function through(path, u) {
  const k = clamp(u, 0, 1.12) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(k)), f = k - i, P = (j) => path[clamp(j, 0, path.length - 1)], a = P(i - 1), c = P(i), d = P(i + 1), e = P(i + 2);
  return [0, 1, 2].map((n) => 0.5 * (2 * c[n] + (d[n] - a[n]) * f + (2 * a[n] - 5 * c[n] + 4 * d[n] - e[n]) * f * f + (3 * c[n] - a[n] - 3 * d[n] + e[n]) * f ** 3));
}

// Where one bat is at time t: it follows its line, but every beat throws it up and every recovery lets it drop, and it leans into its turns.
// b: from, takes (seconds), beat (a second), phase, size, path. Gives its place, three directions, and the angles of arm and hand.
export function batPose(b, t) {
  const q = t - b.from, at = (s) => through(b.path, s / b.takes), beat = b.beat * Math.PI * 2 * q + b.phase, p = at(q), n = at(q + 0.04), l = at(q - 0.12), m = at(q + 0.12);
  const v = [0, 1, 2].map((i) => n[i] - p[i]), len = Math.hypot(...v) || 1, z = v.map((x) => x / len), bank = clamp(((m[0] - 2 * p[0] + l[0]) * z[2] - (m[2] - 2 * p[2] + l[2]) * z[0]) * 26, -1.1, 1.1);
  p[1] += 0.035 * Math.cos(beat) * b.size; p[0] += 0.05 * Math.sin(q * 9 + b.phase) * b.size;
  const side = Math.hypot(z[2], z[0]) || 1, x0 = [z[2] / side, 0, -z[0] / side], y0 = [z[1] * x0[2] - z[2] * x0[1], z[2] * x0[0] - z[0] * x0[2], z[0] * x0[1] - z[1] * x0[0]], c = Math.cos(bank), s = Math.sin(bank);
  return { p, x: x0.map((k, i) => k * c + y0[i] * s), y: y0.map((k, i) => k * c - x0[i] * s), z, flap: 0.2 + 0.95 * Math.sin(beat), fold: 0.25 - 0.75 * Math.sin(beat - 1.1) };
}
export const ARM = 0.15; // from the shoulder to the wrist, where the hand's length of wing hinges

// Its five pieces, each with the three directions and the place it is drawn at.
export function batParts(b, t) {
  const { p, x, y, z, flap, fold } = batPose(b, t), out = [['batBody', x, y, z, p]];
  for (const k of [1, -1]) {
    const wing = (a) => { const c = Math.cos(a), s = Math.sin(a); return [x.map((v, i) => k * v * c + y[i] * s), y.map((v, i) => v * c - k * x[i] * s)]; }, [ax, ay] = wing(flap), [hx, hy] = wing(flap + fold);
    out.push(['batArm', ax, ay, z, p], ['batHand', hx, hy, z, p.map((v, i) => v + ax[i] * ARM * b.size)]);
  }
  return out;
}

// The pieces as surfaces: point(u, v) for u and v from 0 to 1.
export const BODY = (u, v) => { const a = u * Math.PI * 2, y = v * 2 - 1, w = 0.027 * Math.sqrt(Math.max(0, 1 - y * y)) * (y > 0.35 ? 0.82 - 0.12 * Math.sin((y - 0.35) * 5) : 1), ear = y > 0.5 && y < 0.78 ? 0.03 * Math.max(0, Math.sin(a) - 0.45) * (Math.abs(Math.cos(a)) > 0.35 ? 1 : 0.2) : 0; return [Math.cos(a) * (w + ear * 0.5), Math.sin(a) * w * 0.9 + ear, y * 0.075]; };
const skin = (from, to, hang) => (u, v) => { const lift = hang * Math.abs(Math.sin(u * Math.PI * 2)) * 0.6; return [mix(from[2], to[2], u), 0.012 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), mix(mix(from[0], to[0], u) + lift, mix(from[1], to[1], u), v)]; };
export const WING = { batArm: skin([-0.065, 0.045, 0.02], [-0.075, 0.062, ARM], 0.03), batHand: skin([-0.075, 0.062, 0], [-0.012, 0, 0.2], 0.028) };

// The same pieces as the sixteen-byte corners the hall's sculptures use. fur and leather: the numbers of those materials.
export function batSculptures(fur, leather) {
  const make = (f, nu, nv, m, both) => {
    const pts = [], nor = [], ix = [], e = 1e-3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e)), s = [0, 1, 2].map((k) => a[k] - b[k]), t = [0, 1, 2].map((k) => c[k] - d[k]), n = [s[2] * t[1] - s[1] * t[2], s[0] * t[2] - s[2] * t[0], s[1] * t[0] - s[0] * t[1]], l = Math.hypot(...n) || 1; pts.push(p); nor.push(l > 1e-9 ? n.map((x) => x / l) : [0, 0, 1]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, q = k + nu + 1; ix.push(k, k + 1, q + 1, k, q + 1, q); } void both;
    const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))), size = lo.map((x, k) => Math.max(1e-6, hi[k] - x)), b = new ArrayBuffer(pts.length * 16), d = new DataView(b);
    pts.forEach((p, i) => { const o = i * 16; for (let k = 0; k < 3; k++) d.setUint16(o + k * 2, Math.round(((p[k] - lo[k]) / size[k]) * 65535), true); d.setUint8(o + 6, 255); const n = nor[i], s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let x = n[0] / s, y = n[1] / s; if (n[2] < 0) { const q = x; x = (1 - Math.abs(y)) * (q >= 0 ? 1 : -1); y = (1 - Math.abs(q)) * (y >= 0 ? 1 : -1); } d.setInt16(o + 8, Math.round(x * 32767), true); d.setInt16(o + 10, Math.round(y * 32767), true); d.setUint8(o + 12, m); d.setUint8(o + 15, 255); });
    return { corners: b, index: new Uint16Array(ix), lo, size };
  };
  return { batBody: make(BODY, 12, 10, fur), batArm: make(WING.batArm, 10, 3, leather), batHand: make(WING.batHand, 10, 3, leather) };
}
