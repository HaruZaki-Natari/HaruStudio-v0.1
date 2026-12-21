#!/usr/bin/env node
// Local stdio MCP bridge. ADB forwards localhost only; never proxy a remote URL.
import http from 'node:http';
import readline from 'node:readline';

const port = Number(process.env.HARU_MCP_PORT);
const token = process.env.HARU_MCP_TOKEN || '';
if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^[0-9a-f]{64}$/.test(token)) {
  console.error('Set HARU_MCP_PORT to the local ADB-forwarded port and HARU_MCP_TOKEN to the 64-character token.');
  process.exit(1);
}
const maxBytes = 65536;
let pending = 0;
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
const reply = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const fail = (id, message) => { if (id !== undefined) reply({ jsonrpc: '2.0', id, error: { code: -32603, message } }); };
lines.on('line', (line) => {
  let request;
  try { if (Buffer.byteLength(line) > maxBytes) throw Error(); request = JSON.parse(line); }
  catch { fail(null, 'Invalid or oversized JSON request'); return; }
  if (!request || Array.isArray(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') { fail(request?.id ?? null, 'Invalid JSON-RPC request'); return; }
  if (pending >= 4) { fail(request.id, 'Too many requests in flight'); return; }
  pending++;
  const data = Buffer.from(JSON.stringify(request));
  let settled = false;
  const finish = (error, response) => {
    if (settled) return; settled = true; pending--;
    if (error) fail(request.id, error);
    else if (response && request.id !== undefined) reply(response);
  };
  const outgoing = http.request({ hostname: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${token}`, 'Content-Length': data.length } }, (res) => {
    let bytes = 0; const chunks = [];
    res.on('data', (chunk) => { bytes += chunk.length; if (bytes > maxBytes) { res.destroy(); finish('Response too large'); } else chunks.push(chunk); });
    res.on('error', () => finish('Connection interrupted'));
    res.on('end', () => {
      if (res.statusCode === 202 && request.id === undefined) return finish();
      if (res.statusCode !== 200) return finish(`Haru server returned HTTP ${res.statusCode}`);
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!value || value.jsonrpc !== '2.0' || value.id !== request.id) throw Error();
        finish(null, value);
      } catch { finish('Invalid response from Haru server'); }
    });
  });
  outgoing.setTimeout(8000, () => outgoing.destroy());
  outgoing.on('error', () => finish('Cannot reach Haru. Check USB forwarding, server status and token.'));
  outgoing.end(data);
});
