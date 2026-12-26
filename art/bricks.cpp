// A brick wall, laid by hand and four hundred years old: Flemish bond in lime mortar.
// First its shape, as a height for every point; then what light raking across it from one side does.
// Everything repeats at the edges.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
using std::max; using std::min;
static const int N = 4096, K = N / 2048; // K keeps every grain the same size however big the piece
static float clampf(float x, float a = 0, float b = 1) { return min(b, max(a, x)); }
static float mix(float a, float b, float t) { return a + (b - a) * t; }
static float ease(float a, float b, float x) { float t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static uint32_t hash(uint32_t x, uint32_t y, uint32_t s) { uint32_t h = x * 374761393u + y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static float rnd(int x, int y, int s) { return (hash(x, y, s) & 0xffffff) / 16777216.f; }
// smooth noise that repeats after px by py steps; -1 to 1
static float noise(float x, float y, int px, int py, int s) {
  int ix = (int)std::floor(x), iy = (int)std::floor(y); float fx = x - ix, fy = y - iy, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  auto g = [&](int i, int j, float dx, float dy) { float a = 6.2831853f * rnd(((ix + i) % px + px) % px, ((iy + j) % py + py) % py, s); return std::cos(a) * dx + std::sin(a) * dy; };
  return 1.5f * mix(mix(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), u), mix(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), u), v);
}
static float fbm(float x, float y, int cells, int oct, int s, float fall = .5f) { cells *= K; float a = 1, o = 0, t = 0; for (int i = 0; i < oct; i++) { float k = cells / (float)N; o += a * noise(x * k, y * k, cells, cells, s + i * 17); t += a; a *= fall; cells *= 2; } return o / t * 1.4f; }

struct Brick { float cx, cy, w, h, rot, out, tx, ty; int id; };
static const int ROWS = 12 * K, PER = 3 * K; // courses, and pairs of long and short bricks in each
static std::vector<float> H(N * N), A(N * N * 3), G(N * N); // height, colour, gloss

static void lay() {
  const float ch = N / (float)ROWS, unit = N / (float)(PER * 3);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
    // lines wander: nothing was cut by machine
    float wx = x + 5.f * fbm(x, y, 9, 3, 1), wy = y + 6.f * fbm(x, y, 7, 3, 2) + 5.f * noise(x * 3.f * K / N, y * 12.f * K / N, 3 * K, 12 * K, 3);
    float best = -1e9f; Brick B{}; float bx = 0, by = 0;
    int r0 = (int)std::floor(wy / ch);
    for (int r = r0 - 1; r <= r0 + 1; r++) { int row = (r % ROWS + ROWS) % ROWS; float off = (row & 1) * 1.5f * unit + (rnd(row, 0, 5) - .5f) * .10f * unit;
      int p0 = (int)std::floor((wx - off) / (3 * unit));
      for (int p = p0 - 1; p <= p0 + 1; p++) for (int half = 0; half < 2; half++) { int id = row * 100 + ((p % PER + PER) % PER) * 2 + half; float len = half ? unit : 2 * unit;
        Brick b; b.id = id; b.cx = off + p * 3 * unit + (half ? 2.5f : 1.f) * unit + (rnd(id, 1, 7) - .5f) * 7; b.cy = (r + .5f) * ch + (rnd(id, 2, 7) - .5f) * 7; b.w = len * .5f - 8.5f - 5 * rnd(id, 3, 7); b.h = ch * .5f - 8.5f - 5 * rnd(id, 4, 7); b.rot = (rnd(id, 5, 7) - .5f) * .022f; b.out = (rnd(id, 6, 7) - .5f) * 9; b.tx = (rnd(id, 7, 7) - .5f) * .045f; b.ty = (rnd(id, 8, 7) - .5f) * .06f;
        float dx = wx - b.cx, dy = wy - b.cy, qx = dx + dy * b.rot, qy = dy - dx * b.rot, R = 9 + 9 * rnd(id, 9, 7), ax = std::fabs(qx) - b.w + R, ay = std::fabs(qy) - b.h + R, d = R - (std::hypot(max(ax, 0.f), max(ay, 0.f)) + min(max(ax, ay), 0.f)); if (d > best) { best = d; B = b; bx = qx; by = qy; } } }
    int id = B.id; float kind = rnd(id, 10, 7), wear = rnd(id, 11, 7);
    // broken corners and nibbled edges
    float chips = fbm(x, y, 34, 4, 21, .55f), d = best + 7 * fbm(x, y, 60, 3, 22) - 15 * ease(.22f, .75f, chips) * (.5f + wear) - 4;
    float face = ease(0, 13, d), arris = 1 - ease(4, 34, d);
    float swell = fbm(x + id * 97, y + id * 31, 14, 3, 31), rough = fbm(x, y, 110, 4, 32, .62f), fine = fbm(x, y, 420, 2, 33);
    // straw and finger marks from the mould, all in one direction on each brick
    float an = (rnd(id, 12, 7) - .5f) * .5f, drag = noise((x * std::cos(an) + y * std::sin(an)) * 9.f * K / N * 4, (y * std::cos(an) - x * std::sin(an)) * 130.f * K / N * 2, 999983, 999979, 34 + id % 7), marks = ease(.15f, .6f, drag) * ease(.3f, .7f, rnd(id, 13, 7));
    float pit = ease(.42f, .80f, fbm(x + id * 53, y, 70, 3, 35)) * (.4f + wear), hole = ease(.60f, .84f, fbm(x, y, 150, 2, 36)) * .8f;
    // where the skin of the brick has flaked away
    float spall = ease(.30f, .36f, fbm(x + id * 11, y + id * 71, 11, 4, 37, .55f) + .22f * (rnd(id, 14, 7) - .62f)) * (kind < .93f ? 1.f : 0.f);
    float crack = std::fabs(fbm(x, y, 5, 5, 38, .55f)), cr = (1 - ease(0, .010f, crack)) * ease(.16f, .42f, fbm(x, y, 4, 2, 39));
    float brick = B.out + bx * B.tx + by * B.ty + 5 * swell + 2.6f * rough + .9f * fine - 7.5f * pit - 4 * hole - 2.4f * marks - 8.5f * spall * (.8f + .4f * rough) - 7 * cr;
    // mortar: squeezed out here, washed out there
    float gone = fbm(x, y, 10, 3, 41), sand = fbm(x, y, 260, 3, 42, .7f), lump = fbm(x, y, 46, 3, 43); float mort = -17 + 6.5f * lump - 12 * ease(.18f, .6f, gone) + 9 * ease(.25f, .6f, -gone) * (1 - ease(-16, 2, d) * .3f) + 3.4f * sand;
    float h = mix(mort, max(brick, mort - 3), face);
    // moss, where water sits: on ledges and along the joints
    float damp = fbm(x, y, 3, 4, 51) + .22f * (1 - face) + .10f * arris - .25f, moss = ease(.20f, .42f, damp + .30f * fbm(x, y, 38, 3, 52)), tuft = fbm(x, y, 300, 3, 53, .75f); h += moss * (5.5f + 7 * tuft + 5 * lump);
    H[y * N + x] = h;
    // ---- colour
    static const float CLAY[6][3] = {{.275f, .122f, .085f}, {.215f, .094f, .078f}, {.300f, .150f, .098f}, {.145f, .084f, .090f}, {.100f, .080f, .102f}, {.330f, .205f, .135f}};
    int k = kind < .28f ? 0 : kind < .54f ? 1 : kind < .67f ? 2 : kind < .84f ? 3 : kind < .96f ? 4 : 5; float tone = 1 + (rnd(id, 15, 7) - .5f) * .34f + .22f * swell + .20f * rough + .10f * fine, burn = ease(.05f, .55f, fbm(x + id * 19, y + id * 7, 6, 3, 61)) * (k >= 3 ? 1 : .45f); float c[3], g = k == 4 ? .5f : k == 3 ? .2f : .04f;
    for (int i = 0; i < 3; i++) { float raw = CLAY[min(k, 2)][i] * (i == 0 ? 1.25f : 1.15f); c[i] = mix(CLAY[k][i], CLAY[4][i], burn * .7f) * tone; c[i] = mix(c[i], raw, spall * .75f); c[i] *= 1 - .45f * pit - .5f * hole - .6f * cr; c[i] *= 1 + .22f * arris * wear; }
    float lime = clampf(.62f + .35f * sand + .25f * lump), M[3] = {.330f * lime, .285f * lime, .232f * lime}, smear = ease(.32f, .66f, fbm(x, y, 22, 4, 62)) * ease(40, 4, d) * .55f; // mortar smeared over the edges
    for (int i = 0; i < 3; i++) c[i] = mix(M[i], mix(c[i], M[i] * 1.05f, smear), face);
    // salt that has bloomed out of the clay, soot from the torches, and rain that ran down
    float salt = ease(.26f, .70f, fbm(x, y, 5, 5, 63) + .15f * rough) * .34f, soot = ease(-.1f, .7f, fbm(x, y, 2, 4, 64)) * .42f, run = ease(.1f, .7f, noise(x * 40.f * K / N + .8f * fbm(x, y, 8, 2, 65), y * 3.f * K / N, 40 * K, 3 * K, 66)) * .30f;
    for (int i = 0; i < 3; i++) { c[i] = mix(c[i], .40f - .02f * i, salt * face * .8f); c[i] *= 1 - soot; c[i] *= 1 - run; }
    static const float MOSS[3] = {.070f, .105f, .034f}, LICH[3] = {.33f, .34f, .25f}; float lich = ease(.44f, .52f, fbm(x, y, 26, 4, 67)) * ease(.0f, .3f, fbm(x, y, 3, 2, 68)) * .6f;
    for (int i = 0; i < 3; i++) { c[i] = mix(c[i], LICH[i] * (.8f + .4f * rough), lich * face); c[i] = mix(c[i], MOSS[i] * (1 + .9f * tuft), moss); A[(y * N + x) * 3 + i] = max(.004f, c[i]); } G[y * N + x] = g * face * (1 - moss) * (1 - spall);
  }
}
static float at(const std::vector<float> &v, float x, float y) { int ix = (int)std::floor(x), iy = (int)std::floor(y); float fx = x - ix, fy = y - iy; ix &= N - 1; iy &= N - 1; int jx = (ix + 1) & (N - 1), jy = (iy + 1) & (N - 1); return mix(mix(v[iy * N + ix], v[iy * N + jx], fx), mix(v[jy * N + ix], v[jy * N + jx], fx), fy); }
static std::vector<float> soft(const std::vector<float> &v, int r) { std::vector<float> a = v, b(N * N); for (int pass = 0; pass < 2; pass++) { 
    #pragma omp parallel for
    for (int y = 0; y < N; y++) { double s = 0; for (int i = -r; i <= r; i++) s += a[y * N + (i & (N - 1))]; for (int x = 0; x < N; x++) { b[y * N + x] = s / (2 * r + 1); s += a[y * N + ((x + r + 1) & (N - 1))] - a[y * N + ((x - r) & (N - 1))]; } }
    #pragma omp parallel for
    for (int x = 0; x < N; x++) { double s = 0; for (int i = -r; i <= r; i++) s += b[(i & (N - 1)) * N + x]; for (int y = 0; y < N; y++) { a[y * N + x] = s / (2 * r + 1); s += b[((y + r + 1) & (N - 1)) * N + x] - b[((y - r) & (N - 1)) * N + x]; } } } return a; }
// lx, ly: where the light is, in the plane of the wall (y down). up: how far it stands off. out: linear colour, 0 to 1 and beyond.
extern "C" void light(float lx, float ly, float up, const float *tint, float ambient, float *out) {
  std::vector<float> h = H, s1 = soft(h, 6), s2 = soft(h, 18), s3 = soft(h, 44); float l = std::hypot(lx, ly); lx /= l; ly /= l; float tan_ = up, n = std::sqrt(1 + up * up), L[3] = {lx / n, ly / n, up / n};
  #pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
    int i = y * N + x; float gx = (h[y * N + ((x + 1) & (N - 1))] - h[y * N + ((x - 1) & (N - 1))]) * .5f, gy = (h[((y + 1) & (N - 1)) * N + x] - h[((y - 1) & (N - 1)) * N + x]) * .5f, m = 1 / std::sqrt(1 + gx * gx + gy * gy), nd = max(0.f, (-gx * L[0] - gy * L[1] + L[2]) * m);
    float shade = 1; for (float t = 2.5f; t < 95; t *= 1.13f) { float over = at(h, x + lx * t, y + ly * t) - h[i] - t * tan_; shade = min(shade, 1 - clampf(over / (1.2f + t * .10f))); } shade = shade * shade * (3 - 2 * shade);
    float ao = 1 / (1 + max(0.f, s1[i] - h[i]) * .10f + max(0.f, s2[i] - h[i]) * .075f + max(0.f, s3[i] - h[i]) * .045f), rim = 1 + clampf((h[i] - s2[i]) * .02f, 0, .25f);
    float hv[3] = {L[0], L[1], L[2] + 1}, hl = std::sqrt(hv[0] * hv[0] + hv[1] * hv[1] + hv[2] * hv[2]), nh = max(0.f, (-gx * hv[0] - gy * hv[1] + hv[2]) * m / hl), spec = G[i] * std::pow(nh, 26.f) * .55f;
    for (int c = 0; c < 3; c++) out[i * 3 + c] = A[i * 3 + c] * (nd * shade * tint[c] * 2.6f * mix(ao, 1, .45f) * rim + ambient * ao * (.7f + .3f * m) * (c == 2 ? 1.25f : c == 1 ? 1.f : .95f)) + spec * shade * tint[c];
  }
}
extern "C" void build() { lay(); }
extern "C" void shape(float *o) { std::copy(H.begin(), H.end(), o); }
