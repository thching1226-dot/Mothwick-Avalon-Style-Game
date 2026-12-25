import qrcode from '/qrcode.mjs';
import { Net } from '/net.js';
import { Film, prepare } from '/films.js';
import { preload } from '/gl.js';
import { Sound } from '/audio.js';
import { ROLES, SIDES, SETUP, OMENS, ENDINGS, RULES } from '/copy.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bar = $('#bar'), scene = $('#scene'), stage = $('#stage'), sheet = $('#sheet'), toastBox = $('#toast'), ending = $('#ending');

let S = null; // the latest state from the server
let lan = null; // this computer's Wi-Fi address, when opened as localhost
const sound = new Sound();
const linkCode = /^\/([A-Za-z]{4})$/.exec(location.pathname)?.[1].toUpperCase() ?? '';
const ui = { linked: true, picks: [], strike: null, light: null, open: false, seen: false, sheet: null, key: '', name: '', code: linkCode, shown: '', film: null };

// ------------------------------------------------------------------- helpers

const me = () => S.game?.me;
const nameOf = (id) => S.players.find((p) => p.id === id)?.name ?? S.game?.names?.[id] ?? S.names[id] ?? 'Someone';
const named = (id) => (id === S.you ? 'You' : esc(nameOf(id)));
const listed = (items, join = 'and') =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${join} ${items.at(-1)}`;
const listNames = (ids) => {
  const mine = ids.includes(S.you);
  return listed([...(mine ? ['you'] : []), ...ids.filter((i) => i !== S.you).map((i) => esc(nameOf(i)))]);
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const btn = (text, act, { cls = '', data = '', off = false } = {}) =>
  `<button class="btn ${cls}" data-do="${act}" ${data} ${off ? 'aria-disabled="true"' : ''}>${text}</button>`;

let toastTimer;
function toast(text) {
  toastBox.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastBox.textContent = ''), 3200);
}

// Patch the page in place, so a tap isn't lost when someone else's move
// arrives while your finger is still down.
function morph(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName || from.dataset?.key !== to.dataset?.key) {
    from.replaceWith(to);
    return;
  }
  if (from.nodeType === 3) {
    if (from.data !== to.data) from.data = to.data;
    return;
  }
  for (const a of [...from.attributes]) if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
  for (const a of [...to.attributes]) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  if (from.dataset?.keep !== undefined) return; // a film is playing in here; leave it be
  if (from.nodeName === 'INPUT') {
    if (from.type === 'checkbox') from.checked = to.hasAttribute('checked');
    return;
  }
  fill(from, to);
}
function fill(from, to) {
  const olds = [...from.childNodes], news = [...to.childNodes];
  news.forEach((n, i) => (olds[i] ? morph(olds[i], n) : from.append(n)));
  olds.slice(news.length).forEach((n) => n.remove());
}
function put(el, html) {
  if (el.shown === html) return false;
  el.shown = html;
  const t = document.createElement('template');
  t.innerHTML = html;
  fill(el, t.content);
  return true;
}

// -------------------------------------------------------------------- pieces

function person(id, { tag = 'li', cls = '', note = '', mark = '', attrs = '' } = {}) {
  const p = S.players.find((x) => x.id === id);
  const bits = [note, S.game?.lantern?.holder === id && S.game.phase !== 'end' ? 'has the lantern' : '', p && !p.online && !p.stand ? 'lost connection' : '', p?.stand ? 'bot standing in' : ''].filter(Boolean);
  const inner = `<span>${named(id)}${bits.length ? `<small>${bits.join(', ')}</small>` : ''}</span>${mark ? `<span class="mark">${mark}</span>` : ''}`;
  return tag === 'button' ? `<li><button class="person ${cls}" ${attrs}>${inner}</button></li>` : `<li class="person ${cls}">${inner}</li>`;
}

// How the windows someone guarded turned out, e.g. "window 1 held, window 2 broken".
const record = (id) => S.game.windows.map((l, i) => (l.result && l.party.includes(id) ? `window ${i + 1} ${l.result}` : '')).filter(Boolean).join(', ');

function waitingFor(ids, doing) {
  const others = ids.filter((i) => i !== S.you);
  const lost = others.filter((i) => {
    const p = S.players.find((x) => x.id === i);
    return p && !p.online && !p.stand;
  });
  const line = others.length ? `<p class="wait">Waiting for ${listNames(others)} ${doing}.</p>` : '';
  const help = S.host === S.you
    ? lost.map((i) => btn(`Let a bot play for ${esc(nameOf(i))}`, 'standIn', { cls: 'line', data: `data-id="${i}"` })).join('')
    : '';
  return line + help;
}

function omenNote(l) {
  if (!l.omen) return '';
  const [title, text] = OMENS[l.omen];
  return `<p class="omen"><b>${title}</b>${text}</p>`;
}

function casement(open) {
  const m = me();
  const r = ROLES[m.role];
  const ids = m.knows.ids.map((i) => esc(nameOf(i)));
  let told = '';
  if (m.knows.kind === 'thorns') {
    told = `<p class="told">${ids.length === 1 ? 'The Thorn you see is' : 'The Thorns you see are'} ${listed(ids)}</p>`;
    if (S.game.options.shroud) told += '<p>The Shroud is hidden from you.</p>';
  } else if (m.knows.kind === 'glaziers') {
    told = ids.length === 2
      ? `<p class="told">${listed(ids, 'or')} is the Glazier</p><p>The other is the Forger.</p>`
      : `<p class="told">${ids[0]} is the Glazier</p>`;
  } else if (m.knows.kind === 'allies') {
    told = ids.length
      ? `<p class="told">Your fellow ${ids.length === 1 ? 'Thorn is' : 'Thorns are'} ${listed(ids)}</p>`
      : '<p class="told">You don’t know of any other Thorns</p>';
    if (S.game.options.splinter) told += '<p>The Splinter is with you too, but you don’t know who.</p>';
  }
  for (const l of S.game.lantern && S.game.phase !== 'lit' ? m.lit : []) told += `<p>Your lantern showed that ${esc(nameOf(l.on))} is with ${SIDES[l.side].replace('The', 'the')}.</p>`;
  return `<div class="casement ${open ? 'open' : ''}">
    <div class="card" ${open ? '' : 'aria-hidden="true"'}><div class="portrait ${r.side}">${picture(m.role)}</div>
      <div class="words"><h3>${r.name}</h3><p class="side ${r.side}">You’re with ${SIDES[r.side].replace('The', 'the')}</p>${told}<p>${r.about}</p></div></div>
    <div class="leaf l"></div><div class="leaf r"></div>
  </div>`;
}
// What the lantern showed, behind the same shutters as a card.
function lit(open) {
  const { on, side } = me().lit.at(-1);
  return `<div class="casement ${open ? 'open' : ''}">
    <div class="card" ${open ? '' : 'aria-hidden="true"'}><div class="portrait ${side}">${picture('lantern')}</div>
      <div class="words"><p class="told">${esc(nameOf(on))} is with</p><h3 class="${side}">${SIDES[side].replace('The', 'the')}</h3><p>The lantern shows someone’s side, not their role.</p></div></div>
    <div class="leaf l"></div><div class="leaf r"></div>
  </div>`;
}
const picture = (role) => `<img src="/art/${role}.webp" alt="" width="480" height="640" draggable="false">`;
const vista = (name, cls = '') => `<img class="vista ${cls}" src="/art/${name}.webp" alt="">`;
const holdButton = () => `<button class="btn hold ${ui.seen ? 'line' : ''}" data-hold>${ui.open ? 'Let go to hide' : 'Hold to open'}</button>`;

// ------------------------------------------------------------------- screens

function home() {
  const invited = !!linkCode;
  const back = net.saved;
  return `<form class="act" data-key="home" autocomplete="off">
    <p class="lede">Five windows, a long night, and traitors in the chapel. For 5 to 10 people, each on their own phone.</p>
    ${back ? btn(`Go back to room ${esc(back.code)} as ${esc(back.name)}`, 'rejoin', { cls: 'other', data: 'type="button"' }) : ''}
    <div class="field"><label for="name">Your name</label><input id="name" maxlength="14" placeholder="What friends call you" enterkeyhint="done"></div>
    ${invited
      ? `${btn(`Join room ${linkCode}`, 'join', { data: 'type="submit"' })}
         ${btn('Start my own room instead', 'fresh', { cls: 'line', data: 'type="button"' })}`
      : `<div class="joinrow"><div class="field"><label for="code">Room code</label><input id="code" class="code" maxlength="4" placeholder="ABCD" autocapitalize="characters" spellcheck="false" enterkeyhint="go"></div>
         ${btn('Join room', 'join', { data: 'type="submit"' })}</div>
         ${btn('Start a new room', 'create', { cls: 'line', data: 'type="button"' })}`}
    <div class="links"><button type="button" class="quiet" data-do="rules">How to play</button><button type="button" class="quiet" data-do="films">Watch the endings</button></div>
  </form>`;
}

const inviteUrl = () => `${lan ?? location.origin}/${S.code}`;
let qrFor = '', qrSvg = '';
function qr(url) {
  if (qrFor !== url) {
    const q = qrcode(0, 'M');
    q.addData(url);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    qrSvg = `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="QR code to join room ${S.code}" shape-rendering="crispEdges"><path d="${d}" fill="#1B1621"/></svg>`;
    qrFor = url;
  }
  return qrSvg;
}

function lobby() {
  const host = S.host === S.you;
  const n = S.players.length;
  const people = S.players.map((p) => {
    const note = [p.id === S.host ? 'host' : '', p.bot ? 'bot' : '', p.online ? '' : 'lost connection'].filter(Boolean).join(', ');
    return `<li class="person"><span>${p.id === S.you ? `${esc(p.name)} (you)` : esc(p.name)}${note ? `<small>${note}</small>` : ''}</span>
      ${host && p.id !== S.you ? `<button class="x" data-do="remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`;
  }).join('');
  const toggles = SETUP.map(([k, title, text]) => `<label class="toggle">${ROLES[k] || k === 'lantern' ? picture(k) : '<i class="none" aria-hidden="true">?</i>'}<b>${title}</b><span>${text}</span>
    <input type="checkbox" role="switch" data-option="${k}" ${S.options[k] ? 'checked' : ''} ${host ? '' : 'disabled'}></label>`).join('');
  return `<section class="act" data-key="lobby">
    <div class="invite"><div class="qr">${qr(inviteUrl())}</div>
      <div><p>Scan this, or enter the room code</p><p class="big">${S.code}</p><button class="quiet" data-do="invite">Share the link</button></div></div>
    <h2>${plural(n, 'player')}${S.thorns ? `, ${plural(S.thorns, 'Thorn')}` : ''}</h2>
    <ul class="people">${people}</ul>
    ${host && n < S.limits.max ? btn('Add a bot', 'addBot', { cls: 'line' }) : ''}
    <fieldset class="setup"><legend>Extra roles and rules</legend>${toggles}</fieldset>
    <div class="foot">${S.problem ? `<p class="wait">${S.problem}</p>` : ''}
      ${host ? btn('Deal the cards', 'start', { off: !!S.problem }) : S.problem ? '' : `<p class="wait">Waiting for ${esc(nameOf(S.host))} to deal the cards.</p>`}</div>
  </section>`;
}

const screens = {
  reveal(g) {
    const done = g.me.ready;
    return `<h2>${done ? 'You’re ready' : 'Your secret is behind the shutters'}</h2>
      <p class="hint">${done ? 'You can check your card at any time during the game.' : 'Make sure nobody can see your screen. Hold the button to open them, and let go to hide your card.'}</p>
      ${casement(ui.open)}
      <div class="foot">${done ? holdButton() + waitingFor(g.waiting, 'to look') : `<div class="pair">${holdButton()}${btn('I’ve seen it', 'ready', { off: !ui.seen })}</div>`}</div>`;
  },

  propose(g, l) {
    if (g.leader !== S.you) {
      return `${omenNote(l)}<h2>${named(g.leader)} is picking a guard of ${l.size}</h2>
        ${g.picks.length ? `<p class="names">${cap(listNames(g.picks))}</p>` : '<p>Nobody picked yet. Tell them who you trust.</p>'}
        <div class="foot">${waitingFor(g.waiting, 'to pick a guard')}</div>`;
    }
    const left = l.size - ui.picks.length;
    const people = g.seats.map((id) => {
      const on = ui.picks.includes(id);
      const barred = l.omen === 'leaderStays' && id === S.you;
      return person(id, { tag: 'button', note: barred ? 'staying behind' : record(id), attrs: `data-do="pick" data-id="${id}" aria-pressed="${on}" ${barred || (!on && !left) ? 'aria-disabled="true"' : ''}` });
    }).join('');
    return `${omenNote(l)}<h2>You lead. Pick ${l.size} people</h2>
      <p class="hint">${l.omen === 'leaderStays' ? 'You can’t pick yourself tonight.' : 'You can pick yourself.'} Everyone votes on your guard next.</p>
      <ul class="people">${people}</ul>
      <div class="foot">${btn(left ? `Pick ${left} more` : 'Put it to a vote', 'propose', { off: left > 0 })}</div>`;
  },

  vote(g, l) {
    const v = g.me.vote;
    return `${omenNote(l)}<h2>Should they guard window ${g.window + 1}?</h2>
      <ul class="people">${g.picks.map((id) => person(id, { note: record(id) })).join('')}</ul>
      <p>${named(g.leader)} picked them. ${g.candles.left === 1 ? '<b>This is the last candle. If they’re held back, the Thorns win.</b>' : 'If they’re held back, a candle goes out.'}</p>
      <div class="foot"><div class="pair">
        ${btn('Send them', 'vote', { data: `data-yes="1" aria-pressed="${v === true}"` })}
        ${btn('Hold back', 'vote', { cls: 'other', data: `data-yes="" aria-pressed="${v === false}"` })}</div>
        ${v === null ? '<p class="wait">Votes are shown once everyone is in.</p>' : `<p class="wait">You voted to ${v ? 'send them' : 'hold them back'}. You can change it until the last vote is in.</p>`}
        ${v === null ? '' : waitingFor(g.waiting, 'to vote')}</div>`;
  },

  voteResult(g, l) {
    const p = l.proposals.at(-1);
    const votes = p.votes
      ? `<ul class="people">${g.seats.map((id) => person(id, { cls: p.votes[id] ? 'yes' : 'no', mark: p.votes[id] ? 'Send' : 'Hold' })).join('')}</ul>`
      : '<p>The incense hides who voted which way.</p>';
    return `<h2 class="verdict ${p.approved ? 'good' : 'bad'}">${p.approved ? 'The guard is sent' : 'Held back'}</h2>
      <p>${p.yes} to send, ${p.no} to hold.${p.approved ? '' : ` A candle goes out. ${g.candles.left ? `${g.candles.left} left.` : 'That was the last one.'}`}</p>${votes}`;
  },

  night(g, l) {
    if (!l.party.includes(S.you) || g.me.played) {
      return `<h2>${g.me.played ? 'You’ve played your card' : `${cap(listNames(l.party))} are guarding window ${g.window + 1}`}</h2>
        <p>${g.me.played ? 'The cards get shuffled, so nobody can tell which was yours.' : 'Each of them is secretly choosing to guard it or break it.'}</p>
        ${vista(`window-${g.window + 1}`)}
        <div class="foot">${waitingFor(g.waiting, 'to choose')}</div>`;
    }
    // Which side each choice sits on changes, so a glance at your thumb tells nobody anything.
    const flip = (S.code.charCodeAt(0) + S.you.charCodeAt(1) * 7 + ui.salt + g.window) % 2;
    const pair = [btn('Guard it', 'play', { data: 'data-guard="1"' }), btn('Break it', 'play', { cls: 'blow', data: 'data-guard=""' })];
    return `${omenNote(l)}<h2>You’re guarding window ${g.window + 1}</h2>
      <p>Hide your screen and choose. Everyone will see how many blows it took, but not whose. The Vigil can only guard.</p>
      ${l.needs === 2 ? '<p>This window takes two blows to break.</p>' : ''}
      ${vista(`window-${g.window + 1}`)}
      <div class="foot"><div class="pair">${flip ? pair.reverse().join('') : pair.join('')}</div></div>`;
  },

  nightResult(g, l) {
    const held = l.result === 'held';
    const blows = l.breaks === 0 ? 'Nobody struck it.' : l.breaks === 1 ? 'One person struck it.' : `${l.breaks} people struck it.`;
    return `<div class="fx" data-keep data-window="${g.window + 1}" data-result="${l.result}" aria-hidden="true"></div>
      ${ui.reveal !== ui.key ? '<h2 class="verdict">&nbsp;</h2><p>&nbsp;</p>' : `<h2 class="verdict late ${held ? 'good' : 'bad'}">${held ? `Window ${g.window + 1} holds` : `Window ${g.window + 1} is broken`}</h2>
      <p class="late">${blows}${held && l.breaks ? ' That wasn’t enough to break it.' : ''} ${l.party.includes(S.you) ? 'You were on guard with' : 'On guard:'} ${listNames(l.party.filter((i) => i !== S.you))}.</p>`}`;
  },

  lantern(g) {
    const holder = g.lantern.holder;
    if (holder !== S.you) {
      return `<h2>${named(holder)} has the lantern</h2>
        <p>${named(holder)} can check one person’s side in secret. Say who you think it should be.</p>
        ${vista('lantern', 'glow')}
        <div class="foot">${waitingFor(g.waiting, 'to pick someone')}</div>`;
    }
    const people = g.seats.filter((id) => id !== S.you).map((id) => {
      const can = g.me.canLight.includes(id);
      return person(id, { tag: 'button', note: can ? record(id) : 'has already held it', attrs: `data-do="light" data-id="${id}" aria-pressed="${ui.light === id}" ${can ? '' : 'aria-disabled="true"'}` });
    }).join('');
    return `<h2>You have the lantern. Who will you check?</h2>
      <p class="hint">Only you will see their side. Everyone sees who you picked, and the lantern goes to them next.</p>
      <ul class="people">${people}</ul>
      <div class="foot">${btn(ui.light ? `Check ${esc(nameOf(ui.light))}` : 'Pick one person', 'shine', { off: !ui.light })}</div>`;
  },

  lit(g) {
    const { by, on } = g.lantern.lights.at(-1);
    if (by === S.you) {
      return `<h2>You turn the lantern on ${esc(nameOf(on))}</h2>
        <p class="hint">Make sure nobody can see your screen. You can tell the others what you saw, or lie.</p>
        ${lit(ui.open)}
        <div class="foot"><div class="pair">${holdButton()}${btn('I’ve seen it', 'lower', { off: !ui.seen })}</div></div>`;
    }
    return `<h2>${named(by)} ${by === S.you ? 'turn' : 'turns'} the lantern on ${on === S.you ? 'you' : esc(nameOf(on))}</h2>
      <p>${named(by)} now knows which side ${on === S.you ? 'you’re' : `${esc(nameOf(on))} is`} on. ${on === S.you ? 'The lantern is yours next.' : `Next, the lantern goes to ${esc(nameOf(on))}.`} Ask what ${named(by)} saw, but it might not be the truth.</p>
      ${vista('lantern', 'glow')}
      <div class="foot">${waitingFor(g.waiting, 'to lower it')}</div>`;
  },

  strike(g) {
    const thorns = `<p class="names">${cap(listNames(g.shownThorns))}</p>`;
    if (g.me.role === 'breaker') {
      const people = g.seats.filter((id) => !g.shownThorns.includes(id))
        .map((id) => person(id, { tag: 'button', attrs: `data-do="aim" data-id="${id}" aria-pressed="${ui.strike === id}"` })).join('');
      return `<h2>Who is the Glazier?</h2><p>Three windows hold, so this is your last chance. Talk it over with the other Thorns, then name one person. Get it right and the Thorns win.</p>
        <ul class="people">${people}</ul>
        <div class="foot">${btn(ui.strike ? `Strike ${esc(nameOf(ui.strike))}` : 'Pick one person', 'strike', { cls: 'blow', off: !ui.strike })}</div>`;
    }
    const mine = g.shownThorns.includes(S.you);
    return `<h2>Three windows hold, and the Thorns show themselves</h2>${thorns}
      <p>${mine ? 'Talk it over out loud. The Breaker gets one guess at who the Glazier is.' : 'The Breaker gets one guess at who the Glazier is. Don’t give it away.'}</p>
      ${vista('breaker', 'dread')}
      <div class="foot">${waitingFor(g.waiting, 'to name the Glazier')}</div>`;
  },

  end(g) {
    const order = [...g.seats].sort((a, b) => ROLES[g.roles[b]].side.localeCompare(ROLES[g.roles[a]].side));
    const cast = order.map((id) => {
      const r = ROLES[g.roles[id]];
      return `<li>${picture(g.roles[id])}<div><b>${named(id)}</b><span class="${r.side}">${r.name}</span></div></li>`;
    }).join('');
    const host = S.host === S.you;
    return `<h2 class="verdict ${g.winner === 'vigil' ? 'good' : 'bad'}">${ENDINGS[g.reason].title}</h2><p>${why(g)}</p>
      <ul class="cast">${cast}</ul>
      ${btn('Watch the ending again', 'replay', { cls: 'line' })}
      <div class="foot">${host
        ? `${S.problem ? `<p class="wait">${S.problem}</p>` : ''}${btn('Play again', 'start', { off: !!S.problem })}${btn('Change players or roles', 'lobby', { cls: 'line' })}`
        : `<p class="wait">Waiting for ${esc(nameOf(S.host))} to start another game.</p>`}</div>`;
  },
};

function why(g) {
  const who = (id) => (id === S.you ? 'you' : esc(nameOf(id)));
  const glazier = g.seats.find((s) => g.roles[s] === 'glazier');
  return {
    threeBroken: 'Three windows are broken, and the briars have come in.',
    noCandles: 'The last candle went out while you argued.',
    glazierFound: `Three windows held, but the Breaker found the Glazier. It was ${who(glazier)}.`,
    glazierSafe: `Three windows held until dawn. The Breaker struck ${who(g.strike)}, but the Glazier was ${who(glazier)}.`,
  }[g.reason];
}

function log() {
  const g = S.game;
  const rows = g.windows.map((l, i) => {
    if (!l.proposals.length) return '';
    const head = l.result ? `${l.result === 'held' ? 'Held' : 'Broken'}, ${l.breaks === 0 ? 'no blows' : plural(l.breaks, 'blow')}` : 'Tonight';
    const tries = l.proposals.map((p) => {
      const no = p.votes ? g.seats.filter((s) => !p.votes[s]) : null;
      return `<li><b>${p.leader === S.you ? 'You' : esc(nameOf(p.leader))} picked ${p.leader === S.you ? listNames(p.party).replace(/^you/, 'yourself') : listNames(p.party)}.</b> ${p.approved ? 'Sent' : 'Held back'}, ${p.yes} to ${p.no}.
        ${no === null ? 'Incense hid the votes.' : no.length ? `${cap(listNames(no))} voted to hold.` : 'Nobody voted to hold.'}</li>`;
    }).join('');
    const light = g.lantern?.lights.find((x) => x.window === i);
    const shone = light ? `<li><b>${named(light.by)} checked ${light.on === S.you ? 'you' : esc(nameOf(light.on))} with the lantern.</b></li>` : '';
    return `<section><h3>Window ${i + 1}. ${head}</h3><ul class="log">${tries}${shone}</ul></section>`;
  }).join('');
  return rows || '<p>No votes yet. Every guard and every vote will be listed here.</p>';
}

const sheets = {
  sound: () => ['Sound', `
    <label class="toggle plain"><b>Music on this phone</b><span>A different piece for each part of the game.</span><input type="checkbox" role="switch" data-sound="music" ${sound.music ? 'checked' : ''}></label>
    <label class="toggle plain"><b>Sound effects on this phone</b><span>Glass, bells, wind and footsteps.</span><input type="checkbox" role="switch" data-sound="effects" ${sound.effects ? 'checked' : ''}></label>
    ${S && S.host === S.you ? `<label class="toggle plain"><b>Play on everyone’s phone</b><span>Turn this on if you’re not in the same room. At one table, leave it off so your phone is the only speaker.</span><input type="checkbox" role="switch" data-sound="all" ${S.soundAll ? 'checked' : ''}></label>` : ''}
    <p class="wait">${S && !S.soundAll && S.host !== S.you ? `${esc(nameOf(S.host))}’s phone is playing the sound for the table. ` : ''}Hear nothing? Check that the phone isn’t on silent.</p>`],
  rules: () => ['How to play', `<div class="rules">${RULES}</div>`],
  log: () => ['What’s happened so far', log()],
  card: () => ['Your card', `<p>Make sure nobody can see your screen.</p>${casement(ui.open)}${holdButton()}`],
  room: () => [`Room ${S.code}`, S.game && S.game.phase !== 'end'
    ? `<p>New people can join when this game ends.</p>${btn('Leave the room', 'leave', { cls: 'other' })}`
    : `<div class="invite"><div class="qr">${qr(inviteUrl())}</div><p>Scan this to join, or enter the code at the same address.</p></div>${btn('Share the link', 'invite')}`],
  films: () => ['How a game can end', `<div class="films">${Object.entries(ENDINGS).map(([k, e]) => `<button data-do="film" data-reason="${k}"><img src="/art/${{ glazierSafe: 'rose', glazierFound: 'breaker', threeBroken: 'broken-3', noCandles: 'thorn' }[k]}.webp" alt=""><b>${e.name}</b><span>${e.title}. ${e.how}</span></button>`).join('')}</div>`],
  leave: () => ['Leave this room?', `<p>${S.game && S.game.phase !== 'end' ? 'A bot will finish the game for you, and you won’t be able to come back to it.' : 'You can join again with the code.'}</p>${btn('Leave the room', 'reallyLeave', { cls: 'other' })}`],
  invite: () => ['Invite people', `<p>Send this link:</p><p class="names" style="user-select:all;overflow-wrap:anywhere">${esc(inviteUrl())}</p>`],
};

// -------------------------------------------------------------------- render

function render() {
  const g = S?.game;
  const key = !S ? 'home' : !g ? 'lobby' : `${g.phase}:${g.window}:${g.windows[g.window].proposals.length}`;
  const ended = key.startsWith('end') && ui.key !== key && /night|vote|strike/.test(ui.key);
  if (S) { warm(); sound.hear(S.soundAll || S.host === S.you); }
  if (key !== ui.key) {
    if (!key.startsWith('end')) closeEnding();
    const moved = ui.key !== '';
    if (g?.phase === 'vote' && !calm()) prepare().catch(() => {}); // get the 3D ready while people vote
    const wasLobby = ui.key === 'lobby' || ui.key === 'home' || ui.key.startsWith('end');
    ui.key = key;
    ui.picks = g?.phase === 'propose' && g.leader === S.you ? [...g.picks] : [];
    ui.strike = null;
    ui.light = null;
    ui.open = false;
    ui.salt = Math.floor(Math.random() * 1000);
    toastBox.textContent = '';
    if ((g?.phase === 'reveal' && wasLobby) || g?.phase === 'lit') ui.seen = false;
    if (ui.sheet && !['rules', 'log', 'films', 'sound'].includes(ui.sheet)) closeSheet();
    scrollTo(0, 0);
    nudge();
    mood();
    mark(g, moved);
  }
  document.body.classList.toggle('home', !S);

  const playing = g?.me && g.phase !== 'end';
  put(bar, S ? `<button class="room" data-do="room" aria-label="Room ${S.code}: invite people or leave">${S.code}</button>
    ${playing && g.phase !== 'reveal' ? '<button class="quiet" data-do="card">My card</button>' : ''}
    ${g && g.phase !== 'reveal' ? '<button class="quiet" data-do="log">Votes</button>' : ''}
    <button class="quiet" data-do="rules">Rules</button><button class="quiet icon" data-do="sound" aria-label="Sound">${sound.music || sound.effects ? '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.6L12.5 19V5L7.6 9.5Z"/><path class="w" d="M15.5 9a4 4 0 0 1 0 6M18 6.2a8 8 0 0 1 0 11.6"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.6L12.5 19V5L7.6 9.5Z"/><path class="w" d="m16 9.5 5 5m0-5-5 5"/></svg>'}</button>${playing ? '' : '<button class="quiet" data-do="leave">Leave</button>'}` : '');

  scene.hidden = !!S && (!g || /reveal|end/.test(g.phase) || (g.phase === 'lit' && g.lantern.holder === S.you));
  if (!S) put(scene, '<div class="great" data-key="great"><img src="/art/rose.webp" alt="" width="900" height="900"></div><h1>Thornglass</h1>');
  // Keep the row of windows from giving the result away before the glass does.
  const secret = g?.phase === 'nightResult' && ui.reveal !== key;
  const shown = g?.windows.map((l, i) => (secret && i === g.window ? { ...l, result: null } : l));
  document.body.classList.toggle('red', !!shown && shown.filter((l) => l.result === 'broken').length === 2 && g.phase !== 'end' || g?.phase === 'strike');
  document.querySelectorAll('#light i').forEach((el, i) => (el.style.opacity = shown ? (shown[i].result === 'held' ? 1 : 0) : ''));
  if (g) {
    const l = shown[g.window];
    const tally = (k) => shown.filter((x) => x.result === k).length;
    const { total, left } = g.candles;
    put(scene, `<ol class="row" data-key="row">${shown.map((w, i) => {
      const state = w.result ?? (i === g.window ? 'now' : 'next');
      return `<li data-state="${state}" aria-label="Window ${i + 1}: ${w.result ?? `a guard of ${w.size}`}"><div class="pane"><img class="whole" src="/art/window-${i + 1}.webp" alt=""><img class="gone" src="/art/broken-${i + 1}.webp" alt=""></div><span class="plaque">${w.size}</span></li>`;
    }).join('')}</ol>
    <div class="status"><div><b>Night ${g.window + 1} of 5</b><span>${tally('held')} held, ${tally('broken')} broken${l.needs === 2 && !l.result ? '. Takes two blows' : ''}</span></div>
      <div class="candles" role="img" aria-label="${plural(left, 'candle')} left of ${total}">${Array.from({ length: total }, (_, i) => `<i class="candle ${i >= left ? 'spent' : ''}"></i>`).join('')}</div></div>`);
  }

  if (!S) put(stage, home());
  else if (!g) put(stage, lobby());
  else if (!g.me) {
    put(stage, `<section class="act" data-key="watch"><h2>You’re in for the next game</h2><p>The last one just ended. Waiting for ${esc(nameOf(S.host))} to deal the cards.</p></section>`);
  } else {
    put(stage, `<section class="act" data-key="${key}">${screens[g.phase](g, g.windows[g.window])}</section>`);
    if (g.phase === 'nightResult' && ui.playing !== key) {
      ui.playing = key;
      const el = stage.querySelector('.fx'), { window: n, result } = el.dataset;
      // The words wait for the glass: they appear when the film reaches that moment.
      const tell = () => { if (ui.key === key && ui.reveal !== key) { ui.reveal = key; render(); } };
      const still = () => { el.innerHTML = `<img src="/art/${result === 'held' ? 'window' : 'broken'}-${n}.webp" alt="">`; sound.play(result === 'held' ? 'held' : 'lost', { gain: 0.8 }); setTimeout(tell, 0); };
      if (calm()) still();
      else show(new Film(el, 'window', { window: Number(n), result }, { sound, onTitle: tell })).catch(still);
      setTimeout(tell, 7000);
    }
    // Play the ending once, but not for someone who only just opened the page.
    if (g.phase === 'end' && ended) playEnding(g.reason, why(g));
  }
  renderSheet();
}

function playEnding(reason, text) {
  const e = ENDINGS[reason], g = S?.game;
  ui.film?.stop();
  closeSheet();
  const caption = ending.querySelector('.caption'), title = ending.querySelector('h2'), button = ending.querySelector('.btn');
  caption.classList.remove('on');
  title.className = e.side;
  title.textContent = e.title;
  ending.querySelector('p').innerHTML = text;
  button.textContent = 'Skip';
  if (!ending.open) ending.showModal();
  const el = ending.querySelector('.screen');
  el.replaceChildren();
  el.style.backgroundImage = '';
  sound.scene(null);
  const options = { thorns: g?.thorns ?? 3 };
  const broken = g?.windows.map((w, i) => (w.result === 'broken' ? i + 1 : 0)).filter(Boolean) ?? [];
  if (reason === 'threeBroken' && broken.length >= 3) options.windows = broken;
  const done = () => (button.textContent = S ? 'See who was who' : 'Back');
  const job = (ui.job = {});
  // The last frame, for phones set to reduce motion or without 3D.
  const still = () => {
    if (ui.job !== job) return;
    el.style.backgroundImage = `url(/3d/end-${reason}.webp)`;
    caption.classList.add('on'); done(); sound.begin(reason);
  };
  if (calm()) return still();
  const film = (ui.film = new Film(el, reason, options, { onTitle: () => caption.classList.add('on'), onEnd: done, sound }));
  setTimeout(() => { if (ui.job === job) caption.classList.add('on'); }, 13000); // on a very slow phone, don't leave people guessing
  show(film).catch((e) => { console.info('Showing a still instead:', e.message); still(); });
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
async function show(film) {
  await film.build();
  if (!film.stopped) film.start();
}
function closeEnding() {
  ui.film?.stop();
  ui.film = null;
  ui.job = null;
  sound.end();
  if (ending.open) ending.close();
  mood();
}
ending.addEventListener('close', () => { ui.film?.stop(); ui.film = null; ui.job = null; sound.end(); mood(); });

// Which music suits this moment.
function mood() {
  const g = S?.game;
  if (ending.open) return;
  sound.scene(!S ? null : !g || !g.me ? 'vespers' : { reveal: 'shutters', propose: 'council', vote: 'ballot', voteResult: 'council', night: 'watch', nightResult: null, lantern: 'watch', lit: 'watch', strike: 'lastblow', end: 'vespers' }[g.phase]);
}
// The sound that marks a change everyone can see.
function mark(g, last) {
  if (!g) return;
  if (g.phase === 'reveal') sound.play('deal', { gain: 0.8 });
  if (g.phase === 'vote') sound.play('toll', { gain: 0.8 });
  if (g.phase === 'voteResult') {
    const sent = g.windows[g.window].proposals.at(-1).approved;
    sound.play(sent ? 'send' : 'back', { gain: 0.8 });
    if (!sent) sound.play('puff', { gain: 0.7, after: 0.35, pan: 0.4 });
  }
  if (g.phase === 'lit') sound.play('lantern', { gain: 0.8 });
  if (last && g.waiting.includes(S.you) && /propose|night$|strike|lantern/.test(g.phase)) sound.play('yours', { gain: 0.8 });
}

// Fetch every portrait for everyone, so what a phone downloads says nothing about its card.
let fetched = false;
function warm() {
  if (fetched) return;
  fetched = true;
  for (const n of [...Object.keys(ROLES), 'lantern', ...[1, 2, 3, 4, 5].flatMap((i) => [`window-${i}`, `broken-${i}`])]) new Image().src = `/art/${n}.webp`;
  // then the films, one at a time, so they never hold up the game
  if (!calm()) (async () => { for (const n of ['window-1', 'window-2', 'window-3', 'window-4', 'window-5', 'glazier', 'rose']) await preload(n).catch(() => {}); })();
}

function renderSheet() {
  if (!ui.sheet) return;
  const [title, body] = sheets[ui.sheet]();
  put(sheet, `<div class="act" data-key="${ui.sheet}"><h2 id="sheet-title">${title}</h2>${body}${btn('Close', 'close', { cls: 'line' })}</div>`);
}
function openSheet(name) {
  ui.sheet = name;
  ui.open = false;
  renderSheet();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function closeSheet() {
  ui.sheet = null;
  ui.open = false;
  if (sheet.open) sheet.close();
}
sheet.addEventListener('close', () => {
  ui.sheet = null;
  ui.open = false;
});
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet();
});

// A short buzz when the game needs something from you.
function nudge() {
  const g = S?.game;
  if (g?.waiting.includes(S.you) && g.phase !== 'reveal' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60);
}

// --------------------------------------------------------------------- input

const act = (a) => {
  if (!net.send({ t: 'act', a })) toast('You’re offline. Trying to reconnect.');
};
const enter = (t) => {
  const name = $('#name').value.trim();
  if (!name) {
    $('#name').focus();
    return toast('Type your name first.');
  }
  const code = linkCode || $('#code')?.value.trim().toUpperCase();
  if (t === 'join' && !/^[A-Z]{4}$/.test(code)) {
    $('#code')?.focus();
    return toast('The room code is four letters.');
  }
  if (!net.send(t === 'join' ? { t, code, name } : { t, name })) toast('Can’t reach the server yet. Try again in a moment.');
};

async function share() {
  const url = inviteUrl();
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Thornglass', text: `Join my Thornglass room, ${S.code}`, url });
    await navigator.clipboard.writeText(url);
    toast('Link copied.');
  } catch (e) {
    if (e.name !== 'AbortError') openSheet('invite');
  }
}

const actions = {
  sound: () => openSheet('sound'),
  join: () => enter('join'),
  create: () => enter('create'),
  rejoin: () => net.send({ t: 'resume', ...net.saved }) || toast('Can’t reach the server yet. Try again in a moment.'),
  fresh: () => (location.href = '/'),
  rules: () => openSheet('rules'),
  card: () => openSheet('card'),
  log: () => openSheet('log'),
  films: () => openSheet('films'),
  film: ({ reason }) => playEnding(reason, ENDINGS[reason].how),
  replay: () => playEnding(S.game.reason, why(S.game)),
  endingDone: closeEnding,
  room: () => openSheet('room'),
  leave: () => openSheet('leave'),
  close: closeSheet,
  reallyLeave: () => act({ type: 'leave' }),
  invite: share,
  addBot: () => act({ type: 'addBot' }),
  remove: (d) => act({ type: 'remove', id: d.id }),
  standIn: (d) => act({ type: 'standIn', id: d.id }),
  start: () => act({ type: 'start' }),
  lobby: () => act({ type: 'lobby' }),
  ready: () => act({ type: 'ready' }),
  pick: ({ id }) => {
    ui.picks = ui.picks.includes(id) ? ui.picks.filter((x) => x !== id) : [...ui.picks, id];
    act({ type: 'pick', ids: ui.picks });
    render();
  },
  propose: () => act({ type: 'propose' }),
  vote: (d) => act({ type: 'vote', yes: !!d.yes }),
  play: (d) => {
    if (!d.guard && me().side === 'vigil') return toast('The Vigil can only guard the window.');
    act({ type: 'play', guard: !!d.guard });
  },
  aim: ({ id }) => {
    ui.strike = id;
    render();
  },
  strike: () => act({ type: 'strike', id: ui.strike }),
  light: ({ id }) => {
    ui.light = id;
    render();
  },
  shine: () => act({ type: 'shine', id: ui.light }),
  lower: () => act({ type: 'lower' }),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do]');
  if (!el) return;
  if (el.closest('form')) e.preventDefault();
  if (el.getAttribute('aria-disabled') === 'true') return;
  sound.play(el.dataset.do === 'vote' ? 'seal' : 'tap');
  actions[el.dataset.do](el.dataset);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  enter(linkCode || $('#code')?.value ? 'join' : 'create');
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.option;
  if (k) act({ type: 'options', options: { [k]: e.target.checked } });
  const s = e.target.dataset?.sound;
  if (s === 'all') act({ type: 'soundAll', on: e.target.checked });
  else if (s) { sound.set(s, e.target.checked); render(); }
});

// Hold to look at your card. Letting go, or anything interrupting, hides it.
const slide = (open) => {
  if (ui.open === open) return;
  ui.open = open;
  sound.play(open ? 'shutter' : 'shut');
  if (open) ui.opened = Date.now();
  else if (Date.now() - ui.opened > 350) ui.seen = true;
  render();
};
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-hold]');
  if (!b) return;
  b.setPointerCapture?.(e.pointerId);
  slide(true);
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => slide(false));
addEventListener('blur', () => slide(false));
document.addEventListener('visibilitychange', () => document.hidden && slide(false));
document.addEventListener('contextmenu', (e) => e.target.closest('.hold, .casement') && e.preventDefault());
document.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('[data-hold]')) {
    e.preventDefault();
    slide(true);
  }
});
document.addEventListener('keyup', (e) => (e.key === ' ' || e.key === 'Enter') && slide(false));

// Keep the screen awake during a game, where the browser allows it.
let lock = null;
async function stayAwake() {
  if (!S?.game || lock || document.hidden) return;
  try {
    lock = await navigator.wakeLock?.request('screen');
    lock?.addEventListener('release', () => (lock = null));
  } catch { /* low battery or not supported */ }
}
document.addEventListener('visibilitychange', stayAwake);
document.addEventListener('pointerdown', stayAwake);

// --------------------------------------------------------------------- start

const net = new Net({
  link(up) {
    if (!up && S) toast('Connection lost. Reconnecting.');
    ui.linked = up;
  },
  seat(m) {
    if (location.pathname !== `/${m.code}`) history.replaceState(null, '', `/${m.code}`);
  },
  state(m) {
    S = m.s;
    render();
  },
  error(m) {
    toast(m.message);
    if (m.code === 'no-room') toHome();
  },
  gone(m) {
    toast(m.reason);
    toHome();
  },
});

function toHome() {
  if (S) {
    // Reload without the old code in the address, after the message has been read.
    S = null;
    closeSheet();
    history.replaceState(null, '', '/');
    setTimeout(() => location.reload(), 1600);
  }
  render();
}

if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  fetch('/address').then((r) => r.json()).then((a) => {
    lan = a.lan;
    if (S) render();
  }).catch(() => {});
}
render();
