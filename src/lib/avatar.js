/** Generate a Studio Command Bar script, not an offline avatar download. */
export function buildAvatarCommand(identifier, rig) {
  const value = String(identifier ?? '').trim();
  if (value && !/^(?:[1-9][0-9]{0,15}|[A-Za-z0-9_]{3,20})$/.test(value)) throw new Error('Enter a valid username or numeric user ID');
  if (!['R6', 'R15'].includes(rig)) throw new Error('Select R6 or R15');
  const lookup = !value ? 'local userId = nil' : /^[0-9]+$/.test(value) ? `local userId = ${value}` : `local userId = Players:GetUserIdFromNameAsync("${value}")`;
  return `-- Haru Studio: paste into Roblox Studio's Command Bar. Requires network access.\nlocal Players = game:GetService("Players")\n${lookup}\nlocal description = userId and Players:GetHumanoidDescriptionFromUserId(userId) or Instance.new("HumanoidDescription")\nlocal model = Players:CreateHumanoidModelFromDescription(description, Enum.HumanoidRigType.${rig})\nmodel.Name = userId and ("HaruAvatar_" .. userId) or "HaruBaseRig"\nmodel.Parent = workspace\nmodel:PivotTo(CFrame.new(0, 5, 0))\ngame:GetService("Selection"):Set({model})\ngame:GetService("ChangeHistoryService"):SetWaypoint("Create Haru avatar")\n`;
}
