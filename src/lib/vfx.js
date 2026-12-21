/** Validate a supported subset of ParticleEmitter properties, including old saves. */
export function normalizeParticleEffect(options) {
  const number = (value, min, max, label) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} must be between ${min} and ${max}`);
    return n;
  };
  const effect = {
    rate: number(options.rate, 0, 400, 'Rate'),
    lifetime: number(options.lifetime, 0.01, 20, 'Lifetime'),
    speed: number(options.speed, 0, 1000, 'Speed'),
    size: number(options.size, 0, 100, 'Size'),
    transparency: number(options.transparency ?? 0, 0, 1, 'Transparency'),
    spread: number(options.spread ?? 0, 0, 180, 'Spread'),
    accelerationY: number(options.accelerationY ?? 0, -1000, 1000, 'Vertical acceleration'),
    color: String(options.color || ''),
    texture: String(options.texture || '').trim(),
  };
  if (!/^#[0-9a-f]{6}$/i.test(effect.color)) throw new Error('Invalid color');
  if (effect.texture && !/^\d{1,20}$/.test(effect.texture)) throw new Error('Texture must be a numeric Roblox asset ID');
  return effect;
}

// Export a minimal Roblox Studio Command Bar script. It uses only validated values.
export function buildParticleCommand(options) {
  const effect = normalizeParticleEffect(options);
  const { rate, lifetime, speed, size, transparency, spread, accelerationY, color, texture } = effect;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return `-- Haru Studio: select a BasePart or Attachment in Explorer, then run in Studio's Command Bar.\nlocal target = game:GetService("Selection"):Get()[1]\nassert(target and (target:IsA("BasePart") or target:IsA("Attachment")), "Select a BasePart or Attachment first")\nlocal emitter = Instance.new("ParticleEmitter")\nemitter.Name = "HaruParticles"\nemitter.Rate = ${rate}\nemitter.Lifetime = NumberRange.new(${lifetime})\nemitter.Speed = NumberRange.new(${speed})\nemitter.Size = NumberSequence.new(${size})\nemitter.Transparency = NumberSequence.new(${transparency})\nemitter.SpreadAngle = Vector2.new(${spread}, ${spread})\nemitter.Acceleration = Vector3.new(0, ${accelerationY}, 0)\nemitter.Color = ColorSequence.new(Color3.fromRGB(${rgb.join(', ')}))\n${texture ? `emitter.Texture = "rbxassetid://${texture}"\n` : ''}emitter.Parent = target\ngame:GetService("ChangeHistoryService"):SetWaypoint("Create Haru particles")\n`;
}
