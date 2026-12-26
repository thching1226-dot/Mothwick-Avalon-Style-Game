// Runs the hall with nobody watching: no window, no graphics, just the people and the things.
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register(`data:text/javascript,${encodeURIComponent(`const root = ${JSON.stringify(new URL('../public', import.meta.url).href)};
export const resolve = (s, c, next) => (s.startsWith('/') ? { url: root + s, shortCircuit: true } : next(s, c));
export async function load(u, c, next) { if (!u.startsWith(root)) return next(u, c); const { readFile } = await import('node:fs/promises'); return { format: 'module', source: await readFile(new URL(u)), shortCircuit: true }; }`)}`);
globalThis.document ??= { createElement: () => ({ setAttribute() {}, remove() {}, getContext: () => null }) };
globalThis.devicePixelRatio ??= 1;
const { Hall } = await import('/hall/hall.js');
export const meta = JSON.parse(readFileSync(new URL('../public/3d/hall.json', import.meta.url)));

export function stage({ code = 'TEST' } = {}) {
  const hall = new Hall({ prepend() {}, clientWidth: 1440, clientHeight: 900 });
  hall.meta = meta; hall.gfx = { bones: new Float32Array(87 * 12 * 4), reglass() {}, shards() {} }; hall.glass = Array(5).fill({}); hall.panes = Array(5).fill([]); hall.furnish(); hall.w = 1440; hall.h = 900; hall.ready = true;
  hall.smash = (i, sudden) => { const q = hall.wins[i]; q.broken = 1; q.grow = 1; void sudden; };
  hall.code = code; return hall;
}
export const go = (hall, s, each, every = 0.2, step = 1 / 60) => { let due = 0; for (let t = 0; t < s; t += step) { hall.tick(step); if (each && (due -= step) <= 0) { due = every; each(hall); } } };
export const room = (n, code = 'TEST') => ({ code, players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, online: true })), game: null });
export const game = (S, phase, o = {}) => ({ phase, seats: S.players.map((p) => p.id), leader: 'p3', window: 0, windows: Array.from({ length: 5 }, () => ({ result: null, party: [], proposals: [], size: 3 })), candles: { total: 5, left: 5 }, picks: [], waiting: [], lantern: null, ...o });

// Every kind of moment, one after another, for a table of n.
export function everything(n, code, each, every, step) {
  const S = room(n, code), hall = stage(), ids = S.players.map((p) => p.id), V = Object.fromEntries(ids.map((id, i) => [id, i % 3 !== 1])), team = [ids[1], ids[n - 2], ids[Math.floor(n / 2)]], see = (name) => (h) => each(h, name), lamp = (holder, lights = []) => ({ holder, lights });
  const play = (name, g, s, more) => { S.game = g; hall.show(S); more?.(); go(hall, s, see(name), every, step); };
  hall.show(S); go(hall, 24, see('lobby'), every, step);
  const L = lamp(ids[2]), G = (ph, o) => game(S, ph, { lantern: L, ...o });
  play('reveal', G('reveal', { waiting: [...ids] }), 4); play('reveal', G('reveal', { waiting: ids.slice(0, 3) }), 5);
  let g = G('propose', { leader: ids[0] }); play('propose', g, 12); for (let k = 1; k <= 3; k++) { g.picks = team.slice(0, k); hall.show(S); go(hall, 1.2, see('picking'), every, step); } go(hall, 14, see('picked'), every, step);
  play('vote', G('vote', { leader: ids[0], picks: team, waiting: ids.slice(0, 4) }), 5);
  g = G('voteResult', { leader: ids[0], picks: team, candles: { total: 5, left: 4 } }); g.windows[0].proposals = [{ leader: ids[0], party: team, votes: V, approved: false }]; play('failed vote', g, 6);
  g = G('propose', { leader: ids[1], candles: { total: 5, left: 4 } }); g.windows[0].proposals = [{ party: team, votes: V, approved: false }]; play('propose again', g, 9); g.picks = team; hall.show(S); go(hall, 3, see('picked'), every, step);
  g = G('voteResult', { leader: ids[1], picks: team }); g.windows[0].proposals = [{ leader: ids[0], party: team, votes: V, approved: true }]; play('passed vote', g, 6);
  const night = (ph, o = {}) => { const q = G(ph, o); q.windows[0].party = team; q.windows[0].proposals = [{ party: team, votes: V, approved: true }]; return q; };
  play('night', night('night', { waiting: team.slice(0, 2) }), 5); g = night('nightResult'); g.windows[0].result = 'broken'; play('window breaks', g, 10);
  const after = (ph, w, o = {}) => { const q = G(ph, { window: w, ...o }); q.windows[0].result = 'broken'; for (let i = 1; i < w; i++) q.windows[i].result = 'held'; return q; };
  play('next', after('propose', 1), 8); play('lantern', after('lantern', 1, { waiting: [ids[2]] }), 6);
  for (const on of [ids[0], ids[3], ids[n - 1]]) play('lit', after('lit', 1, { waiting: [ids[2]], lantern: lamp(ids[2], [{ by: ids[2], on, window: 1 }]) }), 3.5);
  play('handed on', after('propose', 2, { lantern: lamp(ids[n - 1], [{ by: ids[2], on: ids[n - 1], window: 1 }]) }), 7);
  play('last blow', after('strike', 4, { waiting: [ids[3]], shownThorns: [ids[3], ids[1]] }), 8);
  const roles = Object.fromEntries(ids.map((id, i) => [id, i === 3 ? 'breaker' : i === 1 ? 'thorn' : 'warden'])); play('end', after('end', 4, { winner: 'vigil', reason: 'glazierSafe', roles }), 9);
  S.game = null; hall.show(S); go(hall, 6, see('lobby again'), every, step);
  // somebody goes, and somebody new comes in with a chair
  S.players.pop(); hall.show(S); go(hall, 3, see('one leaves'), every, step); S.players.push({ id: 'new', name: 'New', online: true, came: 0 }); hall.show(S); go(hall, 14, see('one arrives'), Math.min(every, 0.4), step); return hall;
}
