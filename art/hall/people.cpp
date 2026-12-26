// The people round the table. All are sculpted sitting down, facing +z, feet on y = 0.
#include "sdf.h"

// bones, in the order hall.js expects
enum { ROOT, SPINE, CHEST, NECK, HEAD, JAW, LID, CLAV, UPPER, FORE, HAND, FA, FB, IA, IB, THUMB, THIGH = 25, SHIN };
static const V S = {.182f, 1.235f, -.012f}, E = {.250f, .985f, .118f}, W = {.196f, 1.000f, .362f};
static float pleat(float x) { return .42f - std::pow(std::fabs(std::sin(x * .5f)), .75f); }
static Skin two(int a, int b, float t) { return {uint8_t(a), uint8_t(b), uint8_t(255 * clampf(1 - t)), 0}; }

// ---------------------------------------------------------------- the head
// hall.js paints lips, lashes and brows in this same space, so the two must agree (see FACE in gfx.js)
struct Face { float wide = 1, jaw = 1, chin = 1, nose = 1, bridge = 0, brow = 1, cheek = 1, lips = 1, age = 0, neck = 1, eyes = 1, tall = 1; };
static const V HC = {0, 1.428f, .022f};
static V intoHead(V p, const Face &f) { V q = p - HC; if (q.y > -.12f) { q.x /= mix(1, f.wide, step01(-.12f, -.06f, q.y)); q.y = q.y > 0 ? q.y / f.tall : q.y; } return q; }
static float skull(V p, const Face &f) {
  V m = flip(p);
  float d = egg(p, {0, .036f, -.014f}, {.0745f, .0865f, .0945f});
  d = smin(d, egg(p, {0, -.022f, .024f}, {.0605f, .083f, .0655f}), .035f);
  d = smin(d, egg(p, {0, -.0700f, .0280f}, {.0515f * f.jaw, .0350f, .0490f}), .030f);
  d = smin(d, ball(m, {.034f * f.jaw, -.058f, .004f}, .021f), .030f); // the corner of the jaw
  d = smin(d, egg(p, {0, -.0985f, .064f}, {.0235f * f.chin, .0145f, .0160f}), .040f);
  d = smin(d, egg(m, {.0300f, -.0480f, .0520f}, {.0200f, .0230f, .0170f * (1.12f - .40f * f.age)}), .030f); // the flesh of the cheek, thinner with age
  d = smin(d, egg(m, {.0405f, -.022f, .0585f}, {.0215f, .0150f * f.cheek, .0172f + .0022f * f.cheek}), .032f);
  d = smin(d, rod(m, {.010f, .0185f, .0835f}, {.045f, .0195f, .0675f}, .0072f * f.brow), .016f);
  return d;
}
static float headShape(V p, const Face &f, bool inside = true) {
  V q = intoHead(p, f), m = flip(q);
  float d = skull(q, f);
  // sockets, then lids wrapped round the eyeballs
  d = smax(d, -egg(m, {.0305f, .0030f, .0930f}, {.0195f, .0118f, .0168f}), .013f); // set deeper under the brow
  V e = {.0310f, .0010f, .0672f};
  float ex = (m.x - e.x) / .0150f, eye = ball(m, e, .0151f), open = .0056f * f.eyes, lash = m.y - (e.y + open - ex * ex * open * 1.15f + ex * .0010f), low = (e.y - .0036f + ex * ex * .0036f + ex * .0010f) - m.y, gap = std::max(lash, low);
  d = smin(d, smax(eye, -gap, .0008f), .0052f);
  d = std::max(d, -std::max(ball(m, e, .0139f), gap)); // the opening between the lids
  d += .0011f * std::exp(-sq((m.y - e.y - open - .0042f + ex * ex * .0030f) / .0011f)) * step01(1.25f, .8f, std::fabs(ex)) * step01(.070f, .075f, q.z); // the crease above
  d -= .0010f * std::exp(-sq((m.y - e.y + .0085f + ex * ex * -.0020f) / .0030f)) * step01(1.2f, .5f, std::fabs(ex)) * step01(.068f, .074f, q.z) * (.4f + f.age); // and the soft fold below
  // nose
  float b = f.bridge;
  float ty = -.0300f - .0035f * (f.nose - 1) * 4, tz = .0985f + .010f * (f.nose - 1);
  float n = cone(q, {0, .013f, .0800f}, {0, -.012f, .0900f + b}, .0062f, .0068f);
  n = smin(n, cone(q, {0, -.012f, .0900f + b}, {0, ty, tz}, .0068f, .0088f * f.nose), .008f);
  n = smin(n, egg(m, {.0104f * f.nose, ty - .0016f, .0885f}, {.0062f * f.nose, .0062f, .0088f}), .0052f); // the wings, with a crease behind them
  d = smin(d, n, .0092f); d += .0011f * std::exp(-sq((len(V{m.x, q.y, 0} - V{.0104f * f.nose, ty - .0010f, 0}) - .0078f * f.nose) / .0014f)) * step01(ty - .006f, ty + .001f, q.y) * step01(.0095f, .0130f, m.x) * step01(.070f, .080f, q.z);
  d = smax(d, -egg(m, {.0052f * f.nose, ty - .0085f, .0920f}, {.0027f, .0032f, .0048f}), .0018f);
  // the groove from nose to mouth, deeper with age
  d += .0016f * (.35f + f.age) * std::exp(-sq((m.x - .021f - (-.040f - q.y) * .35f) / .0035f)) * step01(-.070f, -.050f, q.y) * step01(-.026f, -.040f, q.y) * step01(.05f, .07f, q.z);
  // lips and the line between them
  float cx = m.x / .0250f, curve = -.0615f - .0006f * cx * cx + .0010f * std::exp(-sq(m.x / .0045f));
  float bow = .0044f - .0009f * std::exp(-sq(m.x / .0030f)) + .0008f * std::exp(-sq((m.x - .0065f) / .0045f)); // the dip in the middle of the top lip
  float up = cone(m, {0, curve + bow * .72f, .0850f}, {.0225f, -.0620f, .0735f}, .0047f * f.lips, .0008f), lo = cone(m, {0, curve - .0054f, .0842f}, {.0190f, -.0634f, .0745f}, .0060f * f.lips, .0008f);
  d = smin(d, smin(up, lo, .0010f), .0042f);
  d += .0010f * std::exp(-sq(q.x / .0032f)) * step01(-.0570f, -.0520f, q.y) * step01(-.0400f, -.0440f, q.y) * step01(.07f, .08f, q.z); // the groove under the nose
  if (inside) { d = smax(d, -egg(q, {0, curve, .0820f}, {.0232f, .0008f, .0220f}), .0010f); d = std::max(d, -egg(q, {0, -.0610f, .0590f}, {.0215f, .0120f, .0225f})); }
  d = smax(d, -egg(q, {0, -.0790f, .0925f}, {.016f, .0030f, .0060f}), .008f); // the dip above the chin
  // ears
  V w = turnY(m - V{.0720f, -.0060f, -.0080f}, -.32f);
  float ear = egg(w, {0, 0, 0}, {.0070f, .0300f, .0175f}); ear = smax(ear, -egg(w, {.0062f, .0030f, .0010f}, {.0042f, .0200f, .0105f}), .003f); { float ry = w.y / .0205f, rz = (w.z + .0005f) / .0112f, rr = std::hypot(ry, rz); ear -= .0016f * std::exp(-sq((rr - .66f) / .13f)) * step01(.4f, -.5f, rz) * step01(-.95f, -.2f, ry); } // the inner fold
  ear = smin(ear, egg(w, {.0010f, -.0250f, .0060f}, {.0045f, .0085f, .0070f}), .005f); ear = smin(ear, egg(w, {.0035f, -.0055f, .0125f}, {.0030f, .0052f, .0036f}), .003f); // and the flap in front of the hole
  d = smin(d, ear, .007f);
  // neck, with the two cords down to the collarbone
  float nk = cone(q, {0, -.215f, -.042f}, {0, -.050f, -.022f}, .058f * f.neck, .0455f * f.neck);
  nk = smin(nk, rod(m, {.050f, -.045f, -.016f}, {.014f, -.190f, .014f}, .0072f), .034f);
  nk = smin(nk, egg(q, {0, -.130f, .011f}, {.007f, .012f, .009f}), .026f);
  d = smin(d, nk, .020f);
  // lines of age
  if (f.age > .2f) { float k = f.age * step01(.030f, .045f, q.z); d += .0009f * k * std::sin(q.y * 620 + 3 * std::cos(q.x * 40)) * step01(.030f, .040f, q.y) * step01(.075f, .060f, q.y); d += .0012f * k * std::exp(-sq((q.y + .012f + sq((m.x - .03f) / .02f) * -.004f) / .0022f)) * step01(.010f, .02f, m.x) * step01(.052f, .04f, m.x); }
  return d;
}
static Skin headRig(V p) {
  V q = p - HC, m = flip(q);
  if (q.y < -.055f) { float t = step01(-.055f, -.155f, q.y) * step01(.055f, .010f, q.z + (q.y + .055f) * .2f); if (t > .02f) return two(HEAD, q.y < -.15f ? CHEST : NECK, q.y < -.15f ? 1 - step01(-.21f, -.15f, q.y) * .6f : t); }
  // the lower lip and everything under it swing with the jaw
  float line = -.0615f - .0006f * sq(m.x / .0250f) + .0010f * std::exp(-sq(m.x / .0045f)), j = step01(line + .0006f, line - .0008f, q.y) * step01(.000f, .046f, q.z); j = std::max(j * step01(.050f, .026f, m.x), step01(-.040f, -.078f, q.y) * step01(-.010f, .030f, q.z));
  Skin s = two(HEAD, JAW, j);
  V e = {.0310f, .0010f, .0672f}; float el = len(m - e); if (m.y > e.y + .0010f && q.z > .0670f && el < .0172f) s = two(LID, HEAD, 1 - step01(.0172f, .0156f, el));
  // blood under the skin: lips, cheeks, nose, ears
  float r = 0; r = std::max(r, step01(.0055f, .0015f, std::fabs(q.y + .0620f) - .0040f) * step01(.0265f, .0220f, m.x) * step01(.074f, .080f, q.z) * 1.f); r = std::max(r, .42f * step01(.030f, .006f, len(m - V{.040f, -.030f, .072f}))); r = std::max(r, .40f * step01(.018f, .006f, len(q - V{0, -.032f, .104f}))); r = std::max(r, .45f * step01(.066f, .074f, m.x) * step01(.035f, .02f, std::fabs(q.y + .005f)));
  s.extra = 255 * clampf(r);
  return s;
}
// something fixed to the head: hair, hats
static Skin onHead(V) { return two(HEAD, HEAD, 0); }
static Skin onHeadFall(V p) { float t = step01(HC.y - .07f, HC.y - .20f, p.y); return p.y < HC.y - .20f ? two(CHEST, NECK, 1 - step01(HC.y - .20f, HC.y - .27f, p.y)) : two(HEAD, NECK, t); }
static Skin onBeard(V p) { float t = step01(HC.y - .03f, HC.y - .07f, p.y) * step01(HC.y - .32f, HC.y - .10f, p.y); return two(HEAD, JAW, t); }
static float strand(V p, float u, float size, float seed) { float w = noise({u * 34, p.y * 9 + seed, seed}) * .6f; return size * (.62f * std::sin(u * 210 + w * 5 + noise(p * 38) * 2.2f) + .5f * noise({u * 520, p.y * 26, seed + 4}) + .35f * std::sin(u * 74 + w * 3)); }

static void eyes(const std::string &g, const Face &f) {
  add(g, 12, .0021f, 900, HC + V{-.05f * f.wide, -.02f, .05f}, HC + V{.05f * f.wide, .02f, .09f}, [=](V p) { V m = flip(intoHead(p, f)); return ball(m, {.0310f, .0010f, .0672f}, .0136f); }, [](V p) { Skin s = onHead(p); s.extra = p.x > 0 ? 255 : 0; return s; });
}
static void brows(const std::string &g, const Face &f, float thick, float tilt) {
  add(g, 3, .0019f, 700, HC + V{-.07f, -.005f, .045f}, HC + V{.07f, .045f, .105f}, [=](V p) { V q = intoHead(p, f), m = flip(q); float t = clampf((m.x - .010f) / .038f), y = .0205f + .0050f * std::sin(t * 2.4f) - tilt * (1 - t) * .006f; float d = skull(q, f) - .0022f * thick * (1 - .5f * t); d = std::max(d, std::fabs(m.y - y) - .0035f * thick * (1 - .65f * t)); d = std::max(d, std::max(.008f - m.x, m.x - .050f)); return (d + .0006f * std::sin(m.x * 1900 + m.y * 1400)) * .7f; }, onHead);
}
static void head(const std::string &g, const Face &f, float thick = 1, float tilt = 0) {
  add(g, 0, .0020f, 14500, HC + V{-.10f, -.235f, -.12f}, HC + V{.10f, .14f, .125f}, [=](V p) { return headShape(p, f); }, headRig);
  eyes(g, f); if (thick > 1.45f) brows(g, f, thick, tilt);
auto teeth = [=](V p, float y, float h) { V q = intoHead(p, f); float a = std::atan2(q.x, q.z - .0500f), r = std::hypot(q.x, q.z - .0500f), w = .5f + .5f * std::cos(a * 21); return std::max(std::max(std::fabs(r - .0238f) - .0019f - .0005f * w, std::fabs(q.y - y) - h - .0005f * w), .0560f - q.z) * .8f; };
  add(g, 14, .0014f, 900, HC + V{-.027f, -.068f, .045f}, HC + V{.027f, -.048f, .080f}, [=](V p) { return teeth(p, -.0572f, .0036f); }, onHead);
  add(g, 14, .0014f, 700, HC + V{-.027f, -.078f, .045f}, HC + V{.027f, -.060f, .080f}, [=](V p) { return teeth(p + V{0, 0, .0016f}, -.0672f, .0030f); }, [](V) { return two(JAW, JAW, 0); });
  add(g, 39, .0022f, 300, HC + V{-.018f, -.078f, .035f}, HC + V{.018f, -.058f, .078f}, [=](V p) { V q = intoHead(p, f); return egg(q, {0, -.0682f, .0540f}, {.0135f, .0050f, .0175f}) + .0008f * std::exp(-sq(q.x / .0012f)); }, [](V) { return two(JAW, JAW, 0); });
}
// Hair lies on the skull: an offset of it, cut away over the face.
struct Hair { float lift = .010f, front = .066f, side = -.01f, size = .0022f, part = 0, back = -.06f; };
static float cap(V p, const Face &f, const Hair &h) {
  V q = intoHead(p, f); float d = skull(q, f), az = std::atan2(q.x - h.part * .03f, q.z + .02f), u = std::fabs(az) / 3.14f;
  float hl = mix(h.front, h.side, step01(.036f, .072f, std::fabs(q.x))) + .0022f * noise(q * 160), away = q.z > -.02f ? step01(-.002f, .028f, q.y - hl) : 1;
  float lift = h.lift * (.55f + .45f * step01(-.02f, .06f, q.y)) * mix(.18f, 1, away) + strand(q, u, h.size * .62f, 3) * mix(.4f, 1, away);
  float s = d - lift;
  // hairline: forehead, temples, over the ears, nape
  float line = q.y - hl;
  if (q.z > -.012f) s = smax(s, h.side > -.05f || std::fabs(q.x) < .05f ? -line * .8f + (q.z < .004f ? (q.z - .004f) * 2.2f : 0) : s, .004f);
  s = smax(s, h.back - q.y - .010f * std::cos(q.x * 25), .006f);
  return s * .72f;
}
static void hairCap(const std::string &g, const Face &f, Hair h, int tris = 4200) { add(g, 3, .0027f, tris, HC + V{-.115f, -.14f, -.135f}, HC + V{.115f, .15f, .125f}, [=](V p) { return cap(p, f, h); }, onHeadFall); }
// hair that hangs as a sheet, following a list of centre lines
static float lock(V p, const Tube &t, float flat, float size, float seed) { float s = 0; float d = t(p, &s); (void)flat; return (d + size * (std::sin(std::atan2(p.x * 37 + p.z * 11, p.z * 41 - p.x * 7) * 1.0f + (p.x + p.z * .6f) * 760 + 6 * noise({p.x * 20, p.y * 11, seed})) * .7f + .5f * noise({p.x * 260, p.y * 20, p.z * 260}))) * .75f; }
static void beard(const std::string &g, const Face &f, float down, float full, float wave, bool tash = true, int tris = 3600) {
  add(g, 3, .0024f, tris * 3 / 2, HC + V{-.095f, -.11f - down - .02f, -.02f}, HC + V{.095f, .02f, .145f}, [=](V p) {
    V q = intoHead(p, f), m = flip(q); float d = skull(q, f) - .0050f - full * .007f * step01(-.045f, -.09f, q.y);
    float edge = -.034f - .016f * step01(.052f, .020f, m.x) + (m.x > .050f ? (m.x - .050f) * 2.6f : 0); d = std::max(d, (q.y - edge) * .7f); d = std::max(d, .002f - q.z + .02f * step01(-.03f, -.09f, q.y));
    if (down > .02f) { float L = clampf((-.085f - q.y) / down), w = mix(.046f, .012f, std::pow(L, 1.25f)) * (.8f + .3f * full); V c = {.010f * wave * std::sin(q.y * 38), 0, .060f + .022f * std::sin(L * 2.6f) - .010f * L}; float b = (std::hypot((q.x - c.x) / w, (q.z - c.z) / (w * .62f)) - 1) * w * .55f; b = std::max(b, std::max(q.y + .072f, -.085f - down - q.y)); d = smin(d, b, .016f); }
    float mouth = egg(q, {0, -.0622f, .092f}, {.0235f, .0078f, .030f}); d = smax(d, -mouth, .003f);
    if (tash) { float t = cone(m, {.0025f, -.0475f, .0905f}, {.034f, -.0655f, .0735f}, .0052f, .0026f); d = smin(d, t, .004f); }
    return (d + strand(q, std::atan2(q.x, q.z) / 3.14f, .0024f, 8)) * .72f;
  }, onBeard);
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
  float ra = kind == 1 ? mix(.0655f, .046f, step01(.10f, .66f, a)) : kind == 2 ? mix(.0580f, .0520f, a) : mix(.0575f, .0545f, a), rb = kind == 0 ? mix(.054f, .061f, step01(.3f, 1, b)) : kind == 1 ? mix(.046f, .036f, b) : mix(.054f, .046f, b);
  float d1 = cone(p, S + V{-.014f, .002f, -.002f}, E, ra, ra), d2 = cone(p, E, W - f * .006f, rb, rb);
  if (kind == 0) { V q = p - W; float drop = step01(.35f, 1.f, b); V c = E + f * (.25f * b) + V{0, -.018f * drop, 0}; float g = (std::hypot(dot(p - c, side_) / 1.0f, dot(p - c, up_) / (1 + .16f * drop)) - rb) * .74f; g = std::max(g, dot(q, f) - .004f + .012f * std::sin(std::atan2(dot(p - c, side_), dot(p - c, up_)) * 3)); d2 = std::max(g, -dot(p - E, f) - .02f); d2 = smin(d2, ball(p, E, .055f), .02f); }
  float d = smin(d1, d2, .020f);
  // cloth: long folds hanging from the shoulder, tight creases where the elbow bends
  float ang = std::atan2(dot(p - S, side_), dot(p - S, cross(u, side_))); float inner = clampf(dot(unit(p - E), unit(unit(S - E) + unit(W - E))) * .5f + .5f);
  float cr = std::exp(-sq(len(p - E) / .075f)) * inner; d += .0085f * cr * pleat(dot(p - E, unit(unit(E - S) - unit(W - E))) * 205 + 3.0f * noise(p * 18));
  float am = kind == 2 ? .3f : 1; d += am * (.0098f * pleat(ang * 4 + a * 9 + 3.4f * noise(p * 8)) * step01(.02f, .35f, a) * (1 - cr) * step01(.52f, .30f, b) + .0085f * step01(.05f, .35f, b) * step01(.50f, .34f, b) * pleat(b * 19 + ang * 1.5f + 4 * noise(p * 11)) * (1 - cr) + .0042f * fbm({p.x * 16, p.y * 9, p.z * 16}, 3));
  if (kind == 1 && a < .55f) d += .0072f * pleat(ang * 11 + 1.5f * noise(p * 14)) * step01(.56f, .30f, a) * step01(-.02f, .10f, a) - .0015f; // gathered into bands
  if (kind == 0) { V q = p - W; float x = dot(q, f); float in = (std::hypot(dot(p - (E + f * (.25f * b) + V{0, -.018f * step01(.35f, 1.f, b), 0}), side_), dot(p - (E + f * (.25f * b) + V{0, -.018f * step01(.35f, 1.f, b), 0}), up_) / (1 + .16f * step01(.35f, 1.f, b))) - (rb - .0068f)) * .74f; if (x > -.10f) d = smax(d, -std::max(in, -.10f - x), .003f); }
  else { V q = p - W; d = smax(d, dot(q, f) - .002f, .004f); }
  return d * .85f;
}
static Skin cuffRig(V p) { Skin s = armRig(p); float x = along(p, E, W); s.extra = 255 * clampf((x - .60f) / .52f); return s; }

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
struct Build { float wide = 1, belly = 0, chest = 0, neck = 1.300f, open = 0; int kind = 0; float seed = 0; };
static float torso(V p, const Build &b) {
  static const Curve w = {{{.62f, .200f}, {.74f, .188f}, {.90f, .152f}, {1.02f, .162f}, {1.14f, .180f}, {1.215f, .170f}, {1.265f, .118f}, {1.300f, .070f}, {1.36f, .060f}}}, z = {{{.62f, .150f}, {.74f, .138f}, {.90f, .112f}, {1.02f, .116f}, {1.14f, .118f}, {1.215f, .098f}, {1.265f, .078f}, {1.300f, .064f}, {1.36f, .058f}}};
  V m = flip(p); float y = p.y, W0 = w(y) * b.wide, Z = z(y) * mix(1, b.wide, .5f);
  V c = {0, 0, -.012f - .020f * step01(1.0f, 1.3f, y) + .02f * step01(.9f, .7f, y)};
  float r = std::pow(std::pow(m.x / W0, 2.35f) + std::pow(std::fabs(p.z - c.z) / Z, 2.35f), 1 / 2.35f); float d = (r - 1) * std::min(W0, Z) * .9f; d = std::max(d, y - 1.42f);
  d = smin(d, egg(p, {0, .90f, .055f}, {.140f, .125f, .075f + .10f * b.belly}), .05f);
  if (b.chest > 0) d = smin(d, egg(m, {.052f, 1.115f, .062f}, {.080f, .082f, .040f + .034f * b.chest}), .055f);
  d = smin(d, cone(m, {.050f, 1.292f, -.030f}, {.158f, 1.232f, -.016f}, .036f, .0455f), .030f); // the slope from the neck, and the point of the shoulder
  d = smin(d, egg(m, {.092f, 1.150f, -.092f}, {.062f, .078f, .030f}), .04f); // shoulder blades
  // lap and knees under the cloth
  float leg = cone(m, {.085f, .745f, .02f}, {.135f, .725f, .43f}, .098f, .074f); leg = smin(leg, cone(m, {.135f, .700f, .435f}, {.150f, .10f, .46f}, .076f, .085f), .05f);
  d = smin(d, leg, .07f); d = smin(d, box(p, {0, .43f, .33f}, {.15f, .27f, .13f}, .08f), .09f);
  // folds: hanging from the shoulders, gathered at the belt, spread over the knees
  float ang = std::atan2(p.x, p.z + .02f), up = step01(.92f, 1.00f, y), low = 1 - step01(.80f, .90f, y);
  float s = b.seed; d += up * step01(1.265f, 1.175f, y) * .0185f * pleat(ang * 14 + 4.2f * noise({ang * 1.6f, y * 4, s}) + y * 4) * (.60f + .55f * noise({ang * 3, y * 3, s + 5}));
  d += up * .0095f * pleat((m.x * .9f + y) * 68 + 3 * noise({p.x * 9, y * 9, p.z * 9 + s})) * step01(1.02f, 1.14f, y) * step01(1.25f, 1.20f, y) * step01(.05f, .12f, m.x) * step01(-.02f, .04f, p.z); // pulled from the armpit to the breastbone
  d += low * .015f * pleat(m.x * 66 + 4.5f * noise({p.x * 6, p.y * 4, p.z * 4 + s})) * step01(.36f, .52f, p.z + (.8f - y)) ; d += .009f * fbm({p.x * 11, y * 7, p.z * 11 + s}, 3);
  d += .0130f * std::exp(-sq((y - .935f) / .065f)) * pleat(ang * 21 + 2 * noise({ang * 3, s, y * 9})); // gathered in by the belt
  return d * .8f;
}
static float beltAt(float ang) { return .905f + .012f * std::cos(ang); }
static float belt(V p, const Build &b) { float a = std::atan2(p.x, p.z); return std::max(torso(p, b) - .0075f, std::fabs(p.y - beltAt(a)) - .021f) * .9f; }
static void body(const std::string &g, Build b, int tris = 9200) {
  add(g, 1, .0054f, tris, {-.30f, 0, -.22f}, {.30f, 1.40f, .60f}, [=](V p) {
    float d = torso(p, b); float n = p.y - b.neck + .055f * clampf((p.z + .02f) * 9, -.35f, 1.f) * (1 + b.open); d = smax(d, n, .008f); // neck opening
    V m = flip(p); d = smax(d, -cone(m, S + V{-.004f, .004f, 0}, E, .040f, .040f), .012f); return d; }, bodyRig);
  add(g, 5, .0046f, 1000, {-.24f, .86f, -.20f}, {.24f, .95f, .24f}, [=](V p) { return belt(p, b); }, bodyRig);
  add(g, 4, .0024f, 420, {-.045f, .86f, .08f}, {.045f, .95f, .26f}, [=](V p) { float z = 0, a = .06f, c = .26f; for (int i = 0; i < 14; i++) { z = (a + c) / 2; (torso({0, .917f, z}, b) - .008f < 0 ? a : c) = z; } V q = p - V{0, .917f, z + .003f}; float r = std::fabs(std::max(std::fabs(q.x) - .017f, std::fabs(q.y) - .017f)) - .0040f; return std::min(std::max(r, std::fabs(q.z) - .0045f), rod(q, {-.016f, 0, .002f}, {.016f, 0, .003f}, .0030f)); }, bodyRig);
}
// a cape laid over the shoulders: follows the torso and the arms' tops
static float mantle(V p, const Build &b, float len_, float thick, float k) {
  V m = flip(p); float d = smin(torso(p, b), cone(m, S + V{-.01f, .006f, 0}, S + (E - S) * .62f, .078f, .084f), .05f) - thick;
  float a = std::atan2(p.x, p.z), hem = 1.235f - len_ + .012f * std::cos(a * 9 + b.seed) - .02f * std::cos(a); float down = clampf((1.24f - p.y) / .3f);
  d -= down * .022f; d += (.0150f * down + .001f) * pleat(a * 12 + 3.0f * noise({a * 2, p.y * 6, b.seed}) * k) + .0045f * fbm(p * 13, 3);
  float in = d + .0085f; d = std::max(d, hem - p.y); return smax(d, -std::max(in, p.y - hem - .05f), .004f) * .72f;
}
static Skin mantleRig(V p) { Skin s = bodyRig(p); float x = std::fabs(p.x); if (x > .10f && p.y > .95f) { float t = step01(.10f, .22f, x) * .9f; s = two(CHEST, p.x > 0 ? UPPER : UPPER + 64, t); } return s; }

static void collarFur(const std::string &g, const Build &b) {
  add(g, 11, .0040f, 5200, {-.27f, 1.05f, -.18f}, {.27f, 1.38f, .20f}, [=](V p) { V m = flip(p); Tube t({{.060f, 1.345f, -.075f}, {.092f, 1.325f, -.020f}, {.098f, 1.268f, .070f}, {.072f, 1.175f, .128f}, {.052f, 1.08f, .140f}}, {.034f, .044f, .042f, .036f, .030f}, 6); float d = t(m); d = smin(d, rod(p, {-.06f, 1.345f, -.078f}, {.06f, 1.345f, -.078f}, .036f), .03f); d = smin(d, cone(m, {.07f, 1.315f, -.03f}, {.185f, 1.285f, -.02f}, .044f, .040f), .03f); d += .0085f * noise(p * 46) + .0050f * noise({p.x * 105, p.y * 60, p.z * 105}); (void)b; return d * .55f; }, mantleRig);
}
static void hood(const std::string &g, const Face &f, const Build &b, bool up) {
  if (up) add(g, 2, .0038f, 11000, {-.25f, 1.10f, -.24f}, {.25f, 1.66f, .22f}, [=](V p) {
    V q = p - HC; float d = egg(q, {0, .020f, -.030f}, {.112f, .128f, .135f}); d = smin(d, cone(q, {0, .070f, -.10f}, {0, .035f, -.185f}, .060f, .020f), .06f); // a point at the back
    d = smin(d, cone(q, {0, -.06f, -.02f}, {0, -.195f, -.018f}, .100f, .125f), .05f); V m = flip(q); d = smin(d, cone(m, {.035f, -.165f, -.020f}, {.150f, -.212f, -.022f}, .070f, .072f), .05f); d = smin(d, egg(q, {0, -.222f, .012f}, {.150f, .090f, .094f}), .06f);
    float a = std::atan2(q.x, q.z), y = q.y; d += .0125f * pleat(a * 8 + 1.8f * noise({a * 1.5f, y * 4, 4})) * step01(-.05f, -.21f, y) + .0050f * pleat((q.z * .8f + y) * 84 + 3 * noise(p * 9)) * step01(.05f, -.04f, q.z) * step01(-.16f, -.08f, y) + .0060f * pleat(y * 120 + 2.5f * noise(p * 10)) * step01(-.10f, -.125f, y) * step01(-.18f, -.15f, y) + .0035f * fbm(p * 17, 3);
    float hem = -.262f - .044f * sq(clampf(std::cos(a))); d = std::max(d, hem - y); float in = d + .0100f; d = smax(d, -std::max(in, hem - .02f - y), .003f);
    float gap = egg(q, {0, .000f, .115f}, {.077f, .112f, .125f}); d = smax(d, -gap, .008f); return d * .7f; }, onHeadFall);
  else add(g, 2, .0042f, 4600, {-.24f, 1.14f, -.24f}, {.24f, 1.42f, .20f}, [=](V p) {
    V m = flip(p); Tube t({{.0f, 1.345f, -.105f}, {.070f, 1.342f, -.080f}, {.105f, 1.318f, -.012f}, {.085f, 1.272f, .070f}, {.0f, 1.215f, .118f}}, {.040f, .038f, .032f, .028f, .026f}, 7); float d = t(m);
    d = smin(d, egg(p, {0, 1.270f, -.135f}, {.110f, .080f, .050f}), .04f); float cape = mantle(p, b, .125f, .014f, 1); d = smin(d, cape, .022f);
    float a = std::atan2(p.x, p.z); d += .0060f * std::sin(a * 7 + p.y * 70 + 3 * noise(p * 12)) + .004f * fbm(p * 18, 3); return d * .7f; }, mantleRig);
}

void people() {
  // ---- shared: hands, sleeves
  add("hand", 0, .0024f, 2600, {-.080f, -.036f, -.050f}, {.056f, .032f, .170f}, hand, handRig);
  for (int k = 0; k < 3; k++) add("sleeve" + std::to_string(k), k == 2 ? 15 : 1, .0045f, 2600, {.075f, .86f, -.13f}, {.37f, 1.34f, .40f}, [=](V p) { return sleeve(p, k); }, cuffRig);
  add("sleeve1", 13, .0028f, 700, {.12f, .93f, .32f}, {.27f, 1.07f, .40f}, [](V p) { V q = intoHand(p); float a = std::atan2(q.x, q.y); return shell(std::hypot(q.x, q.y) - .035f - .10f * clampf(q.z + .012f, 0, .03f) - .003f * std::sin(a * 11), .0022f) < -1 ? 0 : std::max(shell(std::hypot(q.x, q.y) - .034f - .22f * clampf(q.z + .012f, 0, .03f) - .003f * std::sin(a * 11), .0024f), std::fabs(q.z - .002f) - .013f) * .8f; }, [](V) { return two(FORE, FORE, 0); }); // a linen ruffle
  add("sleeve2", 5, .0036f, 1200, {.12f, .92f, .20f}, {.31f, 1.09f, .38f}, [](V p) { V q = intoHand(p); float t = clampf((q.z + .15f) / .15f), r = mix(.055f, .043f, t); float d = std::max(shell(std::hypot(q.x, q.y) - r, .0035f), std::fabs(q.z + .072f) - .072f); for (int i = 0; i < 3; i++) { float z = -.035f - i * .038f; d = smin(d, std::max(shell(std::hypot(q.x, q.y) - r - .004f, .0045f), std::fabs(q.z - z) - .006f), .003f); } return d * .85f; }, [](V) { return two(FORE, FORE, 0); }); // bracer
  // ---- bodies
  Build robe, gown, broad, coat, stout; gown.wide = .90f; gown.chest = .55f; gown.neck = 1.285f; gown.open = .5f; gown.seed = 3; broad.wide = 1.10f; broad.seed = 7; coat.wide = 1.0f; coat.seed = 11; coat.neck = 1.325f; stout.wide = 1.12f; stout.belly = 1; stout.seed = 17;
  body("robe", robe); body("gown", gown); body("broad", broad); body("coat", coat); body("stout", stout);
  add("coat", 13, .0030f, 900, {-.09f, 1.28f, -.12f}, {.09f, 1.38f, .11f}, [](V p) { float a = std::atan2(p.x, p.z + .020f), r = std::hypot(p.x, p.z + .020f), y = p.y - 1.335f + .022f * std::cos(a); return std::max(shell(r - .071f - .25f * std::max(0.f, y) - .0035f * std::sin(a * 17), .0026f), std::fabs(y) - .020f) * .8f; }, [](V) { return two(CHEST, NECK, .5f); });
  add("gown", 4, .0021f, 900, {-.10f, 1.17f, -.02f}, {.10f, 1.32f, .16f}, [=](V p) { float d = 1e9; for (int i = -9; i <= 9; i++) { float t = i / 9.f, x = .072f * std::sin(t * 1.45f), y = 1.215f + .078f * t * t, z = 0, a = .02f, c = .2f; for (int k = 0; k < 10; k++) { z = (a + c) / 2; (std::min(torso({x, y, z}, gown), std::hypot(x, z + .02f) - .06f) < 0 ? a : c) = z; } d = std::min(d, ball(p, {x, y, z + .002f}, i == 0 ? .0085f : .0043f)); if (i == 0) d = std::min(d, egg(p, {0, y - .017f, z + .002f}, {.0065f, .011f, .005f})); } return d; }, bodyRig); // necklace
  // ---- ten heads. Who sits behind which face is decided by seat order alone.
  { Face f; f.age = 1; f.nose = 1.24f; f.bridge = .0046f; f.cheek = 1.3f; f.jaw = .90f; f.eyes = .88f; f.brow = 1.25f; std::string g = "p0"; head(g, f, 1.7f, -.2f); Hair h; h.lift = .010f; h.front = .098f; h.side = -.004f; h.size = .0026f; hairCap(g, f, h); // the old scholar: white hair to the shoulders, long beard
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 4; i++) { float a = 1.45f + i * .42f; V r = {s * .082f * std::sin(a), .0f, .092f * std::cos(a) - .016f}; L.push_back(Tube({HC + V{r.x * .92f, .012f, r.z * .92f}, HC + V{r.x * 1.12f, -.045f, r.z * 1.12f}, HC + V{r.x * 1.18f, -.105f, r.z * 1.18f}, HC + V{r.x * 1.34f, -.165f, r.z * 1.2f}}, {.016f, .024f, .023f, .010f}, 6)); }
    add(g, 3, .0030f, 4200, HC + V{-.15f, -.20f, -.17f}, HC + V{.15f, .05f, .08f}, [=](V p) { float d = 1e9; for (size_t i = 0; i < L.size(); i++) d = smin(d, lock(p, L[i], 1, .0017f, i), .012f); return d; }, onHeadFall); beard(g, f, .165f, 1.1f, 1); hood(g, f, robe, false); }
  { Face f; f.wide = .94f; f.jaw = .86f; f.chin = .92f; f.nose = .80f; f.brow = .45f; f.lips = 1.18f; f.neck = .80f; f.eyes = 1.16f; f.cheek = 1.12f; std::string g = "p1"; head(g, f, .75f); Hair h; h.lift = .0105f; h.front = .066f; h.side = -.006f; h.size = .0018f; hairCap(g, f, h); // braids wound into a crown
    add(g, 3, .0028f, 4200, HC + V{-.12f, -.02f, -.14f}, HC + V{.12f, .14f, .11f}, [=](V p) { V q = intoHead(p, f); q = turnX(q - V{0, .060f, -.012f}, -.16f); float a = std::atan2(q.x, q.z), R = 1 / std::sqrt(sq(std::sin(a) / .078f) + sq(std::cos(a) / .090f)), r = std::hypot(q.x, q.z) - R, d = 1e9; for (int k = 0; k < 3; k++) { float t = a * 14 + k * 2.0944f; float x = r - .0085f * std::sin(t), y = q.y - .0080f * std::sin(t * 2) - .004f; d = smin(d, (std::hypot(x, y) - .0088f), .002f); } return (d + .0011f * std::sin(a * 260 + q.y * 500 + r * 500)) * .55f; }, onHead);
    add(g, 3, .0030f, 1500, HC + V{-.10f, -.12f, -.17f}, HC + V{.10f, .03f, -.04f}, [=](V p) { V q = intoHead(p, f); return (egg(q, {0, -.040f, -.104f}, {.046f, .036f, .034f}) + .0022f * std::sin(std::atan2(q.y + .04f, q.x) * 3 + len(q - V{0, -.04f, -.104f}) * 420)) * .8f; }, onHead); }
  { Face f; f.jaw = 1.1f; f.nose = 1.26f; f.eyes = .9f; f.cheek = 1.15f; f.age = .35f; f.bridge = .0034f; f.brow = 1.35f; f.lips = 1.12f; std::string g = "p2"; head(g, f, 1.2f, .5f); hood(g, f, robe, true); beard(g, f, .012f, .2f, 0); } // hood up, short beard
  { Face f; f.jaw = 1.16f; f.chin = 1.35f; f.brow = 1.5f; f.nose = 1.16f; f.bridge = .0010f; f.neck = 1.12f; f.age = .3f; std::string g = "p3"; head(g, f, 1.4f, .6f); beard(g, f, .014f, .45f, 0); // the knight: a mail hood and collar
    add(g, 15, .0032f, 8200, {-.24f, 1.15f, -.20f}, {.24f, 1.62f, .20f}, [=](V p) { V q = intoHead(p, f); float d = skull(q, f) - .013f; V w = p - HC; d = smin(d, cone(w, {0, -.05f, -.018f}, {0, -.175f, -.020f}, .082f, .100f), .035f); float m = mantle(p, broad, .035f, .010f, .4f); d = smin(d, m, .03f); d += .0030f * fbm(p * 19, 2) + .003f * std::sin(w.y * 85 + 2 * noise(p * 9)) * step01(-.05f, -.11f, w.y); float gap = egg(q, {0, -.018f, .105f}, {.0585f, .076f, .070f}); d = smax(d, -gap, .004f); float hem = 1.222f; return std::max(d, hem - p.y) * .75f; }, [](V p) { return p.y > HC.y - .11f ? onHead(p) : p.y > 1.27f ? two(NECK, CHEST, 1 - step01(1.25f, 1.34f, p.y)) : mantleRig(p); }); }
  { Face f; f.wide = .95f; f.jaw = .9f; f.chin = .9f; f.nose = 1.02f; f.brow = .6f; f.neck = .85f; f.age = .5f; f.eyes = 1.05f; f.bridge = .0030f; f.cheek = 1.25f; f.lips = .92f; std::string g = "p4"; head(g, f, .7f); // linen wimple and a veil
    add(g, 13, .0034f, 5200, HC + V{-.16f, -.26f, -.17f}, HC + V{.16f, .13f, .13f}, [=](V p) { V q = intoHead(p, f), w = p - HC; float d = skull(q, f) - .0060f; d = smin(d, cone(w, {0, -.07f, .004f}, {0, -.205f, .006f}, .066f, .092f), .035f); d = smin(d, egg(w, {0, -.225f, .040f}, {.112f, .035f, .092f}), .04f); float a = std::atan2(q.x, q.z); d += .0034f * std::sin(w.y * 130 + 2.5f * std::cos(a * 2) + 2 * noise(p * 14)) * step01(-.075f, -.12f, w.y); float gap = egg(q, {0, -.018f, .100f}, {.0535f, .0820f, .060f}); return smax(d, -gap, .004f) * .75f; }, onHeadFall);
    add(g, 2, .0036f, 9000, HC + V{-.20f, -.36f, -.20f}, HC + V{.20f, .14f, .10f}, [=](V p) { V q = intoHead(p, f), w = p - HC; float d = skull(q, f) - .017f; d = smin(d, egg(w, {0, .040f, -.030f}, {.098f, .092f, .100f}), .02f); float dn = clampf((-.02f - w.y) / .32f); float sh = (std::hypot(w.x / (.100f + .062f * dn), (w.z + .045f + .020f * dn) / (.082f + .030f * dn)) - 1) * .088f; d = smin(d, std::max(sh, w.y + .0f), .03f); float a = std::atan2(w.x, -w.z); d += (.002f + .009f * dn) * std::sin(a * 9 + 1.6f * noise({a * 2, w.y * 6, 2})) + .003f * fbm(p * 15, 2); float hem = -.335f + .008f * std::cos(a * 8); d = std::max(d, hem - w.y); float in = d + .0090f; d = smax(d, -std::max(in, hem - .02f - w.y), .003f); d = smax(d, std::min(w.z - .046f + .25f * std::max(0.f, w.y - .02f) - .12f * step01(.03f, .1f, w.y), 1.f) , .006f); return d * .7f; }, onHeadFall); }
  { Face f; f.wide = .98f; f.jaw = .95f; f.nose = 1.2f; f.brow = .9f; f.lips = 1.38f; f.eyes = 1.1f; f.bridge = -.0022f; f.cheek = 1.15f; f.chin = .98f; std::string g = "p5"; head(g, f, 1.0f); // young man, thick curls
    std::vector<V> c; for (int i = 0; i < 110; i++) { float y = 1 - (i + .5f) / 110 * 1.42f, r = std::sqrt(std::max(0.f, 1 - y * y)), a = i * 2.39996f; V n = {r * std::sin(a), y, r * std::cos(a)}; V q = V{n.x * .083f, .034f + n.y * .094f, -.014f + n.z * .102f}; float line = mix(.062f, -.022f, step01(.028f, .062f, std::fabs(q.x))); if (q.z > .012f && q.y < line) continue; if (q.y < -.050f) continue; c.push_back(q); }
    add(g, 3, .0029f, 6800, HC + V{-.125f, -.085f, -.145f}, HC + V{.125f, .155f, .125f}, [=](V p) { V q = intoHead(p, f); float d = 1e9; for (size_t i = 0; i < c.size(); i++) { V w = q - c[i]; float l = len(w); if (l > .045f) { d = std::min(d, l - .02f); continue; } V n = unit(c[i] - V{0, .034f, -.014f}); float h = dot(w, n); V t = unit(cross(n, {.3f, 1, .2f})), b = cross(n, t); float a = std::atan2(dot(w, t), dot(w, b)), rr = std::sqrt(std::max(0.f, l * l - h * h)); d = smin(d, l - .0185f + .0030f * std::sin(a + rr * 640 + i) - .001f * std::sin(a * 9), .005f); } float s = skull(q, f) - .006f; float line = q.y - mix(.066f, -.010f, step01(.030f, .062f, std::fabs(q.x))); if (q.z > .0f) s = std::max(s, -line); return smin(d, std::max(s, -.05f - q.y), .006f) * .7f; }, onHead); }
  { Face f; f.wide = 1.07f; f.jaw = 1.26f; f.chin = 1.2f; f.nose = 1.36f; f.cheek = 1.2f; f.neck = 1.25f; f.age = .6f; f.eyes = .92f; f.bridge = .0008f; f.brow = 1.3f; std::string g = "p6"; head(g, f, 1.5f, .1f); collarFur(g, stout); // bald, great moustache, fur collar and a chain
    add(g, 3, .0021f, 1800, HC + V{-.085f, -.115f, .04f}, HC + V{.085f, -.03f, .135f}, [=](V p) { V m = flip(intoHead(p, f)); Tube t({{.001f, -.0480f, .0965f}, {.018f, -.0525f, .0940f}, {.038f, -.0660f, .0815f}, {.056f, -.0710f, .0690f}, {.063f, -.0580f, .0650f}}, {.0072f, .0098f, .0080f, .0048f, .0014f}, 7); return (t(m) + .0010f * std::sin(m.y * 900 + m.x * 500)) * .8f; }, onHead);
    add(g, 4, .0030f, 2600, {-.20f, .98f, -.02f}, {.20f, 1.28f, .27f}, [=](V p) { float d = 1e9; for (int i = -13; i <= 13; i++) { float t = i / 13.f, x = .135f * std::sin(t * 1.35f), y = 1.065f + .165f * std::pow(std::fabs(t), 1.8f), z = 0, a = .0f, c = .3f; for (int k = 0; k < 11; k++) { z = (a + c) / 2; (torso({x, y, z}, stout) < 0 ? a : c) = z; } z += .018f * clampf(std::fabs(x) / .05f) + .004f; V q = turnZ(p - V{x, y, z}, -t * 1.3f); float R = (i & 1) ? std::hypot(std::hypot(q.x, q.y * 1.3f) - .0098f, q.z) - .0030f : std::hypot(std::hypot(q.x, q.z * 1.3f) - .0085f, q.y) - .0030f; d = std::min(d, R * .8f); if (i == 0) d = std::min(d, std::max(std::hypot(p.x, p.y - y + .026f) - .022f, std::fabs(p.z - z - .002f) - .004f) + .0014f * std::cos(std::atan2(p.x, p.y - y + .026f) * 8)); } return d; }, bodyRig); }
  { Face f; f.wide = .93f; f.jaw = .84f; f.chin = .9f; f.nose = .90f; f.brow = .5f; f.lips = 1.25f; f.neck = .8f; f.eyes = 1.14f; f.cheek = 1.25f; f.bridge = .0016f; std::string g = "p7"; head(g, f, .8f, .1f); Hair h; h.lift = .013f; h.front = .070f; h.side = .012f; h.size = .0020f; h.back = -.09f; hairCap(g, f, h); // long dark hair and a circlet
    std::vector<Tube> L; for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 6; i++) { float a = 1.05f + i * .40f; V r = {s * .080f * std::sin(a), 0, .088f * std::cos(a) - .016f}; float out = i < 1 ? 1.0f : 1.05f; L.push_back(Tube({HC + V{r.x * .95f, .045f, r.z * .95f}, HC + V{r.x * 1.10f, -.030f, r.z * 1.02f}, HC + V{r.x * 1.12f * out, -.110f, r.z * 1.05f - .004f}, HC + V{r.x * (i < 2 ? 1.45f : 1.5f), -.215f, r.z * 1.15f + (i < 2 ? .055f : -.022f)}, HC + V{r.x * (i < 2 ? 1.30f : 1.4f), -.345f, r.z * 1.1f + (i < 2 ? .105f : -.045f)}}, {.014f, .023f, .024f, .023f, .008f}, 6)); }
    add(g, 3, .0032f, 9000, HC + V{-.18f, -.37f, -.20f}, HC + V{.18f, .08f, .14f}, [=](V p) { float d = 1e9; for (size_t i = 0; i < L.size(); i++) d = smin(d, lock(p, L[i], 1, .0016f, i), .014f); return d; }, onHeadFall);
    add(g, 4, .0022f, 1100, HC + V{-.10f, .02f, -.13f}, HC + V{.10f, .085f, .115f}, [=](V p) { V q = intoHead(p, f); V t = turnX(q - V{0, .048f, 0}, .10f); float d = std::max(std::fabs(skull(q, f) - .0150f) - .0022f, std::fabs(t.y) - .0050f); float c = std::max(std::fabs(skull(q, f) - .0155f) - .0030f, slab(std::hypot(q.x, (t.y - .008f) * .7f) - .010f, 0, 1)); return std::min(d, q.z > 0 ? c : 1.f) * .8f; }, onHead); }
  { Face f; f.wide = 1.0f; f.jaw = 1.05f; f.nose = 1.14f; f.bridge = -.0010f; f.brow = 1.1f; f.cheek = 1.35f; f.chin = 1.1f; std::string g = "p8"; head(g, f, 1.3f); beard(g, f, .055f, 1.0f, .3f); Hair h; h.lift = .012f; h.front = .060f; h.side = -.030f; h.back = -.10f; h.size = .0026f; hairCap(g, f, h); // the hunter: felt cap, feather, red beard
    add(g, 2, .0032f, 3600, HC + V{-.14f, .015f, -.18f}, HC + V{.14f, .19f, .19f}, [=](V p) { V q = turnX(intoHead(p, f) - V{0, .055f, -.010f}, .10f); float a = std::atan2(q.x, q.z), R = 1 / std::sqrt(sq(std::sin(a) / .088f) + sq(std::cos(a) / .104f)), r = std::hypot(q.x, q.z); float d = std::max(egg(q, {0, .010f, -.004f}, {.093f, .098f, .107f}), -q.y); d = smax(d, -egg(q, {0, .110f, .010f}, {.020f, .030f, .075f}), .022f); float br = std::max(std::fabs(q.y - .004f - .55f * std::max(0.f, r - R) * (.45f - .85f * std::cos(a))) - .0034f, std::max(R - .010f - r, r - R - .030f - .034f * std::pow(clampf(std::cos(a)), 2.f))); d = smin(d, br, .008f); d += .0022f * fbm(p * 24, 2); return d * .7f; }, onHead);
    add(g, 5, .0030f, 700, HC + V{-.12f, .03f, -.14f}, HC + V{.12f, .10f, .13f}, [=](V p) { V q = turnX(intoHead(p, f) - V{0, .055f, -.010f}, .10f); return std::max(std::fabs(egg(q, {0, .010f, -.004f}, {.093f, .098f, .107f}) - .003f) - .0025f, std::fabs(q.y - .019f) - .0085f) * .9f; }, onHead);
    add(g, 16, .0026f, 1000, HC + V{.02f, .05f, -.26f}, HC + V{.16f, .25f, .03f}, [=](V p) { V q = p - HC; Tube t({{.088f, .070f, .010f}, {.100f, .125f, -.050f}, {.104f, .165f, -.125f}, {.092f, .175f, -.215f}}, {.001f, .001f}, 8); float s = 0; float d = t(q, &s); float w = .020f * std::pow(std::sin(clampf(s * .92f + .08f) * PI), .6f) * (1 + .12f * std::sin(s * 95)); V n = unit(V{1, .1f, .05f}); float h = dot(q - V{.098f, .12f, -.05f}, n); return std::min(std::max(d - w, std::fabs(h - .02f * noise(q * 14)) - .0022f), d - .0012f) * .7f; }, onHead); }
  { Face f; f.wide = .97f; f.jaw = .90f; f.nose = 1.18f; f.brow = .6f; f.age = 1.0f; f.neck = .85f; f.cheek = 1.35f; f.eyes = .98f; f.lips = .80f; f.bridge = .0040f; std::string g = "p9"; head(g, f, .7f, -.1f); Hair h; h.lift = .011f; h.front = .072f; h.side = -.010f; h.size = .0022f; h.back = -.085f; hairCap(g, f, h); // grey bun with two pins, and a shawl
    add(g, 3, .0028f, 2200, HC + V{-.07f, .03f, -.17f}, HC + V{.07f, .17f, -.02f}, [=](V p) { V q = intoHead(p, f) - V{0, .100f, -.080f}; float a = std::atan2(q.x, q.y); return (egg(q, {0, 0, 0}, {.046f, .043f, .040f}) + .0026f * std::sin(a * 2 + len(q) * 40 + q.z * 260)) * .8f; }, onHead);
    add(g, 4, .0020f, 500, HC + V{-.10f, .05f, -.16f}, HC + V{.10f, .20f, -.02f}, [=](V p) { V q = p - HC - V{0, .100f, -.080f}; float d = 1e9; for (int s = -1; s <= 1; s += 2) { V a = {s * -.055f, -.030f, -.01f}, b = {s * .062f, .050f, .006f}; d = std::min(d, std::min(rod(q, a, b, .0020f), ball(q, b, .0068f))); } return d; }, onHead);
    add(g, 2, .0050f, 5200, {-.30f, .90f, -.24f}, {.30f, 1.40f, .24f}, [=](V p) { float d = mantle(p, gown, .27f, .0065f, .9f); V m = flip(p); Tube t({{.0f, 1.330f, -.095f}, {.075f, 1.318f, -.065f}, {.105f, 1.27f, .010f}, {.080f, 1.19f, .095f}, {.030f, 1.09f, .135f}}, {.026f, .026f, .024f, .024f, .028f}, 6); d = smin(d, t(m) * .8f, .02f); d += .004f * std::sin((p.x + p.y) * 120 + 3 * noise(p * 10)) * step01(1.33f, 1.2f, p.y); return d * .75f; }, mantleRig); }
  // cloaks some of the bodies wear
  add("cloak", 2, .0050f, 5200, {-.30f, .96f, -.24f}, {.30f, 1.36f, .24f}, [=](V p) { return smax(smax(mantle(p, broad, .165f, .021f, 1), -box(p, {0, 1.12f, .22f}, {.095f + .62f * clampf(1.30f - p.y, 0, .3f), .4f, .16f}, .02f), .01f), -box(p, {0, 1.03f, .25f}, {.5f, .178f, .20f}, .03f), .012f); }, mantleRig);
  add("cloak", 4, .0026f, 500, {-.13f, 1.18f, .05f}, {.13f, 1.29f, .18f}, [=](V p) { V m = flip(p); float z = 0, a = 0, c = .2f; for (int k = 0; k < 11; k++) { z = (a + c) / 2; (torso({.076f, 1.232f, z}, broad) - .014f < 0 ? a : c) = z; } V q = m - V{.076f, 1.232f, z + .004f}; float d = std::max(std::hypot(q.x, q.y) - .017f, std::fabs(q.z) - .006f) + .0016f * std::cos(std::atan2(q.x, q.y) * 8); Tube t({{0, 1.216f, z + .020f}, {.04f, 1.220f, z + .016f}, {.076f, 1.232f, z + .006f}}, {.0032f, .0032f}, 6); return std::min(d, t(m)); }, bodyRig);
}
