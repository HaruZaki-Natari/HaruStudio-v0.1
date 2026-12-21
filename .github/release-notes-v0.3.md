# Haru Studio v0.3 Preview

This is an **early test build**, not the completed v0.3 described in the roadmap. Please back up projects before testing.

## Highlights
- Redesigned project home and editor styling, theme settings, bunny mascot and launcher icon.
- Manual local project saves and `.haru` backup / restore (32 MB import limit).
- Empty new scene with a viewport reference grid, 25 shape bases and sculpt tools.
- Movement pad and camera gesture improvements; physical-device behavior is not yet verified.
- GLB, glTF and OBJ model export. The automated glTF Validator check reports no errors for the built-in shape GLB files.
- Basic Roblox Studio Command Bar script generators for avatars and particles.

## Important limitations
- The grid is a viewport reference, **not** a selectable/exportable Roblox Baseplate. Shape meshes are not native Roblox Parts.
- Authentic Roblox rig and player avatar **inside Haru Studio**, the replacement animation editor, full VFX editor and MCP connections are **not implemented**. The rig script is for Roblox Studio's Command Bar and requires Roblox services; it does not import a rig into Haru or Rustudio.
- Files and scripts have not been tested end-to-end in Roblox Studio or Rustudio. Passing glTF Validator is not proof of Roblox/Rustudio import compatibility.
- Projects are stored locally; clearing app data deletes them. Back up a `.haru` file to a safe location before clearing data or changing builds.
- This APK is a debug build, not a Play Store or production-signed build. Android may reject it over an older build signed with a different key. **Uninstalling the old app can delete its local projects**; export backups first.
- Android install, immersive mode, backup sharing and multi-touch have not been tested on a physical device. Some legacy UI strings remain in Thai.

## Suggested test order
1. Back up existing projects from the previous version before installing; do not uninstall until backups are safe.
2. Check app launch, icon, screen layout, system bars and navigation on the device.
3. Create a project, place and sculpt several shapes, move and rotate the camera at the same time.
4. Save, reopen, export a `.haru` backup, then reopen the backup and verify geometry and colors.
5. Export a simple GLB and glTF and test each in Roblox Studio or Rustudio; note any errors and whether colors, scale and shape match.
6. Test themes and the bunny's show/hide and shortcuts. Rig and particle scripts require Roblox Studio and are experimental.
