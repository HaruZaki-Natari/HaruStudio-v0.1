# Haru Studio v0.6 Preview

Experimental build. This is **not a hosted MCP service**. Cloud MCP requires a separately deployed, trusted HTTPS relay. Relay source is included in the release's Source code archive. Follow `MCP-CLOUD.md`; this preview has not had independent security review and is not intended for public multi-tenant use.

- Adds cloud relay connection, an experimental self-hosted relay and `get_capabilities`. MCP scene reading and editing are off by default and can be enabled in Settings. Existing USB MCP remains available.
- The cloud relay supports static Bearer authentication, not OAuth. It has not been tested end-to-end on an Android device, with a public TLS proxy, or with third-party AI clients.
- MCP image upload, Roblox Open Cloud publishing and a hosted relay are **not included**. Model and VFX import into Roblox Studio/Rustudio remains unverified.
- Back up all projects before installing. This debug-signed APK may not update over older debug builds signed with different keys. Uninstalling can erase app data. Physical Android installation has not been tested.
