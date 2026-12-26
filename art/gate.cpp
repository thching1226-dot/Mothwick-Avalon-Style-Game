// The castle gate on the front page. Stone, oak and cobbles are carved as heights a couple of millimetres apart,
// briars, torches and the portcullis as solid shapes, and light is then sent through the lot: two torches, a moon, and what bounces between.
// Metres; x to the right, y up, z towards whoever is standing outside. The wall is at z = 0 and the doors hang behind it.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
using std::max; using std::min; using std::vector;
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; } static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; } static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; } static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static float len(V a) { return std::sqrt(dot(a, a)); } static V unit(V a) { return a * (1 / max(1e-9f, len(a))); } static V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static float clampf(float x, float a = 0, float b = 1) { return min(b, max(a, x)); } static float mix(float a, float b, float t) { return a + (b - a) * t; } static V mix(V a, V b, float t) { return a + (b - a) * t; }
static float ease(float a, float b, float x) { float t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static uint32_t hash(uint32_t x, uint32_t y, uint32_t s) { uint32_t h = x * 374761393u + y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; h *= 2654435761u; return h ^ (h >> 15); }
static float rnd(int x, int y, int s) { return (hash(x, y, s) & 0xffffff) / 16777216.f; }
static float noise(float x, float y, int s) { int ix = (int)std::floor(x), iy = (int)std::floor(y); float fx = x - ix, fy = y - iy, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); auto g = [&](int i, int j, float dx, float dy) { float a = 6.2831853f * rnd(ix + i, iy + j, s); return std::cos(a) * dx + std::sin(a) * dy; }; return 1.5f * mix(mix(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), u), mix(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), u), v); }
static float fbm(float x, float y, float f, int oct, int s, float fall = .5f) { float a = 1, o = 0, t = 0; for (int i = 0; i < oct; i++) { o += a * noise(x * f, y * f, s + i * 17); t += a; a *= fall; f *= 2.03f; } return o / t * 1.4f; }

// ---------------------------------------------------------------- the shape of the arch
static const float OW = 1.05f, SP = 3.1f, AR = 1.983f, DOOR = -.86f; // half the opening, where the arch springs from, its radius, how deep the doors hang
static float arch(float x, float y) { x = std::fabs(x); return y < SP ? x - OW : std::hypot(x + AR - OW, y - SP) - AR; } // how far outside the opening
static float along(float x, float y) { x = std::fabs(x); return y < SP ? y : SP + std::atan2(y - SP, x + AR - OW) * AR; }

struct Mat { V c; float gloss, rough; }; // colour, how much it shines, how blurred the shine is
struct Field { float x0, y0, step; int w, h; vector<float> z; vector<V> c; vector<float> g;
  void make(float x, float y, float x1, float y1, float s) { x0 = x; y0 = y; step = s; w = (int)((x1 - x) / s) + 2; h = (int)((y1 - y) / s) + 2; z.assign((size_t)w * h, 0); c.assign((size_t)w * h, {0, 0, 0}); g.assign((size_t)w * h, 0); }
  inline float at(float x, float y) const { float u = clampf((x - x0) / step, 0, w - 1.01f), v = clampf((y - y0) / step, 0, h - 1.01f); int i = (int)u, j = (int)v; float a = u - i, b = v - j; const float *p = &z[(size_t)j * w + i]; return (p[0] * (1 - a) + p[1] * a) * (1 - b) + (p[w] * (1 - a) + p[w + 1] * a) * b; }
  Mat mat(float x, float y) const { int i = (int)clampf((x - x0) / step + .5f, 0, w - 1), j = (int)clampf((y - y0) / step + .5f, 0, h - 1); size_t k = (size_t)j * w + i; return {c[k], std::fabs(g[k]), g[k] < 0 ? .16f : .42f}; } };
static Field wall, door, ground;

static float bump(float s, float at, float r, float z) { float d = (s - at) / r; return d * d < 1 ? z + r * std::sqrt(1 - d * d) : -9; } // a round moulding
static void carveWall() {
  wall.make(-7, -.05f, 7, 7.6f, .0028f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < wall.h; j++) for (int i = 0; i < wall.w; i++) {
    float x = wall.x0 + i * wall.step, y = wall.y0 + j * wall.step, s = arch(x, y), t = along(x, y), wx = x + .012f * fbm(x, y, 2.2f, 2, 1), wy = y + .010f * fbm(x, y, 1.7f, 2, 2); int side = x < 0;
    float cx, cy, bw, bh, z = 0; int id; bool cut = s < .43f, tower = std::fabs(x) > 2.95f && std::fabs(x) < 5.45f;
    if (cut) { // the ring of wedge-shaped stones round the opening
      int k = (int)std::floor(t / .335f), o = s < .125f ? 0 : s < .235f ? 1 : s < .32f ? 2 : 3; float ln = .335f, off = o * .165f; k = (int)std::floor((t + off) / ln); cx = 0; cy = t + off - (k + .5f) * ln; bw = 9; bh = ln / 2; id = 5000 + side * 1000 + o * 200 + k;
    } else { // courses of squared stone, no two the same length
      float ch = .36f; int r = (int)std::floor(wy / ch); float yy = wy - (r + .5f) * ch, u = wx + 40 + (rnd(r, 3, 1) - .5f) * .5f; const float unit_ = .62f; int k = (int)std::floor(u / unit_); float a = k * unit_ + (rnd(k, r, 4) - .5f) * .30f, b = (k + 1) * unit_ + (rnd(k + 1, r, 4) - .5f) * .30f;
      if (u < a) { k--; b = a; a = k * unit_ + (rnd(k, r, 4) - .5f) * .30f; } else if (u > b) { k++; a = b; b = (k + 1) * unit_ + (rnd(k + 1, r, 4) - .5f) * .30f; } cx = u - (a + b) / 2; cy = yy; bw = (b - a) / 2; bh = ch / 2; id = r * 97 + k * 7919;
    }
    float r1 = rnd(id, 1, 9), r2 = rnd(id, 2, 9), r3 = rnd(id, 3, 9), r4 = rnd(id, 4, 9), R = .018f + .02f * r1, jx = cut ? -9 : std::fabs(cx) - bw + .007f + R, jy = std::fabs(cy) - bh + .007f + R, d = R - (std::hypot(max(jx, 0.f), max(jy, 0.f)) + min(max(jx, jy), 0.f)); // how far inside its own stone
    float chips = ease(.25f, .7f, fbm(x, y, 9, 4, 21, .55f)); d += .006f * fbm(x, y, 26, 3, 22) - .022f * chips * (.4f + r2); float face = ease(0, .020f, d);
    float swell = fbm(x + id * 3.1f, y, 3.2f, 3, 31), rough = fbm(x, y, 26, 5, 32, .60f), fine = fbm(x, y, 170, 2, 33), pit = ease(.36f, .75f, fbm(x + id, y, 21, 3, 35)) * (.3f + r3), pock = ease(.5f, .8f, fbm(x, y, 60, 2, 36));
    float an = r4 * 3, tool = std::sin((x * std::cos(an) + y * std::sin(an)) * 330 + 4 * fbm(x, y, 9, 2, 37)) * ease(.35f, .8f, r2) * (1 - pit); // the mason's chisel
    float crack = std::fabs(fbm(x, y, .7f, 6, 38, .56f)), cr = (1 - ease(0, .006f, crack)) * ease(.05f, .4f, fbm(x, y, .6f, 2, 39)); float amp = cut ? .5f : 1;
    float stone = amp * ((r1 - .5f) * .022f + cx * (r2 - .5f) * .03f + cy * (r3 - .5f) * .04f + .010f * swell) + .0048f * rough + .0012f * fine + .0011f * tool - .014f * pit * amp - .004f * pock - .02f * cr;
    float mortar = -.016f + .004f * fbm(x, y, 40, 3, 42) - .010f * ease(.1f, .6f, fbm(x, y, 2.4f, 3, 41));
    // the arch steps back into the wall, each step with a round roll along its edge
    float base = 0; if (s >= 0 && s < .43f) { static const float Z[4] = {-.44f, -.30f, -.16f, .055f}; float zz = s < .125f ? Z[0] : s < .235f ? Z[1] : s < .32f ? Z[2] : Z[3]; zz = max(zz, bump(s, .040f, .038f, Z[0] + .010f)); zz = max(zz, bump(s, .164f, .036f, Z[1] + .010f)); zz = max(zz, bump(s, .268f, .030f, Z[2] + .012f)); if (s > .32f) zz = mix(Z[3] + .035f * std::sin((s - .32f) / .11f * 3.14159f), 0, ease(.405f, .43f, s)); base = zz;
      float cap = y < SP + .02f && s < .345f ? ease(SP - .21f, SP - .06f, y) * (1 - ease(SP + .0f, SP + .02f, y)) + .55f * std::exp(-powf((y - SP + .235f) / .018f, 2)) : 0; if (cap > 0) base += cap * .055f; float foot = (1 - ease(.30f, .36f, y)) * (s < .36f); base += foot * .05f + .02f * std::exp(-powf((y - .37f) / .02f, 2)) * (s < .36f); }
    if (tower) { float c = 4.2f, q = (std::fabs(x) - c) / 1.25f; base += .95f * max(0.f, 1 - q * q); float sx = std::fabs(std::fabs(x) - c), slit = max(sx - .045f, std::fabs(y - 4.1f) - .62f), bar = max(sx - .21f, std::fabs(y - 4.2f) - .045f), hole = min(slit, bar); base -= .5f * (1 - ease(-.012f, .0f, hole)) ; }
    if (y > 6.02f && y < 6.30f && !cut) base += .085f * ease(6.02f, 6.05f, y) * (1 - ease(6.17f, 6.30f, y)); // a ledge that throws the rain clear
    base += .10f * (1 - ease(.42f, .56f, y)) * !cut;
    z = base + mix(mortar, max(stone, mortar - .004f), face);
    float damp = fbm(x, y, .55f, 4, 51) + .45f * (1 - ease(0, 1.6f, y)) + .35f * std::exp(-powf((y - 6.27f) / .06f, 2)) + .15f * (1 - face) - .43f, moss = ease(.20f, .42f, damp + .28f * fbm(x, y, 9, 3, 52)), tuft = fbm(x, y, 90, 3, 53, .75f); z += moss * (.006f + .008f * tuft);
    wall.z[(size_t)j * wall.w + i] = s < -.004f ? -3.f : z;
    static const V STONE[5] = {{.205f, .185f, .165f}, {.175f, .160f, .150f}, {.235f, .205f, .170f}, {.145f, .140f, .142f}, {.190f, .160f, .135f}}; V c = STONE[(int)(r4 * 4.999f)] * (1 + .30f * (r1 - .5f) + .20f * swell + .22f * rough + .10f * fine); if (cut) c = mix(c, V{.250f, .222f, .186f}, .55f);
    c = c * (1 - .45f * pit) * (1 - .35f * pock) * (1 - .6f * cr); c = mix(V{.165f, .150f, .130f} * (1 + .4f * fbm(x, y, 60, 2, 43)), c, face); float run = ease(.05f, .7f, noise(x * 5 + .6f * fbm(x, y, 1.2f, 2, 65), y * .45f, 66)) * .45f, soot = ease(-.2f, .7f, fbm(x, y, .4f, 4, 64)) * .35f; c = c * (1 - run) * (1 - soot);
    for (int k = -1; k <= 1; k += 2) { float dx = (x - k * 1.55f) / .26f, dy = (y - 4.95f) / .75f; c = c * (1 - .72f * std::exp(-dx * dx - dy * dy) * (y > 4.3f)); } // years of torch smoke
    float lich = ease(.40f, .50f, fbm(x, y, 6.5f, 4, 67)) * ease(.0f, .3f, fbm(x, y, .7f, 2, 68)) * .55f; c = mix(c, V{.31f, .32f, .235f} * (.8f + .4f * rough), lich * face); c = mix(c, V{.050f, .078f, .026f} * (1 + .9f * tuft), moss);
    wall.c[(size_t)j * wall.w + i] = c; wall.g[(size_t)j * wall.w + i] = .06f * (1 - moss);
  }
}

static float seg(float px, float py, float ax, float ay, float bx, float by) { float vx = bx - ax, vy = by - ay, t = clampf(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)); return std::hypot(px - ax - vx * t, py - ay - vy * t); }
static void carveDoor() { // both leaves, seen from outside
  door.make(-OW - .06f, -.05f, OW + .06f, 5.0f, .0016f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < door.h; j++) for (int i = 0; i < door.w; i++) {
    float X = door.x0 + i * door.step, y = door.y0 + j * door.step, x = std::fabs(X), s = arch(X, y); int side = X < 0; const float pw = OW / 5; int k = min(4, (int)(x / pw)), id = 40 + side * 10 + k; float px = x - (k + .5f) * pw, r1 = rnd(id, 1, 3), r2 = rnd(id, 2, 3);
    // oak: the grain runs up the plank and parts round the knots
    float knot = 0, kx = px; for (int q = 0; q < 3; q++) { float ky = rnd(id, 10 + q, 3) * 4.6f, kpx = (rnd(id, 20 + q, 3) - .5f) * pw * .7f, dx = px - kpx, dy = (y - ky) * .55f, r = std::hypot(dx, dy); knot = max(knot, std::exp(-powf(r / .017f, 2))); kx += dx * .55f * std::exp(-powf(r / .055f, 2)); }
    float warp = .010f * noise(px * 9, y * 1.1f, 11 + id), g1 = fbm((kx + warp) * 1.f, y * .045f, 95, 4, 12 + id, .62f), pore = ease(.28f, .7f, noise((kx + warp) * 520, y * 9, 13 + id)), check = (1 - ease(0, .012f, std::fabs(noise((kx + warp) * 26, y * .8f, 14 + id)))) * ease(.1f, .5f, noise(px * 7 + id, y * 1.3f, 15));
    float edge = pw / 2 - .0035f - std::fabs(px) + .0018f * fbm(x, y, 14, 2, 16), body = ease(0, .010f, edge), wear = 1 - ease(.1f, .8f, y);
    float z = (r1 - .5f) * .006f + px * (r2 - .5f) * .03f + .0032f * g1 - .0022f * pore - .008f * check - .004f * knot; z = mix(-.022f, z, body);
    V oak = mix(V{.150f, .086f, .046f}, V{.205f, .128f, .074f}, r2) * (1 + .42f * g1 - .35f * pore); oak = mix(oak, V{.045f, .026f, .016f}, knot * .8f); oak = mix(oak, V{.165f, .150f, .132f}, .30f * ease(-.2f, .6f, fbm(x + side * 9, y, 1.1f, 3, 17))); oak = oak * (1 - .7f * check) * mix(.35f, 1, body) * (1 - .35f * wear); float gl = .10f;
    // a frame of heavier timber round the edge of each leaf, and the bar where they meet
    float rim = max(max(s + .115f, .055f - x), .16f - y); { float e = min(ease(-.004f, .006f, rim), 1.f); float fz = .030f + .0030f * fbm(x * .4f + s, y * .12f + x * .3f, 60, 3, 18) ; V fc = V{.140f, .080f, .044f} * (1 + .5f * fbm(s, y * .2f, 70, 3, 19)); z = mix(z, fz, e); oak = mix(oak, fc, e); }
    if (x < .0045f) z -= .05f;
    // iron: three long hinges that split and curl, rows of nails, a ring to pull
    float iron = 9, tall = 0; static const float HY[3] = {.72f, 2.10f, 3.32f};
    for (int h = 0; h < 3; h++) { float hy = HY[h], w = mix(.050f, .026f, clampf((-arch(0, hy) - x) / .95f)), dy = y - hy; float bar = max(std::fabs(dy) - w, .15f - x); iron = min(iron, bar);
      for (int q = -1; q <= 1; q += 2) { iron = min(iron, seg(x, dy * q, .40f, .02f, .30f, .115f) - .017f); float rr = std::hypot(x - .335f, dy * q - .145f); iron = min(iron, max(std::fabs(rr - .046f) - .0135f, -(x - .315f) * 1.f - .03f)); iron = min(iron, seg(x, dy * q, .72f, .03f, .62f, .15f) - .018f); rr = std::hypot(x - .665f, dy * q - .185f); iron = min(iron, max(std::fabs(rr - .052f) - .0145f, -(x - .645f) - .03f)); }
      float tip = std::hypot((x - .135f) * .8f, dy) - .040f; iron = min(iron, tip); }
    { float plate = max(std::fabs(x - .165f) - .058f, std::fabs(y - 1.62f) - .10f); iron = min(iron, plate); }
    float ir = ease(.003f, -.004f, iron); if (ir > 0) { tall = .036f + .012f * ease(0, -.03f, iron) + .0022f * fbm(x + side, y, 45, 3, 71) + .0012f * noise(x * 180, y * 180, 72); z = mix(z, tall + (rim > 0 ? .024f : 0.f), ir); oak = mix(oak, V{.052f, .046f, .044f} * (1 + .5f * fbm(x + side, y, 24, 3, 73)) + V{.055f, .020f, .006f} * ease(.0f, .6f, fbm(x + side * 3, y, 7, 4, 74)), ir); gl = mix(gl, .55f, ir); }
    // nails: along the hinges, and in rows between them
    auto nail = [&](float nx, float ny, float r, float lift) { float q = std::hypot(x - nx, y - ny); if (q < r * 1.25f) { float d = std::sqrt(max(0.f, 1 - q * q / (r * r))); if (d > 0) { z = max(z, lift + r * .62f * d); oak = V{.060f, .054f, .052f} * (1 + .4f * noise(x * 90, y * 90, 75)); gl = .7f; } else z -= .003f; } };
    for (float hy : HY) for (int q = 0; q < 6; q++) nail(.19f + q * .155f, hy, .0145f, .046f + (max(arch(.19f + q * .155f, hy) + .115f, -1.f) > 0 ? .024f : 0.f));
    for (int r = 0; r < 14; r++) for (int q = 0; q < 5; q++) { float nx = (q + .5f) * pw, ny = .38f + r * .335f; bool near_ = false; for (float hy : HY) near_ |= std::fabs(ny - hy) < .23f; if (near_ || arch(nx, ny) > -.15f || (q == 0 && std::fabs(ny - 1.62f) < .2f)) continue; nail(nx, ny, .0125f, .002f); }
    { float ry = 1.50f, rr = std::hypot(x - .165f, y - ry), ring = std::fabs(rr - .078f) - .0125f; if (ring < 0) { z = max(z, .062f + .0125f * std::sqrt(max(0.f, 1 - powf((rr - .078f) / .0125f, 2)))); oak = {.075f, .068f, .064f}; gl = .8f; } nail(.165f, 1.585f, .026f, .05f); }
    door.z[(size_t)j * door.w + i] = DOOR + z; door.c[(size_t)j * door.w + i] = {max(.004f, oak.x), max(.004f, oak.y), max(.004f, oak.z)}; door.g[(size_t)j * door.w + i] = gl;
  }
}
static void carveGround() { // across and towards us: cobbles, a worn step before the door
  ground.make(-7, -1.2f, 7, 6.5f, .004f);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < ground.h; j++) for (int i = 0; i < ground.w; i++) {
    float x = ground.x0 + i * ground.step, z = ground.y0 + j * ground.step, cell = .155f, u = x / cell + .25f * noise(x * 2, z * 2, 81), v = z / (cell * .82f), b1 = 9, b2 = 9; int id = 0, iu = (int)std::floor(u), iv = (int)std::floor(v);
    for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) { int cu = iu + p, cv = iv + q; float ox = cu + .5f + (cv & 1) * .5f + (rnd(cu, cv, 82) - .5f) * .55f, oy = cv + .5f + (rnd(cu, cv, 83) - .5f) * .5f, d = std::hypot(u - ox, v - oy); if (d < b1) { b2 = b1; b1 = d; id = cu * 131 + cv; } else b2 = min(b2, d); }
    float e = b2 - b1, h = ease(0, .42f, e), r = rnd(id, 1, 84), y = -.045f + .050f * std::sqrt(h) + (r - .5f) * .018f + .003f * fbm(x, z, 40, 4, 85) + .012f * fbm(x, z, .8f, 2, 86); V c = mix(V{.150f, .140f, .135f}, V{.105f, .098f, .100f}, r) * (1 + .4f * fbm(x, z, 22, 4, 87)); c = mix(V{.050f, .042f, .030f}, c, ease(.02f, .16f, e)); float gl = .35f * h;
    float moss = ease(.05f, .4f, fbm(x, z, 1.1f, 3, 88) + .3f * (1 - ease(0, .8f, z))) * (1 - ease(.03f, .22f, e)); c = mix(c, V{.045f, .070f, .022f}, moss);
    float pool = -.030f, wet = ease(.05f, .35f, fbm(x + 3, z, .7f, 3, 89)); if (wet > 0 && y < pool + .018f * wet) { y = pool + .018f * wet; c = c * .35f; gl = -.9f; } // rain left standing between the stones
    float sx = std::fabs(x), sd = max(sx - 1.55f - .02f * noise(z * 5, 1, 90), z - .46f - .02f * fbm(x, 0, 2, 2, 91)); if (sd < 0) { float jn = std::fabs(std::fmod(sx + 3 * .52f + .26f, .52f) - .26f); float hollow = .035f * std::exp(-powf(x / .55f, 2)); y = .085f - hollow - .05f * (1 - ease(0, .035f, -sd)) + .003f * fbm(x, z, 18, 4, 92) - .012f * (1 - ease(0, .007f, jn)); c = V{.185f, .170f, .152f} * (1 + .35f * fbm(x, z, 9, 4, 93)) * (1 - .5f * (1 - ease(0, .007f, jn))); gl = .22f; }
    ground.z[(size_t)j * ground.w + i] = y; ground.c[(size_t)j * ground.w + i] = c; ground.g[(size_t)j * ground.w + i] = gl;
  }
}

// ---------------------------------------------------------------- briars, torches, portcullis: solid shapes, sorted into squares so only near ones are asked
struct Prim { int kind; V a, b, n; float ra, rb; V col; float gloss; }; // 0 rod, 1 leaf, 2 rose, 3 ring lying flat
static vector<Prim> prims; static vector<vector<int>> grid; static const float GC = .12f; static const int GW = 118, GH = 66;
static void put(Prim p) { prims.push_back(p); }
static float primDist(const Prim &p, V q) {
  if (p.kind == 0) { V pa = q - p.a, ba = p.b - p.a; float t = clampf(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * t) - mix(p.ra, p.rb, t); }
  if (p.kind == 1) { V d = q - p.a; float u = dot(d, p.b), w = dot(d, p.n); V c = cross(p.b, p.n); float v = dot(d, c), l = p.ra, x = clampf(u / l, -1, 1), half = p.rb * std::sqrt(max(0.f, 1 - x * x)) * (1 - .35f * x) * (1 + .10f * std::sin(u * 420)); w += .35f * std::fabs(v) - .010f * x * x; float o = max(std::fabs(v) - half, std::fabs(u) - l); return max(o, std::fabs(w) - .0016f) * .7f; }
  if (p.kind == 2) { V d = q - p.a; float r = len(d); if (r > p.ra * 1.9f) return r - p.ra * 1.3f; V u = d * (1 / max(r, 1e-6f)); float f = clampf(dot(u, p.n), -1, 1), th = std::acos(f); V s = unit(cross(p.n, V{0.1f, 1, 0.2f})), t = cross(p.n, s); float az = std::atan2(dot(u, t), dot(u, s)), sp_ = std::fmod(th * 3.1f + az * .7958f + 20, 1.f), lob = .5f + .5f * std::cos(az * 5 + std::floor(th * 3.1f + az * .7958f) * 2.4f); return (r - p.ra * (.80f + .24f * sp_ * (.55f + .45f * lob) + .10f * ease(.4f, 1.5f, th))) * .5f; }
  { V d = q - p.a; float r = std::hypot(d.x, d.z); return std::hypot(r - p.ra, d.y) - p.rb; }
}
static uint32_t seed_; static float U() { seed_ = seed_ * 1664525u + 1013904223u; uint32_t h = seed_; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return (h & 0xffffff) / 16777216.f; }
static V onWall(float x, float y, float off) { return {x, y, max(-.45f, wall.at(x, y)) + off}; }
static void vine(float side, float t0, float s0, float t1, float r0, float r1, float drift, int depth) { // climbs alongside the arch, t metres up it and s metres out from its edge
  float t = t0, s = s0, ph = U() * 9, rate = 1.6f + U() * 1.5f, dir = t1 > t0 ? 1 : -1; V last{0, 0, 0}; bool first = true; float gone = 0, total = std::fabs(t1 - t0); int n = 0;
  while (gone < total) { float k = gone / total, r = mix(r0, r1, k); s += drift * .05f; float ss = s + .085f * std::sin(t * rate + ph) + .035f * std::sin(t * rate * 2.7f + ph * 2), x, y; if (t < SP) { x = OW + ss; y = t; } else { float a = (t - SP) / AR; x = std::cos(a) * (AR + ss) - (AR - OW); y = SP + std::sin(a) * (AR + ss); if (x < -.35f) break; } x *= side;
    V p = onWall(x, y, r + .012f + .055f * (.5f + .5f * std::sin(t * 5.3f + ph))); float hug = 0; for (int q = 0; q < 6; q++) hug = max(hug, wall.at(x + .03f * std::cos(q * 1.05f), y + .03f * std::sin(q * 1.05f))); p.z = max(p.z, hug + r * .9f);
    if (!first) { V bark = mix(V{.060f, .046f, .026f}, V{.046f, .062f, .024f}, ease(.25f, .9f, k + depth * .3f)); put({0, last, p, {}, mix(r0, r1, max(0.f, k - .05f / total)), r, bark, .12f}); V d = unit(p - last);
      if (n % 2 == 0) { float a = U() * 6.28f; V sd = unit(cross(d, V{std::cos(a), .3f, std::sin(a)})), tip = p + sd * (r + .020f + .012f * U()) - d * .010f; put({0, p + sd * (r * .5f), tip, {}, .0062f + r * .10f, .0009f, {.110f, .060f, .036f}, .35f}); }
      if (U() < .60f + .3f * depth) { float a = U() * 6.28f; V up = unit(V{(U() - .5f) * 1.2f, (U() - .5f) * 1.2f, .9f}), out = unit(cross(up, V{std::cos(a), std::sin(a), .2f})), at = p + out * (.030f + .02f * U()) + V{0, 0, .012f + .02f * U()}; float l = .024f + .016f * U(); put({0, p, at - out * l * .9f, {}, .0022f, .0016f, {.05f, .07f, .025f}, .1f}); V g = mix(V{.040f, .085f, .024f}, V{.085f, .105f, .030f}, U()); if (U() < .10f) g = {.17f, .075f, .022f}; put({1, at, unit(cross(up, cross(out, up))), up, l, l * .60f, g, .20f}); }
      if (depth < 2 && U() < (depth ? .035f : .085f) && k > .06f && k < .92f) { float sd = U() < .6f ? 1 : -1; vine(side, t, ss, t + (.35f + .7f * U()) * (U() < .8f ? 1 : -1), r * .62f, .0035f, sd * (.25f + .45f * U()), depth + 1); } }
    last = p; first = false; n++; t += .05f * dir; gone += .05f; }
  if (depth && !first && U() < .62f) { V n_ = unit(V{(U() - .5f) * .9f, (U() - .3f) * .8f, 1}); float r = .034f + .016f * U(); put({2, last + n_ * .022f, {}, n_, r, 0, mix(V{.17f, .006f, .012f}, V{.27f, .014f, .022f}, U()), .10f}); for (int q = 0; q < 4; q++) { float a = q * 1.57f + U(); V o{std::cos(a), std::sin(a), -.1f}; put({1, last + o * (r * .9f), unit(o), unit(V{o.x * .3f, o.y * .3f, 1}), .017f, .008f, {.05f, .09f, .03f}, .2f}); } }
}
static const float TX = 1.52f, TY = 4.12f, TZ = .30f; // the torches
static void build3d() {
  seed_ = 20261226; for (int k = 0; k < 2; k++) { float sd = k ? -1 : 1; vine(sd, .02f, .50f + .05f * k, 5.35f + .3f * k, .030f, .008f, -.02f, 0); vine(sd, .02f, .72f - .04f * k, 4.0f + .8f * k, .023f, .006f, .0f, 0); vine(sd, .02f, 1.05f + .3f * k, 2.2f + .6f * k, .017f, .005f, .05f, 1); }
  V IR{.050f, .046f, .045f};
  for (int k = -1; k <= 1; k += 2) { float x = k * TX, w = wall.at(x, TY - .42f); put({0, {x, TY - .60f, w + .012f}, {x, TY - .26f, w + .012f}, {}, .028f, .028f, IR, .5f}); put({0, {x, TY - .43f, w}, {x, TY - .34f, TZ}, {}, .015f, .013f, IR, .5f}); put({0, {x, TY - .52f, w + .02f}, {x, TY - .36f, TZ - .06f}, {}, .010f, .010f, IR, .5f}); put({0, {x, TY - .42f, TZ}, {x, TY - .20f, TZ}, {}, .018f, .026f, {.07f, .045f, .03f}, .1f});
    for (float yy : {-.20f, -.10f, -.01f}) put({3, {x, TY + yy, TZ}, {}, {}, mix(.052f, .092f, (yy + .20f) / .19f), .0065f, IR, .5f}); for (int q = 0; q < 7; q++) { float a = q * .8976f; put({0, {x + .045f * std::cos(a), TY - .22f, TZ + .045f * std::sin(a)}, {x + .098f * std::cos(a), TY + .035f, TZ + .098f * std::sin(a)}, {}, .0055f, .0055f, IR, .5f}); } for (int q = 0; q < 6; q++) { float a = q * 1.05f; put({0, {x + .03f * std::cos(a), TY - .17f, TZ + .03f * std::sin(a)}, {x - .03f * std::cos(a), TY - .03f, TZ - .035f * std::sin(a)}, {}, .017f, .014f, {.03f, .018f, .012f}, .1f}); } }
  // the portcullis, drawn up out of the way: only its teeth show
  float pz = -.62f; for (int q = -4; q <= 4; q++) { float x = q * .235f, y0 = 4.02f; put({0, {x, y0 + .16f, pz}, {x, 6.2f, pz}, {}, .040f, .040f, {.115f, .070f, .042f}, .08f}); put({0, {x, y0, pz}, {x, y0 + .20f, pz}, {}, .004f, .046f, IR, .55f}); put({0, {x - .046f, y0 + .22f, pz}, {x + .046f, y0 + .22f, pz}, {}, .043f, .043f, IR, .5f}); } for (float y : {4.34f, 4.62f, 4.90f}) put({0, {-1.2f, y, pz - .025f}, {1.2f, y, pz - .025f}, {}, .036f, .036f, {.105f, .064f, .040f}, .08f});
  grid.assign(GW * GH, {}); for (int i = 0; i < (int)prims.size(); i++) { const Prim &p = prims[i]; float r = p.kind == 0 ? max(p.ra, p.rb) : p.kind == 3 ? p.ra + p.rb : p.ra * 1.4f, m = r + .055f; V b = p.kind == 0 ? p.b : p.a; int x0 = (int)((min(p.a.x, b.x) - m + 7) / GC), x1 = (int)((max(p.a.x, b.x) + m + 7) / GC), y0 = (int)((min(p.a.y, b.y) - m + .2f) / GC), y1 = (int)((max(p.a.y, b.y) + m + .2f) / GC); for (int y = max(0, y0); y <= min(GH - 1, y1); y++) for (int x = max(0, x0); x <= min(GW - 1, x1); x++) grid[y * GW + x].push_back(i); }
}
static bool leafOpen = false; // leave the doors out, for the picture with a hole in it
static float dist(V p, int *what, int *which) {
  float d = 9; int w = 0; float s = arch(p.x, p.y);
  float g = (p.y - ground.at(p.x, p.z)) * .8f; if (g < d) d = g, w = 3;
  if (p.z > -3) { float z = wall.at(p.x, p.y), q; if (p.z > DOOR - .3f) { q = s < 0 ? max(-s, .0f) : (p.z - z); if (s < 0) { q = -s; if (p.z > .15f) q = max(q, p.z * .6f); } else q *= s < .45f ? .42f : .62f; if (q < d) d = q, w = 1; } }
  if (s < .06f && !leafOpen) { float q = (p.z - door.at(p.x, p.y)) * .7f; if (q < d) d = q, w = 2; }
  if (p.z < .75f && p.z > -.8f) { int cx = (int)((p.x + 7) / GC), cy = (int)((p.y + .2f) / GC); float m = .055f; int mi = -1; if (cx >= 0 && cy >= 0 && cx < GW && cy < GH) for (int i : grid[cy * GW + cx]) { float q = primDist(prims[i], p); if (q < m) m = q, mi = i; } if (m < d) { d = m; if (mi >= 0) w = 4; else w = 0; if (which) *which = mi; } }
  if (what) *what = w; return d;
}
struct Hit { bool ok; V p, n; Mat m; int what; };
static Hit march(V o, V d, float far_) { float t = 0; int w = 0, k = -1; for (int i = 0; i < 260 && t < far_; i++) { V p = o + d * t; float q = dist(p, &w, &k); if (q < .0009f + t * .00004f) { if (w == 0) { t += .02f; continue; } Hit h; h.ok = true; h.p = p; h.what = w; const float e = w == 4 ? .0012f : .0022f; auto D = [&](V a) { return dist(a, nullptr, nullptr); }; 
      if (w == 1 && arch(p.x, p.y) > .002f) { h.n = unit({-(wall.at(p.x + .003f, p.y) - wall.at(p.x - .003f, p.y)) / .006f, -(wall.at(p.x, p.y + .003f) - wall.at(p.x, p.y - .003f)) / .006f, 1}); } else if (w == 2) h.n = unit({-(door.at(p.x + .0018f, p.y) - door.at(p.x - .0018f, p.y)) / .0036f, -(door.at(p.x, p.y + .0018f) - door.at(p.x, p.y - .0018f)) / .0036f, 1}); else if (w == 3) h.n = unit({-(ground.at(p.x + .004f, p.z) - ground.at(p.x - .004f, p.z)) / .008f, 1, -(ground.at(p.x, p.z + .004f) - ground.at(p.x, p.z - .004f)) / .008f}); else h.n = unit(V{D(p + V{e, 0, 0}) - D(p - V{e, 0, 0}), D(p + V{0, e, 0}) - D(p - V{0, e, 0}), D(p + V{0, 0, e}) - D(p - V{0, 0, e})});
      if (w == 1) h.m = arch(p.x, p.y) < .02f && p.z < -.46f ? Mat{V{.20f, .18f, .155f} * (1 + .35f * fbm(p.z, p.y, 5, 4, 95)), .05f, .4f} : wall.mat(p.x, p.y); else if (w == 2) h.m = door.mat(p.x, p.y); else if (w == 3) h.m = ground.mat(p.x, p.z); else { const Prim &r = prims[k]; h.m = {r.col, r.gloss, .35f}; if (r.kind == 2) { V u = unit(p - r.a); float f = clampf(dot(u, r.n), -1, 1), dd = len(p - r.a) / r.ra; h.m.c = h.m.c * (.35f + .9f * ease(.8f, 1.05f, dd)) * (.75f + .25f * f); } if (r.kind == 0 && r.gloss < .2f) h.m.c = h.m.c * (1 + .5f * fbm(p.x + p.z, p.y, 60, 2, 96)); }
      return h; } t += max(q, .0012f); } return {false}; }
static bool blocked(V o, V d, float far_) { float t = .008f; for (int i = 0; i < 150 && t < far_; i++) { float q = dist(o + d * t, nullptr, nullptr); if (q < .0008f) return true; t += max(q, .003f); if (o.z + d.z * t > 1.4f && d.z > 0) return false; } return false; }
struct Rng { uint32_t s; float operator()() { s = s * 1664525u + 1013904223u; uint32_t h = s; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return (h & 0xffffff) / 16777216.f; } };
static float shine(V n, V v, V l, float rough) { V h = unit(v + l); float nh = max(0.f, dot(n, h)), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1) + 1; return a2 / (3.14159f * d * d + 1e-5f) * .25f * (.05f + .95f * powf(1 - max(0.f, dot(v, h)), 5)) * 4; }
static const V FIRE{1.f, .52f, .20f}, MOON{.40f, .56f, .92f}, SKY{.10f, .135f, .22f};
// light reaching a point: [0] moon and sky, [1] left torch, [2] right torch
static void direct(const Hit &h, V v, Rng &r, V out[3], bool full) {
  V o = h.p + h.n * .006f;
  { V l = unit(V{-.55f + .05f * (r() - .5f), .95f + .05f * (r() - .5f), .62f}); float c = dot(h.n, l); if (c > 0 && !blocked(o, l, 9)) out[0] = out[0] + (h.m.c * c * .32f + V{1, 1, 1} * (full ? shine(h.n, v, l, h.m.rough) * h.m.gloss * c * .32f : 0)) * MOON; }
  for (int k = 0; k < 2; k++) { V q{(k ? TX : -TX) + (r() - .5f) * .10f, TY + .16f + (r() - .5f) * .24f, TZ + (r() - .5f) * .10f}, l = q - o; float d = len(l); l = l * (1 / d); float c = dot(h.n, l); if (c <= 0) continue; float e = 3.6f * c / (d * d + .10f); if (e < .0004f) continue; if (blocked(o, l, d - .13f)) continue; out[1 + k] = out[1 + k] + (h.m.c * e * .3183f * 3 + V{1, 1, 1} * (full ? shine(h.n, v, l, h.m.rough) * h.m.gloss * e : 0)) * FIRE; }
}
static const V EYE{0, 2.6f, 14};
extern "C" void carve() { carveWall(); carveDoor(); carveGround(); build3d(); }
extern "C" int count() { return (int)prims.size(); }
// x0, y1: top left corner in metres on the wall plane; out: w*h*(9 light + 1 cover). mode 0: everything but the doors; 1: only the doors, seen square on
extern "C" void draw(float x0, float y1, float px, int w, int h, int spp, int mode, float *out) {
  #pragma omp parallel for schedule(dynamic, 2)
  for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { Rng r{hash(i, j, 77 + mode)}; V sum[3]{}; float cover = 0; 
    for (int s = 0; s < spp; s++) { float x = x0 + (i + r()) * px, y = y1 - (j + r()) * px; V o, d; if (mode) { o = {x, y, DOOR + .2f}; d = {0, 0, -1}; if (arch(x, y) > -.002f) continue; } else { o = EYE; d = unit(V{x, y, 0} - EYE); o = o + d * 9.f; }
      Hit a = march(o, d, 14); if (!a.ok) continue; if (!mode && a.what == 2) continue; cover += 1; V v = d * -1.f, L[3]{}; direct(a, v, r, L, true);
      // one bounce, and the sky
      { float u1 = r(), u2 = r() * 6.2831853f, sq = std::sqrt(u1); V t = unit(cross(std::fabs(a.n.y) < .9f ? V{0, 1, 0} : V{1, 0, 0}, a.n)), b = cross(a.n, t), dd = unit(t * (sq * std::cos(u2)) + b * (sq * std::sin(u2)) + a.n * std::sqrt(1 - u1)); Hit q = march(a.p + a.n * .004f, dd, 3); if (!q.ok) L[0] = L[0] + a.m.c * SKY * (dd.y > 0 ? 1.f : .25f); else { V B[3]{}; direct(q, dd * -1.f, r, B, false); for (int k = 0; k < 3; k++) L[k] = L[k] + a.m.c * B[k]; } }
      for (int k = 0; k < 3; k++) { V c = L[k]; float m = max(c.x, max(c.y, c.z)); if (m > 6) c = c * (6 / m); sum[k] = sum[k] + c; } }
    float *o = out + ((size_t)j * w + i) * 10; for (int k = 0; k < 3; k++) { o[k * 3] = sum[k].x / max(cover, 1.f); o[k * 3 + 1] = sum[k].y / max(cover, 1.f); o[k * 3 + 2] = sum[k].z / max(cover, 1.f); } o[9] = cover / spp; }
}
