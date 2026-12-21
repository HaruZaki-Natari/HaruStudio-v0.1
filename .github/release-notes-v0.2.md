# Haru Studio v0.2 Preview

This prerelease is an early preview, not the completed v0.2 feature set.

## What's new
- Local project library with manual save and 12 slots, including sculpted geometry and animation clips.
- Android immersive mode: swipe from an edge to reveal system bars temporarily.
- A basic particle script generator and an avatar rig script generator for Roblox Studio's Command Bar.
- English project library and main editor labels, plus a fix for large glTF export buffer construction.

## Important limitations
- Avatar scripts create a rig in **Roblox Studio**, not inside Haru Studio or Rustudio. The built-in rigs are approximate previews, not Roblox-provided assets.
- Particle scripts are basic generators, not a live VFX editor. They require selecting a BasePart or Attachment in Studio.
- Animation `.rbxmx` export and 3D files have not been tested end-to-end with Roblox Studio or Rustudio here. Compatibility is not guaranteed.
- No FBX/GLB export, avatar-in-Haru import, full VFX editor, full paid-plugin parity, or cloud sync. Some legacy interface text is still Thai.
- Projects are stored only on the device; clearing app or browser data deletes them. Storage quota is device-dependent.
- Android immersive mode and the APK have not been tested on a physical device. The APK is a debug build intended for testing.
