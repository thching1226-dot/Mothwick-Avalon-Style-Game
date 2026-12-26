import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Rooms, TIMING } from './src/rooms.js';
import { RuleError } from './src/game.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

// The address other phones on the same Wi-Fi can reach this computer at.
export function lanAddress() {
  const found = Object.entries(networkInterfaces())
    .flatMap(([name, list]) => list.map((a) => ({ ...a, name })))
    .filter((a) => a.family === 'IPv4' && !a.internal && !/docker|veth|br-|vmnet|vbox/i.test(a.name));
  const home = found.find((a) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address));
  return (home ?? found[0])?.address ?? null;
}

async function serve(req, res, port) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'",
  };
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400, headers).end('Bad request');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, headers).end();
    return;
  }
  if (pathname === '/healthz') {
    res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  if (pathname === '/address') {
    const lan = lanAddress();
    res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ lan: lan ? `http://${lan}:${port}` : null }));
    return;
  }
  // /ABCD is an invite link; the page reads the code from the address.
  if (pathname === '/' || /^\/[A-Za-z]{4}$/.test(pathname)) pathname = '/index.html';
  const file = path.join(PUBLIC, pathname);
  if (!file.startsWith(PUBLIC + path.sep)) {
    res.writeHead(404, headers).end('Not found');
    return;
  }
  try {
    const body = await readFile(file);
    const ext = path.extname(file);
    const about = {
      ...headers,
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': /woff2|webp|png|mp3|mp4|json|bin/.test(ext) ? 'public, max-age=86400' : 'no-cache',
      'Accept-Ranges': 'bytes',
    };
    // Some phones will only play a film if they can ask for it a piece at a time.
    const part = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (part && (part[1] || part[2])) {
      const from = part[1] ? Number(part[1]) : Math.max(0, body.length - Number(part[2])), to = Math.min(body.length - 1, part[1] && part[2] ? Number(part[2]) : body.length - 1);
      if (from > to) return void res.writeHead(416, { ...headers, 'Content-Range': `bytes */${body.length}` }).end();
      res.writeHead(206, { ...about, 'Content-Range': `bytes ${from}-${to}/${body.length}`, 'Content-Length': to - from + 1 });
      return void res.end(req.method === 'HEAD' ? undefined : body.subarray(from, to + 1));
    }
    res.writeHead(200, { ...about, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { ...headers, 'Content-Type': 'text/plain' }).end('Not found');
  }
}

export function start({ port = 3000, timing = TIMING } = {}) {
  const rooms = new Rooms(timing);
  const server = http.createServer((req, res) => serve(req, res, server.address().port));
  const wss = new WebSocketServer({ server, path: '/play', maxPayload: 4096 });

  wss.on('connection', (ws) => {
    let seat = null; // { room, player }
    let budget = 30; // simple flood guard: 30 messages, refilled 10 a second
    let last = Date.now();
    const socket = { send: (m) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m)) };
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});

    const sit = (next) => {
      if (seat && seat.player !== next.player) seat.room.disconnect(seat.player, socket);
      seat = next;
      socket.send({ t: 'seat', code: seat.room.code, token: seat.player.token, name: seat.player.name, screen: !!seat.player.screen });
      seat.room.connect(seat.player, socket);
    };

    ws.on('message', (raw) => {
      const now = Date.now();
      budget = Math.min(30, budget + (now - last) / 100);
      last = now;
      if (--budget < 0) return ws.close(1008, 'Too many messages');
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      try {
        if (m.t === 'ping') return socket.send({ t: 'pong' });
        if (m.t === 'create') return sit(rooms.create(m.name));
        if (m.t === 'screen') return sit(rooms.screen(m.code));
        if (m.t === 'join') return sit(rooms.join(m.code, m.name));
        if (m.t === 'resume') return sit(rooms.resume(m.code, m.token));
        if (m.t === 'act') {
          // The seat may have been taken away since this phone last looked.
          if (!seat || !seat.room.has(seat.player) || !seat.player.token) {
            return socket.send({ t: 'gone', reason: 'You are no longer in that room.' });
          }
          return seat.room.handle(seat.player, m.a);
        }
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
        socket.send({ t: 'error', message: e.message, code: e.code ?? null });
      }
    });

    ws.on('close', () => seat?.room.disconnect(seat.player, socket));
  });

  // Phones that lock or lose signal don't always say goodbye.
  const sweep = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 20_000);
  sweep.unref();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      const actual = server.address().port;
      resolve({
        port: actual,
        rooms,
        stop: () =>
          new Promise((done) => {
            clearInterval(sweep);
            for (const ws of wss.clients) ws.terminate();
            server.close(done);
            server.closeAllConnections?.();
          }),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const { port } = await start({ port: Number(process.env.PORT) || 3000 });
    const lan = lanAddress();
    console.log('\n  Thornglass is running.\n');
    console.log(`  On this computer:       http://localhost:${port}`);
    if (lan) console.log(`  Phones on this Wi-Fi:   http://${lan}:${port}`);
    console.log('\n  Press Ctrl+C to stop.\n');
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error('\n  That port is already in use. Try: PORT=3001 npm start\n');
    process.exit(1);
  }
}
