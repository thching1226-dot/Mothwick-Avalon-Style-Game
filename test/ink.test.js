import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import './stage.mjs';

const at = (p) => new URL(`../public/${p}`, import.meta.url), { ink, pots } = await import('/ink.js'), { makeBoard } = await import('/board.js');

test('every mark on the votes sheet is one that has been drawn, and no two of a kind are alike', () => {
  let page = ''; const was = globalThis.document; globalThis.document = { createElement: () => ({ set innerHTML(v) { page = v; } }), body: { append() {} } }; pots(); globalThis.document = was;
  const ids = new Map([...page.matchAll(/id="([\w-]+)"[^>]*><path d="([^"]+)"/g)].map((m) => [m[1], m[2]])); assert.equal(new Set(ids.values()).size, ids.size); assert.ok(![...ids.values()].some((d) => /NaN|undefined/.test(d)));
  for (const kind of ['tick', 'cross', 'ring', 'line', 'blot']) for (let n = -3; n < 60; n++) assert.ok(ids.has(ink(kind, n).match(/#([\w-]+)/)[1]), `${kind} ${n}`);
});

const seats = ['a', 'b', 'c', 'd', 'e'], S = { code: 'ABCD', players: seats.map((id) => ({ id, name: id.toUpperCase(), online: true })), control: true, limits: { min: 5, max: 10 } };
const board = makeBoard({ ink, esc: (x) => x, nameOf: (i) => i.toUpperCase(), listed: (x) => x.join(', '), plural: (n, w) => `${n} ${w}`, btn: () => '', picture: () => '', standIns: () => '', cap: (x) => x, omenNote: () => '', why: () => '' });
const windows = (votes) => Array.from({ length: 5 }, (_, i) => ({ size: 2, needs: 1, result: null, proposals: i ? [] : [{ leader: 'a', party: ['a', 'b'], votes, yes: 3, no: 2, approved: true }], party: ['a', 'b'] }));

test('the sheet on the big screen shows each vote, who was on the guard and who led, and hides what incense hid', () => {
  const g = { phase: 'voteResult', window: 0, seats, leader: 'a', picks: ['a', 'b'], candles: { left: 5, total: 5 }, waiting: [], windows: windows({ a: true, b: true, c: true, d: false, e: false }) }, draw = (w, tally) => board.hall({ ...S, game: { ...g, windows: w } }, 'k', w, { up: () => tally, tally, told: true, votes: true }).stage;
  const open = draw(g.windows, true); assert.equal(open.match(/aria-label="Send/g).length, 3); assert.equal(open.match(/aria-label="Hold/g).length, 2); assert.equal(open.match(/, on the guard/g).length, 2); assert.equal(open.match(/, leading"/g).length, 1);
  assert.ok(!/aria-label="(Send|Hold)/.test(draw(g.windows, false)), 'nothing is written down before the votes have been turned over'); assert.equal(draw(windows(null), true).match(/aria-label="Hidden/g).length, 5);
});

test('on the big screen a gold edge means one thing: this person has answered', () => {
  const g = { phase: 'vote', window: 0, seats, leader: 'a', picks: ['a', 'b'], candles: { left: 5, total: 5 }, waiting: ['c', 'd'], windows: windows(null).map((w) => ({ ...w, proposals: [] })) }, tags = board.hall({ ...S, game: g }, 'k', g.windows, { up: () => false, tally: false, told: false }).tags;
  for (const id of seats) { const cls = tags.match(new RegExp(`class="tag ([^"]*)" data-key="${id}"`))[1]; assert.equal(/\bdone\b/.test(cls), !g.waiting.includes(id), id); } assert.equal(tags.match(/class="shield"/g).length, 2);
});

test('the parchment, the seals and the handwriting are all here', () => { for (const f of ['art/parchment.webp', 'art/seal-held.webp', 'art/seal-broken.webp', 'fonts/meddon.woff2', 'fonts/meddon-LICENSE.txt', 'art/bricks.webp']) assert.ok(existsSync(at(f)), f); });
test('no sheet or page can say how a window did before the window has', () => { const app = readFileSync(at('app.js'), 'utf8'); assert.match(app, /function log\(\) \{\s+const g = S\.game, rows = windowsNow\(g\)/); assert.match(app, /const shown = windowsNow\(g\);/); });
