import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, act, advance, viewFor, knowledge, setupProblem, thornCount, dealRoles,
  partySize, breaksNeeded, candlesAt, lanternTargets, ROLES, DEFAULT_OPTIONS, RuleError,
} from '../src/game.js';
import { chooseMove } from '../src/bots.js';

// Repeatable random numbers, so a failing game can be replayed.
const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
const plain = { apprentice: true, forger: true, shroud: false, splinter: false, omens: false };
const begin = (n, options = plain, seed = 1) => {
  const g = createGame({ players: people(n), options, rng: seeded(seed) });
  for (const id of g.seats) act(g, id, { type: 'ready' });
  return g;
};
const setRoles = (g, roles) => (g.roles = Object.fromEntries(g.seats.map((s, i) => [s, roles[i]])));
const five = ['glazier', 'apprentice', 'warden', 'breaker', 'forger'];

function sendParty(g, party, yes = true) {
  const leader = g.seats[g.leader];
  act(g, leader, { type: 'pick', ids: party });
  act(g, leader, { type: 'propose' });
  for (const s of g.seats) act(g, s, { type: 'vote', yes });
  advance(g);
}
function playWindow(g, breakers = []) {
  const party = [...breakers, ...g.seats.filter((s) => !breakers.includes(s))].slice(0, partySize(g));
  sendParty(g, party);
  for (const s of party) act(g, s, { type: 'play', guard: !breakers.includes(s) });
  assert.equal(g.phase, 'nightResult');
  advance(g);
}

test('deals the right number of thorns at every table size', () => {
  assert.deepEqual([5, 6, 7, 8, 9, 10].map(thornCount), [2, 2, 3, 3, 3, 4]);
  for (let n = 5; n <= 10; n++) {
    const roles = Object.values(dealRoles(people(n).map((p) => p.id), plain, seeded(n)));
    assert.equal(roles.filter((r) => ROLES[r].side === 'thorns').length, thornCount(n));
    assert.equal(roles.filter((r) => r === 'glazier').length, 1);
    assert.equal(roles.filter((r) => r === 'breaker').length, 1);
  }
});

test('explains why a game cannot start', () => {
  assert.match(setupProblem(3, plain), /2 more players/);
  assert.match(setupProblem(4, plain), /1 more player\./);
  assert.match(setupProblem(11, plain), /most/);
  assert.match(setupProblem(5, { ...plain, splinter: true }), /room for 1 special thorn\. Turn 1 off/);
  assert.match(setupProblem(7, { ...plain, apprentice: false }), /needs the Apprentice/);
  assert.equal(setupProblem(5, plain), null);
  assert.equal(setupProblem(10, { ...plain, shroud: true, splinter: true }), null);
});

test('each role is told exactly what it should know', () => {
  const g = begin(10, { ...plain, shroud: true, splinter: true });
  setRoles(g, ['glazier', 'apprentice', 'warden', 'warden', 'warden', 'warden', 'breaker', 'forger', 'shroud', 'splinter']);
  const ids = (i) => knowledge(g, `p${i}`).ids.sort();
  assert.deepEqual(ids(0), ['p6', 'p7', 'p9']); // no ghost thorn
  assert.deepEqual(ids(1), ['p0', 'p7']); // the glazier and the pretender
  assert.deepEqual(ids(2), []);
  assert.deepEqual(ids(6), ['p7', 'p8']); // no splinter
  assert.deepEqual(ids(8), ['p6', 'p7']);
  assert.deepEqual(ids(9), []);
});

test('a phone is never sent anyone else’s secrets', () => {
  const g = begin(7, plain, 5);
  const party = g.seats.slice(0, 2);
  const check = () => {
    for (const s of g.seats) {
      const v = viewFor(g, s);
      assert.equal(v.roles, undefined);
      assert.equal(v.shownThorns, undefined);
      assert.equal('plays' in v, false);
      assert.equal('apprenticeOrder' in v, false);
      const { me, ...pub } = v;
      for (const role of Object.values(g.roles)) {
        if (role in g.options) continue; // the setup is public, who has it is not
        assert.ok(!JSON.stringify(pub).includes(`"${role}"`), role);
      }
    }
  };
  check();
  act(g, g.seats[g.leader], { type: 'pick', ids: party });
  act(g, g.seats[g.leader], { type: 'propose' });
  act(g, 'p0', { type: 'vote', yes: false });
  assert.equal(viewFor(g, 'p1').me.vote, null);
  assert.equal(viewFor(g, 'p0').me.vote, false);
  assert.ok(!JSON.stringify(viewFor(g, 'p1')).includes('"p0":false'));
  check();
});

test('a tied vote turns the party down', () => {
  const g = begin(6);
  const leader = g.seats[g.leader];
  act(g, leader, { type: 'pick', ids: ['p0', 'p1'] });
  act(g, leader, { type: 'propose' });
  g.seats.forEach((s, i) => act(g, s, { type: 'vote', yes: i < 3 }));
  assert.equal(g.windows[0].proposals[0].approved, false);
  advance(g);
  assert.equal(g.phase, 'propose');
  assert.notEqual(g.seats[g.leader], leader);
});

test('thorns win when the candles run out', () => {
  const g = begin(5);
  for (let i = 0; i < 5; i++) {
    assert.equal(viewFor(g, 'p0').candles.left, 5 - i);
    sendParty(g, ['p0', 'p1'], false);
  }
  assert.deepEqual([g.phase, g.winner, g.reason], ['end', 'thorns', 'noCandles']);
});

test('candles are replaced for each window', () => {
  const g = begin(5);
  setRoles(g, five);
  sendParty(g, ['p0', 'p1'], false);
  sendParty(g, ['p0', 'p1'], false);
  playWindow(g);
  assert.equal(viewFor(g, 'p0').candles.left, 5);
});

test('three windows out is a thorn win', () => {
  const g = begin(5);
  setRoles(g, five);
  playWindow(g, ['p3']);
  playWindow(g, ['p4']);
  playWindow(g, ['p3']);
  assert.deepEqual([g.winner, g.reason], ['thorns', 'threeBroken']);
});

test('three windows held gives the Breaker one guess at the Glazier', () => {
  for (const [guess, winner] of [['p0', 'thorns'], ['p1', 'vigil']]) {
    const g = begin(5);
    setRoles(g, five);
    playWindow(g);
    playWindow(g);
    playWindow(g);
    assert.equal(g.phase, 'strike');
    assert.deepEqual(viewFor(g, 'p2').shownThorns, ['p3', 'p4']);
    assert.throws(() => act(g, 'p4', { type: 'strike', id: 'p0' }), RuleError);
    assert.throws(() => act(g, 'p3', { type: 'strike', id: 'p4' }), RuleError);
    act(g, 'p3', { type: 'strike', id: guess });
    assert.equal(g.winner, winner);
  }
});

test('refuses moves that break the rules', () => {
  const g = begin(5);
  setRoles(g, five);
  const leader = g.seats[g.leader];
  const other = g.seats.find((s) => s !== leader);
  assert.throws(() => act(g, other, { type: 'pick', ids: ['p0'] }), /leader/);
  assert.throws(() => act(g, leader, { type: 'pick', ids: ['p0', 'p1', 'p2'] }), /2 people/);
  assert.throws(() => act(g, leader, { type: 'pick', ids: ['nobody'] }), RuleError);
  assert.throws(() => act(g, leader, { type: 'propose' }), /Pick 2/);
  assert.throws(() => act(g, 'stranger', { type: 'ready' }), RuleError);
  sendParty(g, ['p0', 'p3']);
  assert.throws(() => act(g, 'p0', { type: 'play', guard: false }), /Loyal players can only guard/);
  assert.throws(() => act(g, 'p1', { type: 'play', guard: true }), /not in this party/);
  act(g, 'p3', { type: 'play', guard: false });
  assert.throws(() => act(g, 'p3', { type: 'play', guard: true }), /already/);
});

test('the fourth window takes two breaks with seven or more players', () => {
  assert.equal(breaksNeeded(begin(6), 3), 1);
  assert.equal(breaksNeeded(begin(7), 3), 2);
  assert.equal(breaksNeeded(begin(7), 2), 1);
});

test('omens change one rule for one night', () => {
  const g = begin(5, { ...plain, omens: true });
  setRoles(g, five);
  assert.equal(g.windows[0].omen, null);
  assert.equal(viewFor(g, 'p0').windows[1].omen, null, 'the next omen stays hidden');

  g.windows[1].omen = 'longNight';
  assert.equal(partySize(g, 1), 4);
  g.windows[1].omen = 'thickGlass';
  assert.equal(breaksNeeded(g, 1), 2);
  g.windows[1].omen = 'fewCandles';
  assert.equal(candlesAt(g, 1), 3);

  g.windows[0].omen = 'leaderStays';
  const leader = g.seats[g.leader];
  assert.throws(() => act(g, leader, { type: 'pick', ids: [leader] }), /stays home/);

  g.windows[0].omen = 'incense';
  sendParty(g, ['p0', 'p1'], false);
  const p = viewFor(g, 'p0').windows[0].proposals[0];
  assert.deepEqual([p.votes, p.yes, p.no], [null, 0, 5]);
});

test('the lantern comes out after windows 2, 3 and 4, and tells only its holder', () => {
  const g = begin(7, { ...plain, lantern: true });
  setRoles(g, ['glazier', 'apprentice', 'warden', 'warden', 'breaker', 'forger', 'thorn']);
  const first = g.lantern;
  assert.equal(first, g.seats[(g.leader + 6) % 7], 'it starts with whoever would lead last');
  playWindow(g);
  assert.equal(g.phase, 'propose', 'not after the first window');
  playWindow(g, ['p4']);
  assert.equal(g.phase, 'lantern');
  assert.deepEqual(viewFor(g, first).waiting, [first]);

  const other = g.seats.find((s) => s !== first);
  assert.throws(() => act(g, other, { type: 'shine', id: first }), /Only the person with the lantern/);
  assert.throws(() => act(g, first, { type: 'shine', id: first }), /never held/);
  assert.throws(() => act(g, first, { type: 'shine', id: 'nobody' }), RuleError);
  assert.equal(viewFor(g, other).me.canLight, undefined);
  const thorn = first === 'p6' ? 'p5' : 'p6';
  act(g, first, { type: 'shine', id: thorn });
  assert.equal(g.phase, 'lit');
  assert.deepEqual(viewFor(g, first).me.lit, [{ on: thorn, window: 1, side: 'thorns' }]);
  for (const s of g.seats) {
    const v = viewFor(g, s);
    assert.deepEqual(v.lantern.lights, [{ by: first, on: thorn, window: 1 }], 'everyone sees who was checked');
    if (s !== first) assert.deepEqual(v.me.lit, [], 'nobody else is told the answer');
  }
  assert.throws(() => act(g, thorn, { type: 'lower' }), /Only the person with the lantern/);
  act(g, first, { type: 'lower' });
  assert.equal(g.phase, 'propose');
  assert.equal(g.window, 2);
  assert.equal(g.lantern, thorn, 'it passes to the person who was checked');
  assert.ok(!lanternTargets(g).includes(first) && !lanternTargets(g).includes(thorn));

  playWindow(g, ['p4']);
  assert.equal(g.phase, 'lantern');
  assert.throws(() => act(g, thorn, { type: 'shine', id: first }), /never held/);
  const loyal = lanternTargets(g).find((s) => ROLES[g.roles[s]].side === 'vigil');
  act(g, thorn, { type: 'shine', id: loyal });
  assert.equal(viewFor(g, thorn).me.lit[0].side, 'vigil');
  act(g, thorn, { type: 'lower' });
  playWindow(g, ['p4', 'p5']);
  assert.equal(g.phase, 'end', 'three broken windows end the game before the lantern is used');
});

test('without the lantern nothing changes, and the Shroud and Splinter cannot hide from it', () => {
  const g = begin(5);
  setRoles(g, five);
  assert.equal(g.lantern, null);
  assert.equal(viewFor(g, 'p0').lantern, null);
  playWindow(g);
  playWindow(g, ['p3']);
  assert.equal(g.phase, 'propose');
  for (const role of ['shroud', 'splinter']) {
    const h = begin(7, { ...plain, lantern: true });
    const to = lanternTargets(h)[0];
    playWindow(h);
    playWindow(h);
    h.roles[to] = role;
    act(h, h.lantern, { type: 'shine', id: to });
    assert.equal(h.lights[0].side, 'thorns');
  }
});

test('2,000 bot games all reach a fair ending', () => {
  const wins = {};
  for (let seed = 0; seed < 2000; seed++) {
    const rng = seeded(seed);
    const n = 5 + (seed % 6);
    const options = { ...DEFAULT_OPTIONS, omens: seed % 2 === 0, lantern: seed % 4 < 2 };
    if (n >= 7) options.shroud = seed % 3 === 0;
    if (n === 10) options.splinter = true;
    const g = createGame({ players: people(n), options, rng });
    let moves = 0;
    while (g.phase !== 'end') {
      assert.ok(++moves < 2000, `game ${seed} is stuck in ${g.phase}`);
      if (g.phase === 'voteResult' || g.phase === 'nightResult') {
        advance(g);
        continue;
      }
      const ready = g.seats.map((s) => [s, chooseMove(viewFor(g, s), rng)]).filter(([, m]) => m);
      assert.ok(ready.length, `nobody can move in ${g.phase}`);
      act(g, ...ready[Math.floor(rng() * ready.length)]);
    }
    assert.ok(['vigil', 'thorns'].includes(g.winner));
    wins[g.reason] = (wins[g.reason] ?? 0) + 1;
  }
  console.log('endings', wins);
  for (const r of ['threeBroken', 'glazierFound', 'glazierSafe']) assert.ok(wins[r] > 50, `${r} hardly ever happens`);
});
