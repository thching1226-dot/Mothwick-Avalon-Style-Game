// Thornglass rules. No networking and no timers in here: the server feeds in
// actions, and viewFor() returns only what one player is allowed to know.

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;
export const WINDOWS = 5;
export const WINDOWS_TO_WIN = 3;
export const CANDLES = 5;

// How many people climb to each window, by table size.
const PARTY_SIZES = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};

export const thornCount = (n) => Math.ceil(n / 3);

export const ROLES = {
  warden: { side: 'vigil' },
  glazier: { side: 'vigil' },
  apprentice: { side: 'vigil' },
  thorn: { side: 'thorns' },
  breaker: { side: 'thorns' },
  forger: { side: 'thorns' },
  shroud: { side: 'thorns' },
  splinter: { side: 'thorns' },
};

// Omens bend one rule for one night. The first window never has one.
export const OMENS = ['quiet', 'incense', 'longNight', 'thickGlass', 'fewCandles', 'leaderStays'];

// The lantern comes out after these windows (counted from 0), if the game is still going.
export const LANTERN_AFTER = [1, 2, 3];

export const DEFAULT_OPTIONS = {
  apprentice: true,
  forger: true,
  shroud: false,
  splinter: false,
  lantern: false,
  omens: false,
};

export class RuleError extends Error {}
const refuse = (message) => {
  throw new RuleError(message);
};

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Returns a sentence explaining why a game can't start, or null if it can.
export function setupProblem(playerCount, options) {
  if (playerCount < MIN_PLAYERS) {
    const need = MIN_PLAYERS - playerCount;
    return `Needs ${need} more ${need === 1 ? 'player' : 'players'}.`;
  }
  if (playerCount > MAX_PLAYERS) return `The most you can have is ${MAX_PLAYERS} players.`;
  const special = ['forger', 'shroud', 'splinter'].filter((k) => options[k]).length;
  const room = thornCount(playerCount) - 1; // the Breaker always takes one place
  if (special > room) {
    return `With ${playerCount} players there is room for ${room} special ${room === 1 ? 'thorn' : 'thorns'}. Turn ${special - room} off.`;
  }
  if (options.forger && !options.apprentice) return 'The Forger needs the Apprentice in the game.';
  return null;
}

export function dealRoles(ids, options, rng = Math.random) {
  const thorns = ['breaker'];
  for (const k of ['forger', 'shroud', 'splinter']) if (options[k]) thorns.push(k);
  while (thorns.length < thornCount(ids.length)) thorns.push('thorn');
  const deck = [...thorns, 'glazier'];
  if (options.apprentice) deck.push('apprentice');
  while (deck.length < ids.length) deck.push('warden');
  const dealt = shuffle(deck, rng);
  return Object.fromEntries(ids.map((id, i) => [id, dealt[i]]));
}

export function createGame({ players, options = DEFAULT_OPTIONS, rng = Math.random }) {
  const problem = setupProblem(players.length, options);
  if (problem) refuse(problem);
  const ids = players.map((p) => p.id);
  const omens = [null, ...shuffle(OMENS, rng).slice(0, WINDOWS - 1)];
  const game = {
    rng,
    options: { ...options },
    seats: ids,
    roles: dealRoles(ids, options, rng),
    // Order in which the Apprentice sees its two names, fixed so refreshing tells nothing.
    apprenticeOrder: rng() < 0.5,
    phase: 'reveal',
    ready: {},
    leader: Math.floor(rng() * ids.length),
    window: 0,
    windows: [],
    picks: [],
    votes: {},
    plays: {},
    // Whoever would lead last starts with the lantern. Nobody can hold it twice.
    lantern: null,
    lights: [],
    strike: null,
    winner: null,
    reason: null,
  };
  if (options.lantern) game.lantern = ids[(game.leader + ids.length - 1) % ids.length];
  for (let i = 0; i < WINDOWS; i++) {
    game.windows.push({ result: null, party: [], breaks: 0, omen: options.omens ? omens[i] : null, proposals: [] });
  }
  return game;
}

const sideOf = (g, id) => ROLES[g.roles[id]].side;
const windowNow = (g) => g.windows[g.window];
const leaderId = (g) => g.seats[g.leader];

export function partySize(g, window = g.window) {
  const base = PARTY_SIZES[g.seats.length][window];
  return g.windows[window].omen === 'longNight' ? base + 1 : base;
}

export function breaksNeeded(g, window = g.window) {
  if (g.windows[window].omen === 'thickGlass') return 2;
  return window === 3 && g.seats.length >= 7 ? 2 : 1;
}

export const candlesAt = (g, window = g.window) => (g.windows[window].omen === 'fewCandles' ? 3 : CANDLES);
const burnt = (g) => windowNow(g).proposals.filter((p) => !p.approved).length;
const count = (g, result) => g.windows.filter((l) => l.result === result).length;

// Everyone the lantern can still be turned on: anyone who has never held it.
export function lanternTargets(g) {
  const held = new Set([g.lantern, ...g.lights.map((l) => l.by)]);
  return g.seats.filter((s) => !held.has(s));
}

function nextWindow(g) {
  g.window += 1;
  toPropose(g);
}

function toPropose(g) {
  g.phase = 'propose';
  g.picks = [];
  g.votes = {};
  g.plays = {};
}

function finish(g, winner, reason) {
  g.phase = 'end';
  g.winner = winner;
  g.reason = reason;
}

export function act(g, id, action) {
  if (!g.seats.includes(id)) refuse('You are not in this game.');
  switch (action.type) {
    case 'ready':
      if (g.phase !== 'reveal') return;
      g.ready[id] = true;
      if (g.seats.every((s) => g.ready[s])) toPropose(g);
      return;

    case 'pick': {
      if (g.phase !== 'propose') refuse('It is not time to pick a party.');
      if (id !== leaderId(g)) refuse('Only the leader picks the party.');
      const picks = [...new Set(Array.isArray(action.ids) ? action.ids : [])];
      if (picks.some((p) => !g.seats.includes(p))) refuse('That player is not in this game.');
      if (picks.length > partySize(g)) refuse(`This party is ${partySize(g)} people.`);
      if (windowNow(g).omen === 'leaderStays' && picks.includes(id)) refuse('Tonight the leader stays home.');
      g.picks = picks;
      return;
    }

    case 'propose':
      if (g.phase !== 'propose') refuse('It is not time to pick a party.');
      if (id !== leaderId(g)) refuse('Only the leader picks the party.');
      if (g.picks.length !== partySize(g)) refuse(`Pick ${partySize(g)} people first.`);
      g.phase = 'vote';
      g.votes = {};
      return;

    case 'vote': {
      if (g.phase !== 'vote') refuse('There is no vote right now.');
      if (typeof action.yes !== 'boolean') refuse('Vote one way or the other.');
      g.votes[id] = action.yes;
      if (!g.seats.every((s) => s in g.votes)) return;
      const yes = g.seats.filter((s) => g.votes[s]).length;
      windowNow(g).proposals.push({
        leader: leaderId(g),
        party: [...g.picks],
        votes: { ...g.votes },
        approved: yes * 2 > g.seats.length,
      });
      g.phase = 'voteResult';
      return;
    }

    case 'play': {
      if (g.phase !== 'night') refuse('Nobody is at the window right now.');
      if (!windowNow(g).party.includes(id)) refuse('You are not in this party.');
      if (id in g.plays) refuse('You already played.');
      if (typeof action.guard !== 'boolean') refuse('Guard it or break it.');
      if (!action.guard && sideOf(g, id) !== 'thorns') refuse('Loyal players can only guard the window.');
      g.plays[id] = action.guard;
      const window = windowNow(g);
      if (!window.party.every((p) => p in g.plays)) return;
      window.breaks = window.party.filter((p) => !g.plays[p]).length;
      window.result = window.breaks >= breaksNeeded(g) ? 'broken' : 'held';
      g.phase = 'nightResult';
      return;
    }

    case 'shine': {
      if (g.phase !== 'lantern') refuse('The lantern is covered right now.');
      if (id !== g.lantern) refuse('Only the person with the lantern can use it.');
      if (!g.seats.includes(action.id)) refuse('That player is not in this game.');
      if (!lanternTargets(g).includes(action.id)) refuse('Pick someone who has never held the lantern.');
      g.lights.push({ by: id, on: action.id, window: g.window, side: sideOf(g, action.id) });
      g.phase = 'lit';
      return;
    }

    case 'lower':
      if (g.phase !== 'lit') return;
      if (id !== g.lantern) refuse('Only the person with the lantern can do that.');
      g.lantern = g.lights.at(-1).on; // it passes to the person who was checked
      nextWindow(g);
      return;

    case 'strike':
      if (g.phase !== 'strike') refuse('It is not time for that.');
      if (g.roles[id] !== 'breaker') refuse('Only the Breaker names the Glazier.');
      if (!g.seats.includes(action.id) || sideOf(g, action.id) === 'thorns') refuse('Pick one of the loyal players.');
      g.strike = action.id;
      if (g.roles[action.id] === 'glazier') finish(g, 'thorns', 'glazierFound');
      else finish(g, 'vigil', 'glazierSafe');
      return;

    default:
      refuse('Unknown move.');
  }
}

// Moves past the two "here is what happened" screens. The server calls this on a timer.
export function advance(g) {
  if (g.phase === 'voteResult') {
    const last = windowNow(g).proposals.at(-1);
    g.leader = (g.leader + 1) % g.seats.length;
    if (last.approved) {
      windowNow(g).party = [...last.party];
      g.plays = {};
      g.phase = 'night';
    } else if (burnt(g) >= candlesAt(g)) {
      finish(g, 'thorns', 'noCandles');
    } else {
      toPropose(g);
    }
  } else if (g.phase === 'nightResult') {
    if (count(g, 'broken') >= WINDOWS_TO_WIN) finish(g, 'thorns', 'threeBroken');
    else if (count(g, 'held') >= WINDOWS_TO_WIN) g.phase = 'strike';
    else if (g.lantern && LANTERN_AFTER.includes(g.window)) g.phase = 'lantern';
    else nextWindow(g);
  }
}

// What this role is told at the start.
export function knowledge(g, id) {
  const role = g.roles[id];
  const others = g.seats.filter((s) => s !== id);
  const thornsExcept = (...hidden) =>
    others.filter((s) => sideOf(g, s) === 'thorns' && !hidden.includes(g.roles[s]));
  if (role === 'glazier') return { kind: 'thorns', ids: thornsExcept('shroud') };
  if (role === 'apprentice') {
    const pair = others.filter((s) => g.roles[s] === 'glazier' || g.roles[s] === 'forger');
    // Seat order would be harmless too, but a fixed coin flip leaks nothing at all.
    return { kind: 'glaziers', ids: g.apprenticeOrder ? pair : pair.reverse() };
  }
  if (role === 'splinter' || role === 'warden') return { kind: 'none', ids: [] };
  return { kind: 'allies', ids: thornsExcept('splinter') };
}

// Everything one player's phone may be told. Secrets never leave the server otherwise.
export function viewFor(g, id) {
  const over = g.phase === 'end';
  const thornsShown = over || g.phase === 'strike';
  const windows = g.windows.map((l, i) => {
    const started = i <= g.window || over;
    const smoky = l.omen === 'incense' && !over;
    return {
      result: l.result,
      party: l.party,
      breaks: l.result ? l.breaks : null,
      size: started ? partySize(g, i) : PARTY_SIZES[g.seats.length][i],
      needs: started ? breaksNeeded(g, i) : i === 3 && g.seats.length >= 7 ? 2 : 1,
      omen: started ? l.omen : null,
      proposals: l.proposals.map((p) => ({
        leader: p.leader,
        party: p.party,
        approved: p.approved,
        yes: Object.values(p.votes).filter(Boolean).length,
        no: Object.values(p.votes).filter((v) => !v).length,
        votes: smoky ? null : p.votes,
      })),
    };
  });
  const view = {
    phase: g.phase,
    seats: g.seats,
    options: g.options,
    leader: leaderId(g),
    window: g.window,
    windows,
    candles: { total: candlesAt(g), left: candlesAt(g) - burnt(g) },
    picks: g.picks,
    thorns: thornCount(g.seats.length),
    // Everyone sees who was checked and by whom. Only the person who looked is told the answer.
    lantern: g.lantern && { holder: g.lantern, lights: g.lights.map(({ by, on, window }) => ({ by, on, window })) },
    waiting: [],
    me: null,
    winner: g.winner,
    reason: g.reason,
    strike: g.strike,
  };
  if (g.phase === 'reveal') view.waiting = g.seats.filter((s) => !g.ready[s]);
  if (g.phase === 'propose') view.waiting = [leaderId(g)];
  if (g.phase === 'vote') view.waiting = g.seats.filter((s) => !(s in g.votes));
  if (g.phase === 'night') view.waiting = windowNow(g).party.filter((s) => !(s in g.plays));
  if (g.phase === 'lantern' || g.phase === 'lit') view.waiting = [g.lantern];
  if (g.phase === 'strike') view.waiting = g.seats.filter((s) => g.roles[s] === 'breaker');
  if (thornsShown) view.shownThorns = g.seats.filter((s) => sideOf(g, s) === 'thorns');
  if (over) view.roles = g.roles;
  if (g.seats.includes(id)) {
    view.me = {
      id,
      role: g.roles[id],
      side: sideOf(g, id),
      knows: knowledge(g, id),
      vote: g.votes[id] ?? null,
      played: id in g.plays,
      ready: !!g.ready[id],
      lit: g.lights.filter((l) => l.by === id).map(({ on, window, side }) => ({ on, window, side })),
    };
    if (g.phase === 'lantern' && id === g.lantern) view.me.canLight = lanternTargets(g);
  }
  return view;
}
