# Haru Studio v0.5 Preview

An experimental Android 3D modeling and sculpting workspace. This is a debug preview, not a production release. Rig, avatar and animation tools have been removed. Existing project files retain legacy clip data, but it cannot be edited or exported here.

## Download

[Haru Studio v0.5 Preview](https://github.com/HaruZaki-Natari/HaruStudio-v0.1/releases/tag/v0.5-preview) — APK, USB MCP bridge and connection instructions.

The APK is debug-signed. A different signing key may prevent installation over an earlier build. **Back up your `.haru` projects before changing builds. Uninstalling or clearing app data may delete them.** Neither installation nor touch behavior has been verified on a physical device in this environment.

## MCP via USB

A trusted local MCP client on a computer can use the included Node.js stdio bridge and ADB USB port forwarding to communicate with Haru's foreground-only, authenticated Android loopback server. It exposes `get_scene`, `list_parts` and `add_part`; changes must be saved manually. Follow [MCP-USB.md](docs/MCP-USB.md) carefully. The bridge and server have automated tests, but **have not been tested together on a physical Android device or against third-party MCP clients**. Cloud-only agents cannot connect directly. Never expose the HTTP endpoint publicly, and keep the token and client configuration private.

## Workspace and limitations

- Shapes, sculpting, transform gizmos, groups, project saving and backups; lighting remains a viewport preview. Nested groups and Boolean Union are not available.
- VFX has an approximate preview and experimental ParticleEmitter `.rbxmx` or Studio command script export. Export compatibility has not been tested in Roblox Studio or Rustudio; GLB, glTF and OBJ do not contain particle emitters.
- Model GLB/glTF/OBJ import compatibility in Roblox Studio and Rustudio has not been verified. Keep backups of important work.
- Local projects are deleted when app data is cleared; backup imports are limited to 32 MB.

## Development

Node.js 20.19+ is required: `npm ci`, `npm test`, `npm run build`, `npx cap sync android`. Android debug builds require Java 21 and the Android SDK.
