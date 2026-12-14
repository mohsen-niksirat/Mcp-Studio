<div align="center">

# ⚡ MCP-Studio

### The Visual IDE & Testing Studio for Model Context Protocol (MCP) Servers
*The "Postman for MCP" — Connect, Inspect, Test, Benchmark, and Debug MCP Servers with Zero Friction.*

[![Live Demo](https://img.shields.io/badge/⚡_Live_Demo-Open_in_Browser-6366f1?style=for-the-badge&logo=googlechrome&logoColor=white)](https://mohsen-niksirat.github.io/Mcp-Studio/)
[![Windows Desktop](https://img.shields.io/badge/Windows-Download_ZIP-blue?style=for-the-badge&logo=windows)](https://github.com/mohsen-niksirat/Mcp-Studio/releases)

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](https://opensource.org/licenses/MIT)
[![Release](https://img.shields.io/github/v/release/mohsen-niksirat/Mcp-Studio)](https://github.com/mohsen-niksirat/Mcp-Studio/releases)
[![CI](https://github.com/mohsen-niksirat/Mcp-Studio/actions/workflows/ci.yml/badge.svg)](https://github.com/mohsen-niksirat/Mcp-Studio/actions/workflows/ci.yml)
[![Codecov](https://codecov.io/gh/mohsen-niksirat/Mcp-Studio/graph/badge.svg)](https://codecov.io/gh/mohsen-niksirat/Mcp-Studio)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![MCP Protocol](https://img.shields.io/badge/MCP-2024--11--05-emerald.svg)](https://modelcontextprotocol.io/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://makeapullrequest.com)
[![M8ven Score](https://m8ven.ai/badge/mcp/mohsen-niksirat-mcp-studio-1qazb4?v=cd6fa2b040e1cf8018294bde5268f842)](https://m8ven.ai/mcp/mohsen-niksirat-mcp-studio-1qazb4?s=readme)
[**Live Web Demo**](https://mohsen-niksirat.github.io/Mcp-Studio/) • [**Getting Started**](#-quick-start) • [**Features**](#-features) • [**Architecture**](#-architecture) • [**API**](#-rest-api-reference) • [**Testing**](#-testing) • [**Roadmap**](#-roadmap)

<br/>

<img src="./assets/hero-banner.svg" alt="MCP-Studio Banner" width="100%"/>

</div>

---

## 💡 Why MCP-Studio?

Building [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) servers in Python, TypeScript, or Go is transforming how AI applications interact with local tools, APIs, and data. However, developer experience has lagged behind:

- ❌ Testing tools required editing `claude_desktop_config.json` and restarting applications repeatedly.
- ❌ Official inspectors lack multi-server profile switching, execution history, and benchmark suites.
- ❌ Debugging raw JSON-RPC over `stdio` pipelines is opaque and error-prone.

**MCP-Studio** provides a unified, hyper-responsive visual workspace designed for developers who build, debug, and test MCP servers.

---

## ✨ Features

- 🤖 **AI Chat Sandbox**: Natural language agent interface supporting **Google Gemini**, **Ollama (local models)**, and OpenAI with automated function calling to test real-world tool execution.
- 📋 **Test Collections & Scenario Runner**: Define multi-step sequential test suites with output assertions, total latency measurement, and JSON export/import (the Postman Collections for MCP!).
- ⌨️ **Raycast-Style Command Palette (`Ctrl+K`)**: Instant fuzzy search across tools, workspaces, and actions from anywhere in the app.
- 💻 **1-Click Code Snippet Generator**: Instantly generate copy-pasteable integration code in **Python**, **TypeScript**, and **cURL** for any executed tool.
- 🔄 **Multi-Server Hot-Switching**: Manage multiple local (`stdio`: Python, Node, uvx, npx) and remote (`SSE`/HTTP) MCP servers in a single dashboard.
- 📥 **One-Click Config Importer**: Automatically detects and imports existing server configurations from **Claude Desktop** and **Cursor** (`claude_desktop_config.json`, `.cursor/mcp.json`).
- 🛠️ **Dynamic Schema Form Generator**: Parses tool JSON Schemas and automatically renders type-safe inputs (strings, numbers, enums, booleans, and nested JSON editors) with instant schema validation.
- ⚡ **Built-in Mock Playground**: Out-of-the-box demo server with math, system diagnostics, data generators, resources, and prompt templates — test the studio instantly without configuring any external server.
- 📦 **Resource Explorer & Parameterized Templates**: Browse exposed resources, inspect markdown/JSON content, and test parameterized resource URI templates (`{id}`, `{path}`).
- 💬 **Prompt Inspector**: View prompt templates, fill dynamic arguments, and preview generated AI conversation roles (`system`, `user`, `assistant`).
- 📡 **Live JSON-RPC Protocol Stream**: Real-time traffic monitor capturing every bidirectional JSON-RPC 2.0 frame with millisecond latency tracking, filtering, and one-click JSON copy.
- ⏱️ **Conformance & Latency Benchmark**: Automated multi-round handshake and latency benchmark suite with jitter analysis and success rate scoring.

---

## 🚀 Quick Start

### 1. Run via Source

```bash
# Clone the repository
git clone https://github.com/mohsen-niksirat/mcp-studio.git
cd mcp-studio

# Install dependencies with pnpm
pnpm install

# Start both backend and frontend concurrently
pnpm dev
```

Open your browser at **`http://localhost:5173`** (or **`http://localhost:4999`** in production).

### 2. Single Command Production Build

```bash
# Build production bundles
pnpm build

# Start production server
pnpm start
```

---

## 🏗️ Architecture

```mermaid
graph TD
    subgraph UI ["Frontend Studio (React 19 + Tailwind CSS + Lucide)"]
        Nav["Navbar & Server Switcher"]
        Tools["Dynamic Tool Runner"]
        Res["Resource Browser"]
        Prompts["Prompt Template Inspector"]
        Traffic["Live JSON-RPC Protocol Stream"]
        Bench["Benchmark & Conformance Suite"]
    end

    subgraph Bridge ["Backend Protocol Bridge (Node.js + Express + WebSocket)"]
        API["REST Endpoints (/api/servers, /api/tools, etc.)"]
        WS["WebSocket Hub (Real-time Broadcast)"]
        ClientMgr["MCP Client Manager"]
        MockServer["Built-in Demo Server"]
        ConfigScan["Claude/Cursor Auto-Detector"]
    end

    subgraph Targets ["Connected MCP Servers"]
        LocalStdio["Local Process (stdio: python, node, npx)"]
        RemoteSSE["Remote Server (SSE / HTTP)"]
    end

    UI <-->|REST + WebSocket| Bridge
    ClientMgr <-->|Bidirectional JSON-RPC 2.0| LocalStdio
    ClientMgr <-->|SSE Stream / HTTP POST| RemoteSSE
    ClientMgr <-->|In-Memory Protocol| MockServer
```

---

## 🛠️ Supported Transports

### 1. `stdio` (Subprocess)
Spawns local executable commands such as:
- `npx -y @modelcontextprotocol/server-filesystem C:\Path`
- `python server.py`
- `uvx mcp-server-git`
- `node dist/index.js`

### 2. `sse` (Server-Sent Events)
Connects to remote endpoints over HTTP streaming:
- `http://localhost:8000/sse`
- Custom auth headers supported.

### 3. `streamable-http`

Use Node.js 22 or 24. The backend uses `@modelcontextprotocol/client` 2.5.0.
For a Streamable HTTP endpoint such as `http://localhost:8000/mcp`, the SDK
probes with `server/discover` and negotiates the protocol revision. A legacy
endpoint can still use `initialize`. The SSE and stdio paths retain their
legacy handshakes. See [protocol coverage](docs/2.0/roadmap.md#phase-01).

Studio follows continuation cursors for tools, prompts, resources and resource
templates. Each list has a local limit of 100 pages and 10,000 entries.
A repeated cursor, connection change or limit violation rejects the list.
An unsupported resource method (-32601 on the initial request) returns an
empty list for that method so its sibling can still load.

### OAuth for local Studio

1. In **Add Server**, choose **Remote HTTP** and **Streamable HTTP**.
2. Use an HTTPS endpoint (HTTP is accepted on loopback for local development).
   Check **Use OAuth with PKCE**. Custom headers cannot be combined with OAuth.
3. If challenged, verify the authorization host before following the link.
   Complete approval in the browser, return to Studio and select **Connect after approval**.
4. **Forget local authorization** disconnects the server and clears local grant
   state. Revoke the application at your provider to remove the provider grant.

The callback uses `http://127.0.0.1:4999/api/oauth/callback` with the configured
backend port. Run the browser and backend on the same machine. Providers need
compatible discovery, public client registration and S256 support. The pending
flow expires after five minutes. Restarting the backend clears OAuth credentials.

### Local data

Imported server settings are saved without connecting. Review the source
file before selecting an imported server. Import previews expire after five
minutes. Studio masks configured arguments, header and environment values
in browser-facing settings. The local `~/.mcp-studio/servers.json` file still
contains the original non-OAuth settings in plaintext. Restrict access to it.
The inspector masks common sensitive fields, but arbitrary tool output can
contain personal or confidential text. Review traces before sharing.

---

## 🔐 Secure AI Chat Proxy

The AI Chat Sandbox never calls LLM providers from the browser. Every request
goes through the local backend (`server/src/chat/chat-proxy.ts`), which attaches
the provider key server-side and streams the answer straight back:

```mermaid
flowchart LR
    B["🖥️ Browser<br/>AI Chat Sandbox"]
    P["🛡️ Express proxy<br/>POST /api/chat/gemini<br/>POST /api/chat/openai"]
    G["Gemini API<br/>generativelanguage.googleapis.com"]
    O["OpenAI-compatible API<br/>api.openai.com or custom baseUrl"]

    B -->|"provider key in the<br/>request body (never a URL)"| P
    P -->|"x-goog-api-key header"| G
    P -->|"Authorization: Bearer<br/>(key optional)"| O
    G -->|"streamed passthrough"| B
    O -->|"streamed passthrough"| B
```

Hardening details:

- **Keys never appear in URLs** — the Gemini key is sent in the
  `x-goog-api-key` header instead of the `?key=` query parameter, so it cannot
  leak into proxies, logs, or browser history.
- **Model identifiers are validated** (`/^[A-Za-z0-9._-]+$/`) before being
  interpolated into the upstream URL, blocking path injection.
- **OpenAI-compatible endpoints are supported** — pass a custom `baseUrl`
  (must be `http(s)`) to target local gateways such as Ollama
  (`http://localhost:11434/v1`), which need no API key.
- **Responses stream through unbuffered**; upstream failures surface as
  `502` with a JSON error instead of hanging the connection.

---

## 🔌 REST API Reference

The backend listens on **`http://localhost:4999`** (in dev the Vite server
proxies `/api` and `/ws` on `:5173`). All errors return non-2xx status with a
JSON `{ "error": string }` body.

### Server registry

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/servers` | List registered servers + current `activeState` |
| `POST` | `/api/servers` | Register a server (`name`, `transport`, plus `command`/`args`/`env` for stdio or `url`/`headers` for SSE) |
| `DELETE` | `/api/servers/:id` | Remove a registered server |
| `POST` | `/api/servers/:id/connect` | Connect and make it the active server |
| `POST` | `/api/servers/:id/reconnect` | Clean-session reconnect: disconnect the current active server, then connect `:id` fresh (crash recovery after `state:crashed`) |
| `POST` | `/api/servers/disconnect` | Disconnect the active server |
| `GET` | `/api/servers/active/state` | Current active-server state (status, server info, counts) |

### Active-server operations

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/servers/active/tools` | `tools/list` from the active server |
| `POST` | `/api/servers/active/tools/call` | `tools/call` — body `{ name, arguments }` |
| `GET` | `/api/servers/active/resources` | `resources/list` |
| `POST` | `/api/servers/active/resources/read` | `resources/read` — body `{ uri }` |
| `GET` | `/api/servers/active/prompts` | `prompts/list` |
| `POST` | `/api/servers/active/prompts/get` | `prompts/get` — body `{ name, arguments }` |
| `POST` | `/api/servers/active/benchmark` | Multi-round handshake/latency benchmark — body `{ iterations }` (default 5) |

### System & import

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/logs?limit=100` | Recent protocol/transport log lines |
| `DELETE` | `/api/logs` | Clear the log buffer |
| `GET` | `/api/import/detect` | Detect Claude Desktop / Cursor MCP configs on this machine |
| `POST` | `/api/import/apply` | Import detected servers — body `{ servers: [...] }` |
| `POST` | `/api/chat/gemini` | Secure Gemini proxy — body `{ apiKey, model?, payload }` |
| `POST` | `/api/chat/openai` | Secure OpenAI-compatible proxy — body `{ apiKey?, baseUrl?, payload }` |

### WebSocket (`/ws`)

The backend broadcasts real-time events to every connected client:

| Event | Fired when |
| --- | --- |
| `state:changed` | The active-server state changes (connect, disconnect, recovery) |
| `state:crashed` | The active stdio process dies unexpectedly |
| `log` | A protocol/transport log line is recorded |
| `notification` | A user-visible toast event occurs |
| `logs:cleared` | The log buffer is cleared |

---

## 🧪 Testing

The monorepo ships three test layers, all wired into CI:

| Layer | Command | Stack |
| --- | --- | --- |
| Backend unit | `pnpm --filter mcp-studio-server test` | `tsx` + `assert` — chat proxy, client manager (incl. crash resilience), mock server |
| Client unit | `pnpm --filter mcp-studio-client test` | Vitest + Testing Library |
| End-to-end | `pnpm --filter mcp-studio-e2e test` | Playwright — real backend + real browser |

Coverage runs the same suites under instrumentation and uploads lcov reports
to Codecov from CI (Node 22 leg):

```bash
pnpm --filter mcp-studio-server test:coverage   # c8
pnpm --filter mcp-studio-client test:coverage   # Vitest V8 coverage
```

The E2E suite starts both servers itself and covers three user journeys:
server management (incl. the Add Server modal), the tools runner (schema form →
`tools/call` → protocol inspector), and test collections (create, add a math
step with an assertion, run green). CI executes it on **chromium**; locally all
three browsers run — see [`e2e/README.md`](e2e/README.md) for browser notes and
the design constraints behind the serial execution.

---

## 🗺️ Roadmap

- [x] Multi-server switcher & connection status indicator
- [x] Dynamic Schema-to-Form generator
- [x] Built-in mock playground server
- [x] Auto-import from Claude Desktop & Cursor
- [x] Live JSON-RPC traffic streaming over WebSocket
- [x] Roundtrip latency benchmark suite
- [x] In-Browser Standalone Web Demo (GitHub Pages ready)
- [x] AI Chat Sandbox (Gemini, Ollama, OpenAI with automated function calling)
- [x] 1-Click Code Snippet Generator (Python, TypeScript, cURL)
- [x] Test Collections & Scenario Runner with assertions & JSON export
- [x] Raycast-style Command Palette (Ctrl+K)
- [x] Windows x64 ZIP with launcher (requires Node.js)
- [x] Secure server-side AI chat proxy (provider keys never in URLs)
- [x] Crash-resilient connections with a dedicated reconnect endpoint
- [x] Coverage reporting (c8 + Vitest) with Codecov badge
- [x] Playwright end-to-end suite in CI
- [ ] Direct LLM sampling sandbox (streaming server-initiated sampling)

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
Feel free to check [issues page](https://github.com/mohsen-niksirat/mcp-studio/issues).

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<div align="center">
  Crafted with ❤️ by <a href="https://github.com/mohsen-niksirat">Mohsen Niksirat</a>
</div>

## Development verification

See [2.0 engineering notes](docs/2.0/roadmap.md). Stop local services on 4999 and 5173 before running Playwright. Each run starts its own backend with a temporary home directory.

For production E2E, run pnpm build first, then set MCP_E2E_PRODUCTION=1 for pnpm --dir e2e test. This uses the compiled Express server on port 14998 without Vite.

## Keyboard navigation

Use Ctrl+K (Cmd+K on macOS) to search workspaces and tools. Arrow keys change
the highlighted command, Enter selects it and Escape returns focus to the
previous control. If a catalog fails to load, use **Retry discovery** to
refresh the lists without reconnecting.

## Protocol Inspector

Select a row to pin its details. Use **Show request** or **Show response**
when an unambiguous counterpart exists. **Follow latest** releases the pin.
Pause holds a snapshot while incoming traffic continues. Counts show the
visible window and gaps between retained backend sequence numbers.

**Review in Tools Runner** loads an available tool and its recorded arguments
without running it. Inspect the values and current server before pressing Run.
The action is unavailable for masked arguments. SDK identifiers are local
correlation IDs, not packet captures.

## AI tool approval and NVIDIA

Open **AI Chat Sandbox → AI Settings → NVIDIA API**. Choose a model available
to your account and enter the API key in the password field. Provider keys
stay in component memory while the chat is mounted. Opening settings on the
new version clears previously persisted key fields on the next settings save.
Chat history remains in local storage. Before switching to an external
provider, clear any history you do not want sent. A turn shares conversation
text and the current tool definitions with the selected provider.

NVIDIA requests use the Studio backend and
`https://integrate.api.nvidia.com/v1`. Each tool approval covers one call
and permits sharing its result with the provider. Review the arguments and
server name. Decline stops the batch. A turn accepts at most four tool calls
in one batch. With tools enabled the OpenAI-compatible adapter requests a
single non-streaming plan to retain original call IDs. **Stop response**
cancels browser requests. It cannot undo already executed actions.

## Collection checks

Test Suites accepts version 1 fixtures shaped like `{"version":1,"suites":[]}`
and legacy arrays. Export collections to save definitions without last-run data.
Import replaces the current suite list. Save a backup before importing.
To check a typed value, enter a JSON Pointer such as `/content/0/type`
and a JSON value such as `"text"`. A numeric 56 differs from the string
`"56"`. All configured checks must pass. Tool failures fail the step.
Export report downloads step status, timing and diagnostics without raw output.
Review diagnostics and arguments for private values before sharing.

## Performance Lab

Benchmark measures end-to-end tools/list discovery on one connection. Set
warmup (0–10), measured rounds (1–100 via API) and concurrency (1–8, capped
at the number of rounds). Warmup runs serially and is excluded from elapsed
time and percentiles. P50, P95 and P99 use nearest rank on successful samples.
An entirely failed run has null latency statistics. Mock timings measure
in-process work only. The standalone browser demo keeps its basic benchmark.

## CLI and SDK

After `pnpm build`, run the checked-in calculator suite from the repository root.

```sh
node bin/mcp-studio.js run examples/calculator.json --demo
```

Use `--studio http://127.0.0.1:4999 --server ID` instead of `--demo` to
run a trusted version 1 file against an explicitly selected active server.
Find its ID in GET /api/servers. Review all actions before execution. CLI
runs are sequential and do not ask for per-step approval. Exit 0 means pass,
1 means a failed step, and 2 means a configuration or input error.
The local SDK uses the same evaluator as Test Suites.

```js
import { runCollection, studioClient } from './server/dist/sdk.js';
import { readFile } from 'node:fs/promises';
const suite = JSON.parse(await readFile('examples/calculator.json', 'utf8'));
const invoke = studioClient('http://127.0.0.1:4999', 'demo-mock-server');
console.log(await runCollection(suite, invoke));
```

## Registry and MCP Apps

From Add Server, choose Registry. Search terms go to the official public MCP
Registry. Review the publisher, endpoint and transport before saving.
Only static HTTPS remotes are offered. No package is installed by search.

In Resources, select a listed ui:// HTML resource with MIME type
`text/html;profile=mcp-app`. Inspect the source before choosing **Run isolated
preview**. The preview supports the 2026-01-26 initialization handshake
and inline scripts. It does not grant tool calls, external requests through
the host, conversation access or automatic result delivery. Use only trusted
resources. Closing the preview removes the frame.

## Windows release

See the [2.1 installation, verification and rollback guide](docs/2.0/release.md). For a local package, run `pnpm install --frozen-lockfile`, `pnpm build` and `pwsh -File scripts/package-windows.ps1` with the Windows x64 Go toolchain specified in desktop/go.mod. The script verifies an extracted copy before writing the ZIP and SHA-256 file to dist.

### Workspace in 2.1

Connect the demo server, open AI Chat Sandbox and select **Run a calculation**. Edit the draft and press Enter to send it. Review the proposed arguments before allowing execution. The simulator offers examples only for supported tools. For other servers, choose a compatible model under AI Settings. See the [interface notes](docs/2.0/workspace.md).
