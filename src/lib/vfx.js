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

/** Experimental Roblox XML ParticleEmitter. Import into Studio then parent it to a Part/Attachment. */
export function buildParticleRbxmx(options) {
  const { rate, lifetime, speed, size, transparency, spread, accelerationY, color, texture } = normalizeParticleEffect(options);
  const rgb = [1, 3, 5].map((i) => Number((parseInt(color.slice(i, i + 2), 16) / 255).toFixed(7)));
  const colorKey = rgb.join(' ');
  return `<?xml version="1.0" encoding="utf-8"?>\n<roblox version="4">\n<Item class="ParticleEmitter" referent="RBX0">\n<Properties>\n<string name="Name">HaruParticles</string>\n<bool name="Enabled">true</bool>\n<float name="Rate">${rate}</float>\n<NumberRange name="Lifetime">${lifetime} ${lifetime} </NumberRange>\n<NumberRange name="Speed">${speed} ${speed} </NumberRange>\n<NumberSequence name="Size">0 ${size} 0 1 ${size} 0 </NumberSequence>\n<NumberSequence name="Transparency">0 ${transparency} 0 1 ${transparency} 0 </NumberSequence>\n<ColorSequence name="Color">0 ${colorKey} 0 1 ${colorKey} 0 </ColorSequence>\n<Vector2 name="SpreadAngle"><X>${spread}</X><Y>${spread}</Y></Vector2>\n<Vector3 name="Acceleration"><X>0</X><Y>${accelerationY}</Y><Z>0</Z></Vector3>\n${texture ? `<Content name="Texture"><url>rbxassetid://${texture}</url></Content>\n` : ''}</Properties>\n</Item>\n</roblox>\n`;
}
