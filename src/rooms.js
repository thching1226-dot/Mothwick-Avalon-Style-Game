// Rooms, seats and the clock. Everything lives in memory: restart the server
// and all rooms are gone.

import { randomBytes, randomInt } from 'node:crypto';
import {
  act, advance, createGame, viewFor, setupProblem, thornCount,
  DEFAULT_OPTIONS, MAX_PLAYERS, MIN_PLAYERS, RuleError,
} from './game.js';
import { chooseMove } from './bots.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they read as 1 and 0
const BOT_NAMES = ['Aldric', 'Isolde', 'Bertram', 'Rowena', 'Osric', 'Maud', 'Godwin', 'Edith', 'Wilfred'];
const MAX_ROOMS = 500;
const rng = () => randomInt(2 ** 32) / 2 ** 32;

export const TIMING = {
  voteResult: 6000,
  nightResult: 10_500,
  bot: () => 700 + randomInt(1300),
  lit: 4200, // long enough to read who a bot turned the lantern on
  hostGrace: 45_000,
  emptyRoom: 30 * 60_000,
};

const oops = (message, code) => Object.assign(new RuleError(message), { code });

function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  if (!name) throw oops('Type your name first.');
  return [...name].slice(0, 14).join('');
}

export class Rooms {
  constructor(timing = TIMING) {
    this.rooms = new Map();
    this.timing = timing;
  }

  create(name) {
    if (this.rooms.size >= MAX_ROOMS) throw oops('The server is full right now. Try again in a few minutes.');
    const clean = cleanName(name);
    let code;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    while (this.rooms.has(code));
    const room = new Room(code, this);
    this.rooms.set(code, room);
    return { room, player: room.addPlayer(clean) };
  }

  get(code) {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (!room) throw oops('No room has that code. Check it with the host.', 'no-room');
    return room;
  }

  join(code, name) {
    const room = this.get(code);
    return { room, player: room.join(cleanName(name)) };
  }

  resume(code, token) {
    const room = this.get(code);
    const player = room.players.find((p) => p.token && p.token === token);
    if (!player) throw oops('That seat is gone.', 'no-room');
    return { room, player };
  }
}

export class Room {
  constructor(code, rooms) {
    this.code = code;
    this.rooms = rooms;
    this.players = [];
    this.hostId = null;
    this.options = { ...DEFAULT_OPTIONS };
    this.soundAll = false; // only the host's phone plays, unless they say otherwise
    this.game = null;
    this.names = {}; // who was in the last game, even if they have since left
    this.timers = new Map();
    this.nextId = 1;
  }

  addPlayer(name, bot = false) {
    const player = {
      id: `p${this.nextId++}`,
      token: bot ? null : randomBytes(18).toString('base64url'),
      name, bot, stand: false, sockets: new Set(),
    };
    this.players.push(player);
    if (!bot && !this.hostId) this.hostId = player.id;
    return player;
  }

  join(name) {
    if (this.playing) throw oops('That game has already started. You can join when it ends.');
    if (this.players.length >= MAX_PLAYERS) throw oops(`That room is full. The most is ${MAX_PLAYERS} players.`);
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw oops('Someone in that room already has this name. Pick another.');
    }
    const player = this.addPlayer(name);
    this.sync();
    return player;
  }

  get playing() {
    return !!this.game && this.game.phase !== 'end';
  }

  connect(player, socket) {
    player.sockets.add(socket);
    player.stand = false; // back in their own seat
    this.clear(`host`);
    this.clear('empty');
    this.sync();
  }

  disconnect(player, socket) {
    player.sockets.delete(socket);
    if (player.sockets.size) return;
    if (player.id === this.hostId) this.later('host', this.rooms.timing.hostGrace, () => this.passHost());
    if (!this.players.some((p) => p.sockets.size)) {
      this.later('empty', this.rooms.timing.emptyRoom, () => this.close());
    }
    this.sync();
  }

  passHost() {
    const next = this.players.find((p) => !p.bot && p.sockets.size);
    if (next) this.hostId = next.id;
    this.sync();
  }

  leave(player) {
    for (const s of player.sockets) s.send({ t: 'gone', reason: 'You left the room.' });
    player.sockets.clear();
    if (this.playing) {
      player.token = null;
      player.stand = true; // a bot finishes the game for them
    } else {
      this.remove(player);
    }
    if (!this.players.some((p) => !p.bot && p.token)) return this.close();
    if (player.id === this.hostId) {
      const next = this.players.find((p) => p.token && p.sockets.size) ?? this.players.find((p) => p.token);
      this.hostId = next.id;
    }
    this.sync();
  }

  remove(player) {
    this.players = this.players.filter((p) => p !== player);
  }

  close() {
    for (const key of [...this.timers.keys()]) this.clear(key);
    for (const p of this.players) for (const s of p.sockets) s.send({ t: 'gone', reason: 'This room has closed.' });
    this.rooms.rooms.delete(this.code);
  }

  later(key, ms, fn) {
    this.clear(key);
    const timer = setTimeout(() => {
      this.timers.delete(key);
      fn();
    }, ms);
    timer.unref?.();
    this.timers.set(key, timer);
  }

  clear(key) {
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
  }

  // Every message from a phone that isn't about joining ends up here.
  handle(player, a) {
    if (!a || typeof a.type !== 'string') throw oops('Unknown move.');
    const host = player.id === this.hostId;
    const hostOnly = () => {
      if (!host) throw oops('Only the host can do that.');
    };
    const lobbyOnly = () => {
      if (this.playing) throw oops('Wait until this game ends.');
    };
    const target = () => {
      const p = this.players.find((x) => x.id === a.id);
      if (!p) throw oops('That player has left.');
      return p;
    };

    switch (a.type) {
      case 'leave':
        return this.leave(player);
      case 'options': {
        hostOnly();
        lobbyOnly();
        for (const k of Object.keys(DEFAULT_OPTIONS)) if (typeof a.options?.[k] === 'boolean') this.options[k] = a.options[k];
        break;
      }
      case 'soundAll':
        hostOnly();
        this.soundAll = a.on === true;
        break;
      case 'addBot': {
        hostOnly();
        lobbyOnly();
        if (this.players.length >= MAX_PLAYERS) throw oops(`The most is ${MAX_PLAYERS} players.`);
        const used = new Set(this.players.map((p) => p.name));
        this.addPlayer(BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${this.nextId}`, true);
        break;
      }
      case 'remove': {
        hostOnly();
        lobbyOnly();
        const p = target();
        if (p === player) throw oops('Use Leave to give up your own seat.');
        for (const s of p.sockets) s.send({ t: 'gone', reason: 'The host removed you from the room.' });
        this.remove(p);
        break;
      }
      case 'start': {
        hostOnly();
        lobbyOnly();
        this.players = this.players.filter((p) => p.bot || p.token);
        this.players.forEach((p) => (p.stand = false));
        this.game = createGame({ players: this.players, options: this.options, rng });
        this.names = Object.fromEntries(this.players.map((p) => [p.id, p.name]));
        break;
      }
      case 'lobby':
        hostOnly();
        lobbyOnly();
        this.game = null;
        this.players = this.players.filter((p) => p.bot || p.token);
        break;
      case 'standIn': {
        // Someone's phone died: a bot takes over until they come back.
        hostOnly();
        const p = target();
        if (!this.playing) throw oops('There is no game running.');
        if (p.sockets.size) throw oops(`${p.name} is still connected.`);
        p.stand = true;
        break;
      }
      default:
        if (!this.game) throw oops('The game has not started.');
        act(this.game, player.id, a);
    }
    this.sync();
  }

  // Send everyone their own view, then line up whatever happens next.
  sync() {
    for (const p of this.players) {
      if (!p.sockets.size) continue;
      const message = { t: 'state', s: this.stateFor(p) };
      for (const s of p.sockets) s.send(message);
    }
    this.schedule();
  }

  stateFor(player) {
    return {
      code: this.code,
      you: player.id,
      host: this.hostId,
      options: this.options,
      soundAll: this.soundAll,
      problem: setupProblem(this.players.length, this.options),
      limits: { min: MIN_PLAYERS, max: MAX_PLAYERS },
      thorns: this.players.length >= MIN_PLAYERS ? thornCount(this.players.length) : null,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, stand: p.stand, online: p.bot || p.sockets.size > 0,
      })),
      names: this.game ? this.names : {},
      game: this.game ? viewFor(this.game, player.id) : null,
    };
  }

  schedule() {
    const g = this.game;
    if (!g) return;
    if (g.phase === 'voteResult' || g.phase === 'nightResult') {
      const key = `advance:${g.window}:${g.phase}:${g.windows[g.window].proposals.length}`;
      if (!this.timers.has(key)) {
        this.later(key, this.rooms.timing[g.phase], () => {
          if (this.game !== g) return;
          advance(g);
          this.sync();
        });
      }
      return;
    }
    for (const p of this.players) {
      if (!(p.bot || p.stand)) continue;
      const key = `bot:${p.id}`;
      if (this.timers.has(key) || !chooseMove(viewFor(g, p.id), rng)) continue;
      this.later(key, g.phase === 'lit' ? this.rooms.timing.lit ?? 0 : this.rooms.timing.bot(), () => {
        if (this.game !== g || !(p.bot || p.stand)) return;
        const move = chooseMove(viewFor(g, p.id), rng);
        if (!move) return;
        try {
          act(g, p.id, move);
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
        }
        this.sync();
      });
    }
  }
}
