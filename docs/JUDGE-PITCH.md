# ANDON Shadow Radar — judge pitch, impact evidence, and submission copy

> **Purpose:** Ready-to-edit Codegeist narrative for the impact, innovation, and presentation portions of the submission. This document is deliberately evidence-led: it separates what the source implements, what the dated live reports observed, and what still requires a fresh verification run.
>
> **Base revision:** `92e9a163b2cb3d5fbb18a2288a54aab5e731ce37`. This source kit contains additional local revisions. See the accompanying acceptance report for exact candidate evidence.
>
> **Evidence rule:** Do not turn a source claim, a unit test, a screenshot, or a historical report into a customer outcome. Do not claim prevented downtime, safety improvement, ROI, production readiness, or universal novelty without measured evidence.

## 1. Submission-ready summary

### Suggested title

**ANDON Shadow Radar: Find the robotics change hiding inside an ordinary Jira request**

### One-line pitch

ANDON connects a facilities work request in Jira to the versioned commissioning evidence it may affect in Confluence, then gives an authorized human a source-linked, deterministic coverage review instead of an opaque risk score.

### Short description for Devpost

A warehouse robot does not need to change for its operating assumptions to change. A facilities request such as “Apply high-gloss clear finish to Aisle 7 next Saturday” may be written by somebody who does not know that a robot was commissioned against a matte floor. Ordinary Jira automation can react to a known field or keyword; manual search can find the documents, but it is slow and difficult to reproduce.

ANDON Shadow Radar is an Atlassian Forge app for this narrow handoff. It reads the Jira request, extracts a proposed physical condition with exact source text, follows the configured site context through Atlassian Teamwork Graph, fetches the linked Confluence baseline and revision, verifies the quoted clauses, and compares the proposed value using deterministic set-membership logic. The result is `COVERED`, `GAP`, or `UNKNOWN`—never a model-generated safety verdict. A reviewer must confirm the deployment, location, and changed condition before ANDON records a decision or offers a Jira follow-up.

The strongest recorded live evidence is a dated demonstration against an explicitly fictional Example Robotics Lab. On 28 November 2026, Jira issue `CLSD-6` was checked against the fictional site registry and Aisle 7 commissioning baseline. The recorded result was `surface_finish: matte_epoxy -> high_gloss_clear_finish`, with the Jira and Confluence quotes matching their sources and a deterministic `COVERAGE GAP` for `Demo AMR-01`. This proves a source-grounded discovery and review package on that scenario; it does **not** prove a physical hazard, customer ROI, production reliability, or a general accuracy rate.

### Problem and audience

The target user is a robotics integrator, warehouse-automation team, or commissioning reviewer coordinating with facilities staff. Facilities owns the work request; robotics owns the operating assumptions; the evidence is often split between Jira and Confluence. The gap is not necessarily that information is absent. It is that the request is not recognized as relevant to a documented commissioning condition before the work is scheduled.

ANDON is a review aid, not a safety system. It does not stop work, control a robot, certify a facility, read telemetry, measure a floor, or decide that a proposed change will cause failure. Its useful output is narrower: “the selected, versioned evidence does not establish coverage of this proposed condition; an authorized person should review it.”

## 2. What is actually demonstrated

### Dated live observation

The 28 November development-site test report records the following fictional scenario. It is historical, not verification of this revision:

1. The live Jira request was `CLSD-6`: “Apply high-gloss clear finish to Aisle 7 next Saturday morning.”
2. The recorded Confluence registry resolved Aisle 7 to `Demo AMR-01`.
3. The recorded baseline was “matte epoxy floor finish in Aisle 7,” revision 1.
4. The proposed value was normalized to `high_gloss_clear_finish`.
5. The recorded verdict was `COVERAGE GAP`, based on deterministic set membership rather than model judgment.
6. The report says the Jira summary and Confluence sentence matched word for word, and that four of four live diagnostic checks passed: database schema, registry source, Teamwork Graph, and LLM catalog.
7. The final retest recorded the panel loading after a fresh page load, the same five-stage result, the Evidence Redline showing both source quotes, and the facility page highlighting the gap device in orange.

The source and reports make clear that these records are fictional inputs to real services. The demo establishes software behavior and provenance, not a real robot or customer outcome.

### Important evidence qualification

Keep the runs separate. The [24 November note](REMEDIATION_2026-11-22.md) stopped before mutation. The 28 November development report separately records `CLSD-6` → `CLSD-7`. The supplied original screen recording shows another example, `CLSD-10` → `CLSD-11`. None is a clean-site test of the revised source or a duplicate-replay check.

### What the current source implements

The implementation supports a coherent design that is stronger than a keyword alert:

- `src/agent/brain.ts` runs the bounded five-stage path: Jira intake, current-user registry/graph context, quote grounding, deterministic comparison, and candidate packaging.
- `src/services/llm.service.ts` restricts the Forge LLM to structured extraction/proposal; it validates output with Zod, checks exact NFKC source quotes, and maps proposed values to the closed condition registry. The model has no mutation tool.
- `src/services/teamwork-graph.service.ts` uses a variable-based, current-user Teamwork Graph request, validates Confluence page identifiers, paginates with a finite budget, and treats traversal failure or an over-budget result as an error rather than silently presenting incomplete context.
- `src/services/scope-comparison.service.ts` performs the applicability decision in deterministic TypeScript. A matching declared value is `COVERED`; a different declared value is a gap; missing or empty scope is `UNKNOWN`; an alternative evidence path is represented separately.
- `src/utils/quote-verifier.ts` and the source checks in `src/agent/brain.ts`/`src/services/review-integrity.service.ts` bind claims to exact source text and current Confluence revisions.
- `src/resolvers/confirmation.resolver.ts` binds the reviewer’s submitted deployment and condition to the candidate, checks reviewer authorization, rechecks source integrity, and only then persists a review decision.
- `src/resolvers/mutation.resolver.ts` requires a current confirmed gap, checks the configured project, claims the action conditionally, labels the Jira task with a deterministic marker, and reconciles `PENDING`/`UNCERTAIN` outcomes instead of blindly creating a second task.
- `src/resolvers/discovery.resolver.ts` persists actor- and fingerprint-scoped extraction jobs so the model work is queued, while user-context source reads remain in the authenticated path.

These are implementation differentiators, not measured impact outcomes. A judge should be shown the behavior live before it is described as validated.

## 3. Comparator: ordinary Jira automation and manual search

This is a reasoned comparator for the pilot, not a benchmark result. Do not write “ANDON is faster” or “automation cannot do this” until the same task has been measured against both baselines.

| Workflow | What it can reasonably do | What it does not establish for this problem | ANDON’s proposed difference |
|---|---|---|---|
| **Ordinary Jira automation** | Trigger on issue creation/update, fields, labels, text patterns, or workflow events; notify a team or create a task when a rule matches. | It normally needs a known trigger vocabulary or preconfigured link. A text match does not prove the request’s location, the authoritative commissioning clause, the source revision, or the declared value covered by that evidence. It also does not by itself distinguish `UNKNOWN` from “no relationship.” | Use Forge LLM only to propose a grounded physical change; use Teamwork Graph and configured registry context to locate linked evidence; verify exact quotes and compare the normalized value deterministically; keep a human checkpoint before mutation. |
| **Manual Jira/Confluence search** | A knowledgeable reviewer can search the request, registry, commissioning pages, and procedures, then make a judgment. | It is person-dependent, difficult to replay, and easy to lose the exact source revision or the reason an absent link was treated as “not found.” Search effort and false-alert burden are not measured in this checkout. | Put the request quote, registry/graph context, baseline quote, revision, coverage result, reviewer identity, and next action into one inspectable package. Missing access, missing links, ambiguity, or stale sources remain visible as `UNKNOWN`/stale rather than becoming a clean result. |
| **ANDON** | Candidate discovery, source-grounded evidence packaging, deterministic scope comparison, authorized confirmation, stale-source checks, and guarded follow-up flow are represented in the current source. | It only sees configured and accessible records. It does not establish physical truth, telemetry, complete facility coverage, or that a proposed change will harm a robot. Live clean-tenant installation, negative-path acceptance, and the full mutation path remain to be freshly verified. | Demonstrate the narrow “unrecognized facilities work -> documented operating assumption -> version-bound review” handoff, not a generic AI risk narrative or a replacement QMS. |

### Comparator protocol

For a fair pilot, give a reviewer the same randomized ticket set and the same access to the underlying Jira/Confluence material. In one arm, use the team’s ordinary Jira rule plus its normal search procedure. In the other, use ANDON with the configured registry and baseline. Record:

- time from ticket open to a reviewable evidence package;
- relevant candidates surfaced, missed, and incorrectly surfaced;
- time spent opening and locating source clauses;
- whether the reviewer can name the exact source revision and proposed value;
- decisions that remain `UNKNOWN` because a source or relationship is unavailable;
- duplicate or unauthorized follow-up attempts; and
- reviewer completion and correction rate.

Do not use the comparator to imply that existing Jira features are defective. The claim is that ANDON packages a specific cross-team evidence handoff that ordinary rules and ad hoc search do not automatically provide.

## 4. Bounded innovation claim

### Claim that can be defended

**ANDON’s bounded innovation is pre-engineering-change discovery:** it looks for a robotics-relevant condition in an ordinary facilities request before that request has been recognized as an engineering change, connects it to accessible Atlassian context and a versioned commissioning record, and turns the possible mismatch into a human-reviewable evidence-coverage decision.

The claim is intentionally narrower than “the first AI safety system,” “the first evidence graph,” or “the first change-risk platform.” Existing products and research already cover change management, configuration-bound evidence, contextual risk narratives, and validation workflows. The submission should compete on this demonstrated intake handoff and on the inspectability of its result.

### Why the Atlassian implementation matters

The integration is substantive when the graph call is visible in the story:

- Jira is the ordinary work intake and eventual accountable follow-up.
- Confluence is the versioned commissioning knowledge source.
- Teamwork Graph supplies current-user linked context rather than a seeded application relationship.
- Forge LLM proposes structured extraction at the text boundary, but cannot approve or mutate.
- Forge SQL stores local evidence, fingerprints, decisions, and action state.
- The app’s deterministic layer decides coverage from a declared scope, not from a confidence score.

A good video must show that removing the graph result changes the outcome: an empty or inaccessible relationship must be `UNKNOWN`, not equivalent to “safe.” This behavior is implemented in `src/agent/brain.ts` and exercised by `test/integration/discovery-flow.test.ts` and `test/unit/brain-empty-graph.test.ts`, but the live bonus claim still needs a fresh, reproducible graph trace on the judge-accessible installation.

### Graph-bonus write-up (ready to edit)

> **Teamwork Graph bonus — draft:** ANDON uses Atlassian Teamwork Graph as a required context step, not as decorative metadata. From the configured Confluence site-registry page, the app requests linked Confluence pages in the current user’s context using the curated `confluencePageLinkedConfluencePages` operation, GraphQL variables, Confluence page ARIs, and bounded pagination. It then accepts a candidate only when the accessible graph includes the selected baseline page, the native Confluence revision is current, and the quoted baseline clause verifies against the fetched page. If the graph returns no accessible link, the app reports `UNKNOWN` with “Graph returned nothing. That is not the same as no relationship.” The recorded 28 November 2026 rehearsal reported one accessible linked page and a completed CLSD-6 candidate package. This bonus text should be published only with a fresh screen recording or log showing the graph request and result on the submission installation; the current repository alone does not prove a judge-installable graph round trip.

## 5. Impact case without invented ROI

### Who benefits

- **Facilities coordinators** get an actionable prompt when ordinary work may touch a recorded robotics assumption, without needing to know robot architecture in advance.
- **Robotics and commissioning engineers** receive the exact proposed condition, location, deployment, baseline value, source quotes, and revision instead of a vague “risk detected” alert.
- **Reviewers and owners** can confirm or dismiss a candidate, preserve the source versions behind the decision, and request a bounded evidence review.
- **Administrators and information owners** retain permission boundaries and an explicit unknown state when the graph, source, or baseline is incomplete.

### Safe impact statement for Devpost

ANDON’s intended impact is earlier, more accountable coordination—not a claimed reduction in accidents or downtime. It turns a possible hidden dependency into a review queue with provenance. The product is valuable if a pilot shows that reviewers find relevant cross-team changes earlier or with less search effort, while keeping false alerts, unauthorized writes, and unsupported “safe” outcomes low.

### Realistic pilot scorecard

These are proposed measures and targets to establish, not results. A team should choose the final denominators with a qualified robotics/operations reviewer before publishing them.

| Measure | Pilot method | Honest report format |
|---|---|---|
| Candidate precision | Expert-label a held-out set of ordinary facilities tickets as “merits robotics review” or “does not.” Compare ANDON candidates to those labels. | `relevant candidates / all candidates`, with sample size, disagreements, and abstentions. A 90% prototype target is suggested in `docs/SPEC.md`; no result is currently recorded. |
| Candidate recall | Include every relevant held-out ticket, including paraphrases, negation, no-change, wrong-zone, ambiguous deployment, and unsupported attribute cases. | `relevant candidates surfaced / all expert-relevant tickets`; report misses separately. |
| Grounding rate | Inspect every displayed change and baseline assertion for exact source quote, source ID, and revision. | `grounded displayed assertions / displayed assertions`; a failure is more important than a persuasive explanation. |
| Review time | Time from opening a ticket to a reviewer reaching a documented decision in the manual arm and ANDON arm. | Median and p90/p95 by arm, plus sample size and whether setup time is included. The current source proposes a median-under-three-minute prototype target; it is not measured here. |
| False-alert burden | Count candidates dismissed as unrelated and minutes spent on each. | Dismissal rate and reviewer minutes per valid candidate; do not call dismissals “harm prevented.” |
| Unknown honesty | Inject missing registry links, restricted pages, empty scope, ambiguous zones, stale revisions, and model/graph failures. | Count false-clean outcomes; target zero in the defined adversarial suite. `UNKNOWN` is a required result, not a failure to hide. |
| Follow-up safety | Repeat approval, run concurrent requests, and simulate a lost Jira response. | Exactly one externally created issue for the same confirmed review, or a visible unresolved/uncertain state requiring reconciliation. |
| Live responsiveness | Measure cold and warm context, queue wait, LLM extraction, graph/source reads, and total user-visible duration. | p50/p95, sample count, failures, and tenant/runtime conditions. `docs/SUBMISSION_CHECKLIST.md` proposes at least 30 runs per group and treats sub-3-second warm context / sub-15-second discovery as targets, not observations. |
| Adoption/coordination | During a bounded pilot, record tickets routed to review, reviewer completion, and time-to-owner acknowledgement. | Counts and rates for the pilot window; no extrapolation to enterprise savings without a larger study. |

A practical first pilot is a small, expert-reviewed set of historical or staged tickets from one site, with a held-out evaluation split and a manual-search control. It should use explicitly fictional or appropriately redacted records unless the organization authorizes operational data. The pilot should not use “avoided downtime,” “safety incidents,” or dollar ROI as an outcome unless those outcomes are actually observed and attributable under an agreed study design.

## 6. Reproducible judge protocol

This is the protocol the owner should execute and record on the exact submission revision. It is not evidence that the current subtask executed it.

### A. Static and local gates

From a clean checkout with Node 24 and the existing lockfiles:

```bash
npm ci
npm --prefix static/frontend ci
npm run typecheck
npm test
npm run build
node scripts/no-fakes.js
node scripts/secret-scan.js
npm run eval:run
npm run verify:mechanisms
forge lint
```

**Expected:** typecheck/build/lint pass; tests pass; no-fakes and secret scan pass; deterministic evaluation and mechanism checks report their full denominators. **Observed evidence available before this document:** dated remediation notes report 27 suites/180 tests on 24 November and the historical report reports 29 suites/194 tests plus the listed quality gates on 28 November. These are historical records, not a fresh execution of `92e9a16`; the checkout was not installed or tested in this judging subtask because dependency/CI ownership remains with the parent task.

Note that the current `package.json` `ci` script does not invoke `forge lint`; `verify:platform` is separate. A submission checklist should name both commands rather than imply that `npm run ci` alone proves platform lint.

### B. Clean-site setup

1. Install the Forge app using the actual judge installation link on a clean Jira/Confluence site. Do not substitute a repository clone or a development-only URL.
2. Configure an administrator-owned Confluence site-registry page, one linked commissioning baseline page, one follow-up project, and an explicit reviewer policy.
3. Use a unique, explicitly fictional zone/deployment for rehearsal. Record the actual page IDs, native page revision, project key, and reviewer account in the private test log; do not put credentials or private excerpts in the video.
4. Register only conditions whose values and quotes are verified against the current source page.
5. Run the app’s live diagnostics and save the non-secret result with timestamp and app revision.

### C. Positive path

1. Create an ordinary facilities request with a supported physical condition and no pre-seeded robotics relationship.
2. Run discovery and record the queue state, model response status, exact Jira quote, graph-linked page count, Confluence revision, and resulting candidate ID.
3. Open Evidence Redline. Confirm the Jira quote and baseline quote independently match the source pages.
4. Confirm location, deployment, and attribute as the authorized reviewer. Record the deterministic `COVERED` or `GAP` result.
5. For a confirmed gap only, approve one configured Jira follow-up. Record its actual key from Jira.
6. Replay the same approval and verify the existing issue is returned without creating a duplicate.

### D. Negative and recovery paths

Run each as a separate, labelled case:

- empty or inaccessible Teamwork Graph relationship -> `UNKNOWN`, never “covered”;
- ambiguous zone or multiple active deployments -> `UNKNOWN`;
- unsupported condition value or missing quote -> no candidate / `UNKNOWN`;
- edited Jira request after extraction -> stale/restart required;
- edited Confluence baseline after review -> stale/review required;
- revoked source permission -> no cached evidence disclosure and no mutation;
- covered result -> no follow-up creation;
- repeated/concurrent approval -> at most one external Jira issue;
- timeout after remote Jira acceptance -> visible `PENDING`/`UNCERTAIN` reconciliation, never blind second creation;
- prompt-injection text in the ticket -> treated as evidence text, not an instruction;
- missing procedure -> expert-definition request, not an invented test plan.

### E. Presentation protocol

Record a public English YouTube video under five minutes using the actual installed UI. Keep the complete story inside roughly three minutes:

- 0:00–0:20 — show the ordinary Jira request and name the audience/problem;
- 0:20–0:50 — show the real graph-linked registry/baseline context;
- 0:50–1:20 — show side-by-side exact quotes and revisions;
- 1:20–1:50 — show deterministic `GAP`/`COVERED`/`UNKNOWN` behavior and the human confirmation boundary;
- 1:50–2:20 — show the review package and, only if freshly verified, the approved follow-up and replay result;
- 2:20–2:45 — state limitations: fictional demo data if applicable, no telemetry, no safety certification, no measured ROI, and what remains to be verified.

## 7. Ready-to-edit spoken video script

> Facilities work often looks unrelated to robotics. Here is a normal Jira request: “Apply high-gloss clear finish to Aisle 7 next Saturday morning.” It does not mention a robot. ANDON asks whether this work touches a documented commissioning assumption.
>
> The app reads the request, extracts the proposed physical condition with an exact Jira quote, and follows the configured site context through Atlassian Teamwork Graph. It finds the linked commissioning page in Confluence and fetches the current revision. This is not a seeded risk label: the graph relationship and source permissions are part of the path.
>
> On the left is the request quote. On the right is the verified baseline quote: the deployment was commissioned against a matte epoxy floor finish. ANDON compares the proposed value with the declared evidence scope using deterministic code. It reports a prospective coverage gap. It does not claim that the robot will fail, that the floor is unsafe, or that work must stop.
>
> An authorized reviewer must confirm the location, deployment, and changed condition. Only then can a current, source-checked decision be recorded. A confirmed gap can produce one reference-only Jira review task, with an idempotency marker and reconciliation for retries. If the graph, source, permission, or baseline is missing or stale, ANDON says `UNKNOWN` and asks for clarification.
>
> This demonstration uses [EXPLICITLY FICTIONAL / REDACTED / AUTHORIZED] records. ANDON is a review aid, not a safety certification system. It does not read telemetry or prove physical impact. The next validation step is a held-out pilot against ordinary Jira automation and manual search, measuring review time, relevant candidates, false alerts, grounding, unknown behavior, and duplicate-task safety.

## 8. Submission fields and evidence status

Fill these values only after the owner verifies them:

| Submission item | Ready-to-edit value | Current status |
|---|---|---|
| Category | Apps for Specialized Industries | Supported by the project’s intended audience; owner should confirm the final category selection. |
| Teamwork Graph bonus | Yes, if the fresh recording shows the real traversal and result | Code path and dated diagnostic report exist; clean-install/judge-visible graph round trip is not reverified in this subtask. |
| Installation link | `[PASTE ACTUAL JUDGE-INSTALLABLE FORGE LINK]` | Unverified in `docs/SUBMISSION_CHECKLIST.md`; do not use a guessed URL. |
| Public YouTube URL | `[PASTE PUBLIC ENGLISH VIDEO URL UNDER 5 MINUTES]` | Absent from recorded evidence. |
| Impact metrics | Use the pilot scorecard in section 5 | No customer impact, avoided downtime, or ROI is measured. |
| Live scenario label | `Explicitly fictional hackathon demonstration data` | Supported by the dated remediation and historical report. Keep this label visible. |
| Follow-up proof | `[PASTE ACTUAL CREATED ISSUE KEY AND REPLAY RESULT, IF FRESHLY VERIFIED]` | Historical keys are not current revision or duplicate-replay evidence. |

## 9. Gaps that remain before strong submission claims

1. **Fresh full-path proof:** Re-run discovery, authorized confirmation, follow-up creation, and duplicate replay on the submission revision. The dated material proves discovery/package more clearly than mutation.
2. **Record the new handoff:** Preserve the actual returned key and the replay result. Do not substitute the November notes or recorded demo for this test.
3. **Clean-tenant installation:** Verify the real judge-installable link, setup time, schema readiness, permissions, and graph query on a clean site. `docs/SUBMISSION_CHECKLIST.md` still lists this as unverified.
4. **Negative-path live evidence:** Record source denial, no-link `UNKNOWN`, ambiguous identity, stale Jira/Confluence revisions, prompt-injection text, and uncertain Jira-create recovery.
5. **Measured impact:** Collect an expert-labelled held-out set and a manual-search/Jira-automation baseline. Current deterministic eval fixtures test supplied expected extractions and comparison behavior; they are not live LLM accuracy or customer-impact measurements.
6. **Latency measurements:** Run the proposed cold/warm protocol with at least 30 samples per group if publishing p50/p95 claims. Do not reuse the unreferenced `420ms` estimate in `docs/COSTS.md` as a measurement.
7. **Presentation:** Publish the public video and ensure it shows the actual installed workflow, limitations, and graph contribution within the official time limit.
8. **Operational readiness:** Verify support contact, eligibility/ownership, licensing, and dependency disclosures. These are listed as owner checks, not facts established by this document.
9. **Documentation consistency:** Cite the current acceptance report for this package; the numbers in dated reports belong to those builds.
10. **Viability boundary:** The cost model is a projection based on assumptions, not a customer bill or ROI study. Present Forge quota reasoning as an engineering estimate until tenant usage is measured.

## 10. Rubric positioning (equally weighted; viability first)

- **Technological implementation:** Show the real Forge modules, current-user Teamwork Graph traversal, queued extraction, exact quote verification, deterministic comparison, version checks, authorization, and guarded follow-up state. Pair each claim with the source path and a live step.
- **Design:** Show the redline evidence sheet, redundant status glyphs/text/hatching, explicit `UNKNOWN`, responsive Jira panel, and reviewer checkpoint. Do not let the industrial dashboard imply telemetry or physical geometry that is not connected.
- **Impact:** State the coordination problem and target users; report pilot measurements when available. Do not claim accidents, downtime, or ROI avoided.
- **Innovation:** Defend the narrow pre-engineering-change discovery handoff. Do not claim universal firstness or replace existing safety/QMS/change-management products in the narrative.
- **Presentation:** Put the complete evidence loop and limitation statement in the first three minutes of a public under-five-minute video. The installation link, public video, and exact revision must be verifiable by a judge.

**Bottom line:** The project has a credible and distinctive story when presented as an inspectable Atlassian evidence handoff. Its strongest verified result is one fictional, live-service discovery through Jira, Confluence, Teamwork Graph, and deterministic comparison. The submission becomes materially stronger only after a fresh clean-install and full mutation/replay record, plus measured comparison against ordinary Jira automation/manual search.
