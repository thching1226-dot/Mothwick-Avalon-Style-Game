// A small renderer for one room: stone, stained glass, lead, wax, flame and the
// light that passes between them. Distances are metres, light is linear.

const MAXWIN = 5, MAXCANDLE = 6, MAXCAP = 8;

// ------------------------------------------------------------------ matrices

export const mat = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  },
  look(e, c, roll = 0) {
    const z = unit([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = unit(cross([Math.sin(roll), Math.cos(roll), 0], z)), y = cross(z, x);
    return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]), x, y, z };
  },
  // position, three directions, scale
  set(p, x, y, z, s) { return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, p[0], p[1], p[2], 1]); },
  // position, quaternion, scale
  place(p, q = [0, 0, 0, 1], s = [1, 1, 1]) {
    const [x, y, z, w] = q;
    return new Float32Array([
      (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
      2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
      2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, p[0], p[1], p[2], 1]);
  },
  // the turn that points the y axis along d
  along(d) {
    const u = unit(d), c = u[1];
    if (c < -0.9999) return [1, 0, 0, 0];
    const q = [u[2], 0, -u[0], 1 + c], l = Math.hypot(...q);
    return q.map((v) => v / l);
  },
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

// ------------------------------------------------------------------- shaders

const LIGHT = `
precision highp float; precision highp sampler2D;
const float PI = 3.14159265;
const float WZ = -0.18;
uniform vec3 uEye, uSun, uSunCol, uSky, uAmb, uMean[${MAXWIN}];
uniform vec4 uWin[${MAXWIN}], uCandle[${MAXCANDLE}];
uniform vec2 uRoof;
uniform int uWins, uRound, uCandles;
uniform sampler2D uT0, uT1, uT2, uT3, uT4, uStoneC, uStoneN, uFloorC, uFloorN;
uniform float uTime, uGlassGlow;
uniform int uKey; // which flame casts the stems' shadows
float blur = 0., keyLight = 1.; // set by whatever is being shaded

vec4 tex(int i, vec2 uv, float lod) { return i == 0 ? textureLod(uT0, uv, lod) : i == 1 ? textureLod(uT1, uv, lod) : i == 2 ? textureLod(uT2, uv, lod) : i == 3 ? textureLod(uT3, uv, lod) : textureLod(uT4, uv, lod); }

// Is the sun or moon clear of the roof across the way, seen from height y?
float risen(float y) { return smoothstep(-0.13, 0.13, y + uSun.y / max(-uSun.z, 0.02) * uRoof.x - uRoof.y); }

// Light arriving along the sun's line after passing through whatever is left of a window.
vec3 sunAt(vec3 p) {
  if (uSun.z > -0.02) return vec3(0.);
  float t = (p.z - WZ) / -uSun.z;
  if (t < 0.) return vec3(0.);
  vec3 q = p + uSun * t, c = vec3(0.);
  float soft = t * 0.0125 + 0.004 + blur;
  for (int i = 0; i < uWins; i++) {
    vec2 uv = (q.xy - uWin[i].xy) / uWin[i].zw * vec2(.5, -.5) + .5;
    if (uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) c += tex(i, uv, log2(1. + soft / uWin[i].z * 128.)).rgb;
  }
  return c * risen(q.y);
}
// What a mirror at p would see of the windows.
vec3 seen(vec3 p, vec3 r, float rough) {
  if (r.z > -0.02) return vec3(0.);
  float t = (p.z - WZ) / -r.z; vec3 q = p + r * t, c = vec3(0.);
  for (int i = 0; i < uWins; i++) {
    vec2 uv = (q.xy - uWin[i].xy) / uWin[i].zw * vec2(.5, -.5) + .5;
    vec2 e = smoothstep(vec2(-rough), vec2(rough * .4 + .001), uv) * smoothstep(vec2(-rough), vec2(rough * .4 + .001), 1. - uv);
    if (e.x * e.y > 0.) c += tex(i, clamp(uv, 0., 1.), log2(1. + rough * t / uWin[i].z * 190.)).rgb * e.x * e.y;
  }
  return c * (uSky + uSunCol * uGlassGlow);
}
float ggx(vec3 n, vec3 v, vec3 l, float a) {
  vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), 1e-3), a2 = a * a;
  float d = a2 / (PI * pow(nh * nh * (a2 - 1.) + 1., 2.)), f = .04 + .96 * pow(1. - max(dot(h, v), 0.), 5.);
  return d * f * nl / (4. * mix(nl * nv, 1., .35) + 1e-3);
}
vec3 flameCol = vec3(1., .47, .15);
vec3 shade(vec3 p, vec3 n, vec3 alb, float rough, float gloss) {
  vec3 v = normalize(uEye - p), d = uAmb * (.65 + .35 * n.y), s = vec3(0.);
  vec3 sun = sunAt(p) * uSunCol; float nl = max(dot(n, uSun), 0.);
  d += sun * nl; s += sun * ggx(n, v, uSun, max(rough * rough, .02));
  for (int i = 0; i < uWins; i++) {
    vec3 l = vec3(uWin[i].xy, WZ) - p; float dd = dot(l, l); l /= sqrt(dd);
    float A = uWin[i].z * uWin[i].w * 4.;
    d += uMean[i] * (uSky + uSunCol * uGlassGlow) * A * (max(dot(n, l), 0.) * .8 + .1) * max(-l.z, 0.) / (PI * (dd + A * .35));
  }
  for (int i = 0; i < uCandles; i++) {
    vec3 l = uCandle[i].xyz - p; float dd = dot(l, l); l /= sqrt(dd);
    vec3 c = flameCol * uCandle[i].w / (dd + .0025); if (i == uKey) c *= keyLight;
    d += c * max(dot(n, l) * .92 + .08, 0.); s += c * ggx(n, v, l, max(rough * rough, .03));
  }
  float fr = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
  s += seen(p, reflect(-v, n), rough * .5 + .015) * fr * gloss;
  return alb * d / 1. + s * gloss;
}
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

const NOISE = `
float h2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;
// The night, dusk or dawn outside.
const SKY = `${NOISE}
uniform vec3 uTop, uLow; uniform float uCloud, uDisc, uDrift;
vec3 outside(vec3 d) {
  float e = clamp(d.y * 1.5 + .08, 0., 1.);
  vec3 c = mix(uLow, uTop, pow(e, .6));
  float m = max(dot(d, uSun), 0.);
  c += uSunCol * (.010 * pow(m, 6.) + .045 * pow(m, 60.));
  vec2 q = d.xy / max(-d.z, .15) * 1.7 + vec2(uDrift, uDrift * .12);
  float k = smoothstep(.42, .8, fbm(q * vec2(1., 2.1)));
  c = mix(c, (uLow * .75 + uTop * .2) + uSunCol * (.02 * pow(m, 3.) + .06 * pow(m, 24.)), k * uCloud);
  c += uSunCol * uDisc * smoothstep(.99965, .99985, m) * (1. - k * uCloud * .85);
  // far hills
  float hill = -.012 + .03 * fbm(vec2(d.x / max(-d.z, .2) * 3.1, 4.)) ;
  c = mix(c, uLow * .16, smoothstep(.004, -.004, d.y - hill));
  return c;
}`;

const VS_MESH = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aM;
uniform mat4 uVP, uM; out vec3 vP, vN; out vec4 vC; out vec2 vM;
void main() { vec4 p = uM * vec4(aP, 1.); vP = p.xyz; vN = mat3(uM) * aN; vC = aC; vM = aM; gl_Position = uVP * p; }`;

// aP: across the petal, up the petal. aN: which way it faces, how far out it sits, and what it is.
const ROSE = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uM; uniform float uOpen;
vec3 flower(float u, float v) {
  float az = aN.x, t = aN.y;
  if (aN.z > 1.5) { float a = u * 3.14159, h = v * 2.9; return vec3(cos(a) * sin(h) * .15, -.10 - cos(3.14159 - h) * .13, sin(a) * sin(h) * .15); } // the hip
  bool sepal = aN.z > .5;
  float o = clamp(uOpen * 1.7 - (1. - t) * .7, 0., 1.); o = o * o * (3. - 2. * o); // the outside opens first
  float L = sepal ? .72 : mix(.56, 1.02, sqrt(t)), th = sepal ? mix(.05, 1.75, o) : mix(.10 + .10 * t, .22 + 1.38 * t * t, o);
  float r = sepal ? .13 : .02 + .10 * t, y = -.02, top = v * (1. - (sepal ? 0. : .20) * u * u), d = top * L / 5.;
  for (int i = 0; i < 5; i++) {
    float s = (float(i) + .5) / 5. * top, a = th * (.30 + .95 * s) - (1. - o) * .62 * s * s + (sepal ? 0. : o * t * 1.1 * s * s * s * s);
    r += sin(a) * d; y += cos(a) * d;
  }
  r = max(r, .012);
  float w = sepal ? .13 * (1. - v * v) + .01 : mix(.30, .66, t) * sin(3.14159 * (.09 + .74 * v)), curve = mix(r + .05, .75, o * t * .75);
  float a = clamp(u * w / curve, -2.4, 2.4), c = cos(az), s = sin(az), in_ = r - curve;
  float x = in_ + cos(a) * curve, z = sin(a) * curve;
  y += (sepal ? 0. : (-.13 * u * u * o * t * v + .022 * sin(u * 7. + az * 5.) * v * v * o));
  return vec3(x * c - z * s, y, x * s + z * c);
}`;

const PROGRAMS = {
  // walls, reveals, floor and anything else cut from stone
  stone: [`
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aM;
uniform mat4 uVP, uM; out vec3 vP, vN; out vec4 vC;
void main() { vec4 p = uM * vec4(aP, 1.); vP = p.xyz; vN = mat3(uM) * aN; vC = aC; gl_Position = uVP * p; }`, `${LIGHT}
in vec3 vP, vN; in vec4 vC; out vec4 o; uniform float uHole, uCasting; uniform sampler2D uCast; uniform vec4 uCastBox;
bool open(vec2 q) {
  for (int i = 0; i < uWins; i++) {
    vec2 d = q - uWin[i].xy;
    if (uRound == 1) { if (length(d) < uWin[i].z * .985) return true; continue; }
    float w = uWin[i].z * .955, y0 = -uWin[i].w * .985 - .09, top = uWin[i].w * .985, r = w * 2.1, rise = sqrt(r * r - (r - w) * (r - w));
    if (abs(d.x) < w && d.y > y0 && (d.y < top - rise || length(vec2(abs(d.x) + r - w, d.y - top + rise)) < r)) return true;
  }
  return false;
}
void main() {
  if (uHole > .5 && open(vP.xy)) discard;
  vec3 n = normalize(vN), a = abs(n), t, b; vec2 uv; bool flat_ = a.y > .7;
  if (flat_) { uv = vP.xz / 2.6; t = vec3(1, 0, 0); b = vec3(0, 0, 1) * sign(n.y); }
  else if (a.x > a.z) { uv = vP.zy / 2.2 + .37; t = vec3(0, 0, 1); b = vec3(0, 1, 0); }
  else { uv = vP.xy / 2.2; t = vec3(1, 0, 0); b = vec3(0, 1, 0); }
  uv.y = -uv.y;
  bool fl = flat_ && vC.a < .5;
  vec3 c = pow(fl ? texture(uFloorC, uv).rgb : texture(uStoneC, uv).rgb, vec3(2.2)), m = fl ? texture(uFloorN, uv).rgb : texture(uStoneN, uv).rgb;
  vec2 k = m.rg * 2. - 1.; k *= 1.25;
  n = normalize(n * sqrt(max(1. - dot(k, k), .05)) + t * k.x + b * k.y);
  if (uHole > .5 && uCasting > .5) { vec2 q = (vP.xy - uCastBox.xy) / uCastBox.zw; if (all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.)))) keyLight = 1. - .92 * textureLod(uCast, q, 1.1).r; }
  // corners gather less light, and soot
  float ao = 1.;
  if (flat_ && vC.a < .5) ao = .35 + .65 * smoothstep(-.05, .75, vP.z);
  else if (uHole > .5) ao = .45 + .55 * smoothstep(0., .6, vP.y);
  float inside = vP.z < 0. ? .75 : 1.;
  o = vec4(shade(vP, n, c * vC.rgb * ao, m.b, fl ? .85 * ao : .25) * inside, 1.);
}`],

  sky: [`out vec2 vQ; uniform vec3 uCX, uCY, uCZ; uniform vec2 uTan; out vec3 vD;
void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vQ = q; vD = -uCZ + uCX * q.x * uTan.x + uCY * q.y * uTan.y; gl_Position = vec4(q, .99999, 1.); }`,
  `${LIGHT}${SKY} in vec3 vD; out vec4 o; void main() { o = vec4(outside(normalize(vD)), 1.); }`],

  // glass still in its window, lit from behind
  pane: [`layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec3 aN; uniform mat4 uVP; out vec3 vP, vN; out vec2 vU;
void main() { vP = aP; vU = aU; vN = aN; gl_Position = uVP * vec4(aP, 1.); }`, `${LIGHT}${SKY}
in vec3 vP, vN; in vec2 vU; out vec4 o; uniform sampler2D uGlass, uShadow;
void main() {
  vec3 v = normalize(uEye - vP), g = pow(texture(uGlass, vU).rgb, vec3(1.9)) * 1.35;
  // hand-blown glass is uneven, so each part throws the light a little differently
  vec2 w = vec2(fbm(vU * vec2(26., 52.)), fbm(vU * vec2(26., 52.) + 9.)) - .5;
  vec3 n = normalize(vN + vec3(w * .34, 0.));
  float sh = textureLod(uShadow, vU, .6).a;
  vec3 back = refract(-v, n, .92); float m = max(dot(normalize(back + vec3(w * .3, 0.)), uSun), 0.);
  float up = risen(vP.y);
  vec3 L = uSky * (.75 + .5 * w.x + .35) * mix(1., sh, .55) + uSunCol * up * sh * (uGlassGlow * (.8 + w.y) + .05 * pow(m, 12.) + .22 * pow(m, 90.));
  vec3 c = g * L;
  for (int i = 0; i < uCandles; i++) { vec3 l = uCandle[i].xyz - vP; float d = dot(l, l); l /= sqrt(d); c += flameCol * uCandle[i].w / d * (ggx(n, v, l, .05) * (i == uKey ? .12 : 1.) + g * .02); }
  o = vec4(c, 1.);
}`],

  lead: [`layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec3 aN; uniform mat4 uVP; out vec3 vP, vN; out vec2 vU;
void main() { vP = aP; vU = aU; vN = aN; gl_Position = uVP * vec4(aP, 1.); }`, `${LIGHT}
in vec3 vP, vN; in vec2 vU; out vec4 o; uniform sampler2D uLead, uCarved; uniform float uHasStone;
void main() {
  vec3 m = texture(uLead, vU).rgb; if (m.b < .27) discard;
  vec2 k = m.rg * 2. - 1.; vec3 n = normalize(vN + vec3(k * 1.5, 0.));
  float st = uHasStone * smoothstep(.35, .65, texture(uCarved, vU).r), edge = smoothstep(.27, .5, m.b);
  vec3 alb = mix(vec3(.085, .087, .095), vec3(.36, .33, .28), st);
  vec3 c = shade(vP + vec3(0, 0, .012), n, alb, mix(.42, .85, st), mix(.9, .2, st));
  o = vec4(c * edge, 1.);
}`],

  // loose glass, positioned by the physics
  shard: [`
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aU;
uniform mat4 uVP; uniform highp sampler2D uBody; uniform float uFlat; out vec3 vP, vN; out vec3 vU; out float vOn;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int i = int(aU.z + .5) * 2; ivec2 a = ivec2(i % 256, i / 256);
  vec4 p = texelFetch(uBody, a, 0), q = texelFetch(uBody, a + ivec2(1, 0), 0);
  vP = turn(q, aP) + p.xyz; vN = turn(q, aN); vU = aU; vOn = p.w;
  if (uFlat > .5) { vOn *= step(-.02, vP.z) * exp(-vP.y * 5.); vP = vec3(vP.x + vP.y * .1, .0025, vP.z + vP.y * .35); }
  gl_Position = p.w > .5 ? uVP * vec4(vP, 1.) : vec4(0, 0, 2, 1);
}`, `${LIGHT}
in vec3 vP, vN, vU; in float vOn; out vec4 o; uniform sampler2D uGlass; uniform float uFlat;
void main() {
  vec3 g = pow(texture(uGlass, vU.xy).rgb, vec3(1.7)) * 1.4;
  if (uFlat > .5) { o = vec4(0., 0., 0., .42 * vOn); return; }
  vec3 v = normalize(uEye - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
  float edge = step(.5, abs(vU.z - floor(vU.z + .5)) * 4.);
  vec3 sun = sunAt(vP) * uSunCol, L = uAmb * 1.6;
  if (vP.z < .02) L += uSky * .8 + uSunCol * risen(vP.y) * (.06 + .25 * pow(max(dot(-v, uSun), 0.), 10.)); // still in the opening, lit from behind
  L += sun * (.10 + .5 * pow(max(dot(-v, uSun), 0.), 8.)) + sun * abs(dot(n, uSun)) * .22;
  for (int i = 0; i < uWins; i++) { vec3 l = vec3(uWin[i].xy, WZ) - vP; float d = dot(l, l), A = uWin[i].z * uWin[i].w * 4.; L += uMean[i] * (uSky + uSunCol * uGlassGlow) * A / (PI * (d + A * .4)) * .8; }
  vec3 s = sun * ggx(n, v, uSun, .035) * 1.6;
  for (int i = 0; i < uCandles; i++) { vec3 l = uCandle[i].xyz - vP; float d = dot(l, l); l /= sqrt(d); vec3 c = flameCol * uCandle[i].w / d; L += c * .45; s += c * ggx(n, v, l, .06); }
  float f = .04 + .96 * pow(1. - abs(dot(n, v)), 5.);
  s += seen(vP, reflect(-v, n), .02) * f * 1.4;
  // cut edges gather the light that is trapped inside the pane
  vec3 c = g * L * mix(1.2, 3.4, edge) + s + edge * L * .10;
  o = vec4(c, mix(.62 + .38 * f, .92, edge));
}`],

  // A garden rose. Every petal is worked out here from how far the flower has
  // opened, so it unfurls from a bud instead of being swapped or scaled.
  rose: [`${ROSE} uniform mat4 uVP; out vec3 vP, vN; out vec4 vC; out float vAO;
void main() {
  vec3 p = flower(aP.x, aP.y), a = flower(aP.x + .04, aP.y) - flower(aP.x - .04, aP.y), b = flower(aP.x, min(1., aP.y + .04)) - flower(aP.x, max(0., aP.y - .04));
  vec3 n = normalize(cross(a, b) + 1e-6), round_ = normalize(p - vec3(0., .15, 0.)); n *= sign(dot(n, round_) + 1e-4);
  n = normalize(mix(n, round_, .38)); // light scatters between the petals, which softens each one's shading
  vec4 w = uM * vec4(p, 1.); vP = w.xyz; vN = mat3(uM) * n; gl_Position = uVP * w;
  float t = aN.y, v = aP.y;
  vC = aN.z < .5 ? vec4(mix(vec3(.20, .003, .014), mix(vec3(.52, .012, .04), vec3(.62, .03, .065), t), v * v), 1.) : vec4(mix(vec3(.05, .10, .03), vec3(.09, .19, .05), v), 0.);
  vAO = aN.z < .5 ? mix(.22 + .25 * t, 1., smoothstep(.1, .95, v)) : .8;
}`, `${LIGHT}
in vec3 vP, vN; in vec4 vC; in float vAO; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP); if (dot(n, v) < 0.) n = -n;
  blur = .07; // a flower this size gathers light from all across it
  vec3 c = shade(vP, n, vC.rgb * vAO, .8, .10);
  c += vC.rgb * vec3(1.5, .8, .8) * vAO * (sunAt(vP) * uSunCol * (.12 + .4 * max(-dot(n, uSun), 0.)));
  o = vec4(c, 1.);
}`],
  // the outline of stems and flowers, thrown onto the wall by one flame
  cast: [`${ROSE.replace('layout(location=1)', 'uniform vec3 uLamp; uniform vec4 uCastBox; uniform float uRose; layout(location=1)')}
void main() {
  vec3 p = (uM * vec4(uRose > .5 ? flower(aP.x, aP.y) : aP, 1.)).xyz; float t = uLamp.z / max(uLamp.z - max(p.z, 0.), .01);
  vec2 q = (uLamp.xy + (p.xy - uLamp.xy) * t - uCastBox.xy) / uCastBox.zw; gl_Position = vec4(q * 2. - 1., 0., 1.);
}`, 'precision highp float; out vec4 o; void main() { o = vec4(1.); }'],

  mesh: [VS_MESH, `${LIGHT}
in vec3 vP, vN; in vec4 vC; in vec2 vM; out vec4 o; uniform float uWax;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP); if (dot(n, v) < 0. && vM.y < .5) n = -n;
  bool leaf = vM.y > .2 && vM.y < .3; if (leaf) blur = .02;
  vec3 c = shade(vP, n, vC.rgb, vM.x, vC.a);
  if (leaf) c += vC.rgb * vec3(1.3, 1.5, .5) * sunAt(vP) * uSunCol * max(-dot(n, uSun), 0.) * .5; // light coming through from behind
  if (uWax > .5) { // wax is cloudy: light wanders through and comes out the far side
    c += vC.rgb * uAmb * 2.5;
    for (int i = 0; i < uCandles; i++) { vec3 l = uCandle[i].xyz - vP; float dd = dot(l, l); l /= sqrt(dd); c += vC.rgb * vec3(1., .82, .62) * flameCol * uCandle[i].w / (dd + .004) * .30 * (dot(n, l) * .35 + .65); }
  }
  if (uWax > .5) for (int i = 0; i < uCandles; i++) {
    // light soaks down into the wax from the flame above
    vec3 d = vP - uCandle[i].xyz; float r = length(d.xz);
    if (r < .06) c += flameCol * vec3(1., .72, .5) * uCandle[i].w * 9. * exp(d.y * 17. - r * 7.) * step(d.y, .02);
  }
  // light catching the fine fibres round the edge of cloth and stems
  if (vM.y > .5) { float rim = pow(1. - max(dot(n, v), 0.), 3.); c += (sunAt(vP) * uSunCol * .5 + uAmb * 2.) * rim * vC.rgb * 3. * max(0., .4 - n.z); }
  o = vec4(c, 1.);
}`],

  flame: [`uniform mat4 uVP; uniform vec4 uAt; uniform vec3 uCX; out vec2 vQ;
void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2); vQ = vec2(q.x * 2. - 1., q.y * 1.35 - .12); vec3 p = uAt.xyz + uCX * vQ.x * uAt.w * 1.6 + vec3(0, vQ.y * uAt.w * 2.35, 0); gl_Position = uVP * vec4(p, 1.); }`, `
precision highp float; ${NOISE} in vec2 vQ; out vec4 o; uniform vec4 uF; // lean, life, flicker, time
void main() {
  float H = max(uF.y, .05) * uF.z / (1. + abs(uF.x) * .55), y = vQ.y / H, lean = uF.x * (y * y * .55 + y * .25) * .62;
  float x = vQ.x * 1.6 - lean + (vn(vec2(y * 3. - uF.w * 7., uF.w)) - .5) * .07 * y;
  if (y < -.1 || y > 1.05) discard;
  float w = .40 * pow(clamp(y + .07, 0., 1.), .46) * pow(clamp(1.03 - y, 0., 1.), .82) * 1.75 * mix(.72, 1., uF.y);
  float d = abs(x) / max(w, .001), body = smoothstep(1.02, .35, d);
  float bright = smoothstep(.10, .42, y) * (1. - .55 * smoothstep(.72, 1.05, y));
  float dark = 1. - .72 * exp(-pow(x / .10, 2.) - pow((y - .13) / .13, 2.)); // unburnt vapour round the wick
  vec3 c = mix(vec3(1., .36, .06), vec3(1., .74, .36), smoothstep(1., .15, d)) * body * bright * dark * 15.;
  c += vec3(.05, .16, .75) * smoothstep(1.15, .75, d) * smoothstep(.30, .02, y) * smoothstep(-.1, .02, y) * .9; // blue where the air is rich
  o = vec4(c * uF.y, 0.);
}`],

  dust: [`${LIGHT} layout(location=0) in vec4 aP; uniform mat4 uVP; uniform vec3 uBoxA, uBoxB; uniform float uPx, uWindX; out vec3 vC;
void main() {
  vec3 s = aP.xyz; float t = uTime, k = aP.w * 6.28;
  vec3 p = fract(s + vec3(uWindX * .1 + .012 * sin(t * .31 + k), -.006 * t * (.4 + aP.w) + .02 * sin(t * .23 + k * 3.), .01 * sin(t * .19 + k * 2.)) + vec3(0.));
  p = mix(uBoxA, uBoxB, p) + vec3(sin(t * .7 + k * 5.) * .03, sin(t * .53 + k * 7.) * .03, cos(t * .6 + k) * .03);
  vec3 c = sunAt(p) * uSunCol * 1.3;
  for (int i = 0; i < uCandles; i++) { vec3 l = uCandle[i].xyz - p; c += flameCol * uCandle[i].w / (dot(l, l) + .02) * .5; }
  vC = c * (.4 + aP.w) * (.65 + .35 * sin(t * 2.3 * (.5 + aP.w) + k * 9.));
  gl_Position = uVP * vec4(p, 1.); gl_PointSize = clamp(uPx * (.004 + .006 * aP.w) / gl_Position.w, 1., 14.);
}`, `precision highp float; in vec3 vC; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = exp(-dot(q, q) * 3.) - .05; if (a <= 0.) discard; o = vec4(vC * a, 0.); }`],

  // light caught by dust along each line of sight
  air: [`out vec3 vD; uniform vec3 uCX, uCY, uCZ; uniform vec2 uTan; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vD = -uCZ + uCX * q.x * uTan.x + uCY * q.y * uTan.y; gl_Position = vec4(q, 0., 1.); }`, `${LIGHT}
in vec3 vD; out vec4 o; uniform float uDust;
void main() {
  vec3 d = normalize(vD); float end = 16.;
  if (d.z < -.001) end = min(end, uEye.z / -d.z);
  if (d.y < -.001) end = min(end, uEye.y / -d.y);
  float m = dot(d, uSun), g = .62, ph = (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5) * .25 + .10, dt = end / float(STEPS), j = hash(gl_FragCoord.xy);
  vec3 s = vec3(0.);
  for (int i = 0; i < STEPS; i++) { vec3 p = uEye + d * (float(i) + j) * dt; s += sunAt(p) * exp(-.03 * p.y); }
  vec3 c = s * dt * uSunCol * ph * uDust;
  for (int i = 0; i < uCandles; i++) { // a flame's glow in the same air has an exact answer
    if (i == uKey) continue; // that one stands behind the camera
    vec3 q = uCandle[i].xyz - uEye; float b = dot(q, d), h = sqrt(max(dot(q, q) - b * b, 1e-4));
    c += flameCol * uCandle[i].w * uDust * .16 * (atan((end - b) / h) + atan(b / h)) / (h + .02);
  }
  o = vec4(c, 1.);
}`],

  // what still covers each opening, with anything outside that blocks the sun
  cover: [`layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; out vec2 vU; void main() { vU = aU; gl_Position = vec4(aU.x * 2. - 1., aU.y * 2. - 1., 0., 1.); }`, `
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uGlass, uLead; uniform int uKind, uRound; uniform float uAsp;
void main() {
  if (uKind == 1) { vec3 g = pow(texture(uGlass, vU).rgb, vec3(1.9)) * 1.35; o = vec4(g, 1.); return; }
  if (uKind == 2) { if (texture(uLead, vU).b < .27) discard; o = vec4(0., 0., 0., 1.); return; }
  vec2 d = (vU - .5) * 2. * vec2(1., uAsp); // bare opening
  if (uRound == 1) { o = vec4(vec3(step(length(d), .97)), 1.); return; }
  float w = .95, top = uAsp * .985, r = w * 2.1, rise = sqrt(r * r - (r - w) * (r - w)); d.y = -d.y;
  bool in_ = abs(d.x) < w && d.y > -uAsp * .985 && (d.y < top - rise || length(vec2(abs(d.x) + r - w, d.y - top + rise)) < r);
  o = vec4(vec3(in_ ? .95 : 0.), 1.);
}`],
  block: [`out vec2 vQ; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vQ = q; gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; in vec2 vQ; out vec4 o; uniform vec4 uW, uA[${MAXCAP}], uB[${MAXCAP}]; uniform int uCaps; uniform vec3 uSun;
void main() {
  vec3 p = vec3(uW.x + vQ.x * uW.z, uW.y - vQ.y * uW.w, -.18); float k = 1.;
  for (int i = 0; i < uCaps; i++) { // nearest approach between the sun's ray and a limb
    vec3 a = uA[i].xyz, ba = uB[i].xyz - a, oa = p - a; float bd = dot(ba, uSun), oo = dot(oa, uSun), bb = dot(ba, ba), bo = dot(ba, oa), h = clamp((bo - bd * oo) / max(bb - bd * bd, 1e-4), 0., 1.);
    vec3 c = a + ba * h; float t = max(dot(c - p, uSun), 0.), r = mix(uA[i].w, uB[i].w, h), d = length(c - p - uSun * t), soft = .012 + t * .014;
    k *= smoothstep(-soft, soft, d - r);
  }
  o = vec4(vec3(k), k);
}`],

  // smoke as a real fluid: velocity in xy, density in z, heat in w
  fluid: [`out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA, uB; uniform int uStep; uniform vec2 uPx; uniform float uDt, uGust; uniform vec4 uSrc[${MAXCANDLE}]; uniform int uSrcs; uniform vec2 uDim; uniform float uT, uWide;
${NOISE}
void main() {
  if (uStep == 0) { // carry everything along with the flow, then add heat, draught and new smoke
    vec2 v = texture(uA, vU).xy, q = vU - v * uDt / uDim; vec4 c = texture(uA, q);
    c.xy *= exp(-uDt * .25); c.z *= exp(-uDt * .42); c.w *= exp(-uDt * 1.1);
    c.y += (c.w * 2.6 + c.z * .15) * uDt;
    c.x += (uGust - c.x) * (1. - exp(-uDt * abs(uGust) * 3.2));
    float fine = .154 / uWide; c.xy += (vec2(vn(vU * uDim * fine + uT * 1.7), vn(vU * uDim * fine - uT * 1.9 + 40.)) - .5) * min(c.z, 1.5) * uDt * 5.;
    for (int i = 0; i < uSrcs; i++) { vec2 d = (vU * uDim - uSrc[i].xy) / uWide; float g = exp(-dot(d, d)); c.z += g * uSrc[i].z * uDt; c.w += g * uSrc[i].w * uDt; }
    vec2 e = smoothstep(vec2(0.), vec2(.05), vU) * smoothstep(vec2(0.), vec2(.05), 1. - vU); c *= mix(.9, 1., e.x * e.y);
    o = c;
  } else if (uStep == 1) { // curl confinement: keep the small eddies a coarse grid would lose
    #define W(d) (texture(uA, vU + (d) * uPx).xy)
    #define CURL(d) (W(d + vec2(1, 0)).y - W(d - vec2(1, 0)).y - W(d + vec2(0, 1)).x + W(d - vec2(0, 1)).x)
    vec4 c = texture(uA, vU); float w = CURL(vec2(0)); vec2 g = vec2(abs(CURL(vec2(1, 0))) - abs(CURL(vec2(-1, 0))), abs(CURL(vec2(0, 1))) - abs(CURL(vec2(0, -1))));
    g /= length(g) + 1e-4; c.xy += vec2(g.y, -g.x) * w * uDt * 7.; o = c;
  } else if (uStep == 2) { // how much air is piling up here
    float d = texture(uA, vU + vec2(uPx.x, 0)).x - texture(uA, vU - vec2(uPx.x, 0)).x + texture(uA, vU + vec2(0, uPx.y)).y - texture(uA, vU - vec2(0, uPx.y)).y; o = vec4(d * .5, 0, 0, 1);
  } else if (uStep == 3) { // settle the pressure
    float p = texture(uB, vU + vec2(uPx.x, 0)).x + texture(uB, vU - vec2(uPx.x, 0)).x + texture(uB, vU + vec2(0, uPx.y)).x + texture(uB, vU - vec2(0, uPx.y)).x; o = vec4((p - texture(uA, vU).x) * .25, 0, 0, 1);
  } else { vec4 c = texture(uA, vU); c.xy -= .5 * vec2(texture(uB, vU + vec2(uPx.x, 0)).x - texture(uB, vU - vec2(uPx.x, 0)).x, texture(uB, vU + vec2(0, uPx.y)).x - texture(uB, vU - vec2(0, uPx.y)).x); o = c; }
}`],
  smoke: [`uniform mat4 uVP; uniform vec4 uRect; uniform float uZ; out vec2 vU; out vec3 vP; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2); vU = q; vP = vec3(uRect.xy + q * uRect.zw, uZ); gl_Position = uVP * vec4(vP, 1.); }`, `${LIGHT}
in vec2 vU; in vec3 vP; out vec4 o; uniform sampler2D uSmoke; uniform float uSunny;
void main() {
  float d = texture(uSmoke, vU).z, a = 1. - exp(-d * 1.05); if (a < .002) discard;
  vec3 L = uAmb * 5. + sunAt(vP) * uSunCol * uSunny + uMean[0] * uSky * .35;
  for (int i = 0; i < uCandles; i++) { vec3 l = uCandle[i].xyz - vP; L += flameCol * uCandle[i].w / (dot(l, l) + .012) * .22; }
  o = vec4(L * vec3(.86, .88, .95) * a, a * .55);
}`],

  down: [`out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform int uFirst;
void main() { vec3 c = vec3(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; vec3 s = min(texture(uA, vU + d * uPx).rgb, vec3(60.)); float k = uFirst == 1 ? 1. / (1. + max(s.r, max(s.g, s.b))) : 1.; c += s * k; w += k; }
  o = vec4(c / w, 1.); }`],
  up: [`out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uK;
void main() { vec3 c = texture(uA, vU).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2, i / 2) * 2. - 1.; c += texture(uA, vU + d * uPx).rgb; vec2 e = i < 2 ? vec2(i * 2 - 1, 0) : vec2(0, i * 2 - 5); c += texture(uA, vU + e * uPx * 1.4).rgb * 2.; } o = vec4(c / 16. * uK, 1.); }`],
  final: [`out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`, `
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uA, uB, uC; uniform vec2 uPx; uniform float uExp, uTime, uBloom, uFade, uSee; uniform vec3 uTint;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 air = vec3(0.); for (int i = 0; i < 9; i++) { vec2 d = vec2(i % 3 - 1, i / 3 - 1); air += texture(uC, vU + d * uPx).rgb; } air /= 9.;
  vec3 c = texture(uA, vU).rgb + air; vec3 b = texture(uB, vU).rgb; c = mix(c, b, uBloom);
  c *= uExp * uTint; vec2 q = (vU - .5) * vec2(.82, 1.); c *= 1. - .62 * smoothstep(.25, 1.1, dot(q, q) * 2.4);
  // in the dark the eye loses colour before it loses shape
  c = mix(c, vec3(dot(c, vec3(.2, .5, .3))) * vec3(.62, .8, 1.25), uSee);
  c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
  c = clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (h1(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * (.028 - .014 * dot(c, vec3(.33)));
  o = vec4(c * uFade, 1.);
}`],
};

// -------------------------------------------------------------------- shapes

// The petals, sepals and hip of one rose, spiralling out by the golden angle as real ones do.
export function rosebud(r, petals = 19) {
  const v = [], ix = [], add = (az, t, kind, nu, nv) => {
    const at = v.length / 6;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) v.push((i / nu) * 2 - 1, j / nv, 0, az, t, kind);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = at + j * (nu + 1) + i; ix.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  };
  for (let k = 0; k < petals; k++) add(k * 2.39996, k / (petals - 1), 0, 5, 5);
  for (let k = 0; k < 5; k++) add(k * 1.25664 + 0.3, 1, 1, 2, 5);
  add(0, 1, 2, 9, 5);
  return r.buffer(new Float32Array(v), [3, 3], 6, new Uint32Array(ix));
}

export class Shape {
  constructor() { this.v = []; this.i = []; }
  point(p, n, c = [1, 1, 1, 0.2], m = [0.8, 0]) { this.v.push(...p, ...n, ...c, ...m); return this.v.length / 12 - 1; }
  quad(a, b, c, d, col, m, back) {
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])).map((x) => (back ? -x : x));
    const k = [a, b, c, d].map((p) => this.point(p, n, col, m));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    return this;
  }
  box([x0, y0, z0], [x1, y1, z1], c, m) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, m); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, m);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, m); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, m);
    return this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, m).quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, m);
  }
  // A surface from f(u, v) -> point, with normals taken from its own slope.
  sheet(f, nu, nv, c, m) {
    const at = this.v.length / 12, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), a = f(u + e, v), b = f(u - e, v), s = f(u, Math.min(1, v + e)), t = f(u, Math.max(0, v - e));
      const n = unit(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [s[0] - t[0], s[1] - t[1], s[2] - t[2]]).map((x) => -x));
      this.point(p, n, typeof c === 'function' ? c(u, v) : c, m);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = at + j * (nu + 1) + i; this.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
    return this;
  }
  // Round things: profile is [radius, height] pairs.
  turned(profile, x, z, c, m, seg = 28, rough = null) {
    const n = profile.length - 1;
    return this.sheet((u, v) => {
      const k = Math.min(n - 1e-6, v * n), i = Math.floor(k), t = k - i, a = profile[i], b = profile[i + 1], an = u * Math.PI * 2;
      let r = a[0] + (b[0] - a[0]) * t; const y = a[1] + (b[1] - a[1]) * t;
      if (rough) r += rough(an, y);
      return [x + Math.cos(an) * r, y, z + Math.sin(an) * r];
    }, seg, n * 2, c, m);
  }
}

// ------------------------------------------------------------------ renderer

const images = new Map();
const image = (url) => {
  if (!images.has(url)) images.set(url, new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => ok(i)); i.onerror = () => { images.delete(url); no(new Error(`Missing picture: ${url}`)); }; i.src = url; }));
  return images.get(url);
};
const jsons = new Map();
const json = (url) => { if (!jsons.has(url)) jsons.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`Missing file: ${url}`); return r.json(); }).catch((e) => { jsons.delete(url); throw e; })); return jsons.get(url); };

export const preload = (name) => Promise.all([image(`/3d/${name}-glass.webp`), image(`/3d/${name}-lead.webp`), json(`/3d/${name}.json`)]);

export class Renderer {
  constructor(steps = 26) {
    this.canvas = document.createElement('canvas');
    const gl = (this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('No 3D here');
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.steps = steps;
    this.programs = {}; this.pending = {}; this.textures = new Map(); this.targets = {};
    this.empty = gl.createVertexArray();
    this.lost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.samples = Math.min(4, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) ?? [0]), 4);
    const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
    this.samples = s && s.length ? Math.min(4, s[0]) : 0;
    this.scale = 1;
  }

  // Compile a list of programs side by side, without ever standing still to wait for one.
  async warm(names) {
    const gl = this.gl, side = gl.getExtension('KHR_parallel_shader_compile'), pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
    for (const n of names) if (!this.programs[n] && !this.pending[n]) { this.pending[n] = this.compile(n); await pause(0); }
    for (const n of names) {
      while (side && this.pending[n] && !gl.getProgramParameter(this.pending[n].p, side.COMPLETION_STATUS_KHR)) await pause(12);
      this.program(n);
      await pause(4);
    }
  }
  compile(name) {
    const gl = this.gl, p = gl.createProgram(), sh = [];
    PROGRAMS[name].forEach((src, i) => {
      const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(s, `#version 300 es\n#define STEPS ${this.steps}\n${i ? '' : 'precision highp float; precision highp int;\n'}${src}`);
      gl.compileShader(s); gl.attachShader(p, s); sh.push(s);
    });
    gl.linkProgram(p);
    return { p, sh };
  }
  program(name) {
    if (this.programs[name]) return this.programs[name];
    const gl = this.gl, { p, sh } = this.pending[name] ?? this.compile(name);
    delete this.pending[name];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${sh.map((s) => gl.getShaderInfoLog(s)).join('\n')} ${gl.getProgramInfoLog(p)}`);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''); u[n] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    return (this.programs[name] = { p, u, units: {} });
  }

  use(name, values) {
    const gl = this.gl, q = this.program(name);
    gl.useProgram(q.p);
    this.unit = 0;
    this.now = q;
    this.set(this.shared); this.set(values);
    return q;
  }
  set(values) {
    const gl = this.gl, q = this.now;
    for (const k in values) {
      const u = q.u[k], v = values[k];
      if (!u || v === undefined || v === null) continue;
      switch (u.type) {
        case gl.SAMPLER_2D: { const n = (q.units[k] ??= Object.keys(q.units).length); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.at, n); break; }
        case gl.INT: gl.uniform1i(u.at, v); break;
        case gl.FLOAT: gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
      }
    }
  }

  async texture(url, repeat = false) {
    if (this.textures.has(url)) return this.textures.get(url);
    const img = await image(url), gl = this.gl;
    if (this.textures.has(url)) return this.textures.get(url);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (this.aniso && repeat) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    this.textures.set(url, t);
    return t;
  }

  target(name, w, h, { format = 'RGBA16F', depth = false, mips = false, samples = 0, nearest = false } = {}) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const gl = this.gl, old = this.targets[name];
    if (old && old.w === w && old.h === h) return old;
    if (old) { gl.deleteFramebuffer(old.f); if (old.t) gl.deleteTexture(old.t); if (old.rb) gl.deleteRenderbuffer(old.rb); if (old.d) gl.deleteRenderbuffer(old.d); }
    const r = { w, h, f: gl.createFramebuffer(), fresh: true };
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.f);
    if (samples) {
      r.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r.rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl[format], w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r.rb);
    } else {
      r.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, r.t);
      gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl[format], w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : nearest ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.t, 0);
    }
    if (depth) {
      r.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r.d);
      if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r.d);
    }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return (this.targets[name] = r);
  }
  into(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height); }
  screen() { this.gl.bindVertexArray(this.empty); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  buffer(data, attrs, stride, index = null, dynamic = false) {
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    let o = 0;
    attrs.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4); o += n; });
    const m = { vao, vb, count: data.length / stride, n: data.length / stride };
    if (index) { m.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); m.count = index.length; m.indexed = true; }
    gl.bindVertexArray(null);
    (this.made ??= []).push(m);
    return m;
  }
  update(m, data, index) {
    const gl = this.gl;
    gl.bindVertexArray(m.vao);
    if (data) { gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); }
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.DYNAMIC_DRAW); m.count = index.length; }
    gl.bindVertexArray(null);
  }
  // Send only the part of a changing shape that has changed.
  patch(m, data, from, to) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferSubData(gl.ARRAY_BUFFER, from * 4, data, from, to - from); }
  shape(s, dynamic = false) { return this.buffer(new Float32Array(s.v), [3, 3, 4, 2], 12, new Uint32Array(s.i), dynamic); }
  draw(m) {
    const gl = this.gl;
    if (!m.count) return;
    gl.bindVertexArray(m.vao);
    if (m.indexed) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); else gl.drawArrays(gl.TRIANGLES, 0, m.count);
  }
  // Forget one film's shapes before the next.
  clear() {
    const gl = this.gl;
    for (const m of this.made ?? []) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); if (m.ib) gl.deleteBuffer(m.ib); }
    this.made = [];
    for (const k of Object.keys(this.targets)) if (/^(cover|fluid|press|div)/.test(k)) { const t = this.targets[k]; gl.deleteFramebuffer(t.f); if (t.t) gl.deleteTexture(t.t); delete this.targets[k]; }
  }

  size(w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
  }

  render(s) {
    const gl = this.gl;
    if (this.lost) return;
    const W = Math.round(this.canvas.width * this.scale), H = Math.round(this.canvas.height * this.scale), asp = W / H;
    const cam = s.camera, view = mat.look(cam.eye, cam.at, cam.roll ?? 0), tan = Math.tan(cam.fov / 2), VP = mat.mul(mat.persp(cam.fov, asp, 0.05, 60), view.m);
    const wins = s.windows, sun = unit(s.sun.dir);
    const none = this.targets.none ?? this.target('none', 1, 1, { format: 'RGBA8' });
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);

    // 1. what is left in each opening, as seen by the sun
    wins.forEach((w, i) => {
      if (!w.dirty && !s.caps) return;
      const t = this.target(`cover${i}`, 256, 256 * Math.round(w.half[1] / w.half[0] * 4) / 4, { format: 'RGBA8', mips: true });
      this.shared = {};
      this.into(t); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      const base = { uGlass: w.glass, uLead: w.lead, uRound: w.round ? 1 : 0, uAsp: w.half[1] / w.half[0] };
      this.use('cover', { ...base, uKind: 0 }); this.draw(w.full);
      this.use('cover', { ...base, uKind: 1 }); this.draw(w.panes);
      this.use('cover', { ...base, uKind: 2 }); this.draw(w.net);
      if (s.caps?.length) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        const a = new Float32Array(MAXCAP * 4), b = new Float32Array(MAXCAP * 4);
        s.caps.forEach((c, k) => { a.set([...c.a, c.ra], k * 4); b.set([...c.b, c.rb], k * 4); });
        this.use('block', { uW: [w.at[0], w.at[1], w.half[0], w.half[1]], uA: a, uB: b, uCaps: s.caps.length, uSun: sun });
        gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.SRC_ALPHA);
        this.screen(); gl.disable(gl.BLEND);
      }
      gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D);
      // the average colour, for the soft light the window gives as a whole
      if (w.dirty) {
        const f = (this.reader ??= gl.createFramebuffer()), px = new Uint8Array(4 * 64), l = Math.max(0, Math.floor(Math.log2(Math.max(t.w, t.h))) - 2), mw = Math.max(1, t.w >> l), mh = Math.max(1, t.h >> l);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, l);
        gl.readPixels(0, 0, mw, mh, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const m = [0, 0, 0]; for (let k = 0; k < mw * mh; k++) for (let c = 0; c < 3; c++) m[c] += px[k * 4 + c] / 255 / (mw * mh);
        w.mean = m; w.dirty = false;
      }
    });

    const pad = (list, n, f) => { const a = new Float32Array(n * f.length); list.slice(0, n).forEach((x, i) => f.forEach((g, k) => (a[i * f.length + k] = g(x)))); return a; };
    const lit = s.candles.filter((c) => c.power > 0.0005).slice(0, MAXCANDLE);
    this.shared = {
      uVP: VP, uEye: cam.eye, uSun: sun, uSunCol: s.sun.colour, uSky: s.sky.through, uAmb: s.ambient, uRoof: s.sun.roof ?? [10, -100], uGlassGlow: s.sky.glow ?? 0.1,
      uWins: wins.length, uRound: wins[0]?.round ? 1 : 0, uWin: pad(wins, MAXWIN, [(w) => w.at[0], (w) => w.at[1], (w) => w.half[0], (w) => w.half[1]]), uMean: pad(wins, MAXWIN, [0, 1, 2].map((k) => (w) => w.mean?.[k] ?? 0)),
      uCandles: lit.length, uCandle: pad(lit, MAXCANDLE, [(c) => c.at[0], (c) => c.at[1], (c) => c.at[2], (c) => c.power]),
      uT0: this.targets.cover0?.t ?? none.t, uT1: this.targets.cover1?.t ?? none.t, uT2: this.targets.cover2?.t ?? none.t, uT3: this.targets.cover3?.t ?? none.t, uT4: this.targets.cover4?.t ?? none.t, uKey: lit.findIndex((c) => c.key),
      uStoneC: s.stone[0], uStoneN: s.stone[1], uFloorC: s.stone[2], uFloorN: s.stone[3],
      uTime: s.time, uCX: view.x, uCY: view.y, uCZ: view.z, uTan: [tan * asp, tan],
      uTop: s.sky.top, uLow: s.sky.low, uCloud: s.sky.cloud ?? 0.6, uDisc: s.sky.disc ?? 0, uDrift: s.sky.drift ?? 0,
    };

    if (s.smoke) this.flow(s.smoke);
    const I = mat.place([0, 0, 0]);

    // the stems' shadows, seen from the flame that lights them
    const lamp = lit.find((c) => c.key), casts = lamp && s.cast?.length ? this.target('cast', 640, 800, { format: 'RGBA8', mips: true }) : null, box = s.castBox;
    if (casts) {
      this.into(casts); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      this.use('cast', { uLamp: lamp.at, uCastBox: box, uM: I, uRose: 0, uOpen: 0 });
      for (const m of s.cast) this.draw(m);
      this.set({ uRose: 1 });
      for (const q of s.roses ?? []) { this.set({ uM: q.at, uOpen: q.open }); this.draw(q.mesh); }
      gl.bindTexture(gl.TEXTURE_2D, casts.t); gl.generateMipmap(gl.TEXTURE_2D);
    }

    // 2. the room
    const main = this.target('main', W, H, { depth: true, samples: this.samples }), flat = this.samples ? this.target('flat', W, H) : main;
    this.into(main); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.use('stone', { uM: I, uHole: 1, uCasting: casts ? 1 : 0, uCast: casts?.t ?? none.t, uCastBox: box ?? [0, 0, 1, 1] }); this.draw(s.room.wall);
    this.set({ uHole: 0 }); this.draw(s.room.rest);
    for (const m of s.meshes ?? []) if (m.stone) { this.set({ uM: m.at ?? I }); this.draw(m.mesh); }
    this.use('mesh', { uWax: 0, uM: I });
    for (const m of s.meshes ?? []) if (!m.stone && !m.hidden) { this.set({ uM: m.at ?? I, uWax: m.wax ? 1 : 0 }); this.draw(m.mesh); }
    if (s.roses?.length) { this.use('rose', {}); for (const q of s.roses) { this.set({ uM: q.at, uOpen: q.open }); this.draw(q.mesh); } }
    for (const w of wins) {
      this.use('lead', { uLead: w.lead, uHasStone: w.carved ? 1 : 0, uCarved: w.carved ?? none.t }); this.draw(w.net);
      this.use('pane', { uGlass: w.glass, uShadow: this.targets[`cover${wins.indexOf(w)}`].t }); this.draw(w.panes);
    }
    this.use('sky', {}); this.screen();

    gl.enable(gl.BLEND); gl.depthMask(false);
    for (const g of s.shards ?? []) {
      this.pose(g);
      this.use('shard', { uGlass: g.glass, uBody: g.tex, uFlat: 1 }); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this.draw(g.mesh);
      gl.depthMask(true);
      this.set({ uFlat: 0 }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.draw(g.mesh);
      gl.depthMask(false);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (s.smoke) { this.use('smoke', { uRect: s.smoke.rect, uZ: s.smoke.z, uSmoke: s.smoke.now.t, uSunny: s.smoke.sunny ?? 0.5 }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const c of s.candles) {
      if (!c.flame || c.flame.life <= 0) continue;
      this.use('flame', { uAt: [c.wick[0], c.wick[1], c.wick[2], c.size ?? 0.017], uF: [c.flame.lean, c.flame.life, c.flame.flicker, c.flame.t] }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (s.dust) {
      if (!s.dust.mesh) { const d = new Float32Array(s.dust.count * 4); let k = s.dust.seed ?? 7; for (let i = 0; i < d.length; i++) { k = (k * 16807) % 2147483647; d[i] = k / 2147483647; } s.dust.mesh = this.buffer(d, [4], 4); }
      this.use('dust', { uBoxA: s.dust.box[0], uBoxB: s.dust.box[1], uPx: H / tan * 0.5, uWindX: s.dust.wind ?? 0 }); gl.bindVertexArray(s.dust.mesh.vao); gl.drawArrays(gl.POINTS, 0, s.dust.count);
    }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    if (main !== flat) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat.f);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    // 3. dusty air, glare, and the camera
    const air = this.target('air', W / 3.2, H / 3.2);
    this.into(air); this.use('air', { uDust: s.air ?? 0.03 }); this.screen();
    let from = flat, chain = [];
    for (let i = 0; i < 6; i++) {
      const t = this.target(`b${i}`, W / 2 ** (i + 1), H / 2 ** (i + 1));
      this.into(t); this.use('down', { uA: from.t, uPx: [0.5 / t.w, 0.5 / t.h], uFirst: i ? 0 : 1 }); this.screen();
      chain.push(t); from = t;
    }
    gl.enable(gl.BLEND);
    for (let i = 4; i >= 0; i--) { // each size of glare adds to the next one down
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, 0.56);
      this.into(chain[i]); this.use('up', { uA: chain[i + 1].t, uPx: [1 / chain[i + 1].w, 1 / chain[i + 1].h], uK: 1 }); this.screen();
    }
    gl.disable(gl.BLEND);
    this.into(null);
    this.use('final', { uA: flat.t, uB: chain[0].t, uC: air.t, uPx: [1 / air.w, 1 / air.h], uExp: s.exposure ?? 1, uBloom: s.bloom ?? 0.09, uFade: s.fade ?? 1, uTint: s.tint ?? [1, 1, 1], uSee: s.nightEyes ?? 0 });
    this.screen();
  }

  // Send every piece's place and turn to the graphics chip.
  pose(g) {
    const gl = this.gl, rows = Math.ceil((g.bodies.length * 2) / 256) || 1;
    if (!g.data || g.data.length !== rows * 1024) {
      g.data = new Float32Array(rows * 1024);
      if (g.tex) gl.deleteTexture(g.tex);
      g.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g.tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 256, rows);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    g.bodies.forEach((b, i) => {
      const k = i * 8, d = g.data;
      d[k] = b.p[0]; d[k + 1] = b.p[1]; d[k + 2] = b.p[2]; d[k + 3] = b.active ? 1 : 0;
      d[k + 4] = b.q[0]; d[k + 5] = b.q[1]; d[k + 6] = b.q[2]; d[k + 7] = b.q[3];
    });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, rows, gl.RGBA, gl.FLOAT, g.data);
  }

  // One or more steps of the smoke.
  flow(f) {
    const gl = this.gl, o = {}, [w, h] = f.grid, dim = [f.rect[2], f.rect[3]], px = [1 / w, 1 / h];
    let a = this.target('fluidA', w, h, o), b = this.target('fluidB', w, h, o), p = this.target('pressA', w, h, o), q = this.target('pressB', w, h, o); const d = this.target('div', w, h, o);
    if (f.swap) [a, b] = [b, a];
    f.now ??= a;
    const run = (to, v) => { this.into(to); this.use('fluid', { uPx: px, uDim: dim, uDt: f.h, uT: f.t, uWide: f.wide ?? 0.007, ...v }); this.screen(); };
    const src = new Float32Array(MAXCANDLE * 4); f.sources.forEach((s, i) => src.set([s.x - f.rect[0], s.y - f.rect[1], s.smoke, s.heat], i * 4));
    while (f.due >= f.h) {
      f.due -= f.h; f.t += f.h;
      run(b, { uStep: 0, uA: a.t, uGust: f.gust, uSrc: src, uSrcs: f.sources.length }); [a, b] = [b, a]; f.swap = !f.swap;
      run(b, { uStep: 1, uA: a.t }); [a, b] = [b, a]; f.swap = !f.swap;
      run(d, { uStep: 2, uA: a.t });
      for (let i = 0; i < 18; i++) { run(q, { uStep: 3, uA: d.t, uB: p.t }); [p, q] = [q, p]; }
      run(b, { uStep: 4, uA: a.t, uB: p.t }); [a, b] = [b, a]; f.swap = !f.swap;
    }
    f.now = a;
  }
}
