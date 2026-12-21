# Haru Studio v0.3 Preview

Haru Studio is a mobile-first 3D creation prototype. The v0.3 workspace refresh is a **prerelease for testing, not a finished product** and has not been verified on a physical device or in Roblox Studio / Rustudio.

## Workspace

- A redesigned project home, local project slots, quick-save, and an editor with separate sculpt and part creation groups.
- Three accent themes and a hideable animated bunny assistant with save, frame, sculpt and rig-tool shortcuts. Tap or hold the mascot to open its menu. Re-enable it in Settings.
- Android immersive mode and a new bunny launcher icon.
- Existing 3D primitive, sculpt, transform, and model export functionality remains available. New projects open with a viewport reference grid; this grid is not an exported Roblox Baseplate. The shape library contains 25 editable meshes and a movement pad for simultaneous navigation and looking. The old approximate rig editor is no longer exposed in the workspace; saved legacy clips remain in project data and their experimental export is retained.

## Roblox rig tools and limitations

The rig tool generates a Lua script for the **Roblox Studio Command Bar**, using Roblox services to create an R6/R15 base rig or request a player's avatar by username or ID. This does **not** place the rig inside Haru Studio or Rustudio. It needs Studio, a network connection and appropriate asset access. Models can be exported in GLB, glTF and OBJ formats. Scripts and exported assets have not been tested end-to-end in Roblox Studio or Rustudio; compatibility is not guaranteed.

MCP settings are a placeholder only: there is no MCP client or connection. There is no complete replacement animation editor, in-app Roblox avatar import, or comprehensive VFX editor in this build. Some old interface text may remain in Thai. Project saves are local and manual; clearing app/browser data removes them. System storage limits apply. Use Backup in Projects to share a .haru file and Open backup to restore it (32 MB maximum).

## Development

Requires Node.js 20.19+ and npm.

```sh
npm ci
npm test
npm run dev
npm run build
npx cap sync android
```

Build an Android debug APK with Java 21 and the Android SDK: `cd android && ./gradlew assembleDebug`. Debug builds are for testing only.

## Android upgrade notice

The APK is a debug build, not a production-signed release. Builds may have different signing keys and Android may refuse to install over a previous version. Uninstalling the app can delete all local projects; export `.haru` backups to a safe location first. The APK has not been tested on a physical device.
