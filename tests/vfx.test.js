import test from 'node:test';
import assert from 'node:assert/strict';
import { buildParticleCommand } from '../src/lib/vfx.js';
const settings = { rate: 30, lifetime: 2, speed: 5, size: 1, color: '#ff80aa', texture: '12345' };
test('particle command creates a Roblox emitter using validated settings', () => {
  const result = buildParticleCommand(settings);
  assert.match(result, /Instance\.new\("ParticleEmitter"\)/);
  assert.match(result, /Color3\.fromRGB\(255, 128, 170\)/);
  assert.match(result, /rbxassetid:\/\/12345/);
});
test('particle command rejects unsafe texture input and invalid ranges', () => {
  assert.throws(() => buildParticleCommand({ ...settings, texture: '1"; print(1)' }));
  assert.throws(() => buildParticleCommand({ ...settings, lifetime: 21 }));
});
