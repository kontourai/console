# Kontour Console

[![npm version](https://img.shields.io/npm/v/%40kontourai%2Fconsole)](https://www.npmjs.com/package/@kontourai/console)
[![CI](https://github.com/kontourai/console/actions/workflows/ci.yml/badge.svg)](https://github.com/kontourai/console/actions/workflows/ci.yml)
[![Docs](https://img.shields.io/badge/docs-kontourai.github.io-blue)](https://kontourai.github.io/console/)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

**Find blocked work, inspect reported status and evidence, and see what needs to happen next.**

[Documentation](https://kontourai.github.io/console/) · [kontourai.io/console](https://kontourai.io/console/)

Console brings producer-reported work into one view and correlates related records, evidence, and next actions. It displays what products report; each producing product remains the authority for its own status and decisions. See [Product Boundaries](docs/product-boundaries.md) for the contracts and limits.

The products remain usable without Console:

- [Surface](https://kontourai.io/surface) owns claim trust state.
- [Flow](https://kontourai.io/flow) owns process transparency and gate control.
- [Survey](https://kontourai.io/survey) owns fact-review records.
- [Veritas](https://kontourai.io/veritas) owns repo/change governance.
- [Flow Agents](https://kontourai.io/flow-agents) owns agent-facing runtime distribution.

This repo ships local-first Console foundation code alongside the product context and architecture decisions. It includes fixture inspection, local file sinks, deterministic replay, and a loopback-only development server. The same server source also implements an opt-in hosted runtime mode (`CONSOLE_RUNTIME_MODE=hosted`: multi-tenant auth, OIDC login, MCP, and economics) — see [Hosted Console Deployment](docs/deployment/hosted-console.md) for how a deployment overlay composes it. This repository does not itself operate a hosted deployment; Kontour's own hosted instance at `console.kontourai.io` runs from a private deployment overlay (`console-deploy`), not from this repo.

![Console local operating plane showing a replayed process flow with passed and waiting gates, claims, and an active process](docs/assets/console-operating-plane.png)

## Which release needs attention first?

With Node 22 or newer, try this checkout in one terminal. No account or running hub is needed.

```sh
npm ci && npm run build
node console-server/dist/bin/kontour.js review --demo
```

Open the printed local link. **Checkout** has a failed receipt check. Choose **Missing or stale** to see why **Delivery tracker** still needs a phone recording. The five check results are fictional. Console validates, groups and prioritizes them locally. It runs no checkout or phone tests. Stop with Ctrl+C.

The demo flag is new in this checkout. For your own checks, [supply a snapshot](#review-a-local-project-snapshot). To compare how two bridges handle the same retry, [run the recovery experiment](docs/examples/golden-demo.md#check-the-fix-against-the-published-bridge).

## Install / npx

Requires Node.js 22 or newer.

Start the local hub and UI without a global install (the first run downloads the package):

```sh
npx --yes --package @kontourai/console kontour serve   # hub and UI on 127.0.0.1:3737
```

The suite router [`@kontourai/cli`](https://github.com/kontourai/cli), a separate repository, is meant to run this as `kontour console serve`. That route fails with the currently published packages ([kontourai/cli#6](https://github.com/kontourai/cli/issues/6)), so use the command above until it is fixed. The [Kontour CLI Router specification](https://github.com/kontourai/cli/blob/main/docs/kontour-cli-router.md) describes how the router discovers products.

Run the inspector against any directory without a global install:

```sh
npx --yes --package @kontourai/console console-inspect
```

Or install globally and run directly:

```sh
npm install -g @kontourai/console
console-inspect            # inspect the current directory
kontour serve              # start the local hub on 127.0.0.1:3737
kontour-flow-bridge --help # bridge local Flow runs into the hub
kontour-process-bridge --help # bridge flow-agents workflow-process projections into the hub
```

`@kontourai/cli` and `@kontourai/console` both provide a `kontour` executable, so installing one globally after the other fails with `EEXIST`.

The `@kontourai/console` package's `kontour serve` entry point is deprecated in favor of `@kontourai/cli` and `kontour console serve`, but it is the working path until the router issue above is fixed. It will not be removed before Console 3.0; it remains a direct Console bin and does not proxy through the router.

`console-inspect` reads `.kontourai/console/events/**/*.jsonl` and `.kontourai/console/projections/**/*.json` in the current directory, validates the records, and prints event counts plus current claim, process, gate, review, action, and link summaries. It exits 0 on success and 1 if validation errors are found. No network access; no mutations.

## Published packages

- `@kontourai/console` — the installable/npx entry point; ships the local hub (event ingestion, projections, telemetry, SSE) and the bundled React UI, plus compiled `kontour`, `console-inspect`, `kontour-flow-bridge`, `kontour-process-bridge`, and `kontour-trust-bridge` bins.
- `@kontourai/console-core` — shared record and process-flow shapes.
- `@kontourai/console-server` — the standalone server package for programmatic consumers.
- `@kontourai/console-ui` — React view components and the `@kontourai/console-ui/board.css` stylesheet for host applications.
- `@kontourai/telemetry` — the canonical telemetry contract: event/pricing shapes, versioned pricing registry, and OpenTelemetry GenAI mapping, consumed by `@kontourai/console`.
- [`@kontourai/cli`](https://github.com/kontourai/cli) — the offline-first suite router (`kontour` bin) for Flow, Flow Agents, and Console product delegation. Published from its own repository; its only dependency is this repo's `@kontourai/console-core`.

The React application is built into the `@kontourai/console` package at `console-ui/dist` and served by `kontour serve` at the hub origin. The separate `@kontourai/console-ui` package exports the component library and board stylesheet; it does not contain that application bundle.

## Bridge a real Flow run

`kontour-flow-bridge` derives Console events from local [Flow](https://kontourai.io/flow) run files and delivers them to a hub — read-only over Flow's files, deterministic event ids, idempotent re-runs:

```sh
npx --package @kontourai/console kontour serve          # hub on 127.0.0.1:3737
npx --package @kontourai/console kontour-flow-bridge \
  --flow-root .kontourai/flow --watch                         # follow live runs
```

Point the Console UI at the hub and the operating plane follows your actual gated work — current step, advances, route-backs — with no demo scripting.

## Bridge a flow-agents workflow-process projection

`kontour-process-bridge` reads flow-agents' local workflow-process projection envelopes (`.kontourai/console/projections/<producer>/*.json`, written by the `flow-agents-console-process-projection` CLI, flow-agents#778) and delivers them to a hub as Console process events — read-only over the envelope files, content-addressed event ids, idempotent re-runs. A session sitting in `blocked`/`needs_input`/`review_pending` renders on the board with its `blockedReason`, the same way any other Console process does:

```sh
npx --package @kontourai/console kontour serve             # hub on 127.0.0.1:3737
npx --package @kontourai/console kontour-process-bridge \
  --watch                                                        # follow live workflow-process projections
```

## Bridge a flow-agents workflow-trust projection

`kontour-trust-bridge` reads flow-agents' local workflow-trust projection envelopes (`.kontourai/console/projections/<producer>/*.json`, written by the `flow-agents-console-trust-projection` CLI, flow-agents#891) and delivers them to a hub as Console gate/process/claim/evidence events — read-only over the envelope files, content-addressed event ids, idempotent re-runs. Surface's own `buildTrustReport` output is relayed verbatim (never recomputed): claim status/freshness, evidence, and gate-scoped evidence associations render on the board without Console ever asserting a trust verdict of its own. The `@kontourai/console@2.9.0` package includes this bin; releases through 2.8.0 do not ([#268](https://github.com/kontourai/console/issues/268)):

```sh
npx --package @kontourai/console kontour serve           # hub on 127.0.0.1:3737
npx --package @kontourai/console kontour-trust-bridge \
  --watch                                                      # follow live workflow-trust projections
```

## Review a local project snapshot

Use the read-only viewer when a producer can share check states and next steps without sharing its underlying records. Build the checkout once with `npm ci && npm run build`. Try the [synthetic snapshot](docs/examples/initiative-review.json).

```sh
node console-server/dist/bin/kontour.js review < docs/examples/initiative-review.json
```

Open the printed loopback URL. Expand any project to see each reported check. Rehearsals stay separate from monitored totals. A dated result remains historical after the refresh deadline. Stop with Ctrl+C and pipe a new snapshot to refresh.

The viewer counts checks once and excludes rehearsals. Use **Failed or invalid** to investigate a reported problem and **Missing or stale** to request fresh evidence. A project can appear in both filters. The focused project keeps all its checks visible for context. Console Core exposes the same breakdown through `summarizeInitiativeReview` after parsing.

Use only reviewed input on a trusted machine. Other local users can read the snapshot while the viewer is running. The viewer accepts at most 256 KiB, uses an available port on 127.0.0.1 and serves the bundled UI with one in-memory snapshot. It ignores stored hub connections and hosted configuration. It has no record, telemetry, ingestion or mutation routes. See the [snapshot fields](docs/specs/projection-schema.md#local-initiative-review) and [single-project component](console-ui/README.md#show-one-project).

## See it locally

Start the hub and the UI, then replay the bundled cross-product example streams into it.

When using `npx --package @kontourai/console kontour serve`, the UI is served automatically at `http://127.0.0.1:3737/` — no separate terminal needed. For development inside this repo, use `npm run dev:local` to run the Vite dev server and hub together:

```sh
# terminal 1: loopback hub + UI together (dev mode with HMR)
npm run dev:local

# terminal 2: replay the example streams into the hub
for f in docs/examples/event-streams/*.jsonl; do
  while IFS= read -r line; do
    [ -n "$line" ] && curl -s -X POST -H "content-type: application/json" \
      --data "$line" http://127.0.0.1:3737/records >/dev/null
  done < "$f"
done
```

Open the UI, hit Reconnect, and the operating plane renders the replayed state: a Flow run waiting on a required-fields coverage gate, Surface claim freshness, and a Survey field review — the suite story in one screen.

## Package Layout

The Console prototype is split into four TypeScript workspaces with clear ownership:

- `console-core` owns shared TypeScript record and process-flow shapes used across packages.
- `telemetry` owns the `@kontourai/telemetry` event/pricing contract and OpenTelemetry GenAI mapping.
- `console-server` owns local file sinks, fixture/local inspection, current-state projection, and the loopback SSE hub (plus the optional hosted runtime mode).
- `console-ui` owns the React/Vite UI that renders hub state and live events.

The offline-first `@kontourai/cli` suite router (`kontour` bin, product delegation, descriptors) previously lived here as a `cli` workspace; it now lives in its own [`kontourai/cli`](https://github.com/kontourai/cli) repository.

Root commands delegate into those workspaces so a fresh checkout can still use `npm test`, `npm run typecheck`, `npm run inspect:fixtures`, and `npm run serve` from this directory.

## Contributor Hook Tooling

This repo includes optional local contributor tooling for Git hooks. To opt in, run:

```sh
npm run setup:repo-hooks
```

That command sets only this repository's local `core.hooksPath` to `.githooks`. It does not change global or system Git config. The tracked `.githooks/pre-push` hook runs the bounded existing Console lane:

```sh
npm test
```

Validate the hook wiring and drift checks with:

```sh
npm run validate:repo-hooks
```

For local/private boundary checks, set `CONSOLE_BOUNDARY_DENYLIST` to a comma- or newline-separated list before running validation.

Hook setup is not required for a fresh checkout to run package verification; `npm test` remains the direct verification command. These hooks are local contributor tooling, not Console event, projection, or control-plane semantics. The hook docs use generic suite products and producers language because product boundaries remain owned by suite primitives. When a push must intentionally skip local hooks, use Git's standard `--no-verify` mechanism.

## Local Fixture Inspection

Run the read-only fixture inspector from the repo root:

```sh
npm run inspect:fixtures
```

The command reads checked-in files under `docs/examples/event-streams/` and `docs/examples/projections/`, validates the local v0 envelopes, and prints event counts plus current claim, process, gate, review, action, and link summaries. Actions are shown as inert descriptors only; the inspector does not execute product commands, follow URLs, or mutate product-owned state.

## Local Console Producer Emission

A Console producer is the Kontour product or product runtime that emits control-plane records for Console. Surface, Flow, Survey, Veritas, and Flow Agents are the primary Console producers. Vertical products usually contribute through those primitives as extension metadata and refs, rather than depending on `.kontourai/console` or Console directly. This is separate from any product-native "producer" concept inside those products, such as a crawler, verifier, importer, workflow runner, or agent.

Products can write local control-plane records without dependencies or hosted infrastructure. `LocalFileSink` writes under the configured Console runtime root, defaulting to `.kontourai/console`, with events below `events/` and current projection snapshots below `projections/`.

The published `@kontourai/console` package ships compiled CommonJS under `console-server/dist` and resolves it through the package's `main`/`exports` field, so `require('@kontourai/console')` needs no subpath. Programmatic examples below use `require('@kontourai/console')` directly against the compiled output. When working inside this repo, `node --import tsx` also works.

```ts
const {
  KontourEmitter,
  LocalFileSink,
  CompositeSink,
  InMemorySink
} = require("@kontourai/console");

const memory = new InMemorySink();
const emitter = new KontourEmitter({
  sink: new CompositeSink([
    new LocalFileSink({ root: ".kontourai/console" }),
    memory
  ])
});

const result = await emitter.emitEvent({
  schema: "kontour.console.event",
  version: "0.1",
  id: "event-provider-directory-updated",
  type: "claim.updated",
  occurredAt: "2026-06-01T16:00:00Z",
  producer: { product: "surface", id: "surface-console-producer" },
  scope: { product: "surface", kind: "tenant", id: "acme" },
  subject: { product: "surface", kind: "claim", id: "claim-provider-directory-current" },
  payload: {}
});

console.log(result.children.map((child) => ({
  sinkId: child.sinkId,
  outcome: child.outcome,
  recordId: child.recordId
})));
```

After a producer writes local records, inspect the generated `.kontourai/console` tree without copying files into `docs/examples`:

```sh
node --import tsx console-server/bin/console-inspect.ts local
```

The same local read path is exported for programmatic consumers:

```ts
const { inspectLocalKontour } = require("@kontourai/console");

const report = inspectLocalKontour({ rootDir: process.cwd() });
console.log(report.eventStreams.length, report.projections.length);
```

`inspectLocalKontour` recursively reads `.kontourai/console/events/**/*.jsonl` and `.kontourai/console/projections/**/*.json`, labels records as `local`, and treats action descriptors as read-only data. `npm run inspect:fixtures` remains fixture-only for checked-in examples under `docs/examples`.

Older `.kontour` state is not read automatically. Follow the [runtime root migration](docs/migrations/console-runtime-root.md) before upgrading an existing local store.

`CompositeSink` returns one child result per sink, so a local `accepted` result can remain visible even when another sink fails. A future hosted API sink can be added as another child sink role in this fanout model, but this package does not implement an API, network transport, background retries, or remote ingestion.

## Local Hub Server

Run the local development hub from the repo root:

```sh
npm run serve
```

The `kontour serve` command binds to `127.0.0.1:3737` by default and serves the operating-plane UI at the hub URL as well as the API endpoints. This is the core subset for local fixture/event work:

- `GET /` — Console UI (React SPA; index.html fallback for all unknown non-API paths)
- `POST /records`
- `GET /state`
- `GET /inspect`
- `GET /stream`
- `GET /events`

The hub also exposes auth/session, telemetry, economics, MCP, and health/version routes (hosted-mode and operational endpoints). See `GET /openapi.json` for the live, generated route/schema reference, or `KNOWN_ROUTES` in `console-server/src/console-foundation/console-hub-server.ts` for the full source-of-truth route list.

Open `http://127.0.0.1:3737/` in a browser after starting the hub to use the operating plane. The UI is bundled in the published package and served directly by the hub — no separate UI server process required.

To serve the hub API only, without the UI (API-only deployments or CI):

```sh
kontour serve --no-ui
# or
CONSOLE_SERVE_UI=0 kontour serve
```

`GET /stream` is the canonical server-sent event stream. It sends an initial `ready` event, an initial `state` event, and a `record.accepted` event after an accepted `POST /records`. `GET /events` returns local event stream JSON by default and remains an SSE compatibility path for `Accept: text/event-stream` clients. Browser-origin access is limited to loopback origins unless explicitly configured. Non-loopback local requests require the configured console token (`telemetryToken`, `CONSOLE_AUTH_TOKEN`, or `CONSOLE_TELEMETRY_TOKEN`) through `Authorization: Bearer ...` or `x-console-api-token`. The local hub persists through `.kontourai/console` files and does not add a remote execution channel, product API fetcher, or action executor.

### Surface Claim Status/Freshness Producer Helper

`surfaceClaimStateToProjection()` and `surfaceFreshnessTransitionToEvent()` are the first Surface Console producer pattern in this package. They are dependency-free helper/example functions for mapping caller-owned Surface claim state into local Console records; they are not live Surface integration.

```ts
const {
  KontourEmitter,
  LocalFileSink,
  surfaceClaimStateToProjection,
  surfaceFreshnessTransitionToEvent
} = require("@kontourai/console");

const emitter = new KontourEmitter({
  sink: new LocalFileSink({ root: ".kontourai/console" })
});

await emitter.emitProjection(surfaceClaimStateToProjection({
  claimId: "claim-provider-directory-current",
  status: "verified",
  freshness: { status: "fresh", asOf: "2026-06-01T16:05:00Z" },
  validFrom: "2026-06-01T16:00:00Z",
  validUntil: "2026-06-30T16:00:00Z",
  lastUpdatedAt: "2026-06-01T16:05:00Z",
  generatedAt: "2026-06-01T16:06:00Z",
  evidenceRefs: [{ product: "surface", kind: "evidence", id: "evidence-directory-crawl" }],
  actionRefs: [{ product: "surface", kind: "action", id: "action-refresh-directory" }]
}));

await emitter.emitEvent(surfaceFreshnessTransitionToEvent({
  claimId: "claim-provider-directory-current",
  occurredAt: "2026-06-01T16:10:00Z",
  before: { status: "stale" },
  after: { status: "fresh" }
}));
```

Optional action descriptors supplied to the helper are persisted as inert projection data only. The helper does not fetch Surface data, start Flow, execute commands, dereference URLs, or mutate product state.

### Other producer helpers

The same `emitProjection` + `emitEvent` pattern applies to the Flow and Survey helpers. Import the relevant pair for your product:

- `flowProcessStateToProjection` / `flowGateTransitionToEvent` — map caller-owned Flow process and gate state into Console records.
- `inspectLocalKontour` / `getFlowProcessStatus` — read back the local `.kontourai/console` tree and query process projections.

All helpers are dependency-free and treat action descriptors as inert, read-only metadata — no product commands are executed.

## Telemetry Storage

Console server telemetry uses a named storage adapter. The default is
`local-jsonl`, which preserves local behavior and writes accepted records to
`.kontourai/console/telemetry/records.jsonl`.

Adapter selection can be configured through `ConsoleHubServerOptions`:

```ts
createConsoleHubServer({
  telemetryStorageAdapter: "sqlite",
  telemetryDatabaseUrl: ".kontourai/console/telemetry/console.sqlite"
});
```

The same selection is available through explicit environment variables:

- `CONSOLE_TELEMETRY_STORAGE=local-jsonl|sqlite|postgres|sql`
- `CONSOLE_TELEMETRY_DATABASE_URL=...`
- `CONSOLE_DATABASE_URL=...`

Use `sqlite` for local SQL-backed testing without adding a package; it writes to
`CONSOLE_DATABASE_URL` / `CONSOLE_TELEMETRY_DATABASE_URL`, or defaults to
`.kontourai/console/telemetry/console.sqlite`. Relative SQLite paths resolve under the
repo root; absolute paths and `file:` URLs are trusted local operator
configuration. Use `postgres` for hosted deployments such as Supabase. Console
does not fall back to local JSONL when a SQL adapter is selected; writes fail
safely if the selected adapter cannot be opened.

## Docs

[**kontourai.github.io/console**](https://kontourai.github.io/console/) — the published docs site, generated from [docs/index.md](docs/index.md). Start there for the full index; a few entry points:

- [Product Boundaries](docs/product-boundaries.md)
- [Event And Projection Schema](docs/specs/projection-schema.md)
- [Emitter, Sink, And Plane Contract](docs/specs/emitter-sink-plane-contract.md)
- [Telemetry Descriptor](docs/specs/telemetry-descriptor.md)
- [Example event streams](docs/examples/event-streams/)
- [Architecture decisions](docs/adr/) — ADR 0001 (suite management plane) through ADR 0006 (multi-tenant auth & MCP authorization).
- [Deployment docs](docs/deployment/) — hosted Console, multi-tenant, local full-stack, npm package releases.
- [Runtime root migration](docs/migrations/console-runtime-root.md)
- [Flow Agents integration](docs/integrations/flow-agents-console.md)

## License

[Apache-2.0](LICENSE) © Kontour AI
