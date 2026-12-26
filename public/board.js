// The big screen: an iPad or laptop that shows the whole table how the game is
// going. The server never sends it anyone's card, so nothing in here can give
// a secret away.

import { ROLES, ENDINGS } from '/copy.js';

const need = (n) => ['no', 'one', 'two', 'three'][n] ?? n;

// h carries the small helpers this shares with the phones.
export function makeBoard(h) {
  const { esc, nameOf, listed, plural, btn, picture, standIns, cap, omenNote } = h;
  const names = (ids) => listed(ids.map((i) => esc(nameOf(i))));

  // Who is on the guard, or being picked for it, carries a shield. A gold line round a name means one thing: that person's answer is in.
  const SHIELD = '<svg class="shield" viewBox="0 0 20 24" role="img" aria-label="on the guard"><path d="M1.500 2.500Q10 5 18.500 2.500V11q0 8-8.500 12Q1.500 19 1.500 11Z"/><path d="M10 4.200V21M2 10.500h16"/></svg>';
  const guarding = (g, t) => /picked/.test(t.cls) && /^(propose|vote|voteResult|night|nightResult)$/.test(g.phase);

  // One tile a player, always in seating order, so people can find themselves by where they sit.
  let last = []; // who was told what, kept so the hall can hang the same words over people's heads
  function seats(S, tell) {
    const g = S.game;
    last = g.seats.map((id) => ({ id, ...(tell(id) ?? {}) }));
    return `<ol class="seats" style="--cols:${g.seats.length < 6 ? g.seats.length : Math.ceil(g.seats.length / 2)}">${g.seats.map((id) => {
      const p = S.players.find((x) => x.id === id), t = tell(id) ?? {};
      const lost = p && !p.online && !p.stand;
      const small = [t.note, lost ? 'lost connection' : p?.stand ? 'a bot is standing in' : ''].filter(Boolean).join(', ');
      return `<li class="seat ${t.cls ?? ''} ${lost ? 'lost' : ''}"><b>${esc(nameOf(id))}</b><small>${small || '&nbsp;'}</small>
        <span class="signs">${guarding(g, t) ? SHIELD : ''}${g.leader === id && g.phase !== 'end' && g.phase !== 'strike' ? '<i class="leads">' + (/^(reveal|propose|vote|voteResult)$/.test(g.phase) ? 'leads' : 'leads next') + '</i>' : ''}${g.lantern?.holder === id && g.phase !== 'end' ? '<img src="/art/lantern.webp" alt="has the lantern">' : ''}</span></li>`;
    }).join('')}</ol>`;
  }

  const guard = (g, id) => g.picks.includes(id);
  const states = {
    reveal: (S, g) => ['Look at your card', `<p>Everyone has a secret on their own phone. ${plural(g.thorns, 'Thorn')} ${g.thorns === 1 ? 'is' : 'are'} hiding among you.</p>`,
      seats(S, (id) => (g.waiting.includes(id) ? { note: 'looking', cls: 'busy' } : { note: 'ready', cls: 'done' })), standIns(g.waiting)],

    propose: (S, g, w) => [`${esc(nameOf(g.leader))} is picking a guard of ${w.size}`, `<p>Tell them who you trust. ${g.candles.left === 1 ? '<b>This is the last candle: if this guard is turned down, the Thorns win.</b>' : 'If the table turns this guard down, a candle goes out.'}</p>`,
      seats(S, (id) => (guard(g, id) ? { note: 'picked', cls: 'picked' } : {})), standIns(g.waiting)],

    vote: (S, g) => [`Should they guard window ${g.window + 1}?`, `<p>${names(g.picks)}. ${g.seats.length - g.waiting.length} of ${g.seats.length} have voted.</p>`,
      seats(S, (id) => ({ cls: `${guard(g, id) ? 'picked' : ''} ${g.waiting.includes(id) ? 'busy' : 'done'}`, note: g.waiting.includes(id) ? 'thinking' : 'voted' })), standIns(g.waiting)],

    voteResult: (S, g, w) => {
      const p = w.proposals.at(-1);
      return [`<span class="${p.approved ? 'good' : 'bad'}">${p.approved ? 'The guard is sent' : 'Held back'}</span>`,
        `<p>${p.yes} to send, ${p.no} to hold.${p.approved ? '' : ` A candle goes out. ${g.candles.left ? `${g.candles.left} left.` : 'That was the last one.'}`}</p>`,
        seats(S, (id) => (p.votes ? { cls: `done ${guard(g, id) ? 'picked' : ''} ${p.votes[id] ? 'yes' : 'no'}`, note: p.votes[id] ? 'Send' : 'Hold' } : { cls: 'done', note: 'hidden by the incense' })), ''];
    },

    night: (S, g, w) => [`The guard is at window ${g.window + 1}`, `<p>${names(w.party)} are each secretly choosing to guard it or break it.${w.needs === 2 ? ' This window takes two blows to break.' : ''}</p>`,
      seats(S, (id) => (w.party.includes(id) ? { cls: `picked ${g.waiting.includes(id) ? 'busy' : 'done'}`, note: g.waiting.includes(id) ? 'choosing' : 'has chosen' } : { cls: 'aside' })), standIns(g.waiting)],

    nightResult: (S, g, w) => [`Window ${g.window + 1}`, '<p>&nbsp;</p>', seats(S, (id) => (w.party.includes(id) ? { cls: 'picked', note: 'on guard' } : { cls: 'aside' })), ''],

    lantern: (S, g) => [`${esc(nameOf(g.lantern.holder))} has the lantern`, `<p>${esc(nameOf(g.lantern.holder))} can check one person’s side in secret. Say who you think it should be.</p>`,
      seats(S, (id) => (id === g.lantern.holder ? { cls: 'picked busy', note: 'choosing' } : {})), standIns(g.waiting)],

    lit: (S, g) => {
      const { by, on } = g.lantern.lights.at(-1);
      return [`${esc(nameOf(by))} turns the lantern on ${esc(nameOf(on))}`, `<p>${esc(nameOf(by))} now knows which side ${esc(nameOf(on))} is on. Ask what they saw, but it might not be the truth.</p>`,
        seats(S, (id) => (id === on ? { cls: 'picked', note: 'gets the lantern next' } : id === by ? { cls: 'busy', note: 'looking' } : {})), standIns(g.waiting)];
    },

    strike: (S, g) => ['The Thorns show themselves', `<p>Three windows hold, but ${names(g.waiting)} gets one guess at who the Glazier is. Don’t give it away.</p>`,
      seats(S, (id) => (g.shownThorns.includes(id) ? { cls: 'thorn', note: g.waiting.includes(id) ? 'holds the hammer' : 'a Thorn' } : {})), standIns(g.waiting)],

    end: (S, g) => [`<span class="${g.winner === 'vigil' ? 'good' : 'bad'}">${ENDINGS[g.reason].title}</span>`, `<p>${h.why(g)}</p>`,
      `<ol class="company" style="--cols:${g.seats.length < 6 ? g.seats.length : Math.ceil(g.seats.length / 2)}">${[...g.seats].sort((a, b) => ROLES[g.roles[b]].side.localeCompare(ROLES[g.roles[a]].side)).map((id) => `<li>${picture(g.roles[id])}<div><b>${esc(nameOf(id))}</b><span class="${ROLES[g.roles[id]].side}">${ROLES[g.roles[id]].name}</span></div></li>`).join('')}</ol>`, ''],
  };

  // Every vote of the game at a glance, on one sheet of parchment: a row a player, a column a vote.
  function ledger(S) {
    const g = S.game, cast = g.windows.map((w, i) => ({ ...w, i })).filter((w) => w.proposals.length), last = cast.at(-1);
    if (!cast.length) return `<section class="ledger empty paper"><h3>Votes so far</h3><p>After the first vote, you’ll see here who voted for what, and who was on every guard.</p></section>`;
    const head = cast.map((w) => `<th scope="colgroup" colspan="${w.proposals.length}">${w.result ? `<img src="/art/seal-${w.result}.webp" alt="${w.result === 'held' ? 'Held' : 'Broken'}">` : ''}<b>${w.i + 1}</b></th>`).join('');
    // Two halves: one above the other on a wide screen, side by side on a tall one.
    const half = g.seats.length > 5 ? Math.ceil(g.seats.length / 2) : g.seats.length;
    const rows = (ids, from) => ids.map((id, n) => `<tr><th scope="row" class="${g.shownThorns?.includes(id) ? 'thorns' : ''}">${esc(nameOf(id))}</th>${cast.map((w) => w.proposals.map((p, k) => {
      const v = p.votes ? (p.votes[id] ? 'yes' : 'no') : 'veiled', on = p.party.includes(id), led = p.leader === id, at = (from + n) * 5 + w.i * 3 + k;
      return `<td class="${k ? '' : 'first'} ${p.approved ? '' : 'failed'} ${w === last && k === w.proposals.length - 1 ? 'fresh' : ''}" style="--n:${from + n}"><i class="${v}" role="img" aria-label="${v === 'yes' ? 'Send' : v === 'no' ? 'Hold' : 'Hidden'}${on ? ', on the guard' : ''}${led ? ', leading' : ''}">${h.ink({ yes: 'tick', no: 'cross', veiled: 'blot' }[v], at)}${on ? h.ink('ring', at + 1) : ''}${led ? h.ink('line', at + 2) : ''}</i></td>`;
    }).join('')).join('')}</tr>`).join('');
    const lights = (g.lantern?.lights ?? []).map((l) => `<li>${esc(nameOf(l.by))} checked ${esc(nameOf(l.on))} with the lantern after window ${l.window + 1}.</li>`).join('');
    return `<section class="ledger paper"><h3>Votes so far</h3>
      <div class="halves">${[g.seats.slice(0, half), g.seats.slice(half)].filter((x) => x.length).map((ids, i) => `<table><thead><tr><td></td>${head}</tr></thead><tbody>${rows(ids, i * half)}</tbody></table>`).join('')}</div>
      <ul class="legend"><li><i class="yes">${h.ink('tick', 1)}</i>Send</li><li><i class="no">${h.ink('cross', 1)}</i>Hold</li><li><i>${h.ink('ring', 1)}</i>On the guard</li><li><i>${h.ink('line', 1)}</i>Leading</li></ul>
      ${lights ? `<ul class="lights">${lights}</ul>` : ''}</section>`;
  }

  const leads = (g, id) => g.leader === id && !/^(end|strike)$/.test(g.phase);
  // Over each head in the hall: a name, and what that person is doing.
  function tag(S, t) {
    const g = S.game, p = S.players.find((x) => x.id === t.id), lost = p && !p.online && !p.stand;
    const note = lost ? 'lost connection' : t.note || (p?.stand ? 'a bot is standing in' : '');
    return `<div class="tag ${t.cls ?? ''} ${lost ? 'lost' : ''}" data-key="${t.id}" data-id="${t.id}">${t.role ? `<img src="/art/${t.role}.webp" alt="">` : ''}<b>${esc(p?.name ?? nameOf(t.id))}</b>${note ? `<small>${note}</small>` : ''}${g && (guarding(g, t) || leads(g, t.id) || (g.lantern?.holder === t.id && g.phase !== 'end')) ? `<span class="signs">${guarding(g, t) ? SHIELD : ''}${leads(g, t.id) ? `<i class="leads">${/^(reveal|propose|vote|voteResult)$/.test(g.phase) ? 'leads' : 'leads next'}</i>` : ''}${g.lantern?.holder === t.id && g.phase !== 'end' ? '<img src="/art/lantern.webp" alt="has the lantern">' : ''}</span>` : ''}</div>`;
  }

  return {
    // up(id): has this person's vote been turned over yet? told: may the result be said?
    hall(S, key, shown, { up, told, votes, tally }) {
      const g = S.game, w = g.windows[g.window]; let [title, text, , foot] = states[g.phase](S, g, w), list = last;
      if (g.phase === 'end') list = g.seats.map((id) => ({ id, note: ROLES[g.roles[id]].name, role: g.roles[id], cls: `who ${ROLES[g.roles[id]].side}` }));
      if (g.phase === 'voteResult') { list = last.map((t) => (up(t.id) ? { ...t, cls: `${t.cls ?? ''} turned` } : { id: t.id, note: 'voted', cls: `done ${guard(g, t.id) ? 'picked' : ''}` })); if (!tally) [title, text] = ['The votes are in', '<p>&nbsp;</p>']; }
      if (g.phase === 'nightResult') [title, text] = told ? [this.verdict(S).match(/<h2.*?<\/h2>/)[0].replace(/<\/?h2/g, (x) => x.replace('h2', 'span')), this.verdict(S).replace(/<h2.*?<\/h2>/, '')] : [`Window ${g.window + 1}`, '<p>The night is over. Did it hold?</p>'];
      const plaque = shown.map((x, i) => { const now = i === g.window && g.phase !== 'end' && !x.result; return `<div class="plate ${x.result ?? (now ? 'tonight' : 'next')}" data-key="w${i}" data-id="w${i}">${x.result === 'held' ? 'Held' : x.result === 'broken' ? 'Broken' : now ? `Guard of ${x.size}` : x.size}</div>`; }).join('');
      return { tags: plaque + list.map((t) => tag(S, t)).join(''),
        stage: `<div class="board" data-key="board"><section class="now ${g.phase === 'nightResult' && told ? 'loud' : ''}" data-act data-key="${key}"><h2>${title}</h2>${text}${/^(propose|vote|night)$/.test(g.phase) ? omenNote(w) : ''}${foot ?? ''}</section>${votes ? ledger({ ...S, game: { ...g, windows: shown.map((x, i) => ({ ...x, proposals: g.phase === 'voteResult' && i === g.window && !tally ? g.windows[i].proposals.slice(0, -1) : g.windows[i].proposals })) } }) : ''}</div>` };
    },
    hallLobby(S, { qr, url, roles }) {
      const n = S.players.length, spare = Math.max(0, S.limits.min - n);
      return { tags: S.players.map((p) => tag(S, { id: p.id, note: [p.id === S.host ? 'host' : '', p.bot ? 'bot' : ''].filter(Boolean).join(', ') })).join(''),
        stage: `<div class="board" data-key="board"><section class="porch" data-act data-key="lobby"><div class="qr">${qr}</div>
          <div class="how"><h2>Join on your phone</h2><p>Scan this, or open <b>${esc(url)}</b> and enter</p><p class="big">${S.code}</p>
          <p class="count">${n ? `${plural(n, 'player')} at the table${S.thorns ? `, ${plural(S.thorns, 'Thorn')} among them` : ''}.` : 'Nobody’s here yet.'}${spare ? ` ${spare} more ${spare === 1 ? 'is' : 'are'} needed.` : ''}</p>
          <p class="count">Extras: ${roles}.</p>
          ${S.control ? `<div class="pair">${n < S.limits.max ? btn('Add a bot', 'addBot', { cls: 'line' }) : ''}${btn('Change roles', 'manage', { cls: 'line' })}</div>` : ''}</div></section></div>` };
    },
    // The five windows, with what became of each.
    windows(S, shown) {
      const g = S.game;
      return `<ol class="great-row" data-key="great-row">${shown.map((w, i) => {
        const state = w.result ?? (i === g.window && g.phase !== 'end' ? 'now' : 'next');
        const text = w.result === 'held' ? 'Held' : w.result === 'broken' ? 'Broken' : state === 'now' ? `Guard of ${w.size}` : `${w.size}`;
        const under = w.result ? `${w.breaks ? plural(w.breaks, 'blow') : 'No blows'}. ${names(w.party)}.` : w.needs === 2 ? 'Takes two blows' : '';
        return `<li data-state="${state}" aria-label="Window ${i + 1}: ${text}"><div class="pane"><img class="dim" src="/art/window-${i + 1}.webp" alt=""><img class="whole" src="/art/window-${i + 1}.webp" alt=""><img class="gone" src="/art/broken-${i + 1}.webp" alt=""></div><p class="fate"><b>${text}</b><span>${under || '&nbsp;'}</span></p></li>`;
      }).join('')}</ol>`;
    },
    header(S, shown, candles) {
      const g = S.game, tally = (k) => shown.filter((w) => w.result === k).length, held = 3 - tally('held'), broken = 3 - tally('broken');
      const race = g.phase === 'end' ? `${tally('held')} held, ${tally('broken')} broken` : held <= 0 ? 'The Vigil has its three windows. One blow is left.' : broken <= 0 ? 'The Thorns have broken three windows.' : `The Vigil needs ${need(held)} more to hold. The Thorns need ${need(broken)} more broken.`;
      return `<div class="when"><b>${g.phase === 'end' ? 'Game over' : g.phase === 'strike' ? 'The last blow' : `Night ${g.window + 1} of 5`}</b><span>${race}</span></div>${candles}`;
    },
    stage(S, key, shown) {
      const g = S.game, w = g.windows[g.window], [title, text, body, foot] = states[g.phase](S, g, w);
      return `<div class="board ${g.phase === 'end' ? 'over' : ''}" data-key="board"><section class="now" data-act data-key="${key}"><h2>${title}</h2>${/^(propose|vote|night)$/.test(g.phase) ? omenNote(w) : ''}${text}${body}${foot}</section>
        ${ledger({ ...S, game: { ...g, windows: shown.map((x, i) => ({ ...x, proposals: g.windows[i].proposals })) } })}</div>`;
    },
    lobby(S, { qr, url, toggles }) {
      const n = S.players.length, spare = Math.max(0, S.limits.min - n);
      return `<div class="gather" data-act data-key="lobby">
        <section class="door"><h2>Join on your phone</h2><div class="qr">${qr}</div><p>Scan this, or open <b>${esc(url)}</b> and enter</p><p class="big">${S.code}</p></section>
        <section class="who"><h2>${n ? `${plural(n, 'player')}${S.thorns ? `, ${plural(S.thorns, 'Thorn')}` : ''}` : 'Nobody’s here yet'}</h2>
          <ul class="arrivals">${S.players.map((p) => `<li class="seat done" data-key="${p.id}"><b>${esc(p.name)}</b><small>${[p.id === S.host ? 'host' : '', p.bot ? 'bot' : '', p.online ? '' : 'lost connection'].filter(Boolean).join(', ') || '&nbsp;'}</small>${S.control ? `<button class="x" data-do="remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`).join('')}${Array.from({ length: spare }, () => '<li class="seat vacant"><b>&nbsp;</b><small>empty seat</small></li>').join('')}</ul>
          ${S.control && n < S.limits.max ? btn('Add a bot', 'addBot', { cls: 'line' }) : ''}</section>
        <fieldset class="setup"><legend>Extra roles and rules</legend>${toggles}</fieldset></div>`;
    },
    verdict(S) {
      const g = S.game, w = g.windows[g.window], held = w.result === 'held';
      const blows = w.breaks === 0 ? 'Nobody struck it.' : w.breaks === 1 ? 'One person struck it.' : `${cap(need(w.breaks))} people struck it.`;
      return `<h2 class="${held ? 'good' : 'bad'}">${held ? `Window ${g.window + 1} holds` : `Window ${g.window + 1} is broken`}</h2><p>${blows}${held && w.breaks ? ' That wasn’t enough to break it.' : ''} On guard: ${names(w.party)}.</p>`;
    },
  };
}
