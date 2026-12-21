# Haru Studio v0.2 Preview

A mobile-first 3D sculpting and animation prototype for creators who work with Roblox. This is a **preview**, not a finished Roblox Studio replacement. The application runs in a browser or an Android Capacitor wrapper.

## Features

- Create, transform, sculpt and export basic 3D models as embedded glTF or OBJ/MTL.
- Pose R6 and R15 *approximate preview rigs*, create keyframes and export animation data as Roblox XML.
- Save and reopen up to 12 projects locally, including sculpted geometry and clips. Saving is manual. Storage is limited by the device; clearing browser or app data deletes the projects. There is no cloud backup.
- Hide Android system bars in immersive mode. Swipe from the screen edge to show them temporarily; availability varies by device.
- Generate a Roblox Studio Command Bar script that creates an R6/R15 avatar from a username or user ID using Roblox services. The avatar is created **in Roblox Studio**, not in Haru Studio or Rustudio. Roblox services and asset permissions apply.
- Generate a basic ParticleEmitter Command Bar script with color, rate, size, speed, lifetime and optional Roblox texture ID. This is not a live VFX editor.

## Roblox interoperability

Roblox Studio documents support for glTF, GLB, FBX and OBJ model import. Haru exports glTF and OBJ, not FBX or GLB. Validate geometry, scale, materials and warnings in Studio. OBJ materials may not transfer as expected. The existing R6/R15 animation `.rbxmx` export is experimental: the correct workflow and poses must be verified in the target Studio version. The two generated `.lua` files are **scripts**, not directly importable 3D assets: open the file and paste its contents into the Roblox Studio Command Bar. Select a BasePart or Attachment first for particles.

**Neither the exported files nor the scripts have been end-to-end tested in Roblox Studio or the third-party Rustudio app in this environment.** Support in Rustudio is not established. Roblox asset permissions, moderation, API availability and importer requirements may affect results. See [Roblox's importer documentation](https://create.roblox.com/docs/studio/importer).

The rig preview is not an authentic Roblox avatar, avatar loading inside Haru is not implemented, and there is no FBX exporter, complete VFX editor, UV editor, texture painting, cloud sync, or parity with paid animation plugins. Some older UI messages remain in Thai. Project data should be backed up separately before clearing app storage.

## Development

Requires Node.js 20.19+ and npm.

```sh
npm ci
npm test
npm run dev
npm run build
npx cap sync android
```

To build the Android debug APK, install the Android SDK and Java 21 and run `cd android && ./gradlew assembleDebug`. The APK is a test build, not a Play Store release. Do not install debug APKs over production applications without understanding signing and data implications.
