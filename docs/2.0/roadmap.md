# Studio 2.0 engineering record

2026-12-14 | Phase 00 complete | main b7c8a27, 1.5.3, clean at baseline.
Client and server type checks passed. Production build passed. Production Playwright passed 12/12. See [audit](audit.md).

## Research and decisions

The [MCP release](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
and [specification](https://modelcontextprotocol.io/specification/2026-07-28)
introduce a stateless core, multi-round-trip requests and extensions.
Use separate profiles for current calls and legacy sessions. Capture revision
and request context on each operation. Never retry a mutating call implicitly
during fallback. Test profiles against independent servers before claiming support.

[Inspector](https://github.com/modelcontextprotocol/inspector) targets deterministic
testing. [Postman](https://learning.postman.com/docs/use/send-requests/protocols/mcp-requests/overview/)
saves requests in collections. Measure the steps from a failed interactive call
to a reproducible CLI assertion. Require identical error paths and normalized
results in both surfaces. Include a keyboard-only run and focus recovery.

Keep React and Express. Extract transport adapters behind a shared operation
interface in server/src/mcp/client-manager.ts. listTools currently returns
one response for both SDK and raw stdio calls, ignoring nextCursor. Aggregate
pages with cycle and size limits, cancel on target change and reject partial
results. Test empty intermediate pages and repeated cursors.

e2e/playwright.config.ts serializes tests because the active server is global.
Keep one worker until a two-client test proves switching targets cannot redirect
a pending operation or mix results. Keep observed frames distinct from UI events.

Follow [HTTP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).
Bind grants to resources, keep credentials server-side and sanitize events before
storage or UI delivery. Use synthetic sentinels in export tests. Importing config
must not grant execution consent.

## Ordered release gates

| Phase | Required evidence |
| --- | --- |
| 00 | Baseline results, architecture inventory and compatibility matrix |
| 01 | Legacy and current protocol tests including paging, cancellation and disconnect |
| 02 | OAuth PKCE, denial, expiry, revocation and sanitized traces |
| 03 | Accessible connect, inspect and save flow with visible focus |
| 04 | Concurrent request correlation, dropped-event indication and explicit replay consent |
| 05 | Real provider round trip with per-call approval and bounded tool loop |
| 06 | Versioned fixtures and reproducible assertion reports |
| 07 | Warmup, sample counts, latency percentiles and errors under bounded concurrency |
| 08 | Same collection via SDK, CLI and CI with meaningful exit codes |
| 09 | Registry preview before installation and isolated Apps with explicit permissions |
| 10 | Clean install, upgrade, rollback, desktop launch and artifact checksums |

Per phase run pnpm test, pnpm -r typecheck, pnpm build and pnpm --dir e2e test.
Root tests omit Playwright. Local coverage includes Chromium, Firefox and WebKit.
Review changes and regressions, update documentation, commit and push only on green.

Baseline build passed. Server crash recovery timed out at 20 seconds under concurrent load and passed alone. Client passed 15/15. Playwright passed 11/12. Chromium found three matching entries. ServerStore defaults to the real home directory. Use a unique backend home for each run and refuse existing services.

## Follow-up verification

After isolating the server home the duplicate selector failure disappeared.
A WebKit trace showed the preceding fake stdio server still connecting.
Added an explicit disconnect before selecting the demo. Bound the chat test
listener to its caller's IPv4 loopback address. The full pnpm test chain,
both type checks and the production build passed. The cause of the earlier
transient chat fetch failure remains unconfirmed.

Development E2E results after the reset were 11/12 then 7/12. Firefox showed
a network error while invoking the collection step. Other failures included
timeouts and a non-OK disconnect response. With MCP_E2E_PRODUCTION=1 the
compiled stack passed 11/12, with Firefox collections still failing.
Do not promote this baseline until the full suite is green.
Node emitted DEP0190 during stdio testing. Review process launch semantics
before release. No security sign-off has been performed.

## Phase 00 outcome

The retained Firefox trace spent about 53 seconds in setup and navigation
and stopped during argument entry. Allow 180 seconds total on Windows Firefox.
No assertion timeout changed. Production Playwright passed 12/12 in 4.8 minutes
with one worker and no retries. The earlier development-stack network errors
remain unconfirmed. The installed SDK 1.32.1 declares 2025-11-25 as its latest
revision. Phase 01 must verify negotiation separately from pagination.

## Phase 01

Adopt the [v2 TypeScript client](https://github.com/modelcontextprotocol/typescript-sdk)
for remote sessions. Enable automatic negotiation on Streamable HTTP and
keep SSE legacy. The raw stdio transport retains the existing process lifecycle,
crash recovery, timeouts and legacy initialization. The SDK reports the
negotiated remote revision. Local HTTP integration tests exercise 2026-07-28
discovery and 2025-06-18 fallback with separate server responses. They check
the revision header on each page and disconnect while a tool call is pending.

Apply the [pagination contract](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/pagination)
to all four discovery methods. Budget 100 pages and 10,000 entries per list
to bound memory and work. Reject cycles and stale transport handles. Test
with a subprocess that emits an empty middle page and opaque cursors.
Preserve JSON-RPC error codes to distinguish unsupported resource methods
from transport failures.

Scope limits include modern stdio negotiation, multi-round-trip interactions,
and generated client examples. The current tests exercise HTTP via loopback,
not independent certification or public services. A disconnect rejects
outstanding work locally and cannot guarantee remote side effects stopped.

Verification on 2026-12-14 passed the server chain including pagination,
15 client tests, both type checks, production build and all 12 Playwright
cases in 2.9 minutes. Production E2E ran serially without retries. The stdio
DEP0190 warning remains open. No new credentials or external test targets
were added. The HTTP tests use loopback only.

## Phase 02

The SDK handles discovery, registration, PKCE and exchange. BrowserGrant
owns per-registration ephemeral state, checks redirect and callback state,
and allows one exchange within five minutes. Callback errors return generic text.
The UI requires an explicit sign-in link and reconnect after approval.
Cancellation and removal clear local data. Provider-side revocation remains
a separate action. A local HTTP test provider recomputes the S256 challenge,
serves a protected MCP endpoint, and checks fresh approval after local removal.
No public account or external issuer has been tested.

Import preview records are bounded to 2,000 entries and resolved by ID on
the server to avoid sending original headers, arguments or environment values
to the browser. A stale preview requires another scan. Restricted file modes
apply to new writes where supported. The existing JSON configuration file
is still plaintext. Field-based masking cannot classify arbitrary free text.
Keep Studio on a trusted local machine. Multi-user isolation and an OS-backed
credential store are outside the current implementation.

Verification passed on 2026-12-14. Server tests include the loopback OAuth
exchange and privacy checks. Client tests passed 15/15. Both type checks
and the production build passed. Production E2E passed 15/15 in six minutes,
including the new remote selection and OAuth controls in three browsers.

## Phase 03

Adopt native modal containment, focus restoration, accessible command selection
and semantic theme tokens in the workspace. Use a request generation to ignore
late discovery results. Failed catalogs are named without showing raw server
errors. Successful siblings remain usable. No new runtime dependency.
Server tests, 15 client tests, both type checks and the production build passed.
All 21 production browser tests passed in 5.1 minutes. Coverage includes
keyboard dialogs and discovery recovery in each browser. Full keyboard-only
collection authoring and assistive technology review remain unverified.

## Phase 04

Studio assigns increasing sequence numbers at log ingestion. Gaps count
missing entries between retained frames, not confirmed network packet loss.
The inspector distinguishes synthetic SDK and mock IDs from stdio IDs and
refuses ambiguous pairs. Filter by active server before presenting traffic.
Older untagged frames remain visible but cannot populate an execution draft.
Review uses the existing Tools Runner confirmation step. No background replay.

The initial browser run passed 20/21. Firefox reported a timeout reading
the server list. Await JSON inside the retry block and give each probe ten
seconds. A regression test covers a response interrupted after headers.
The server chain passed. After the client fix 18 client tests, both type
checks, production build and 21/21 E2E tests passed (4.9 minutes).

## Phase 05 — pending external verification

Added an NVIDIA preset for the endpoint provided by the user. The public
model list was available. A single unauthenticated arithmetic request returned
HTTP 401. No real credential was supplied. Local tests use controlled provider
responses and a browser flow against the built-in calculator. These do not
establish that the selected account/model supports tool calls.

Chat approval is per invocation, with a four-call ceiling. The backend checks
the expected server ID before dispatch. A provider response requesting more
calls than allowed fails before execution. Stop aborts browser requests and
prevents subsequent dispatch. Remote cancellation after execution has started
is not guaranteed. Changing provider clears the key, but history is shared
within the chat workspace. Provider-specific history isolation remains open.

Local verification passed the server suite, 22 client tests, both type
checks, production build and all 24 browser tests in 2.6 minutes. The new
browser case reviews a calculator call and checks NVIDIA preset selection.
Authenticated provider verification remains pending.

## Phase 05 live evidence and Phase 06

The user supplied a live NVIDIA response and a calculator approval screen.
The local demo backend recorded a matched request and response (mock-1)
for 7 times 8 with result 56. Final provider synthesis was not visible.
No key or screenshot is stored in this repository.

Phase 06 adds typed scalar comparison, escaped paths and multi-block text
matching. A successful transport carrying isError now fails evaluation.
Fixtures exclude volatile results. Reports omit the raw output field but can
include diagnostic values. Production Playwright runs on 14998 to avoid
conflicts with a developer session on 4999.
Server suite, 25 client tests, both type checks, production build and 24 browser tests passed. The browser suite took 4.3 minutes.

## Phase 07

Measure full catalog operations using a monotonic clock. At most one
benchmark runs per manager. Workers stop scheduling when the connection
object changes. Include failed samples in the success rate only. The
nearest-rank estimate is discrete, so small runs often have identical P95
and P99. Baselines are not comparable across different server catalogs.
Server suite, 25 client tests, type checks, production build and all 27 browser tests passed in the phase verification. Browser time was 5.7 minutes.

## Phase 08

The CLI validates the complete collection before dispatch. The local SDK
accepts an injected invocation function or an active loopback Studio target.
The UI and SDK share server/src/evaluate.ts. Verified exit codes 0, 1 and 2,
server tests, 25 client tests, both type checks, build and 27 E2E tests.
The GitHub CI step uses the bundled calculator. Remote CI is tracked separately.

## Phase 09

Verified a live query against the public registry v0.1 servers endpoint.
Preview up to 20 entries. Registration and connection still require explicit
selection. Browser tests use controlled responses for reproducibility.
The [Apps protocol](https://apps.extensions.modelcontextprotocol.io/api/variables/app.LATEST_PROTOCOL_VERSION.html)
is versioned independently. The resource preview supports initialization
only, with an opaque frame origin and no privileged bridge operations.
External assets, tool-only UI resources absent from the resource catalog,
automatic tool-result delivery and vendor-specific extensions are out of scope.
Server tests, 25 client tests, both type checks, production build and 33 browser tests passed. Browser time was 6.6 minutes.

## Phase 10 | Windows distribution

Version 2.0.0 packages the web client, Node bundles, CLI, example, guide and
Go launcher together. Node remains a runtime prerequisite. Local verification
used Windows x64, Node 24.22.3 and Go 1.27.2. Server tests, 25 client tests,
both type checks, go vet, production build and all 33 Playwright tests passed
(Chromium, Firefox and WebKit, 7 minutes). The extracted launcher served HTML
and JSON on an isolated port from a different working directory. The packaged
calculator collection passed. CI rebuilds the ZIP and checksum for each tag.
The checksum verifies file integrity. There is no code signing certificate.
See [release notes](release.md) for upgrade and rollback instructions.
