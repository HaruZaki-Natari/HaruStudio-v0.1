# Haru Studio v0.5 Preview

An experimental debug build for testing, not a production release.

- Removed Rig, avatar and animation tools and their exports. Legacy clip data in existing projects is preserved but cannot be edited here.
- Added a Node.js stdio MCP bridge for a trusted computer using ADB USB port forwarding. Read `MCP-USB.md` before connecting. Available tools read the scene, list part types and add a part; save changes manually.
- Added experimental ParticleEmitter `.rbxmx` export; Studio and Rustudio interoperability is unverified.

**MCP has not been tested end-to-end on a physical Android device or with a third-party client.** The USB bridge is not a cloud connection. Keep the token private and do not expose the HTTP server on the network.

**Back up projects before installing.** This is a debug-signed APK and might not install over an earlier build signed with a different key. Uninstalling or clearing app data may erase local projects. Device installation, Studio imports and Rustudio imports have not been verified.
