# ANDON browser acceptance fixture

This is a development-only browser-level acceptance check for the actual ANDON React screen. It mounts `static/frontend/src/screens/ChangeLens.tsx`, which in turn renders the production `ReviewerVerdictCard`, floor map, stage rail, device accordion, evidence indicators, and responsive Hyperfab styles. It is not a mock HTML dashboard and it does not claim to reconstruct the Forge development site.

The Vite config is intentionally isolated to this directory. Its only platform alias is `@forge/bridge -> forge-bridge-fixture.ts`; the fixture returns anonymous, synthetic Aisle 7 resolver responses in memory and never creates a Forge session or performs live writes. The fixture banner is visible in captures so the test-only nature is explicit.

## Run

From the repository root:

```bash
python3 test/browser/acceptance.py
```

The runner starts and stops an ephemeral Vite server on `127.0.0.1:4173`, launches `/usr/bin/chromium` through Python Playwright, checks the gap flow at a desktop viewport, checks the revised card at a narrow Jira-panel viewport, and checks production error → Retry → missing-candidate behavior at the narrow viewport.

By default, reproducible runs write to the archive-local `artifacts/browser/` directory. Override the destination and browser binary when needed:

```bash
ANDON_EVIDENCE_DIR=./artifacts/browser \
ANDON_CHROMIUM=/usr/bin/chromium \
python3 test/browser/acceptance.py
```

Evidence is written to:

- `${ANDON_EVIDENCE_DIR:-artifacts/browser}/browser-results.json`
- `${ANDON_EVIDENCE_DIR:-artifacts/browser}/reviewer.png`

## Test-only dependencies

No root manifest, frontend manifest, npm lockfile, or runtime source is changed. The check reuses the already-installed frontend Vite/React dependencies and requires only the already-installed Python `playwright` package plus `/usr/bin/chromium`. If reproducing on another machine, install those tools outside the application manifests; do not add them to this repository's lockfiles for this harness.

## Application-wide browser acceptance

`npm run test:browser` runs the overview, first-run Settings and engineering handoff checks, in that order. All use the actual React components and a fixture-only local Forge bridge. Python Playwright and a Chromium binary are required; `ANDON_CHROMIUM` may point to an existing browser. No tenant credentials or remote writes are used. The setup runner additionally exercises the blocked-to-ready lifecycle. The handoff runner distinguishes a supported gap, an unknown result and a stored gap with insufficient findings. Each runner saves its own receipt under `artifacts/` by default.
