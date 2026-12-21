import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import readline from 'node:readline';

test('stdio bridge forwards requests and notifications locally with bearer auth', async (t) => {
  const token = 'a'.repeat(64), received = [];
  const server = http.createServer((req, res) => {
    assert.equal(req.url, '/mcp'); assert.equal(req.headers.authorization, `Bearer ${token}`);
    const chunks = []; req.on('data', (chunk) => chunks.push(chunk)); req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks)); received.push(body);
      if (body.id === undefined) { res.writeHead(202); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { ok: true } }));
    });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const child = spawn(process.execPath, ['tools/haru-mcp-bridge.mjs'], { env: { ...process.env, HARU_MCP_PORT: String(server.address().port), HARU_MCP_TOKEN: token }, stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => { child.kill(); server.close(); });
  let stderr = ''; child.stderr.on('data', (data) => { stderr += data; });
  const output = readline.createInterface({ input: child.stdout });
  const result = once(output, 'line');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 7, params: {} }) + '\n');
  assert.deepEqual(JSON.parse((await result)[0]), { jsonrpc: '2.0', id: 7, result: { ok: true } });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'ping', id: 8 }) + '\n');
  assert.equal(JSON.parse((await once(output, 'line'))[0]).id, 8);
  assert.equal(received.length, 3); assert.ok(!stderr.includes(token));
});

test('stdio bridge rejects missing credentials without printing them', async () => {
  const child = spawn(process.execPath, ['tools/haru-mcp-bridge.mjs'], { env: { ...process.env, HARU_MCP_PORT: '30000', HARU_MCP_TOKEN: 'secret' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = ''; child.stderr.on('data', (data) => { stderr += data; });
  const [code] = await once(child, 'close'); assert.equal(code, 1); assert.ok(!stderr.includes('secret'));
});
