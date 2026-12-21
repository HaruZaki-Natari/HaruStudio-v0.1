import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAvatarCommand } from '../src/lib/avatar.js';
test('creates Studio script for username and selected rig', () => {
  const script = buildAvatarCommand('Example_User', 'R15');
  assert.match(script, /GetUserIdFromNameAsync\("Example_User"\)/);
  assert.match(script, /Enum.HumanoidRigType.R15/);
  assert.match(buildAvatarCommand('123', 'R6'), /local userId = 123/);
});
test('rejects invalid input', () => {
  assert.throws(() => buildAvatarCommand('x"; print(1)', 'R15'));
  assert.throws(() => buildAvatarCommand('Example', 'invalid'));
});

test('empty username generates a base rig command', () => {
  const script = buildAvatarCommand('', 'R6');
  assert.match(script, /Instance\.new\("HumanoidDescription"\)/);
  assert.match(script, /Enum.HumanoidRigType.R6/);
});
