// A small sculpting kit. Every shape is a function that says how far a point is
// from the surface; shapes are blended, carved and creased by combining those
// distances, then turned into triangles at the end.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <functional>
#include <string>
#include <vector>

struct V { float x, y, z; };
inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len(V a) { return std::sqrt(dot(a, a)); }
inline V unit(V a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V{0, 1, 0}; }
inline float clampf(float x, float a = 0, float b = 1) { return std::min(b, std::max(a, x)); }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline V mix(V a, V b, float t) { return a + (b - a) * t; }
inline float step01(float a, float b, float x) { float t = clampf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float sq(float x) { return x * x; }
const float PI = 3.14159265f;

// ---- noise
inline uint32_t hashi(int x, int y, int z) { uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
inline float hashf(int x, int y, int z) { return (hashi(x, y, z) & 0xffffff) / float(0xffffff); }
inline float noise(V p) {
  int X = (int)std::floor(p.x), Y = (int)std::floor(p.y), Z = (int)std::floor(p.z);
  float a = p.x - X, b = p.y - Y, c = p.z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  auto h = [&](int i, int j, int k) { return hashf(X + i, Y + j, Z + k); };
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), a), mix(h(0, 1, 0), h(1, 1, 0), a), b), mix(mix(h(0, 0, 1), h(1, 0, 1), a), mix(h(0, 1, 1), h(1, 1, 1), a), b), c) * 2 - 1;
}
inline float fbm(V p, int o = 3) { float s = 0, a = .5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = p * 2.03f + V{17.1f, 3.7f, 9.2f}; a *= .5f; } return s; }

// ---- shapes
inline float ball(V p, V c, float r) { return len(p - c) - r; }
inline float egg(V p, V c, V r) { V q = p - c; float k0 = len({q.x / r.x, q.y / r.y, q.z / r.z}), k1 = len({q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)}); return k1 < 1e-9f ? -std::min(r.x, std::min(r.y, r.z)) : k0 * (k0 - 1) / k1; }
inline float rod(V p, V a, V b, float r) { V pa = p - a, ba = b - a; float h = clampf(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * h) - r; }
// a rod that tapers from ra to rb
inline float cone(V p, V a, V b, float ra, float rb) { V pa = p - a, ba = b - a; float h = clampf(dot(pa, ba) / dot(ba, ba)); return (len(pa - ba * h) - mix(ra, rb, h)) * .97f; }
inline float along(V p, V a, V b) { V ba = b - a; return dot(p - a, ba) / dot(ba, ba); }
inline float box(V p, V c, V h, float r = 0) { V q = p - c; V d = {std::fabs(q.x) - h.x + r, std::fabs(q.y) - h.y + r, std::fabs(q.z) - h.z + r}; return len({std::max(d.x, 0.f), std::max(d.y, 0.f), std::max(d.z, 0.f)}) + std::min(std::max(d.x, std::max(d.y, d.z)), 0.f) - r; }
inline float drum(V p, V c, float r, float h, float e = 0) { V q = p - c; float a = std::hypot(q.x, q.z) - r + e, b = std::fabs(q.y) - h + e; return std::min(std::max(a, b), 0.f) + std::hypot(std::max(a, 0.f), std::max(b, 0.f)) - e; }
inline float ring(V p, V c, float R, float r) { V q = p - c; return std::hypot(std::hypot(q.x, q.z) - R, q.y) - r; }
inline float smin(float a, float b, float k) { float h = std::max(k - std::fabs(a - b), 0.f) / k; return std::min(a, b) - h * h * h * k / 6; }
inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
inline float cut(float a, float b, float k = .002f) { return smax(a, -b, k); }
inline float shell(float d, float t) { return std::fabs(d) - t; }
inline V flip(V p) { return {std::fabs(p.x), p.y, p.z}; }
inline V turnX(V p, float a) { float c = std::cos(a), s = std::sin(a); return {p.x, c * p.y - s * p.z, s * p.y + c * p.z}; }
inline V turnY(V p, float a) { float c = std::cos(a), s = std::sin(a); return {c * p.x + s * p.z, p.y, -s * p.x + c * p.z}; }
inline V turnZ(V p, float a) { float c = std::cos(a), s = std::sin(a); return {c * p.x - s * p.y, s * p.x + c * p.y, p.z}; }
// a smooth curve through points, sampled into short rods
struct Tube { std::vector<V> p; std::vector<float> r;
  Tube(std::vector<V> c, std::vector<float> w, int n = 10) { int m = c.size(); auto C = [&](int i) { return c[std::min(m - 1, std::max(0, i))]; }; auto W = [&](int i) { return w[std::min((int)w.size() - 1, std::max(0, i))]; };
    for (int i = 0; i < m - 1; i++) for (int j = 0; j < n + (i == m - 2); j++) { float t = j / float(n), t2 = t * t, t3 = t2 * t; V a = C(i - 1), b = C(i), d = C(i + 1), e = C(i + 2); p.push_back((b * 2 + (d - a) * t + (a * 2 - b * 5 + d * 4 - e) * t2 + (b * 3 - a - d * 3 + e) * t3) * .5f); r.push_back(mix(W(i), W(i + 1), t)); } }
  float operator()(V q, float *s = nullptr) const { float best = 1e9; for (size_t i = 0; i + 1 < p.size(); i++) { V pa = q - p[i], ba = p[i + 1] - p[i]; float h = clampf(dot(pa, ba) / std::max(1e-12f, dot(ba, ba))), d = len(pa - ba * h) - mix(r[i], r[i + 1], h); if (d < best) { best = d; if (s) *s = (i + h) / (p.size() - 1); } } return best * .97f; } };
// height -> radius, eased between points
struct Curve { std::vector<std::pair<float, float>> k; float operator()(float x) const { if (x <= k.front().first) return k.front().second; for (size_t i = 0; i + 1 < k.size(); i++) if (x <= k[i + 1].first) { float t = (x - k[i].first) / (k[i + 1].first - k[i].first); float m0 = i ? (k[i + 1].second - k[i - 1].second) / (k[i + 1].first - k[i - 1].first) : (k[i + 1].second - k[i].second) / (k[i + 1].first - k[i].first), m1 = i + 2 < k.size() ? (k[i + 2].second - k[i].second) / (k[i + 2].first - k[i].first) : (k[i + 1].second - k[i].second) / (k[i + 1].first - k[i].first), h = k[i + 1].first - k[i].first, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * k[i].second + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * k[i + 1].second + (t3 - t2) * h * m1; } return k.back().second; } };
// something turned on a lathe: outline as height -> radius
inline float lathe(V p, const Curve &c, float y0, float y1) { float r = std::hypot(p.x, p.z), y = clampf(p.y, y0, y1); return std::max((r - c(y)) * .75f, std::fabs(p.y - (y0 + y1) / 2) - (y1 - y0) / 2); }
// flat outline, given thickness
struct Poly { std::vector<std::pair<float, float>> p; float operator()(float x, float y) const { float d = 1e9; bool in = false; size_t n = p.size(); for (size_t i = 0, j = n - 1; i < n; j = i++) { float ex = p[j].first - p[i].first, ey = p[j].second - p[i].second, wx = x - p[i].first, wy = y - p[i].second, t = clampf((wx * ex + wy * ey) / std::max(1e-12f, ex * ex + ey * ey)); d = std::min(d, sq(wx - ex * t) + sq(wy - ey * t)); if ((p[i].second > y) != (p[j].second > y) && x < ex * (y - p[i].second) / ey + p[i].first) in = !in; } return in ? -std::sqrt(d) : std::sqrt(d); } };
inline float slab(float d2, float z, float h, float e = .002f) { float a = d2 + e, b = std::fabs(z) - h + e; return std::min(std::max(a, b), 0.f) + std::hypot(std::max(a, 0.f), std::max(b, 0.f)) - e; }

// ---- what gets built
typedef std::function<float(V)> Shape;
struct Skin { uint8_t a, b, w, extra; };
typedef std::function<Skin(V)> Rig;
struct Part { std::string group; int mat; float h; int tris; V lo, hi; Shape f; Rig rig; int tuft = 0; };
// which way loose hair lies on a part; bake.py plants it
enum { BARE, PELT, TRIM, BEARD, COMBED, HANGING, CROP, LIGHT };
extern std::vector<Part> parts;
void add(const std::string &g, int mat, float h, int tris, V lo, V hi, Shape f, Rig rig = nullptr);
