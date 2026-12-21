import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto, createHash } from 'node:crypto';
import { relayOrigin, sessionForToken } from '../src/lib/mcp-cloud.js';
test('cloud endpoint requires an HTTPS origin without embedded credentials', () => {
  assert.equal(relayOrigin('https://relay.example/'), 'https://relay.example');
  for (const input of ['http://relay.example', 'https://user:secret@relay.example', 'https://relay.example/path', 'https://relay.example/?token=x', 'not a url']) assert.throws(() => relayOrigin(input));
});
test('cloud session is bound to the token', async () => {
  const previous = globalThis.crypto; if (!previous) globalThis.crypto = webcrypto;
  try { const token = 'a'.repeat(64); assert.equal(await sessionForToken(token), createHash('sha256').update(token).digest('hex').slice(0, 32)); await assert.rejects(() => sessionForToken('bad')); }
  finally { if (!previous) delete globalThis.crypto; }
});
