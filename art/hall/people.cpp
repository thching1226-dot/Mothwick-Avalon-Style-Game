// The people round the table. All are sculpted sitting down, facing +z, feet on y = 0.
#include "sdf.h"

// bones, in the order hall.js expects
enum { ROOT, SPINE, CHEST, NECK, HEAD, JAW, LID, CLAV, UPPER, FORE, HAND, FA, FB, IA, IB, THUMB, THIGH = 25, SHIN };
static const V S = {.182f, 1.235f, -.012f}, E = {.250f, .985f, .118f}, W = {.196f, 1.000f, .362f};
static float pleat(float x) { return .42f - std::pow(std::fabs(std::sin(x * .5f)), .75f); }
static Skin two(int a, int b, float t) { return {uint8_t(a), uint8_t(b), uint8_t(255 * clampf(1 - t)), 0}; }

// ---------------------------------------------------------------- the head
// The faces come from heads.py: their skin is ready made, and here only the distance to it matters, so that everything that
// grows on a head or is pulled over it can be sculpted to fit.
static const V HC = {0, 1.428f, .022f}, G0 = {-.125f, -.300f, -.150f}; static const float GS = .0025f; static const int GX = 101, GY = 187, GZ = 119;
struct Mark { float eye, seam, lip, noseY, noseZ, chin, top, wide, lobe[3]; };
static std::vector<float> grids; static Mark M[10];
extern "C" void heads(const float *g, const float *marks) { grids.assign(g, g + size_t(10) * GX * GY * GZ); memcpy(M, marks, sizeof M); }
static float skull(V q, int i) {
  if (grids.empty()) return egg(q, {0, 0, -.01f}, {.075f, .115f, .1f});
  V c = {(q.x - G0.x) / GS, (q.y - G0.y) / GS, (q.z - G0.z) / GS}, k = {clampf(c.x, 0, GX - 1.001f), clampf(c.y, 0, GY - 1.001f), clampf(c.z, 0, GZ - 1.001f)}; int x = k.x, y = k.y, z = k.z; float a = k.x - x, b = k.y - y, e = k.z - z;
  const float *g = &grids[size_t(i) * GX * GY * GZ + (size_t(z) * GY + y) * GX + x]; auto at = [&](int X, int Y, int Z) { return g[(size_t(Z) * GY + Y) * GX + X]; };
  float d = mix(mix(mix(at(0, 0, 0), at(1, 0, 0), a), mix(at(0, 1, 0), at(1, 1, 0), a), b), mix(mix(at(0, 0, 1), at(1, 0, 1), a), mix(at(0, 1, 1), at(1, 1, 1), a), b), e); return d + len(c - k) * GS;
}
// the same without the ears, for hair that covers them
static float scalp(V q, int i) { V m = flip(q); float d = skull(q, i), e = step01(1.25f, .85f, std::hypot((m.y + .008f) / .042f, (m.z + .012f) / .036f)) * step01(.056f, .066f, m.x); return mix(d, m.x - M[i].wide * .945f, e); }
// something fixed to the head: hair, hats
static Skin onHead(V) { return two(HEAD, HEAD, 0); }
static Skin onHeadFall(V p) { float t = step01(HC.y - .07f, HC.y - .20f, p.y); return p.y < HC.y - .20f ? two(CHEST, NECK, 1 - step01(HC.y - .20f, HC.y - .27f, p.y)) : two(HEAD, NECK, t); }
static Skin onBeard(V p) { float t = step01(HC.y - .045f, HC.y - .085f, p.y) * step01(HC.y - .34f, HC.y - .12f, p.y); return two(HEAD, JAW, t); }
static float strand(V p, float u, float size, float seed) { float w = noise({u * 34, p.y * 9 + seed, seed}) * .6f; return size * (.62f * std::sin(u * 210 + w * 5 + noise(p * 38) * 2.2f) + .5f * noise({u * 520, p.y * 26, seed + 4}) + .35f * std::sin(u * 74 + w * 3)); }
static void head(const std::string &g, int i) {
  add(g, 0, .003f, -1, HC + V{-.13f, -.27f, -.15f}, HC + V{.13f, .145f, .14f}, [=](V p) { return skull(p - HC, i); }, onHead); // the skin, from heads.py
  add(g, 12, .0021f, 900, HC + V{-.05f, -.02f, .05f}, HC + V{.05f, .022f, .09f}, [=](V p) { return ball(flip(p - HC), {.0310f, .0010f, .0672f}, M[i].eye * .985f); }, [](V p) { Skin s = onHead(p); s.extra = p.x > 0 ? 255 : 0; return s; });
}
// Hair lies on the skull: an offset of it, cut away over the face.
struct Hair { float lift = .010f, front = .066f, side = -.01f, size = .0022f, back = -.06f; bool ears = false; float shaved = 0; };
static float cap(V p, int i, const Hair &h) {
  V q = p - HC, m = flip(q); float d = h.ears ? skull(q, i) : scalp(q, i), az = std::atan2(q.x, q.z + .02f), u = std::fabs(az) / 3.14f;
  float hl = mix(h.front, h.side, step01(.036f, .070f, m.x)) + .0045f * noise({q.x * 240, q.z * 120, 3}), away = q.z > -.02f ? step01(-.002f, .028f, q.y - hl) : 1;
  float top = h.shaved > 0 ? step01(.050f, .034f, m.x - .010f * step01(.05f, .10f, q.y)) * step01(-.01f, .045f, q.y) : 1; // clipped sides, long on top
  float lift = mix(.0022f, h.lift * (.55f + .45f * step01(-.02f, .06f, q.y)) * mix(.06f, 1, away) * (h.shaved > 0 ? 1 + .55f * step01(.06f, -.05f, q.z) : 1), top) + strand(q, u, h.size * .62f, 3) * mix(.4f, 1, away) * mix(.25f, 1, top);
  float s = d - lift, line = q.y - hl;
  if (q.z > -.012f) s = smax(s, h.side > -.05f || m.x < .05f ? -line * .8f + (q.z < .004f ? (q.z - .004f) * 2.2f : 0) : s, .004f);
  if (h.ears) s = smax(s, -egg(m, {.086f, -.010f, -.008f}, {.026f, .037f, .027f}), .004f);
  if (h.shaved > 0) s = smax(s, m.x - .052f - .020f * step01(.05f, .10f, q.y) - .012f * step01(.0f, -.08f, q.z), .008f);
  s = smax(s, h.back - q.y - .010f * std::cos(q.x * 25), .006f);
  return s * .72f;
}
static void hairCap(const std::string &g, int i, Hair h, int tris = 4200) { add(g, 3, .0028f, tris, HC + V{-.120f, -.16f, -.155f}, HC + V{.120f, .16f, .125f}, [=](V p) { return cap(p, i, h); }, onHeadFall); parts.back().tuft = h.shaved > 0 ? COMBED : CROP; }
static float lock(V p, const Tube &t, float size, float seed) { float d = t(p); return (d + size * (std::sin(std::atan2(p.x * 37 + p.z * 11, p.z * 41 - p.x * 7) * 1.0f + (p.x + p.z * .6f) * 760 + 6 * noise({p.x * 20, p.y * 11, seed})) * .7f + .5f * noise({p.x * 260, p.y * 20, p.z * 260}))) * .75f; }
// three strands wound round each other along a line; `out` says which way the flat side faces
static float plait(V p, const Tube &t, float turns, V out) {
  float s = 0; float d0 = t(p, &s); if (d0 > .012f) return d0 * .8f; float k = s * (t.p.size() - 1); size_t i = std::min(t.p.size() - 2, (size_t)k); V c = mix(t.p[i], t.p[i + 1], k - i), dir = unit(t.p[i + 1] - t.p[i]), side = unit(cross(dir, out)), o = cross(side, dir), v = p - c; float r = mix(t.r[i], t.r[i + 1], k - i), a = dot(v, side), b = dot(v, o), best = 1e9f;
  for (int j = 0; j < 3; j++) { float f = s * turns * 2 * PI + j * 2.0944f; float x = a - r * .62f * std::sin(f), y = b - r * .30f * std::sin(2 * f); best = smin(best, std::hypot(x, y) - r * .52f, .0012f); }
  return (best + .0007f * std::sin(a * 900 + s * 260)) * .6f;
}
static void plaits(const std::string &g, std::vector<Tube> L, std::vector<float> turns, V lo, V hi, int tris, V out = {0, .15f, 1}) {
  add(g, 3, .0021f, tris, HC + lo, HC + hi, [=](V p) { float d = 1e9f; for (size_t i = 0; i < L.size(); i++) d = std::min(d, plait(p, L[i], turns[i], out)); return d; }, onHeadFall);
}
// A beard: how far it hangs below the chin, how full it is, how far it curls; and whether there is a moustache.
struct Beard { float down = .03f, full = 1, curl = 0; bool tash = true; float cheek = 0; int tris = 4600; };
static float tashLine(V m, int i) { return M[i].seam + .0150f - .95f * m.x * m.x * 11 * step01(.004f, .04f, m.x) - .10f * m.x; }
static void beard(const std::string &g, int i, Beard B) {
  add(g, 3, .0025f, B.tris, HC + V{-.095f, M[i].chin - B.down - .03f, -.02f}, HC + V{.095f, .015f, .150f}, [=](V p) {
    const Mark &k = M[i]; V q = p - HC, m = flip(q); float d = scalp(q, i), edge = mix(k.seam + .016f, -.006f, step01(.026f, .068f, m.x)) - B.cheek * step01(.03f, .05f, m.x) * step01(.075f, .06f, m.x);
    float grow = step01(edge + .004f, edge - .030f, q.y), thick = -.0012f + .0030f * step01(edge + .002f, edge - .012f, q.y) + B.full * (.0045f + .0085f * step01(k.seam, k.chin + .01f, q.y)) * grow; d -= thick;
    d = smax(d, (q.y - edge - .004f * noise({m.x * 260, 0, 7.f + i})) * .7f, .003f); d = smax(d, (.000f + .034f * step01(k.seam, k.chin, q.y) - q.z) * .8f, .006f);
    if (B.down > .02f) { float y0 = k.chin + .012f, L = clampf((y0 - q.y) / (B.down + .012f)), w = mix(.043f, .011f, std::pow(L, 1.35f)) * (.75f + .25f * B.full); V c = {B.curl * .010f * std::sin(q.y * 38), 0, k.lip - .034f + .016f * std::sin(L * 2.7f) - .014f * L}; float b = (std::hypot((q.x - c.x) / w, (q.z - c.z) / (w * .60f)) - 1) * w * .55f; b = std::max(b, std::max(q.y - y0 - .006f, k.chin - B.down - q.y)); d = smin(d, b, .018f); }
    d = smax(d, -egg(q, {0, k.seam - .0015f, k.lip}, {.0225f, .0092f, .030f}), .003f);
    if (B.tash) { float y = tashLine(m, i), h = mix(.0062f, .0036f, step01(.0f, .036f, m.x)); float t = std::max(skull(q, i) - .0062f * step01(.040f, .026f, m.x) - .001f, std::fabs(q.y - y) - h); t = std::max(t, m.x - .037f); t = std::max(t, .03f - q.z); d = smin(d, t, .004f); }
    return (d + strand(q, std::atan2(q.x, q.z) / 3.14f, .0024f, 8)) * .72f;
  }, onBeard); parts.back().tuft = BEARD;
}

// ---------------------------------------------------------------- hands
// Sculpted flat in their own space: fingers along +z, back of the hand up, thumb toward -x.
static const V KN[4] = {{-.0300f, .003f, .0830f}, {-.0095f, .0055f, .0870f}, {.0110f, .0045f, .0840f}, {.0295f, .000f, .0770f}};
static const float FL[4] = {.070f, .078f, .072f, .056f};
static float hand(V p) {
  float d = egg(p, {.000f, .000f, .045f}, {.0420f, .0170f, .050f}); d = smin(d, box(p, {0, 0, .050f}, {.036f, .0100f, .034f}, .010f), .012f);
  d = smin(d, cone(p, {0, 0, -.045f}, {0, 0, .012f}, .0250f, .0260f), .022f);
  d = smin(d, egg(p, {-.030f, -.008f, .030f}, {.017f, .013f, .030f}), .012f); // ball of the thumb
  for (int i = 0; i < 4; i++) { V a = KN[i], u = unit({(i - 1.5f) * .055f, -.16f, 1}); float L = FL[i]; V b = a + u * (L * .45f), c = b + unit(u + V{0, -.20f, 0}) * (L * .32f), e = c + unit(u + V{0, -.42f, 0}) * (L * .23f); float r = i == 3 ? .0070f : .0082f;
    float k = smin(cone(p, a, b, r * 1.12f, r), smin(cone(p, b, c, r * 1.03f, r * .92f), cone(p, c, e, r * .94f, r * .78f), .002f), .002f); d = smin(d, k, .0065f); d = smin(d, ball(p, a + V{0, .0016f, 0}, r * 1.16f), .005f);
    if (i) { V o = (KN[i] + KN[i - 1]) * .5f; d = smax(d, -egg(p, o + V{0, 0, .026f}, {.0016f, .02f, .020f}), .003f); }
    d = std::max(d, -std::max(ball(p, e + V{0, .0072f, .001f}, .0042f), 0.f)); }
  V t0 = {-.034f, -.006f, .030f}, t1 = {-.058f, -.010f, .062f}, t2 = {-.064f, -.012f, .088f};
  d = smin(d, smin(cone(p, t0, t1, .0125f, .0098f), cone(p, t1, t2, .0100f, .0080f), .003f), .010f);
  return d;
}
static Skin handRig(V p) {
  Skin s = two(HAND, FORE, step01(.004f, -.034f, p.z)); s.extra = 0;
  if (p.x < -.040f && p.z > .030f && p.z < .102f && p.x < -.040f - (p.z - .078f) * .25f) return two(HAND, THUMB, step01(-.040f, -.050f, p.x));
  if (p.z > .072f) { bool idx = p.x < -.0195f - (p.z - .083f) * .02f; int A = idx ? IA : FA, B = idx ? IB : FB; float L = idx ? .030f : .033f; s = p.z > .084f + L * .72f ? two(A, B, step01(.083f + L * .72f, .083f + L * 1.28f, p.z)) : two(HAND, A, step01(.074f, .092f, p.z)); s.extra = 90 * step01(.13f, .16f, p.z); }
  return s;
}
// the forearm points from E to W; hands and cuffs are turned to follow it
static V fwd = unit(W - E), side_ = unit(cross({0, 1, 0}, fwd)), up_ = cross(fwd, side_);
static V intoHand(V p) { V q = p - W; return {dot(q, side_), dot(q, up_), dot(q, fwd)}; }

// ---------------------------------------------------------------- sleeves
static Skin armRig(V p) {
  float el = along(p, S, E), fo = along(p, E, W); V bis = unit(unit(E - S) + unit(W - E)); float t = dot(p - E, bis);
  if (t < -.055f) return el < .16f ? two(UPPER, CLAV, step01(.16f, -.12f, el) * .85f) : two(UPPER, UPPER, 0);
  (void)fo; return two(UPPER, FORE, step01(-.055f, .055f, t));
}
static float sleeve(V p, int kind) {
  float a = clampf(along(p, S, E)), b = clampf(along(p, E, W), 0, 1.02f); V u = unit(E - S), f = fwd;
  float ra = kind == 1 ? mix(.0615f, .0500f, step01(.10f, .66f, a)) : kind == 2 ? mix(.0580f, .0520f, a) : mix(.0575f, .0545f, a), rb = kind == 0 ? mix(.054f, .061f, step01(.3f, 1, b)) : kind == 1 ? mix(.0500f, .040f, b) : mix(.054f, .046f, b);
  float d1 = cone(p, S + V{-.014f, .002f, -.002f}, E, ra, ra), d2 = cone(p, E, W - f * .006f, rb, rb);
  if (kind == 0) { V q = p - W; float drop = step01(.35f, 1.f, b); V c = E + f * (.25f * b) + V{0, -.018f * drop, 0}; float g = (std::hypot(dot(p - c, side_) / 1.0f, dot(p - c, up_) / (1 + .16f * drop)) - rb) * .74f; g = std::max(g, dot(q, f) - .004f + .012f * std::sin(std::atan2(dot(p - c, side_), dot(p - c, up_)) * 3)); d2 = std::max(g, -dot(p - E, f) - .02f); d2 = smin(d2, ball(p, E, .055f), .02f); }
  float d = smin(d1, d2, .020f);
  // cloth: long folds hanging from the shoulder, tight creases where the elbow bends
  float ang = std::atan2(dot(p - S, side_), dot(p - S, cross(u, side_))); float inner = clampf(dot(unit(p - E), unit(unit(S - E) + unit(W - E))) * .5f + .5f);
  float cr = std::exp(-sq(len(p - E) / .075f)) * inner; d += .0085f * cr * pleat(dot(p - E, unit(unit(E - S) - unit(W - E))) * 205 + 3.0f * noise(p * 18));
  float am = kind == 2 ? .3f : 1; d += am * (.0098f * pleat(ang * 4 + a * 9 + 3.4f * noise(p * 8)) * step01(.02f, .35f, a) * (1 - cr) * step01(.52f, .30f, b) + .0085f * step01(.05f, .35f, b) * step01(.50f, .34f, b) * pleat(b * 19 + ang * 1.5f + 4 * noise(p * 11)) * (1 - cr) + .0042f * fbm({p.x * 16, p.y * 9, p.z * 16}, 3));
  if (kind == 0) { V q = p - W; float x = dot(q, f); float in = (std::hypot(dot(p - (E + f * (.25f * b) + V{0, -.018f * step01(.35f, 1.f, b), 0}), side_), dot(p - (E + f * (.25f * b) + V{0, -.018f * step01(.35f, 1.f, b), 0}), up_) / (1 + .16f * step01(.35f, 1.f, b))) - (rb - .0068f)) * .74f; if (x > -.10f) d = smax(d, -std::max(in, -.10f - x), .003f); }
  else { V q = p - W; d = smax(d, dot(q, f) + (kind == 1 ? .115f : .060f), .004f); } // the rest is under the bracer
  return d * .85f;
}
static Skin cuffRig(V p) { Skin s = armRig(p); float x = along(p, E, W); s.extra = 255 * clampf((x - .60f) / .52f); return s; }
static Skin foreRig(V) { return two(FORE, FORE, 0); }
// A bracer: thick leather with a raised plate on top, bound at both ends and held by three straps with buckles.
static float around(V q) { return std::hypot(q.x, q.y); }
static float braceR(float z) { return mix(.0530f, .0405f, clampf((z + .135f) / .135f)); }
static const float STRAP[3] = {-.030f, -.066f, -.102f};
static float bracer(V p) {
  V q = intoHand(p); float r = braceR(q.z), rr = around(q), a = std::atan2(q.x, q.y), z = std::fabs(q.z + .064f) - .064f, off = .0030f;
  float pl = std::fabs(a) * r - .026f + .010f * step01(-.02f, .0f, q.z); off += .0030f * step01(.0015f, -.0015f, pl) + .0016f * step01(.0045f, .002f, std::fabs(pl + .005f)) * step01(.001f, -.001f, pl); // the plate and the welt round it
  off += .0024f * step01(-.0075f, -.0055f, z); // bound ends
  float d = std::max(std::max(rr - r - off, r - .0015f - rr), z);
  for (float s : STRAP) d = smin(d, std::max(std::max(rr - r - .0072f, r - rr), std::fabs(q.z - s) - .0056f), .0014f);
  return (d + .0006f * fbm(p * 90, 2)) * .85f;
}
static float bracerIron(V p) {
  V q = intoHand(p); float d = 1e9f, a = std::atan2(q.x, q.y), rr = around(q);
  for (float s : STRAP) { float r = braceR(s) + .0078f, t = (a - 1.02f) * r, z = q.z - s; V w = {t, z, rr - r}; float fr = std::fabs(std::max(std::fabs(t) - .0078f, std::fabs(z) - .0080f)) - .0017f; d = std::min(d, std::max(fr, std::fabs(w.z) - .0019f)); d = std::min(d, rod(w, {-.0078f, 0, .0012f}, {.0090f, 0, .0016f}, .0014f));
    for (int k = -1; k <= 1; k += 2) d = std::min(d, ball({(a - k * .30f) * r, z, rr - r}, {0, 0, -.0004f}, .0036f)); }
  return d * .8f;
}
static float glove(V p) { // no fingers; stops at the first joints
  float h = hand(p), end = p.x < -.038f && p.z > .028f ? p.z - .064f : p.z - .104f + .6f * std::max(0.f, p.x); float d = std::max(std::max(h - .0024f - .0012f * step01(-.008f, -.002f, end), end), -.040f - p.z);
  d = smin(d, std::max(std::max(h - .0052f, std::fabs(p.z - .052f) - .015f), std::max(std::fabs(p.x + .001f) - .026f, -p.y)), .002f); return (d + .0005f * fbm(p * 120, 2)) * .85f; // and a pad over the knuckles
}

// ---------------------------------------------------------------- bodies
static Skin bodyRig(V p) {
  if (p.y < .845f && p.z > .06f) { // lap and shins: hips at (0, .745, .02), knees at (0, .715, .43)
    V b = unit(V{0, 1, 1}); float k = dot(V{0, p.y - .715f, p.z - .43f}, b); if (p.z > .30f && k > -.09f) return two(THIGH, THIGH, 0);
    if (p.z > .10f && p.y < .66f) return two(THIGH, SHIN, step01(.66f, .56f, p.y)); // cloth below the thighs hangs from the knees
    return two(ROOT, THIGH, step01(.06f, .19f, p.z) * step01(.845f, .80f, p.y)); }
  if (p.y < .70f || p.z > .20f) return two(ROOT, ROOT, 0);
  Skin s = p.y < .90f ? two(ROOT, SPINE, step01(.72f, .90f, p.y)) : p.y < 1.06f ? two(SPINE, CHEST, step01(.90f, 1.06f, p.y)) : two(CHEST, CHEST, 0);
  if (p.y > 1.10f && std::fabs(p.x) > .085f) { float t = step01(.085f, .20f, std::fabs(p.x)) * step01(1.10f, 1.20f, p.y) * .9f; s = two(CHEST, p.x > 0 ? CLAV : CLAV + 64, t); } // +64: the right side, sorted out by the baker
  if (p.y > 1.30f && std::fabs(p.x) < .085f) s = two(CHEST, NECK, step01(1.30f, 1.40f, p.y) * .8f);
  return s;
}
static Skin kindRig(V p, uint8_t kind) { Skin s = bodyRig(p); s.extra = kind; return s; } // tells gfx.js how a piece of leather is worked
struct Build { float wide = 1, belly = 0, chest = 0, waist = 0, neck = 1.300f, open = 0; float seed = 0; };
// folds = 0 gives the body without its cloth, which is what leather lies on
static float torso(V p, const Build &b, float folds = 1) {
  static const Curve w = {{{.62f, .200f}, {.74f, .188f}, {.90f, .152f}, {1.02f, .162f}, {1.14f, .180f}, {1.215f, .170f}, {1.265f, .118f}, {1.300f, .070f}, {1.36f, .060f}}}, z = {{{.62f, .150f}, {.74f, .138f}, {.90f, .112f}, {1.02f, .116f}, {1.14f, .118f}, {1.215f, .098f}, {1.265f, .078f}, {1.300f, .064f}, {1.36f, .058f}}};
  V m = flip(p); float y = p.y, in = b.waist * std::exp(-sq((y - .975f) / .075f)), W0 = w(y) * b.wide * (1 - .20f * in), Z = z(y) * mix(1, b.wide, .5f) * (1 - .10f * in);
  V c = {0, 0, -.012f - .020f * step01(1.0f, 1.3f, y) + .02f * step01(.9f, .7f, y)};
  float r = std::pow(std::pow(m.x / W0, 2.35f) + std::pow(std::fabs(p.z - c.z) / Z, 2.35f), 1 / 2.35f); float d = (r - 1) * std::min(W0, Z) * .9f; d = std::max(d, y - 1.42f);
  d = smin(d, egg(p, {0, .90f - .03f * b.waist, .055f}, {.140f - .012f * b.waist, .125f - .025f * b.waist, .075f + .10f * b.belly}), .05f);
  if (b.chest > 0) d = smin(d, egg(m, {.052f, 1.115f, .062f}, {.080f, .082f, .040f + .034f * b.chest}), .055f);
  d = smin(d, cone(m, {.050f, 1.292f, -.030f}, {.158f, 1.232f, -.016f}, .036f, .0455f), .030f); // the slope from the neck, and the point of the shoulder
  d = smin(d, egg(m, {.092f, 1.150f, -.092f}, {.062f, .078f, .030f}), .04f); // shoulder blades
  // lap and knees under the cloth
  float leg = cone(m, {.085f, .745f, .02f}, {.135f, .725f, .43f}, .098f, .074f); leg = smin(leg, cone(m, {.135f, .700f, .435f}, {.150f, .10f, .46f}, .076f, .085f), .05f);
  d = smin(d, leg, .07f); d = smin(d, box(p, {0, .43f, .33f}, {.15f, .27f, .13f}, .08f), .09f);
  if (folds <= 0) return d * .8f;
  // folds: hanging from the shoulders, gathered at the belt, spread over the knees
  float ang = std::atan2(p.x, p.z + .02f), up = step01(.92f, 1.00f, y), low = 1 - step01(.80f, .90f, y);
  float s = b.seed, e = 0; e += up * step01(1.265f, 1.175f, y) * .0185f * pleat(ang * 14 + 4.2f * noise({ang * 1.6f, y * 4, s}) + y * 4) * (.60f + .55f * noise({ang * 3, y * 3, s + 5}));
  e += up * .0095f * pleat((m.x * .9f + y) * 68 + 3 * noise({p.x * 9, y * 9, p.z * 9 + s})) * step01(1.02f, 1.14f, y) * step01(1.25f, 1.20f, y) * step01(.05f, .12f, m.x) * step01(-.02f, .04f, p.z); // pulled from the armpit to the breastbone
  e += low * .015f * pleat(m.x * 66 + 4.5f * noise({p.x * 6, p.y * 4, p.z * 4 + s})) * step01(.36f, .52f, p.z + (.8f - y)) ; e += .009f * fbm({p.x * 11, y * 7, p.z * 11 + s}, 3);
  e += .0130f * std::exp(-sq((y - .935f) / .065f)) * pleat(ang * 21 + 2 * noise({ang * 3, s, y * 9})); // gathered in by the belt
  return (d + e * folds) * .8f;
}
static float beltAt(float ang) { return .905f + .012f * std::cos(ang); }
// how far out a body reaches at some height, looking from the front
static float front(const Build &b, float x, float y, float off) { float a = .0f, c = .34f, z = 0; for (int k = 0; k < 13; k++) { z = (a + c) / 2; (torso({x, y, z}, b, 0) - off < 0 ? a : c) = z; } return z; }
static float hem(V p, const Build &b) { return p.y - b.neck + .055f * clampf((p.z + .02f) * 9, -.35f, 1.f) * (1 + b.open); }
static float cloth(V p, const Build &b, float folds) { float d = torso(p, b, folds), n = hem(p, b); d = smax(d, n, .008f); d = smax(d, -std::max(std::max(d + .0125f, -.050f - n), std::hypot(p.x, p.z + .01f) - .115f), .004f); V m = flip(p); return smax(d, -cone(m, S + V{-.004f, .004f, 0}, E, .040f, .040f), .012f); }
// a disc of metal lying on the body: rim, ring of beads and a knot in the middle
static float medal(V p, V c, float r, int petals) { V q = p - c; q = turnX(q, .05f); float l = std::hypot(q.x, q.y), a = std::atan2(q.x, q.y), h = .0030f + .0022f * step01(.86f, .92f, l / r) + .0016f * step01(.16f, .0f, std::fabs(l / r - .55f + .16f * std::cos(a * petals)) - .02f) + .0030f * step01(.24f, .10f, l / r); return std::max(l - r, std::fabs(q.z) - h) * .8f; }
static void belt(const std::string &g, const Build &b, float half, float r) {
  add(g, 5, .0040f, 1300, {-.27f, .85f, -.22f}, {.27f, .96f, .30f}, [=](V p) { float a = std::atan2(p.x, p.z), y = std::fabs(p.y - beltAt(a)), t = torso(p, b, 0); return std::max(t - .0120f - .0020f * step01(half - .008f, half - .005f, y), y - half) * .9f; }, [](V p) { return kindRig(p, 200); });
  if (r > 0) { V c = {0, .917f, front(b, 0, .917f, .0150f)}; add(g, 4, .0021f, 800, c - V{r + .004f, r + .004f, .02f}, c + V{r + .004f, r + .004f, .02f}, [=](V p) { return medal(p, c, r, 6); }, bodyRig); }
  else { V c = {0, .917f, front(b, 0, .917f, .0150f)}; add(g, 4, .0022f, 420, c - V{.035f, .035f, .02f}, c + V{.035f, .035f, .02f}, [=](V p) { V q = p - c; float f = std::fabs(std::max(std::fabs(q.x) - .017f, std::fabs(q.y) - .021f)) - .0040f; return std::min(std::max(f, std::fabs(q.z) - .0040f), rod(q, {-.017f, 0, .002f}, {.019f, 0, .003f}, .0026f)); }, bodyRig); }
}
// Leather over the body: where it is cut away for the neck and the arms, and how it is put together.
static float armhole(V p, float r) { V m = flip(p); return r - cone(m, S + V{-.012f, .006f, 0}, S + (E - S) * .6f, 0, 0); }
static float leather(V p, const Build &b, int kind) {
  V m = flip(p); float d = torso(p, b, 0), y = p.y, a = std::atan2(p.x, p.z + .02f), fr = step01(-.01f, .03f, p.z), top, off = .0125f;
  if (kind == 2) top = y - mix(1.205f, 1.172f + .020f * std::exp(-sq((m.x - .070f) / .035f)) , fr); // a bodice, cut across the breast
  else top = y - mix(1.292f, 1.268f - .062f * std::exp(-sq(m.x / .050f)), fr);
  float M = smax(top, armhole(p, kind == 2 ? .074f : .070f), .01f); M = std::max(M, m.x - .150f - .3f * std::max(0.f, 1.13f - y)); M = std::max(M, .915f - y);
  if (kind == 0) { // plates over the belly, each lapping the next; one piece above, with a welt down the middle and under the breast
    float f = (1.062f - y) / .0335f; if (f > 0) off += .0052f * (f - std::floor(f)) - .0010f; else { off += .0032f * step01(0, .004f, y - 1.062f); off -= .0030f * std::exp(-sq(m.x / .0022f)); off += .0020f * step01(.0045f, .0025f, std::fabs(m.x - .010f)); float c = std::hypot(m.x - .062f, (y - 1.150f) * .95f); off += .0022f * step01(.0040f, .0020f, std::fabs(c - .052f)) * step01(1.16f, 1.12f, y); }
  } else if (kind == 1) { // quilted: diamonds pulled in by the stitching
    float u = a * .155f, v = y * .92f; float s1 = std::fabs(std::sin((u + v) * 88)), s2 = std::fabs(std::sin((u - v) * 88)); off += .0048f * std::pow(std::min(s1, s2), .45f) - .0015f; off -= .0040f * std::exp(-sq((m.x - .004f) / .0030f)) * step01(0, .03f, p.z);
  } else { off += .0024f * step01(.0040f, .0020f, std::fabs(m.x - .058f - .20f * std::fabs(y - 1.03f))); off -= .0060f * std::exp(-sq(std::max(0.f, m.x - .006f) / .0030f)) * step01(0, .03f, p.z); } // boned, and open down the front
  off += .0024f * step01(-.0095f, -.0070f, M); // every edge is bound
  return smax(d - off, M, .0030f) * .9f;
}
// Straps crossed over the chest: each lies in a plane that runs over one shoulder and under the other arm.
struct Sash { V n; float c; float off; };
static Sash sash(int s, float x0, float y0, float x1, float y1, float off) { V d = unit(V{s * (x1 - x0), y1 - y0, 0}), n = {d.y, -d.x, 0}; return {n, dot(n, {s * x0, y0, 0}), off}; }
static float strap(V p, const Build &b, const Sash &s, float half) { float e = std::fabs(dot(p, s.n) - s.c), d = torso(p, b, 0); return std::max(std::max(d - s.off - .0042f + .0016f * step01(half - .004f, half - .002f, e) * 0 - .0014f * step01(half - .0045f, half - .0030f, e), e - half), std::max(.915f - p.y, p.y - 1.34f)) * .85f; }
static void straps(const std::string &g, const Build &b, std::vector<Sash> L, float half, bool boss) {
  add(g, 5, .0034f, int(1500 * L.size()), {-.24f, .90f, -.20f}, {.24f, 1.35f, .26f}, [=](V p) { float d = 1e9f; for (auto &s : L) d = std::min(d, strap(p, b, s, half)); return d; }, bodyRig);
  std::vector<V> dots; std::vector<std::pair<V, V>> frames; for (auto &s : L) { V dir = {-s.n.y, s.n.x, 0}; if (dir.y > 0) dir = dir * -1; V o = s.n * s.c; for (int i = -5; i <= 6; i++) { V q = o + dir * ((o.y - 1.10f) / -dir.y * 1.f + i * .034f); if (q.y > 1.255f || q.y < .955f || std::fabs(q.x) > .125f || (boss && std::hypot(q.x, q.y - 1.095f) < .040f)) continue; V c = {q.x, q.y, front(b, q.x, q.y, s.off + .0042f)}; if (i == -3) frames.push_back({c, dir}); else dots.push_back(c); } }
  add(g, 4, .0020f, 60 * int(dots.size()) + 260 * int(frames.size()) + (boss ? 700 : 0), {-.20f, .92f, .0f}, {.20f, 1.30f, .28f}, [=](V p) { float d = 1e9f; for (auto &c : dots) d = std::min(d, ball(p, c, .0046f));
    for (auto &f : frames) { V q = p - f.first; if (dot(q, q) > .002f) { d = std::min(d, len(q) - .035f); continue; } V n = unit(V{f.first.x * 2.2f, .10f, .20f}), t = unit(cross(n, f.second)); V w = {dot(q, t), dot(q, f.second), dot(q, n)}; float r = std::fabs(std::max(std::fabs(w.x) - half - .0030f, std::fabs(w.y) - .0110f)) - .0024f; d = std::min(d, std::min(std::max(r, std::fabs(w.z) - .0028f), rod(w, {0, -.0115f, .0018f}, {0, .0125f, .0026f}, .0019f))); }
    if (boss) d = std::min(d, medal(p, {0, 1.095f, front(b, 0, 1.095f, .0225f)}, .029f, 8)); return d * .85f; }, bodyRig);
}
// Strips that hang from the belt, with a woven border
static void tabs(const std::string &g, const Build &b, int mat) { add(g, mat, .0044f, 1100, {-.25f, .70f, -.05f}, {.25f, .90f, .27f}, [=](V p) { float a = std::atan2(p.x, p.z + .02f), i = std::round(a / .46f), w = std::fabs(a - i * .46f) * std::hypot(p.x, p.z + .02f) - (i == 0 ? .034f : .022f); return std::max(std::max(torso(p, b, 0) - .0150f, w), std::max(std::max(p.y - .892f, .742f + .02f * std::fabs(i) - p.y), std::fabs(i) > 3 ? 1.f : p.z - .25f)) * .85f; }, bodyRig); }

// Layers of leather on the point of the shoulder. Each follows the arm a little more than the one above.
static const float LAME[5] = {-.090f, .006f, .036f, .064f, .092f};
static float pauldron(V p, int *which = nullptr) {
  V c = S + V{.002f, .008f, -.002f}, u = unit(E - S), q = p - c; float t = dot(q, u), rr = t < 0 ? len(q) : len(q - u * t), best = 1e9f; V n = unit(q - u * t); float side = n.x + .35f * n.y + .10f * step01(0, .08f, t); // only the outer side
  for (int k = 3; k >= 0; k--) { float f = clampf((t - LAME[k]) / (LAME[k + 1] - LAME[k])), R = .0745f + .0014f * (3 - k) + .0060f * f * f - .030f * std::max(0.f, t) * .12f, e = std::max(t - LAME[k + 1] + .006f * (1 - n.x), LAME[k] - .010f - t), w = (.05f + .10f * k * .3f - side) * R; float m = smax(e, w, .008f), rim = .0022f * step01(-.0085f, -.0060f, m); float d = smax(std::max(rr - R - .0036f - rim, R - .0010f - rr), m, .0012f); if (d < best) { best = d; if (which) *which = k; } }
  return best * .85f;
}
static Skin plateRig(V p) { int k = 0; pauldron(p, &k); return two(UPPER, CLAV, k == 0 ? .62f : k == 1 ? .34f : k == 2 ? .14f : 0); }
static float plateIron(V p) { V c = S + V{.002f, .008f, -.002f}, u = unit(E - S), x = unit(V{1, 0, 0} - u * u.x), z = cross(x, u); float d = 1e9f; for (int k = 0; k < 4; k++) for (int j = -2; j <= 2; j++) { if (k == 0 && j == 0) continue; float a = j * .56f, t = LAME[k + 1] - .0155f + (k == 0 ? -.012f : 0) - .006f * (1 - std::cos(a)), R = .0745f + .0014f * (3 - k) + .0042f + .0036f; V n = x * std::cos(a) + z * std::sin(a); V o = t < 0 ? c + unit(n * std::sqrt(std::max(0.f, R * R - t * t)) + u * t) * R : c + u * t + n * R; d = std::min(d, ball(p, o, .0048f)); } return d * .9f; }

// a cape laid over the shoulders: follows the torso and the arms' tops
static float mantle(V p, const Build &b, float len_, float thick, float k) {
  V m = flip(p); float d = smin(torso(p, b, 0), cone(m, S + V{-.01f, .006f, 0}, S + (E - S) * .62f, .078f, .084f), .05f) - thick;
  float a = std::atan2(p.x, p.z), hm = 1.235f - len_ + .012f * std::cos(a * 9 + b.seed) - .02f * std::cos(a); float down = clampf((1.24f - p.y) / .3f);
  d -= down * .022f; d += (.0150f * down + .001f) * pleat(a * 12 + 3.0f * noise({a * 2, p.y * 6, b.seed}) * k) + .0045f * fbm(p * 13, 3);
  float in = d + .0085f; d = std::max(d, hm - p.y); return smax(d, -std::max(in, p.y - hm - .05f), .004f) * .72f;
}
static Skin mantleRig(V p) { Skin s = bodyRig(p); float x = std::fabs(p.x); if (x > .10f && p.y > .95f) { float t = step01(.10f, .22f, x) * .9f; s = two(CHEST, p.x > 0 ? UPPER : UPPER + 64, t); } return s; }
// Fur: a lumpy pelt here; bake.py plants the tufts that stand out from it.
static float pelt(V p, float d) { return (d + .0075f * noise(p * 40) + .0055f * noise({p.x * 95, p.y * 50, p.z * 95})) * .6f; }
static void collarFur(const std::string &g, float wide) {
  add(g, 11, .0046f, 3000, {-.27f, 1.05f, -.20f}, {.27f, 1.38f, .20f}, [=](V p) { V m = flip(p); m.x /= wide; Tube t({{.060f, 1.338f, -.085f}, {.100f, 1.322f, -.030f}, {.112f, 1.272f, .062f}, {.086f, 1.190f, .122f}, {.066f, 1.10f, .140f}}, {.034f, .042f, .040f, .034f, .024f}, 6); float d = t(m); d = smin(d, rod(p, {-.06f, 1.338f, -.088f}, {.06f, 1.338f, -.088f}, .036f), .03f); d = smin(d, cone(m, {.085f, 1.305f, -.03f}, {.190f, 1.278f, -.02f}, .042f, .036f), .03f); return pelt(p, d); }, mantleRig); parts.back().tuft = PELT;
}
static void stoleFur(const std::string &g) { // a lighter one for the women: it lies further out and stops at the breast
  add(g, 11, .0044f, 1700, {-.27f, 1.09f, -.20f}, {.27f, 1.38f, .20f}, [=](V p) { V m = flip(p); Tube t({{.058f, 1.334f, -.082f}, {.102f, 1.314f, -.030f}, {.121f, 1.262f, .050f}, {.108f, 1.202f, .098f}, {.099f, 1.156f, .118f}}, {.026f, .031f, .029f, .024f, .013f}, 6); float d = t(m); d = smin(d, rod(p, {-.058f, 1.334f, -.085f}, {.058f, 1.334f, -.085f}, .028f), .03f); return pelt(p, d); }, mantleRig); parts.back().tuft = LIGHT;
}
static void mantleFur(const std::string &g, const Build &b) { // the big one: a whole pelt over both shoulders, open at the throat
  add(g, 11, .0050f, 4400, {-.32f, 1.00f, -.26f}, {.32f, 1.40f, .24f}, [=](V p) { V m = flip(p); float d = smin(torso(p, b, 0), cone(m, S + V{-.01f, .010f, 0}, S + (E - S) * .42f, .080f, .080f), .05f) - .024f; Tube t({{.0f, 1.328f, -.104f}, {.070f, 1.326f, -.084f}, {.112f, 1.310f, -.012f}, {.110f, 1.262f, .072f}, {.078f, 1.180f, .128f}, {.060f, 1.110f, .150f}}, {.038f, .038f, .040f, .038f, .034f, .022f}, 7);
    float a = std::atan2(p.x, p.z), hm = 1.165f + .03f * step01(.6f, 2.4f, std::fabs(a)) * 0 - .055f * std::exp(-sq((std::fabs(a) - .55f) / .35f)) + .016f * std::cos(a * 7 + 1); d = smax(d, hm - p.y, .02f); d = smax(d, -egg(p, {0, 1.19f, .17f}, {.060f + .25f * std::max(0.f, p.y - 1.2f), .16f, .12f}), .02f); d = smax(d, .028f - (torso(p, b, 0) + .012f) - .024f, .004f); d = smin(d, t(m), .025f); return pelt(p, d); }, mantleRig); parts.back().tuft = PELT;
}
static void hood(const std::string &g, const Build &b, bool up) {
  if (up) add(g, 2, .0038f, 11000, {-.25f, 1.10f, -.24f}, {.25f, 1.66f, .22f}, [=](V p) {
    V q = p - HC; float d = egg(q, {0, .014f, -.030f}, {.114f, .128f, .140f}); d = smin(d, cone(q, {0, .070f, -.10f}, {0, .035f, -.190f}, .060f, .020f), .06f); // a point at the back
    d = smin(d, cone(q, {0, -.06f, -.02f}, {0, -.195f, -.018f}, .100f, .125f), .05f); V m = flip(q); d = smin(d, cone(m, {.035f, -.165f, -.020f}, {.150f, -.212f, -.022f}, .070f, .072f), .05f); d = smin(d, egg(q, {0, -.222f, .012f}, {.150f, .090f, .094f}), .06f);
    float a = std::atan2(q.x, q.z), y = q.y; d += .0125f * pleat(a * 8 + 1.8f * noise({a * 1.5f, y * 4, 4})) * step01(-.05f, -.21f, y) + .0050f * pleat((q.z * .8f + y) * 84 + 3 * noise(p * 9)) * step01(.05f, -.04f, q.z) * step01(-.16f, -.08f, y) + .0060f * pleat(y * 120 + 2.5f * noise(p * 10)) * step01(-.10f, -.125f, y) * step01(-.18f, -.15f, y) + .0035f * fbm(p * 17, 3);
    float hm = -.262f - .044f * sq(clampf(std::cos(a))); d = std::max(d, hm - y); float in = d + .0100f; d = smax(d, -std::max(in, hm - .02f - y), .003f);
    float gap = egg(q, {0, -.010f, .118f}, {.078f, .120f, .125f}); d = smax(d, -gap, .008f); return d * .7f; }, onHeadFall);
  else add(g, 2, .0042f, 4600, {-.24f, 1.14f, -.24f}, {.24f, 1.42f, .20f}, [=](V p) {
    V m = flip(p); Tube t({{.0f, 1.345f, -.105f}, {.070f, 1.342f, -.080f}, {.105f, 1.318f, -.012f}, {.085f, 1.272f, .070f}, {.0f, 1.215f, .118f}}, {.040f, .038f, .032f, .028f, .026f}, 7); float d = t(m);
    d = smin(d, egg(p, {0, 1.270f, -.135f}, {.110f, .080f, .050f}), .04f); float cape = mantle(p, b, .125f, .014f, 1); d = smin(d, cape, .022f);
    float a = std::atan2(p.x, p.z); d += .0060f * std::sin(a * 7 + p.y * 70 + 3 * noise(p * 12)) + .004f * fbm(p * 18, 3); return d * .7f; }, mantleRig);
}
static void beads(const std::string &g, const Build &b, float x, float y0, float sag, int n, float r, bool drop) { // a string of them, lying on the breast
  std::vector<std::pair<V, float>> c; for (int i = -n; i <= n; i++) { float t = i / float(n), X = x * std::sin(t * 1.45f), Y = y0 + sag * t * t; float z = std::max(front(b, X, Y, .0135f), .02f); c.push_back({{X, Y, z}, r * (i % 3 ? 1 : 1.35f)}); }
  add(g, 4, .0021f, 34 * int(c.size()) + (drop ? 260 : 0), {-x - .02f, y0 - .05f, -.03f}, {x + .02f, y0 + sag + .02f, .26f}, [=](V p) { float d = 1e9f; for (auto &q : c) d = std::min(d, ball(p, q.first, q.second)); if (drop) { V q = p - c[n].first; d = std::min(d, std::min(box(q, {0, -.020f, 0}, {.0035f, .014f, .0028f}, .0015f), box(q, {0, -.034f, 0}, {.0125f, .0065f, .0045f}, .002f))); } return d; }, bodyRig);
}

void people() {
  // ---- shared: hands, gloves, sleeves, shoulders
  add("hand", 0, .0024f, 2600, {-.080f, -.036f, -.050f}, {.056f, .032f, .170f}, hand, handRig);
  add("glove", 5, .0022f, 1500, {-.082f, -.042f, -.050f}, {.060f, .038f, .125f}, glove, handRig);
  for (int k = 0; k < 3; k++) add("sleeve" + std::to_string(k), k == 2 ? 15 : 1, .0045f, k == 0 ? 2600 : 2200, {.075f, .86f, -.13f}, {.37f, 1.34f, .40f}, [=](V p) { return sleeve(p, k); }, cuffRig);
  for (const char *g : {"sleeve1", "sleeve2"}) { add(g, 5, .0030f, 1900, {.12f, .90f, .20f}, {.31f, 1.10f, .40f}, bracer, foreRig); add(g, 4, .0019f, 560, {.12f, .90f, .22f}, {.31f, 1.10f, .37f}, bracerIron, foreRig); }
  add("sleeve1", 11, .0040f, 1000, {.13f, .88f, .16f}, {.33f, 1.10f, .27f}, [](V p) { V q = intoHand(p); return pelt(p, std::hypot(around(q) - .0525f, (q.z + .1360f) * .85f) - .0125f); }, foreRig); parts.back().tuft = TRIM; // the rolled edge, lined with fur
  add("pauldron", 5, .0033f, 3000, {.08f, 1.08f, -.13f}, {.32f, 1.36f, .13f}, [](V p) { return pauldron(p); }, plateRig); add("pauldron", 4, .0020f, 560, {.08f, 1.08f, -.13f}, {.32f, 1.36f, .13f}, plateIron, plateRig);
  // ---- bodies
  Build robe, gown, maiden, broad, coat, stout; gown.wide = .88f; gown.chest = .95f; gown.waist = 1; gown.neck = 1.285f; gown.open = .3f; gown.seed = 3; maiden = gown; maiden.open = .75f; maiden.seed = 5; broad.wide = 1.10f; broad.seed = 7; broad.open = .5f; robe.wide = 1.04f; coat.wide = 1.01f; coat.seed = 11; coat.neck = 1.310f; coat.open = .4f; stout.wide = 1.12f; stout.belly = 1; stout.open = .4f; stout.seed = 17;
  auto dress = [&](const std::string &g, Build b, int tris = 8200) { add(g, 1, .0054f, tris, {-.30f, 0, -.22f}, {.30f, 1.40f, .60f}, [=](V p) { return cloth(p, b, 1); }, [=](V p) { Skin s = bodyRig(p); s.extra = 255 * step01(-.0125f, -.0085f, hem(p, b)) * step01(1.12f, 1.14f, p.y); return s; }); };
  dress("robe", robe); belt("robe", robe, .021f, 0); straps("robe", robe, {sash(1, .098f, 1.262f, -.125f, .945f, .0125f)}, .0145f, false);
  dress("gown", gown); belt("gown", gown, .016f, .021f); beads("gown", gown, .084f, 1.186f, .040f, 11, .0048f, false); // two brooches with beads strung between them
  add("gown", 4, .0021f, 1100, {-.12f, 1.17f, .02f}, {.12f, 1.27f, .16f}, [=](V p) { V m = flip(p), c = {.084f, 1.226f, front(gown, .084f, 1.226f, .0125f)}; V q = turnY(m - c, -.50f); float d = egg(q, {0, 0, 0}, {.0185f, .0255f, .0080f}); return (std::max(d, -q.z - .003f) - .0011f * std::cos(q.x * 520) * std::cos(q.y * 400)) * .8f; }, bodyRig);
  dress("maiden", maiden, 7400); add("maiden", 5, .0036f, 4600, {-.22f, .90f, -.20f}, {.22f, 1.24f, .24f}, [=](V p) { return leather(p, maiden, 2); }, [](V p) { return kindRig(p, 150); }); belt("maiden", maiden, .019f, .024f); beads("maiden", maiden, .070f, 1.205f, .075f, 9, .0042f, true);
  { std::vector<V> c; for (int i = 0; i < 9; i++) { float y = .945f + i * .0275f; c.push_back({.0165f, y, front(maiden, .0165f, y, .0165f)}); } // laced up the front
    add("maiden", 13, .0021f, 1300, {-.03f, .93f, .04f}, {.03f, 1.19f, .24f}, [=](V p) { float d = 1e9f; for (int i = 0; i + 1 < (int)c.size(); i++) for (int s = -1; s <= 1; s += 2) { V a = c[i], b = c[i + 1]; a.x *= s; b.x *= -s; V k = (a + b) * .5f + V{0, 0, .0022f + .0012f * s}; d = std::min(d, std::min(rod(p, a, k, .0021f), rod(p, k, b, .0021f))); } return d; }, bodyRig);
    add("maiden", 4, .0019f, 620, {-.03f, .93f, .04f}, {.03f, 1.19f, .24f}, [=](V p) { float d = 1e9f; V m = flip(p); for (auto &q : c) d = std::min(d, std::hypot(std::hypot(m.x - q.x, m.y - q.y) - .0038f, m.z - q.z) - .0016f); return d; }, bodyRig); }
  dress("broad", broad, 6400); add("broad", 5, .0036f, 5800, {-.24f, .90f, -.22f}, {.24f, 1.32f, .24f}, [=](V p) { return leather(p, broad, 0); }, [](V p) { return kindRig(p, 100); }); belt("broad", broad, .025f, .031f); straps("broad", broad, {sash(1, .098f, 1.262f, -.135f, .945f, .0165f), sash(-1, .098f, 1.262f, -.135f, .945f, .0190f)}, .0150f, true); tabs("broad", broad, 5);
  dress("coat", coat, 6600); add("coat", 5, .0036f, 4600, {-.24f, .90f, -.22f}, {.24f, 1.32f, .24f}, [=](V p) { return leather(p, coat, 1); }, [](V p) { return kindRig(p, 50); }); belt("coat", coat, .021f, .024f); straps("coat", coat, {sash(-1, .098f, 1.262f, -.125f, .945f, .0165f)}, .0135f, false);
  { std::vector<V> c; for (int i = 0; i < 6; i++) { float y = .965f + i * .040f; c.push_back({0, y, front(coat, 0, y, .0165f)}); } // horn toggles and loops
    add("coat", 4, .0020f, 700, {-.04f, .94f, .04f}, {.04f, 1.19f, .24f}, [=](V p) { float d = 1e9f; for (auto &q : c) { d = std::min(d, cone(flip(p - q), {0, 0, .0035f}, {.0145f, 0, .0025f}, .0046f, .0026f)); d = std::min(d, std::hypot(std::hypot(std::fabs(p.x - q.x) - .020f, (p.y - q.y) * 1.5f) - .0085f, p.z - q.z) - .0016f); } return d * .8f; }, bodyRig); }
  dress("stout", stout, 6400); add("stout", 5, .0036f, 5800, {-.25f, .90f, -.22f}, {.25f, 1.32f, .27f}, [=](V p) { return leather(p, stout, 0); }, [](V p) { return kindRig(p, 100); }); belt("stout", stout, .030f, .037f); tabs("stout", stout, 5);
  // what goes over the shoulders
  collarFur("collar", .97f); stoleFur("stole"); mantleFur("mantle", broad);
  // ---- ten heads. Who sits behind which face is decided by seat order alone.
  { std::string g = "p0"; head(g, 0); Hair h; h.lift = .010f; h.front = .100f; h.side = .004f; h.size = .0026f; hairCap(g, 0, h, 3200); // the old seer: white hair to the shoulders, a long beard bound with rings
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 4; i++) { float a = 1.45f + i * .42f; V r = {s * .083f * std::sin(a), .0f, .100f * std::cos(a) - .016f}; L.push_back(Tube({HC + V{r.x * .92f, .012f, r.z * .92f}, HC + V{r.x * 1.12f, -.045f, r.z * 1.10f}, HC + V{r.x * 1.18f, -.105f, r.z * 1.12f}, HC + V{r.x * 1.34f, -.175f, r.z * 1.14f}}, {.016f, .024f, .023f, .010f}, 6)); }
    add(g, 3, .0032f, 3200, HC + V{-.15f, -.21f, -.17f}, HC + V{.15f, .05f, .08f}, [=](V p) { float d = 1e9; for (size_t i = 0; i < L.size(); i++) d = smin(d, lock(p, L[i], .0017f, i), .012f); return d; }, onHeadFall); parts.back().tuft = HANGING;
    Beard B; B.down = .150f; B.full = 1.15f; B.curl = .5f; beard(g, 0, B); add(g, 4, .0020f, 500, HC + V{-.03f, -.26f, .02f}, HC + V{.03f, -.18f, .12f}, [](V p) { const Mark &k = M[0]; V q = p - HC; float d = 1e9f; for (int i = 0; i < 2; i++) { float L = .62f + i * .17f, y = k.chin + .012f - L * .162f, z = k.lip - .034f + .016f * std::sin(L * 2.7f) - .014f * L; V w = q - V{.005f * std::sin(y * 38), y, z}; float r = mix(.0245f, .0165f, i); d = std::min(d, std::max(std::fabs(std::hypot(w.x, w.z * 1.45f) - r) - .0022f, std::fabs(w.y) - .0045f)); } return d * .7f; }, onBeard); }
  { std::string g = "p1"; head(g, 1); Hair h; h.lift = .0105f; h.front = .070f; h.side = -.006f; h.size = .0018f; hairCap(g, 1, h, 3400); // the shield-maiden: a crown of braids, and two that hang down in front
    add(g, 3, .0026f, 4200, HC + V{-.12f, -.02f, -.15f}, HC + V{.12f, .15f, .13f}, [=](V p) { V q = turnX(p - HC - V{0, .066f, -.010f}, -.20f); float a = std::atan2(q.x, q.z), r = scalp(p - HC, 1) - .0165f, d = 1e9; if (std::fabs(q.y) > .03f || r > .03f) return std::max(std::fabs(q.y) - .012f, r) * .5f + .004f; for (int k = 0; k < 3; k++) { float t = a * 14 + k * 2.0944f; float x = r - .0060f * std::sin(2 * t), y = q.y - .0105f * std::sin(t); d = smin(d, (std::hypot(x, y) - .0085f), .0015f); } return (d + .0010f * std::sin(a * 260 + q.y * 500 + r * 500)) * .5f; }, onHead);
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) L.push_back(Tube({HC + V{s * .074f, .020f, .020f}, HC + V{s * .084f, -.040f, .030f}, HC + V{s * .078f, -.110f, .038f}, HC + V{s * .078f, -.180f, .062f}, HC + V{s * .074f, -.262f, .104f}}, {.0100f, .0125f, .0125f, .0115f, .0070f}, 8)); plaits(g, L, {6.5f, 6.5f}, {-.12f, -.29f, -.02f}, {.12f, .05f, .14f}, 4200); }
  { std::string g = "p2"; head(g, 2); hood(g, robe, true); Beard B; B.down = .020f; B.full = .55f; beard(g, 2, B); } // the wanderer: hood up, short beard
  { std::string g = "p3"; head(g, 3); Beard B; B.down = .012f; B.full = .35f; beard(g, 3, B); // the old soldier: a mail hood and collar
    add(g, 15, .0032f, 8200, {-.24f, 1.15f, -.20f}, {.24f, 1.62f, .20f}, [=](V p) { V q = p - HC; float d = smin(scalp(q, 3), egg(q, {0, .010f, -.012f}, {.076f, .080f, .10f}), .02f) - .013f; d = smin(d, cone(q, {0, -.05f, -.018f}, {0, -.175f, -.020f}, .082f, .100f), .035f); float m = mantle(p, broad, .035f, .010f, .4f); d = smin(d, m, .03f); d += .0030f * fbm(p * 19, 2) + .003f * std::sin(q.y * 85 + 2 * noise(p * 9)) * step01(-.05f, -.11f, q.y); float gap = egg(q, {0, -.024f, .112f}, {.0600f, .0880f, .078f}); d = smax(d, -gap, .004f); return std::max(d, 1.222f - p.y) * .75f; }, [](V p) { return p.y > HC.y - .11f ? onHead(p) : p.y > 1.27f ? two(NECK, CHEST, 1 - step01(1.25f, 1.34f, p.y)) : mantleRig(p); });
    add(g, 5, .0030f, 900, HC + V{-.10f, .02f, -.14f}, HC + V{.10f, .10f, .14f}, [=](V p) { V q = p - HC, t = turnX(q - V{0, .062f, 0}, .06f); float d = smin(scalp(q, 3), egg(q, {0, .010f, -.012f}, {.076f, .080f, .10f}), .02f) - .013f; return std::max(std::fabs(d - .0015f) - .0035f - .0012f * step01(.006f, .0075f, std::fabs(t.y)), std::fabs(t.y) - .0100f) * .85f; }, onHead); }
  { std::string g = "p4"; head(g, 4); // the healer: linen round her face and a veil
    add(g, 13, .0034f, 5200, HC + V{-.16f, -.26f, -.17f}, HC + V{.16f, .13f, .13f}, [=](V p) { V q = p - HC; float d = smin(scalp(q, 4), egg(q, {0, .015f, -.012f}, {.073f, .082f, .09f}), .02f) - .0060f; d = smin(d, cone(q, {0, -.07f, .004f}, {0, -.205f, .006f}, .062f, .092f), .035f); d = smin(d, egg(q, {0, -.225f, .040f}, {.112f, .035f, .092f}), .04f); float a = std::atan2(q.x, q.z); d += .0034f * std::sin(q.y * 130 + 2.5f * std::cos(a * 2) + 2 * noise(p * 14)) * step01(-.075f, -.12f, q.y); float gap = egg(q, {0, -.022f, .108f}, {.0560f, .0860f, .068f}); return smax(d, -gap, .004f) * .75f; }, onHeadFall);
    add(g, 2, .0036f, 9000, HC + V{-.20f, -.36f, -.20f}, HC + V{.20f, .15f, .10f}, [=](V p) { V q = p - HC, w = q; float d = scalp(q, 4) - .017f; d = smin(d, egg(w, {0, .036f, -.030f}, {.098f, .094f, .104f}), .02f); float dn = clampf((-.02f - w.y) / .32f); float sh = (std::hypot(w.x / (.100f + .062f * dn), (w.z + .045f + .020f * dn) / (.082f + .030f * dn)) - 1) * .088f; d = smin(d, std::max(sh, w.y + .0f), .03f); float a = std::atan2(w.x, -w.z); d += (.002f + .009f * dn) * std::sin(a * 9 + 1.6f * noise({a * 2, w.y * 6, 2})) + .003f * fbm(p * 15, 2); float hm = -.335f + .008f * std::cos(a * 8); d = std::max(d, hm - w.y); float in = d + .0090f; d = smax(d, -std::max(in, hm - .02f - w.y), .003f); d = smax(d, std::min(w.z - .046f + .25f * std::max(0.f, w.y - .02f) - .12f * step01(.03f, .1f, w.y), 1.f) , .006f); return d * .7f; }, onHeadFall);
    add(g, 4, .0021f, 900, HC + V{-.11f, .03f, -.03f}, HC + V{.11f, .10f, .13f}, [=](V p) { V q = p - HC, t = turnX(q - V{0, .062f, 0}, .10f); float a = std::atan2(q.x, q.z); return std::max(std::fabs(scalp(q, 4) - .0190f) - .0020f - .0010f * std::cos(a * 60), std::max(std::fabs(t.y) - .0065f, -q.z)) * .7f; }, onHead); }
  { std::string g = "p5"; head(g, 5); Beard B; B.down = .008f; B.full = .40f; B.tris = 3400; beard(g, 5, B); // the skald: curls cut close, a short beard, a twisted ring round his neck
    std::vector<V> c; V o = {0, .030f, -.012f}; for (int i = 0; i < 190; i++) { float y = 1 - (i + .5f) / 190 * 1.30f, r = std::sqrt(std::max(0.f, 1 - y * y)), a = i * 2.39996f; V n = {r * std::sin(a), y, r * std::cos(a)}; float t0 = .03f, t1 = .16f; for (int k = 0; k < 12; k++) { float t = (t0 + t1) / 2; (scalp(o + n * t, 5) < .005f ? t0 : t1) = t; } V q = o + n * t0; float line = mix(.080f, .012f, step01(.044f, .066f, std::fabs(q.x))); if (q.z > .000f && q.y < line) continue; if (q.y < mix(-.035f, .030f, step01(-.05f, -.01f, q.z))) continue; c.push_back(q); }
    add(g, 3, .0029f, 6000, HC + V{-.130f, -.085f, -.160f}, HC + V{.130f, .160f, .125f}, [=](V p) { V q = p - HC; float d = 1e9; for (size_t i = 0; i < c.size(); i++) { V w = q - c[i]; float l = len(w); if (l > .045f) { d = std::min(d, l - .02f); continue; } V n = unit(c[i] - o); float h = dot(w, n); V t = unit(cross(n, {.3f, 1, .2f})), b = cross(n, t); float a = std::atan2(dot(w, t), dot(w, b)), rr = std::sqrt(std::max(0.f, l * l - h * h)); d = smin(d, l - .0128f + .0024f * std::sin(a + rr * 860 + i) - .0008f * std::sin(a * 9), .004f); } float s = skull(q, 5) - .0035f; float line = q.y - mix(.080f, .012f, step01(.044f, .066f, std::fabs(q.x))); if (q.z > .0f) s = std::max(s, -line); s = std::max(s, mix(-.040f, .022f, step01(-.05f, -.01f, q.z)) - q.y); return smin(d, s, .005f) * .7f; }, onHead);
    add(g, 4, .0021f, 1500, {-.10f, 1.20f, -.10f}, {.10f, 1.33f, .13f}, [](V p) { V q = turnX(p - V{0, 1.268f, .002f}, .42f); float a = std::atan2(q.x, q.z), r = std::hypot(q.x, q.z * .96f) - .0760f, d = std::hypot(r, q.y); float t = std::atan2(r, q.y); d = d - .0056f - .0016f * std::cos(t * 2 + a * 34); if (q.z > 0 && std::fabs(q.x) < .020f) d = std::max(d, .010f - std::fabs(q.x)); V m = flip(q); return std::min(d, ball(m, {.0135f, 0, .0755f}, .0082f)) * .7f; }, [](V) { return two(CHEST, CHEST, 0); }); }
  { std::string g = "p6"; head(g, 6); // the smith: shaven head, a great moustache with a plaited beard, and a chain of office
    Beard B; B.down = .030f; B.full = .8f; B.tash = false; B.cheek = .012f; beard(g, 6, B);
    add(g, 3, .0021f, 1800, HC + V{-.085f, -.150f, .02f}, HC + V{.085f, -.03f, .140f}, [=](V p) { const Mark &k = M[6]; V m = flip(p - HC); Tube t({{.001f, k.seam + .0155f, k.lip + .0060f}, {.017f, k.seam + .0110f, k.lip + .0010f}, {.034f, k.seam - .004f, k.lip - .0150f}, {.043f, k.seam - .030f, k.lip - .0270f}, {.044f, k.seam - .058f, k.lip - .0330f}}, {.0070f, .0098f, .0088f, .0068f, .0030f}, 7); return (t(m) + .0010f * std::sin(m.x * 900 + m.y * 400)) * .8f; }, onBeard);
    plaits(g, {Tube({HC + V{0, M[6].chin + .004f, M[6].lip - .020f}, HC + V{0, M[6].chin - .045f, M[6].lip - .014f}, HC + V{0, M[6].chin - .095f, M[6].lip - .022f}}, {.0150f, .0145f, .0080f}, 10)}, {4.5f}, {-.03f, M[6].chin - .115f, .03f}, {.03f, M[6].chin + .02f, .13f}, 1700);
    add(g, 4, .0030f, 2600, {-.22f, .98f, -.02f}, {.22f, 1.28f, .29f}, [=](V p) { float d = 1e9; for (int i = -13; i <= 13; i++) { float t = i / 13.f, x = .140f * std::sin(t * 1.35f), y = 1.055f + .150f * std::pow(std::fabs(t), 1.8f), z = front(stout, x, y, .0190f); V q = turnZ(p - V{x, y, z}, -t * 1.3f); float R = (i & 1) ? std::hypot(std::hypot(q.x, q.y * 1.3f) - .0105f, q.z) - .0032f : std::hypot(std::hypot(q.x, q.z * 1.3f) - .0090f, q.y) - .0032f; d = std::min(d, R * .8f); if (i == 0) d = std::min(d, medal(p, {0, y - .030f, z + .001f}, .027f, 5)); } return d; }, bodyRig); }
  { std::string g = "p7"; head(g, 7); Hair h; h.lift = .013f; h.front = .068f; h.side = .012f; h.size = .0020f; h.back = -.09f; hairCap(g, 7, h, 3400); // the huntress: long dark hair, two thin plaits and a circlet
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) for (int i = 1; i < 6; i++) { float a = 1.05f + i * .40f; V r = {s * .080f * std::sin(a), 0, .096f * std::cos(a) - .016f}; L.push_back(Tube({HC + V{r.x * .95f, .045f, r.z * .95f}, HC + V{r.x * 1.10f, -.030f, r.z * 1.02f}, HC + V{r.x * 1.18f, -.110f, r.z * 1.05f - .004f}, HC + V{r.x * (i < 2 ? 1.45f : 1.5f), -.215f, r.z * 1.10f + (i < 2 ? .045f : -.018f)}, HC + V{r.x * (i < 2 ? 1.30f : 1.4f), -.335f, r.z * 1.05f + (i < 2 ? .090f : -.035f)}}, {.014f, .023f, .024f, .022f, .008f}, 6)); }
    add(g, 3, .0032f, 6800, HC + V{-.18f, -.36f, -.20f}, HC + V{.18f, .08f, .14f}, [=](V p) { float d = 1e9; for (size_t i = 0; i < L.size(); i++) d = smin(d, lock(p, L[i], .0016f, i), .014f); return d; }, onHeadFall); parts.back().tuft = HANGING;
    std::vector<Tube> P; for (int s = -1; s <= 1; s += 2) P.push_back(Tube({HC + V{s * .068f, .040f, .046f}, HC + V{s * .079f, -.030f, .043f}, HC + V{s * .080f, -.110f, .048f}, HC + V{s * .092f, -.185f, .074f}, HC + V{s * .090f, -.285f, .108f}}, {.0070f, .0092f, .0092f, .0085f, .0050f}, 8)); plaits(g, P, {9.f, 9.f}, {-.12f, -.31f, .01f}, {.12f, .06f, .14f}, 3600);
    add(g, 4, .0022f, 1100, HC + V{-.10f, .02f, -.13f}, HC + V{.10f, .09f, .125f}, [=](V p) { V q = p - HC, t = turnX(q - V{0, .050f, 0}, .10f); float k = scalp(q, 7), d = std::max(std::fabs(k - .0150f) - .0022f, std::fabs(t.y) - .0050f); float c = std::max(std::fabs(k - .0155f) - .0030f, std::hypot(q.x, (t.y - .004f) * .8f) - .010f); return std::min(d, q.z > 0 ? c : 1.f) * .8f; }, onHead); }
  { std::string g = "p8"; head(g, 8); Beard B; B.down = .075f; B.full = 1.15f; B.curl = .25f; B.tris = 5200; beard(g, 8, B); Hair h; h.lift = .0105f; h.front = .080f; h.side = .008f; h.back = -.060f; h.size = .0024f; h.ears = true; hairCap(g, 8, h, 4800); // the raider: short hair swept back into a tail, a full fair beard with two plaits in it
    plaits(g, {Tube({HC + V{0, .052f, -.112f}, HC + V{0, .040f, -.140f}, HC + V{.004f, -.020f, -.152f}, HC + V{-.004f, -.100f, -.146f}}, {.0170f, .0165f, .0135f, .0060f}, 10)}, {5.f}, {-.035f, -.12f, -.18f}, {.035f, .08f, -.09f}, 1900, {0, .1f, -1});
    std::vector<Tube> P; for (int s = -1; s <= 1; s += 2) P.push_back(Tube({HC + V{s * .020f, M[8].chin + .004f, M[8].lip - .018f}, HC + V{s * .024f, M[8].chin - .045f, M[8].lip - .010f}, HC + V{s * .020f, M[8].chin - .105f, M[8].lip - .020f}}, {.0090f, .0095f, .0052f}, 9)); plaits(g, P, {5.f, 5.f}, {-.045f, M[8].chin - .125f, .03f}, {.045f, M[8].chin + .02f, .13f}, 2200);
    add(g, 4, .0019f, 420, HC + V{-.045f, M[8].chin - .11f, .04f}, HC + V{.045f, M[8].chin - .05f, .13f}, [](V p) { V m = flip(p - HC - V{0, M[8].chin, M[8].lip}); float d = std::max(std::fabs(std::hypot(m.x - .0215f, m.z + .0165f) - .0085f) - .0018f, std::fabs(m.y + .088f) - .0060f); return d * .8f; }, onBeard); }
  { std::string g = "p9"; head(g, 9); Hair h; h.lift = .0125f; h.front = .082f; h.side = -.006f; h.size = .0018f; h.back = -.085f; hairCap(g, 9, h, 3600); // the matriarch: a grey bun with two pins, waves over the temples, gold at her ears
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 2; i++) L.push_back(Tube({HC + V{s * .003f, .103f - i * .001f, .054f - i * .022f}, HC + V{s * .036f, .090f + i * .004f, .060f - i * .020f}, HC + V{s * .067f, .052f + i * .010f, .044f - i * .018f}, HC + V{s * .080f, .008f + i * .012f, .016f - i * .018f}, HC + V{s * .076f, -.022f + i * .010f, -.030f - i * .012f}, HC + V{s * .044f, -.030f + i * .02f, -.078f}}, {.0060f, .0115f, .0130f, .0125f, .0115f, .0060f}, 8));
    add(g, 3, .0028f, 1900, HC + V{-.12f, -.06f, -.12f}, HC + V{.12f, .13f, .11f}, [=](V p) { float d = 1e9; for (size_t i = 0; i < L.size(); i++) d = smin(d, lock(p, L[i], .0012f, i), .006f); return d; }, onHead);
    add(g, 4, .0017f, 700, HC + V{-.11f, -.10f, -.03f}, HC + V{.11f, -.02f, .03f}, [=](V p) { V q = flip(p - HC) - V{M[9].lobe[0], M[9].lobe[1], M[9].lobe[2]}; float d = std::hypot(std::hypot(q.y + .006f, q.z) - .0058f, q.x) - .0013f; d = std::min(d, egg(q, {0, -.0220f, 0}, {.0050f, .0092f, .0050f})); return std::min(d, ball(q, {0, -.0125f, 0}, .0024f)) * .8f; }, onHead);
    add(g, 3, .0028f, 2200, HC + V{-.07f, .04f, -.17f}, HC + V{.07f, .19f, .00f}, [=](V p) { V q = p - HC - V{0, .122f, -.072f}; float a = std::atan2(q.x, q.y); return (egg(q, {0, 0, 0}, {.046f, .043f, .040f}) + .0026f * std::sin(a * 2 + len(q) * 40 + q.z * 260)) * .8f; }, onHead);
    add(g, 4, .0020f, 500, HC + V{-.10f, .07f, -.16f}, HC + V{.10f, .22f, .00f}, [=](V p) { V q = p - HC - V{0, .122f, -.072f}; float d = 1e9; for (int s = -1; s <= 1; s += 2) { V a = {s * -.055f, -.030f, -.01f}, b = {s * .062f, .050f, .006f}; d = std::min(d, std::min(rod(q, a, b, .0020f), ball(q, b, .0068f))); } return d; }, onHead); }
  // cloaks some of them wear, with fur at the neck
  add("cloak", 2, .0050f, 5200, {-.30f, .96f, -.24f}, {.30f, 1.36f, .24f}, [=](V p) { return smax(smax(mantle(p, broad, .165f, .026f, 1), -box(p, {0, 1.12f, .22f}, {.095f + .62f * clampf(1.30f - p.y, 0, .3f), .4f, .16f}, .02f), .01f), -box(p, {0, 1.03f, .25f}, {.5f, .178f, .20f}, .03f), .012f); }, mantleRig);
  add("cloak", 4, .0024f, 800, {-.13f, 1.17f, .05f}, {.13f, 1.29f, .20f}, [=](V p) { V m = flip(p); float z = front(broad, .076f, 1.232f, .029f); float d = medal(m, {.076f, 1.232f, z + .002f}, .021f, 6); Tube t({{0, 1.206f, z + .016f}, {.04f, 1.212f, z + .014f}, {.076f, 1.232f, z + .004f}}, {.0034f, .0034f}, 6); float s = 0, c = t(m, &s); return std::min(d, c + .0010f * std::sin(s * 70)); }, bodyRig);
}
