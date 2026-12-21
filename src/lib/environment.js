export const DEFAULT_ENVIRONMENT = Object.freeze({ time: 12, brightness: 1, exposure: 1.08, ambient: 1, shadowsEnabled: true, shadowStrength: 0.7, shadowQuality: 1024, lightColor: '#fff1df', skyColor: '#9bbce4', fogEnabled: false, fogColor: '#a9bed1', fogNear: 15, fogFar: 80 });

export function validateEnvironment(input = DEFAULT_ENVIRONMENT) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid environment settings');
  const value = { ...DEFAULT_ENVIRONMENT, ...input };
  for (const [key, min, max] of [['time', 0, 24], ['brightness', 0, 3], ['exposure', 0.1, 3], ['ambient', 0, 3], ['shadowStrength', 0, 1], ['fogNear', 0, 500], ['fogFar', 1, 1000]]) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key]) || value[key] < min || value[key] > max) throw new Error(`Invalid ${key}`);
  }
  if (value.fogFar <= value.fogNear) throw new Error('Fog end must be farther than fog start');
  for (const key of ['lightColor', 'skyColor', 'fogColor']) if (typeof value[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(value[key])) throw new Error(`Invalid ${key}`);
  if (typeof value.fogEnabled !== 'boolean') throw new Error('Invalid fog setting');
  if (typeof value.shadowsEnabled !== 'boolean') throw new Error('Invalid shadows setting');
  if (![512, 1024, 2048].includes(value.shadowQuality)) throw new Error('Invalid shadow quality');
  return Object.fromEntries(Object.keys(DEFAULT_ENVIRONMENT).map((key) => [key, value[key]]));
}
