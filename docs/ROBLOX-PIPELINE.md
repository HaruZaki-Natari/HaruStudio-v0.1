# Roblox export notes — v0.4 Preview

Haru Studio is an early prototype. The paths below have **not** been tested end-to-end in Roblox Studio or Rustudio.

| Content | Current output | Important limitation |
| --- | --- | --- |
| Sculpted/part meshes | GLB, embedded glTF, OBJ/MTL | Verify import, scale, orientation, materials and per-mesh triangle limits in your target app. |
| Particle settings | Lua script | Select a corresponding Part or Attachment in Roblox Studio and run the script in the Command Bar. It is not a model file or a Rustudio import. |
| Roblox avatar/base rig | Lua script | Run in Roblox Studio; this does not import the real rig or avatar into Haru. Requires Roblox services and appropriate asset permissions. |
| Legacy animation | Experimental KeyframeSequence `.rbxmx` | Not verified in Roblox Studio, and does not represent a model or VFX export. The old approximate rig editor is hidden. |

GLB model files for the built-in shapes pass the Khronos glTF Validator automated check. That is a format check, **not proof** of Roblox or Rustudio compatibility. The viewport floor, lighting, fog, gizmos and particle preview are not included in model exports.

Roblox documents its [3D Importer](https://create.roblox.com/docs/studio/importer) and [modeling specifications](https://create.roblox.com/docs/art/modeling/specifications). Keep `.haru` backups of your source projects; never rely on the export as your only copy.
