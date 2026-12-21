import test from 'node:test';
import assert from 'node:assert/strict';
import { processMcpMessage } from '../src/lib/mcp.js';
const actions = { getCapabilities: () => ({ features: ['sculpt'] }), getScene: () => ({ name: 'test' }), listParts: () => ['box'], addPart: (kind) => { if (kind !== 'box') throw new Error('Unknown part'); return { kind }; } };
const req = (method, params = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
test('MCP handshake, discovery, read, create and errors', () => {
  assert.equal(processMcpMessage(req('initialize', { protocolVersion: '2025-06-18' }), actions).result.protocolVersion, '2025-06-18');
  assert.deepEqual(processMcpMessage(req('tools/list'), actions).result.tools.map((t) => t.name), ['get_capabilities', 'get_scene', 'add_part', 'list_parts']);
  assert.match(processMcpMessage(req('tools/call', { name: 'add_part', arguments: { kind: 'box' } }), actions).result.content[0].text, /box/);
  assert.equal(processMcpMessage(req('tools/call', { name: 'add_part', arguments: { kind: '__proto__' } }), actions).result.isError, true);
  assert.equal(processMcpMessage(req('tools/call', { name: 'add_part', arguments: { kind: 'box', extra: 1 } }), actions).error.code, -32602);
  assert.equal(processMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, actions), null);
  assert.equal(processMcpMessage(req('bad'), actions).error.code, -32601);
});
