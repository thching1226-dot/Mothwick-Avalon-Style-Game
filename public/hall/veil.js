// The hall as a phone shows it: the same room and the same people, drawn small and out of
// focus behind the page. It takes the scene hall.js makes, and stands in for gfx.js.

import { mat } from '/gl.js';
import { TORCHES } from '/hall/people.js';
import { batSculptures } from '/bats.js';

const WIDE = 29 * 3, FIRE = 'vec3(1., .575, .265)';
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// What each stuff looks like from far enough away: colour, and how much it shines. Numbers are the materials of gfx.js.
const STUFF = {
  6: [0.10, 0.05, 0.022, 0.35], 7: [0.055, 0.045, 0.04, 0.5], 8: [0.36, 0.30, 0.225, 0], 10: [0.35, 0.28, 0.19, 0.1], 12: [0.32, 0.28, 0.25, 0.6], 13: [0.50, 0.46, 0.39, 0], 15: [0.085, 0.085, 0.09, 0.8], 17: [0.012, 0.012, 0.012, 0.6], 18: [0.085, 0.004, 0.01, 0.9], 19: [0.09, 0.07, 0.04, 0.7], 20: [0.09, 0.088, 0.086, 0.9], 21: [0.30, 0.14, 0.05, 0.4], 22: [0.35, 0.09, 0.025, 0.6], 23: [0.10, 0.102, 0.108, 1], 24: [0.42, 0.32, 0.18, 0], 26: [0.18, 0.125, 0.09, 0], 27: [0.20, 0.10, 0.04, 0.2], 28: [0.28, 0.20, 0.13, 0], 29: [0.075, 0.04, 0.024, 0], 30: [0.36, 0.30, 0.225, 0], 31: [0.265, 0.215, 0.155, 0], 32: [0.040, 0.0195, 0.009, 0.8], 33: [0.062, 0.055, 0.046, 0.35], 36: [0.32, 0.01, 0.022, 0], 37: [0.045, 0.095, 0.028, 0], 38: [0.085, 0.05, 0.025, 0], 39: [0.34, 0.075, 0.07, 0.2],
};
const FROM = { 0: [0, 0.9, 0.05], 1: [1, 1, 0], 2: [2, 1, 0], 3: [3, 1, 0.1], 4: [4, 0.26, 0.9], 5: [5, 0.95, 0.15], 9: [7, 0.36, 0.05], 11: [7, 0.95, 0], 14: [6, 1, 0], 16: [7, 0.95, 0] }; // taken from the wearer's own colours
const ARMS = [[0.20, 0.05, 0.035], [0.12, 0.14, 0.15], [0.10, 0.12, 0.05], [0.20, 0.15, 0.11], [0.13, 0.03, 0.025], [0.07, 0.09, 0.13], [0.06, 0.09, 0.05], [0.18, 0.15, 0.10]];
const shades = new WeakMap();
// one colour for each stuff, worked out once for each person
function tones(pal, emblem) {
  const known = emblem == null && shades.get(pal); if (known) return known;
  const o = new Float32Array(40 * 4); for (const [m, c] of Object.entries(STUFF)) o.set(c, m * 4); for (const [m, [i, k, g]] of Object.entries(FROM)) o.set([pal[i * 3] * k, pal[i * 3 + 1] * k, pal[i * 3 + 2] * k, g], m * 4);
  const a = ARMS[Math.floor(emblem ?? 0) % 8]; o.set([...a, 0], 34 * 4); o.set([...a, 0.3], 25 * 4); if (emblem == null) shades.set(pal, o); return o;
}

const OCT = 'vec3 oct(vec2 e) { vec3 v = vec3(e, 1. - abs(e.x) - abs(e.y)); if (v.z < 0.) v.xy = (1. - abs(v.yx)) * vec2(v.x >= 0. ? 1. : -1., v.y >= 0. ? 1. : -1.); return normalize(v); }';
const LIT = `${HEAD}
in vec3 vP, vN; in vec4 vC; in float vA; in float vG; out vec4 o;
uniform vec3 uEye, uAmbU, uAmbD, uMoonD, uMoonC, uWinC[5], uLanC, uTint; uniform vec4 uCan, uTorch[${TORCHES}], uLan, uWinBox, uWho[11]; uniform vec2 uWinA[5]; uniform vec4 uRay[5]; uniform vec3 uHue[5]; uniform float uExp, uFade, uGrow, uGlow, uRed; uniform int uMoonWin;
const vec3 FIRE = ${FIRE};
vec3 film(vec3 c) { c *= uExp; c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * vec3(1.9, .62, .5), uRed); c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); return sqrt(c); } // stored as a square root, so dark tones keep their steps
// The table top, and the people round it, stand between the candles and whatever is behind them.
float hidden(vec3 p) { vec3 v = p - uCan.xyz; float s = 1.; if (p.y < .93) { float t = (.98 - uCan.y) / v.y; s = smoothstep(1.60, 1.86, length(uCan.xz + v.xz * t)); }
  float r = length(p.xz); if (r > 2.9) { vec2 d = v.xz / length(v.xz); for (int i = 0; i < 11; i++) if (uWho[i].w > 0.) { vec2 q = uWho[i].xz - uCan.xz; float along = dot(q, d); if (along < 0.) continue; float off = abs(q.x * d.y - q.y * d.x), y = uCan.y + v.y * along / length(v.xz); s *= 1. - uWho[i].w * .85 * smoothstep(.34, .20, off + .16 * smoothstep(uWho[i].y - .34, uWho[i].y, y)) * smoothstep(uWho[i].y + .04, uWho[i].y - .06, y); } } return s; }
void main() {
  if (vG > uGrow) discard; vec3 n = normalize(vN), v = normalize(uEye - vP); if (!gl_FrontFacing) n = -n; vec3 a = vC.rgb, d = mix(uAmbD, uAmbU, n.y * .5 + .5) * vA, s = vec3(0.);
  if (length(vP.xz) > 5.2 && vP.y < 1.4) a *= mix(.62, 1., smoothstep(0., 1.4, vP.y));
  #define LAMP(P, C, W, R) { vec3 l = P - vP; float e = dot(l, l); l /= sqrt(e); vec3 c = (C) / (e + R); d += c * clamp((dot(n, l) + W) / (1. + W), 0., 1.) * mix(1., vA, .7); vec3 h = normalize(l + v); s += c / (1. + dot(c, c) * .35) * pow(max(dot(n, h), 0.), 48.) * vC.a * .75 * step(0., dot(n, l)); }
  LAMP(uCan.xyz, FIRE * uCan.w * hidden(vP), .12, .20)
  for (int i = 0; i < ${TORCHES}; i++) { vec3 q = uTorch[i].xyz - vP; if (dot(q, q) < 42.) LAMP(uTorch[i].xyz, FIRE * vec3(1., .92, .85) * uTorch[i].w, .08, .03) }
  if (uLan.w > 0.) LAMP(uLan.xyz, uLanC * uLan.w, .15, .02)
  for (int i = 0; i < 5; i++) { vec3 w = vec3(uWinA[i].x * uWinBox.w, uWinBox.z, -uWinA[i].y * uWinBox.w) - vP; float e = dot(w, w); w /= sqrt(e); float f = max(dot(w, vec3(uWinA[i].x, 0., -uWinA[i].y)), 0.); d += uWinC[i] * f * (max(dot(n, w), 0.) * .85 + .10) * 1.4 / (e + 1.2) * vA; }
  if (uMoonWin >= 0) { vec2 w = uWinA[uMoonWin]; vec3 m = vec3(-w.x, 0., w.y), x = vec3(w.y, 0., w.x); float t = (-(uWinBox.w + .19) - dot(vP, m)) / min(dot(uMoonD, m), -1e-3); vec3 q = vP + uMoonD * t; vec2 u = vec2(dot(q, x) / uWinBox.x, (q.y - uWinBox.z) / uWinBox.y); float in_ = smoothstep(1.08, .92, abs(u.x)) * smoothstep(1.05, .95, abs(u.y)) * step(0., t); d += uMoonC * in_ * max(dot(n, uMoonD), 0.) * vec3(.42, .40, .55) * step(2., length(vP.xz) + 4. * step(.9, vP.y)); }
  for (int i = 0; i < 5; i++) if (uRay[i].w > .01) { vec2 w = uWinA[i]; vec3 m = vec3(-w.x, 0., w.y), x = vec3(w.y, 0., w.x), D = uRay[i].xyz; float t = (-(uWinBox.w + .19) - dot(vP, m)) / min(dot(D, m), -1e-3); vec3 q = vP + D * t; vec2 u = vec2(dot(q, x) / uWinBox.x, (q.y - uWinBox.z) / uWinBox.y); d += uHue[i] * uRay[i].w * 1.9 * smoothstep(1.02, .80, abs(u.x)) * smoothstep(1.02, .86, abs(u.y) + .22 * u.x * u.x * step(0., u.y)) * step(0., t) * max(dot(n, D) + .05, 0.) * max(smoothstep(1.74, 2., length(vP.xz)), smoothstep(1.05, 1.45, vP.y)); }
  if (abs(vC.a - .05) < .012) d += FIRE * (.5 + uCan.w * 1.1) * smoothstep(-.35, .1, vP.y - uCan.y); // wax glows from inside, brightest near the flame
  vec3 c = a * d + s * mix(vec3(.3), a + .1, .6) + uGlow * FIRE * a * 1.4; o = vec4(film(c * uTint), uFade);
}`;
const PROGRAMS = {
  // people, and whatever moves
  moving: [`${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec2 aX; layout(location=2) in vec2 aO; layout(location=3) in uvec4 aS;
uniform mat4 uVP, uM; uniform vec3 uLo, uSize; uniform int uRow; uniform highp sampler2D uBones; uniform vec4 uTone[40], uWave; out vec3 vP, vN; out vec4 vC; out float vA, vG;
${OCT}
vec4 joint(uint b, int k, float right) { vec4 r = texelFetch(uBones, ivec2(int(b) * 3 + k, uRow), 0); return b == 25u || b == 26u ? mix(r, texelFetch(uBones, ivec2(int(b) * 3 + 6 + k, uRow), 0), right) : r; }
void main() { vec3 p = uLo + aP * uSize, n = oct(aO); vG = 0.;
  if (uRow >= 0) { float w = float(aS.w) / 255., right = smoothstep(.055, -.055, p.x); vec4 q = vec4(p, 1.); mat3x4 m; for (int i = 0; i < 3; i++) m[i] = mix(joint(aS.z, i, right), joint(aS.y, i, right), w); p = q * m; n = vec4(n, 0.) * m; } else vG = aX.y;
  if (uWave.x > 0.) { float d = uLo.y + uSize.y - p.y, t = uWave.y, k = uWave.x * d * d; p.z += k * (.030 * sin(p.x * 7. + d * 3. - t * 1.7 + uWave.z) + .050 * sin(d * 5.2 - t * 2.3 + uWave.z * 2.) + uWave.w * .28); }
  vec4 q = uM * vec4(p, 1.); vP = q.xyz; vN = mat3(uM) * n; vC = uTone[aS.x]; vA = aX.x; gl_Position = uVP * q; }`, LIT],
  // everything that never moves, joined into one
  still: [`${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; uniform mat4 uVP; out vec3 vP, vN; out vec4 vC; out float vA, vG;
void main() { vP = aP; vN = aN.xyz; vA = aN.w * .5 + .5; vC = vec4(aC.rgb * aC.rgb, aC.a); vG = 0.; gl_Position = uVP * vec4(aP, 1.); }`, LIT],
  glass: [`${HEAD}
uniform mat4 uVP, uM; uniform vec4 uWinBox; out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; vU = q * vec2(.5, -.5) + .5; gl_Position = uVP * (uM * vec4(q.x * uWinBox.x, uWinBox.z + q.y * uWinBox.y, .03, 1.)); }`, `${HEAD}
in vec2 vU; out vec4 o; uniform vec4 uWinBox, uState; uniform vec3 uSky, uMoonC, uTint; uniform float uExp, uRed, uMoon; uniform sampler2D uPane;
void main() { vec2 q = (vU * 2. - 1.) * uWinBox.xy; float w = uWinBox.x * .955, r = w * 2.1, top = uWinBox.y * .985, rise = sqrt(r * r - (r - w) * (r - w)), y = -q.y; if (abs(q.x) > w || y < -top || (y > top - rise && length(vec2(abs(q.x) + r - w, y - top + rise)) > r)) discard;
  vec4 t = texture(uPane, vU); vec3 L = uSky * uState.x * (1. + .3 * max(0., .5 - vU.y)) + uMoonC * uMoon * .05 + vec3(1., .80, .56) * uState.y * (.62 + .75 * smoothstep(.95, .05, vU.y)) + vec3(1., .85, .6) * uState.z, c = mix(vec3(.012, .017, .034), pow(t.rgb, vec3(1.75)) * 1.45 * L * 1.25, t.a); c *= uExp * uTint; c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); o = vec4(sqrt(c), 1.); }`],
  // daylight slanting in through the windows that held, between the walls and the people
  beam: [`${HEAD}
uniform vec3 uCX, uCY, uCZ; uniform vec2 uTan, uShift; out vec3 vD; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vD = -uCZ + uCX * (q.x + uShift.x) * uTan.x + uCY * (q.y + uShift.y) * uTan.y; gl_Position = vec4(q, 0., 1.); }`, `${HEAD}
in vec3 vD; out vec4 o; uniform vec3 uEye, uHue[5]; uniform vec2 uWinA[5]; uniform vec4 uWinBox, uRay[5];
void span(float a, float b, inout float lo, inout float hi) { if (abs(b) < 1e-5) { if (abs(a) > 1.) hi = -1.; return; } float p = (-1. - a) / b, q = (1. - a) / b; lo = max(lo, min(p, q)); hi = min(hi, max(p, q)); }
void main() { vec3 d = normalize(vD), s = vec3(0.); float end = min(d.y < 0. ? uEye.y / -d.y : 30., 9.); float top = (uEye.y - .97) / max(-d.y, 1e-3); if (length((uEye + d * top).xz) < 1.76) end = min(end, top); // the table is in front of whatever shines behind it
  for (int i = 0; i < 5; i++) if (uRay[i].w > .01) { vec3 D = uRay[i].xyz, n = vec3(-uWinA[i].x, 0., uWinA[i].y), x = vec3(uWinA[i].y, 0., uWinA[i].x); float k = dot(D, n), t0 = (-(uWinBox.w + .19) - dot(uEye, n)) / k, t1 = -dot(d, n) / k, lo = 0., hi = end; span((dot(uEye, x) + dot(D, x) * t0) / uWinBox.x, (dot(d, x) + dot(D, x) * t1) / uWinBox.x, lo, hi); span((uEye.y + D.y * t0 - uWinBox.z) / uWinBox.y, (d.y + D.y * t1) / uWinBox.y, lo, hi); if (t1 > 0.) lo = max(lo, -t0 / t1); else hi = min(hi, -t0 / min(t1, -1e-5)); if (hi > lo) { float f = 0.; for (int q = 0; q < 4; q++) { vec3 p = uEye + d * mix(lo, hi, (float(q) + .5) / 4.); f += max(smoothstep(1.74, 2., length(p.xz)), smoothstep(1.05, 1.45, p.y)) * exp(-.12 * max(0., t0 + t1 * mix(lo, hi, (float(q) + .5) / 4.))) * .25; } s += uHue[i] * uRay[i].w * (hi - lo) * f * smoothstep(0., .5, hi - lo) * .085; } }
  o = vec4(sqrt(s), 1.) * step(.0001, s.r + s.g + s.b); }`],
  // flames, their glow, and falling glass: soft round lights
  spark: [`${HEAD}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; uniform mat4 uVP; uniform vec3 uCX, uCY; out vec2 vQ; out vec4 vB;
void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; vQ = q; vB = aB; vec4 p = uVP * vec4(aA.xyz + uCX * q.x * aA.w + uCY * q.y * aA.w * aB.w, 1.); gl_Position = aA.w > 0. ? p : vec4(0., 0., 2., 1.); }`, `${HEAD}
in vec2 vQ; in vec4 vB; out vec4 o; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float k = (exp(-r * 3.2) - .0408) * 1.04; o = vec4(vB.rgb * k, 0.); }`],
  // out of focus: every point spread over a disc, as a lens would
  soft: [`${HEAD}
out vec2 vU; void main() { vec2 q = vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1.; vU = q * .5 + .5; gl_Position = vec4(q, 0., 1.); }`, `${HEAD}
in vec2 vU; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform float uTime;
void main() { vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 48; i++) { float r = sqrt((float(i) + .5) / 48.), t = float(i) * 2.39996; vec3 s = texture(uA, vU + vec2(cos(t), sin(t)) * r * uPx).rgb; s *= s; float k = 1. + 2.4 * dot(s, vec3(.3, .5, .2)); c += s * k; w += k; } c /= w; vec2 q = vU - .5; c *= 1. - .5 * smoothstep(.10, .60, dot(q, q) * 1.3);
  c = pow(c, vec3(.4545)); c += (fract(52.9829 * fract(dot(gl_FragCoord.xy + uTime, vec2(.06711, .00584)))) - .5) * .012; o = vec4(c, 1.); }`],
};

export class Veil {
  constructor(canvas) {
    this.canvas = canvas; const gl = (this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })); if (!gl) throw new Error('no WebGL 2');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost?.(); }); this.para = gl.getExtension('KHR_parallel_shader_compile'); this.progs = {}; this.meshes = {}; this.rows = 12; this.scale = 1; this.empty = gl.createVertexArray();
  }
  async build() {
    const gl = this.gl; for (const [name, src] of Object.entries(PROGRAMS)) { const p = gl.createProgram(), shaders = src.map((s, i) => { const q = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(p, q); return q; }); gl.linkProgram(p); this.progs[name] = { p, u: {}, shaders }; }
    gl.flush(); for (const [name, g] of Object.entries(this.progs)) { while (this.para && !gl.isContextLost() && !gl.getProgramParameter(g.p, this.para.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16)); if (!gl.getProgramParameter(g.p, gl.LINK_STATUS)) throw new Error(`${name}: ${g.shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')}`); const n = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const { name: k } = gl.getActiveUniform(g.p, i); g.u[k.replace('[0]', '')] = gl.getUniformLocation(g.p, k); } }
    this.bones = new Float32Array(WIDE * this.rows * 4); const t = (this.boneTex = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WIDE, this.rows); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    this.sparks = new Float32Array(400 * 8); this.sparkVao = gl.createVertexArray(); this.sparkB = gl.createBuffer(); gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkB); gl.bufferData(gl.ARRAY_BUFFER, this.sparks.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  }
  load(buffer, meta) {
    const gl = this.gl, bytes = meta.verts * 16, vb = gl.createBuffer(), ib = gl.createBuffer(); this.raw = { v: new DataView(buffer, 0, bytes), i: new Uint16Array(buffer.slice(bytes)) }; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buffer, 0, bytes), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.raw.i, gl.STATIC_DRAW);
    for (const [k, m] of Object.entries(meta.meshes)) this.meshes[k] = { ...m, vao: this.wire(vb, ib, m.v * 16), at: m.i * 2 };
    { const n = 2 * 9, b = new ArrayBuffer(n * 16), v = new DataView(b), ix = []; for (let i = 0; i < n; i++) { v.setUint16(i * 16, (i % 2) * 65535, true); v.setUint16(i * 16 + 2, ((i >> 1) / 8) * 65535, true); v.setUint8(i * 16 + 6, 255); v.setUint8(i * 16 + 12, 34); if (i < n - 2 && !(i % 2)) ix.push(i, i + 1, i + 3, i, i + 3, i + 2); } const q = gl.createBuffer(), e = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); const vao = this.wire(q, e, 0); this.meshes.banner = { vao, lo: [-0.31, -1.5, 0], size: [0.62, 1.5, 0.001], count: ix.length, at: 0 }; this.meshes.card = { vao, lo: [-0.0425, -0.0675, 0], size: [0.085, 0.135, 0.001], count: ix.length, at: 0, paper: true }; }
    for (const [name, m] of Object.entries(batSculptures(29, 5))) { const q = gl.createBuffer(), e = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, m.corners, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW); this.meshes[name] = { vao: this.wire(q, e, 0), lo: m.lo, size: m.size, count: m.index.length, at: 0 }; }
  }
  wire(vb, ib, at) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 16, at); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 16, at + 6); gl.vertexAttribPointer(2, 2, gl.SHORT, true, 16, at + 8); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 16, at + 12); gl.bindVertexArray(null); return vao; }
  // The room never changes, so its hundred and fifty pieces are set in place once and drawn as one.
  join(items) {
    const gl = this.gl, R = this.raw, list = items.filter((i) => this.meshes[i.mesh]); let nv = 0, ni = 0; for (const i of list) { const m = this.meshes[i.mesh]; nv += m.verts; ni += m.count; } const V = new ArrayBuffer(nv * 20), f = new Float32Array(V), b = new Int8Array(V), c = new Uint8Array(V), I = new Uint32Array(ni); let v = 0, k = 0;
    for (const it of list) {
      const g = this.meshes[it.mesh], M = it.m, tone = tones(it.pal, it.emblem ?? 0), s = Math.hypot(M[0], M[1], M[2]), glow = it.glow ?? 0; for (let i = 0; i < g.count; i++) I[k++] = R.i[g.i + i] + v;
      for (let i = 0; i < g.verts; i++, v++) { const o = (g.v + i) * 16, x = g.lo[0] + (R.v.getUint16(o, true) / 65535) * g.size[0], y = g.lo[1] + (R.v.getUint16(o + 2, true) / 65535) * g.size[1], z = g.lo[2] + (R.v.getUint16(o + 4, true) / 65535) * g.size[2]; f[v * 5] = M[0] * x + M[4] * y + M[8] * z + M[12]; f[v * 5 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; f[v * 5 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
        let a = R.v.getInt16(o + 8, true) / 32767, e = R.v.getInt16(o + 10, true) / 32767, n = 1 - Math.abs(a) - Math.abs(e); if (n < 0) { const q = a; a = (1 - Math.abs(e)) * (q >= 0 ? 1 : -1); e = (1 - Math.abs(q)) * (e >= 0 ? 1 : -1); } const l = 126 / (Math.hypot(a, e, n) * s); b[v * 20 + 12] = (M[0] * a + M[4] * e + M[8] * n) * l; b[v * 20 + 13] = (M[1] * a + M[5] * e + M[9] * n) * l; b[v * 20 + 14] = (M[2] * a + M[6] * e + M[10] * n) * l; b[v * 20 + 15] = (R.v.getUint8(o + 6) / 255) * 254 - 127;
        const t = R.v.getUint8(o + 12) * 4, lift = 1 + glow * 3; for (let q = 0; q < 3; q++) c[v * 20 + 16 + q] = Math.min(255, Math.sqrt(tone[t + q] * lift) * 255); c[v * 20 + 19] = tone[t + 3] * 255; } }
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 12); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16); gl.bindVertexArray(null); this.room = { vao, count: ni }; this.raw = null;
  }
  image() { return null; }
  glass(panes) { this.panes = panes.map((c) => { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; }); panes.forEach((c, i) => this.reglass(i, c)); }
  reglass(i, canvas) { const gl = this.gl; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, this.panes[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  shards(verts) { this.bits = new Map(); for (let i = 0; i < verts.length; i += 7) if (!this.bits.has(verts[i + 6])) this.bits.set(verts[i + 6], Math.max(0.018, Math.hypot(verts[i], verts[i + 1]))); }

  // The page is drawn at a third of its size, spread out, and stretched back: nothing in it is meant to be sharp.
  resize(w, h) {
    const W = Math.max(8, Math.round(w / 3)), H = Math.max(8, Math.round(h / 3)), gl = this.gl; if (this.W === W && this.H === H) return; this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; this.per = W / w; for (const t of this.old ?? []) t(); this.sw = Math.round(w / 2); this.sh = Math.round(h / 2);
    const ms = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES)?.[0] ?? 0), fb = (this.fb = gl.createFramebuffer()), rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.RGBA8, this.sw, this.sh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.DEPTH_COMPONENT16, this.sw, this.sh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
    const t = (this.flat = gl.createTexture()), ff = (this.ff = gl.createFramebuffer()); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, this.sw, this.sh); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, ff); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    this.old = [() => { gl.deleteFramebuffer(fb); gl.deleteFramebuffer(ff); gl.deleteRenderbuffer(rc); gl.deleteRenderbuffer(rd); gl.deleteTexture(t); }];
  }
  use(name) { const g = this.progs[name]; this.gl.useProgram(g.p); return g.u; }
  lights(u, s) { const gl = this.gl; gl.uniformMatrix4fv(u.uVP, false, s.cam.vp); gl.uniform3fv(u.uEye, s.cam.eye); gl.uniform3fv(u.uAmbU, s.ambU); gl.uniform3fv(u.uAmbD, s.ambD); gl.uniform4fv(u.uCan, s.candle); gl.uniform4fv(u.uTorch, s.torches); gl.uniform4fv(u.uLan, s.lantern); gl.uniform3fv(u.uLanC, s.lanternC); gl.uniform3fv(u.uWinC, s.winC); gl.uniform2fv(u.uWinA, s.winA); gl.uniform4fv(u.uWinBox, s.winBox); gl.uniform3fv(u.uMoonD, s.moonD); gl.uniform3fv(u.uMoonC, s.moonC); gl.uniform1i(u.uMoonWin, s.moonWin); gl.uniform1f(u.uExp, s.exposure); gl.uniform1f(u.uRed, s.red); gl.uniform3fv(u.uTint, s.tint); gl.uniform4fv(u.uWho, s.who); gl.uniform4fv(u.uRay, s.rays); gl.uniform3fv(u.uHue, SUNLIT); }
  draw(s) {
    const gl = this.gl, c = s.cam; if (this.lost) return; if (!this.room) this.join(s.still);
    gl.bindTexture(gl.TEXTURE_2D, this.boneTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, this.rows, gl.RGBA, gl.FLOAT, this.bones);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.sw, this.sh); gl.clearColor(0.03, 0.03, 0.045, 1); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0);
    let u = this.use('still'); this.lights(u, s); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uGrow, 1); gl.uniform1f(u.uGlow, 0); gl.bindVertexArray(this.room.vao); gl.drawElements(gl.TRIANGLES, this.room.count, gl.UNSIGNED_INT, 0);
    if ([3, 7, 11, 15, 19].some((i) => s.rays[i] > 0.01)) { u = this.use('beam'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.uniform3fv(u.uEye, c.eye); gl.uniform3fv(u.uCX, c.x); gl.uniform3fv(u.uCY, c.y); gl.uniform3fv(u.uCZ, c.z); gl.uniform2f(u.uTan, c.tx, c.ty); gl.uniform2f(u.uShift, c.sx, c.sy); gl.uniform2fv(u.uWinA, s.winA); gl.uniform4fv(u.uWinBox, s.winBox); gl.uniform4fv(u.uRay, s.rays); gl.uniform3fv(u.uHue, SUNLIT); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
    u = this.use('moving'); this.lights(u, s); gl.uniform1i(u.uBones, 0); let pal = null, ghost = false;
    for (const it of s.items) { const m = this.meshes[it.mesh]; if (!m) continue; const fade = it.fade ?? 1; if (fade < 0.02) continue; if (fade < 1 !== ghost) { ghost = fade < 1; if (ghost) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); }
      if (it.pal !== pal || it.emblem != null) { gl.uniform4fv(u.uTone, tones(it.pal, it.emblem)); pal = it.emblem != null ? null : it.pal; } gl.uniformMatrix4fv(u.uM, false, it.m); gl.uniform3fv(u.uLo, m.lo); gl.uniform3fv(u.uSize, m.size); gl.uniform1i(u.uRow, it.row ?? -1); gl.uniform4fv(u.uWave, it.wave ?? NONE); gl.uniform1f(u.uFade, fade); gl.uniform1f(u.uGrow, it.grow ?? 1); gl.uniform1f(u.uGlow, (it.glow ?? 0) + (m.paper ? 0.5 : 0)); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, m.at); }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); u = this.use('glass'); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform4fv(u.uWinBox, s.winBox); gl.uniform3fv(u.uSky, s.sky); gl.uniform3fv(u.uMoonC, s.moonC); gl.uniform1f(u.uExp, s.exposure); gl.uniform3fv(u.uTint, s.tint); gl.uniform1i(u.uPane, 0); for (const w of s.windows) { gl.bindTexture(gl.TEXTURE_2D, this.panes[w.i]); gl.uniformMatrix4fv(u.uM, false, w.m); gl.uniform4fv(u.uState, w.state); gl.uniform1f(u.uMoon, w.i === s.moonWin ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    // lights of every kind, added on top
    const d = this.sparks; let n = 0; const put = (p, r, col, tall = 1) => { if (n < 400) d.set([p[0], p[1], p[2], r, col[0], col[1], col[2], tall], n++ * 8); };
    for (const f of s.flames) { const life = f.f[1] * f.f[2], r = f.at[3], p = [f.at[0], f.at[1] + r * 0.8, f.at[2]]; if (life < 0.05) continue; if (f.big) { put(p, r * 1.9, [1.5 * life, 0.80 * life, 0.24 * life], 1.45); put(p, r * 6.5, [0.42 * life, 0.18 * life, 0.05 * life]); } else { put(p, Math.max(r * 1.15, 0.026), [1.9 * life, 1.25 * life, 0.55 * life], 1.5); put(p, r * 7, [0.40 * life, 0.19 * life, 0.06 * life]); } }
    if (s.shards && this.bits) for (const [i, r] of this.bits) { if (n > 380) break; const o = i * 8; if (s.shards[o + 3] > 0.5) put([s.shards[o], s.shards[o + 1], s.shards[o + 2]], r * 0.9, HUES[i % HUES.length]); }
    if (n) { u = this.use('spark'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3fv(u.uCX, c.x); gl.uniform3fv(u.uCY, c.y); gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); gl.depthMask(true); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.ff); gl.blitFramebuffer(0, 0, this.sw, this.sh, 0, 0, this.sw, this.sh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    u = this.use('soft'); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); gl.bindVertexArray(this.empty); gl.bindTexture(gl.TEXTURE_2D, this.flat); gl.uniform1i(u.uA, 0); const r = (this.focus ?? 9) / 2; gl.uniform2f(u.uPx, r / this.sw, r / this.sh); gl.uniform1f(u.uTime, s.time * 61); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
// the colour each window throws, once the day is behind it
const SUNLIT = new Float32Array([0.66, 0.70, 0.92, 0.98, 0.90, 0.68, 1.0, 0.66, 0.60, 0.76, 0.64, 0.94, 0.62, 0.88, 0.74]); // warm daylight with a breath of each window's glass
const NONE = new Float32Array(4), HUES = [[0.30, 0.06, 0.05], [0.05, 0.09, 0.32], [0.28, 0.18, 0.05], [0.05, 0.20, 0.12], [0.20, 0.07, 0.26], [0.22, 0.24, 0.28]];
