# ANDON — evidence coverage review for facilities changes

ANDON is an Atlassian Forge app. It extracts a proposed physical condition change from a real Jira work request, resolves a registered deployment through a Confluence registry and Teamwork Graph, compares that proposal with a versioned baseline, and asks an authorized human to review it. Confirmed gaps can create one Jira follow-up task.

It does not certify physical safety, stop work, measure robot telemetry, or establish a reviewer's professional qualifications. An unavailable source or ambiguous relationship produces Unknown rather than a fabricated result.

## Current status

See [remediation and live verification](docs/REMEDIATION_2026-11-22.md) for the implemented fixes and remaining release gates. The earlier [audit](docs/REAUDIT_2026-11-21.md) records the pre-fix findings; it is not the current status report. Other historical plans describe proposals, not proof of shipped functionality.

## Setup and checks

Use Node.js 24 and a current official Forge CLI. Both lockfiles are committed inputs.

```powershell
npm ci
npm --prefix static/frontend ci
npm run ci
forge login
forge lint
forge deploy --environment development
forge install --upgrade --environment development
```

Choose your existing installation when upgrading. A developer token belongs in the Forge credential vault, never in frontend source or chat. Forge supplies application identity and SQL connectivity; this app does not need a browser API token or a standalone database password.

For development, run `forge tunnel` and open the installed app in Jira. `npm run dev` serves frontend assets for development, but cannot supply Forge identity, resolvers, SQL, Graph, or LLM access. The former local success-response server has been disabled. `npm run llm:smoke` no longer pretends an offline check exercises live inference.

## Onboarding with real sources

1. Open ANDON Administration as a Jira administrator. Set your actual Confluence registry page ID, follow-up project key, and reviewer policy.
2. Ensure the registry contains the exact zone name and links to the commissioning page. Both sources must be readable by the reviewing user and available through Teamwork Graph.
3. Register the deployment with its real identifier, owner account, and verbatim quotes from the current baseline. Select the corresponding supported condition values. These values are reviewed domain configuration, not measured sensor data.
4. Run Administration diagnostics. They check the SQL schema, registry source, live Graph links, and active LLM model catalog. A model catalog check is not an inference test.
5. Open a real Jira facilities request and run discovery. Wait for queued extraction, inspect the source evidence, then confirm or dismiss as an authorized reviewer.
6. Only a confirmed gap can request follow-up creation. The target is administrator-configured; copied text contains a decision reference rather than private source excerpts. Retry checks reconcile uncertain writes instead of issuing another task.

Republish a baseline after changing its Confluence source. Old candidates without deployment/baseline bindings must be rediscovered. An empty or restricted graph cannot be interpreted as proof that no relationship exists.

## Verification boundaries

`npm run ci` checks TypeScript, automated unit/integration tests with mocked external services, the frontend production build, forbidden fake patterns, credential patterns, deterministic fixtures, and mechanism invariants. Those checks do not measure live LLM accuracy or prove a successful Jira/Confluence round trip. Run the live checklist in the remediation report before a hackathon recording or production promotion.

The app uses real source data on mounted product routes. Test fixtures remain under test/evals for reproducible verification. Historical prototype screens are not mounted; there is no claimed live telemetry, camera verification, or measured floorplan integration.
