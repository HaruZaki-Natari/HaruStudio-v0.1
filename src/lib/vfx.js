// Export a minimal Roblox Studio Command Bar script. It uses only validated values.
export function buildParticleCommand(options) {
  const number = (value, min, max, label) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} must be between ${min} and ${max}`);
    return n;
  };
  const rate = number(options.rate, 0, 400, 'Rate');
  const lifetime = number(options.lifetime, 0.01, 20, 'Lifetime');
  const speed = number(options.speed, 0, 1000, 'Speed');
  const size = number(options.size, 0, 100, 'Size');
  const color = String(options.color || '');
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Invalid color');
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const texture = String(options.texture || '').trim();
  if (texture && !/^\d{1,20}$/.test(texture)) throw new Error('Texture must be a numeric Roblox asset ID');
  return `-- Haru Studio: select a BasePart or Attachment in Explorer, then run in Studio's Command Bar.\nlocal target = game:GetService("Selection"):Get()[1]\nassert(target and (target:IsA("BasePart") or target:IsA("Attachment")), "Select a BasePart or Attachment first")\nlocal emitter = Instance.new("ParticleEmitter")\nemitter.Name = "HaruParticles"\nemitter.Rate = ${rate}\nemitter.Lifetime = NumberRange.new(${lifetime})\nemitter.Speed = NumberRange.new(${speed})\nemitter.Size = NumberSequence.new(${size})\nemitter.Color = ColorSequence.new(Color3.fromRGB(${rgb.join(', ')}))\n${texture ? `emitter.Texture = "rbxassetid://${texture}"\n` : ''}emitter.Parent = target\ngame:GetService("ChangeHistoryService"):SetWaypoint("Create Haru particles")\n`;
}
