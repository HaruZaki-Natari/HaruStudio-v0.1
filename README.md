# Haru Studio v0.7 Preview

An experimental Android 3D modeling and sculpting workspace. Rig, avatar and animation tools have been removed. Existing project files retain legacy clip data, but it cannot be edited or exported here.

## Download

[Haru Studio v0.7 Preview](https://github.com/HaruZaki-Natari/HaruStudio-v0.1/releases/tag/v0.7-preview). The APK is debug-signed. **Back up `.haru` projects before changing builds**: a different signing key may prevent an update, and uninstalling or clearing app data can delete projects. Neither installation nor touch behavior has been verified on a physical device in this environment.

## Local AI connection

Settings → AI connection displays a local endpoint and an access token with separate copy and reset controls. The endpoint is on Android loopback only, so a compatible client must be able to reach that device's loopback. **Cloud AI services including Arena cannot connect directly to this local address.** It is not a public URL. The feature does not provide a cloud relay or hosted service. The server is opt-in, stops when the app leaves the foreground, and keeps its address and token until explicitly reset. Scene reading and part creation are separately opt-in; clients can discover capabilities and part types. Edits require manual saving. Keep the token private.

The protocol and application have automated tests, but this endpoint has not been tested on a physical Android device or with a third-party AI client. Image input and direct Roblox uploading are not available.

## Workspace and limitations

- Shapes, sculpting, transform gizmos, groups, project saving and backups; lighting remains a viewport preview. Nested groups and Boolean Union are not available.
- VFX has an approximate preview and experimental ParticleEmitter `.rbxmx` or Studio command script export. Export compatibility has not been tested in Roblox Studio or Rustudio; GLB, glTF and OBJ do not contain particle emitters.
- Model GLB/glTF/OBJ import compatibility in Roblox Studio and Rustudio has not been verified. Keep backups of important work.
- Local projects are deleted when app data is cleared; backup imports are limited to 32 MB.

## Development

Node.js 20.19+ is required: `npm ci`, `npm test`, `npm run build`, `npx cap sync android`. Android debug builds require Java 21 and the Android SDK.
