// Blitz Duel online server: serves the game (../) and relays player state between players in the same room.
// Run:  npm install && npm start   (PORT env var, default 8080)  ->  open http://<host>:8080
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.PORT || 8080;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };
const MAX_ROOM = 10, MAP_COUNT = 5;

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT + path.sep) || f.includes(`${path.sep}server${path.sep}`) || f.includes('node_modules')) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
const rooms = new Map(); // code -> { map, players: Map(id -> ws) }
let nextId = 1;
const clean = (s, n) => String(s || '').replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().slice(0, n);
function send(ws, m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }
function broadcast(room, m, except) { const s = JSON.stringify(m); for (const [, c] of room.players) if (c !== except && c.readyState === 1) c.send(s); }

wss.on('connection', ws => {
  ws.id = nextId++; ws.room = null; ws.alive = true; ws.budget = 60;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    if (--ws.budget < 0) return;              // simple flood guard (refilled every 100 ms)
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'join') {
      if (ws.room) return;
      const code = clean(m.room, 16).toLowerCase() || 'public';
      let room = rooms.get(code);
      if (!room) { room = { map: Math.floor(Math.random() * MAP_COUNT), players: new Map() }; rooms.set(code, room); }
      if (room.players.size >= MAX_ROOM) return send(ws, { t: 'full' });
      ws.room = room; ws.code = code; ws.name = clean(m.name, 12) || ('P' + ws.id);
      room.players.set(ws.id, ws);
      send(ws, { t: 'welcome', id: ws.id, map: room.map, room: code, players: [...room.players.values()].filter(c => c !== ws).map(c => ({ id: c.id, name: c.name })) });
      broadcast(room, { t: 'join', id: ws.id, name: ws.name }, ws);
      return;
    }
    const room = ws.room; if (!room) return;
    m.id = ws.id;
    if (m.t === 'hit' || m.t === 'boomhit') { const c = room.players.get(m.to); if (c) send(c, m); return; } // damage goes to the victim only
    if (['st', 'fire', 'boom', 'died', 'chat', 'fx'].includes(m.t)) broadcast(room, m, ws);
  });
  ws.on('close', () => {
    const room = ws.room; if (!room) return;
    room.players.delete(ws.id); broadcast(room, { t: 'left', id: ws.id });
    if (!room.players.size) rooms.delete(ws.code);
  });
});
setInterval(() => { for (const c of wss.clients) c.budget = 60; }, 100);
setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 15000);
server.listen(PORT, () => console.log(`Blitz Duel server on http://localhost:${PORT}`));
