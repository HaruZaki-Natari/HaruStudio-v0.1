// Experimental single-operator relay. Run behind a trusted HTTPS reverse proxy.
import http from 'node:http';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { pathToFileURL } from 'node:url';

const LIMIT = 65536, MAX_SESSIONS = 32, MAX_PENDING = 4;
const sessionRe = /^[a-f0-9]{32}$/;
const tokenRe = /^[a-f0-9]{64}$/;
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export function createRelay() {
  const sessions = new Map();
  const server = http.createServer((req, res) => {
    const send = (status, text = '') => { if (res.writableEnded) return; res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(text); };
    const match = /^\/mcp\/([a-f0-9]{32})$/.exec(req.url || '');
    if (!match) return send(404, '{}');
    if (req.headers.origin) return send(403, '{}');
    const session = sessions.get(match[1]);
    const auth = req.headers.authorization || '';
    // Constant comparison only for fixed-length, validated credentials.
    if (!session || !/^Bearer [a-f0-9]{64}$/.test(auth) || !equal(auth.slice(7), session.token)) return send(401, '{}');
    if (req.method === 'GET' || req.method === 'DELETE') return send(405, '{}');
    if (req.method !== 'POST' || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(400, '{}');
    if (session.pending.size >= MAX_PENDING) return send(503, '{}');
    let size = 0; const chunks = [];
    req.on('data', (chunk) => { size += chunk.length; if (size > LIMIT) { send(413, '{}'); req.destroy(); } else chunks.push(chunk); });
    req.on('end', () => {
      if (res.writableEnded) return;
      let message; try { message = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, '{}'); }
      if (!message || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' || (message.id !== undefined && message.id !== null && typeof message.id !== 'string' && typeof message.id !== 'number')) return send(400, '{}');
      if (sessions.get(match[1]) !== session || session.ws.readyState !== WebSocket.OPEN) return send(503, '{}');
      if (message.id === undefined) { session.ws.send(JSON.stringify({ type: 'notification', message })); return send(202); }
      const id = randomBytes(16).toString('hex');
      const timer = setTimeout(() => { session.pending.delete(id); send(504, '{}'); }, 7000);
      const cancel = () => { clearTimeout(timer); session.pending.delete(id); };
      session.pending.set(id, { send, cancel }); res.on('close', cancel);
      session.ws.send(JSON.stringify({ type: 'request', id, message }));
    });
    req.on('error', () => send(400, '{}'));
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMIT, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    if (wss.clients.size >= 64 || req.url !== '/device' || req.headers.origin !== 'https://localhost') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });
  wss.on('connection', (ws) => {
    let id = null, registered = false, session = null;
    const deadline = setTimeout(() => ws.terminate(), 5000);
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      if (binary) return ws.close(1003);
      let message; try { message = JSON.parse(data.toString()); } catch { return ws.close(1007); }
      if (!registered) {
        if (message?.type !== 'register' || !sessionRe.test(message.session || '') || !tokenRe.test(message.token || '') || message.session !== createHash('sha256').update(message.token).digest('hex').slice(0, 32) || sessions.size >= MAX_SESSIONS || sessions.has(message.session)) return ws.close(1008);
        registered = true; clearTimeout(deadline); id = message.session;
        session = { ws, token: message.token, pending: new Map() }; sessions.set(id, session);
        ws.send(JSON.stringify({ type: 'ready' })); return;
      }
      if (message?.type !== 'response' || typeof message.id !== 'string') return ws.close(1008);
      const job = session.pending.get(message.id);
      if (!job) return;
      job.cancel(); job.send(200, JSON.stringify(message.message));
    });
    ws.on('close', () => { clearTimeout(deadline); if (session && sessions.get(id) === session) { sessions.delete(id); for (const job of session.pending.values()) { job.cancel(); job.send(503, '{}'); } } });
  });
  return { server, close: () => { for (const client of wss.clients) client.terminate(); wss.close(); server.close(); } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid PORT');
  createRelay().server.listen(port, '127.0.0.1', () => console.log(`Haru relay listening on loopback port ${port}; HTTPS reverse proxy required.`));
}
