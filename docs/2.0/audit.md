# Compatibility and product audit at b7c8a27

## Protocol inventory

| Path | Evidence in server/src/mcp/client-manager.ts | Next compatibility test |
| --- | --- | --- |
| Mock | In-process methods bypass the wire | Keep as a UI control, never count as protocol conformance |
| stdio | connectStdio sends initialize with 2024-11-05 | Capture negotiated version and reject unsupported revisions |
| SSE | SSEClientTransport via SDK 1.32.1 | Preserve legacy sessions and verify disconnect during paging |
| Streamable HTTP | StreamableHTTPClientTransport via the same SDK | Distinguish session negotiation from stateless operation |
| Remote display | connect path assigns a local version constant | Show evidence from the wire or mark unknown |
| Lists | Tools and prompts read one page. Resources and templates convert all errors to empty arrays | Follow cursors and distinguish unsupported methods from interrupted discovery |

The [binding overview](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)
changes message direction assumptions. Keep the legacy initialize path separate.
The [pagination rules](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/pagination)
permit an empty string as a continuation. Treat cursors as opaque and stop on
null or absence. Bound work locally and report truncation as an error.
A revision constant alone cannot establish protocol support.

## Product decisions

| Workflow | Reference behavior | Studio acceptance scenario |
| --- | --- | --- |
| Reproduce a failure | [Inspector](https://github.com/modelcontextprotocol/inspector) separates deterministic checks and CLI inputs | Export a sanitized failed call and reproduce it in CI without UI state |
| Organize a request | [Postman](https://learning.postman.com/docs/use/send-requests/protocols/mcp-requests/overview/) supports collection membership | Save tool, arguments and assertion together, then reconnect using an independently chosen profile |
| Diagnose incomplete discovery | [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) expose structured definitions | Preserve schema and distinguish a genuinely empty list from a failed fetch |

These are documentation comparisons, not hands-on competitor benchmarks.
For keyboard testing, record focus after dialog close, the first announced
error and whether a failed run can be inspected without re-executing it.

## Data boundaries

The browser sends commands to Express and receives live events. The backend
owns the active connection and the persistent server store. All windows share
that selection. Before adding OAuth, separate the target identity from
the display name and bind a run to a single connection generation.
The [authorization requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
make token confidentiality a storage and transport requirement. Test the
UI event stream, exports and persistence with artificial markers. Keep raw
credentials out of fixture files and retained traces. For a local stdio
launch show the resolved program and request consent before execution.

The test profile uses an independent temporary home. A failed run can leave
temporary test data on disk. Existing user profiles are never cleaned by the
test harness. The earlier baseline run predates isolation and may have left
fake server entries in the default profile.
