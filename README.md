# Haru Studio v0.4 Preview

A mobile-first 3D sculpting workspace for Android. **v0.4 is an early test release, not the completed feature set**. Read the limitations below before installing or using it for important work.

## Download

[**Download HaruStudio-v0.4.apk**](https://github.com/HaruZaki-Natari/HaruStudio-v0.1/releases/tag/v0.4-preview) · [Release notes and test checklist](https://github.com/HaruZaki-Natari/HaruStudio-v0.1/releases/tag/v0.4-preview)

The APK is a **debug build**, not a production-signed release. Android may refuse to install it over a previous build with a different signing key. **Uninstalling can delete projects stored in the app. Back up all projects before changing builds; do not uninstall if you do not have safe backups.** No physical-device installation test has been performed by the developers in this environment.

## What's new in v0.4

- Camera movement follows the viewing direction, with revised vertical look and a three-finger pan gesture. Add new parts at the view target. Touch behavior still needs device testing.
- Select, Move, Rotate, and Scale gizmos, including undo/redo of gizmo changes. Group ungrouped meshes, move or rotate a group, and uniformly scale using Group + / −. Group membership is saved. Nested groups and true Boolean Union are not available.
- Project lighting controls for time, exposure, ambient brightness, colors, fog and shadows. Settings are stored in the project and affect the Haru viewport only; they do not export as Roblox lighting.
- Save and backup dialogs, options to create a save or replace a slot, and initial prompts for unsaved changes. Android uses a system document picker to save exports; choose Downloads if it is not already selected.
- A scene-side particle panel with an **approximate** dot preview, simple rate, size, lifetime, speed, color, transparency, spread and vertical acceleration settings. One effect per part. It generates a Roblox Studio Command Bar script; GLB/glTF/OBJ do not include the particles. Preview textures and Roblox rendering are not reproduced.
- An experimental, opt-in Android MCP endpoint bound to **the Android device's loopback address only**. It can list part types, read scene metadata and add parts while the editor is open. It uses a persistent token and randomly assigned local port, each with an explicit reset option. It stops when the app leaves the foreground. Remote devices and cloud AI cannot directly reach the phone's loopback address; no secure remote bridge is supplied. Interoperability and security have not been verified on a device.
- `.haru` project backup/restore, local slots, 25 editable primitive bases, sculpting, a bunny assistant and themes continue from earlier previews. The grid is a viewport reference, not an exported Roblox Baseplate.

## Important limitations

- **No custom bone/skin rigging or new animation editor**, Boolean Union, nested groups, or in-app authentic Roblox R6/R15/avatar import. The Roblox rig tool creates a Lua script for the Roblox Studio Command Bar only.
- No export of 3D models or VFX to `.rbxm`/`.rbxmx`; a legacy experimental animation-only `.rbxmx` exporter remains, without verified Roblox import. GLB, glTF and OBJ model imports have not been tested in Roblox Studio or Rustudio.
- Projects are stored locally. Clearing app data can delete them; keep external `.haru` backups (32 MB maximum import). Files, touch, performance, lighting, and MCP remain unverified on physical Android devices.
- MCP tokens grant access to the exposed tools. Keep tokens private; do not expose the plain HTTP endpoint to a network or the internet.

See the [v0.4 roadmap](docs/v0.4-roadmap.md) and [Roblox pipeline notes](docs/ROBLOX-PIPELINE.md) for remaining work.

## Development

Requires Node.js 20.19+ and npm.

```sh
npm ci
npm test
npm run dev
npm run build
npx cap sync android
```

An Android debug build requires Java 21 and the Android SDK: `cd android && ./gradlew assembleDebug`.
