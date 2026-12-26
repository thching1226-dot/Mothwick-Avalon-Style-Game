// The gatehouse in front of the game, and the walk in through it. Two round towers, a pointed gateway in four steps, a portcullis drawn
// up, oak doors, and behind them a vaulted passage that ends at the lit hall. Stone, oak and cobbles are carved as heights a few
// millimetres apart and laid over real shapes. Light is worked out once for every point of them (moon, two torches, and what comes
// from inside), so a film of the walk only has to look. The doors, and what they let through, are worked out for every picture.
// Metres: x to the right, y up, z towards whoever is standing outside. The wall is at z = 0.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
using std::max; using std::min; using std::vector;
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; } static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; } static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; } static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static inline float len(V a) { return std::sqrt(dot(a, a)); } static inline V unit(V a) { return a * (1 / max(1e-9f, len(a))); } static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float clampf(float x, float a = 0, float b = 1) { return min(b, max(a, x)); } static inline float mix(float a, float b, float t) { return a + (b - a) * t; } static inline V mix(V a, V b, float t) { return a + (b - a) * t; }
static inline float ease(float a, float b, float x) { float t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline float hyp(float a, float b) { return std::sqrt(a * a + b * b); }
static inline uint32_t hash(uint32_t x, uint32_t y, uint32_t s) { uint32_t h = x * 374761393u + y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; return h ^ (h >> 15); }
static inline float rnd(int x, int y, int s) { return (hash(x, y, s) & 0xffffff) / 16777216.f; }
static float noise(float x, float y, int s) { int ix = (int)std::floor(x), iy = (int)std::floor(y); float fx = x - ix, fy = y - iy, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); auto g = [&](int i, int j, float dx, float dy) { float a = 6.2831853f * rnd(ix + i, iy + j, s); return std::cos(a) * dx + std::sin(a) * dy; }; return 1.5f * mix(mix(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), u), mix(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), u), v); }
static float fbm(float x, float y, float f, int oct, int s, float fall = .5f) { float a = 1, o = 0, t = 0; for (int i = 0; i < oct; i++) { o += a * noise(x * f, y * f, s + i * 17); t += a; a *= fall; f *= 2.03f; } return o / t * 1.4f; }
static float vn3(V p, int s) { int ix = (int)std::floor(p.x), iy = (int)std::floor(p.y), iz = (int)std::floor(p.z); float u = p.x - ix, v = p.y - iy, w = p.z - iz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); auto g = [&](int a, int b, int c) { return rnd(ix + a, iy + b + 57 * (iz + c), s); }; return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v), mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v), w); }
struct Rng { uint32_t s; float operator()() { s = s * 1664525u + 1013904223u; uint32_t h = s; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return (h & 0xffffff) / 16777216.f; } };

// ---------------------------------------------------------------- the shapes
struct Arch { float w, sp, r; // half the width, where it starts to curve, and how wide the curve is
  float top() const { return sp + std::sqrt(r * r - (r - w) * (r - w)); }
  float at(float x, float y) const { x = std::fabs(x); return y < sp ? x - w : hyp(x + r - w, y - sp) - r; } // how far outside it a point is
  float along(float x, float y) const { float a = std::fabs(x), t = y < sp ? y : sp + std::atan2(y - sp, a + r - w) * r; return x < 0 ? -t : t; } };
static const Arch GATE{1.50f, 2.10f, 1.95f}, VAULT{1.74f, 2.25f, 2.20f}, INNER{1.02f, 2.00f, 1.45f};
static const float Z[4] = {0, -.20f, -.40f, -.60f}, E[4] = {.50f, .335f, .168f, 0}, BACK = -1.10f, HANG = -1.16f, FAR_ = -6.3f, RIB[3] = {-2.95f, -4.45f, -5.95f};
static const float CX = 5.25f, CZ = -.15f, CR = 2.70f; // the towers
static const float BY = 6.05f, BZ = .56f; // the overhang above the gate: where it starts, and how far it sticks out
static float leafAngle = 0; // how far the doors are open, in radians

enum { FLOOR, WALL, TOWL, TOWR, STEPS, TUNNEL, RIBS, END, OVER, DOORL, DOORR, GRATE, IRON, LIGHT, SKY, KINDS };
struct Map { float x0 = 0, y0 = 0, step = 1; int w = 0, h = 0, cw = 0, ch = 0; vector<float> z, g; vector<V> c; vector<float> L, I; // heights, shine (below 0: wet), colour, light that arrives straight, light that arrives by way of something else
  void make(float x, float y, float x1, float y1, float s) { x0 = x; y0 = y; step = s; w = (int)((x1 - x) / s) + 2; h = (int)((y1 - y) / s) + 2; size_t n = (size_t)w * h; z.assign(n, 0); g.assign(n, 0); c.assign(n, {0, 0, 0}); }
  inline float at(float x, float y) const { float u = clampf((x - x0) / step, 0, w - 1.01f), v = clampf((y - y0) / step, 0, h - 1.01f); int i = (int)u, j = (int)v; float a = u - i, b = v - j; const float *p = &z[(size_t)j * w + i]; return (p[0] * (1 - a) + p[1] * a) * (1 - b) + (p[w] * (1 - a) + p[w + 1] * a) * b; }
  template <class F> auto look(float x, float y, F f) const { float u = clampf((x - x0) / step, 0, w - 1.01f), v = clampf((y - y0) / step, 0, h - 1.01f); int i = (int)u, j = (int)v; float a = u - i, b = v - j; size_t k = (size_t)j * w + i; return (f(k) * (1 - a) + f(k + 1) * a) * (1 - b) + (f(k + w) * (1 - a) + f(k + w + 1) * a) * b; }
};
static Map M[KINDS];

struct Lay { float z; V c; float g; };
// Rough stone laid in rows: no two rows as high, no two stones as long, some split and packed with smaller ones.
struct Rows { vector<float> y; int s; void make(float y0, float y1, float lo, float hi, int seed) { s = seed; y = {y0}; int k = 0; while (y.back() < y1) y.push_back(y.back() + mix(lo, hi, powf(rnd(k++, 5, seed), 1.4f))); } };
static const V STONE[7] = {{.215f, .195f, .165f}, {.170f, .158f, .142f}, {.250f, .218f, .172f}, {.128f, .124f, .120f}, {.200f, .165f, .125f}, {.155f, .150f, .150f}, {.232f, .212f, .186f}};
static Lay masonry(float x, float y, const Rows &R, float shortest, float longest, float relief, int seed) {
  float wx = x + .020f * fbm(x, y, 2.6f, 3, seed + 1), wy = y + .018f * fbm(x, y, 2.1f, 3, seed + 2) + .010f * fbm(x, y, .5f, 2, seed + 3);
  int r = (int)(std::upper_bound(R.y.begin(), R.y.end(), wy) - R.y.begin()) - 1; r = max(0, min((int)R.y.size() - 2, r)); float y0 = R.y[r], y1 = R.y[r + 1], bh = (y1 - y0) / 2;
  float mean = (shortest + longest) / 2 * (.75f + .5f * rnd(r, 8, seed)), u = wx / mean + 100 + rnd(r, 3, seed); int k = (int)std::floor(u); auto cut = [&](int q) { return q + (rnd(q, r, seed + 4) - .5f) * .72f; }; float a = cut(k), b = cut(k + 1); if (u < a) { k--; b = a; a = cut(k); } else if (u > b) { k++; a = b; b = cut(k + 1); }
  float bw = (b - a) * mean / 2, cx = (u - (a + b) / 2) * mean, cy = wy - (y0 + y1) / 2; int id = k * 131 + r * 7717 + seed;
  if (rnd(id, 7, 9) < .16f && bh > .11f) { float at = (rnd(id, 8, 9) - .5f) * bh * .7f; if (cy > at) { cy -= (at + bh) / 2; bh = (bh - at) / 2; id += 5; } else { cy -= (at - bh) / 2; bh = (at + bh) / 2; } } // two thin ones in the place of one
  float r1 = rnd(id, 1, 9), r2 = rnd(id, 2, 9), r3 = rnd(id, 3, 9), r4 = rnd(id, 4, 9), round = min(.028f + .045f * r1, min(bw, bh) * .8f), gap = .009f + .010f * r3;
  float jx = std::fabs(cx + cy * (r2 - .5f) * .22f) - bw + gap + round, jy = std::fabs(cy + cx * (r4 - .5f) * .07f) - bh + gap + round, d = round - (hyp(max(jx, 0.f), max(jy, 0.f)) + min(max(jx, jy), 0.f)); // how far inside its own stone
  float swell = fbm(x + id * 3.1f, y, 3.4f, 4, seed + 31), rough = fbm(x, y, 17, 6, seed + 32, .64f), chip = ease(.15f, .75f, fbm(x, y, 7, 4, seed + 21, .6f)); d += .009f * fbm(x, y, 21, 4, seed + 22) - .030f * chip * (.3f + r2);
  float face = ease(0, .026f, d), dome = 1 - powf(clampf(1 - d / .075f), 2), pit = ease(.30f, .8f, fbm(x + id, y, 15, 4, seed + 35)) * (.25f + r3), pock = ease(.45f, .8f, fbm(x, y, 52, 3, seed + 36));
  float seam = std::fabs(fbm(x, y, .8f, 6, seed + 38, .58f)), cr = (1 - ease(0, .007f, seam)) * ease(.10f, .45f, fbm(x, y, .5f, 2, seed + 39)), lam = std::fabs(fbm(x, y * 3.4f + id, 2.2f, 4, seed + 40)), split = (1 - ease(0, .02f, lam)) * (r4 > .6f);
  float stone = relief * ((r1 - .45f) * .040f + cx * (r2 - .5f) * .10f + cy * (r3 - .5f) * .14f + .018f * dome + .017f * swell) + .0085f * rough - .013f * pit - .0045f * pock - .024f * cr - .009f * split;
  float mortar = -.022f * relief + .0055f * fbm(x, y, 34, 4, seed + 42) - .020f * ease(.0f, .6f, fbm(x, y, 1.9f, 4, seed + 41)); // washed out where the weather has got in
  Lay o; o.z = mix(mortar, max(stone, mortar - .004f), face); V c = STONE[(int)(powf(r4, 1.2f) * 6.999f)] * (.72f + .62f * r1 + .20f * swell + .34f * rough); c = mix(c, c * V{1.16f, .92f, .68f}, ease(.05f, .6f, fbm(x + id * .7f, y, 4.5f, 4, seed + 45)) * .8f); // iron in the stone
  c = c * (1 - .5f * pit) * (1 - .35f * pock) * (1 - .7f * cr) * (1 - .4f * split); V m = V{.150f, .132f, .108f} * (1 + .5f * fbm(x, y, 42, 3, seed + 43)) * (1 - .55f * ease(.0f, .6f, fbm(x, y, 1.9f, 4, seed + 41))); o.c = mix(m, c, face); o.g = .05f; return o;
}
// What centuries do to a wall: soot, rain that has run down it, algae, moss in the joints, pale rings of lichen.
static void weather(Lay &o, float x, float y, float under, int seed) { // under: how far below something that drips
  float run = ease(-.05f, .75f, noise(x * 4.2f + .7f * fbm(x, y, 1.1f, 2, seed), y * .30f, seed + 1) + .30f * noise(x * 13, y * .55f, seed + 2)) * (.45f + .5f * std::exp(-max(0.f, under) * .55f)), big = ease(-.35f, .65f, fbm(x, y, .33f, 5, seed + 3));
  o.c = o.c * (1 - .62f * run) * (1 - .48f * big); float damp = fbm(x, y, .6f, 5, seed + 4) + .55f * (1 - ease(0, 1.5f, y)) + .25f * std::exp(-max(0.f, under) * 1.8f) + (o.z < -.012f ? .13f : 0.f) - .34f, moss = ease(.18f, .46f, damp + .34f * fbm(x, y, 8, 4, seed + 5)), tuft = fbm(x, y, 85, 3, seed + 6, .75f);
  o.z += moss * (.005f + .008f * tuft); float lich = ease(.40f, .52f, fbm(x, y, 5.5f, 5, seed + 7)) * ease(.05f, .35f, fbm(x, y, .8f, 2, seed + 8)) * .6f; o.c = mix(o.c, V{.300f, .305f, .245f} * (.75f + .5f * tuft), lich * (1 - moss)); o.c = mix(o.c, V{.036f, .050f, .020f} * (1 + .9f * tuft), moss * .92f);
}
static float seg(float px, float py, float ax, float ay, float bx, float by) { float vx = bx - ax, vy = by - ay, t = clampf(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)); return hyp(px - ax - vx * t, py - ay - vy * t); }

static const float TX = 2.10f, TY = 2.62f, TZ = .42f; // the torches either side
// a carved shield over the gate, worn by the rain: a window with a briar across it
static void crest(Lay &o, float x, float y) {
  float X = x, Y = y - 4.98f, fr = max(std::fabs(X) - .52f, std::fabs(Y) - .56f); if (fr > .06f) return; float worn = .5f + .5f * fbm(x, y, 9, 4, 611), b = .010f * fbm(x, y, 13, 4, 612), h;
  h = fr > 0 ? .050f * std::sqrt(max(0.f, 1 - powf((fr - .03f) / .03f, 2))) : -.075f; float w = Y > -.02f ? .37f : .37f * std::sqrt(max(0.f, 1 - powf((Y + .02f) / .46f, 2))), sh = max(std::fabs(X) - w, Y - .40f); float s = ease(.006f, -.022f, sh + b); h = mix(h, .018f + .05f * (1 - X * X * 4), s);
  Arch A{.125f, .02f, .20f}; float a = A.at(X, Y + .14f), lead = min(std::fabs(X), min(std::fabs(Y + .06f), std::fabs(Y - .08f))); if (Y > -.27f) { h += s * .026f * ease(.012f, 0, std::fabs(a) - .016f); if (a < 0) h -= s * .018f * ease(0, .012f, lead - .006f); } float br = std::fabs(Y - .03f - X * .8f - .035f * std::sin(X * 17)); h += s * .030f * ease(.010f, 0, br - .012f);
  for (int q = -3; q <= 3; q++) { float tx = q * .095f, ty = .03f + tx * .8f + .035f * std::sin(tx * 17), sd = q & 1 ? 1 : -1; h += s * .024f * ease(.008f, 0, seg(X, Y, tx, ty, tx - .025f, ty + sd * .055f) - .007f); }
  o.z = h + .0055f * fbm(x, y, 30, 5, 613, .62f) - .012f * worn; o.c = V{.205f, .185f, .150f} * (.8f + .5f * worn) * (1 + .25f * fbm(x, y, 24, 4, 614)) * (h < -.04f ? .55f : 1); }

static Rows rowsWall, rowsTow, rowsTun;
static void carveFront() {
  rowsWall.make(-.1f, 9.6f, .13f, .36f, 700); rowsTow.make(-.1f, 12.2f, .13f, .38f, 760);
  Map &w = M[WALL]; w.make(-2.75f, -.05f, 2.75f, 9.4f, .0055f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < w.h; j++) for (int i = 0; i < w.w; i++) { float x = w.x0 + i * w.step, y = w.y0 + j * w.step; size_t k = (size_t)j * w.w + i; Lay o = masonry(x, y, rowsWall, .22f, .62f, 1, 700); crest(o, x, y); weather(o, x, y, y < BY ? BY - y : 9, 710);
    for (int q = -1; q <= 1; q += 2) { float dx = (x - q * TX + .05f * fbm(x, y, 2, 3, 65)) / .30f, dy = (y - 3.75f) / 1.0f; o.c = o.c * (1 - .80f * std::exp(-dx * dx - dy * dy) * ease(2.7f, 3.2f, y)); } // years of torch smoke
    w.z[k] = o.z; w.c[k] = o.c; w.g[k] = o.g; }
  for (int s = 0; s < 2; s++) { Map &t = M[TOWL + s]; t.make(-5.4f, -.05f, 5.4f, 12.0f, .0062f);
    #pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < t.h; j++) for (int i = 0; i < t.w; i++) { float x = t.x0 + i * t.step, y = t.y0 + j * t.step; size_t k = (size_t)j * t.w + i; Lay o = masonry(x + s * 31, y, rowsTow, .22f, .66f, 1, 760 + s); weather(o, x + s * 31, y, y < 7.7f ? 7.7f - y : 3, 770 + s); t.z[k] = o.z; t.c[k] = o.c; t.g[k] = o.g; } }
}
// dressed stone, cut to a line but not to a straight one: the steps of the gateway, the ribs, the inner arch
static Lay dressed(float t, float q, float every, int seed) {
  float ln = every, n = t / ln + 40 + .04f * fbm(t, q, 3, 2, seed); int k = (int)std::floor(n); float at = k + (rnd(k, 1, seed) - .5f) * .3f, nx = k + 1 + (rnd(k + 1, 1, seed) - .5f) * .3f; if (n < at) { k--; nx = at; at = k + (rnd(k, 1, seed) - .5f) * .3f; } else if (n > nx) { k++; at = nx; nx = k + 1 + (rnd(k + 1, 1, seed) - .5f) * .3f; }
  float e = min(n - at, nx - n) * ln - .004f, r1 = rnd(k, 2, seed), r2 = rnd(k, 3, seed), rough = fbm(t, q, 24, 5, seed + 4, .62f), chip = ease(.30f, .8f, fbm(t, q, 9, 4, seed + 5)), pit = ease(.4f, .85f, fbm(t, q, 20, 4, seed + 6)); e -= .016f * chip; float f = ease(0, .010f, e);
  Lay o; o.z = mix(-.016f, (r1 - .5f) * .010f + .0050f * rough + .007f * fbm(t + k * 5, q, 4, 3, seed + 7) - .012f * pit - .010f * chip, f); o.c = mix(V{.11f, .098f, .082f}, mix(V{.235f, .208f, .168f}, V{.180f, .160f, .134f}, r2) * (.82f + .4f * r1 + .28f * rough) * (1 - .4f * pit), f); o.g = .05f; return o; }
static void carveInside() {
  Map &a = M[STEPS]; a.make(-6.4f, -.06f, 6.4f, 1.80f, .0050f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < a.h; j++) for (int i = 0; i < a.w; i++) { float t = a.x0 + i * a.step, q = a.y0 + j * a.step; size_t k = (size_t)j * a.w + i; int row = q < .16f ? 0 : q < .53f ? 1 : q < .90f ? 2 : 3; Lay o = dressed(t + row * .13f, q, .34f, 800 + row + (t < 0 ? 10 : 0)); weather(o, t * .7f, std::fabs(t) + .2f, 9, 820); a.z[k] = o.z; a.c[k] = o.c; a.g[k] = o.g; }
  rowsTun.make(-12, 12, .20f, .36f, 830); Map &u = M[TUNNEL]; u.make(-6.0f, FAR_ - .1f, 6.0f, -1.0f, .0060f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < u.h; j++) for (int i = 0; i < u.w; i++) { float t = u.x0 + i * u.step, z = u.y0 + j * u.step; size_t k = (size_t)j * u.w + i; Lay o = masonry(z, t, rowsTun, .28f, .66f, .62f, 830); float at = std::fabs(t), soot = ease(1.8f, 5.0f, at); weather(o, z, at + .4f, 9, 840); o.c = o.c * (1 - .45f * soot) * V{1.05f, .98f, .88f}; u.z[k] = o.z; u.c[k] = o.c; u.g[k] = o.g; }
  Map &r = M[RIBS]; r.make(-6.0f, -.40f, 6.0f, 2.0f, .0060f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < r.h; j++) for (int i = 0; i < r.w; i++) { float t = r.x0 + i * r.step, q = r.y0 + j * r.step; size_t k = (size_t)j * r.w + i; Lay o = dressed(t + (int)((q + .4f) / .8f) * .2f, q, .30f, 860); o.c = o.c * (1 - .4f * ease(1.8f, 5.0f, std::fabs(t))); r.z[k] = o.z; r.c[k] = o.c; r.g[k] = o.g; }
  Map &e = M[END]; e.make(-1.9f, -.05f, 1.9f, 4.6f, .0060f); static Rows R; R.make(-.1f, 5, .18f, .34f, 880);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < e.h; j++) for (int i = 0; i < e.w; i++) { float x = e.x0 + i * e.step, y = e.y0 + j * e.step, s = INNER.at(x, y); size_t k = (size_t)j * e.w + i; Lay o = s < .30f ? dressed(INNER.along(x, y), s, .30f, 890) : masonry(x, y, R, .24f, .55f, .6f, 880); e.z[k] = o.z; e.c[k] = o.c; e.g[k] = o.g; }
}
static void carveFloor() { // cobbles outside, big worn flags within
  Map &f = M[FLOOR]; f.make(-4.2f, FAR_ - 2.5f, 4.2f, 7.6f, .0050f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < f.h; j++) for (int i = 0; i < f.w; i++) { float x = f.x0 + i * f.step, z = f.y0 + j * f.step, y, gl; V c; float in = ease(-.62f, -.66f, z);
    { float cell = .150f, u = x / cell + .30f * noise(x * 2, z * 2, 81), v = z / (cell * .80f) + .2f * noise(x * 1.3f, z * 1.7f, 80), b1 = 9, b2 = 9; int id = 0, iu = (int)std::floor(u), iv = (int)std::floor(v);
      for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) { int cu = iu + p, cv = iv + q; float ox = cu + .5f + (cv & 1) * .5f + (rnd(cu, cv, 82) - .5f) * .6f, oy = cv + .5f + (rnd(cu, cv, 83) - .5f) * .55f, d = hyp(u - ox, v - oy); if (d < b1) { b2 = b1; b1 = d; id = cu * 131 + cv; } else b2 = min(b2, d); }
      float e = b2 - b1, h = ease(0, .46f, e), r = rnd(id, 1, 84), rut = std::exp(-powf((std::fabs(x) - .78f) / .16f, 2)) * (.7f + .5f * fbm(x, z, .9f, 2, 78)); y = -.050f + .056f * std::sqrt(h) + (r - .5f) * .024f + .0035f * fbm(x, z, 40, 4, 85) + .014f * fbm(x, z, .8f, 2, 86) - .020f * rut;
      c = mix(V{.105f, .098f, .092f}, V{.060f, .058f, .060f}, r) * (1 + .5f * fbm(x, z, 22, 4, 87)); c = mix(V{.030f, .025f, .018f}, c, ease(.02f, .16f, e)); gl = -.17f * h * h; float moss = ease(.05f, .4f, fbm(x, z, 1.1f, 3, 88) + .35f * ease(.8f, 0, z)) * (1 - ease(.03f, .22f, e)); c = mix(c, V{.026f, .040f, .014f}, moss);
      float wet = ease(-.05f, .30f, fbm(x + 3, z, .62f, 4, 89) + .30f * rut), pool = -.030f; if (y < pool + .016f * wet && wet > .2f) { y = pool + .016f * wet; c = c * .30f; gl = -1; } } // rain standing between the stones
    if (in > 0) { float L = .62f, D = .46f, v = z / D + 50, rz; int r = (int)std::floor(v); float u = x / L + 50 + .5f * (r & 1) + .3f * rnd(r, 1, 95); int k = (int)std::floor(u); float ex = min(u - k, k + 1 - u) * L - .005f, ez = min(v - r, r + 1 - v) * D - .005f, e = min(ex, ez) - .010f * ease(.2f, .8f, fbm(x, z, 8, 4, 96)); float r1 = rnd(k, r, 97), r2 = rnd(k, r, 98), fc = ease(0, .012f, e); rz = .012f - .030f * std::exp(-powf(x / .62f, 2)) + (r1 - .5f) * .012f + .0035f * fbm(x, z, 16, 5, 99) + .006f * fbm(x + r1 * 9, z, 2.4f, 3, 94) - .016f * (1 - fc);
      V q = mix(V{.150f, .134f, .112f}, V{.105f, .095f, .084f}, r2) * (1 + .4f * fbm(x, z, 15, 5, 93)); q = mix(V{.040f, .034f, .026f}, q, fc); y = mix(y, rz, in); c = mix(c, q, in); gl = mix(gl, (-.07f - .20f * std::exp(-powf(x / .7f, 2))) * fc * fc, in); }
    { float sd = max(std::fabs(x) - 1.62f, std::fabs(z + .86f) - .26f); if (sd < 0) { float jn = std::fabs(std::fmod(std::fabs(x) + .35f, .70f) - .35f); y = .045f - .030f * std::exp(-powf(x / .6f, 2)) - .03f * (1 - ease(0, .03f, -sd)) + .003f * fbm(x, z, 18, 4, 92) - .010f * (1 - ease(0, .006f, jn)); c = V{.145f, .130f, .108f} * (1 + .4f * fbm(x, z, 12, 5, 91)); gl = -.22f; } } // the sill, hollowed by feet
    size_t k = (size_t)j * f.w + i; f.z[k] = y; f.c[k] = c; f.g[k] = gl; }
}
static void carveDoor() { // one leaf, from its hinge (0) to the middle; the other is this one turned round, with other knots
  for (int s = 0; s < 2; s++) { Map &d = M[DOORL + s]; d.make(-.02f, -.05f, GATE.w + .02f, 4.1f, .0026f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < d.h; j++) for (int i = 0; i < d.w; i++) { float u = d.x0 + i * d.step, y = d.y0 + j * d.step, x = GATE.w - u, edgeTop = -GATE.at(x, y); const float pw = GATE.w / 6; int k = max(0, min(5, (int)(x / pw))), id = 40 + s * 10 + k; float px = x - (k + .5f) * pw, r1 = rnd(id, 1, 3), r2 = rnd(id, 2, 3);
    float knot = 0, kx = px; for (int q = 0; q < 4; q++) { float ky = rnd(id, 10 + q, 3) * 4.2f, kp = (rnd(id, 20 + q, 3) - .5f) * pw * .7f, dx = px - kp, dy = (y - ky) * .5f, r = hyp(dx, dy); knot = max(knot, std::exp(-powf(r / .020f, 2))); kx += dx * .6f * std::exp(-powf(r / .065f, 2)); }
    float warp = .012f * noise(px * 8, y * 1.0f, 11 + id), g1 = fbm(kx + warp, y * .040f, 85, 5, 12 + id, .64f), pore = ease(.25f, .7f, noise((kx + warp) * 480, y * 8, 13 + id)), check = (1 - ease(0, .016f, std::fabs(noise((kx + warp) * 22, y * .7f, 14 + id)))) * ease(.05f, .5f, noise(px * 7 + id, y * 1.1f, 15));
    float ed = pw / 2 - .005f - std::fabs(px) + .0025f * fbm(x, y, 12, 3, 16), body = ease(0, .012f, ed), low = 1 - ease(.05f, 1.0f, y + .25f * fbm(x, y, 2, 3, 20));
    float zz = (r1 - .5f) * .010f + px * (r2 - .5f) * .05f + .0044f * g1 - .0030f * pore - .012f * check - .006f * knot; zz = mix(-.026f, zz, body); V oak = mix(V{.090f, .058f, .036f}, V{.135f, .096f, .064f}, r2) * (1 + .5f * g1 - .35f * pore); oak = mix(oak, V{.032f, .021f, .014f}, knot * .85f); oak = mix(oak, V{.125f, .118f, .106f}, .55f * ease(-.25f, .55f, fbm(x + s * 9, y, 1.1f, 4, 17))); // gone grey in the weather
    oak = oak * (1 - .75f * check) * mix(.28f, 1, body) * (1 - .55f * low); float gl = .08f, iron = 9; static const float HY[3] = {.62f, 1.78f, 2.62f};
    for (float hy : HY) { float dy = y - hy, w = mix(.058f, .030f, clampf(u / 1.25f)); iron = min(iron, max(std::fabs(dy) - w, u - 1.22f)); for (int q = -1; q <= 1; q += 2) { iron = min(iron, seg(u, dy * q, .86f, .02f, 1.02f, .11f) - .017f); float rr = hyp(u - .985f, dy * q - .150f); iron = min(iron, max(std::fabs(rr - .046f) - .014f, (u - 1.005f) - .03f)); iron = min(iron, seg(u, dy * q, .42f, .03f, .58f, .16f) - .019f); rr = hyp(u - .535f, dy * q - .200f); iron = min(iron, max(std::fabs(rr - .054f) - .015f, (u - .555f) - .035f)); } iron = min(iron, hyp((u - 1.235f) * .8f, dy) - .046f); }
    iron = min(iron, max(.045f - .075f, 9.f)); if (iron < 0 && iron == max(.045f - .075f, 9.f)) iron = 9; iron = min(iron, max(std::fabs(x - .035f) - .034f, 0.f) - .001f); { float pl = max(std::fabs(x - .19f) - .066f, std::fabs(y - 1.32f) - .115f); iron = min(iron, pl); }
    float ir = ease(.003f, -.004f, iron); if (ir > 0) { float rust = ease(-.1f, .55f, fbm(x + s * 3, y, 6, 5, 74)); zz = mix(zz, .026f + .012f * ease(0, -.03f, iron) + .0032f * fbm(x + s, y, 40, 4, 71) + .0016f * noise(x * 160, y * 160, 72), ir); oak = mix(oak, mix(V{.030f, .027f, .026f}, V{.072f, .032f, .014f}, rust) * (1 + .5f * fbm(x + s, y, 24, 3, 73)), ir); gl = mix(gl, .45f * (1 - .6f * rust), ir); }
    auto nail = [&](float nx, float ny, float r, float lift) { float q = hyp(x - nx, y - ny); if (q < r * 1.3f) { float t = std::sqrt(max(0.f, 1 - q * q / (r * r))); if (t > 0) { zz = max(zz, lift + r * .8f * t); oak = V{.040f, .034f, .031f} * (1 + .5f * noise(x * 80, y * 80, 75)); gl = .5f; } else zz -= .004f; } else { float dn = ny - y; if (dn > 0 && dn < .16f && std::fabs(x - nx) < .008f) oak = oak * (1 - .35f * (1 - dn / .16f)); } }; // and the rust that has run down from it
    for (float hy : HY) for (int q = 0; q < 7; q++) nail(GATE.w - .10f - q * .172f, hy, .016f, .036f);
    for (int r = 0; r < 16; r++) for (int q = 0; q < 6; q++) { float nx = (q + .5f) * pw + (rnd(q, r, 76 + s) - .5f) * .012f, ny = .20f + r * .235f + (rnd(q, r, 77 + s) - .5f) * .012f; bool skip = GATE.at(nx, ny) > -.07f; for (float hy : HY) skip |= std::fabs(ny - hy) < .085f; if (!skip) nail(nx, ny, .0150f, .002f); }
    { float ry = 1.21f, rr = hyp(x - .19f, y - ry), ring = std::fabs(rr - .088f) - .0135f; if (ring < 0) { zz = max(zz, .055f + .0135f * std::sqrt(max(0.f, 1 - powf((rr - .088f) / .0135f, 2)))); oak = {.055f, .048f, .043f}; gl = .7f; } nail(.19f, 1.30f, .028f, .04f); }
    (void)edgeTop; size_t n = (size_t)j * d.w + i; d.z[n] = zz; d.c[n] = {max(.004f, oak.x), max(.004f, oak.y), max(.004f, oak.z)}; d.g[n] = gl; } }
}

// ---------------------------------------------------------------- iron: a few rods and rings
struct Rod { V a, b; float ra, rb; }; struct Ring { V c; float r, t; };
static vector<Rod> rods; static vector<Ring> rings;
struct Lamp { V p; float r; }; static const Lamp LAMPS[2] = {{{-1.44f, 2.02f, -3.70f}, .5f}, {{1.44f, 2.02f, -5.20f}, .5f}}; // in the passage
static void forge() {
  auto cresset = [&](V f, V w) { // f: the foot of the flame, w: where it is let into the wall
    rods.push_back({{w.x, w.y - .16f, w.z}, {w.x, w.y + .16f, w.z}, .030f, .030f}); rods.push_back({w, f + V{0, -.20f, 0}, .016f, .014f}); rods.push_back({{w.x, w.y - .13f, w.z}, mix(w, f, .7f) + V{0, -.16f, 0}, .011f, .011f}); rods.push_back({f + V{0, -.27f, 0}, f + V{0, -.12f, 0}, .012f, .030f}); rods.push_back({f + V{0, -.13f, 0}, f + V{0, .0f, 0}, .050f, .062f});
    for (int q = 0; q < 8; q++) { float a = q * .7854f; V c{std::cos(a), 0, std::sin(a)}; rods.push_back({f + c * .046f + V{0, -.14f, 0}, f + c * .112f + V{0, .085f, 0}, .0062f, .0050f}); rods.push_back({f + c * .112f + V{0, .085f, 0}, f + c * .098f + V{0, .125f, 0}, .0050f, .0020f}); } rings.push_back({f + V{0, -.06f, 0}, .075f, .0068f}); rings.push_back({f + V{0, .035f, 0}, .100f, .0068f}); };
  for (int k = -1; k <= 1; k += 2) cresset({k * TX, TY, TZ}, {k * (TX + .03f), TY - .22f, .0f}); for (const Lamp &l : LAMPS) cresset(l.p, {l.p.x < 0 ? -VAULT.w : VAULT.w, l.p.y - .2f, l.p.z});
}
static inline float rodDist(const Rod &r, V p) { V pa = p - r.a, ba = r.b - r.a; float t = clampf(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * t) - mix(r.ra, r.rb, t); }
static float ironDist(V p) { // only asked close to a torch
  V c[4] = {{-TX, TY - .1f, .2f}, {TX, TY - .1f, .2f}, LAMPS[0].p + V{-.15f, -.12f, 0}, LAMPS[1].p + V{.15f, -.12f, 0}}; float best = 9; for (int k = 0; k < 4; k++) { float d = len(p - c[k]) - .48f; if (d > .12f) { best = min(best, d); continue; } for (size_t i = k * 21; i < (size_t)(k + 1) * 21; i++) best = min(best, rodDist(rods[i], p)); for (int i = k * 2; i < k * 2 + 2; i++) { V q = p - rings[i].c; best = min(best, hyp(hyp(q.x, q.z) - rings[i].r, q.y) - rings[i].t); } } return best; }
static const float PZ = -.84f, PY = 3.02f; // the portcullis: its plane, and how low its teeth hang
static float grateDist(V p) { float dz = p.z - PZ; if (std::fabs(dz) > .5f) return std::fabs(dz) - .1f; if (p.y < PY - .5f) return PY - p.y - .1f; float s = .236f, k = std::round(p.x / s); k = clampf(k, -7, 7); float x = p.x - k * s, up = p.y - PY, r = up < .17f ? mix(.003f, .040f, clampf(up / .17f)) : .036f; float v = up < 0 ? hyp(hyp(x, dz), up) : max(std::fabs(x), std::fabs(dz)) - r; float h = 9; for (float y : {.30f, .58f, .86f, 1.14f}) h = min(h, max(std::fabs(up - y) - .030f, std::fabs(dz - .055f) - .020f)); return min(v, h) - .004f; }

// the overhang: brackets in three steps, a wall on top of them, and gaps to drop things through
static float overDist(V p) { if (p.y < BY - .6f) return max(p.z > BZ ? hyp(BY - .1f - p.y, p.z - BZ) : BY - .1f - p.y, .02f);
  float s = .72f, k = clampf(std::round(p.x / s), -3, 3), x = std::fabs(p.x - k * s) - .165f, d = 9; for (int q = 0; q < 3; q++) { float out = BZ * (q + 1) / 3, lo = BY + q * .21f, hi = lo + .21f; float zz = p.z - out + .10f, yy = lo + .10f - p.y; float round = (zz > 0 && yy > 0) ? hyp(zz, yy) - .10f : max(p.z - out, lo - p.y); d = min(d, max(max(x, round), p.y - hi - .01f)); }
  float lo = BY + .63f; float wall = max(max(p.z - BZ, BZ - .32f - p.z), lo - p.y); float m = std::fabs(p.x - std::round(p.x / 1.3f) * 1.3f) - .40f; float top = min(p.y - (lo + 1.15f), max(p.y - (lo + 1.95f), m)); wall = max(wall, top); wall = min(wall, max(max(p.z - BZ - .05f, -.1f - p.z), std::fabs(p.y - lo - .05f) - .05f)); return min(d, wall); }

// ---------------------------------------------------------------- how far is it to the nearest thing
static inline float towTop(float u) { float m = std::fabs(u - std::round(u / 1.42f) * 1.42f) - .46f; return m < 0 ? 10.9f : 9.9f; }
static inline float leafLocal(V p, int s, float &u, float &w) { float sd = s ? 1 : -1, c = std::cos(leafAngle), n = std::sin(leafAngle), x = GATE.w - sd * p.x, z = p.z - HANG; u = x * c - z * n; w = x * n + z * c; return 0; } // u along the leaf from its hinge, w out of its face
static float dist(V p, int *id) {
  float d = p.y > .14f ? p.y - .07f : (p.y - M[FLOOR].at(p.x, p.z)) * .72f; int w = FLOOR; auto put = [&](float q, int k) { if (q < d) d = q, w = k; };
  if (p.z > BACK - .4f) {
    for (int s = 0; s < 2; s++) { float cx = s ? CX : -CX, dx = p.x - cx, dz = p.z - CZ, r = hyp(dx, dz), R = CR + .30f * clampf(1 - p.y / 1.5f); float q = (r - R) * (p.y < 1.6f ? .97f : 1); if (q < d + .1f) { if (q < .12f) { float u = std::atan2(dx, dz) * CR; q -= .0f; q = (q - M[TOWL + s].at(u, p.y)) * .62f; q = max(q, p.y - towTop(u)); // a cross-shaped slit to shoot through, and a ledge
            float su = std::fabs(u + (s ? 1.35f : -1.35f)), hole = min(max(su - .040f, std::fabs(p.y - 4.30f) - .60f), max(su - .20f, std::fabs(p.y - 4.38f) - .038f)); hole = min(hole, hyp(su, p.y - 3.68f) - .085f); q = max(q, -hole * .9f); } float led = hyp(max(r - CR - .10f, 0.f), p.y - 7.75f) - .075f; if (p.y > 7) q = min(q, max(led, r - CR - .2f)); put(q, TOWL + s); } }
    float o = GATE.at(p.x, p.y), f = p.z; if (std::fabs(p.x) < 3.4f) { float q = max(f, E[0] - o); if (q < .12f && f > -.12f) { float h = M[WALL].at(p.x, p.y); q = max(f - h, E[0] - o) * .62f; } put(max(q, p.y - 9.2f), WALL);
      if (o < .75f && p.y < 4.8f) { float st = 9; for (int k = 1; k < 4; k++) { st = min(st, max(f - Z[k], E[k] - o)); float e = o - E[k] - .030f, g = f - Z[k] + .012f; st = min(st, hyp(e, g) - .046f); } float e0 = o - E[0] - .052f; st = min(st, max(hyp(e0, f + .0f) - .062f, -(f + .06f))); st = max(st, BACK - f); if (st < .06f) { float cap = p.y < GATE.sp + .05f ? .045f * ease(GATE.sp - .20f, GATE.sp - .05f, p.y) + .030f * std::exp(-powf((p.y - GATE.sp + .24f) / .020f, 2)) + .06f * ease(.36f, .30f, p.y) : 0; st = (st - M[STEPS].at(GATE.along(p.x, p.y), (E[0] - o) - f) - cap * (o > .02f)) * .60f; } put(st, STEPS); }
      put(overDist(p) * (p.y > BY - .1f ? .9f : 1), OVER); }
    if (p.y > 2.4f && p.y < 5.4f && std::fabs(p.x) < 1.9f) put(max(grateDist(p), GATE.at(p.x, p.y) - .1f), GRATE);
  }
  if (p.z < BACK + .5f) { float t = VAULT.at(p.x, p.y), q = max(-t, p.z - BACK); if (q < .10f) q = (max(-t - M[TUNNEL].at(VAULT.along(p.x, p.y), p.z), p.z - BACK)) * .62f; put(q, TUNNEL);
    for (int k = 0; k < 3; k++) { float dz = p.z - RIB[k], a = std::fabs(dz); if (a > .9f) continue; float s = t + .15f, e = max(-s, a - .17f); if (a > .13f && s > -.04f) { float x1 = -s + .04f, x2 = a - .13f; if (x1 > 0 && x2 > 0) e = hyp(x1, x2) - .04f; } if (e < .06f) { float v = clampf(dz, -.17f, .17f) + (dz > 0 ? 1 : -1) * clampf(s, 0.f, .16f); e = (e - M[RIBS].at(VAULT.along(p.x, p.y), k * .8f + v)) * .62f; } put(e, RIBS); }
    float n = INNER.at(p.x, p.y), e = max(p.z - FAR_, -n); if (e < .08f && p.z > FAR_ - .1f) e = max(p.z - FAR_ - M[END].at(p.x, p.y), -n) * .62f; float roll = hyp(n - .03f, p.z - FAR_ - .01f) - .05f; put(min(e, roll), END); }
  if (p.z < 1.0f && p.z > -3.2f && std::fabs(p.x) < 2.2f) for (int s = 0; s < 2; s++) { float u, t; leafLocal(p, s, u, t); float x = GATE.w - u, q = max(max(-u, u - GATE.w + .0035f), std::fabs(t + .045f) - .045f); q = max(q, GATE.at(x, p.y) - .05f); q = max(q, .022f - p.y); if (q < .10f) { float h = u > 0 && u < GATE.w ? M[DOORL + s].at(u, p.y) : 0; q = max(max(max(-u, u - GATE.w + .0035f), max(t - h, -.09f - t)), max(GATE.at(x, p.y) - .05f, .022f - p.y)) * .72f; } put(q, DOORL + s); }
  put(ironDist(p), IRON); if (id) *id = w; return d;
}
struct Hit { int id; V p; float t; };
static Hit march(V o, V d, float far_, float fine = .0006f) { float t = 0; int w = 0; for (int i = 0; i < 240 && t < far_; i++) { V p = o + d * t; if (p.z < FAR_ - .25f) return {LIGHT, p, t}; if (p.y > 12.5f && d.y >= 0) return {SKY, p, t}; float q = dist(p, &w); if (q < .0007f + t * fine) return {w, p, t}; t += max(q, .0014f + t * .0004f); } return {SKY, o + d * far_, far_}; }
static bool blocked(V o, V d, float far_) { float t = .006f; for (int i = 0; i < 130 && t < far_; i++) { V p = o + d * t; if (p.z < FAR_ - .25f) return false; float q = dist(p, nullptr); if (q < .0007f) return true; if (p.y > 12.5f && d.y > 0) return false; t += max(q, .0035f + t * .0015f); } return false; }
static V normal(V p, float e) { static const V K[4] = {{1, -1, -1}, {-1, -1, 1}, {-1, 1, -1}, {1, 1, 1}}; V n{0, 0, 0}; for (V k : K) n = n + k * dist(p + k * e, nullptr); return unit(n); }
static bool place(int id, V p, float &u, float &v) { // where on its sheet of carving a point lies
  switch (id) { case FLOOR: u = p.x; v = p.z; return true; case WALL: case END: u = p.x; v = p.y; return true; case TOWL: case TOWR: u = std::atan2(p.x - (id == TOWR ? CX : -CX), p.z - CZ) * CR; v = p.y; return true; case STEPS: u = GATE.along(p.x, p.y); v = E[0] - GATE.at(p.x, p.y) - p.z; return true; case TUNNEL: u = VAULT.along(p.x, p.y); v = p.z; return true;
    case RIBS: { int k = 0; for (int q = 1; q < 3; q++) if (std::fabs(p.z - RIB[q]) < std::fabs(p.z - RIB[k])) k = q; float dz = p.z - RIB[k], s = VAULT.at(p.x, p.y) + .15f; u = VAULT.along(p.x, p.y); v = k * .8f + clampf(dz, -.17f, .17f) + (dz > 0 ? 1 : -1) * clampf(s, 0.f, .16f); return true; } } return false; }
static bool point(int id, float u, float v, V &p) { // and back: a point just off the surface, to be let down onto it
  switch (id) { case FLOOR: p = {u, .12f, v}; return true; case WALL: p = {u, v, .10f}; return v > .02f && GATE.at(u, v) > E[0]; case TOWL: case TOWR: { float a = u / CR, R = CR + .30f * clampf(1 - v / 1.5f) + .10f; p = {(id == TOWR ? CX : -CX) + R * std::sin(a), v, CZ + R * std::cos(a)}; return v > .02f && v < towTop(u); }
    case END: p = {u, v, FAR_ + .1f}; return v > .02f && INNER.at(u, v) > 0 && VAULT.at(u, v) < 0; } return false; }

// ---------------------------------------------------------------- light
static const V FIRE{1.f, .50f, .185f}, MOON{.42f, .58f, .95f}, NIGHT{.30f, .42f, .74f}, GOLD{1.f, .60f, .27f};
static const V MD{-.52f, .50f, .69f};
// the fires in the hall, seen through the inner arch: small and strong, so what they send out through the doors comes in shafts
static const V FIRES[3] = {{.10f, 2.55f, -8.8f}, {-1.05f, 2.15f, -8.1f}, {1.25f, 2.30f, -8.4f}}; static const float BURN[3] = {8.f, 3.4f, 3.0f};
// what reaches a point straight from: 0 the moon, 1 and 2 the torches outside, 3 everything within (as if the doors were not there)
static V emitter(Rng &r, float &area) { for (;;) { float x = (r() * 2 - 1) * INNER.w, y = r() * INNER.top(); if (INNER.at(x, y) < 0) { area = 5.6f; return {x, y, FAR_ - .02f}; } } }
static void direct(V p, V n, Rng &r, float out[4], int many) {
  V o = p + n * .005f; float w = 1.f / many;
  for (int m = 0; m < many; m++) {
    if (p.z > BACK) { V l = unit(V{MD.x + .03f * (r() - .5f), MD.y + .03f * (r() - .5f), MD.z}); float c = dot(n, l); if (c > 0 && !blocked(o, l, 14)) out[0] += c * w; }
    if (p.z > -1.4f) for (int k = 0; k < 2; k++) { V q{(k ? TX : -TX) + (r() - .5f) * .09f, TY + .22f + (r() - .5f) * .26f, TZ + (r() - .5f) * .09f}, l = q - o; float d = len(l); l = l * (1 / d); float c = dot(n, l); if (c <= 0) continue; float e = c / (d * d + .06f); if (e < .0006f || blocked(o, l, d - .17f)) continue; out[1 + k] += e * w; }
    { float a; V q = emitter(r, a), l = q - o; float d = len(l); l = l * (1 / d); float c = dot(n, l), k = -l.z; if (c > 0 && k > 0) { float e = c * k / (d * d) * a * .55f; if (e > .0004f && !blocked(o, l, d - .03f)) out[3] += e * w; } }
    for (int f = 0; f < 3; f++) { V q = FIRES[f] + V{(r() - .5f) * .36f, (r() - .5f) * .36f, 0}, l = q - o; float d = len(l); l = l * (1 / d); float c = dot(n, l); if (c > 0 && l.z < 0) { float s = (FAR_ - o.z) / l.z; V g = o + l * s; if (INNER.at(g.x, g.y) < 0) { float e = c / (d * d) * BURN[f] * 1.5f; if (e > .0004f && !blocked(o, l, s + .02f)) out[3] += e * w; } } }
    if (p.z < 1.5f) for (const Lamp &L : LAMPS) { V q = L.p + V{(r() - .5f) * .08f, .18f + (r() - .5f) * .2f, (r() - .5f) * .08f}, l = q - o; float d = len(l); l = l * (1 / d); float c = dot(n, l), e = c / (d * d + .06f) * L.r; if (c > 0 && e > .0008f && !blocked(o, l, d - .17f)) out[3] += e * w; } }
}
static V skyLight(V d) { return NIGHT * (.55f + .45f * clampf(d.y)) * clampf(.35f + d.y * 2); }
extern "C" void carve() { carveFront(); carveInside(); carveFloor(); carveDoor(); forge(); }
// for every carved point: let it down onto the surface, and ask what light it gets
extern "C" void bake(int id, int many) { Map &m = M[id]; if (m.w == 0) return; m.L.assign((size_t)m.w * m.h * 4, 0); leafAngle = 1.55f;
  #pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < m.h; j++) for (int i = 0; i < m.w; i++) { float u = m.x0 + i * m.step, v = m.y0 + j * m.step; V p, n; Rng r{hash(i, j, 77 + id)}; size_t k = (size_t)j * m.w + i; float out[4] = {0, 0, 0, 0};
    if (id == STEPS || id == TUNNEL || id == RIBS) { const Arch &A = id == STEPS ? GATE : VAULT; float t = std::fabs(u), sd = u < 0 ? -1 : 1, z, o; if (id == STEPS) { float q = v; if (q < -.02f) q = -.02f; float a = 0, lo = E[0]; z = 0; o = E[0]; int k2 = 1; float left = q; while (k2 < 4) { float dz = Z[k2 - 1] - Z[k2]; if (left < dz) { z = Z[k2 - 1] - left; o = lo; left = -1; break; } left -= dz; float de = lo - E[k2]; if (left < de) { z = Z[k2]; o = lo - left; left = -1; break; } left -= de; lo = E[k2]; k2++; } if (left >= 0) { z = Z[3] - left; o = 0; } (void)a; }
      else if (id == TUNNEL) { z = v; o = 0; } else { int q = min(2, max(0, (int)((v + .4f) / .8f))); float s = v - q * .8f, a = std::fabs(s); z = RIB[q] + clampf(s, -.17f, .17f); o = -.15f + max(0.f, a - .17f); }
      if (t > A.top() + 3) continue; float x, y; if (t < A.sp) { x = A.w + o; y = t; } else { float a = (t - A.sp) / A.r; x = std::cos(a) * (A.r + o) - (A.r - A.w); y = A.sp + std::sin(a) * (A.r + o); if (x < -.05f) continue; } p = {x * sd, y, z}; if (y < .01f) continue; // straight to the surface along its slope
      V g = unit({dist(p + V{.02f, 0, 0}, nullptr) - dist(p - V{.02f, 0, 0}, nullptr), dist(p + V{0, .02f, 0}, nullptr) - dist(p - V{0, .02f, 0}, nullptr), dist(p + V{0, 0, .02f}, nullptr) - dist(p - V{0, 0, .02f}, nullptr)}); p = p + g * .07f; for (int q = 0; q < 40; q++) { float d = dist(p, nullptr); if (d < .0008f) break; p = p - g * d; }
    } else { if (!point(id, u, v, p)) continue; V dn = id == FLOOR ? V{0, -1, 0} : id == WALL || id == END ? V{0, 0, -1} : unit(V{(id == TOWR ? CX : -CX) - p.x, 0, CZ - p.z}); if (id == FLOOR && (std::fabs(p.x) > (p.z < BACK ? VAULT.w : p.z < .0f ? GATE.w + .5f : 9))) continue; for (int q = 0; q < 60; q++) { float d = dist(p, nullptr); if (d < .0008f) break; p = p + dn * d; } }
    n = normal(p, .0030f); if (p.z < FAR_ - .2f) { out[3] = 6 * max(0.f, n.y); } else direct(p, n, r, out, many); for (int q = 0; q < 4; q++) m.L[k * 4 + q] = out[q]; }
}
static const float CS = .06f;
static void arrive(int id, V p, float L[4], V &c, bool more) { float u, v; L[0] = L[1] = L[2] = L[3] = 0; c = {.12f, .11f, .10f}; if (!place(id, p, u, v)) { L[0] = .02f; L[1] = L[2] = .02f; L[3] = p.z < BACK ? .3f : 0; return; } const Map &m = M[id]; int i = (int)clampf((u - m.x0) / m.step + .5f, 0, m.w - 1), j = (int)clampf((v - m.y0) / m.step + .5f, 0, m.h - 1); size_t k = (size_t)j * m.w + i; c = m.c[k]; for (int q = 0; q < 4; q++) L[q] = m.L[k * 4 + q]; if (more && !m.I.empty()) { int a = min(m.cw - 1, (int)((u - m.x0) / CS)), b = min(m.ch - 1, (int)((v - m.y0) / CS)); if (a >= 0 && b >= 0) for (int q = 0; q < 4; q++) L[q] += m.I[((size_t)b * m.cw + a) * 4 + q]; } }
// light that has been somewhere else first, and the sky. Coarser, because it is soft.
extern "C" void gather(int id, int rays, int again) { Map &m = M[id]; if (m.w == 0) return; int cw = (int)(m.w * m.step / CS) + 2, ch = (int)(m.h * m.step / CS) + 2; vector<float> I((size_t)cw * ch * 4, 0); leafAngle = 1.55f;
  #pragma omp parallel for schedule(dynamic, 2)
  for (int j = 0; j < ch; j++) for (int i = 0; i < cw; i++) { Rng r{hash(i, j, 177 + id + again * 40)}; float out[4] = {0, 0, 0, 0}; int n0 = 0; for (int s = 0; s < rays; s++) { float u = m.x0 + (i + r()) * CS, v = m.y0 + (j + r()) * CS; V p, n; bool ok; if (id == STEPS || id == TUNNEL || id == RIBS) { const Arch &A = id == STEPS ? GATE : VAULT; float t = std::fabs(u), o = id == RIBS ? -.17f : id == TUNNEL ? -.03f : max(0.f, E[0] - v * .5f) - .03f, z = id == TUNNEL ? v : id == RIBS ? RIB[min(2, max(0, (int)((v + .4f) / .8f)))] + (v - .8f * min(2, max(0, (int)((v + .4f) / .8f)))) : -v * .5f + .03f, x, y; if (t < A.sp) { x = A.w + o; y = t; } else { float a = (t - A.sp) / A.r; x = std::cos(a) * (A.r + o) - (A.r - A.w); y = A.sp + std::sin(a) * (A.r + o); } ok = x > -.05f && y > .01f; p = {u < 0 ? -x : x, y, z}; V in = unit(V{u < 0 ? 1.f : -1.f, y > A.sp ? -(y - A.sp) / max(.3f, x + .4f) : 0, id == STEPS ? .7f : 0}); n = in; }
      else { ok = point(id, u, v, p); n = id == FLOOR ? V{0, 1, 0} : id == WALL || id == END ? V{0, 0, 1} : unit(V{p.x - (id == TOWR ? CX : -CX), 0, p.z - CZ}); p = p - n * .045f; } if (!ok) continue; n0++;
      float u1 = r(), u2 = r() * 6.2831853f, sq = std::sqrt(u1); V t = unit(cross(std::fabs(n.y) < .9f ? V{0, 1, 0} : V{1, 0, 0}, n)), b = cross(n, t), d = unit(t * (sq * std::cos(u2)) + b * (sq * std::sin(u2)) + n * std::sqrt(1 - u1)); Hit h = march(p, d, 12, .002f); if (h.id == SKY) { out[0] += .30f * (.45f + .55f * clampf(d.y)) * clampf(.4f + d.y * 2); continue; } if (h.id == LIGHT) continue; float L[4]; V c; arrive(h.id, h.p, L, c, again); float a = (c.x + c.y + c.z) / 3 * 1.15f; for (int q = 0; q < 4; q++) out[q] += min(L[q], 6.f) * a; }
    for (int q = 0; q < 4; q++) I[((size_t)j * cw + i) * 4 + q] = out[q] / max(1, n0); }
  // smooth out the grain, a little
  for (int pass = 0; pass < 2; pass++) { vector<float> J = I; for (int j = 1; j < ch - 1; j++) for (int i = 1; i < cw - 1; i++) for (int q = 0; q < 4; q++) { auto g = [&](int a, int b) { return J[((size_t)(j + b) * cw + i + a) * 4 + q]; }; I[((size_t)j * cw + i) * 4 + q] = (g(0, 0) * 4 + (g(1, 0) + g(-1, 0) + g(0, 1) + g(0, -1)) * 2 + g(1, 1) + g(-1, 1) + g(1, -1) + g(-1, -1)) / 16; } }
  m.I = I; m.cw = cw; m.ch = ch; }
extern "C" long bytes(int id) { return (long)M[id].w * M[id].h; }
extern "C" void lights(int id, float *L, float *I, int *size, int put) { Map &m = M[id]; if (put == 0) { size[0] = m.L.size(); size[1] = m.I.size(); size[2] = m.cw; size[3] = m.ch; if (L) { memcpy(L, m.L.data(), m.L.size() * 4); memcpy(I, m.I.data(), m.I.size() * 4); } } else { m.L.assign(L, L + size[0]); m.I.assign(I, I + size[1]); m.cw = size[2]; m.ch = size[3]; } }

// ---------------------------------------------------------------- one picture
struct Shot { float eye[3], yaw, pitch, roll, tanh_, tanv; float leaf, time, torchL, torchR, inside, mist, flames, leaf2, shut; float eye2[3], yaw2, pitch2, roll2; }; // the second set: a moment later, for the blur of moving
struct Cam { V o, x, y, z; }; static Cam cam(const float *e, float yaw, float pitch, float roll) { V z{std::sin(yaw) * std::cos(pitch), std::sin(pitch), -std::cos(yaw) * std::cos(pitch)}, x = unit(cross(z, V{0, 1, 0})), y = cross(x, z); float c = std::cos(roll), s = std::sin(roll); return {{e[0], e[1], e[2]}, x * c + y * s, y * c - x * s, z}; }
struct Doors { float hx[2], hz, tx[2], tz; }; static Doors doors(float a) { Doors d; d.hz = HANG - .045f; for (int s = 0; s < 2; s++) { float sd = s ? 1 : -1; d.hx[s] = sd * GATE.w; d.tx[s] = sd * (GATE.w - (GATE.w - .003f) * std::cos(a)); } d.tz = d.hz - (GATE.w - .003f) * std::sin(a); return d; }
// does the way from a (outside) to b (inside) miss both leaves? Seen from above, each is a line.
static inline bool clear(const Doors &d, V a, V b) { float dx = b.x - a.x, dz = b.z - a.z; for (int s = 0; s < 2; s++) { float ex = d.tx[s] - d.hx[s], ez = d.tz - d.hz, den = dx * ez - dz * ex; if (std::fabs(den) < 1e-7f) continue; float qx = d.hx[s] - a.x, qz = d.hz - a.z, t = (qx * ez - qz * ex) / den, k = (qx * dz - qz * dx) / den; if (t > .001f && t < .999f && k > -.02f && k < 1.0f) return false; } return true; }
static inline bool through(V a, V b) { // and does it go through the gateway?
  if (a.z > 0) { float t = -a.z / (b.z - a.z); if (GATE.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) > E[0]) return false; } if (a.z > -.7f) { float t = (-.7f - a.z) / (b.z - a.z); if (GATE.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) > 0) return false; }
  if (a.z > PZ) { float t = (PZ - a.z) / (b.z - a.z), y = a.y + (b.y - a.y) * t; if (y > PY) { float x = a.x + (b.x - a.x) * t, m = std::fabs(x - std::round(x / .236f) * .236f); if (m < .036f) return false; for (float h : {.30f, .58f, .86f}) if (std::fabs(y - PY - h) < .03f) return false; } } return true; }
static inline bool inner(V a, V b) { float t = (FAR_ - a.z) / (b.z - a.z); return INNER.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) < 0; }
static float opened(const Doors &d, V p, Rng &r) { // of the light that would come out of an open gateway, how much do the doors let by?
  if (p.z < HANG - .1f) return 1; float all = 0, by = 0; for (int i = 0; i < 6; i++) { V q; float w; if (i < 3) { q = {((i + r()) / 3 * 2 - 1) * .9f, .4f + 2.4f * r(), FAR_}; w = 1; } else { q = FIRES[i - 3] + V{(r() - .5f) * .36f, (r() - .5f) * .36f, 0}; w = inner(p, q) ? BURN[i - 3] * .42f : 0; } if (!through(p, q)) w *= .02f; all += w; if (clear(d, p, q)) by += w; } return all > 0 ? by / all : 0; }
static float shine(V n, V v, V l, float rough) { V h = unit(v + l); float nh = max(0.f, dot(n, h)), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1) + 1; return a2 / (3.14159f * d * d + 1e-5f) * .25f; }
static V within(V o, V d, const Shot &s) { // looking on into the hall: too bright to make anything out
  float t = (FAR_ - .02f - o.z) / d.z; V p = o + d * t; V c{0, 0, 0}; for (int f = 0; f < 3; f++) { V q = FIRES[f] - o; float b = dot(q, d), h = len(q - d * b); c = c + mix(FIRE, V{1.f, .80f, .52f}, ease(.9f, .1f, h)) * (BURN[f] * (.30f * std::exp(-h * h * 1.1f) + 1.9f * std::exp(-h * h * 16.f))); } // smoke lit by each fire
  V q = o + d * ((-9.6f - o.z) / d.z); float haze = fbm(q.x + s.time * .06f, q.y - s.time * .05f, .8f, 4, 970); c = c + GOLD * V{1.f, .92f, .82f} * (1.55f * (.80f + .5f * haze) * (.35f + .65f * ease(-.4f, 1.6f, q.y))); return c * s.inside; }
static V sky(V d) { float e = clampf(d.y * 1.3f), n = fbm(d.x / (d.y + .25f), -d.z / (d.y + .25f), 1.3f, 5, 990), cl = ease(-.10f, .55f, n); V c = mix(V{.010f, .015f, .030f}, V{.004f, .007f, .017f}, e); c = mix(c, V{.022f, .030f, .050f}, cl * .8f); int a = (int)std::floor(d.x * 260), b = (int)std::floor(d.y * 260); if (rnd(a, b, 991) > .996f) c = c + V{.10f, .12f, .16f} * (1 - cl) * rnd(a, b, 992); return c; }
static V surface(const Hit &h, V d, const Shot &s, const Doors &D, Rng &r, int depth) {
  if (h.id == SKY) return sky(d); if (h.id == LIGHT) return within(h.p - d * h.t, d, s); V n = normal(h.p, max(.0026f, h.t * .0009f)), v = d * -1.f; float u = 0, w = 0, L[4] = {0, 0, 0, 0}, g = .05f; V c{.1f, .1f, .1f}, extra{0, 0, 0};
  if (place(h.id, h.p, u, w)) { const Map &m = M[h.id]; float q[4]; c = m.look(u, w, [&](size_t k) { return m.c[k]; }); g = m.look(u, w, [&](size_t k) { return m.g[k]; }); for (int k = 0; k < 4; k++) q[k] = m.look(u, w, [&](size_t i) { return m.L[i * 4 + k]; });
    float a = clampf((u - m.x0) / CS - .5f, 0, m.cw - 1.01f), b = clampf((w - m.y0) / CS - .5f, 0, m.ch - 1.01f); int i = (int)a, j = (int)b; a -= i; b -= j; const float *I = &m.I[((size_t)j * m.cw + i) * 4]; int up = m.cw * 4; float hollow = 1; if (h.id != FLOOR) { float z0 = m.z[(size_t)clampf((w - m.y0) / m.step, 0, m.h - 1) * m.w + (size_t)clampf((u - m.x0) / m.step, 0, m.w - 1)]; hollow = clampf(.45f + (z0 + .028f) * 16, .30f, 1.1f); } else hollow = clampf(.45f + (h.p.y + .045f) * 9, .35f, 1.1f);
    for (int k = 0; k < 4; k++) L[k] = q[k] + ((I[k] * (1 - a) + I[4 + k] * a) * (1 - b) + (I[up + k] * (1 - a) + I[up + 4 + k] * a) * b) * hollow; }
  else { // doors, iron, brackets: asked afresh
    float q[4] = {0, 0, 0, 0}; bool door = h.id == DOORL || h.id == DOORR; if (door) { float uu, ww; leafLocal(h.p, h.id - DOORL, uu, ww); const Map &m = M[h.id]; c = m.look(uu, h.p.y, [&](size_t k) { return m.c[k]; }); g = m.look(uu, h.p.y, [&](size_t k) { return m.g[k]; }); c = c * V{.60f, .66f, .74f}; if (ww < -.02f) c = {.055f, .042f, .031f}; }
    else if (h.id == OVER) { const Map &m = M[WALL]; c = m.look(clampf(h.p.x * .9f + h.p.z, -2.7f, 2.7f), h.p.y + .8f, [&](size_t k) { return m.c[k]; }) * .75f; } else if (h.id == GRATE) c = V{.040f, .033f, .028f}, g = .3f; else c = V{.030f, .026f, .024f}, g = .5f;
    float night = ease(-2.7f, -1.25f, h.p.z); if (night > 0) { for (int k = r() < .5f, once = 1; once; once = 0) { V l = V{k ? TX : -TX, TY + .22f, TZ} - h.p; float e = len(l); l = l * (1 / e); float cs = dot(n, l); if (cs <= 0) continue; V jl = l + V{(r() - .5f) * .09f, (r() - .5f) * .2f, 0} * (1 / e); if (h.id != IRON && blocked(h.p + n * .008f, unit(jl), e - .2f)) continue; q[1 + k] += 2 * cs / (e * e + .06f); extra = extra + FIRE * (g * shine(n, v, l, .38f) * cs / (e * e + .06f) * 4.8f * (k ? s.torchR : s.torchL)); } if (h.id == OVER) { V l = unit(MD); float cs = dot(n, l); if (cs > 0 && !blocked(h.p + n * .008f, l, 12)) q[0] += cs; q[0] += .10f * (.6f + .4f * n.y); q[1] += .012f * max(0.f, .5f - n.y); q[2] += .012f * max(0.f, .5f - n.y); } else { V l = unit(MD); float cs = dot(n, l); if (cs > 0 && !blocked(h.p + n * .008f, l, 12)) { q[0] += cs; extra = extra + MOON * (g * shine(n, v, l, .42f) * cs * .5f); } q[0] += .42f; q[1] += .13f; q[2] += .13f; } }
    { V o = h.p + n * .01f; for (int k = 0; k < 4; k++) { V t = k < 2 ? V{(r() * 2 - 1) * .95f, .3f + 2.4f * r(), FAR_} : FIRES[(k - 2) * (1 + (r() > .5f))] + V{(r() - .5f) * .36f, (r() - .5f) * .36f, 0}, l = t - o; float e = len(l); l = l * (1 / e); float cs = dot(n, l); if (l.z >= 0) continue; if (h.p.z > HANG && !through(o, t)) continue; if (k > 1 && !inner(o, t)) continue; bool mine = door; if (mine) { float uu, ww; leafLocal(o + l * .03f, h.id - DOORL, uu, ww); if (ww < 0 && ww > -.09f && uu > 0 && uu < GATE.w) continue; if (ww > 0 && cs <= 0) continue; } if (!door && !clear(D, o, t)) continue; if (door && h.p.z > HANG - .2f && dot(n, V{0, 0, -1}) < -.8f) continue; float p = k < 2 ? 5.6f * .55f / (e * e) * -l.z : 11.f / (e * e); q[3] += max(cs, 0.f) * p * .5f; extra = extra + GOLD * (g * shine(n, v, l, .40f) * max(cs, 0.f) * p * 1.6f * s.inside); } for (const Lamp &K : LAMPS) { V l = K.p + V{0, .18f, 0} - o; float e = len(l); l = l * (1 / e); float cs = dot(n, l); if (cs > 0 && (h.p.z < HANG - .05f)) q[3] += cs / (e * e + .06f) * K.r; } if (h.p.z < HANG - .05f) q[3] += .10f; }
    if (h.id == IRON) { float m = max(extra.x, max(extra.y, extra.z)); extra = extra * (.5f / (.5f + m)); } for (int k = 0; k < 3; k++) q[k] *= night; for (int k = 0; k < 4; k++) L[k] = q[k]; }
  float open = h.id == GRATE || h.id == DOORL || h.id == DOORR || h.id == IRON || h.id == OVER ? 1 : opened(D, h.p, r); if (h.p.z > HANG) L[3] *= open * mix(1.f, h.id == FLOOR ? 13.f : 4.f, ease(-1.0f, .6f, h.p.z)); V o = c * (MOON * (L[0] * .20f) + FIRE * ((L[1] * s.torchL + L[2] * s.torchR) * 1.35f) + GOLD * (L[3] * 1.5f * s.inside)) + extra;
  if (h.id == FLOOR && depth == 0) { // wet stone and standing water give back what is above them
    float wet = -g, f = .025f + .975f * powf(1 - clampf(dot(n, v)), 5), pool = wet > .9f, ask = pool ? 1.f : clampf(f * wet * 14, .12f, 1.f); if (r() > ask) return o; V m = pool ? unit(V{n.x * .08f + .012f * std::sin(h.p.x * 40 + s.time * 3), 1, n.z * .08f + .012f * std::sin(h.p.z * 37 - s.time * 2.6f)}) : unit(normal(h.p, .020f + h.t * .0012f) + V{(r() - .5f), (r() - .5f), (r() - .5f)} * .34f); V rd = d - m * (2 * dot(d, m)); if (rd.y > .02f && wet > .03f) { Hit q = march(h.p + m * .012f, rd, 16, .003f); V b = surface(q, rd, s, D, r, 1); float top = max(b.x, max(b.y, b.z)); if (top > 7) b = b * (7 / top); b = b * (1 / ask); o = o * (1 - f * wet) + b * (min(1.f, f * (pool ? 1.6f : 1.2f)) * (pool ? 1.f : wet * 1.7f)); } }
  return o;
}
// a flame, as fuel burning in moving air: hot and yellow low down, breaking into tongues that go out
static V flame(V o, V d, float end, V at, float t, float big, int seed) { V q = at + V{0, .19f * big, 0} - o; float b = dot(q, d); if (b < 0) return {0, 0, 0}; if (len(q - d * b) > .40f * big) return {0, 0, 0}; float a = b - .20f * big, e = min(end, b + .20f * big), dt = .40f * big / 18; V sum{0, 0, 0};
  for (float k = a + dt * .5f; k < e; k += dt) { V p = (o + d * k - at) * (1 / big); float y = p.y; if (y < -.03f || y > .62f) continue; float bend = .05f * std::sin(t * 2.1f + seed) * y * 2; V w{(p.x - bend) * 9, y * 6.5f - t * 3.6f, p.z * 9}; float n1 = vn3(w, seed) - .5f, n2 = vn3(w * 2.1f + V{0, -t * 1.6f, 0}, seed + 1) - .5f, n3 = vn3(w * 4.3f + V{3, -t * 2.6f, 0}, seed + 2) - .5f; float x = p.x - bend + n1 * .16f * ease(.02f, .35f, y), z = p.z + n2 * .13f * ease(.02f, .35f, y), rr = hyp(x, z), R = .088f * std::sqrt(clampf((y + .03f) / .07f)) * powf(clampf(1 - y / .56f), .72f) * (1 + n2 * 1.1f + n3 * .8f * ease(0, .3f, y)); float f = clampf(1 - rr / max(.004f, R)); f = f * f * (3 - 2 * f) * (1 - .55f * ease(.12f, .5f, y + n2 * .2f)); if (f <= 0) continue; V col = mix(V{1.f, .30f, .045f}, V{1.f, .70f, .30f}, ease(.10f, .75f, f)); sum = sum + col * (f * 92 * dt / .02f * .02f * (1 - .35f * ease(.30f, .0f, y) * ease(.7f, 1.f, f))); } return sum; }
extern "C" void frame(const Shot *S, int w, int h, int spp, int seed, float *out, float *far_) { const Shot &s = *S; leafAngle = s.leaf;
  #pragma omp parallel for schedule(dynamic, 2)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { V sum{0, 0, 0}; Rng r{hash(i, j, 7 + seed * 131)}; float nearest = 99;
    for (int k = 0; k < spp; k++) { float n = k + (float)(seed % 1024) * spp, jx = (rnd(i, j, 5) + n * .7548777f), jy = (rnd(i, j, 6) + n * .5698403f), tm = (k + rnd(i, j, 8 + seed)) / spp; jx -= std::floor(jx); jy -= std::floor(jy); float e[3]; for (int q = 0; q < 3; q++) e[q] = mix(s.eye[q], s.eye2[q], tm); Cam c = cam(e, mix(s.yaw, s.yaw2, tm), mix(s.pitch, s.pitch2, tm), mix(s.roll, s.roll2, tm)); float px = ((i + jx) / w * 2 - 1) * s.tanh_, py = (1 - (j + jy) / h * 2) * s.tanv; V d = unit(c.x * px + c.y * py + c.z), o = c.o; Doors D = doors(s.leaf);
      Hit a = march(o, d, 40); V col = surface(a, d, s, D, r, 0); float end = a.t; nearest = min(nearest, a.t); if (a.id == LIGHT) end = min(end, (FAR_ - .02f - o.z) / d.z);
      // the air: damp outside, smoky within. Light from the hall comes down it in shafts.
      { float far_ = min(end, 11.f), n = 8, dt = far_ / n; V air{0, 0, 0}; float m = 0; for (int q = 0; q < n; q++) { float t = (q + r()) * dt; V p = o + d * t; if (p.y < 0) break; V l; float e, g = 0; float thick = .55f + .9f * vn3(V{p.x * 1.3f + s.time * .10f, p.y * 1.5f - s.time * .05f, p.z * .9f + s.time * .22f}, 40); for (int z = 0; z < 4; z++) { V b = z < 1 ? V{(r() * 2 - 1) * .95f, .3f + 2.5f * r(), FAR_} : FIRES[z - 1] + V{(r() - .5f) * .20f, (r() - .5f) * .20f, 0}; l = b - p; if (l.z > -.05f) continue; if (z && !inner(p, b)) continue; if (p.z > PZ && !through(p, b)) continue; if (p.z > HANG - 1.7f && !clear(D, p, b)) continue; e = len(l); l = l * (1 / e); float mu = dot(l, d), ph = .25f + 1.05f * powf(clampf(mu), 6) + 2.0f * powf(clampf(mu), 40); g += (z < 1 ? 1.5f * -l.z : BURN[z - 1] * 1.5f) / (e * e + 1) * ph; } m += g * thick * (p.z > HANG ? 2.3f : .75f); }
        air = GOLD * (m * dt * .052f * s.mist * s.inside); auto glow = [&](V at, float k2) { V q = at - o; float b = dot(q, d), hh = std::sqrt(max(dot(q, q) - b * b, 1e-4f)); return (std::atan((end - b) / hh) + std::atan(b / hh)) / (hh + .06f) * k2; }; air = air + FIRE * ((glow({-TX, TY + .22f, TZ}, s.torchL) + glow({TX, TY + .22f, TZ}, s.torchR)) * .0085f * s.mist); if (o.z < 1 || s.leaf > .25f) for (const Lamp &L : LAMPS) air = air + FIRE * (glow(L.p + V{0, .18f, 0}, .5f) * .006f * s.mist * (o.z < HANG || a.p.z < HANG)); col = col * std::exp(-end * .012f) + V{.0035f, .0052f, .0095f} * (1 - std::exp(-end * .09f)) + air; }
      if (s.flames > 0) { col = col + flame(o, d, end, {-TX, TY + .01f, TZ}, s.time, 1, 21) * (s.flames * s.torchL) + flame(o, d, end, {TX, TY + .01f, TZ}, s.time + 7, 1, 31) * (s.flames * s.torchR); } for (int q = 0; q < 2; q++) if (a.p.z < BACK) col = col + flame(o, d, end, LAMPS[q].p + V{0, .01f, 0}, s.time + 3 + q * 5, .85f, 41 + q * 10);
      float top = max(col.x, max(col.y, col.z)); if (top > 30) col = col * (30 / top); sum = sum + col; }
    float *p = out + ((size_t)j * w + i) * 3; p[0] = sum.x / spp; p[1] = sum.y / spp; p[2] = sum.z / spp; if (far_) far_[(size_t)j * w + i] = nearest; }
}
// Carry what the last pictures knew over to this one: find where each point was a moment ago, and trust it as far as it still fits its surroundings.
static inline V squash(V c) { return c * (1 / (1 + max(c.x, max(c.y, c.z)))); } static inline V unsquash(V c) { return c * (1 / max(.004f, 1 - max(c.x, max(c.y, c.z)))); }
extern "C" void settle(const Shot *A, const float *before, const Shot *B, const float *now, const float *far_, int w, int h, float keep, float *out) {
  Cam a = cam(A->eye, A->yaw, A->pitch, A->roll), b = cam(B->eye, B->yaw, B->pitch, B->roll); auto get = [&](const float *q, int i, int j) { i = max(0, min(w - 1, i)); j = max(0, min(h - 1, j)); const float *p = q + ((size_t)j * w + i) * 3; return squash({p[0], p[1], p[2]}); };
  #pragma omp parallel for schedule(static)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { V m{0, 0, 0}, q{0, 0, 0}, c = get(now, i, j); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { V v = get(now, i + x, j + y); m = m + v; q = q + v * v; } m = m * (1 / 9.f); q = q * (1 / 9.f) - m * m; V sd{std::sqrt(max(q.x, 0.f)), std::sqrt(max(q.y, 0.f)), std::sqrt(max(q.z, 0.f))};
    float px = ((i + .5f) / w * 2 - 1) * B->tanh_, py = (1 - (j + .5f) / h * 2) * B->tanv; V d = unit(b.x * px + b.y * py + b.z), p = b.o + d * far_[(size_t)j * w + i] - a.o; float z = dot(p, a.z), u = (dot(p, a.x) / z / A->tanh_ + 1) * .5f * w - .5f, v = (1 - dot(p, a.y) / z / A->tanv) * .5f * h - .5f, k = keep; if (z < .1f || u < 0 || v < 0 || u > w - 1 || v > h - 1) k = 0; V o = c;
    if (k > 0) { int x = (int)std::floor(u), y = (int)std::floor(v); float fx = u - x, fy = v - y; auto cub = [](float t, float *g) { g[0] = t * (-.5f + t * (1 - .5f * t)); g[1] = 1 + t * t * (-2.5f + 1.5f * t); g[2] = t * (.5f + t * (2 - 1.5f * t)); g[3] = t * t * (-.5f + .5f * t); }; float gx[4], gy[4]; cub(fx, gx); cub(fy, gy); V s{0, 0, 0}; for (int n = 0; n < 4; n++) for (int e = 0; e < 4; e++) s = s + get(before, x + e - 1, y + n - 1) * (gx[e] * gy[n]);
      float wide = 1.35f; V lo = m - sd * wide, hi = m + sd * wide; s = {clampf(s.x, lo.x, hi.x), clampf(s.y, lo.y, hi.y), clampf(s.z, lo.z, hi.z)}; o = c * (1 - k) + s * k; }
    V e = unsquash({max(o.x, 0.f), max(o.y, 0.f), max(o.z, 0.f)}); float *t = out + ((size_t)j * w + i) * 3; t[0] = e.x; t[1] = e.y; t[2] = e.z; }
}
// One torch flame, seen square on, for the front page. at: the moment, in seconds; it covers W by H metres from a little under the fuel.
extern "C" void torch(float at, int seed, int w, int h, float W, float H, float low, int spp, float *out) {
  #pragma omp parallel for schedule(dynamic, 2)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { V sum{0, 0, 0}; Rng r{hash(i, j, 3)}; for (int k = 0; k < spp; k++) { V o{((i + r()) / w - .5f) * W, H - low - (j + r()) / h * H, 2}; sum = sum + flame(o, {0, 0, -1}, 9, {0, .01f, 0}, at, 1, seed); } float *p = out + ((size_t)j * w + i) * 3; p[0] = sum.x / spp; p[1] = sum.y / spp; p[2] = sum.z / spp; }
}
