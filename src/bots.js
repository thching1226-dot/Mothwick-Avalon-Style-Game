// Practice players. A bot is handed the same view a phone would get, so it
// can't peek at anything a person in that seat couldn't see.

const pickRandom = (list, rng) => list[Math.floor(rng() * list.length)];

function* combinations(list, size, from = 0) {
  if (!size) return void (yield []);
  for (let i = from; i <= list.length - size; i++) {
    for (const rest of combinations(list, size - 1, i + 1)) yield [list[i], ...rest];
  }
}

// Weigh every possible set of thorns against what this seat has seen so far.
function theories(view) {
  const { me } = view;
  const { kind, ids } = me.knows;
  const theories = [];
  for (const set of combinations(view.seats.filter((s) => s !== me.id), view.thorns)) {
    const thorns = new Set(set);
    if (kind === 'thorns' && !ids.every((s) => thorns.has(s))) continue;
    if (me.lit.some((l) => thorns.has(l.on) !== (l.side === 'thorns'))) continue;
    if (kind === 'glaziers' && ids.filter((s) => thorns.has(s)).length !== ids.length - 1) continue;
    let weight = 1;
    for (const l of view.windows) {
      if (!l.result) continue;
      const there = l.party.filter((s) => thorns.has(s)).length;
      weight *= there < l.breaks ? 0 : 0.7 ** l.breaks * 0.3 ** (there - l.breaks);
    }
    if (weight) theories.push({ thorns, weight });
  }
  return theories;
}

const chance = (list, test) => {
  let yes = 0, all = 0;
  for (const t of list) {
    all += t.weight;
    if (test(t.thorns)) yes += t.weight;
  }
  return all ? yes / all : 0;
};

export function chooseMove(view, rng = Math.random) {
  const { me, phase } = view;
  const window = view.windows[view.window];
  const allies = me.knows.kind === 'allies' ? me.knows.ids : [];
  const isThorn = me.side === 'thorns';
  const held = view.windows.filter((l) => l.result === 'held').length;
  const broken = view.windows.filter((l) => l.result === 'broken').length;

  if (phase === 'reveal' && !me.ready) return { type: 'ready' };

  if (phase === 'propose' && view.leader === me.id) {
    if (view.picks.length === window.size) return { type: 'propose' };
    const stay = window.omen === 'leaderStays';
    const known = isThorn ? [] : theories(view);
    const rest = view.seats
      .filter((s) => s !== me.id)
      .map((s) => ({ s, k: (allies.includes(s) ? 1 : chance(known, (m) => m.has(s))) + rng() * 0.12 }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.s);
    const team = stay ? [] : [me.id];
    if (stay && isThorn && allies.length) team.push(pickRandom(allies, rng));
    for (const s of rest) if (team.length < window.size && !team.includes(s)) team.push(s);
    return { type: 'pick', ids: team };
  }

  if (phase === 'vote' && me.vote === null) {
    if (view.candles.left <= 1) return { type: 'vote', yes: !isThorn || rng() < 0.6 };
    const party = view.picks;
    if (isThorn) {
      const inside = party.includes(me.id) || party.some((s) => allies.includes(s));
      return { type: 'vote', yes: rng() < (inside ? 0.85 : 0.35) };
    }
    // Send a party if it looks nearly as clean as the best one this bot could pick.
    const known = theories(view);
    const best = view.seats
      .map((s) => [s, s === me.id ? 0 : chance(known, (m) => m.has(s))])
      .sort((a, b) => a[1] - b[1])
      .slice(0, party.length)
      .map(([s]) => s);
    const clean = (team) => chance(known, (m) => !team.some((s) => m.has(s)));
    const good = clean(party) >= clean(best) * 0.75;
    return { type: 'vote', yes: rng() < (good ? 0.92 : 0.12) };
  }

  if (phase === 'night' && window.party.includes(me.id) && !me.played) {
    if (!isThorn) return { type: 'play', guard: true };
    const mustBreak = held === 2 || broken === 2;
    return { type: 'play', guard: !(mustBreak || rng() < (view.window === 0 ? 0.5 : 0.75)) };
  }

  if (phase === 'lantern' && me.canLight) {
    // A loyal bot checks whoever it is least sure about. A thorn already knows its friends.
    if (isThorn) {
      const strangers = me.canLight.filter((s) => !allies.includes(s));
      return { type: 'shine', id: pickRandom(strangers.length ? strangers : me.canLight, rng) };
    }
    const known = theories(view);
    const unsure = me.canLight
      .map((s) => ({ s, k: Math.abs(chance(known, (m) => m.has(s)) - 0.5) + rng() * 0.05 }))
      .sort((a, b) => a.k - b.k);
    return { type: 'shine', id: unsure[0].s };
  }
  if (phase === 'lit' && view.lantern.holder === me.id) return { type: 'lower' };

  if (phase === 'strike' && me.role === 'breaker') {
    // Whoever kept turning down parties with thorns in them probably knew something.
    const thorns = new Set(view.shownThorns);
    const guess = view.seats
      .filter((s) => !thorns.has(s))
      .map((s) => {
        let k = rng() * 2;
        for (const l of view.windows) {
          for (const p of l.proposals) {
            if (!p.votes) continue;
            const dirty = p.party.some((x) => thorns.has(x));
            if (p.votes[s] !== dirty) k += 1;
          }
        }
        return { s, k };
      })
      .sort((a, b) => b.k - a.k)[0].s;
    return { type: 'strike', id: guess };
  }
  return null;
}
