import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ENVIRONMENT, validateEnvironment } from '../src/lib/environment.js';
import { parseProjectFile } from '../src/lib/project-file.js';

test('environment supports old projects and validates lighting and fog', () => {
  assert.deepEqual(validateEnvironment(), DEFAULT_ENVIRONMENT);
  const env = validateEnvironment({ ...DEFAULT_ENVIRONMENT, time: 20, fogEnabled: true, fogNear: 5, fogFar: 30 });
  assert.equal(env.time, 20);
  assert.throws(() => validateEnvironment({ ...env, fogNear: 30 }), /Fog/);
  assert.throws(() => validateEnvironment({ ...env, skyColor: 'red' }), /skyColor/);
  const project = { version: 1, objects: [], clips: [], environment: env };
  assert.deepEqual(parseProjectFile(JSON.stringify(project)).environment, env);
  assert.throws(() => parseProjectFile(JSON.stringify({ ...project, environment: { ...env, time: 30 } })));
});

test('older environment data gains shadow defaults and invalid shadow settings are rejected', () => {
  const old = validateEnvironment({ time: 18, brightness: 0.7 });
  assert.equal(old.shadowsEnabled, true);
  assert.equal(old.shadowQuality, 1024);
  assert.throws(() => validateEnvironment({ ...old, shadowQuality: 999 }));
  assert.throws(() => validateEnvironment({ ...old, shadowStrength: 2 }));
});
