import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import { createRelay } from '../relay/server.js';

test('relay routes authenticated requests and closes access after disconnect', async (t) => {
  const relay = createRelay(); relay.server.listen(0, '127.0.0.1'); await once(relay.server, 'listening'); t.after(() => relay.close());
  const port = relay.server.address().port, token = 'b'.repeat(64), id = createHash('sha256').update(token).digest('hex').slice(0, 32);
  const ws = new WebSocket(`ws://127.0.0.1:${port}/device`, { origin: 'https://localhost' }); await once(ws, 'open');
  ws.send(JSON.stringify({ type: 'register', session: id, token })); assert.equal(JSON.parse((await once(ws, 'message'))[0]).type, 'ready');
  ws.on('message', (data) => { const msg = JSON.parse(data); if (msg.type === 'request') ws.send(JSON.stringify({ type: 'response', id: msg.id, message: { jsonrpc: '2.0', id: msg.message.id, result: { ok: true } } })); });
  const url = `http://127.0.0.1:${port}/mcp/${id}`;
  const payload = { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) };
  assert.equal((await fetch(url, { ...payload, headers: { ...payload.headers, authorization: `Bearer ${'c'.repeat(64)}` } })).status, 401);
  assert.equal((await fetch(url, { ...payload, headers: { ...payload.headers, origin: 'https://evil.test' } })).status, 403);
  const response = await fetch(url, payload); assert.deepEqual(await response.json(), { jsonrpc: '2.0', id: 1, result: { ok: true } });
  const closed = once(ws, 'close'); ws.close(); await closed; assert.equal((await fetch(url, payload)).status, 401);
});

test('a stolen endpoint identifier cannot register a different bearer token', async (t) => {
  const relay = createRelay(); relay.server.listen(0, '127.0.0.1'); await once(relay.server, 'listening'); t.after(() => relay.close());
  const ws = new WebSocket(`ws://127.0.0.1:${relay.server.address().port}/device`, { origin: 'https://localhost' }); await once(ws, 'open');
  const close = once(ws, 'close'); ws.send(JSON.stringify({ type: 'register', session: 'a'.repeat(32), token: 'b'.repeat(64) }));
  const [code] = await close; assert.equal(code, 1008);
});

test('relay refuses a browser-origin HTTP request even with valid token', async (t) => {
  const relay = createRelay(); relay.server.listen(0, '127.0.0.1'); await once(relay.server, 'listening'); t.after(() => relay.close());
  const port = relay.server.address().port, token = 'c'.repeat(64), id = createHash('sha256').update(token).digest('hex').slice(0, 32);
  const ws = new WebSocket(`ws://127.0.0.1:${port}/device`, { origin: 'https://localhost' }); await once(ws, 'open'); ws.send(JSON.stringify({ type: 'register', session: id, token })); await once(ws, 'message');
  const res = await fetch(`http://127.0.0.1:${port}/mcp/${id}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', origin: 'https://example.com' }, body: '{}' }); assert.equal(res.status, 403); ws.close();
});
