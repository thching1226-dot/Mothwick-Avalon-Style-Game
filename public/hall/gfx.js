// Draws the hall: a round chapter house lit by candles, torches and one moonlit
// window at a time. Distances are metres and light is linear.

import { mat } from '/gl.js';
import { TORCHES } from '/hall/people.js';
import { COLS, EACH, MOST, ROWS } from '/hall/wind.js';
import { batSculptures } from '/bats.js';

const WIDE = 29 * 3; // three rows of a matrix for each bone
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]], SPAN = Math.tan((46.5 * Math.PI) / 180), NEAR = 0.1, FAR = 9.5, CAST = 1024, SUN = 2048;

const COMMON = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
const float PI = 3.14159265;
uniform vec3 uEye, uMoonD, uMoonC, uSky, uAmbU, uAmbD, uLanC;
uniform vec4 uCan, uTorch[${TORCHES}], uLan; // place and strength
uniform vec4 uFlame[5];
uniform vec3 uWinC[5]; uniform vec2 uWinA[5]; // colour let in, and the turn of its wall
uniform vec4 uWinBox; // half width, half height, centre height, distance of the walls
uniform int uMoonWin; uniform float uTime;
uniform vec4 uRay[5]; // for each window that has held, the way to the sun, and how strongly it shines in
uniform mat4 uMoonM, uSunM;
uniform sampler2DArray uGlass, uLead, uDetail; uniform sampler2D uWallC, uWallN, uFloorC, uFloorN, uArms; uniform sampler2DShadow uCast, uMoonCast, uSunCast;
const vec3 FIRE = vec3(1., .575, .265);
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// Where a line from p along d meets the wall that holds window i: across, up, and how far.
vec3 meet(int i, vec3 p, vec3 d) { vec3 n = vec3(-uWinA[i].x, 0., uWinA[i].y), x = vec3(uWinA[i].y, 0., uWinA[i].x); float k = dot(d, n); if (k > -1e-3) return vec3(9., 9., -1.); float t = (-(uWinBox.w + .19) - dot(p, n)) / k; vec3 q = p + d * t; return vec3(dot(q, x) / uWinBox.x, (q.y - uWinBox.z) / uWinBox.y, t); }
// Moonlight that reaches p through whatever is left of the glass.
vec3 moonAt(vec3 p, float soft) {
  if (uMoonWin < 0) return vec3(0.);
  vec3 m = meet(uMoonWin, p, uMoonD); if (m.z < 0. || abs(m.x) > 1. || abs(m.y) > 1.) return vec3(0.);
  vec4 g = textureLod(uGlass, vec3(m.xy * vec2(.5, -.5) + .5, uMoonWin), log2(1. + (soft + m.z * .010) * 340.));
  return mix(vec3(.32), pow(g.rgb, vec3(1.5)) * 1.7, g.a);
}
// Sunlight stops short of the table: it comes from behind the people round it.
float clear(vec3 p) { return max(smoothstep(1.74, 2.0, length(p.xz)), smoothstep(1.05, 1.45, p.y)); }
// Sunlight that reaches p through window i, once it has held: cut to the pointed arch, and softer the further it has come. White light takes on only some of the glass.
vec3 rayAt(int i, vec3 p, float soft) {
  vec3 m = meet(i, p, uRay[i].xyz); if (m.z < 0. || abs(m.x) > 1. || abs(m.y) > 1.) return vec3(0.);
  float w = uWinBox.x * .955, r = w * 2.1, top = uWinBox.y * .985, rise = sqrt(r * r - (r - w) * (r - w)), x = abs(m.x) * uWinBox.x, y = m.y * uWinBox.y, e = soft * .5 + m.z * .008, d = max(x - w, -y - top); if (y > top - rise) d = max(d, length(vec2(x + r - w, y - top + rise)) - r);
  d = smoothstep(0., -2. * e, d); if (d <= 0.) return vec3(0.);
  vec4 g = textureLod(uGlass, vec3(m.xy * vec2(.5, -.5) + .5, i), log2(1. + (soft + m.z * .009) * 340.)); vec3 c = pow(g.rgb, vec3(1.25)); return mix(vec3(dot(c, vec3(.33))), c, .74) * vec3(3.1, 2.62, 2.05) * g.a * d * uRay[i].w;
}
`;

const SHADE = `
float candleShadow(vec3 p, vec3 n, float nl) {
  vec3 v = p + n * (.014 + .02 * (1. - nl)) - uCan.xyz, a = abs(v); int f; float m; vec2 uv;
  if (a.x > a.z) { f = v.x > 0. ? 0 : 1; m = a.x; uv = vec2(v.x > 0. ? v.z : -v.z, v.y); } else { f = v.z > 0. ? 2 : 3; m = a.z; uv = vec2(v.z > 0. ? -v.x : v.x, v.y); }
  if (m < .11) return 1.;
  uv /= m * ${SPAN.toFixed(5)}; if (abs(uv.y) > .985) return 1.;
  float z = ${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} - ${((2 * FAR * NEAR) / (FAR - NEAR)).toFixed(6)} / m; z = z * .5 + .5;
  vec2 o = vec2(f & 1, f >> 1) * .5; float r = .0016 + .0048 * smoothstep(1.6, 6., m), s = 0., ph = ign(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < 8; i++) { float k = sqrt((float(i) + .5) / 8.), t = ph + float(i) * 2.39996; vec2 q = clamp(uv * .5 + .5 + vec2(cos(t), sin(t)) * r * k * 2., .002, .998); s += texture(uCast, vec3(o + q * .5, z - .00035)); }
  return s / 8.;
}
float moonShadow(vec3 p, vec3 n) { vec4 q = uMoonM * vec4(p + n * .02, 1.); vec3 c = q.xyz * .5 + .5; if (any(greaterThan(abs(q.xyz), vec3(.99)))) return 1.; float s = 0., ph = ign(gl_FragCoord.xy + 7.) * 6.283; for (int i = 0; i < 4; i++) { float t = ph + float(i) * 1.5708; s += texture(uMoonCast, vec3(c.xy + vec2(cos(t), sin(t)) * .0016 * (.5 + .5 * float(i & 1)), c.z - .0012)); } return s * .25; }
float sunShadow(vec3 p, vec3 n) { vec4 q = uSunM * vec4(p + n * .016, 1.); vec3 c = q.xyz * .5 + .5; if (any(greaterThan(abs(q.xyz), vec3(.99)))) return 1.; float s = 0., ph = ign(gl_FragCoord.xy + 3.) * 6.283; for (int i = 0; i < 6; i++) { float k = sqrt((float(i) + .5) / 6.), t = ph + float(i) * 2.39996; s += texture(uSunCast, vec3(c.xy + vec2(cos(t), sin(t)) * .0026 * k, c.z - .0009)); } return s / 6.; }
struct Look { vec3 a; float rough, metal, sheen, soft, ao, gloss; vec3 T; float hair; };
float ggx(float nh, float nl, float nv, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d) * nl / (4. * mix(nl * nv, 1., .4) + .001); }
vec3 dif, spe;
void lamp(vec3 n, vec3 v, vec3 l, vec3 c, Look k) {
  float raw = dot(n, l), nl = max(raw, 0.), nv = clamp(dot(n, v), .001, 1.); vec3 w = k.soft * vec3(.48, .20, .11);
  dif += c * clamp((raw + w) / (1. + w), 0., 1.) * (1. - k.metal);
  vec3 h = normalize(l + v); float vh = clamp(dot(v, h), 0., 1.); vec3 F0 = mix(vec3(.04), k.a, k.metal), F = F0 + (1. - F0) * pow(1. - vh, 5.) * (1. - k.rough * .7);
  if (k.hair > 0.) { float th = dot(k.T, h), s = sqrt(max(1. - th * th, 0.)); spe += c * smoothstep(-.35, .35, raw) * (k.a * 1.6 * pow(s, 26.) + .05 * pow(s, 110.)) * k.hair; }
  else spe += c * F * ggx(clamp(dot(n, h), 0., 1.), nl, nv, max(k.rough * k.rough, .012)) * k.gloss;
  spe += c * k.a * k.sheen * pow(1. - nv, 3.) * (raw * .5 + .5);
}
vec3 shade(vec3 p, vec3 n, vec3 v, Look k, vec3 up) {
  dif = mix(uAmbD, uAmbU, n.y * .5 + .5) * k.ao * (1. - k.metal * .6); spe = vec3(0.);
  vec3 l = uCan.xyz - p; float dd = dot(l, l), d = sqrt(dd); l /= d; float raw = dot(n, l);
  float sh = raw > -.5 * k.soft - .02 ? candleShadow(p, n, max(raw, 0.)) : 0.;
  lamp(n, v, l, FIRE * uCan.w / (dd + .02) * sh * mix(1., k.ao, .65), k);
  for (int i = 0; i < ${TORCHES}; i++) { vec3 q = uTorch[i].xyz - p; float e = dot(q, q); if (e > 42.) continue; q /= sqrt(e); lamp(n, v, q, FIRE * vec3(1., .92, .85) * uTorch[i].w / (e + .03) * mix(1., k.ao, .8) * (1. - smoothstep(26., 42., e)), k); }
  if (uLan.w > 0.) { vec3 q = uLan.xyz - p; float e = dot(q, q); q /= sqrt(e); lamp(n, v, q, uLanC * uLan.w / (e + .04) * mix(1., k.ao, .5), k); }
  for (int i = 0; i < 5; i++) { vec3 w = vec3(uWinA[i].x * uWinBox.w, uWinBox.z, -uWinA[i].y * uWinBox.w) - p; float e = dot(w, w); w /= sqrt(e); float f = max(dot(w, vec3(uWinA[i].x, 0., -uWinA[i].y)), 0.); dif += uWinC[i] * f * (max(dot(n, w), 0.) * .85 + .10) * 1.4 / (e + 1.2) * k.ao * (1. - k.metal * .7); spe += uWinC[i] * f * .55 / (e + 1.2) * pow(1. - clamp(dot(n, v), 0., 1.), 4.) * max(dot(n, w) + .3, 0.) * k.gloss * k.ao; }
  if (uMoonWin >= 0) { float m = dot(n, uMoonD); if (m > -.3 * k.soft) { vec3 c = moonAt(p, .02); if (c.r + c.g + c.b > .002) lamp(n, v, uMoonD, c * uMoonC * moonShadow(p, n), k); } }
  for (int i = 0; i < 5; i++) if (uRay[i].w > .01 && dot(n, uRay[i].xyz) > -.3 * k.soft) { vec3 c = rayAt(i, p, .02) * clear(p); if (c.r + c.g + c.b > .004) lamp(n, v, uRay[i].xyz, c * sunShadow(p, n) * mix(1., k.ao, .5), k); }
  // polished things catch the windows
  if (k.gloss > .9 && k.rough < .5) { vec3 r = reflect(-v, n); float fr = k.metal > .5 ? .8 : .04 + .96 * pow(1. - clamp(dot(n, v), 0., 1.), 5.); for (int i = 0; i < 5; i++) { vec3 m = meet(i, p, r); if (m.z > 0. && abs(m.x) < 1.15 && abs(m.y) < 1.1) { vec2 e = smoothstep(vec2(1.15, 1.1), vec2(.85, .9), abs(m.xy)); vec4 g = textureLod(uGlass, vec3(clamp(m.xy, -1., 1.) * vec2(.5, -.5) + .5, i), 2. + k.rough * 9.); spe += mix(vec3(1.), g.rgb * g.rgb, g.a) * uWinC[i] * fr * mix(vec3(1.), k.a, k.metal) * e.x * e.y * (.45 - .5 * k.rough); } } vec3 lc = normalize(uCan.xyz - p); float room = pow(max(dot(r, lc) * .5 + .5, 0.), 5.) + .16 * smoothstep(-.1, .25, r.y) * (.5 + .5 * sin(r.x * 9. + r.z * 7.)); spe += (mix(uAmbD, uAmbU, r.y * .5 + .5) * 1.6 + FIRE * (.010 + .060 * room) * (.3 + uCan.w * .3)) * mix(vec3(fr * .6), k.a, k.metal) * k.ao; }
  return k.a * dif + spe;
}`;

const SKINNED = `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aX; layout(location=2) in vec2 aO; layout(location=3) in uvec4 aS;
uniform mat4 uVP, uM; uniform vec3 uLo, uSize; uniform int uRow; uniform highp sampler2D uBones; uniform vec4 uWave;
vec3 oct(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); if (v.z < 0.) v.xy = (1. - abs(v.yx)) * vec2(v.x >= 0. ? 1. : -1., v.y >= 0. ? 1. : -1.); return normalize(v); }
uniform vec4 uKeep[3]; // the thing in this sleeve's hand, as a tapering rod, and the wrist: cloth is pushed off it
uniform vec4 uFace[3], uHead; // what the face is doing; and its width, height, age and stubble
const vec3 SKULL = vec3(0., 1.428, .022);
vec3 vB0, vN0; float grown;
void pull(inout vec3 d, vec3 q, vec3 at, vec3 by, float r) { vec3 e = q - at; d += by * exp(-dot(e, e) / (r * r)); }
uniform vec4 uFit; // where this face keeps its mouth, next to the one the movements were drawn for: how high, how far out; and how high its brows are, and how big its eyes
// uFace[0]: smile, wide, round, top lip. [1]: bottom lip, inner brow, outer brow, frown. [2]: cheeks, nostrils, puff, -
vec3 mimic(vec3 p, float low) {
  vec3 q = p - SKULL; if (q.y < -.15 || q.z < .0) return p; float s = q.x < 0. ? -1. : 1.; vec3 m = vec3(abs(q.x) / uHead.x, q.y > 0. ? q.y / uHead.y : q.y * uFit.x, q.z), d = vec3(0.); m.z -= uFit.y * smoothstep(-.020, -.050, m.y); vec4 a = uFace[0], b = uFace[1], c = uFace[2];
  pull(d, m, vec3(.0240, -.0618, .0730), vec3(.0040 * a.x + .0046 * a.y - .0085 * a.z, .0062 * a.x, -.0030 * a.x - .0026 * a.y + .0058 * a.z), .0170);
  pull(d, m, vec3(0., -.0565, .0880), vec3(0., .0032 * a.w - .0010 * a.x, .0058 * a.z) * (1. - low), .0125);
  pull(d, m, vec3(0., -.0680, .0850), vec3(0., -.0040 * b.x - .0012 * a.x, .0052 * a.z + .0015 * b.x) * low, .0130);
  pull(d, m, vec3(.0400, -.0290, .0640), vec3(.0010, .0045, .0030) * (a.x * .8 + c.x) + vec3(.0045, 0., .0035) * c.z, .0210);
  pull(d, m, vec3(.0130, .0215, .0840), vec3(-.0042 * b.w, .0068 * b.y - .0052 * b.w, .0014 * b.w), .0125);
  pull(d, m, vec3(.0390, .0235, .0710), vec3(0., .0062 * b.z - .0022 * b.w, 0.), .0165);
  pull(d, m, vec3(.0310, -.0075, .0800), vec3(0., .0022, .0004) * (c.x + a.x * .55), .0095);
  pull(d, m, vec3(.0100, -.0320, .0900), vec3(.0014, .0008, 0.) * c.y, .0070);
  return p + vec3(d.x * s, d.yz) * smoothstep(-.11, -.085, m.y);
}
vec4 joint(uint b, int k, float right) { vec4 r = texelFetch(uBones, ivec2(int(b) * 3 + k, uRow), 0); return b == 25u || b == 26u ? mix(r, texelFetch(uBones, ivec2(int(b) * 3 + 6 + k, uRow), 0), right) : r; }
void pose(out vec3 p, out vec3 n) {
  vB0 = uLo + aP * uSize; vN0 = oct(aO); p = vB0; n = vN0; grown = 0.;
  if (uRow >= 0) {
    float w = float(aS.w) / 255., right = smoothstep(.055, -.055, vB0.x); if (uHead.x > 0. && (aS.y == 4u || aS.y == 5u) && aS.x != 12u && aS.x != 14u && aS.x != 39u) p = mimic(p, aS.y == 5u ? w : aS.z == 5u ? 1. - w : 0.); vec4 q = vec4(p, 1.);
    vec4 r0 = mix(joint(aS.z, 0, right), joint(aS.y, 0, right), w), r1 = mix(joint(aS.z, 1, right), joint(aS.y, 1, right), w), r2 = mix(joint(aS.z, 2, right), joint(aS.y, 2, right), w);
    p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
    if (aS.y >= 7u && aS.y <= 24u) { vec2 w = (uM * vec4(p, 1.)).xz; float in_ = smoothstep(1.738, 1.722, length(w)) * smoothstep(.80, .88, p.y); p.y = mix(p.y, max(p.y, .9845 + .25 * max(0., .984 - p.y) * .02), in_); } // cloth lies on the table, it doesn't sink into it
  } else if (uWave.x > 0.) { // hanging cloth: held at the top, freer lower down
    float d = uLo.y + uSize.y - p.y, t = uWave.y, k = uWave.x * d * d; float s = sin(p.x * 7. + d * 3. - t * 1.7 + uWave.z), c = sin(d * 5.2 - t * 2.3 + uWave.z * 2.); p.z += k * (.030 * s + .050 * c + uWave.w * .28); n = normalize(n - vec3(k * .21 * cos(p.x * 7. + d * 3. - t * 1.7 + uWave.z), 0., 0.) - vec3(0., k * .20 * cos(d * 5.2 - t * 2.3 + uWave.z * 2.), 0.));
  }
  vec4 q = uM * vec4(p, 1.); p = q.xyz; n = mat3(uM) * n;
  if (uKeep[0].w > 0.) { vec3 a = uKeep[0].xyz, d = uKeep[1].xyz - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.), R = mix(uKeep[0].w, uKeep[1].w, t), L; vec3 v = p - a - d * t; L = length(v); if (L < R) { vec3 w = uKeep[2].xyz - a - d * t; w = normalize(v + (w - d * dot(w, d) / dot(d, d)) * .35); float k = dot(v, w); p += w * (sqrt(k * k + R * R - L * L) - k); } }
}`;

const FULL = 'out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }';

const PROGRAMS = {
  solid: [`${SKINNED} out vec3 vP, vN, vB, vBN; out vec2 vX; flat out int vMat;
void main() { vec3 p, n; pose(p, n); vP = p; vN = n; vB = vB0; vBN = vN0; vX = aX; vMat = int(aS.x); gl_Position = uVP * vec4(p, 1.); }`, `${COMMON}${SHADE}
in vec3 vP, vN, vB, vBN; in vec2 vX; flat in int vMat; out vec4 o;
uniform vec3 uLo, uSize; uniform vec3 uPal[8]; uniform float uFade, uGrow, uEmblem, uGlow; uniform vec3 uTint, uLook[2]; uniform vec2 uPattern; uniform mat4 uM; uniform vec4 uHead, uFit, uBrow; // brow: how thick, how slanted, hairline front and side
uniform int uRow;
// What paint adds to a face: brows, the wet edge of the lids, lips, stubble, lines of age, the hair that thins into skin.
void paint(inout Look k, inout vec2 bump) {
  vec3 q = vB - vec3(0., 1.428, .022); if (uHead.x <= 0.) return; vec3 m = vec3(abs(q.x), q.y > 0. ? q.y : q.y * uFit.x, q.z); float front = smoothstep(.030, .055, q.z), age = uHead.z, she = step(uHead.w, 0.); vec3 base = uPal[0], hair = uPal[3];
  // colour lies unevenly: warmer over the cheeks, nose and ears, cooler round the jaw, darker about the eyes
  vec3 e = (m - vec3(.0310, .0000, .0820)) * vec3(1., 1.25, .7); float sock = exp(-dot(e, e) / .00034); k.a *= mix(vec3(1.), vec3(.78, .66, .68), sock * (.45 + .35 * age) * front); k.a *= mix(vec3(1.), vec3(.94, .97, 1.02), smoothstep(-.045, -.085, m.y) * front);
  float fre = smoothstep(.70, .86, vn(m.xy * 620.)) * exp(-pow(length((m.xy - vec2(.026, -.022)) * vec2(1., 1.3)) / .024, 2.)); k.a = mix(k.a, k.a * vec3(.72, .50, .36), fre * .55 * step(.15, hair.r) * step(4.5 * hair.b, hair.r) * (1. - age) * front);
  { vec2 g = q.xy * 150. + 9., c = floor(g); float h1 = fract(sin(dot(c, vec2(12.9, 78.2))) * 4375.5), h2 = fract(h1 * 91.7); float sp = smoothstep(.30 * h2 + .05, .02, length(fract(g) - .5 - (vec2(h1, h2) - .5) * .5)) * step(.80, h1); k.a = mix(k.a, k.a * vec3(.74, .58, .48), sp * age * .45 * smoothstep(-.01, .03, abs(q.y - .01))); }
  // lines across the brow, and at the corners of the eyes
  if (age > .12) { float w = q.y + .0035 * cos(q.x * 42.) + .0016 * vn(vec2(q.x * 90., 3.)), f = fract(w / .0088) - .5, on = smoothstep(.030, .040, q.y) * smoothstep(.078, .062, q.y) * smoothstep(.048, .026, m.x) * front * smoothstep(.25, .6, vn(vec2(q.x * 36., floor(w / .0088) * 7.3))), l = exp(-f * f / .010) * on * age; k.a *= 1. - .30 * l; bump.y += sign(f) * exp(-f * f / .022) * on * age * .75;
    vec2 r = m.xy - vec2(.0445, -.0010); float a = atan(r.y, r.x), rr = length(r), g = abs(fract(a * 2.6 + .5 + .15 * vn(vec2(rr * 300., 1.))) - .5), c = smoothstep(.13, .02, g) * smoothstep(.003, .007, rr) * smoothstep(.022, .012, rr) * step(abs(a), .95) * step(.02, q.z); k.a *= 1. - .22 * c * age; }
  // lips
  float lip = smoothstep(.52, .90, vX.y); vec3 lc = mix(base * mix(vec3(.90, .64, .58), vec3(1., .52, .50), she), mix(vec3(.30, .15, .12), vec3(.42, .095, .10), she) * (.35 + base.r), mix(.20, .36, she)); k.a = mix(k.a, lc * (.55 + .45 * smoothstep(.2, .7, vX.x)), lip * mix(.62, .74, she)); k.rough = mix(k.rough, .34, lip * .7); bump += vec2(sin(q.x * 3000. + 2. * vn(q.xy * 400.)) * .20, 0.) * lip;
  // where the lids meet the eye: moist, a little red, and shaded by the lashes
  float rim = length(m - vec3(.0310, .0010, .0672)) - uFit.w; k.a = mix(k.a, base * vec3(.62, .30, .27), smoothstep(.0021, .0006, rim) * .75 * front); k.a *= 1. - mix(.16, .42, she) * smoothstep(mix(.0036, .0050, she), .0012, rim) * step(.0, q.y) * front; k.rough = mix(k.rough, .28, smoothstep(.0018, .0006, rim) * front);
  // brows, hair by hair
  float bx = (m.x - .0095) / .0455, by = uFit.z + mix(.0026, .0066, she) * sin(clamp(bx, 0., 1.) * 2.5) + uBrow.y * (bx - .4) * .010, th = .0037 * uBrow.x * (1. - .55 * clamp(bx, 0., 1.)); float r = (m.y - by) / max(th, 1e-4), mask = smoothstep(1.30, .35, abs(r)) * smoothstep(-.05, .12, bx) * smoothstep(1.10, .75, bx) * front; float st = vn(vec2((m.x * .8 - (m.y - by) * 1.5) * 1500., m.y * 260.)); k.a = mix(k.a, hair * mix(vec3(.60, .54, .47), vec3(1.1), smoothstep(.36, .52, hair.r)), mask * smoothstep(.20, .60, st + mask * .25) * min(1., uBrow.x * 1.1)); k.rough = mix(k.rough, .7, mask);
  // stubble, and hair thinning into the skin at its edge
  float edge = mix(-.044, .004, smoothstep(.026, .066, m.x)), beard = smoothstep(edge + .006, edge - .014, m.y) * smoothstep(-.02, .02, q.z) * (1. - lip) * smoothstep(-.135, -.105, m.y); beard = max(beard, exp(-pow((m.y + .0470) / .0060, 2.)) * smoothstep(.030, .022, m.x) * front); k.a = mix(k.a, mix(base * vec3(.62, .60, .62), hair, .35), uHead.w * beard * (.45 + .55 * smoothstep(.35, .75, vn(q.xy * 1900. + q.z * 900.))));
  if (uBrow.z > 0.) { float hl = mix(uBrow.z, uBrow.w, smoothstep(.036, .070, abs(q.x))), n = vn(vec2(atan(q.x, q.z) * 95., q.y * 60.)); float over = q.y - hl + (n - .5) * .012; k.a = mix(k.a, hair * .8, max(smoothstep(-.012, .002, over) * smoothstep(.35, .65, vn(vec2(atan(q.x, q.z) * 230., q.y * 70.))) * .8, smoothstep(-.004, .006, over)) * step(-.03, q.z)); }
}
// Cloth is cut along the arm: how far round it, and how far down it, in metres.
vec2 sleeve(vec3 p) {
  const vec3 S = vec3(.182, 1.235, -.012), E = vec3(.250, .985, .118), W = vec3(.196, 1.000, .362); vec3 u = normalize(E - S), f = normalize(W - E); bool fore = dot(p - E, u + f) > 0.; vec3 o = fore ? E : S, w = fore ? f : u, q = p - o; float t = dot(q, w); q -= w * t;
  vec3 x = normalize(cross(w, vec3(1., 0., 0.))), y = cross(w, x); return vec2(atan(dot(q, y), dot(q, x)) * .052, fore ? -t - .29 : -t);
}
bool hole(vec2 q) { float w = uWinBox.x * .955, top = uWinBox.y * .985, r = w * 2.1, rise = sqrt(r * r - (r - w) * (r - w)), y = q.y - uWinBox.z; return abs(q.x) < w && y > -top && (y < top - rise || length(vec2(abs(q.x) + r - w, y - top + rise)) < r); }
void main() {
  int m = vMat;
#ifdef HOLED
  if (uFade < 1. && ign(gl_FragCoord.xy) > uFade) discard;
  if (uGrow < 1. && vX.y > uGrow) discard;
  if (m == 31 && hole(vB.xy)) discard;
#endif
  vec3 v = normalize(uEye - vP), n = normalize(vN), bn = normalize(vBN);
  if (m == 8 || m == 30 || m == 31 || m == 34 || m == 32 || m >= 36 ? dot(n, v) < 0. : !gl_FrontFacing) n = -n;
  // a flat frame on the sculpture, for grain that moves with it
  vec3 a = abs(bn); vec2 uv = a.z > max(a.x, a.y) ? vB.xy : a.x > a.y ? vB.zy : vB.xz;
  vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(uv), uy = dFdy(uv); float dt = ux.x * uy.y - ux.y * uy.x; vec3 T = normalize((dx * uy.y - dy * ux.y) * sign(dt) + 1e-7), B = normalize((dy * ux.x - dx * uy.x) * sign(dt) + 1e-7);
  float ao = vX.x; Look k = Look(vec3(.5), .8, 0., 0., 0., ao, .5, T, 0.); vec2 b = vec2(0.); vec4 d;
  #define DET(l, s) (texture(uDetail, vec3(uv * (s), float(l))))
  if (m == 0) { // skin
    d = DET(1, 9.); float mott = d.b; k.a = uPal[0] * (.88 + .24 * mott); float r = min(vX.y, .45); k.a = mix(k.a, k.a * vec3(1.05, .70, .66), r); k.a *= mix(vec3(.62, .40, .36), vec3(1.), smoothstep(.15, .8, ao)); k.rough = .46 + .12 * mott - .10 * r; k.soft = 1.; k.gloss = .85; b = (DET(1, 34.).rg - .5) * .30 + (texture(uDetail, vec3(uv * 46., 1.)).rg - .5) * .22; if (uRow >= 0) paint(k, b);
  } else if (m == 1 || m == 2 || m == 34) {
    vec3 c = m == 1 ? uPal[1] : uPal[2]; d = DET(0, 26.); vec4 e = DET(1, 2.6); b = (d.rg - .5) * .55 + (e.rg - .5) * 1.7; k.rough = .88; k.sheen = .55;
    if (m == 1 && uPattern.x > 0.) { // a woven pattern of ogees
      vec2 q = vec2(atan(vB.x, vB.z + .02) * .17, vB.y) * uPattern.x; if (abs(uLo.x + uSize.x * .5) > .1) q = sleeve(vec3(abs(vB.x), vB.yz)) * uPattern.x; else if (vB.x * vB.x > .036) q = uv * uPattern.x; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q) - .5; float r = length(f * vec2(1., .72)), t = atan(f.x, f.y), leaf = smoothstep(.02, -.02, r - .20 - .10 * cos(t * 6.) * cos(t * 2.)), ring = smoothstep(.022, .0, abs(abs(f.x) + .72 * abs(f.y) - .47) - .012); float w = max(leaf, ring) * uPattern.y; c = mix(c, uPal[2] * 1.15, w); k.rough = mix(k.rough, .5, w); }
    if (m == 1 && vX.y > .5) { bool body = abs(uLo.x + uSize.x * .5) < .1; vec2 q = body ? vec2(atan(vB.x, vB.z + .02) * .075, vB.y) : sleeve(vec3(abs(vB.x), vB.yz)).xy; q /= .0062; float z = abs(abs(fract(q.x * .5) - .5) * 2. - fract(q.y * .5)), t = smoothstep(.30, .16, min(z, 1. - z)); c = mix(uPal[2] * .55, uPal[4] * .75, t); k.metal = .55 * t; k.rough = mix(.8, .45, t); b *= 1.6; } // a woven band
    if (m == 34) { vec2 q = vec2(vB.x / uPattern.x + .5, vB.y / uPattern.y); vec4 g = texture(uArms, (vec2(mod(uEmblem, 4.), floor(uEmblem / 4.)) + clamp(vec2(q.x, -q.y), .01, .99)) * vec2(.25, .5)); c = pow(g.rgb, vec3(2.2)); 
#ifdef HOLED
      if (g.a < .4) discard;
#endif
      k.sheen = .3; }
    k.a = c * (.70 + .30 * d.b) * (.72 + .5 * e.b) * mix(.42, 1.08, smoothstep(.12, .82, ao)); k.soft = .25; // creases hold the dark
  } else if (m == 3) { vec2 q = uv * vec2(1., .16); vec4 s = texture(uDetail, vec3(q * 22., 2.)); vec3 up = mat3(uM) * vec3(0., 1., 0.); k.T = normalize(up - n * dot(up, n) + T * (s.r - .5) * .7); k.a = uPal[3] * (.55 + .8 * s.b); b = (s.rg - .5) * vec2(1.3, .2); k.hair = .85; k.rough = .6; k.soft = .35; if (vX.y > .9) { k.a = min(uPal[3] * .25, vec3(.02)); k.hair = .1; } else k.a *= .74 + 1.1 * vX.y; }
  else if (m == 4) { k.a = uPal[4]; k.metal = 1.; d = DET(1, 14.); k.rough = .26 + .25 * d.b; b = (d.rg - .5) * .35; k.a *= mix(.35, 1., smoothstep(.2, .7, ao)); k.gloss = 1.; }
  else if (m == 5) { // leather: fine grain over a mottled dye, rubbed pale where it stands proud, and worked in one of a few ways
    d = DET(1, 30.); vec4 e = DET(1, 4.); float worn = smoothstep(.88, 1., ao) * smoothstep(.35, .75, e.b * .6 + d.b * .4), thread = 0., cut = 0.; vec2 g = vec2(0.); k.a = uPal[5] * (.62 + .34 * e.b + .22 * d.b); int how = int(vX.y * 5.1 + .5);
    if (how > 0) { float a_ = atan(vB.x, vB.z + .02), u = a_ * .155, y = vB.y; vec2 w = vec2(0.);
      if (how == 1) { vec2 q = vec2(u + y * .92, u - y * .92) / .0357, f = abs(fract(q) - .5) * 2.; float near = max(f.x, f.y); cut = smoothstep(.80, .99, near); g = (f.x > f.y ? vec2(1., .92) * sign(fract(q.x) - .5) : vec2(1., -.92) * sign(fract(q.y) - .5)) * smoothstep(.45, .98, near) * .55; thread = smoothstep(.955, .97, near) * step(.38, fract((f.x > f.y ? q.y : q.x) * 5.)); }
      else if (how == 2 && y < 1.062) { float f = fract((1.062 - y) / .0335); thread = smoothstep(.07, .03, abs(f - .74)) * step(.36, fract(u / .0072)); cut = smoothstep(.13, .04, abs(f - .74)) * .5; }
      else if (how == 2 || how == 4) { float c = how == 2 ? 1.0815 : .905 + .012 * cos(atan(vB.x, vB.z)), h = (y - c) / (how == 2 ? .0135 : .0150), x = u / (how == 2 ? .0135 : .0150) * 1.35; float s1 = h - .62 * sin(x), s2 = h + .62 * sin(x), over = sin(x * 2. + 1.5708) , l1 = smoothstep(.34, .24, abs(s1)), l2 = smoothstep(.34, .24, abs(s2)), in_ = step(abs(h), 1.); cut = in_ * (1. - max(l1, l2)) * .85 * smoothstep(1., .93, abs(h)); cut = max(cut, in_ * (over > 0. ? smoothstep(.10, .0, abs(abs(s1) - .36)) * l2 : smoothstep(.10, .0, abs(abs(s2) - .36)) * l1)); cut = max(cut, smoothstep(.10, .03, abs(abs(h) - 1.12))); }
      else if (how == 3) { float s = abs(abs(vB.x) - .058 - .20 * abs(y - 1.03)); thread = smoothstep(.0009, .0004, abs(s - .0062)) * step(.36, fract(y / .0066)); cut = smoothstep(.0022, .0006, abs(s - .0062)) * .5; } }
    k.a *= 1. - .62 * cut; k.a = mix(k.a, vec3(.34, .25, .15), thread * .75); worn *= 1. - cut; k.a = mix(k.a, k.a * vec3(1.6, 1.5, 1.4) + .006, worn * .6); k.a *= mix(.36, 1., smoothstep(.12, .75, ao)); k.rough = .42 + .20 * d.b + .10 * worn + .2 * cut; b = (d.rg - .5) * .65 + (e.rg - .5) * .45 + g; k.gloss = .9 - .5 * cut; k.soft = .15; }
  else if (m == 6) { vec2 g = a.y > a.x && a.y > a.z ? uv.yx : uv; vec4 w = texture(uDetail, vec3(g * vec2(5.5, .7), 3.)); k.a = mix(vec3(.050, .023, .011), vec3(.155, .078, .034), w.b); k.a *= mix(.5, 1.15, smoothstep(.2, .9, ao)); b = (w.rg - .5) * vec2(.9, .2); k.rough = .46 + .2 * w.a; k.gloss = .92; }
  else if (m == 7) { d = DET(1, 16.); k.a = mix(vec3(.085, .082, .082), vec3(.19, .10, .055), smoothstep(.58, .86, d.a)); k.metal = .82; k.rough = .52; b = (d.rg - .5) * 1.1; k.gloss = 1.; }
  else if (m == 8 || m == 30 || m == 31 || m == 33) {
    bool fl = m == 33, rub = m >= 30; vec3 wp = m == 33 ? vP : (uM * vec4(vB, 1.)).xyz; vec2 q; vec3 t, s;
    if (fl) { q = vP.xz / 2.6; t = vec3(1, 0, 0); s = vec3(0, 0, 1); } else if (abs(vBN.y) > .75) { q = vB.xz / 1.7; t = mat3(uM) * vec3(1, 0, 0); s = mat3(uM) * vec3(0, 0, 1); } else if (a.z >= a.x) { q = vec2(vB.x, -vB.y) / (rub ? 2.2 : 1.7) + uEmblem; t = mat3(uM) * vec3(1, 0, 0); s = mat3(uM) * vec3(0, -1, 0); } else { q = vec2(vB.z, -vB.y) / 1.7; t = mat3(uM) * vec3(0, 0, 1); s = mat3(uM) * vec3(0, -1, 0); }
    vec3 c, w; if (fl) { c = texture(uFloorC, q).rgb; w = texture(uFloorN, q).rgb; } else if (rub) { c = texture(uWallC, q).rgb; w = texture(uWallN, q).rgb; } else { d = DET(1, 3.); vec4 e = DET(1, 17.); c = vec3(.66, .61, .54) * (.72 + .30 * d.b + .16 * e.b); w = vec3(.5 + (d.rg - .5) * .5 + (e.rg - .5) * .5, .86); }
    k.a = pow(c, vec3(2.2)) * (rub && !fl ? 1.35 : 1.); vec2 e = (w.rg * 2. - 1.) * 1.2; n = normalize(n * sqrt(max(1. - dot(e, e), .05)) + t * e.x + s * e.y); k.rough = fl ? w.b * .8 : .9; k.gloss = fl ? .95 : .3; b = vec2(0.);
    if (fl) { float r = length(vP.xz); k.ao = (.16 + .84 * smoothstep(1.1, 2.75, r)) * (.55 + .45 * smoothstep(6.05, 5.2, r)); k.a *= .8; }
    else { k.a *= mix(.62, 1., smoothstep(.0, 1.4, wp.y)); k.a = mix(k.a, k.a * vec3(.74, .82, .66), .5 * smoothstep(.45, .8, fbm(wp.xy * 1.7 + wp.z))); }
  }
  else if (m == 9) { k.a = uPal[7]; k.rough = .42; k.soft = 1.; k.gloss = .9; }
  else if (m == 10) { d = DET(1, 12.); k.a = mix(vec3(.17, .115, .065), vec3(.52, .44, .31), smoothstep(.25, .9, d.b * .6 + ao * .5)); k.rough = .5; b = (d.rg - .5) * .8; }
  else if (m == 11 || m == 26 || m == 28 || m == 29) { vec4 s = texture(uDetail, vec3(uv * vec2(34., 8.), 2.)); vec3 c = m == 11 ? uPal[7] : m == 26 ? vec3(.21, .145, .10) : m == 28 ? mix(vec3(.23, .155, .088), vec3(.46, .41, .33), smoothstep(.02, .07, vB.z) * step(-.62, vB.y)) : vec3(.085, .046, .026); k.a = c * (.45 + 1.05 * s.b) * (m == 11 ? .66 + 1.45 * vX.y : 1.); b = (s.rg - .5) * vec2(1.5, .5); k.sheen = .5; k.rough = .85; k.gloss = .25; k.soft = .2; }
  else if (m == 12) { // eyes: white, iris, pupil and the wet glint
    vec3 e = vX.y > .5 ? uLook[0] : uLook[1], g = normalize(vN); float c = dot(g, e), r = acos(clamp(c, -1., 1.)); vec3 ax = normalize(cross(vec3(0., 1., 0.), e)), ay = cross(e, ax); float an = atan(dot(g, ay), dot(g, ax)); vec3 white = vec3(.60, .545, .49) - vec3(.02, .16, .16) * smoothstep(.55, .95, r) * (.5 + .5 * vn(vec2(an * 9., r * 14.))); float iris = smoothstep(.485, .455, r), pupil = smoothstep(.205, .185, r), fib = vn(vec2(an * 16., r * 5.)) * .6 + vn(vec2(an * 41., r * 9.)) * .4; k.a = mix(white, uTint * (.35 + 1.5 * fib) * mix(1.7, .75, smoothstep(.2, .46, r)), iris); k.a = mix(k.a, vec3(.0035), pupil); k.a *= mix(1., .28, smoothstep(.40, .47, r) * smoothstep(.545, .485, r));
    // the top lid keeps the light off the ball
    k.a *= .82 * mix(.42, 1., smoothstep(.0058, .0008, vB.y - 1.4290)); k.rough = .075; k.gloss = 1.35; k.ao = ao * .8; }
  else if (m == 13) { d = DET(0, 30.); k.a = vec3(.58, .53, .45) * (.75 + .3 * d.b); b = (d.rg - .5) * .5 + (DET(1, 3.).rg - .5) * .6; k.sheen = .25; k.soft = .5; k.rough = .85; }
  else if (m == 14) { k.a = uPal[6] * (.8 + .4 * DET(1, 5.).b); k.rough = .75; k.sheen = .8; }
  else if (m == 15) { vec4 r = texture(uDetail, vec3(uv * 9., 4.)); k.a = vec3(.34, .345, .36) * (.25 + .95 * r.b); k.metal = .9; k.rough = .38; b = (r.rg - .5) * 1.7; k.gloss = 1.; k.ao *= .5 + .5 * r.b; }
  else if (m == 16) { vec4 s = texture(uDetail, vec3(uv.yx * vec2(9., 2.), 2.)); k.a = uPal[7] * (.5 + s.b); k.sheen = .6; }
  else if (m == 17) { k.a = vec3(.007); k.rough = .10; k.gloss = 1.; }
  else if (m == 18) { k.a = vec3(.085, .004, .010); k.rough = .06; k.gloss = 1.; }
  else if (m == 19) { d = DET(1, 7.); k.a = mix(vec3(.13, .055, .026), vec3(.052, .098, .062), smoothstep(.02, .09, vB.y + d.b * .06)) * (.7 + .5 * d.b); k.rough = .22; k.gloss = 1.; }
  else if (m == 20) { d = DET(1, 10.); k.a = vec3(.40, .39, .38); k.metal = .9; k.rough = .36 + .2 * d.b; k.gloss = 1.; b = (d.rg - .5) * .4; }
  else if (m == 21) { d = DET(1, 12.); k.a = mix(vec3(.13, .042, .012), vec3(.50, .26, .095), smoothstep(.25, .75, d.b * .7 + (1. - ao) * .5)); k.rough = .45; k.gloss = .8; b = (d.rg - .5) * .8; k.soft = .4; }
  else if (m == 22) { d = DET(1, 9.); k.a = mix(vec3(.34, .018, .014), vec3(.36, .27, .045), smoothstep(.45, .85, d.b)); k.rough = .28; k.gloss = 1.; k.soft = .4; }
  else if (m == 23) { d = DET(1, 5.); vec4 e = texture(uDetail, vec3(uv * vec2(20., 1.4), 2.)); k.a = vec3(.50, .51, .53) * (.75 + .3 * d.b); k.a = mix(k.a, vec3(.20, .11, .06), smoothstep(.72, .95, d.a) * .7); k.metal = 1.; k.rough = .24 + .22 * d.b; k.gloss = 1.; b = (e.rg - .5) * .16 + (d.rg - .5) * .3; k.a *= mix(.3, 1., smoothstep(.1, .6, ao)); }
  else if (m == 24) { d = DET(1, 5.); k.a = vec3(.52, .40, .23) * (.65 + .5 * d.b); if (vBN.y > .8 && abs(vB.x) < .115 && abs(vB.z) < .078) { float ln = fract(vB.z * 62.), w = step(.18, vn(vec2(vB.x * 95., floor(vB.z * 62.) * 7.))); k.a *= 1. - .72 * smoothstep(.34, .30, abs(ln - .5)) * w * step(vB.x, .112 - .05 * h21(vec2(floor(vB.z * 62.), 3.))); } k.rough = .8; k.soft = .5; }
  else if (m == 25) { vec2 q = vec2(vB.x / .56 + .5, .5 - (vB.y + .09) / .86); vec4 g = texture(uArms, (vec2(mod(uEmblem, 4.), floor(uEmblem / 4.)) + clamp(q, .01, .99)) * vec2(.25, .5)); d = DET(1, 6.); k.a = pow(g.rgb, vec3(2.2)) * (.65 + .4 * d.b); k.a = mix(k.a, vec3(.13, .078, .042), smoothstep(.70, .80, d.a + .10 * (1. - ao))); k.rough = .42; k.gloss = .9; b = (d.rg - .5) * .5; }
  else if (m == 27) { // a cock pheasant's colours, tail to beak
    float y = vB.y, bar = .5 + .5 * sin(y * 330. + 3. * sin(atan(vB.x, vB.z) * 9.)); vec3 c = mix(vec3(.30, .115, .030), vec3(.085, .030, .014), bar * .8); c = mix(c, vec3(.36, .25, .115) * (.4 + .8 * bar), smoothstep(-.23, -.20, y)); c = mix(c, vec3(.55, .53, .48), smoothstep(-.565, -.572, y)); c = mix(c, mix(vec3(.010, .075, .050), vec3(.03, .025, .11), .5 + .5 * dot(n, v)) * 1.4, smoothstep(-.588, -.594, y)); c = mix(c, vec3(.34, .012, .012), smoothstep(-.655, -.665, y) * step(.012, abs(vB.x - .026)) * step(-.70, y)); k.a = c * (.6 + .6 * DET(2, 9.).b); k.rough = .55; k.sheen = .5; k.gloss = .8; }
  else if (m == 32) { // the table top: long boards, worn smooth, with iron let into them
    float r = length(vP.xz); vec2 q = vP.xz; bool top = bn.y > .7 && vB.y > .9; float w = .235, id = floor(q.x / w), e = abs(fract(q.x / w) - .5) * w; if (!top) { q = vec2(atan(vP.x, vP.z) * 1.9, vP.y); id = 3.; e = .05; }
    vec4 g = texture(uDetail, vec3(vec2(q.x * 3.4 + id * .37, q.y * .33 + id * .61), 3.)); d = texture(uDetail, vec3(vP.xz * 1.9, 1.)); k.a = mix(vec3(.050, .023, .011), vec3(.105, .050, .022), g.b * .6 + d.b * .4) * (.60 + .75 * h21(vec2(id, 7.))) * (.75 + .5 * d.b); b = (g.rg - .5) * vec2(.26, .07); k.rough = .33 + .16 * g.a + .22 * smoothstep(.5, .85, d.b); k.gloss = 1.; T = vec3(1, 0, 0); B = vec3(0, 0, 1);
    float gap = smoothstep(.112, .1165, e); if (top) { k.a *= 1. - .85 * gap; k.gloss *= 1. - gap; }
    float band = min(abs(r - .60), abs(r - 1.46)); if (top && band < .021) { k.a = vec3(.42, .27, .10) * (.6 + .5 * d.b); k.metal = .9; k.rough = .36; b = (d.rg - .5) * .6; } if (top && band > .021 && band < .026) k.a *= .25;
    if (top) { float t = atan(vP.x, vP.z) * 26. / 6.2832, f = abs(fract(t) - .5); float mo = smoothstep(.030, .0, abs(abs(r - 1.565) - .040 * sin(3.1416 * fract(t))) - .003) ; k.a *= 1. - .6 * mo; k.ao *= smoothstep(.0, .05, r - .46) * .45 + .55; float ring = smoothstep(.0035, .001, abs(length(vP.xz - vec2(.93, .71)) - .047)) + smoothstep(.0035, .001, abs(length(vP.xz - vec2(-.62, 1.12)) - .044)); k.a = mix(k.a, vec3(.05, .012, .012), ring * .6); }
    k.ao *= ao; }
  else if (m == 36) { k.a = mix(vec3(.16, .002, .010), vec3(.52, .015, .035), ao); k.rough = .6; k.soft = .9; k.sheen = .7; }
  else if (m == 37) { k.a = vec3(.045, .095, .028) * (.7 + .6 * DET(1, 8.).b); k.rough = .5; k.soft = .7; }
  else if (m == 38) { k.a = mix(vec3(.075, .060, .028), vec3(.10, .035, .02), DET(1, 8.).b); k.rough = .6; }
  else if (m == 39) { k.a = vec3(.34, .075, .070) * (.7 + .5 * DET(1, 30.).b); k.rough = .28; k.soft = .8; }
  if (b.x != 0.) n = normalize(n + (T * b.x + B * b.y));
  vec3 c = shade(vP, n, v, k, vec3(0., 1., 0.));
  if (m == 9) c *= .34;
  if (m == 9 || m == 32) for (int i = 0; i < 5; i++) if (uFlame[i].w > 0.) { vec3 l = uFlame[i].xyz - vP; float e = dot(l, l); if (m == 9) { float r = length(l.xz); if (r < .055 && l.y > -.03) c += FIRE * vec3(1., .72, .45) * uPal[7] * uFlame[i].w * 1.5 * exp(-l.y * 13. - r * 6.); } else { l /= sqrt(e); vec3 h = normalize(l + v); c += FIRE * uFlame[i].w * .20 / (e + .05) * ggx(max(dot(n, h), 0.), max(dot(n, l), 0.), max(dot(n, v), .001), .055) * .035; } }
  if (uGlow > 0.) c += uGlow * FIRE * k.a * 1.4;
  if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.); // one bad sample would glow like a star
  o = vec4(c, 1.);
}`],
  // the same shapes, seen from a light
  cast: [`${SKINNED} flat out int vMat; out vec2 vX; uniform float uSlim; void main() { vec3 p, n; pose(p, n); p -= n * uSlim; vMat = int(aS.x); vX = aX; gl_Position = uVP * vec4(p, 1.); }`, 'precision highp float; void main() {}'],

  // stained glass, lit from outside; where it has gone, the night
  glass: [`uniform mat4 uVP, uM; uniform vec4 uWinBox; uniform vec2 uOff; out vec3 vP, vL; out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; vU = q * vec2(.5, -.5) + .5; vL = vec3(q.x * uWinBox.x, uWinBox.z + q.y * uWinBox.y, uOff.x); vec4 p = uM * vec4(vL, 1.); vP = p.xyz; gl_Position = uVP * p; }`, `${COMMON}
in vec3 vP, vL; in vec2 vU; out vec4 o; uniform int uI; uniform vec4 uState; // light behind, warmth, flash, whether to draw the sky
uniform mat4 uM;
vec3 outside(vec3 d) { float e = clamp(d.y * 1.6, 0., 1.); vec3 c = mix(vec3(.030, .040, .070), vec3(.006, .009, .024), pow(e, .6)); vec2 q = d.xz / max(d.y + .28, .1) * 1.6; float cl = smoothstep(.40, .82, fbm(q + uTime * .012)); c = mix(c, vec3(.045, .055, .080), cl); if (uI == uMoonWin) { float m = max(dot(d, uMoonD), 0.); c += vec3(.55, .72, 1.) * (.10 * pow(m, 40.) + .30 * pow(m, 600.)) + vec3(1.6, 1.8, 2.1) * smoothstep(.99955, .99972, m) * (1. - .55 * fbm(d.xy * 260.)); } vec2 s = floor(q * 90.); float st = h21(s); c += step(.985, st) * (1. - cl) * .22 * smoothstep(.45, .0, length(fract(q * 90.) - .5)); return c; }
void main() {
  vec3 v = normalize(uEye - vP); vec4 t = texture(uGlass, vec3(vU, uI)); vec3 c = outside(-v);
  if (t.a > .02) {
    vec3 g = pow(t.rgb, vec3(1.75)) * 1.45; vec2 w = vec2(fbm(vU * vec2(24., 48.)), fbm(vU * vec2(24., 48.) + 9.)) - .5; float m = uI == uMoonWin ? pow(max(dot(normalize(-v + vec3(w * .35, 0.)), uMoonD), 0.), 14.) : 0.;
    vec3 L = uSky * uState.x * (1. + .8 * w.x + .30 * (vU.y < .5 ? .5 - vU.y : 0.)) + uMoonC * m * .10 * step(.01, uState.x) + vec3(1., .80, .56) * uState.y * (.62 + .45 * w.y + .75 * smoothstep(.95, .05, vU.y)) + vec3(1., .85, .6) * uState.z;
    vec3 lit = g * L; for (int i = 0; i < ${TORCHES}; i++) { vec3 l = uTorch[i].xyz - vP; lit += g * FIRE * uTorch[i].w * .010 / (dot(l, l) + .1); } lit += g * FIRE * uCan.w * .0022;
    c = mix(c, lit, smoothstep(.35, .65, t.a)); }
  o = vec4(c, 1.);
}`],
  lead: ['', `${COMMON}${SHADE}
in vec3 vP, vL; in vec2 vU; out vec4 o; uniform int uI; uniform mat4 uM; uniform vec4 uState;
void main() { vec3 m = texture(uLead, vec3(vU, uI)).rgb; if (m.b < .30) discard; float a = textureLod(uGlass, vec3(vU, uI), 3.).a; if (a < .30 + .25 * vn(vU * vec2(30., 60.))) discard;
  vec2 k = m.rg * 2. - 1.; vec3 n = normalize(mat3(uM) * vec3(k.x * 1.4, k.y * 1.4, 1.)), v = normalize(uEye - vP); Look l = Look(vec3(.080, .082, .090), .42, .5, 0., 0., .7, .8, vec3(0.), 0.); vec3 c = shade(vP, n, v, l, vec3(0.)); o = vec4(c * smoothstep(.3, .5, m.b), 1.); }`],
  // pieces of glass in the air and on the floor
  shard: [`layout(location=0) in vec3 aP; layout(location=1) in vec4 aU; uniform mat4 uVP; uniform highp sampler2D uBody; out vec3 vP, vN; out vec3 vU;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() { int i = int(aU.w + .5) * 2; ivec2 a = ivec2(i % 256, i / 256); vec4 p = texelFetch(uBody, a, 0), q = texelFetch(uBody, a + ivec2(1, 0), 0); vP = turn(q, aP) + p.xyz; vN = turn(q, vec3(0., 0., 1.)); vU = aU.xyz; gl_Position = p.w > .5 ? uVP * vec4(vP, 1.) : vec4(0., 0., 2., 1.); }`, `${COMMON}
in vec3 vP, vN, vU; out vec4 o; void main() { vec3 g = pow(texture(uGlass, vec3(vU.xy, vU.z)).rgb, vec3(1.5)) * 1.5, v = normalize(uEye - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n; vec3 c = moonAt(vP, .02) * uMoonC, L = c * (.10 + .5 * pow(max(dot(-v, uMoonD), 0.), 6.)) + (uAmbU + uAmbD) * 2., s = vec3(0.); vec3 h = normalize(uMoonD + v); s += c * .9 * pow(max(dot(n, h), 0.), 160.) * 3.; vec3 l = uCan.xyz - vP; float d = dot(l, l); l /= sqrt(d); vec3 f = FIRE * uCan.w / (d + .1); L += f * .5; s += f * pow(max(dot(n, normalize(l + v)), 0.), 220.) * 4.; for (int i = 0; i < ${TORCHES}; i++) { vec3 q = uTorch[i].xyz - vP; float e = dot(q, q); q /= sqrt(e); vec3 t = FIRE * uTorch[i].w / (e + .1); L += t * .45; s += t * pow(max(dot(n, normalize(q + v)), 0.), 220.) * 4.; } float fr = pow(1. - clamp(dot(n, v), 0., 1.), 4.); L += uSky * 2.2 + uMoonC * .10; o = vec4(g * L * 2.6 + s + fr * .10, .80 + .20 * fr); }`],

  flame: [`uniform mat4 uVP; uniform vec4 uAt; uniform vec3 uCX; out vec2 vQ;
void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2); vQ = vec2(q.x * 2. - 1., q.y * 1.35 - .12); vec3 p = uAt.xyz + uCX * vQ.x * uAt.w * 1.6 + vec3(0, vQ.y * uAt.w * 2.35, 0); gl_Position = uVP * vec4(p, 1.); }`, `${COMMON}
in vec2 vQ; out vec4 o; uniform vec4 uF; uniform float uBig; // lean, life, flicker, time
void main() {
  float H = max(uF.y, .05) * uF.z / (1. + abs(uF.x) * .55), y = vQ.y / H, lean = uF.x * (y * y * .55 + y * .25) * .62, x = vQ.x * 1.6 - lean; if (y < -.1 || y > 1.05) discard;
  if (uBig > .5) { // a torch burns ragged
    float t = uF.w * 2.4, a = fbm(vec2(x * 2.2, y * 1.7 - t)), b = fbm(vec2(x * 4.5, y * 3.4 - t * 1.7) + 7.); x += (a - .47) * .85 * y; float w = .52 * pow(clamp(y + .1, 0., 1.), .5) * pow(clamp(1.02 - y, 0., 1.), .75) * 1.7 * (.55 + .9 * b), d = abs(x) / max(w, .001), k = smoothstep(1.05, .2, d) * smoothstep(-.1, .1, y) * (1. - smoothstep(.55, 1.02, y + (b - .5) * .5)); vec3 c = mix(vec3(1., .20, .025), vec3(1., .66, .24), k * (1.15 - y * .7)) * k * k * 9.; o = vec4(c * uF.y, 0.); return; }
  x += (vn(vec2(y * 3. - uF.w * 7., uF.w)) - .5) * .07 * y; float w = .40 * pow(clamp(y + .07, 0., 1.), .46) * pow(clamp(1.03 - y, 0., 1.), .82) * 1.75 * mix(.72, 1., uF.y), d = abs(x) / max(w, .001), body = smoothstep(1.02, .35, d), bright = smoothstep(.10, .42, y) * (1. - .55 * smoothstep(.72, 1.05, y)), dark = 1. - .72 * exp(-pow(x / .10, 2.) - pow((y - .13) / .13, 2.));
  vec3 c = mix(vec3(1., .36, .06), vec3(1., .74, .36), smoothstep(1., .15, d)) * body * bright * dark * 15.; c += vec3(.05, .16, .75) * smoothstep(1.15, .75, d) * smoothstep(.30, .02, y) * smoothstep(-.1, .02, y) * .9; o = vec4(c * uF.y, 0.);
}`],
  // a sheet of cold mist: hardly there where you look straight through it, bright where it folds, and lit by whatever it drifts past
  wind: [`${COMMON}
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec3 aS; uniform mat4 uVP; out vec3 vP, vN, vL; out vec4 vB;
void main() {
  vP = aP; vN = aN.xyz; vB = vec4(aS.xy, aN.w, aS.z); vec3 v = normalize(uEye - aP), L = vec3(.085, .115, .185) + uSky * 1.2;
  for (int i = 0; i < 5; i++) { vec3 w = vec3(uWinA[i].x * uWinBox.w, uWinBox.z, -uWinA[i].y * uWinBox.w) - aP; L += uWinC[i] * .5 / (dot(w, w) + .8); }
  for (int i = 0; i < ${TORCHES}; i++) { vec3 l = uTorch[i].xyz - aP; float e = dot(l, l); L += FIRE * uTorch[i].w * (.055 + .10 * pow(max(dot(-v, l / sqrt(e)), 0.), 4.)) / (e + .22); } // mist throws light on ahead more than it throws it back
  vec3 l = uCan.xyz - aP; L += FIRE * uCan.w * .035 / (dot(l, l) + .2); vL = L; gl_Position = uVP * vec4(aP, 1.);
}`, `${COMMON}
in vec3 vP, vN, vL; in vec4 vB; out vec4 o;
void main() {
  if (vB.z < .002) discard; float nv = abs(dot(normalize(vN), normalize(uEye - vP)));
  // combed out fine along the way it blew, coarser and softer as it spreads; torn at the sides
  float old = vB.w, fine = vn(vec2(vB.x * 30., vB.y * .8)), broad = vn(vec2(vB.x * 9. + 3., vB.y * 1.5)), cloud = fbm(vec2(vB.x * 4.5, vB.y * 2.4) + 9.);
  float m = vB.z * (.25 + 1.2 * broad * broad + .7 * (1. - old) * fine * fine * fine) * smoothstep(.12, .64, cloud), a = 1. - exp(-m * .21 / sqrt(nv * nv + mix(.012, .07, old)));
  o = vec4(vL * a * 1.65, a * .28);
}`],
  // smoke, breath and dust: soft round puffs
  puff: [`layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; uniform mat4 uVP; uniform vec3 uCX, uCY; out vec2 vQ; out vec4 vB; out vec3 vP;
void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; vQ = q; vB = aB; float t = aB.y, c = cos(t), s = sin(t); vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * aA.w; vP = aA.xyz + uCX * r.x + uCY * r.y; gl_Position = uVP * vec4(vP, 1.); }`, `${COMMON}
in vec2 vQ; in vec4 vB; in vec3 vP; out vec4 o; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; if (vB.z > .5) { float a = exp(-r * 4.) * vB.x; vec3 L = moonAt(vP, .01) * uMoonC * .6 + uSky * 1.1; for (int i = 0; i < 5; i++) if (uRay[i].w > .01) L += rayAt(i, vP, .01) * .8; vec3 l = uCan.xyz - vP; L += FIRE * uCan.w * .20 / (dot(l, l) + .15); o = vec4(L * a, 0.); return; }
  float d = fbm(vQ * 1.6 + vB.y * 9. + vB.w) * exp(-r * 2.4) * (1. - r), a = clamp(d * vB.x * 2., 0., .8); vec3 l = uCan.xyz - vP; vec3 L = uAmbU * 3. + moonAt(vP, .02) * uMoonC * .35 + FIRE * uCan.w * .10 / (dot(l, l) + .12); o = vec4(L * vec3(1.5, 1.5, 1.6) * a, a * .55); }`],

  air: [`out vec3 vD; out vec2 vU; uniform vec3 uCX, uCY, uCZ; uniform vec2 uTan, uShift; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; vD = -uCZ + uCX * (q.x + uShift.x) * uTan.x + uCY * (q.y + uShift.y) * uTan.y; gl_Position = vec4(q, 0., 1.); }`, `${COMMON}
in vec3 vD; in vec2 vU; out vec4 o; uniform highp sampler2D uDepth;
void span(float a, float b, inout float lo, inout float hi) { if (abs(b) < 1e-5) { if (abs(a) > 1.) hi = -1.; return; } float p = (-1. - a) / b, q = (1. - a) / b; lo = max(lo, min(p, q)); hi = min(hi, max(p, q)); }
uniform float uDust; uniform vec2 uRange, uTan;
float deep(vec2 u) { return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - (textureLod(uDepth, u, 0.).r * 2. - 1.) * (uRange.y - uRange.x)); }
// The soft dark where things meet: how much of what lies close around stands nearer to the eye than this spot's own surface would.
float nook(vec2 u, float z) {
  vec2 px = 1. / vec2(textureSize(uDepth, 0)), g = vec2(deep(u + vec2(px.x * 2., 0.)) - deep(u - vec2(px.x * 2., 0.)), deep(u + vec2(0., px.y * 2.)) - deep(u - vec2(0., px.y * 2.))) / (4. * px); g = clamp(g, -z * 9., z * 9.);
  float R = clamp(.11 / (z * uTan.y * 2.), .006, .09), s = 0., ph = ign(gl_FragCoord.xy + 11.) * 6.283; for (int i = 0; i < 8; i++) { float k = sqrt((float(i) + .5) / 8.), t = ph + float(i) * 2.39996; vec2 o = vec2(cos(t) * uTan.y / uTan.x, sin(t)) * R * k; float h = z + dot(g, o) - deep(u + o); s += smoothstep(.006, .045, h) * (1. - smoothstep(.10, .24, h)); }
  return 1. - .62 * s / 8.;
}
void main() {
  float z = textureLod(uDepth, vU, 0.).r * 2. - 1., lin = 2. * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)), L = length(vD); vec3 d = vD / L; float end = min(lin * L, 13.); vec3 s = vec3(0.);
  if (uMoonWin >= 0) { float m = dot(d, uMoonD), g = .60, ph = (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5) * .22 + .12, dt = end / 14., j = ign(gl_FragCoord.xy); for (int i = 0; i < 14; i++) { vec3 p = uEye + d * (float(i) + j) * dt; vec3 c = moonAt(p, .015); s += c * (.7 + .6 * vn(p.xz * 1.3 + p.y + uTime * .07)); } s *= dt * uMoonC * ph * uDust * .42; }
  // the shafts from windows that held: where the line of sight goes in and out of each, then a few looks between, each asking the shadow map whether a chair or a head stands in the way
  for (int i = 0; i < 5; i++) if (uRay[i].w > .01) {
    vec3 D = uRay[i].xyz, n = vec3(-uWinA[i].x, 0., uWinA[i].y), x = vec3(uWinA[i].y, 0., uWinA[i].x); float k = dot(D, n), t0 = (-(uWinBox.w + .19) - dot(uEye, n)) / k, t1 = -dot(d, n) / k, lo = 0., hi = end;
    span((dot(uEye, x) + dot(D, x) * t0) / uWinBox.x, (dot(d, x) + dot(D, x) * t1) / uWinBox.x, lo, hi); span((uEye.y + D.y * t0 - uWinBox.z) / uWinBox.y, (d.y + D.y * t1) / uWinBox.y, lo, hi); if (t1 > 0.) lo = max(lo, -t0 / t1); else hi = min(hi, -t0 / min(t1, -1e-5));
    if (hi > lo) { float dt = (hi - lo) / 9., j = ign(gl_FragCoord.xy + float(i) * 3.), m = dot(d, D), ph = .55 / pow(1.36 - 1.2 * m, 1.5) * .34 + .30; vec3 c = vec3(0.);
      for (int q = 0; q < 9; q++) { float at = lo + (float(q) + j) * dt; vec3 p = uEye + d * at; vec4 h = uSunM * vec4(p, 1.); float open = any(greaterThan(abs(h.xyz), vec3(.99))) ? 1. : texture(uSunCast, h.xyz * .5 + .5), far = max(0., t0 + t1 * at), w = clear(p) * exp(-.20 * far) * mix(.25, 1., smoothstep(.1, 1.7, far)) * mix(.30, 1., smoothstep(.7, 2.7, p.y)); // thin by the glass, so its colours stay deep
         if (open * w > .001) c += rayAt(i, p, .012) * open * w * (.45 + 1.1 * vn(vec2(p.x + p.z, p.y * .7) * 1.9 + vec2(uTime * .05, uTime * -.03))); }
      c = mix(vec3(dot(c, vec3(.33))), c, .82) * dt * ph * uDust * 5.6; s += c / (1. + dot(c, vec3(.33)) * 5.); }
    // and a little haze lit up in the bay itself: anyone nearer than the window stands dark against it
    vec3 q = vec3(uWinA[i].x, 0., -uWinA[i].y) * (uWinBox.w - .35) + vec3(0., uWinBox.z + .1, 0.) - uEye; float b = dot(q, d), h = length((q - d * b) * vec3(1.15, .60, 1.15)), far = smoothstep(b - .9, b + .5, end); if (b > 0.) { vec3 g = pow(textureLod(uGlass, vec3(.5 + .22 * clamp(dot(d * b - q, x), -1., 1.), .5 - .16 * clamp(d.y * b - q.y, -2., 2.), i), 7.).rgb, vec3(1.25)); g = mix(vec3(dot(g, vec3(.33))), g, .9) * vec3(1.1, 1., .86); s += g * uRay[i].w * far * uDust * (1.1 * exp(-h * h * 1.1) + .35 * exp(-h * h * .28)); } }
  #define GLOW(P, W) { vec3 q = P - uEye; float b = dot(q, d), h = sqrt(max(dot(q, q) - b * b, 1e-4)); s += FIRE * (W) * uDust * .115 * (atan((end - b) / h) + atan(b / h)) / (h + .10); }
  GLOW(uCan.xyz, uCan.w * .30) for (int i = 0; i < ${TORCHES}; i++) GLOW(uTorch[i].xyz, uTorch[i].w * .55)
  if (uLan.w > 0.) { vec3 q = uLan.xyz - uEye; float b = dot(q, d), h = sqrt(max(dot(q, q) - b * b, 1e-4)); s += uLanC * uLan.w * uDust * .30 * (atan((end - b) / h) + atan(b / h)) / (h + .03); }
  o = vec4(s, nook(vU, lin));
}`],
  down: [FULL, `precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform int uFirst;
void main() { vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; vec3 s = min(texture(uA, vU + d * uPx).rgb, vec3(40.)); float k = uFirst == 1 ? 1. / (1. + max(s.r, max(s.g, s.b))) : 1.; c += s * k; w += k; } o = vec4(c / w, 1.); }`],
  up: [FULL, `precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uK;
void main() { vec3 c = texture(uA, vU).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; c += texture(uA, vU + d * uPx).rgb; vec2 e = i < 2 ? vec2(i * 2 - 1, 0) : vec2(0, i * 2 - 5); c += texture(uA, vU + e * uPx * 1.4).rgb * 2.; } o = vec4(c / 16. * uK, 1.); }`],
  final: [FULL, `precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA, uB, uC; uniform highp sampler2D uDepth; uniform vec2 uPx, uRange; uniform float uExp, uTime, uBloom, uSat; uniform vec3 uTintA, uRed;
float deep(vec2 u) { return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - (textureLod(uDepth, u, 0.).r * 2. - 1.) * (uRange.y - uRange.x)); }
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 air = vec4(0.); float all = 0., z = deep(vU); vec2 mid = (floor(vU / uPx) + .5) * uPx; for (int i = 0; i < 9; i++) { vec2 u = mid + vec2(i % 3 - 1, i / 3 - 1) * uPx, q = (u - vU) / uPx; float w = (exp(-abs(deep(u) - z) / (z * .035)) + 1e-4) * exp(-.6 * dot(q, q)); air += textureLod(uC, u, 0.) * w; all += w; } air /= all;
  vec3 c = texture(uA, vU).rgb; c = c * mix(air.a, 1., smoothstep(.6, 2., max(c.r, c.g))) + air.rgb; c = mix(c, texture(uB, vU).rgb, uBloom); c *= uExp * uTintA; vec2 q = vU - .5; c *= 1. - .60 * smoothstep(.12, .62, dot(q, q) * 1.25); c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * uRed, uSat);
  c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); c = clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
  c = pow(c, vec3(.4545)); c += (h1(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .014; o = vec4(c, 1.);
}`],
};
PROGRAMS.lead[0] = PROGRAMS.glass[0];

// ---------------------------------------------------------------- textures made here
// Grain for cloth, skin, hair, wood and mail: slope in rg, height in b, blotches in a.
function details(n = 256) {
  const layers = [], rnd = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const vn = (x, y, fx, fy, s) => { x = (x / n) * fx; y = (y / n) * fy; const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const r = (p, q) => rnd(((i + p) % fx + fx) % fx, ((j + q) % fy + fy) % fy, s); return (r(0, 0) * (1 - a) + r(1, 0) * a) * (1 - b) + (r(0, 1) * (1 - a) + r(1, 1) * a) * b; };
  const fbm = (x, y, fx, fy, s, o = 5) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += a * vn(x, y, fx, fy, s + i); t += a; a *= 0.55; fx *= 2; fy *= 2; } return v / t; };
  const make = (h, amt, blot = () => 0.5) => {
    const H = new Float32Array(n * n), d = new Uint8Array(n * n * 4); let lo = 9, hi = -9;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = h(x, y); H[y * n + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, sx = H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)], sy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]; d[i * 4] = 128 - Math.max(-1, Math.min(1, sx * amt)) * 127; d[i * 4 + 1] = 128 - Math.max(-1, Math.min(1, sy * amt)) * 127; d[i * 4 + 2] = ((H[i] - lo) / (hi - lo)) * 255; d[i * 4 + 3] = blot(x, y) * 255; }
    layers.push(d);
  };
  make((x, y) => { const p = 16, u = (x % p) / p, v = (y % p) / p, over = (Math.floor(x / p) + Math.floor(y / p)) % 2, a = Math.sin(u * Math.PI), b = Math.sin(v * Math.PI); return (over ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a)) + 0.35 * fbm(x, y, 16, 16, 3, 3); }, 2.2);
  make((x, y) => fbm(x, y, 5, 5, 11), 5, (x, y) => fbm(x, y, 3, 3, 40, 4));
  make((x, y) => 0.7 * vn(x, y, 64, 3, 21) + 0.5 * vn(x, y, 24, 2, 25) + 0.3 * vn(x, y, 128, 6, 29), 2.2);
  make((x, y) => { const w = fbm(x, y, 3, 2, 50, 3), g = Math.sin(((x / n) * 9 + w * 2.6) * 6.2832) * 0.5 + 0.5; return 0.45 * g + 0.5 * vn(x, y, 96, 4, 53) + 0.35 * fbm(x, y, 6, 2, 57); }, 1.7, (x, y) => fbm(x, y, 4, 2, 60, 4));
  make((x, y) => { const p = 32, r = (cx, cy) => { let dx = Math.abs(x - cx) % n, dy = Math.abs(y - cy) % n; dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); return Math.max(0, 1 - Math.abs(Math.hypot(dx, dy) - 13) / 4.2); }; let v = 0; const i = Math.floor(x / p), j = Math.floor(y / p); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { v = Math.max(v, r((i + a) * p, (j + b) * p) * (0.75 + 0.25 * Math.sin((x - (i + a) * p) * 0.12)), r((i + a) * p + 16, (j + b) * p + 16) * (0.75 - 0.25 * Math.sin((x - (i + a) * p - 16) * 0.12))); } return v; }, 1.3);
  return { n, layers };
}
// Coats of arms for shields and banners. All invented for this hall.
function arms() {
  const c = document.createElement('canvas'), S = 256, H = 512; c.width = S * 4; c.height = H * 2; const g = c.getContext('2d');
  const cell = (i, f) => { g.save(); g.translate((i % 4) * S, Math.floor(i / 4) * H); g.beginPath(); g.rect(0, 0, S, H); g.clip(); f(); g.restore(); };
  const rose = (x, y, r, a, b = '#d9a441') => { for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) { const t = (i / 5) * 6.2832 - 1.5708 + k * 0.628, q = r * (k ? 0.5 : 1); g.fillStyle = k ? b : a; g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(x + Math.cos(t) * q * 0.56, y + Math.sin(t) * q * 0.56, q * 0.44, 0, 7); g.fill(); g.stroke(); } g.fillStyle = '#6d4513'; g.beginPath(); g.arc(x, y, r * 0.2, 0, 7); g.fill(); };
  const candle = (x, y, h) => { g.fillStyle = '#e8d9b0'; g.fillRect(x - h * 0.09, y - h * 0.35, h * 0.18, h * 0.75); g.fillStyle = '#e9a52c'; g.beginPath(); g.moveTo(x, y - h * 0.85); g.quadraticCurveTo(x + h * 0.19, y - h * 0.5, x, y - h * 0.37); g.quadraticCurveTo(x - h * 0.19, y - h * 0.5, x, y - h * 0.85); g.fill(); };
  const moth = (x, y, s, a, b) => { for (const m of [-1, 1]) { g.save(); g.translate(x, y); g.scale(m * s, s); g.fillStyle = a; g.beginPath(); g.moveTo(0, -12); g.bezierCurveTo(30, -66, 86, -58, 92, -26); g.bezierCurveTo(92, 4, 40, 12, 0, 10); g.fill(); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(44, 10, 66, 30, 50, 58); g.bezierCurveTo(30, 74, 8, 44, 0, 22); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(56, -28, 12, 0, 7); g.fill(); g.beginPath(); g.arc(34, 40, 8, 0, 7); g.fill(); g.restore(); } g.fillStyle = b; g.beginPath(); g.ellipse(x, y + 8 * s, 8 * s, 32 * s, 0, 0, 7); g.fill(); };
  const chev = (y, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(-20, y + 110); g.lineTo(S / 2, y); g.lineTo(S + 20, y + 110); g.stroke(); };
  // four shields: painted in the lower two thirds of what the wood covers
  cell(0, () => { g.fillStyle = '#5d1119'; g.fillRect(0, 0, S, H); g.fillStyle = '#c08d32'; g.fillRect(0, 150, S, 74); rose(S / 2, 187, 54, '#e6dcc4'); rose(64, 82, 27, '#d8b255', '#5d1119'); rose(192, 82, 27, '#d8b255', '#5d1119'); rose(S / 2, 330, 36, '#d8b255', '#5d1119'); });
  cell(1, () => { g.fillStyle = '#17304a'; g.fillRect(0, 0, S, H); g.fillStyle = '#d4cdb9'; g.fillRect(S / 2, 0, S / 2, H); candle(S / 4 + 4, 210, 130); g.fillStyle = '#17304a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(S * 0.75, 70 + i * 62, 17, 0, 7); g.fill(); } });
  cell(2, () => { g.fillStyle = '#1f3a26'; g.fillRect(0, 0, S, H); chev(190, 46, '#d6b45b'); moth(S / 2, 112, 0.92, '#e6dcc4', '#1f3a26'); moth(S / 2, 350, 0.6, '#e6dcc4', '#1f3a26'); });
  cell(3, () => { g.fillStyle = '#cdbf9c'; g.fillRect(0, 0, S, H); g.fillStyle = '#201a1c'; for (let i = -6; i < 9; i += 2) { g.beginPath(); g.moveTo(i * 46, 0); g.lineTo(i * 46 + 46, 0); g.lineTo(i * 46 + 46 + 260, H); g.lineTo(i * 46 + 260, H); g.fill(); } g.fillStyle = '#7a1720'; g.beginPath(); g.arc(S / 2, 196, 66, 0, 7); g.fill(); g.fillStyle = '#d6b45b'; for (let i = 0; i < 5; i++) { const t = i * 1.2566 - 1.5708; g.beginPath(); g.moveTo(S / 2 + Math.cos(t) * 54, 196 + Math.sin(t) * 54); g.lineTo(S / 2 + Math.cos(t + 0.35) * 20, 196 + Math.sin(t + 0.35) * 20); g.lineTo(S / 2 + Math.cos(t - 0.35) * 20, 196 + Math.sin(t - 0.35) * 20); g.fill(); } });
  // four banners, with a fringe and a swallow tail
  const banner = (i, a, b, f) => cell(i, () => { g.beginPath(); g.moveTo(6, 0); g.lineTo(S - 6, 0); g.lineTo(S - 6, H - 8); g.lineTo(S / 2, H - 92); g.lineTo(6, H - 8); g.closePath(); g.clip(); g.fillStyle = a; g.fillRect(0, 0, S, H); g.strokeStyle = b; g.lineWidth = 16; g.beginPath(); g.moveTo(22, 0); g.lineTo(22, H - 44); g.lineTo(S / 2, H - 118); g.lineTo(S - 22, H - 44); g.lineTo(S - 22, 0); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(38, 0); g.lineTo(38, H - 72); g.lineTo(S / 2, H - 138); g.lineTo(S - 38, H - 72); g.lineTo(S - 38, 0); g.stroke(); f(); });
  banner(4, '#4d0f17', '#c08d32', () => { rose(S / 2, 150, 60, '#e3d6b8'); g.strokeStyle = '#c08d32'; g.lineWidth = 7; g.beginPath(); g.moveTo(S / 2, 212); g.bezierCurveTo(S / 2 - 40, 260, S / 2 + 40, 300, S / 2, 352); g.stroke(); for (const [x, y, r] of [[104, 262, -0.7], [154, 306, 0.7]]) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#c08d32'; g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill(); g.restore(); } });
  banner(5, '#142a42', '#b9bcc4', () => { candle(S / 2, 176, 170); g.fillStyle = '#b9bcc4'; for (let i = 0; i < 5; i++) { const t = 3.5 + i * 0.57; g.beginPath(); g.arc(S / 2 + Math.cos(t) * 82, 160 + Math.sin(t) * 104, 8, 0, 7); g.fill(); } g.fillRect(74, 272, 108, 12); });
  banner(6, '#1c3323', '#c9a75a', () => { moth(S / 2, 150, 0.98, '#dccfae', '#1c3323'); moth(S / 2, 296, 0.5, '#c9a75a', '#1c3323'); });
  banner(7, '#2a1a35', '#c08d32', () => { g.strokeStyle = '#d9c48d'; g.lineWidth = 9; g.beginPath(); g.moveTo(70, 330); g.lineTo(70, 170); g.quadraticCurveTo(76, 96, S / 2, 58); g.quadraticCurveTo(180, 96, 186, 170); g.lineTo(186, 330); g.closePath(); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(S / 2, 58); g.lineTo(S / 2, 330); g.moveTo(70, 210); g.lineTo(186, 210); g.moveTo(70, 270); g.lineTo(186, 270); g.stroke(); rose(S / 2, 150, 27, '#b8434a'); });
  return c;
}

// The same surfaces again, for the few that can have gaps in them: a wall round a window, a fringed banner, someone fading in. Kept apart because a
// chip can only skip what is hidden behind something if it knows beforehand that the thing in front has no holes.
PROGRAMS.holed = [PROGRAMS.solid[0], `#define HOLED\n${PROGRAMS.solid[1]}`];
const HOLED = new Set(['bayWindow', 'banner']), DOT = 1.6; // how many dots a lighter sculpture may stray before it would show

// ---------------------------------------------------------------- the renderer
export class Gfx {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false }));
    if (!gl) throw new Error('no WebGL2');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no HDR targets');
    gl.getExtension('OES_texture_float_linear'); this.para = gl.getExtension('KHR_parallel_shader_compile');
    this.canvas = canvas; this.progs = {}; this.meshes = {}; this.scale = 1; this.dot = DOT; this.empty = gl.createVertexArray(); this.rows = 12;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost?.(); });
  }
  async build() {
    const gl = this.gl;
    for (const [name, [v, f]] of Object.entries(PROGRAMS)) {
      const p = gl.createProgram(), make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\n${/precision highp float/.test(src) ? '' : 'precision highp float;\n'}${src}`); gl.compileShader(s); gl.attachShader(p, s); return s; };
      const shaders = [make(gl.VERTEX_SHADER, v), make(gl.FRAGMENT_SHADER, f)]; gl.linkProgram(p); this.progs[name] = { p, u: {}, shaders };
    }
    gl.flush();
    for (const [name, g] of Object.entries(this.progs)) {
      while (this.para && !gl.getProgramParameter(g.p, this.para.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16));
      if (!gl.getProgramParameter(g.p, gl.LINK_STATUS)) throw new Error(`${name}: ${g.shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')} ${gl.getProgramInfoLog(g.p)}`);
      const n = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const { name: k } = gl.getActiveUniform(g.p, i); g.u[k.replace('[0]', '')] = gl.getUniformLocation(g.p, k); }
    }
    this.bones = new Float32Array(WIDE * this.rows * 4);
    this.boneTex = this.data(WIDE, this.rows); this.bodyTex = this.data(256, 8);
    this.cast = this.shadow(CAST * 2); this.moonCast = this.shadow(1024); this.sunCast = this.shadow(SUN);
    const { n, layers } = details(), t = (this.detail = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, n, n, layers.length); layers.forEach((d, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d)); this.finish(gl.TEXTURE_2D_ARRAY, true);
    this.arms = this.image(arms(), false);
    this.sheet();
  }
  data(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }
  finish(k, repeat) { const gl = this.gl; gl.generateMipmap(k); gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(k, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(k, w, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(k, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  image(src, repeat) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); this.finish(gl.TEXTURE_2D, repeat); return t; }
  shadow(size) { const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { t, f, size }; }
  // glass comes as pictures on canvases, so pieces can be knocked out of it later
  glass(panes, leads) {
    const gl = this.gl, put = (list) => { const t = gl.createTexture(), { width: w, height: h } = list[0]; gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, w, h, list.length); list.forEach((c, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, c)); this.finish(gl.TEXTURE_2D_ARRAY, false); return t; };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); this.panes = put(panes); this.leads = put(leads);
  }
  reglass(i, canvas) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.panes); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, canvas.width, canvas.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  // light: the small copies of the sculptures, which are plenty for casting shadows
  // far: shorter lists of triangles over the same corners, for sculptures that stand further off (art/hall/lod.mjs)
  load(buffer, meta, light = false, far = null) {
    const gl = this.gl, bytes = meta.verts * 16, whole = buffer.byteLength - bytes, vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, 0, bytes), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, whole + (far?.buffer.byteLength ?? 0), gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, new Uint8Array(buffer, bytes)); if (far) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, whole, new Uint8Array(far.buffer));
    this.shades ??= {}; for (const [k, m] of Object.entries(meta.meshes)) (light ? this.shades : this.meshes)[k] = { ...this.wire(vb, ib, m.v * 16), lo: m.lo, size: m.size, count: m.count, at: m.i * 2, slim: light ? 0.007 : 0, mid: m.lo.map((l, i) => l + m.size[i] / 2), r: Math.hypot(...m.size) / 2, lighter: far?.meshes[k]?.filter(Boolean).map(([count, i, stray]) => ({ count, at: whole + i * 2, stray })) };
  }
  wire(vb, ib, at) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 16, at); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 16, at + 6); gl.vertexAttribPointer(2, 2, gl.SHORT, true, 16, at + 8); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 16, at + 12); gl.bindVertexArray(null); return { vao }; }
  // simple shapes built here: hanging cloth, and the card people look at
  sheet() {
    const make = (name, w, h, nx, ny, m, y1) => { const n = (nx + 1) * (ny + 1), b = new ArrayBuffer(n * 16), v = new DataView(b), ix = []; let i = 0; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++, i++) { v.setUint16(i * 16, (x / nx) * 65535, true); v.setUint16(i * 16 + 2, (y / ny) * 65535, true); v.setUint16(i * 16 + 4, 0, true); v.setUint8(i * 16 + 6, 255); v.setInt16(i * 16 + 8, 0, true); v.setInt16(i * 16 + 10, 0, true); v.setUint8(i * 16 + 12, m); v.setUint8(i * 16 + 15, 255); if (x < nx && y < ny) { const a = i, c = i + nx + 1; ix.push(a, a + 1, c + 1, a, c + 1, c); } } const gl = this.gl, vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); this.meshes[name] = { ...this.wire(vb, ib, 0), lo: [-w / 2, y1 - h, 0], size: [w, h, 1e-6], count: ix.length, at: 0 }; };
    make('banner', 0.62, 1.5, 10, 22, 34, 0); make('card', 0.085, 0.135, 1, 1, 24, 0.0675);
    for (const [name, b] of Object.entries(batSculptures(29, 5))) { const gl = this.gl, vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, b.corners, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.index, gl.STATIC_DRAW); this.meshes[name] = { ...this.wire(vb, ib, 0), lo: b.lo, size: b.size, count: b.index.length, at: 0 }; }
  }
  shards(verts, index) { const gl = this.gl; this.shard ??= { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer() }; const s = this.shard; gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null); s.count = index.length; }

  resize(w, h, dpr) {
    const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale)); if (this.W === W && this.H === H) return; this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; const gl = this.gl;
    for (const t of this.old ?? []) t(); this.old = [];
    const tex = (w, h, f = gl.RGBA16F, filter = gl.LINEAR) => { const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); if (f !== gl.DEPTH_COMPONENT24) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.old.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(fb); }); return { t, fb, w, h }; };
    const ms = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0), fb = gl.createFramebuffer(), rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.RGBA16F, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd); this.old.push(() => { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rc); gl.deleteRenderbuffer(rd); });
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no HDR frame');
    this.ms = fb; this.flat = tex(W, H); const dt = tex(W, H, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.flat.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt.t, 0); this.depth = dt.t;
    this.airT = tex(W >> 1, H >> 1); this.mips = []; for (let i = 1; i < 7 && Math.min(W, H) >> i > 6; i++) this.mips.push(tex(W >> i, H >> i));
  }

  use(name) { const g = this.progs[name], gl = this.gl; if (this.now !== g) { gl.useProgram(g.p); this.now = g; this.was = {}; } return g.u; }
  bind(unit, t, u, kind = this.gl.TEXTURE_2D) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); if (u != null) gl.uniform1i(u, unit); }
  // what every lit surface needs to know
  lights(u, s) {
    const gl = this.gl, c = s.cam; gl.uniform3fv(u.uEye, c.eye); gl.uniform3fv(u.uMoonD, s.moonD); gl.uniform3fv(u.uMoonC, s.moonC); gl.uniform3fv(u.uSky, s.sky); gl.uniform3fv(u.uAmbU, s.ambU); gl.uniform3fv(u.uAmbD, s.ambD); gl.uniform4fv(u.uCan, s.candle); gl.uniform4fv(u.uTorch, s.torches); gl.uniform4fv(u.uLan, s.lantern); gl.uniform3fv(u.uLanC, s.lanternC); if (u.uFlame) gl.uniform4fv(u.uFlame, s.flamePos); gl.uniform3fv(u.uWinC, s.winC); gl.uniform2fv(u.uWinA, s.winA); gl.uniform4fv(u.uWinBox, s.winBox); gl.uniform1i(u.uMoonWin, s.moonWin); gl.uniform1f(u.uTime, s.time); gl.uniform4fv(u.uRay, s.rays); if (u.uMoonM) gl.uniformMatrix4fv(u.uMoonM, false, s.moonM); if (u.uSunM) gl.uniformMatrix4fv(u.uSunM, false, s.sunM);
    const A = gl.TEXTURE_2D_ARRAY; this.bind(0, this.panes, u.uGlass, A); this.bind(1, this.leads, u.uLead, A); this.bind(2, this.detail, u.uDetail, A); this.bind(3, s.tex.wallC, u.uWallC); this.bind(4, s.tex.wallN, u.uWallN); this.bind(5, s.tex.floorC, u.uFloorC); this.bind(6, s.tex.floorN, u.uFloorN); this.bind(7, this.arms, u.uArms); this.bind(8, this.cast.t, u.uCast); this.bind(9, this.moonCast.t, u.uMoonCast); this.bind(11, this.sunCast.t, u.uSunCast);
  }
  // Only tells the chip what differs from the thing drawn before.
  item(u, it, shade = false) {
    const gl = this.gl, m = (shade && this.shades?.[it.mesh]) || this.meshes[it.mesh], was = this.was, tell = (k, v, how) => { if (was[k] !== v) { was[k] = v; how.call(gl, u[k], v); } };
    if (was.m !== m) { was.m = m; gl.bindVertexArray(m.vao); gl.uniform3fv(u.uLo, m.lo); gl.uniform3fv(u.uSize, m.size); if (shade) gl.uniform1f(u.uSlim, m.slim ?? 0); } gl.uniformMatrix4fv(u.uM, false, it.m); tell('uRow', it.row ?? -1, gl.uniform1i); tell('uWave', it.wave ?? ZERO, gl.uniform4fv); tell('uKeep', it.keep ?? NOTHING, gl.uniform4fv);
    if (u.uPal) { tell('uPal', it.pal, gl.uniform3fv); tell('uFade', it.fade ?? 1, gl.uniform1f); tell('uGrow', it.grow ?? 1, gl.uniform1f); tell('uEmblem', it.emblem ?? 0, gl.uniform1f); tell('uGlow', it.glow ?? 0, gl.uniform1f); tell('uPattern', it.pattern ?? ZERO2, gl.uniform2fv); if (it.iris) { gl.uniform3fv(u.uLook, it.look); gl.uniform3fv(u.uTint, it.iris); } } // a face is only looked at where there is one
    tell('uHead', it.head ?? ZERO, gl.uniform4fv); if (it.head) { gl.uniform4fv(u.uFace, it.face); gl.uniform4fv(u.uFit, it.fit); if (u.uBrow) gl.uniform4fv(u.uBrow, it.brow); }
    const as = shade ? m : it.as ?? m; gl.drawElements(gl.TRIANGLES, as.count, gl.UNSIGNED_SHORT, as.at);
  }
  puffing(data) { const gl = this.gl; if (!this.puff) { this.puff = { vao: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(this.puff.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puff.b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } } }
  blowing(data) {
    const gl = this.gl;
      if (!this.gale) { this.gale = { vao: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(this.gale.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.gale.b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); [[3, 0], [4, 3], [3, 7]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, EACH * 4, at * 4); }); const ix = new Uint16Array(MOST * ROWS * COLS * 6); let k = 0; for (let j = 0; j < MOST * ROWS - 1; j++) for (let i = 0; i < COLS; i++) { const q = j * COLS + i, e = i < COLS - 1 ? 1 : 0; ix.set([q, q + e, q + COLS, q + e, q + COLS + e, q + COLS], k); k += 6; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); }
  }
  // The first time a chip draws something new it stops to work out how. Better now, behind closed doors, than when the glass breaks: one of each, too small to see.
  warm(s) {
    const gl = this.gl, c = s.cam; if (this.lost) return; this.now = null; this.puffing(s.puffs.data); this.blowing(s.wind.data); if (!this.shard) this.shards(new Float32Array(21), new Uint16Array([0, 0, 0]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.W, this.H); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const [name, vao, draw] of [['shard', this.shard.vao, () => gl.drawElements(gl.TRIANGLES, 3, gl.UNSIGNED_SHORT, 0)], ['puff', this.puff.vao, () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.puff.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(8)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1); }], ['wind', this.gale.vao, () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.gale.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(EACH * COLS * 2)); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); }]]) { const u = this.use(name); this.lights(u, s); gl.uniformMatrix4fv(u.uVP, false, c.vp); if (name === 'shard') this.bind(10, this.bodyTex, u.uBody); gl.bindVertexArray(vao); draw(); }
    gl.bindVertexArray(this.empty); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  // What the camera can see, nearest first, each in the lightest version that looks no different from there.
  pick(s) {
    const c = s.cam, m = c.vp, E = c.eye, dots = this.H / (2 * c.ty), whole = (this.whole ??= []), holed = (this.gaps ??= []); whole.length = holed.length = 0;
    const edges = [[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([k, r]) => { const e = [m[3] + k * m[r], m[7] + k * m[4 + r], m[11] + k * m[8 + r], m[15] + k * m[12 + r]], l = Math.hypot(e[0], e[1], e[2]); return e.map((x) => x / l); });
    for (const it of s.items) {
      const M = this.meshes[it.mesh]; let far = 0;
      if (it.row >= 0) { if (it.at) far = Math.hypot(it.at[0] - E[0], 1.1 - E[1], it.at[2] - E[2]) - 0.6; } else if (M.mid) {
        const q = it.m, [x, y, z] = M.mid, X = q[0] * x + q[4] * y + q[8] * z + q[12], Y = q[1] * x + q[5] * y + q[9] * z + q[13], Z = q[2] * x + q[6] * y + q[10] * z + q[14], r = M.r * Math.max(Math.hypot(q[0], q[1], q[2]), Math.hypot(q[4], q[5], q[6]), Math.hypot(q[8], q[9], q[10])) + (it.wave ? 0.5 : 0.02);
        if (edges.some((e) => e[0] * X + e[1] * Y + e[2] * Z + e[3] < -r)) continue; far = Math.hypot(X - E[0], Y - E[1], Z - E[2]) - r;
      }
      far = Math.max(far, 0.2); it.far = far; it.as = M; if (M.lighter) for (const l of M.lighter) if (l.stray * dots < this.dot * far) it.as = l;
      (HOLED.has(it.mesh) || (it.fade ?? 1) < 1 || (it.grow ?? 1) < 1 ? holed : whole).push(it);
    }
    whole.sort((a, b) => a.far - b.far); holed.sort((a, b) => a.far - b.far);
  }
  draw(s) {
    const gl = this.gl, c = s.cam; if (this.lost) return; this.now = null; this.was = {};
    gl.bindTexture(gl.TEXTURE_2D, this.boneTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, this.rows, gl.RGBA, gl.FLOAT, this.bones); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    // who the candles, the moon and the sun can't reach
    let u = this.use('cast'); this.bind(10, this.boneTex, u.uBones); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cast.f); gl.viewport(0, 0, CAST * 2, CAST * 2); gl.clear(gl.DEPTH_BUFFER_BIT); const P = mat.persp(2 * Math.atan(SPAN), 1, NEAR, FAR), L = s.candle;
    FACES.forEach((d, i) => { const z = [-d[0], 0, -d[2]], x = [-d[2], 0, d[0]], V = new Float32Array([x[0], 0, z[0], 0, x[1], 1, z[1], 0, x[2], 0, z[2], 0, -(x[0] * L[0] + x[2] * L[2]), -L[1], -(z[0] * L[0] + z[2] * L[2]), 1]); gl.viewport((i & 1) * CAST, (i >> 1) * CAST, CAST, CAST); gl.uniformMatrix4fv(u.uVP, false, mat.mul(P, V)); for (const it of s.casters) { if (it.fade < 0.5) continue; if (it.at) { const dx = it.at[0] - L[0], dz = it.at[2] - L[2], f = dx * d[0] + dz * d[2], q = Math.abs(dx * x[0] + dz * x[2]); if (f < -0.35 || q > Math.max(f, 0) * 1.06 + 0.62) continue; } this.item(u, it, true); } });
    const both = s.moonWin >= 0 && s.sunny && this.sunned, odd = (this.turn = !this.turn); this.sunned = s.sunny; // with both in the sky they take turns: nobody at a table moves far in one frame
    if (s.moonWin >= 0 && (!both || odd)) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.moonCast.f); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.uVP, false, s.moonM); for (const it of s.casters) if (!(it.fade < 0.5)) this.item(u, it, true); }
    if (s.sunny && (!both || !odd)) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sunCast.f); gl.viewport(0, 0, SUN, SUN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.uVP, false, s.sunM); for (const it of s.casters) if (!(it.fade < 0.5)) this.item(u, it, true); for (const it of s.stands) this.item(u, it, true); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // the hall
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.W, this.H); gl.clearColor(0.002, 0.002, 0.004, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.pick(s); for (const [name, list] of [['solid', this.whole], ['holed', this.gaps]]) { u = this.use(name); this.lights(u, s); this.bind(10, this.boneTex, u.uBones); gl.uniformMatrix4fv(u.uVP, false, c.vp); for (const it of list) this.item(u, it); }
    gl.bindVertexArray(this.empty);
    for (const name of ['glass', 'lead']) { u = this.use(name); this.lights(u, s); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform2f(u.uOff, name === 'glass' ? -0.21 : -0.19, 0); for (const w of s.windows) { gl.uniformMatrix4fv(u.uM, false, w.m); gl.uniform1i(u.uI, w.i); gl.uniform4fv(u.uState, w.state); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (s.shards) { u = this.use('shard'); this.lights(u, s); gl.bindTexture(gl.TEXTURE_2D, this.bodyTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 8, gl.RGBA, gl.FLOAT, s.shards); this.bind(10, this.bodyTex, u.uBody); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.shard.vao); gl.drawElements(gl.TRIANGLES, this.shard.count, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(this.empty); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (s.puffs.count) { u = this.use('puff'); this.lights(u, s); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3fv(u.uCX, c.x); gl.uniform3fv(u.uCY, c.y); this.puffing(s.puffs.data); gl.bindVertexArray(this.puff.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puff.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.puffs.data, 0, s.puffs.count * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.puffs.count); gl.bindVertexArray(this.empty); }
    if (s.wind?.parts.length) {
      u = this.use('wind'); this.lights(u, s); gl.uniformMatrix4fv(u.uVP, false, c.vp);
      this.blowing(s.wind.data);
      gl.bindVertexArray(this.gale.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.gale.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.wind.data, 0, s.wind.corners * EACH); for (const [from, rows] of s.wind.parts) gl.drawElements(gl.TRIANGLES, (rows - 1) * COLS * 6, gl.UNSIGNED_SHORT, from * 6 * 2); gl.bindVertexArray(this.empty);
    }
    gl.blendFunc(gl.ONE, gl.ONE); u = this.use('flame'); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3fv(u.uCX, c.x); for (const f of s.flames) { gl.uniform4fv(u.uAt, f.at); gl.uniform4fv(u.uF, f.f); gl.uniform1f(u.uBig, f.big ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fb); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    const to = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fb ?? null); gl.viewport(0, 0, t?.w ?? this.W, t?.h ?? this.H); }, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = this.use('air'); this.lights(u, s); to(this.airT); this.bind(10, this.depth, u.uDepth); gl.uniform1f(u.uDust, s.dust); gl.uniform2f(u.uRange, c.near, c.far); gl.uniform3fv(u.uCX, c.x); gl.uniform3fv(u.uCY, c.y); gl.uniform3fv(u.uCZ, c.z); gl.uniform2f(u.uTan, c.tx, c.ty); gl.uniform2f(u.uShift, c.sx, c.sy); tri();
    u = this.use('down'); let from = this.flat; this.mips.forEach((m, i) => { to(m); this.bind(0, from.t, u.uA); gl.uniform2f(u.uPx, 0.5 / from.w, 0.5 / from.h); gl.uniform1i(u.uFirst, i ? 0 : 1); tri(); from = m; });
    u = this.use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i], b = this.mips[i - 1]; to(b); this.bind(0, a.t, u.uA); gl.uniform2f(u.uPx, 1 / a.w, 1 / a.h); gl.uniform1f(u.uK, 0.82); tri(); } gl.disable(gl.BLEND);
    u = this.use('final'); to(null); this.bind(0, this.flat.t, u.uA); this.bind(1, this.mips[0].t, u.uB); this.bind(2, this.airT.t, u.uC); this.bind(10, this.depth, u.uDepth); gl.uniform2f(u.uRange, c.near, c.far); gl.uniform2f(u.uPx, 1 / this.airT.w, 1 / this.airT.h); gl.uniform1f(u.uExp, s.exposure); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uBloom, s.bloom); gl.uniform3fv(u.uTintA, s.tint); gl.uniform1f(u.uSat, s.red); gl.uniform3f(u.uRed, 1.9, 0.62, 0.5); tri();
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
const NOTHING = new Float32Array(12);
const ZERO = new Float32Array(4), ZERO2 = new Float32Array(2);
