// One live connection to the server that puts itself back together when a
// phone locks, loses signal or switches from Wi-Fi to data.

const KEY = 'thornglass-seat';
const read = (store) => {
  try {
    return JSON.parse(store().getItem(KEY));
  } catch {
    return null;
  }
};
const write = (store, seat) => {
  try {
    if (seat) store().setItem(KEY, JSON.stringify(seat));
    else store().removeItem(KEY);
  } catch { /* private browsing: the seat just won't survive closing the tab */ }
};
const tab = () => sessionStorage;
const phone = () => localStorage;

export class Net {
  constructor(on) {
    this.on = on;
    // Each tab keeps its own seat, so one computer can hold several players.
    this.seat = read(tab);
    this.saved = this.seat ? null : read(phone);
    this.online = false;
    this.tries = 0;
    this.open();
    setInterval(() => this.beat(), 20_000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.wake();
    });
    addEventListener('online', () => this.wake());
    addEventListener('pageshow', () => this.wake());
  }

  open() {
    clearTimeout(this.retry);
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return ws.close();
      this.tries = 0;
      this.online = true;
      this.heard = Date.now();
      if (this.seat) this.send({ t: 'resume', ...this.seat });
      this.on.link(true);
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      this.heard = Date.now();
      const m = JSON.parse(e.data);
      if (m.t === 'seat') this.keep({ code: m.code, token: m.token, name: m.name, ...(m.screen && { screen: true }) });
      if (m.t === 'gone' || m.code === 'no-room') this.forget();
      this.on[m.t]?.(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.online = false;
      this.on.link(false);
      this.retry = setTimeout(() => this.open(), Math.min(5000, 400 * 2 ** this.tries++));
    };
  }

  beat() {
    if (!this.online) return;
    if (Date.now() - this.heard > 45_000) return this.restart();
    this.send({ t: 'ping' });
  }

  // Back from a locked screen: the old connection may look fine but be dead.
  wake() {
    if (this.ws.readyState > 1) return this.restart();
    if (!this.online) return;
    const asked = Date.now();
    this.send({ t: 'ping' });
    setTimeout(() => {
      if (this.online && this.heard < asked && !document.hidden) this.restart();
    }, 2500);
  }

  restart() {
    const old = this.ws;
    this.ws = null;
    this.online = false;
    old?.close();
    this.on.link(false);
    this.open();
  }

  send(m) {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  keep(seat) {
    this.seat = seat;
    this.saved = null;
    write(tab, seat);
    if (!seat.screen) write(phone, seat); // a big screen isn't somebody's seat to come back to
  }

  forget() {
    if (read(phone)?.token === this.seat?.token) write(phone, null);
    this.seat = null;
    this.saved = null;
    write(tab, null);
  }
}
