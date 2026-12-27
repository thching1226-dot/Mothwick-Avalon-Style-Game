// Shapes to triangles: "surface nets", then each vertex is slid onto the true surface.
#include "sdf.h"
#include <map>
std::vector<Part> parts;
void add(const std::string &g, int mat, float h, int tris, V lo, V hi, Shape f, Rig rig) { parts.push_back({g, mat, h, tris, lo, hi, f, rig}); }
void people(); void props(); void decor();
static V slope(const Shape &f, V p, float e) { return unit({f({p.x + e, p.y, p.z}) - f({p.x - e, p.y, p.z}), f({p.x, p.y + e, p.z}) - f({p.x, p.y - e, p.z}), f({p.x, p.y, p.z + e}) - f({p.x, p.y, p.z - e})}); }
extern "C" {
int start() { parts.clear(); people(); props(); decor(); return parts.size(); }
const char *group(int i) { return parts[i].group.c_str(); }
int mat(int i) { return parts[i].mat; }
int tris(int i) { return parts[i].tris; }
int tuft(int i) { return parts[i].tuft; }
void drop(void *p) { free(p); }
int build(int id, float **ov, int *onv, int **of, int *onf) {
  const Part &P = parts[id]; const float h = P.h; const int B = 12;
  int nx = std::ceil((P.hi.x - P.lo.x) / h / B) * B, ny = std::ceil((P.hi.y - P.lo.y) / h / B) * B, nz = std::ceil((P.hi.z - P.lo.z) / h / B) * B;
  size_t sx = nx + 1, sy = ny + 1, sz = nz + 1; std::vector<float> g(sx * sy * sz, 1e3f);
  auto at = [&](int x, int y, int z) -> float & { return g[(z * sy + y) * sx + x]; };
  auto pos = [&](float x, float y, float z) { return V{P.lo.x + x * h, P.lo.y + y * h, P.lo.z + z * h}; };
  std::vector<uint8_t> live((nx / B) * (ny / B) * (nz / B)); const float R = B * h * .8661f * 1.45f;
#pragma omp parallel for schedule(dynamic)
  for (int b = 0; b < (int)live.size(); b++) {
    int bx = b % (nx / B), by = (b / (nx / B)) % (ny / B), bz = b / (nx / B) / (ny / B); float d = P.f(pos((bx + .5f) * B, (by + .5f) * B, (bz + .5f) * B)); live[b] = std::fabs(d) < R;
  }
#pragma omp parallel for schedule(dynamic)
  for (int z = 0; z <= nz; z++) for (int y = 0; y <= ny; y++) for (int x = 0; x <= nx; x++) {
    bool on = false; for (int k = 0; k < 8 && !on; k++) { int X = x / B - (k & 1), Y = y / B - (k >> 1 & 1), Z = z / B - (k >> 2 & 1); if (((k & 1) && x % B) || ((k >> 1 & 1) && y % B) || ((k >> 2 & 1) && z % B)) continue; if (X < 0 || Y < 0 || Z < 0 || X >= nx / B || Y >= ny / B || Z >= nz / B) continue; on = live[(Z * (ny / B) + Y) * (nx / B) + X]; }
    if (on) at(x, y, z) = P.f(pos(x, y, z));
  }
  std::vector<int> id2(size_t(nx) * ny * nz, -1); std::vector<V> v; std::vector<int> f;
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    float c[8]; int m = 0; bool ok = true; for (int k = 0; k < 8; k++) { c[k] = at(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2 & 1)); if (c[k] > 9e2f) ok = false; if (c[k] < 0) m |= 1 << k; }
    if (!ok || !m || m == 255) continue;
    V s = {0, 0, 0}; int n = 0;
    for (int a = 0; a < 8; a++) for (int d = 0; d < 3; d++) { int b = a | 1 << d; if (b == a || (c[a] < 0) == (c[b] < 0)) continue; float t = c[a] / (c[a] - c[b]); V p = {float(a & 1), float(a >> 1 & 1), float(a >> 2 & 1)}; (d == 0 ? p.x : d == 1 ? p.y : p.z) += t; s = s + p; n++; }
    id2[(size_t(z) * ny + y) * nx + x] = v.size(); v.push_back(pos(x + s.x / n, y + s.y / n, z + s.z / n));
  }
  auto I = [&](int x, int y, int z) { return x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? -1 : id2[(size_t(z) * ny + y) * nx + x]; };
  auto face = [&](int a, int b, int c, int d, bool turn) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) std::swap(b, d); if (len(v[a] - v[c]) < len(v[b] - v[d])) { f.insert(f.end(), {a, b, c, a, c, d}); } else f.insert(f.end(), {a, b, d, b, c, d}); };
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    float a = at(x, y, z); if (a > 9e2f) continue; float b;
    if ((b = at(x + 1, y, z)) < 9e2f && (a < 0) != (b < 0)) face(I(x, y - 1, z - 1), I(x, y, z - 1), I(x, y, z), I(x, y - 1, z), a > 0);
    if ((b = at(x, y + 1, z)) < 9e2f && (a < 0) != (b < 0)) face(I(x - 1, y, z - 1), I(x - 1, y, z), I(x, y, z), I(x, y, z - 1), a > 0);
    if ((b = at(x, y, z + 1)) < 9e2f && (a < 0) != (b < 0)) face(I(x - 1, y - 1, z), I(x, y - 1, z), I(x, y, z), I(x - 1, y, z), a > 0);
  }
#pragma omp parallel for
  for (int i = 0; i < (int)v.size(); i++) for (int k = 0; k < 4; k++) { float d = P.f(v[i]); if (std::fabs(d) < h * .02f) break; v[i] = v[i] - slope(P.f, v[i], h * .4f) * clampf(d * .8f, -h * .5f, h * .5f); }
  *onv = v.size(); *onf = f.size() / 3; *ov = (float *)malloc(v.size() * 12 + 4); *of = (int *)malloc(f.size() * 4 + 4); memcpy(*ov, v.data(), v.size() * 12); memcpy(*of, f.data(), f.size() * 4); return v.size();
}
// How far points are from everything in a group: below zero is inside. Used to look for collisions.
void probe(const char *g, const float *p, int n, float *out) {
  std::vector<const Part *> in; for (auto &q : parts) if (q.group == g) in.push_back(&q);
#pragma omp parallel for schedule(static, 256)
  for (int i = 0; i < n; i++) { V v = {p[i * 3], p[i * 3 + 1], p[i * 3 + 2]}; float d = 1; for (auto *q : in) { V c = (q->lo + q->hi) * .5f, h = (q->hi - q->lo) * .5f; float o = box(v, c, h); if (o < .03f) d = std::min(d, o > .004f ? std::max(o, q->f(v)) : q->f(v)); } out[i] = d; }
}
// Normals from the shape itself, how sheltered each point is from open air, and which bones carry it.
void finish(int id, const float *v, int n, float *nrm, float *ao, uint8_t *skin) {
  const Part &P = parts[id]; std::vector<const Part *> near; for (auto &q : parts) if (q.group == P.group) near.push_back(&q);
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V p = {v[i * 3], v[i * 3 + 1], v[i * 3 + 2]}, m = slope(P.f, p, P.h * .6f); nrm[i * 3] = m.x; nrm[i * 3 + 1] = m.y; nrm[i * 3 + 2] = m.z;
    V t = unit(std::fabs(m.y) < .9f ? cross({0, 1, 0}, m) : cross({1, 0, 0}, m)), b = cross(m, t); float open = 0, all = 0;
    for (int k = 0; k < 13; k++) { float el = k == 0 ? 1.5708f : k < 6 ? 1.0f : .42f, az = k * 2.39996f, w = std::sin(el); V d = m * std::sin(el) + (t * std::cos(az) + b * std::sin(az)) * std::cos(el); float s = .004f, vis = 1;
      for (int j = 0; j < 6; j++) { s = .006f * std::pow(1.95f, j); V q = p + m * .003f + d * s; float c = 1e9; for (auto *o : near) { if (q.x < o->lo.x - s || q.y < o->lo.y - s || q.z < o->lo.z - s || q.x > o->hi.x + s || q.y > o->hi.y + s || q.z > o->hi.z + s) continue; c = std::min(c, o->f(q)); } vis = std::min(vis, clampf(.5f + c / (s * .75f))); }
      open += vis * w; all += w; }
    ao[i] = open / all; Skin s = P.rig ? P.rig(p) : Skin{0, 0, 255, 0}; skin[i * 4] = s.a; skin[i * 4 + 1] = s.b; skin[i * 4 + 2] = s.w; skin[i * 4 + 3] = s.extra;
  }
}
}
