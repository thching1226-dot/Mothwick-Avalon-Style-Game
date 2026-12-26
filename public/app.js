import qrcode from '/qrcode.mjs';
import { Net } from '/net.js';
import { Film, prepare } from '/films.js';
import { FEEL, Popup, calm, glide, now, trade } from '/motion.js';
import { ICONS } from '/icons.js';
import { ink, pots } from '/ink.js';
import { makeBoard } from '/board.js';
import { Clip, clipFor, fetchClip } from '/clips.js';
import { Gate, gateFilm } from '/gate.js';
import { preload } from '/gl.js';
import { Sound } from '/audio.js';
import { ROLES, SIDES, SETUP, OMENS, ENDINGS, RULES } from '/copy.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bar = $('#bar'), view = $('#view'), scene = $('#scene'), stage = $('#stage'), dock = $('#dock'), ghosts = $('#ghosts'), reel = $('#reel'), toastBox = $('#toast'), ending = $('#ending');
const hallBox = $('#hall'), tags = $('#tags'), showBox = $('#show'), root = document.documentElement;
const gate = new Gate($('#gate')), small = matchMedia('(max-width: 47.99rem)'); // a phone, held any way up
const popup = new Popup($('#sheet'), { onClose() { ui.sheet = null; ui.open = false; renderDock(); } });

let S = null; // the latest state from the server
let lan = null; // this computer's Wi-Fi address, when opened as localhost
const sound = new Sound();
// The big screen can be a seat in the hall, drawn in 3D, or a plain page of windows and votes.
const LOOK = 'thornglass-look';
const look = { hall: null, state: 'none', plain: false, at: new Map(), ups: {}, half: new Map(), width: 0 };
try { look.plain = localStorage.getItem(LOOK) === 'plain'; } catch { /* it just won't be remembered */ }
let linkCode = /^\/([A-Za-z]{4})$/.exec(location.pathname)?.[1].toUpperCase() ?? '';
const ui = { linked: true, picks: [], strike: null, light: null, open: false, seen: false, sheet: null, key: '', name: '', code: linkCode, shown: '', film: null, veil: null };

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
const runner = () => (S.host ? esc(nameOf(S.host)) : 'the big screen'); // whoever deals the cards
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const btn = (text, act, { cls = '', data = '', off = false } = {}) =>
  `<button class="btn ${cls}" data-do="${act}" ${data} ${off ? 'aria-disabled="true"' : ''}>${text}</button>`;

let toastTimer;
function toast(text) {
  toastBox.textContent = text;
  clearTimeout(toastTimer);
  toastBox.classList.add('on');
  toastTimer = setTimeout(() => toastBox.classList.remove('on'), 3200);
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
  const line = p && !p.online && !p.stand ? 'lost connection' : p?.stand ? 'bot standing in' : note; // one line: the most pressing thing
  const lamp = !mark && S.game?.lantern?.holder === id && S.game.phase !== 'end' ? `<span class="lamp" role="img" aria-label="${id === S.you ? 'have' : 'has'} the lantern">${ICONS.lantern}</span>` : '';
  const inner = `<span>${named(id)}${line ? `<small>${line}</small>` : ''}</span>${lamp}${mark ? `<span class="mark">${mark}</span>` : ''}`;
  return tag === 'button' ? `<li><button class="person ${cls}" ${attrs}>${inner}</button></li>` : `<li class="person ${cls}">${inner}</li>`;
}

// The windows someone has guarded: small numbered arches, lit if the window held and red if it broke.
const record = (id) => {
  const been = S.game.windows.flatMap((l, i) => (l.result && l.party.includes(id) ? [[i + 1, l.result]] : []));
  return been.length ? `<span class="record" role="img" aria-label="guarded ${listed(been.map(([n, r]) => `window ${n}, which ${r === 'held' ? 'held' : 'broke'}`))}">${been.length < 4 ? 'guarded' : ''}${been.map(([n, r]) => `<i class="${r}">${n}</i>`).join('')}</span>` : '';
};

// If the game is stuck on someone whose phone has gone, whoever runs the room can let a bot play for them.
function standIns(ids) {
  const lost = ids.filter((i) => {
    const p = S.players.find((x) => x.id === i);
    return i !== S.you && p && !p.online && !p.stand;
  });
  return S.control ? lost.map((i) => btn(`Let a bot play for ${esc(nameOf(i))}`, 'standIn', { cls: 'line', data: `data-id="${i}"` })).join('') : '';
}
function waitingFor(ids, doing) {
  const others = ids.filter((i) => i !== S.you);
  const line = others.length ? `<p class="wait">Waiting for ${listNames(others)} ${doing}.</p>` : '';
  return line + standIns(ids);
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
// A picture in what is left of the page. It never moves by itself: Safari loses its place if it does.
const vista = (name, cls = '') => `<div class="vista ${cls}" aria-hidden="true"><img src="/art/${name}.webp" alt=""></div>`;
const holdButton = () => `<button class="btn hold ${ui.seen ? 'line' : ''}" data-hold>${ui.open ? 'Let go to hide' : 'Hold to open'}</button>`;

// ------------------------------------------------------------------- screens

function home() {
  const invited = !!linkCode;
  const back = net.saved;
  return `<form class="act" data-act data-key="home" autocomplete="off"><div class="slab">
    ${back ? btn(`Go back to room ${esc(back.code)} as ${esc(back.name)}`, 'rejoin', { cls: 'other', data: 'type="button"' }) : ''}
    <div class="field"><label for="name">Your name</label><input id="name" maxlength="14" placeholder="What friends call you" enterkeyhint="done"></div>
    ${invited
      ? `${btn(`Enter room ${linkCode}`, 'join', { data: 'type="submit"' })}
         ${btn('Start my own room instead', 'fresh', { cls: 'line', data: 'type="button"' })}`
      : `<div class="joinrow"><div class="field"><label for="code">Room code</label><input id="code" class="code" maxlength="4" placeholder="ABCD" autocapitalize="characters" spellcheck="false" enterkeyhint="go"></div>
         ${btn('Enter room', 'join', { data: 'type="submit"' })}</div>
         ${btn('Start a new room', 'create', { cls: 'line', data: 'type="button"' })}`}</div>
    ${roomy.matches ? `<div class="slab bigcard"><h2>Or make this the big screen</h2>
      <p>Stand this iPad or laptop where everyone can see it. It shows the hall, the votes and whose turn it is, plays the music and runs the game. It never shows anyone’s card.</p>
      ${btn(invited ? `Show room ${linkCode} on this screen` : 'Open the big screen', 'screen', { cls: 'other', data: 'type="button"' })}</div>` : ''}
  </form>`;
}
const roomy = matchMedia('(min-width: 48rem) and (min-height: 32rem)'); // an iPad or a laptop, not a phone
roomy.addEventListener?.('change', () => render());
matchMedia('(orientation: portrait)').addEventListener?.('change', () => render());
small.addEventListener?.('change', () => render());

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

const toggles = () => SETUP.map(([k, title, text]) => `<label class="toggle">${ROLES[k] || k === 'lantern' ? picture(k) : '<i class="none" aria-hidden="true">?</i>'}<b>${title}</b><span>${text}</span>
    <input type="checkbox" role="switch" data-option="${k}" ${S.options[k] ? 'checked' : ''} ${S.control ? '' : 'disabled'}></label>`).join('');
const handOver = () => (S.screensAsk && S.host === S.you
  ? `<label class="toggle plain"><b>Let the big screen run the game</b><span>It can then deal the cards, change the roles and skip the wait, like you can.</span><input type="checkbox" role="switch" data-room="screensRun" ${S.screensRun ? 'checked' : ''}></label>` : '');

function lobby() {
  const n = S.players.length;
  const people = S.players.map((p) => {
    const note = [p.id === S.host ? 'host' : '', p.bot ? 'bot' : '', p.online ? '' : 'lost connection'].filter(Boolean).join(', ');
    return `<li class="person"><span>${p.id === S.you ? `${esc(p.name)} (you)` : esc(p.name)}${note ? `<small>${note}</small>` : ''}</span>
      ${S.control && p.id !== S.you ? `<button class="x" data-do="remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`;
  }).join('');
  return `<section class="act" data-act data-key="lobby">
    <div class="slab"><div class="invite"><div class="qr">${qr(inviteUrl())}</div>
      <div><p>Scan this, or enter the code</p><p class="big">${S.code}</p></div></div></div>
    <p class="wait">${S.screens ? 'The big screen is on, and plays the sound for the table.' : 'Got an iPad or laptop? Open this link on it to use it as the big screen.'}</p>
    ${handOver()}
    <h2>${plural(n, 'player')}${S.thorns ? `, ${plural(S.thorns, 'Thorn')}` : ''}</h2>
    <ul class="people">${people}</ul>
    ${S.control && n < S.limits.max ? btn('Add a bot', 'addBot', { cls: 'line' }) : ''}
    <fieldset class="setup"><legend>Extra roles and rules</legend><div class="slab setup">${toggles()}</div></fieldset>
    <div class="foot">${S.problem ? `<p class="wait">${S.problem}</p>` : ''}
      ${S.control ? btn('Deal the cards', 'start', { off: !!S.problem }) : S.problem ? '' : `<p class="wait">Waiting for ${runner()} to deal the cards.</p>`}</div>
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
    const held = l.result === 'held', told = ui.reveal === ui.key;
    const blows = l.breaks === 0 ? 'Nobody struck it.' : l.breaks === 1 ? 'One person struck it.' : `${l.breaks} people struck it.`;
    return `${small.matches ? '' : `<div class="fx" data-keep data-window="${g.window + 1}" data-result="${l.result}" aria-hidden="true"><img src="/art/window-${g.window + 1}.webp" alt=""></div>`}
      ${!told ? '<h2 class="verdict">&nbsp;</h2><p>&nbsp;</p>' : `<h2 class="verdict late ${held ? 'good' : 'bad'}">${held ? `Window ${g.window + 1} holds` : `Window ${g.window + 1} is broken`}</h2>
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
    return `<h2 class="verdict ${g.winner === 'vigil' ? 'good' : 'bad'}">${ENDINGS[g.reason].title}</h2><p>${why(g)}</p>
      <ul class="cast">${cast}</ul>
      ${btn('Watch the ending again', 'replay', { cls: 'line' })}
      <div class="foot">${S.control
        ? `${S.problem ? `<p class="wait">${S.problem}</p>` : ''}${btn('Play again', 'start', { off: !!S.problem })}${btn('Change players or roles', 'lobby', { cls: 'line' })}`
        : `<p class="wait">Waiting for ${runner()} to start another game.</p>`}</div>`;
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

// Until the glass has given its answer, nothing else on a screen may.
const unsaid = (g) => g?.phase === 'nightResult' && ui.reveal !== ui.key;
const windowsNow = (g) => g?.windows.map((l, i) => (unsaid(g) && i === g.window ? { ...l, result: null } : l));

// Every guard and every vote so far, as a clerk would have written it down: names in brown ink, votes to send in blue,
// votes to hold in red, and a seal on each window that's settled.
function log() {
  const g = S.game, rows = windowsNow(g).map((l, i) => {
    if (!l.proposals.length) return '';
    const newest = !l.result && !g.windows[i + 1]?.proposals.length;
    const tries = l.proposals.map((p, k) => {
      const said = (yes) => { const who = g.seats.filter((s) => p.votes[s] === yes); return who.length ? `<p class="${yes ? 'for' : 'against'}">${ink(yes ? 'tick' : 'cross', i * 3 + k)}<span><span class="sr">${yes ? 'To send' : 'To hold'}: </span>${cap(listNames(who))}</span></p>` : ''; };
      return `<li class="${newest && k === l.proposals.length - 1 ? 'fresh' : ''}"><p><b>${p.leader === S.you ? 'You' : esc(nameOf(p.leader))}</b> picked ${p.leader === S.you ? listNames(p.party).replace(/^you/, 'yourself') : listNames(p.party)}.</p>
        ${p.votes ? said(true) + said(false) : `<p class="veiled">${ink('blot', k)}<span>Incense hid the votes.</span></p>`}
        <p class="sum ${p.approved ? '' : 'refused'}"><b>${p.approved ? 'Sent' : 'Held back'}, ${p.yes} to ${p.no}${ink('line', i + k)}</b></p></li>`;
    }).join('');
    const light = g.lantern?.lights.find((x) => x.window === i);
    const shone = light ? `<li class="lit"><p>${named(light.by)} checked ${light.on === S.you ? 'you' : esc(nameOf(light.on))} with the lantern.</p></li>` : '';
    return `<section><h3><b>${i + 1}</b><span>Window ${i + 1}<small>${l.result ? `${l.result === 'held' ? 'Held' : 'Broken'}, ${l.breaks === 0 ? 'no blows' : plural(l.breaks, 'blow')}` : 'Tonight'}</small></span>${l.result ? `<img src="/art/seal-${l.result}.webp" alt="">` : ''}</h3><ul>${tries}${shone}</ul></section>`;
  }).join('');
  return `<div class="paper">${rows || '<p class="none">Nothing is written here yet. Every guard and every vote will be.</p>'}</div>`;
}

// What is behind the page is up to each player: the hall, out of focus, or a brick wall in the dark.
const backs = () => `<fieldset class="backs"><legend>Behind the game</legend>${[['hall', 'The hall', 'Everyone at the table, blurred'], ['wall', 'Brick wall', 'Dark, and nothing moves']].map(([k, t, d]) => `<button class="back" type="button" data-do="back" data-back="${k}" aria-pressed="${haze.back === k}"><i class="${k}"></i><b>${t}</b><span>${d}</span></button>`).join('')}</fieldset>`;

const sheets = {
  settings: () => ['Settings', `${S?.screen ? '' : backs()}
    <label class="toggle plain"><b>Music on this ${S?.screen ? 'screen' : 'phone'}</b><span>A different piece for each part of the game.</span><input type="checkbox" role="switch" data-sound="music" ${sound.music ? 'checked' : ''}></label>
    <label class="toggle plain"><b>Sound effects on this ${S?.screen ? 'screen' : 'phone'}</b><span>Glass, bells, wind and footsteps.</span><input type="checkbox" role="switch" data-sound="effects" ${sound.effects ? 'checked' : ''}></label>
    ${S && S.control ? `<label class="toggle plain"><b>Play on everyone’s phone</b><span>Turn this on if you’re not in the same room. At one table, leave it off so ${S.screens ? 'the big screen' : 'one phone'} is the only speaker.</span><input type="checkbox" role="switch" data-sound="all" ${S.soundAll ? 'checked' : ''}></label>` : ''}
    <p class="wait">${S && !S.soundAll && S.speaker && S.speaker !== S.you ? `${S.screens ? 'The big screen' : `${esc(nameOf(S.speaker))}’s phone`} is playing the sound for the table. ` : ''}Hear nothing? Check that this device isn’t on silent.</p>`],
  rules: () => ['How to play', `<div class="rules">${RULES}</div>`],
  log: () => ['What’s happened so far', log()],
  card: () => ['Your card', `<p>Make sure nobody can see your screen.</p>${casement(ui.open)}${holdButton()}`],
  room: () => [`Room ${S.code}`, S.game && S.game.phase !== 'end'
    ? `<p>New people can join when this game ends.</p>${handOver()}
      <div class="stack">${S.control ? btn('End this game for everyone', 'stop', { cls: 'line' }) : ''}${btn('Leave the room', 'leave', { cls: 'other' })}</div>`
    : `<div class="invite"><div class="qr">${qr(inviteUrl())}</div><p>Scan this to join, or open <b>${esc(inviteUrl().replace(/^https?:\/\//, '').replace(/\/\w+$/, ''))}</b> and enter ${S.code}.</p></div>${handOver()}<div class="stack">${btn('Share the link', 'invite')}${btn('Leave the room', 'leave', { cls: 'line' })}</div>`],
  manage: () => {
    const playing = S.game && S.game.phase !== 'end';
    const people = S.players.map((p) => {
      const lost = !p.online && !p.stand, note = [p.id === S.host ? 'host' : '', p.bot ? 'bot' : '', p.stand ? 'a bot is standing in' : lost ? 'lost connection' : ''].filter(Boolean).join(', ');
      return `<li class="person"><span>${esc(p.name)}${note ? `<small>${note}</small>` : ''}</span>${!playing ? `<button class="x" data-do="remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>` : lost ? `<button class="mini" data-do="standIn" data-id="${p.id}">Let a bot play</button>` : ''}</li>`;
    }).join('');
    return ['Players and roles', `<ul class="people">${people}</ul>
      ${!playing && S.players.length < S.limits.max ? btn('Add a bot', 'addBot', { cls: 'line' }) : ''}
      ${playing ? '<p class="wait">Roles can be changed between games.</p>' : `<fieldset class="setup"><legend>Extra roles and rules</legend>${toggles()}</fieldset>`}
      <div class="stack">${playing ? btn('End this game', 'stop', { cls: 'line' }) : ''}${btn('Turn off the big screen', 'leave', { cls: 'line' })}</div>`];
  },
  stop: () => ['End this game?', `<p>Everyone goes back to the waiting room, and nobody wins.</p><div class="stack">${btn('End the game', 'reallyStop', { cls: 'blow' })}</div>`],
  films: () => ['How a game can end', `<div class="films">${Object.entries(ENDINGS).map(([k, e]) => `<button data-do="film" data-reason="${k}"><img src="/art/${{ glazierSafe: 'rose', glazierFound: 'breaker', threeBroken: 'broken-3', noCandles: 'thorn' }[k]}.webp" alt=""><b>${e.name}</b><span>${e.title}. ${e.how}</span></button>`).join('')}</div>`],
  leave: () => S.screen ? ['Turn off the big screen?', `<p>${S.host ? `${esc(nameOf(S.host))} can carry on running the game from their phone.` : 'If a game is running, the first player’s phone takes over.'}</p><div class="stack">${btn('Turn it off', 'reallyLeave', { cls: 'other' })}</div>`] : ['Leave this room?', `<p>${S.game && S.game.phase !== 'end' ? 'A bot will finish the game for you, and you won’t be able to come back to it.' : 'You can join again with the code.'}</p>${btn('Leave the room', 'reallyLeave', { cls: 'other' })}`],
  invite: () => ['Invite people', `<p>Send this link:</p><p class="names" style="user-select:all;overflow-wrap:anywhere">${esc(inviteUrl())}</p>`],
};

// -------------------------------------------------------------------- render

pots();
const board = makeBoard({ ink, esc, nameOf: (id) => nameOf(id), listed, plural, btn, picture, standIns, cap, omenNote, why });
const place = () => inviteUrl().replace(/^https?:\/\//, '').replace(/\/\w+$/, '');
const candles = ({ total, left }) => `<div class="candles" role="img" aria-label="${plural(left, 'candle')} left of ${total}">${Array.from({ length: total }, (_, i) => `<i class="candle ${i >= left ? 'spent' : ''}"></i>`).join('')}</div>`;

// The dock sits under your thumb. Rules and Settings never move, so your hand can learn where they are.
function renderDock() {
  const g = S?.game, playing = !!g?.me && g.phase !== 'end';
  const key = (act, icon, label, { off = false, on = ui.sheet === act } = {}) => `<button class="key" data-do="${act}" ${off ? 'aria-disabled="true"' : ''} aria-expanded="${on}">${ICONS[icon]}<span>${label}</span></button>`;
  const same = [key('rules', 'rules', 'Rules'), key('settings', 'settings', 'Settings')];
  let keys, main = '';
  if (!S) keys = [key('films', 'endings', 'Endings'), ...same];
  else if (S.screen) {
    const full = document.fullscreenElement ?? document.webkitFullscreenElement;
    keys = [S.control ? key('manage', 'people', 'Players') : key('leave', 'leave', 'Turn off'), ...same,
      g && inHall() && innerWidth >= innerHeight ? key('votes', 'votes', 'Votes', { on: !!ui.votes }) : '',
      calm() || look.state === 'failed' ? '' : look.plain ? key('look', 'hall', '3D hall', { on: false }) : key('look', 'plain', 'Plain view', { on: false }),
      document.fullscreenEnabled || document.webkitFullscreenEnabled ? key('full', full ? 'small' : 'full', full ? 'Shrink' : 'Fill screen', { on: false }) : ''];
    if (S.control) {
      if (!g || g.phase === 'end') main = `${S.problem ? `<p class="wait">${S.problem}</p>` : ''}${g ? btn('Waiting room', 'lobby', { cls: 'line' }) : ''}${btn(g ? 'Play again' : 'Deal the cards', 'start', { off: !!S.problem })}`;
      else if (/Result$/.test(g.phase)) main = btn('Skip the wait', 'skip', { cls: 'line', off: g.phase === 'nightResult' && ui.reveal !== ui.key });
    } else main = `<p class="wait">${S.game ? '' : `Waiting for ${runner()} to deal the cards.`}</p>`;
  } else if (!g || g.phase === 'end' || !g.me) keys = [key('leave', 'leave', 'Leave'), g?.me ? key('log', 'votes', 'Votes') : key('invite', 'invite', 'Invite', { on: ui.sheet === 'invite' }), ...same];
  else keys = [key('card', 'card', 'My card', { off: g.phase === 'reveal' || (g.phase === 'lit' && g.lantern.holder === S.you) }), key('log', 'votes', 'Votes', { off: !playing || g.phase === 'reveal' }), ...same];
  put(dock, `<div class="keys" data-key="keys">${keys.join('')}</div>${S?.screen ? `<div class="main" data-key="main">${main}</div>` : ''}`);
}

// Where something is inside the scrolling view, so a copy can fade out from the same spot.
function spot(el) {
  const a = el.getBoundingClientRect(), v = view.getBoundingClientRect();
  return { top: a.top - v.top, left: a.left - v.left, width: a.width, height: a.height };
}

// ---------------------------------------------------------------- behind every phone
// The hall again, small and out of focus. The server says how long each moment has lasted,
// so every phone and the big screen show the same people doing the same things together.
const veilBox = $('#veil'), haze = { hall: null, state: 'none', back: 'hall' }, BACK = 'thornglass-back';
try { if (localStorage.getItem(BACK) === 'wall') haze.back = 'wall'; } catch { /* it just won't be remembered */ }
root.classList.toggle('bricks', haze.back === 'wall');
function setBack(back) {
  if (haze.back === back) return;
  haze.back = back; root.classList.toggle('bricks', back === 'wall'); renderSheet();
  try { localStorage.setItem(BACK, back); } catch { /* it just won't be remembered */ }
  if (S && !S.screen) { if (back === 'hall') renderVeil(ui.key); else setTimeout(() => { if (haze.back === 'wall' && haze.hall) haze.hall.paused = true; }, 1000); } // it fades first, then rests
}
const settled = () => calm() || !!navigator.connection?.saveData; // a still picture will do
let began = 0; // kept for a moment after leaving, while the hall is still fading out
const lasted = () => (performance.now() - (began = S?.began ?? began)) / 1000;
function readyVeil() {
  if (haze.state !== 'none' || settled()) return;
  haze.state = 'loading';
  import('/hall/hall.js').then(async ({ Hall }) => {
    const hall = (haze.hall = new Hall(veilBox, { lite: true }));
    hall.onFail = (e) => { console.info('A still picture will do behind the page:', e.message); veilBox.classList.remove('live'); haze.hall = null; haze.state = 'failed'; if (/taken away/.test(e.message) && (haze.again = (haze.again ?? 0) + 1) <= 3) setTimeout(() => { if (haze.state === 'failed') { haze.state = 'none'; if (S && !S.screen) renderVeil(ui.key); } }, 2500 * haze.again); };
    await hall.load();
    if (haze.hall !== hall) return;
    haze.state = 'ready';
    if (S && !S.screen) renderVeil(ui.key);
  }).catch((e) => { console.info('A still picture will do behind the page:', e.message); haze.hall?.stop(); haze.hall = null; haze.state = 'failed'; });
}
function renderVeil(key) {
  if (haze.back === 'wall') return; // nobody would see it
  readyVeil();
  const hall = haze.hall;
  if (haze.state !== 'ready' || settled()) return;
  // It must not give away what became of the window before the glass on the page does.
  if (S.game?.phase === 'nightResult' && ui.reveal !== key) return;
  const wide = innerWidth > innerHeight;
  hall.shift = wide ? [0, 0.1] : [0, 0.02];
  hall.paused = false;
  hall.show(S, { elapsed: lasted(), now: lasted });
  if (!hall.going) { hall.onFirst = () => veilBox.classList.add('live'); hall.start(); }
}
// What became of the window, on a phone: the film of it fills the screen behind the words, then melts back into the
// hall, where the same thing has been happening to everyone at the table.
function endFate(now) {
  const f = ui.fate; if (!f) return; ui.fate = null; showBox.classList.remove('on'); veilBox.classList.remove('film-on'); if (haze.hall) haze.hall.blind = false;
  setTimeout(() => { f.film?.stop(); if (!ui.fate) showBox.replaceChildren(); }, now ? 0 : 950);
}
function showFate(key, n, result, tell) {
  endFate(true); const f = (ui.fate = { key }), from = lasted(), mine = () => ui.fate === f;
  const on = () => { if (!mine()) return; showBox.classList.add('on'); veilBox.classList.add('film-on'); if (haze.hall) haze.hall.blind = true; };
  const still = () => { if (!mine()) return; showBox.innerHTML = `<img src="/art/${result === 'held' ? 'window' : 'broken'}-${n}.webp" alt="" style="object-fit:contain;object-position:50% 34%">`; on(); sound.play(result === 'held' ? 'held' : 'lost', { gain: 0.8 }); setTimeout(tell, 0); };
  const play = async (film) => { f.film = film; await film.build(); if (!mine()) return film.stop(); on(); await film.start(); };
  if (calm()) return still(); if (from > 5) return void (endFate(true), setTimeout(tell, 0));
  const more = { sound, onTitle: tell, onEnd: () => mine() && endFate() };
  play(new Clip(showBox, clipFor('window', { window: n, result }), { name: 'window', from, early: 0.95, ...more }))
    .catch((e) => { console.info('Working it out here instead:', e.message); f.film?.stop(); if (mine()) return play(new Film(showBox, 'window', { window: n, result }, more)); })
    .catch((e) => { console.info('A still picture will do:', e.message); f.film?.stop(); still(); });
}
// Have the next films ready before they are wanted. Every phone fetches every way it could go, so this says nothing about anyone's card.
let stocked = '';
function stock(g) {
  if (!small.matches || settled() || !g || g.phase === 'end') return; const lost = g.windows.flatMap((w, i) => (w.result === 'broken' ? [i + 1] : [])), held = g.windows.filter((w) => w.result === 'held').length, next = g.windows[g.window].result ? g.window + 2 : g.window + 1, list = [];
  if (next < 6) list.push(`window-${next}-broken`, `window-${next}-held`); if (g.windows[g.window].result && g.phase === 'nightResult') list.length = 0;
  if (lost.length === 2 && next < 6) list.push(clipFor('threeBroken', { windows: [...lost, next] })); if (held >= 2) list.push('glazierSafe', 'glazierFound'); if (g.candles.left <= 2) list.push(clipFor('noCandles', { thorns: g.thorns }));
  if (stocked === list.join()) return; stocked = list.join(); (async () => { for (const n of list) await fetchClip(n).catch(() => {}); })();
}
// Out of the room: keep it to hand for the next one, unless this device has become a big screen.
function closeVeil(big) {
  const hall = haze.hall;
  if (!hall) return;
  if (big) { hall.stop(); haze.hall = null; haze.state = 'none'; veilBox.classList.remove('live'); return; }
  if (!hall.key) return;
  setTimeout(() => { if (!S && haze.hall === hall) { hall.paused = true; hall.reset(); } }, 1200);
}

// ---------------------------------------------------------------- the hall
const inHall = () => !!S?.screen && !look.plain && look.state !== 'failed' && !calm();
function openHall() {
  if (look.state !== 'none') return;
  look.state = 'loading';
  hallBox.classList.add('dark');
  import('/hall/hall.js').then(async ({ Hall }) => {
    const hall = (look.hall = new Hall(hallBox, { sound }));
    hall.onFail = (e) => {
      // The graphics chip sometimes drops everything, say when a laptop wakes. Wait for it to settle, then set the hall up again.
      if (/taken away/.test(e.message) && (look.again = (look.again ?? 0) + 1) <= 3) { look.hall = null; look.state = 'resting'; hallBox.classList.add('dark'); render(); setTimeout(() => { if (look.state === 'resting') { look.state = 'none'; render(); } }, 1500 * look.again); return; }
      console.info('Using the plain view instead:', e.message); look.state = 'failed'; look.hall = null; render(); toast('This device can’t draw the 3D hall, so here’s the plain view.'); ready(); };
    hall.onPlace = hang;
    hall.onStep = () => render();
    hall.onTell = (key) => told(key);
    await hall.load();
    if (look.hall !== hall) return;
    look.state = 'on';
    render();
    hall.start();
    hall.onFirst = () => { hallBox.classList.remove('dark'); setTimeout(() => (look.again = 0), 60_000); ready(); };
  }).catch((e) => { if (look.state === 'failed') return; console.info('Using the plain view instead:', e.message); look.hall?.stop(); look.hall = null; look.state = 'failed'; render(); toast('This device can’t draw the 3D hall, so here’s the plain view.'); ready(); });
}
// The doors stay barred until there is something behind them to see.
function ready() { const go = ui.enter; if (go) { ui.enter = null; go(); } }
function closeHall() { look.hall?.stop(); look.hall = null; if (look.state !== 'failed') look.state = 'none'; hallBox.hidden = true; put(tags, ''); }
// Keep every name over the right head, sixty times a second.
function hang(list) {
  look.last = list;
  let gap = 1e4; const heads = list.filter((p) => p.on && p.id[0] !== 'w').sort((a, b) => a.x - b.x);
  for (let i = 1; i < heads.length; i++) gap = Math.min(gap, heads[i].x - heads[i - 1].x);
  look.tight = gap < (look.tight ? 112 : 94); const tight = look.tight, wide = Math.round(Math.min(230, tight ? gap * 1.9 : gap) / 6) * 6 - 6; if (look.gap !== wide) { look.gap = wide; tags.style.setProperty('--gap', `${wide}px`); }
  for (const p of heads) { const to = tight && p.order % 2 ? 40 : 0; p.up = look.ups[p.id] = to + ((look.ups[p.id] ?? to) - to) * 0.86; }
  // a window's label slides down its glass rather than hide behind the words at the top
  for (const p of list) if (p.id[0] === 'w') p.y = Math.max(p.y, look.floor ?? 0, look.words && p.x > look.words.left - 30 && p.x < look.words.right + 30 ? look.words.bottom + 34 : 0);
  for (const p of list) { const el = look.at.get(p.id); if (!el) continue; const half = look.half.get(p.id) ?? 0, on = p.on && p.x > -70 && p.x < look.width + 70; if (on) p.x = Math.min(Math.max(p.x, half + 6), look.width - half - 6); el.style.transform = on ? `translate3d(${p.x.toFixed(1)}px,${(p.y - (p.up ?? 0)).toFixed(1)}px,0) translate(-50%,-100%)` : 'translate3d(-999px,0,0)'; }
}
// The words wait for the glass, or for the hands to go up.
function told(key) { if (ui.key === key && ui.reveal !== key) { ui.reveal = key; render(); } }

function renderHall(key, shown) {
  const g = S.game, hall = look.hall, up = (id) => look.state !== 'on' || (hall.key === key && !!hall.shown?.has(id)), tally = g?.phase !== 'voteResult' || look.state !== 'on' || (hall.key === key && hall.counted);
  const tall = innerHeight > innerWidth, picked = SETUP.filter(([k]) => S.options[k]).map(([, title]) => title.replace(/^The /, ''));
  const out = g ? board.hall(S, key, shown, { up, tally, told: ui.reveal === key, votes: ui.votes || tall }) : board.hallLobby(S, { qr: qr(inviteUrl()), url: place(), roles: picked.length ? listed(picked) : 'none' });
  put(tags, out.tags); look.at = new Map([...tags.children].map((el) => [el.dataset.id, el])); look.half = new Map([...look.at].map(([id, el]) => [id, el.offsetWidth / 2])); look.width = hallBox.clientWidth;
  put(stage, out.stage);
  // the space the headline takes up, measured once each time it changes
  const said = stage.querySelector('.now');
  if (said) { const r = document.createRange(); r.selectNodeContents(said); const lines = [...r.getClientRects()].filter((q) => q.width > 8 && q.width < said.offsetWidth); look.words = lines.length ? { left: Math.min(...lines.map((q) => q.left)), right: Math.max(...lines.map((q) => q.right)), bottom: Math.max(...lines.map((q) => q.bottom)) } : null; } else look.words = null;
  look.floor = bar.getBoundingClientRect().bottom + 30;
  if (look.last) hang(look.last);
  document.documentElement.classList.toggle('votes', !!g && !!ui.votes && !tall);
  if (hall) hall.shift = tall ? [0, 0.12] : !g ? [-0.34, 0.02] : ui.votes ? [0.34, 0.12] : [0, 0.12];
}

function render() {
  const g = S?.game, big = !!S?.screen, hall = inHall();
  const key = !S ? 'home' : !g ? 'lobby' : `${g.phase}:${g.window}:${g.windows[g.window].proposals.length}`;
  const ended = key.startsWith('end') && ui.key !== key && /night|vote|strike/.test(ui.key);
  if (S) { warm(); sound.hear(S.soundAll || S.speaker === S.you); }
  if (ended && ui.veil !== 'down') {
    // Let the lights go down before changing what is underneath, or it would give the ending away.
    if (!ui.veil) { ui.veil = 'falling'; playEnding(g.reason, why(g)).then(() => { ui.veil = 'down'; render(); ui.veil = null; }); }
    return;
  }
  if (S && ui.key === 'home' && gate.shut) return walkIn(big, hall);
  if (ui.walking) return; // the page is still stepping aside
  const changed = key !== ui.key, first = ui.key === '', before = ui.key;
  const old = changed && !first ? stage.querySelector('[data-act]') : null, box = old && spot(old), bare = scene.hidden, sky = !bare && S && !big && spot(scene);
  if (changed) {
    if (!key.startsWith('end')) closeEnding();
    // Get the 3D ready while people gather, and each window while they vote on it.
    if (!calm() && !small.matches && (key === 'lobby' || g?.phase === 'reveal' || (g?.phase === 'vote' && !hall))) setTimeout(() => prepare(g && !hall ? g.window + 1 : 0).catch(() => {}), 400);
    const wasLobby = before === 'lobby' || before === 'home' || before.startsWith('end');
    ui.key = key;
    ui.picks = g?.phase === 'propose' && g.leader === S.you ? [...g.picks] : [];
    ui.strike = null;
    ui.light = null;
    ui.open = false;
    ui.salt = Math.floor(Math.random() * 1000);
    toastBox.classList.remove('on');
    if (wasLobby) ui.playing = ui.reveal = null; // a new game may break the same window on the same night
    if ((g?.phase === 'reveal' && wasLobby) || g?.phase === 'lit') ui.seen = false;
    // Other people's moves don't close what you're reading, unless it no longer applies or the game needs you.
    const playing = !!g && g.phase !== 'end';
    if ((ui.sheet === 'card' && (!g?.me || /reveal|end/.test(g.phase) || g.waiting.includes(S.you))) || (ui.sheet === 'stop' && !playing) || (ui.sheet === 'log' && !g)) closeSheet();
    view.scrollTop = 0;
    nudge();
    mood();
    mark(g, !first);
    stock(g);
  }
  document.body.classList.toggle('home', !S);
  if (!S && !first) { ui.enter = null; gate.wait(false); root.classList.remove('passing'); gate.close(); }
  document.documentElement.classList.toggle('big', big);
  document.documentElement.classList.toggle('hall', hall);
  document.documentElement.classList.toggle('hazy', !!S && !big);
  if (S && !big) renderVeil(key); else closeVeil(big);
  hallBox.hidden = !hall;
  if (hall) openHall(); else if (look.state !== 'none') closeHall();

  // Keep the row of windows from giving the result away before the glass does.
  const shown = windowsNow(g);
  const tally = (k) => shown.filter((x) => x.result === k).length;

  if (!g) put(bar, big ? `<div class="when"><b>Thornglass</b></div>` : S ? `<div class="when"><b>Waiting room</b><span>${S.players.length} of ${S.limits.max} here</span></div>` : '');
  else {
    const chip = `<button class="chip" data-do="${big && S.control ? 'manage' : 'room'}" aria-label="Room ${S.code}: invite people or leave">${S.code}</button>`, c = g.phase === 'end' ? '' : candles(g.candles);
    put(bar, chip + (big ? board.header(S, shown, hall ? '' : c) : `<div class="when">${g.phase === 'reveal' ? `<b>${plural(g.seats.length, 'player')}</b><span>${plural(g.thorns, 'Thorn')} among you</span>`
      : g.phase === 'end' ? `<b>Game over</b><span>${tally('held')} held, ${tally('broken')} broken</span>`
      : `<b>Night ${g.window + 1} of 5</b><span>${tally('held')} held, ${tally('broken')} broken</span>`}</div>${c}`));
  }
  renderDock();

  scene.hidden = hall || !!S && (!g || g.phase === 'end' || (!big && (g.phase === 'reveal' || (g.phase === 'nightResult' && small.matches) || (g.phase === 'lit' && g.lantern.holder === S.you))));
  if (!S) put(scene, '<h1>Thornglass</h1><p class="lede">Five windows, a long night, and traitors at the table. For 5 to 10 people.</p>');
  document.body.classList.toggle('red', !!shown && tally('broken') === 2 && g.phase !== 'end' || g?.phase === 'strike');
  document.querySelectorAll('#light i').forEach((el, i) => (el.style.opacity = shown ? (shown[i].result === 'held' ? 1 : 0) : ''));
  if (g && !hall) {
    put(scene, big ? board.windows(S, shown) : `<ol class="row" data-key="row">${shown.map((w, i) => {
      const state = w.result ?? (i === g.window ? 'now' : 'next');
      return `<li data-state="${state}" aria-label="Window ${i + 1}: ${w.result ?? `a guard of ${w.size}`}"><div class="pane"><img class="dim" src="/art/window-${i + 1}.webp" alt=""><img class="whole" src="/art/window-${i + 1}.webp" alt=""><img class="gone" src="/art/broken-${i + 1}.webp" alt=""></div><span class="plaque">${w.result ?? w.size}</span></li>`;
    }).join('')}</ol>`);
  }

  if (!S) put(stage, home());
  else if (hall) renderHall(key, shown);
  else if (big && !g) put(stage, board.lobby(S, { qr: qr(inviteUrl()), url: place(), toggles: toggles() }));
  else if (big) put(stage, board.stage(S, key, shown));
  else if (!g) put(stage, lobby());
  else if (!g.me) put(stage, `<section class="act" data-act data-key="watch"><h2>You’re in for the next game</h2><p>The last one just ended. Waiting for ${runner()} to deal the cards.</p></section>`);
  else put(stage, `<section class="act ${g.phase === 'nightResult' ? 'fate-of' : ''}" data-act data-key="${key}">${screens[g.phase](g, g.windows[g.window])}</section>`);

  if (changed && !first) {
    // The new screen follows the old one in. After a vote that failed, things go back a step instead.
    const next = stage.querySelector('[data-act]'), way = (g?.phase === 'propose' && g.windows[g.window].proposals.length) || !g ? -1 : 1;
    // A screen that showed a secret leaves at once.
    const gone = old && !old.isConnected && !/^(reveal|lit|night:)/.test(before) ? old : null;
    if (next && next !== old) trade(gone, box, next, ghosts, way);
    if (sky && scene.hidden && !calm()) { const ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.style.cssText = `top:${sky.top}px;left:${sky.left}px;width:${sky.width}px;height:${sky.height}px;container-type:inline-size`; ghost.append(...[...scene.childNodes].map((n) => n.cloneNode(true))); ghosts.append(ghost); glide(ghost, { opacity: 0 }, { from: {}, ...FEEL.enter }).then(() => ghost.remove()); }
    if (bare && !scene.hidden) glide(scene, {}, { from: { y: -20, opacity: 0 }, ...FEEL.enter });
  }

  if (g?.phase === 'nightResult' && ui.playing !== key) {
    ui.playing = key;
    // The words wait for the glass: they appear when the film reaches that moment.
    const tell = () => { if (ui.key === key && ui.reveal !== key) { ui.reveal = key; render(); if (big && !hall) glide(reel.querySelector('.words'), {}, { from: { y: 22, opacity: 0 }, ...FEEL.enter }); } };
    const n = g.window + 1, { result } = g.windows[g.window];
    if (small.matches && !big) { showFate(key, n, result, tell); setTimeout(tell, 7000); }
    else if (hall) { setTimeout(tell, 8000); if (look.state !== 'on') setTimeout(tell, 300); }
    else {
    if (big) { reel.innerHTML = `<div class="fx"><img src="/art/window-${n}.webp" alt=""></div><div class="words"></div>`; reel.hidden = false; glide(reel, {}, { from: { opacity: 0 }, ...FEEL.enter }); }
    const el = (big ? reel : stage).querySelector('.fx');
    const still = () => { el.innerHTML = `<img src="/art/${result === 'held' ? 'window' : 'broken'}-${n}.webp" alt="">`; sound.play(result === 'held' ? 'held' : 'lost', { gain: 0.8 }); setTimeout(tell, 0); };
    if (calm()) still();
    else show((ui.night = new Film(el, 'window', { window: n, result }, { sound, onTitle: tell }))).catch(still);
    setTimeout(tell, 7000);
    }
  }
  if (ui.fate && ui.fate.key !== key) endFate();
  if (big && !reel.hidden) {
    if (g?.phase !== 'nightResult') clearReel();
    else if (ui.reveal === key) put(reel.querySelector('.words'), board.verdict(S));
  }
  if (hall && look.hall?.ready) look.hall.show(S, { elapsed: lasted(), now: lasted });
  if (g?.phase === 'nightResult' && S && !big && ui.reveal === key) renderVeil(key);
  renderSheet();
}

// Into a room: the page steps aside, the doors swing back, and the next page comes in once you are through them.
function walkIn(big, hall) {
  if (ui.walking) return;
  ui.walking = true; root.classList.add('passing'); document.activeElement?.blur?.(); if (!big) { root.classList.add('hazy'); renderVeil('lobby'); }
  const quick = S.game && S.game.phase !== 'end' ? 1.35 : 1, inside = () => root.classList.remove('passing');
  const cover = (on) => { for (const h of [look.hall, haze.hall]) if (h && (h === look.hall || (!h.onFirst && !ui.fate))) h.blind = on; }; // nobody can see the hall during the walk, so it needn't be drawn
  const through = () => { cover(true); gate.open(big ? [] : [veilBox], { quick, begun: (rate) => sound.play('gate', { rate }), nearly: () => cover(false) }).then(inside); };
  if (big && hall) { gate.wait(true); ui.enter = through; } else setTimeout(through, 180);
  setTimeout(() => { ui.walking = false; gate.shut = false; if (S) render(); else { inside(); toHome(); } }, 300);
}

function clearReel() {
  if (reel.leaving) return;
  reel.leaving = true;
  const film = ui.night;
  glide(reel, { opacity: 0 }, FEEL.leave).then(() => { film?.stop(); reel.hidden = true; reel.leaving = false; reel.replaceChildren(); reel.style.opacity = ''; });
}

// Fades to black, then plays. Resolves when it is dark.
function playEnding(reason, text) {
  const e = ENDINGS[reason], g = S?.game;
  ui.film?.stop();
  if (look.hall) look.hall.paused = true;
  if (haze.hall) haze.hall.paused = true;
  endFate();
  closeSheet();
  const caption = ending.querySelector('.caption'), title = ending.querySelector('h2'), button = ending.querySelector('.btn');
  caption.classList.remove('on');
  title.className = e.side;
  title.textContent = e.title;
  ending.querySelector('p').innerHTML = text;
  button.textContent = 'Skip';
  const el = ending.querySelector('.screen'), fresh = !ending.open;
  el.replaceChildren();
  el.style.backgroundImage = '';
  if (fresh) { ending.showModal(); ending.focus({ preventScroll: true }); ending.scrollTop = 0; }
  const veil = glide(ending, {}, { ...(fresh && { from: { opacity: 0 } }), ...FEEL.veil });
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
  if (calm()) still();
  else {
    const hear = { onTitle: () => caption.classList.add('on'), onEnd: done, sound }, live = () => { const f = (ui.film = new Film(el, reason, options, hear)); return show(f); };
    setTimeout(() => { if (ui.job === job) caption.classList.add('on'); }, 13000); // on a very slow phone, don't leave people guessing
    const film = small.matches && innerHeight > innerWidth ? show((ui.film = new Clip(el, clipFor(reason, options), { name: reason, ...hear }))).catch((e) => { console.info('Working it out here instead:', e.message); ui.film?.stop(); if (ui.job === job) return live(); }) : live();
    film.catch((e) => { console.info('Showing a still instead:', e.message); still(); });
  }
  return veil;
}
async function show(film) {
  await film.build();
  if (!film.stopped) await film.start();
}
// The film keeps playing while it fades, and stops once nobody can see it.
function closeEnding() {
  if (!ending.open || ui.job === null) return;
  const film = ui.film;
  ui.film = null;
  ui.job = null;
  if (look.hall) look.hall.paused = false;
  if (haze.hall) haze.hall.paused = !S;
  sound.end();
  const next = stage.querySelector('[data-act]');
  if (next && ui.key.startsWith('end')) glide(next, {}, { from: { y: 30, opacity: 0 }, delay: 120, ...FEEL.enter });
  glide(ending, { opacity: 0 }, FEEL.enter).then((there) => {
    film?.stop();
    if (!there || ui.job) return; // another ending has already begun
    ending.close();
    ending.style.opacity = '';
    mood();
  });
}
ending.addEventListener('cancel', (e) => { e.preventDefault(); closeEnding(); });
ending.addEventListener('close', () => { ui.film?.stop(); ui.film = null; ui.job = null; sound.end(); mood(); });

// Which music suits this moment.
function mood() {
  const g = S?.game;
  if (ending.open) return;
  sound.scene(!S ? null : !g || (!g.me && !S.screen) ? 'vespers' : { reveal: 'shutters', propose: 'council', vote: 'ballot', voteResult: 'council', night: 'watch', nightResult: null, lantern: 'watch', lit: 'watch', strike: 'lastblow', end: 'vespers' }[g.phase]);
}
// The sound that marks a change everyone can see.
function mark(g, last) {
  if (!g) return;
  if (g.phase === 'reveal') sound.play('deal', { gain: 0.8 });
  if (g.phase === 'vote') sound.play('toll', { gain: 0.8 });
  if (g.phase === 'voteResult') {
    const sent = g.windows[g.window].proposals.at(-1).approved;
    if (inHall() && look.state === 'on') look.hall.onCount = () => sound.play(sent ? 'send' : 'back', { gain: 0.8 }); // once the hands are up
    else sound.play(sent ? 'send' : 'back', { gain: 0.8 });
    if (!sent && !inHall()) sound.play('puff', { gain: 0.7, after: 0.35, pan: 0.4 });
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
  if (!calm() && !small.matches) (async () => { for (const n of ['window-1', 'window-2', 'window-3', 'window-4', 'window-5', 'glazier', 'rose']) await preload(n).catch(() => {}); })();
}

function renderSheet() {
  if (!ui.sheet) return;
  const [title, body] = sheets[ui.sheet]();
  put(popup.body, `<div class="grip" data-key="grip"><h2 id="sheet-title">${title}</h2></div><div class="inner" data-key="${ui.sheet}">${body}</div><div class="end" data-key="end">${btn('Close', 'close', { cls: 'line' })}</div>`);
}
function openSheet(name) {
  const swap = popup.up, tall = popup.panel.offsetHeight, was = ui.sheet, wide = matchMedia('(min-width: 48rem)').matches;
  if (swap && was === name) return;
  ui.sheet = name;
  ui.open = false;
  renderSheet();
  renderDock();
  popup.show();
  popup.body.querySelector('.inner').scrollTop = 0;
  if (!swap) return;
  // One pop-up turning into another: the panel grows or shrinks into place, and its contents fade over.
  if (!wide) glide(popup.panel, {}, { from: { y: now(popup.panel).y + popup.panel.offsetHeight - tall }, ...FEEL.sheet });
  glide(popup.body.querySelector('.inner'), {}, { from: { opacity: 0 }, ...FEEL.enter });
}
const closeSheet = () => popup.hide();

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
  settings: () => openSheet('settings'),
  back: ({ back }) => setBack(back),
  join: () => enter('join'),
  create: () => enter('create'),
  rejoin: () => net.send({ t: 'resume', ...net.saved }) || toast('Can’t reach the server yet. Try again in a moment.'),
  fresh: () => (location.href = '/'),
  rules: () => openSheet('rules'),
  card: () => openSheet('card'),
  log: () => openSheet('log'),
  films: () => {
    openSheet('films');
    if (!calm() && !small.matches) prepare().catch(() => {});
  },
  film: ({ reason }) => playEnding(reason, ENDINGS[reason].how),
  replay: () => playEnding(S.game.reason, why(S.game)),
  endingDone: closeEnding,
  room: () => openSheet('room'),
  leave: () => openSheet('leave'),
  close: closeSheet,
  reallyLeave: () => act({ type: 'leave' }),
  invite: share,
  screen: () => net.send(linkCode ? { t: 'screen', code: linkCode } : { t: 'screen' }) || toast('Can’t reach the server yet. Try again in a moment.'),
  manage: () => openSheet('manage'),
  votes: () => { ui.votes = !ui.votes; render(); },
  look: () => { look.plain = !look.plain; try { localStorage.setItem(LOOK, look.plain ? 'plain' : 'hall'); } catch { /* it just won't be remembered */ } render(); },
  skip: () => act({ type: 'skip' }),
  stop: () => openSheet('stop'),
  reallyStop: () => {
    closeSheet();
    act({ type: 'stop' });
  },
  full: () => {
    const root = document.documentElement, on = document.fullscreenElement ?? document.webkitFullscreenElement;
    try { (on ? (document.exitFullscreen ?? document.webkitExitFullscreen).call(document) : (root.requestFullscreen ?? root.webkitRequestFullscreen).call(root))?.catch?.(() => {}); } catch { /* not allowed here */ }
  },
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
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => renderDock());
document.addEventListener('submit', (e) => {
  e.preventDefault();
  enter(linkCode || $('#code')?.value ? 'join' : 'create');
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.option;
  if (k) act({ type: 'options', options: { [k]: e.target.checked } });
  const o = e.target.dataset?.room;
  if (o) act({ type: o, on: e.target.checked });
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
  if (!(S?.game || S?.screen) || lock || document.hidden) return;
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
    const back = !S && ui.key === 'home' && !gate.shut;
    S = m.s;
    S.began = performance.now() - (S.age ?? 0);
    render();
    if (back) root.classList.remove('passing');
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
    S = null;
    linkCode = ui.code = '';
    ui.votes = false;
    closeSheet();
    history.replaceState(null, '', '/');
  }
  render();
}

if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  fetch('/address').then((r) => r.json()).then((a) => {
    lan = a.lan;
    if (S) render();
  }).catch(() => {});
}
// An iPhone slides the page up to make room for its keyboard, and doesn't always slide it back.
// Is there more of the page underneath the buttons?
const below = () => view.classList.toggle('more', view.scrollHeight - view.scrollTop - view.clientHeight > 8);
view.addEventListener('scroll', below, { passive: true }); { const watch = new ResizeObserver(below); watch.observe(view); watch.observe(stage); }
addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches?.('input')) scrollTo(0, 0); }, 60));
// Rings round things are for people using a keyboard, not a finger.
addEventListener('keydown', (e) => { if (/^(Tab|Arrow)/.test(e.key)) root.classList.add('keyed'); });
addEventListener('pointerdown', () => root.classList.remove('keyed'), true);
// Someone reloading the page in the middle of a game is already inside.
if (net.seat) { root.classList.add('passing', 'hazy'); gate.shut = false; gate.root.classList.add('through'); setTimeout(() => { if (!S) { root.classList.remove('passing', 'hazy'); gate.close(); } }, 2500); }
render();
// The gate appears once its pictures are here, so nothing jumps.
Promise.all([`${gateFilm()}.webp?2`, `${gateFilm()}-high.webp?2`, 'torch.webp'].map((n) => { const i = new Image(); i.src = `/art/${n}`; return i.decode(); })).catch(() => {}).then(() => root.classList.add('lit'));
if (!net.seat) setTimeout(() => gate.ready(), 300);
// Fetch the table while people are still typing their names, so it is there the moment they sit down.
if (!roomy.matches) setTimeout(() => (window.requestIdleCallback ?? setTimeout)(readyVeil), 1200);
