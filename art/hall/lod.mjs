// Lighter versions of every sculpture, for when it stands too far off for the difference to show.   npm i --no-save meshoptimizer && node lod.mjs
// They use the corners bake.py made and only need new lists of triangles. Each level may stray from the true shape by so many metres, and hall.js
// picks the lightest one whose straying comes to less than a dot on the screen.
import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const { MeshoptSimplifier: S } = await import(pathToFileURL(createRequire(process.env.MODULES ? `${process.env.MODULES}/x.js` : import.meta.url).resolve('meshoptimizer')));
await S.ready; S.useExperimentalFeatures = true;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/3d'), meta = JSON.parse(readFileSync(`${OUT}/hall.json`)), raw = readFileSync(`${OUT}/hall.bin`), LEVELS = [0.0007, 0.0018, 0.0045, 0.011];
const index = new Uint16Array(raw.buffer.slice(raw.byteOffset + meta.verts * 16, raw.byteOffset + meta.verts * 16 + meta.indices * 2)), lists = [], meshes = {}, sum = [0, 0, 0, 0, 0]; let at = 0;
const oct = (x, y) => { let z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
for (const [name, m] of Object.entries(meta.meshes)) {
  const n = m.verts, P = new Float32Array(n * 3), A = new Float32Array(n * 8), lock = new Uint8Array(n), kind = new Uint8Array(n), ix = Uint32Array.from(index.subarray(m.i, m.i + m.count)); sum[0] += m.count / 3;
  for (let i = 0; i < n; i++) { const o = (m.v + i) * 16; for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + (raw.readUInt16LE(o + k * 2) / 65535) * m.size[k]; A.set([...oct(raw.readInt16LE(o + 8) / 32767, raw.readInt16LE(o + 10) / 32767), raw[o + 6] / 255, raw[o + 7] / 255, raw[o + 13] / 8, raw[o + 14] / 8, raw[o + 15] / 255], i * 8); kind[i] = raw[o + 12]; }
  // where two materials meet, or two bones that don't, nothing may move
  const trim = (i) => kind[i] === 1 && A[i * 8 + 4] > 0.5; for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = ix.subarray(t, t + 3); if (kind[a] !== kind[b] || kind[b] !== kind[c] || trim(a) !== trim(b) || trim(b) !== trim(c)) lock[a] = lock[b] = lock[c] = 1; }
  // and a face keeps all of its eyes, brows, nose and mouth: that is where people look
  const face = /^p\d$/.test(name); let kept = 0; if (face) for (let i = 0; i < n; i++) { const x = Math.abs(P[i * 3]), y = P[i * 3 + 1] - 1.428, z = P[i * 3 + 2] - 0.022; if (kind[i] === 12 || kind[i] === 39 || (z > 0.035 && ((y > -0.018 && y < 0.032 && x < 0.052) || (y > -0.094 && y <= -0.018 && x < 0.034)))) { lock[i] = 1; kept++; } }
  // how many metres of straying a change of direction, of shading, of trim or of bone counts for: stone must not change its shading at all
  const stone = /^(bay|column|rib|web|table|floor)/.test(name), bend = stone ? 0.004 : /^(candle|sleeve|goblet|p\d)/.test(name) ? 0.008 : 0.0055, scale = S.getScale(P, 3), W = [bend, bend, bend, stone ? 0.035 : 0.006, 0.006, 0.0015, 0.0015, 0.0015].map((w) => w / scale), levels = []; let from = ix;
  for (const e of LEVELS) { if (e > 0.002 && /^(candle|sleeve|goblet|wine)/.test(name)) { levels.push(null); continue; } /* smooth things that catch the light give themselves away */ const [got, err] = S.simplifyWithAttributes(from, P, 3, A, 8, W, lock, 0, e, ['ErrorAbsolute']); if (got.length > from.length * (face ? 0.75 : 0.8)) { levels.push(null); continue; } levels.push([got.length, at, +err.toFixed(5)]); lists.push(Uint16Array.from(got)); at += got.length; from = got; }
  LEVELS.forEach((_, k) => { let q = k; while (q >= 0 && !levels[q]) q--; sum[k + 1] += (q < 0 ? m.count : levels[q][0]) / 3; }); meshes[name] = levels; if (process.argv[2] === '-v') console.log(name.padEnd(12), m.count / 3, levels.map((l) => l && l[0] / 3), face ? `${kept} of ${n} corners kept for the face` : '');
}
const data = Buffer.concat(lists.map((l) => Buffer.from(l.buffer))), made = createHash('sha1').update(data).digest('hex').slice(0, 10);
writeFileSync(`${OUT}/hall-lod.bin`, data); writeFileSync(`${OUT}/hall-lod.json`, JSON.stringify({ made, of: meta.made, strays: LEVELS, meshes })); console.log('triangles at each level', sum.map(Math.round), Math.round(data.length / 1024), 'KB');
