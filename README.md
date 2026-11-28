<div align="center">

# ANDON Shadow Radar

**Evidence-grounded change review for robotized workplaces, built on Atlassian Forge.**

ANDON catches the facilities change that nobody told the robot team about. It reads a Jira work request, finds the robot deployment it could affect, compares the proposed change against that robot's commissioning baseline in Confluence, and gives a human reviewer a verbatim, source-linked evidence package.

[![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?logo=atlassian&logoColor=white)](https://developer.atlassian.com/platform/forge/)
[![Runtime](https://img.shields.io/badge/runtime-Node.js%2024-339933?logo=node.js&logoColor=white)](manifest.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](static/frontend/package.json)
[![Tests](https://img.shields.io/badge/tests-194%20passing-brightgreen)](test)
[![Codegeist 2026](https://img.shields.io/badge/Codegeist-2026-6554C0)](https://codegeist.devpost.com/)

[Features](#features) ·
[How it works](#how-it-works) ·
[Quick start](#quick-start) ·
[Usage](#usage) ·
[Architecture](#architecture) ·
[Testing](#testing) ·
[Contributing](#contributing)

<br/>

<img src="docs/images/facility-overview.png" alt="ANDON facility overview inside Jira showing a recorded coverage gap for Demo AMR-01 in Aisle 7" width="860"/>

</div>

---

## Table of contents

- [Why ANDON?](#why-andon)
- [Features](#features)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Usage](#usage)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Scope and limitations](#scope-and-limitations)
- [Documentation](#documentation)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Why ANDON?

Mobile robots and robot cells are commissioned under specific environmental assumptions: floor finish, lighting, aisle width, signage and so on. Those assumptions usually live in a Confluence commissioning document. Meanwhile, facilities teams raise everyday Jira requests such as *"Apply high-gloss clear finish to Aisle 7 next Saturday"* without knowing that a robot was validated on a matte floor.

That is a **shadow change**: a change that quietly falls outside a robot's validated baseline. ANDON surfaces it before the work happens. It does this with evidence a reviewer can check, not with an opaque score.

## Features

- **Change extraction from real Jira requests.** It reads the issue through the Jira API and uses Forge LLM (Claude) to extract the proposed physical condition change. Every extracted value must be backed by a verbatim quote from the request.
- **Deployment discovery.** It resolves the affected zone and robot deployment through a Confluence site registry and Atlassian Teamwork Graph links.
- **Deterministic coverage check.** The proposed value is compared against the versioned commissioning baseline using set membership, not model judgment. The result is `COVERED`, `GAP` or `UNKNOWN`.
- **Evidence redline.** The request quote and the authoritative baseline clause are shown side by side, with page IDs and revisions, so a reviewer can verify the result in seconds.
- **Human-in-the-loop review.** Only an authorized reviewer can confirm or dismiss a candidate. Decisions are recorded with a fingerprint of the evidence they were based on.
- **One-click follow-up.** A confirmed gap can create exactly one Jira follow-up task, using idempotency keys and reconciliation on retry.
- **Staleness detection.** Confluence page updates and an hourly maintenance job flag decisions whose baseline has changed since review.
- **Robotics operations dashboard.** A dark, Hyperfab-inspired UI with a facility floor map, device registry, evidence-quality ring, review history and admin diagnostics. It is available in the issue panel, issue glance, project page and global page.
- **Fail-closed by design.** Missing sources, restricted pages or ambiguous relationships produce `UNKNOWN`, never a made-up answer.

## Screenshots

All screenshots are from a live Jira Cloud site running the deployed app against real Jira and Confluence content.

| Issue panel: run a change check | Coverage gap detected |
|:---:|:---:|
| <img src="docs/images/issue-panel.png" alt="ANDON issue panel with the five-stage pipeline" width="420"/> | <img src="docs/images/coverage-gap.png" alt="Coverage gap: surface_finish matte_epoxy to high_gloss_clear_finish" width="420"/> |

| Evidence redline and provenance | Facility overview (global page) |
|:---:|:---:|
| <img src="docs/images/evidence-redline.png" alt="Side-by-side Jira and Confluence evidence" width="420"/> | <img src="docs/images/facility-overview.png" alt="Facility floor map with gap device highlighted" width="420"/> |

## How it works

Every check runs through a visible five-stage pipeline:

| Stage | What happens | Source |
|---|---|---|
| **01 Intake** | Read the Jira request and extract `{zone, attribute, proposed value}` with quoted spans | Jira REST, Forge LLM |
| **02 Context** | Resolve the zone and deployment from the site registry and graph links | Confluence, Teamwork Graph |
| **03 Ground** | Verify every quote character-for-character against its source | `quote-verifier` |
| **04 Compare** | Check whether the proposed value is in the baseline's commissioned set | `scope-comparison.service` |
| **05 Package** | Persist the candidate and build the reviewer's evidence package | Forge SQL |

**Worked example (live result):**

> **Jira CLSD-6:** "Apply high-gloss clear finish to Aisle 7 next Saturday morning"
> **Baseline (Confluence page 6520833, rev 1):** "...the commissioning baseline assumes a matte epoxy floor finish in Aisle 7."
>
> `surface_finish`: `matte_epoxy` → `high_gloss_clear_finish` → **COVERAGE GAP** for **Demo AMR-01**

## Tech stack

| Layer | Technology |
|---|---|
| Platform | [Atlassian Forge](https://developer.atlassian.com/platform/forge/) (`nodejs24.x` runtime) |
| Backend | TypeScript, `@forge/api`, `@forge/resolver`, `@forge/events` (async queue), `@forge/sql` (MySQL), `@forge/llm`, `zod` |
| Frontend | React 18, Vite, `@forge/bridge` (Custom UI) |
| Jira modules | `jira:issuePanel`, `jira:issueGlance`, `jira:projectPage`, `jira:globalPage` |
| Triggers | Issue created/updated, Confluence page updated, app install/upgrade, hourly scheduled maintenance |
| Testing | Jest + ts-jest, deterministic eval fixtures, mechanism invariant checks |

## Quick start

### Prerequisites

- **Node.js 24** (the Forge runtime is `nodejs24.x`)
- **Forge CLI**: `npm install -g @forge/cli`
- An **Atlassian Cloud site** with **Jira** and **Confluence** (a free [developer site](https://go.atlassian.com/cloud-dev) works)

### 1. Clone and install

```bash
git clone https://github.com/Omkarchaithanya/ANDON.git
cd ANDON
npm ci
npm --prefix static/frontend ci
```

### 2. Run the checks

```bash
npm run ci
```

### 3. Register and deploy to your site

```bash
forge login                      # stores your Atlassian API token in the Forge credential vault
forge register                   # first time only: creates your own app ID
forge deploy -e development
forge install -e development     # choose Jira, then your site; also install for Confluence
```

To upgrade an existing installation after a manifest change, run `forge install --upgrade -e development`.

### 4. Develop with live reload

```bash
forge tunnel
```

`forge tunnel` proxies your local backend into the installed app. `npm run dev` serves frontend assets only. It cannot provide Forge identity, resolvers, SQL, Graph or LLM access, so use the tunnel for end-to-end work.

> [!IMPORTANT]
> Never put an API token in frontend code, commits or chat. Forge supplies app identity and SQL connectivity, so no database password or browser token is needed.

## Usage

1. **Prepare Confluence.** Create a *site registry* page that lists each zone and links to its *commissioning baseline* page. The baseline must state its conditions in plain sentences, for example "assumes a matte epoxy floor finish in Aisle 7". Both pages must be readable by the reviewing user and reachable through Teamwork Graph.
2. **Configure ANDON.** Open **ANDON → Settings** as a Jira admin. Set the registry page ID, the follow-up project key and the reviewer policy.
3. **Register a deployment.** Add the robot's identifier, owner, and verbatim baseline quotes with their supported condition values.
4. **Run diagnostics.** **Settings → Check live integrations** checks the SQL schema, registry source, Teamwork Graph and LLM model catalog.
5. **Check a request.** Open any facilities request in Jira, open the **ANDON Shadow Radar** panel and click **Run change check**.
6. **Review.** Open **Inspect evidence & review**, verify both quotes, then **Confirm** or **Dismiss**.
7. **Follow up.** For a confirmed gap, **Dispatch follow-up** creates one Jira task for the robot owner.

The **History**, **Registry** and **Facility overview** (global page) screens track decisions, gaps and follow-ups across the site.

> [!NOTE]
> After you edit a baseline page in Confluence, republish the baseline in ANDON. Decisions made against the old revision are flagged as stale.

## Architecture

```mermaid
flowchart LR
    subgraph Jira
        I[Facilities request] --> P[ANDON issue panel]
        G[Global / project page]
    end
    subgraph Forge["Forge app"]
        R[Resolvers] --> Q[(Async queue)]
        Q --> C[Queue consumer]
        C --> L[Forge LLM<br/>extraction]
        C --> V[Quote verifier]
        C --> S[Scope comparison<br/>set membership]
        R --> DB[(Forge SQL)]
        C --> DB
        T[Triggers and<br/>hourly maintenance] --> DB
    end
    subgraph Confluence
        REG[Site registry]
        BASE[Commissioning baseline]
    end
    TG[Teamwork Graph]
    P <--> R
    G <--> R
    C --> REG
    C --> BASE
    C --> TG
    R -->|confirmed gap| FU[Jira follow-up task]
```

Key design decisions are documented as ADRs in [`docs/adrs`](docs/adrs). They cover storage choice, the idempotency protocol, fail-closed validation, `asUser`/`asApp` isolation, and invocation limits with async queues. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full system design.

## Project structure

```text
ANDON/
├── manifest.yml               # Forge modules, triggers, queue, SQL, LLM, scopes
├── src/                       # Backend (Forge functions)
│   ├── index.ts               # Function entry points
│   ├── agent/                 # Pipeline orchestration
│   ├── db/                    # Forge SQL schema, migrations, queries, repository
│   ├── domain/                # Condition registry, enums, mechanisms
│   ├── handlers/              # Jira/Confluence events, install, queue, maintenance
│   ├── models/                # Entities and zod schemas
│   ├── resolvers/             # Frontend-facing resolver functions
│   ├── services/              # Jira, Confluence, Graph, LLM, comparison, auth, staleness
│   └── utils/                 # ADF parsing, quote verification, fingerprints
├── static/frontend/           # React 18 + Vite Custom UI
│   └── src/
│       ├── screens/           # ChangeLens, EvidenceRedline, ReviewPackage, History, ...
│       ├── components/hf/     # Hyperfab dashboard components (FloorMap, rings, cards)
│       ├── hooks/             # Data hooks over @forge/bridge
│       └── styles/            # hyperfab.css theme
├── test/                      # Jest unit and integration tests, invariant checks
├── evals/                     # Deterministic extraction/comparison fixtures
├── scripts/                   # CI helpers: node check, no-fakes, secret scan
├── demo/                      # Clearly synthetic demo scenario and importer
└── docs/                      # Architecture, ADRs, threat model, runbook, guides
```

## Testing

```bash
npm run ci                  # everything below, in order
npm run typecheck           # TypeScript (no emit)
npm test                    # Jest: 29 suites, 194 tests
npm run build               # frontend production build
npm run eval:run            # deterministic evaluation fixtures
npm run verify:mechanisms   # invariant checks
npm run verify:platform     # forge lint
```

`npm run ci` also runs `scripts/no-fakes.js`, which blocks hard-coded success responses and fake data on product routes, and `scripts/secret-scan.js`, which blocks committed credentials.

Automated tests mock external services, so they do not measure live LLM accuracy or prove a Jira/Confluence round trip. Before a demo recording or a production promotion, follow the live checklist in [`docs/VERIFY.md`](docs/VERIFY.md) and [`docs/JUDGE-GUIDE.md`](docs/JUDGE-GUIDE.md).

## Scope and limitations

ANDON is a **review aid**, not a safety system. It does **not**:

- certify physical or functional safety, or stop work;
- read robot telemetry, cameras or measured floor plans (the floor map is a registry schematic);
- establish a reviewer's professional qualifications.

Condition values are reviewed domain configuration, not sensor measurements. A restricted or empty graph is never read as proof that no relationship exists.

## Documentation

| Document | Description |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design and data flow |
| [SETUP.md](docs/SETUP.md) / [INSTALL.md](docs/INSTALL.md) | Detailed setup and installation |
| [DESIGN.md](docs/DESIGN.md) / [DASHBOARD_DESIGN.md](docs/DASHBOARD_DESIGN.md) | Product and dashboard UI design |
| [THREAT_MODEL.md](docs/THREAT_MODEL.md) / [PRIVACY.md](docs/PRIVACY.md) / [SCOPES.md](docs/SCOPES.md) | Security, privacy and permission scopes |
| [RUNBOOK.md](docs/RUNBOOK.md) / [SUPPORT.md](docs/SUPPORT.md) | Operations and support |
| [JUDGE-GUIDE.md](docs/JUDGE-GUIDE.md) / [VERIFY.md](docs/VERIFY.md) | Demo walkthrough and live verification |
| [REMEDIATION_2026-11-22.md](docs/REMEDIATION_2026-11-22.md) | Implemented fixes and remaining release gates |
| [adrs/](docs/adrs) | Architecture decision records |

## Roadmap

- [x] Jira issue panel, glance, project and global pages
- [x] LLM extraction with verbatim quote grounding
- [x] Deterministic baseline coverage check
- [x] Evidence redline and human review workflow
- [x] Idempotent Jira follow-up creation
- [x] Hyperfab-style robotics operations dashboard
- [ ] More condition attributes (lighting, aisle width, signage, temperature)
- [ ] Multi-baseline and multi-site registries
- [ ] Optional telemetry connector (clearly separated from baseline evidence)
- [ ] Atlassian Marketplace listing

## Contributing

Contributions are welcome. To contribute:

1. **Fork** the repository and create a branch: `git checkout -b feat/my-change`.
2. Make your change, adding or updating tests under `test/`.
3. Run `npm run ci` and make sure it passes.
4. Commit with a clear message, for example `fix: handle restricted baseline page`.
5. Open a **pull request** describing what changed and how you verified it.

Please keep the project's core rules. Never fabricate a result: unknown inputs must produce `UNKNOWN`. Every claim shown to a reviewer must be backed by a verbatim source quote. Never commit secrets.

Found a bug or have an idea? [Open an issue](https://github.com/Omkarchaithanya/ANDON/issues).

## Security

Please do **not** report security issues in public issues. Contact the maintainer privately through GitHub. See [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) for the security model.

## License

No license has been selected yet, so all rights are reserved by the authors by default. To let others use and contribute to the code, add a `LICENSE` file, for example [MIT](https://choosealicense.com/licenses/mit/) or [Apache-2.0](https://choosealicense.com/licenses/apache-2.0/).

## Acknowledgements

- [Atlassian Forge](https://developer.atlassian.com/platform/forge/) and the Codegeist 2026 hackathon
- Dashboard design inspired by Fuselab Creative's [Hyperfab robotics dashboard](https://fuselabcreative.com/our-projects/robotics-dashboard-design/)

<div align="center">

Made by <a href="https://github.com/Omkarchaithanya">Omkarchaithanya</a> · If ANDON is useful to you, consider giving it a star.

</div>
