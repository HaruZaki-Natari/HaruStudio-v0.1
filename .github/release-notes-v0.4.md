# Haru Studio v0.4 Preview

An **incomplete testing preview**, not the finished v0.4 roadmap. The APK is a **debug build**, not a production-signed release. Android may reject an upgrade over another signing key. **Back up every project before changing builds; uninstalling can delete local data.**

## Added and changed
- Camera fly direction follows pitch; updated vertical look, three-finger pan, and new objects at the view target.
- Move / Rotate / Scale gizmos, transform undo/redo, and initial grouping with move, rotate and uniform scaling.
- Per-project time, sky/light colors, brightness, ambient, shadows and fog for the Haru viewport.
- Save and backup dialogs, initial unsaved-change prompts, and Android document picker for exported files.
- Initial particle editor attached to scene parts; controls for rate, lifetime, speed, size, color, transparency, spread and vertical acceleration with an approximate dot preview and Studio script export.
- Experimental Android loopback-only MCP with explicit start/stop, persistent rotatable token and local port, and tools for listing shapes, reading the scene and adding a part.

## Not yet implemented / important limits
- Custom bone/skin rigging and new animation editor, Boolean Union, nested groups, and real R6/R15/avatar import into Haru are **not implemented**.
- Model/VFX `.rbxm` or `.rbxmx` export is **not implemented**. The legacy animation-only `.rbxmx` path remains experimental. GLB/glTF/OBJ exclude scene lighting and particles.
- The VFX preview does not reproduce Roblox textures or rendering, and the script must be run in **Roblox Studio**, not Rustudio.
- MCP is **local to the phone** and stops on backgrounding. It does not directly connect a cloud AI or another device. Never expose its plain HTTP token to an untrusted network. Actual MCP client compatibility has not been tested.
- Physical Android operation, touch, performance, save/backup, exports and imports in Roblox Studio/Rustudio have **not** been verified. The 25 built-in GLBs pass Khronos glTF Validator, not a Roblox import test.

## Suggested first tests
1. Back up all previous projects before installing; do not uninstall until the backups are safe.
2. Launch, create a project and check the camera, movement pad and 2/3-finger gestures.
3. Place, sculpt and select objects; try each gizmo and group/ungroup with uniform scaling.
4. Adjust time, light, fog and shadows. Save a new project, reopen it, then export and reopen a `.haru` backup.
5. Export a simple GLB using the Android file picker, find it in Downloads, and try importing in your target application. Record errors and any differences.
6. Try the particle panel. It is a preview and Studio script generator, not a Roblox-equivalent renderer.
7. If you can use a trusted local client or USB forwarding, try the experimental MCP connection; keep the token private.
