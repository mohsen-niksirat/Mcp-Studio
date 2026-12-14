# MCP-Studio 2.1.0 for Windows x64

The workspace now groups testing and diagnostics, gives the server selector more room and uses a charcoal palette. Chat starters use the connected tool list and prepare editable drafts. Persian and English messages automatically choose their text direction.

## Install or upgrade

1. Install Node.js 22 or 24 and check that `node -v` works in a fresh terminal.
2. Download the ZIP and its SHA-256 file. Compare the digest with `Get-FileHash .\MCP-Studio-v2.1.0-windows-x64.zip -Algorithm SHA256`. The launcher is unsigned.
3. Stop any earlier Studio instance on port 4999. Back up `%USERPROFILE%\.mcp-studio\servers.json` privately if present. Saved profiles can contain plaintext secrets. Export any browser collections before switching origins.
4. Extract the entire ZIP to a new directory. Keep the client, server and executable together. Run `MCP-Studio.exe`. The backend now binds to IPv4 loopback.
5. From the extracted directory run `node bin/mcp-studio.js run examples/calculator.json --demo` to verify the collection runner offline.

Closing the browser can leave the launcher running. Stop the Studio process tree before switching versions. To roll back, reopen the previous installation and restore your profile backup if needed.

## Scope

The HTTP client supports negotiated versions. Local stdio uses the legacy path. Review commands before importing and running local servers. OAuth credentials in memory expire with the process. Revoke access at the provider when needed. App previews support initialization only. External assets and privileged host operations are blocked.
