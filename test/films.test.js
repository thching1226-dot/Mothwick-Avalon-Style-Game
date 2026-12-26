import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { start } from '../server.js';
import './stage.mjs'; // so that the page's own addresses can be read here

const { clipFor } = await import('/clips.js'), { ENTER } = await import('/gate.js'), { batParts, batPose } = await import('/bats.js');

const at = (p) => new URL(`../public/${p}`, import.meta.url);
const sounds = JSON.parse(readFileSync(at('sound/effects.json')));
const FILMS = [
  ...[1, 2, 3, 4, 5].flatMap((window) => ['held', 'broken'].map((result) => clipFor('window', { window, result }))),
  ...[2, 3, 4].map((thorns) => clipFor('noCandles', { thorns })), 'glazierSafe', 'glazierFound',
  ...[1, 2, 3].flatMap((a) => [2, 3, 4].flatMap((b) => [3, 4, 5].map((c) => [c, a, b]))).filter(([c, a, b]) => a < b && b < c).map((windows) => clipFor('threeBroken', { windows })),
  'gate-tall', 'gate-wide', // the walk in, for a phone and for a wide screen
];

test('there is a film for every way a night or a game can go, and nothing extra', () => {
  assert.equal(new Set(FILMS).size, 27);
  const there = readdirSync(at('film')).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)).sort();
  assert.deepEqual(there, [...FILMS].sort());
});

test('each film is small, ready to play from the start, and its sounds exist and come in order', () => {
  for (const name of FILMS) {
    const raw = readFileSync(at(`film/${name}.mp4`)), about = JSON.parse(readFileSync(at(`film/${name}.json`)));
    assert.ok(raw.length > 100_000 && raw.length < 6_500_000, `${name} is ${(raw.length / 1e6).toFixed(1)} MB`);
    assert.ok(raw.indexOf('moov') < raw.indexOf('mdat'), `${name} keeps its index at the front`);
    assert.ok(about.title > 0 && about.title <= about.length, `${name} names itself before it ends`);
    let last = 0; for (const c of about.cues) { assert.ok(c.t >= last && c.t <= about.length + 0.1, `${name} has a sound out of order at ${c.t}`); last = c.t; assert.ok(sounds[c.name] ?? sounds[c.name + '0'], `${name} asks for a sound called ${c.name}`); }
  }
});

test('a phone can ask for a film a piece at a time', async (t) => {
  const server = await start({ port: 0 }), url = `http://localhost:${server.port}/film/window-1-held.mp4`, size = statSync(at('film/window-1-held.mp4')).size; t.after(() => server.stop());
  const all = await fetch(url); assert.equal(all.headers.get('content-type'), 'video/mp4'); assert.equal(all.headers.get('accept-ranges'), 'bytes'); assert.equal((await all.arrayBuffer()).byteLength, size);
  const bit = await fetch(url, { headers: { Range: 'bytes=0-1' } }); assert.equal(bit.status, 206); assert.equal(bit.headers.get('content-range'), `bytes 0-1/${size}`); assert.equal((await bit.arrayBuffer()).byteLength, 2);
  const tail = await fetch(url, { headers: { Range: `bytes=${size - 10}-` } }); assert.equal((await tail.arrayBuffer()).byteLength, 10);
  const last = await fetch(url, { headers: { Range: 'bytes=-7' } }); assert.equal((await last.arrayBuffer()).byteLength, 7);
  assert.equal((await fetch(url, { headers: { Range: `bytes=${size + 5}-` } })).status, 416);
  assert.match((await fetch(url)).headers.get('content-security-policy'), /media-src 'self' blob:/);
});

test('the walk in takes about five seconds, and the doors, the footsteps and the next page keep time with it', () => {
  for (const name of ['gate-tall', 'gate-wide']) { const { length, lands } = JSON.parse(readFileSync(at(`film/${name}.json`))); assert.ok(length > 4.9 && length < 5.6, `${name} lasts ${length} s`); assert.ok(Math.abs(lands - ENTER.lands) < 0.03, 'the doors hit the wall when the page thinks they do'); assert.ok(ENTER.page < length && Math.abs(length - ENTER.done) < 0.1); }
  assert.ok(Math.abs(sounds.gate[1] - ENTER.done) < 0.1, 'and the sound is as long as the film'); assert.ok(ENTER.lands < 2.6 && ENTER.page > 4, 'nobody sees the table the moment the doors open');
});

test('a bat flies: it goes nowhere in a jump, its wings beat, and they stay joined to it', () => {
  const b = { from: 0, takes: 4, beat: 8, phase: 1, size: 1, path: [[0, 2, -4], [0.6, 2.4, -2.5], [-0.8, 2.1, -1], [1.2, 1.9, 0.5], [0, 2.6, 2.5]] }; let was = null; const flaps = [];
  for (let t = 0; t < 4; t += 1 / 60) {
    const q = batPose(b, t), parts = batParts(b, t); assert.ok(was === null || Math.hypot(...q.p.map((x, i) => x - was[i])) < 0.12, `it jumps at ${t.toFixed(2)} s`); was = [...q.p]; flaps.push(q.flap);
    for (const d of [q.x, q.y, q.z]) assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-6);
    assert.deepEqual(parts.map((x) => x[0]), ['batBody', 'batArm', 'batHand', 'batArm', 'batHand']); for (const k of [1, 3]) assert.ok(Math.abs(Math.hypot(...parts[k + 1][4].map((x, i) => x - parts[k][4][i])) - 0.15) < 1e-6, 'the outer wing hangs on the inner');
  }
  assert.ok(Math.max(...flaps) > 1 && Math.min(...flaps) < -0.6);
});

test('the page has every picture its gate is made of', () => { for (const f of ['gate-tall', 'gate-tall-high', 'gate-wide', 'gate-wide-high', 'torch']) assert.ok(existsSync(at(`art/${f}.webp`)), f); });
test('the gate is fetched ahead under the very addresses the page then draws it from', () => { // a browser keeps a picture for a day: when one is painted afresh, its address has to change in both places
  const drawn = [...readFileSync(at('style.css'), 'utf8').matchAll(/url\(\/art\/gate-(?:tall|wide)(-high)?\.webp(\?\d+)?\)/g)].map((m) => m[2]), ahead = [...readFileSync(at('app.js'), 'utf8').matchAll(/gateFilm\(\)\}(?:-high)?\.webp(\?\d+)?/g)].map((m) => m[1]);
  assert.equal(drawn.length, 4); assert.equal(ahead.length, 2); assert.equal(new Set([...drawn, ...ahead]).size, 1); assert.ok(drawn[0]);
});
