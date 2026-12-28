# Console Agent Guidance

Console is the suite operating plane over the primitives — it renders and correlates; it never becomes the authority for claim, gate, review, or governance semantics. This repo is public; the production console.kontourai.io configuration lives privately.

## Source Of Truth

- Product framing and boundaries: `README.md`, [docs/product-boundaries.md](docs/product-boundaries.md), `CONTEXT.md`.
- Four workspaces: `console-core` (shapes), `telemetry` (`@kontourai/telemetry` event/pricing contract), `console-server` (hub, sinks, bridge, bins), `console-ui` (React app bundled with Console, plus the published `@kontourai/console-ui` component library). The offline-first `@kontourai/cli` suite router used to be a fifth workspace here; it now lives in its own [`kontourai/cli`](https://github.com/kontourai/cli) repository.
- Event/projection contracts: [docs/specs/](docs/specs/); cross-product example streams: `docs/examples/event-streams/`.
- `dist/` outputs are generated; the golden demo lives at [docs/examples/golden-demo.md](docs/examples/golden-demo.md).

## Pull More Context When Needed

- See it locally (hub + UI + replay): README "See it locally".
- Bridging real Flow runs: README "Bridge a real Flow run" and `console-server/src/console-foundation/flow-bridge.ts`.
- Hosted deployment shape (generic): [docs/deployment/hosted-console.md](docs/deployment/hosted-console.md).
- UI, brand, and product-copy rules: `DESIGN.md` in `@kontourai/ui` (https://github.com/kontourai/ui/blob/main/DESIGN.md; also shipped at `node_modules/@kontourai/ui/DESIGN.md` from 1.13.0). Style with the `--k-*` tokens instead of hard-coded colors, spacing, radii or font sizes, and don't resolve anything the doc marks OPEN.

## Match Checks To Change Type

- Any code change: `npm test` (typecheck, content boundary, all workspace suites, dev-local, browser tests).
- Docs: published with docs-kit; `corpus.json` lists the published docs and MCP topics. `npm run docs:check` is the gate; when you change code a document `covers`, update that document.
- Decisions: one living record per subject in `docs/decisions/<slug>.md`, in the [Corpus decision-record format](https://github.com/kontourai/corpus/blob/main/docs/decisions.md); list a new record in `corpus.json` `documents`. The numbered ADRs in `docs/adr/` are frozen history: never add one, and cite them as `adr` evidence instead. After editing a record, run `npm run gen:decisions-index`. `npm run check:decisions` (the first step of `npm test`) validates the records and the index, and refuses files added under `docs/adr/` since `$DECISIONS_BASE` (default `origin/main`; CI sets it to the pull request base, or to the pushed range on `main`).
- Public-facing copy: `npm run check:content-boundary` — this repo must not leak private deployment or vertical terms, or machine-specific home directory paths (`/Users/<name>/`, `/home/<name>/`); derive paths at runtime instead.
- Package metadata/exports/bins: `npm pack --dry-run` per workspace; node:sqlite requires Node >= 22.
- Releases: `release-please.yml` is the single npm trusted-publisher identity; it publishes exact component tags via OIDC and owns immutable-tag retries. See [docs/deployment/npm-package-releases.md](docs/deployment/npm-package-releases.md).

## Useful Commands

- `npm test` · `npm run dev:local` · `npm run inspect:fixtures` · `npm run check:content-boundary` · `npm run validate:repo-hooks`

<!-- veritas:governance-block:start -->
This repo uses Veritas for AI governance. Read `.veritas/GOVERNANCE.md` before making changes.
After changes, run `npx --no @kontourai/veritas readiness` and address any FAIL lines before finishing.
If npx says the package is missing, install this repo's dependencies, adding `@kontourai/veritas` as a development dependency if it is not one, and run it again.
<!-- veritas:governance-block:end -->
