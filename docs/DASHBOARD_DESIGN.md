# ANDON dashboard design — Hyperfab-style robotics operations console

This UI adopts the visual language of Fuselab Creative's **Hyperfab** robotics dashboard
(<https://fuselabcreative.com/our-projects/robotics-dashboard-design/>) and maps every element onto
data ANDON actually has. ANDON does **not** read robot telemetry, so the dashboard is an
*evidence-coverage operations console*: the "machines" are registered robot deployments, and
their "health" is whether a proposed facilities change is covered by the deployment's commissioning baseline.

## Design language taken from Hyperfab

| Hyperfab trait | ANDON implementation |
| --- | --- |
| Near-black teal canvas, glassy rounded panels | `styles/hyperfab.css` tokens (`--hf-bg`, `--hf-panel`, 14px radius) |
| Bright-green square icon tiles on panel titles | `IconTile` / `Panel` in `components/hf/Primitives.tsx` |
| Industrial colour convention (green normal, yellow warning, red critical) | `lib/status.ts`: covered = green, candidate/needs review = amber, gap = orange-red, unknown = grey, no candidate = mint (explicitly *not* "safe") |
| Top timeline rail with highlighted window + blue AI action | `StageRail`: Intake → Context → Ground → Compare → Package; blue "Run change check" button |
| Isometric floor of robot pads with name chips and % rings | `FloorMap`: zones become plates, deployments become pads; ring = share of baseline conditions backed by a verbatim quote |
| Floating unit detail card | Selected deployment card (status, baseline page, version, conditions, candidates) |
| KPI tiles with corner arrows | Candidate counts (total / awaiting review / confirmed / stale), registry and history totals |
| Machine-indicator grid | Evidence indicators (changed attribute, baseline, proposal, coverage result, quote grounding, linked pages, zone, telemetry = Not connected) |
| Semicircle "completed vs planned" gauge | Review progress: reviewed vs discovered candidates |
| Red alert toast ("Overheating detected") | Coverage-gap toast with location and request key, plus Inspect action |
| Collapsible devices list grouped by type | Candidates / deployments grouped by zone |
| Work-flow / OEE chart with range toggle | Review decisions per day (covered / gap / unknown bars + cumulative line), 7d / 14d / 30d |

## Honesty constraints

* Every value comes from a resolver (`getDiscoveryContext`, `getSiteRegistry`, `getAssessmentHistory`,
  `runDiscovery`, ...). There is no simulated data in `src/` or `static/frontend/src/`.
* The floor is labelled "Registry schematic · not physical positions or telemetry", and the top bar shows
  "Telemetry not connected".
* Unavailable sources render as `—` / Unknown / Failed, never as healthy.
* `scripts/no-fakes.js` and `test/unit/copy-lint.test.ts` pass unchanged.

## Screens

* **Issue panel / project page – Operations overview** (`screens/ChangeLens.tsx`)
* **Global page – Facility overview** (`screens/FacilityGlobalView.tsx`)
* **Decision history** (`screens/DecisionHistoryView.tsx`), **Site registry** (`screens/SiteRegistryView.tsx`)
* Evidence, Review package and Settings keep their logic and are restyled through scoped `.hf-shell` overrides.

Responsive breakpoints are at 1320, 960, 760 and 480 px. Below 760 px the icon rail hides and the unit card stacks under the floor.
