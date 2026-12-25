import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { start } from '../server.js';

const timing = { voteResult: 20, nightResult: 20, bot: () => 2, lit: 2, hostGrace: 60, emptyRoom: 80 };

class Phone {
  constructor(port) {
    this.ws = new WebSocket(`ws://localhost:${port}/play`);
    this.log = [];
    this.ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      this.log.push(m);
      if (m.t === 'state') this.s = m.s;
      if (m.t === 'seat') this.seat = m;
      this.check?.();
    });
    this.opened = new Promise((r) => this.ws.on('open', r));
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  act(a) { this.send({ t: 'act', a }); }
  until(test, what = 'something') {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`waited too long for ${what}`)), 4000);
      this.check = () => {
        if (!test(this)) return;
        clearTimeout(timer);
        this.check = null;
        resolve(this);
      };
      this.check();
    });
  }
  error(re) { return this.until((p) => p.log.some((m) => m.t === 'error' && re.test(m.message)), re); }
}

async function table(t, people, bots = 0) {
  const app = await start({ port: 0, timing });
  t.after(() => app.stop());
  const phones = Array.from({ length: people }, () => new Phone(app.port));
  await Promise.all(phones.map((p) => p.opened));
  phones[0].send({ t: 'create', name: 'P0' });
  await phones[0].until((p) => p.s, 'room');
  for (const [i, p] of phones.entries()) {
    if (!i) continue;
    p.send({ t: 'join', code: phones[0].s.code.toLowerCase(), name: `P${i}` });
    await p.until((x) => x.s, 'join');
  }
  for (let i = 0; i < bots; i++) phones[0].act({ type: 'addBot' });
  await phones[0].until((p) => p.s.players.length === people + bots, 'full table');
  return { app, phones };
}

test('people join by code, and only the host runs the room', async (t) => {
  const { app, phones: [host, guest] } = await table(t, 2);
  guest.act({ type: 'start' });
  await guest.error(/Only the host/);
  host.act({ type: 'start' });
  await host.error(/3 more players/);

  const late = new Phone(app.port);
  await late.opened;
  late.send({ t: 'join', code: 'QQQQ', name: 'X' });
  await late.error(/No room/);
  late.send({ t: 'join', code: host.s.code, name: 'p1' });
  await late.error(/already has this name/);
  late.send({ t: 'join', code: host.s.code, name: '   ' });
  await late.error(/name first/);
  guest.act({ type: 'soundAll', on: true });
  await guest.until((p) => p.log.filter((m) => m.t === 'error' && /Only the host/.test(m.message)).length === 2);
  host.act({ type: 'soundAll', on: true });
  await guest.until((p) => p.s.soundAll === true, 'sound for everyone');

  late.ws.send('not json');
  late.ws.send('null');
  late.act({ type: 'start' });
  await late.until((p) => p.log.some((m) => m.t === 'gone'));

  host.act({ type: 'remove', id: guest.s.you });
  await guest.until((p) => p.log.some((m) => m.t === 'gone' && /removed/.test(m.reason)));
  guest.act({ type: 'addBot' });
  await guest.until((p) => p.log.filter((m) => m.t === 'gone').length === 2);
});

test('one person can play a whole game with bots', async (t) => {
  const { chooseMove } = await import('../src/bots.js');
  const { phones: [me] } = await table(t, 1, 6);
  me.act({ type: 'options', options: { lantern: true } });
  me.act({ type: 'start' });
  const moves = new Set();
  await me.until((p) => {
    const g = p.s.game;
    if (!g) return false;
    if (g.phase === 'end') return true;
    const move = chooseMove(g);
    const once = JSON.stringify([g.phase, g.window, g.windows[g.window].proposals.length, move]);
    if (move && !moves.has(once)) {
      moves.add(once);
      p.act(move);
    }
    return false;
  }, 'the end');
  assert.ok(me.s.game.winner);
  const { lights } = me.s.game.lantern;
  const due = [1, 2, 3].filter((i) => me.s.game.windows[i].result && me.s.game.windows[i + 1].proposals.length);
  assert.deepEqual(lights.map((l) => l.window), due, 'the lantern came out each time it should');
  // My phone was only ever told an answer when I was the one looking.
  for (const m of me.log) for (const l of m.s?.game?.me?.lit ?? []) assert.ok(lights.some((x) => x.by === me.s.you && x.on === l.on));
  assert.equal(Object.keys(me.s.game.roles).length, 7);
});

test('a dropped phone gets its seat and card back', async (t) => {
  const { app, phones } = await table(t, 5);
  phones[0].act({ type: 'start' });
  await Promise.all(phones.map((p) => p.until((x) => x.s.game)));
  const { role } = phones[2].s.game.me;
  const { code, token } = phones[2].seat;
  phones[2].ws.close();
  await phones[0].until((p) => p.s.players[2].online === false, 'offline');

  const again = new Phone(app.port);
  await again.opened;
  again.send({ t: 'resume', code, token });
  await again.until((p) => p.s);
  assert.equal(again.s.game.me.role, role);
  assert.equal(again.s.you, phones[2].s.you);

  const thief = new Phone(app.port);
  await thief.opened;
  thief.send({ t: 'resume', code, token: 'guess' });
  await thief.error(/seat is gone/);
  thief.send({ t: 'join', code, name: 'New' });
  await thief.error(/already started/);
});

test('a bot can stand in for a lost phone, then hands the seat back', async (t) => {
  const { app, phones } = await table(t, 5);
  phones[0].act({ type: 'start' });
  await phones[4].until((p) => p.s.game);
  const { code, token } = phones[4].seat;
  const id = phones[4].s.you;
  phones[0].act({ type: 'standIn', id });
  await phones[0].error(/still connected/);
  phones[4].ws.close();
  await phones[0].until((p) => !p.s.players[4].online);
  phones[0].act({ type: 'standIn', id });
  await phones[0].until((p) => !p.s.game.waiting.includes(id), 'the bot to look at the card');
  const back = new Phone(app.port);
  await back.opened;
  back.send({ t: 'resume', code, token });
  await back.until((p) => p.s && !p.s.players[4].stand);
});

test('the host role passes on, and empty rooms close', async (t) => {
  const { app, phones: [host, guest] } = await table(t, 2);
  host.ws.close();
  await guest.until((p) => p.s.host === p.s.you, 'new host');
  guest.ws.close();
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(app.rooms.rooms.size, 0);
});

test('no message to a phone ever carries another player’s role or seat key', async (t) => {
  const { phones } = await table(t, 5);
  phones[0].act({ type: 'start' });
  await Promise.all(phones.map((p) => p.until((x) => x.s.game)));
  for (const p of phones) {
    const text = JSON.stringify(p.log.filter((m) => m.t === 'state'));
    for (const q of phones) assert.ok(!text.includes(q.seat.token));
    assert.ok(!text.includes('"roles"'));
  }
});

async function bigScreen(t, app, code) {
  const screen = new Phone(app.port);
  await screen.opened;
  screen.send({ t: 'screen', code });
  await screen.until((p) => p.s, 'the big screen');
  return screen;
}

test('a big screen can open a room and run it without a seat', async (t) => {
  const app = await start({ port: 0, timing: { ...timing, voteResult: 5000, nightResult: 5000 } });
  t.after(() => app.stop());
  const screen = await bigScreen(t, app);
  assert.deepEqual([screen.s.screen, screen.s.control, screen.s.players.length, screen.s.host], [true, true, 0, null]);
  const phone = new Phone(app.port);
  await phone.opened;
  phone.send({ t: 'join', code: screen.s.code, name: 'Mei' });
  await phone.until((p) => p.s);
  assert.equal(phone.s.control, false, 'the screen runs this room, not the first phone');
  assert.equal(phone.s.speaker, screen.s.you, 'the sound comes from the big screen');
  phone.act({ type: 'start' });
  await phone.error(/Only the host/);
  for (let i = 0; i < 4; i++) screen.act({ type: 'addBot' });
  screen.act({ type: 'options', options: { lantern: true } });
  await screen.until((p) => p.s.players.length === 5 && p.s.options.lantern);
  screen.act({ type: 'skip' });
  await screen.error(/nothing to skip/);
  screen.act({ type: 'start' });
  await phone.until((p) => p.s.game?.me);
  await screen.until((p) => p.s.game);
  assert.equal(screen.s.game.me, null);
  screen.act({ type: 'vote', yes: true });
  await screen.error(/not in this game/);
  phone.act({ type: 'ready' });
  await screen.until((p) => p.s.game.phase === 'propose');
  screen.act({ type: 'stop' });
  await phone.until((p) => p.s.game === null, 'the game to be called off');
});

test('a big screen only sees what the whole table can see', async (t) => {
  const { chooseMove } = await import('../src/bots.js');
  const { app, phones: [me] } = await table(t, 1, 6);
  const screen = await bigScreen(t, app, me.s.code);
  me.act({ type: 'options', options: { lantern: true } });
  me.act({ type: 'start' });
  const moves = new Set();
  await me.until((p) => {
    const g = p.s.game;
    if (!g) return false;
    if (g.phase === 'end') return true;
    const move = chooseMove(g), once = JSON.stringify([g.phase, g.window, g.windows[g.window].proposals.length, move]);
    if (move && !moves.has(once)) { moves.add(once); p.act(move); }
    return false;
  }, 'the end');
  await screen.until((p) => p.s.game?.phase === 'end', 'the end on the big screen');
  let seen = 0;
  for (const { s: { game: g } = {} } of screen.log.filter((m) => m.t === 'state')) {
    if (!g || g.phase === 'end') continue;
    seen++;
    assert.equal(g.me, null);
    const text = JSON.stringify(g);
    assert.ok(!text.includes('"roles"') && !text.includes('"side"') && !text.includes('"lit":'), 'a secret reached the big screen');
    assert.equal(!!g.shownThorns, g.phase === 'strike', 'the Thorns are only shown at the last blow');
    if (g.phase === 'vote') assert.ok(!text.includes('"votes":{') || g.windows.every((w) => w.proposals.every((q) => Object.keys(q.votes).length === 7)), 'half-finished votes stay hidden');
  }
  assert.ok(seen > 5);
});

test('a screen that joins later needs the host’s say-so to run the room', async (t) => {
  const { app, phones: [host, guest] } = await table(t, 2);
  const screen = await bigScreen(t, app, host.s.code);
  assert.equal(screen.s.control, false);
  screen.act({ type: 'addBot' });
  await screen.error(/Only the host/);
  guest.act({ type: 'screensRun', on: true });
  await guest.error(/Only the host/);
  screen.act({ type: 'screensRun', on: true });
  await screen.until((p) => p.log.filter((m) => m.t === 'error').length === 2);
  host.act({ type: 'screensRun', on: true });
  await screen.until((p) => p.s.control);
  screen.act({ type: 'addBot' });
  await host.until((p) => p.s.players.length === 3);
  assert.equal(host.s.control, true, 'the host keeps control too');
  host.act({ type: 'screensRun', on: false });
  await screen.until((p) => !p.s.control);
});

test('a big screen that drops out can come back, and a phone takes over if it doesn’t', async (t) => {
  const app = await start({ port: 0, timing: { ...timing, hostGrace: 150 } });
  t.after(() => app.stop());
  const screen = await bigScreen(t, app);
  const { code, token } = screen.seat;
  const phone = new Phone(app.port);
  await phone.opened;
  phone.send({ t: 'join', code, name: 'Mei' });
  await phone.until((p) => p.s);
  screen.ws.close();
  await phone.until((p) => p.s.screens === 0);
  const back = new Phone(app.port);
  await back.opened;
  back.send({ t: 'resume', code, token });
  await back.until((p) => p.s?.screen && p.s.control, 'the screen to come back');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(phone.s.control, false);
  back.ws.close();
  await phone.until((p) => p.s.control, 'the phone to take over');
  phone.ws.close();
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(app.rooms.rooms.size, 0, 'an empty room still closes');
});

test('everyone is told how long this moment has lasted, and which figure at the table is whose', async (t) => {
  const { phones: [host, guest] } = await table(t, 2);
  await guest.until((p) => p.s.players.length === 2);
  assert.deepEqual(guest.s.players.map((p) => p.face), [0, 1]);
  const early = guest.s.age; await new Promise((r) => setTimeout(r, 120));
  host.act({ type: 'addBot' }); await guest.until((p) => p.s.players.length === 3);
  assert.ok(guest.s.age >= early + 100, 'the lobby’s clock keeps running when someone joins'); assert.ok(Math.abs(guest.s.age - host.s.age) < 40);
  const ben = guest.s.you; host.act({ type: 'remove', id: ben }); await host.until((p) => p.s.players.length === 2);
  host.act({ type: 'addBot' }); await host.until((p) => p.s.players.length === 3);
  assert.deepEqual(host.s.players.map((p) => p.face).sort(), [0, 1, 2], 'a free figure is used again, and nobody else changes');
  for (let i = 0; i < 3; i++) host.act({ type: 'addBot' }); await host.until((p) => p.s.players.length === 6);
  host.act({ type: 'start' }); await host.until((p) => p.s.game?.phase === 'reveal');
  assert.ok(host.s.age < 1000, 'a new moment starts a new clock'); assert.equal(Object.keys(host.s.faces).length, 6);
});
