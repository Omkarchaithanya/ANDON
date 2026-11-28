# Remediation status — 22 November 2026

## Scope and evidence

This pass implements repairs in the working repository following REAUDIT_2026-11-21.md. The original ZIP was unreadable; the working tree is the reviewed source. Coverage includes authorization, source grounding, identity, workflow concurrency, asynchronous processing, frontend errors/accessibility, dependencies, deployment, and test honesty.

Local verification rerun on the working source: 179 tests across 27 suites passed; backend type checking and frontend production build passed; Forge lint returned no issues; deterministic evaluation fixtures passed 16/16 and mechanism checks 14/14. Fake-pattern and release-source secret scans passed. Root and frontend dependency audits reported zero known vulnerabilities after updates. These are bounded checks, not a guarantee of zero defects or measured live model accuracy.

After the user refreshed Forge credentials, installation access succeeded and the working source deployed successfully as development version 2.12.0. Forge reported `Deployed andon7 to the development environment`. The existing Jira/Confluence installation is on one-atlas-jeta.atlassian.net. The 24 November follow-up below records a live end-to-end discovery. Deployment and discovery do not verify the downstream approval or follow-up-creation steps.

All implementations are in the project files under src/, static/frontend/src/, scripts/, and test/, plus the root manifest and dependency files. The previously generated ZIP was an additional snapshot only: no extraction or copying from it is required, and it is not maintained as the project source.

Installation verification: `forge install --upgrade` returned `Site is already at the latest version` for the existing development installation. A code-only upgrade was unnecessary and rejected because code and permissions were already at 2.12.0; the normal upgrade check succeeded. A query of the last 30 minutes of development runtime logs returned no entries, which is not evidence that migrations or an end-to-end workflow ran. The user has been asked to run Administration → Check live integrations in the actual Jira app and provide the non-secret results.

## Repairs by original finding

| Finding | Implemented repair | Main files / verification |
|---|---|---|
| C1 administrator escalation | Server checks Jira ADMINISTER before config or baseline writes; validates payloads before persistence | src/services/access.service.ts; src/resolvers/admin.resolver.ts; test/unit/access-boundaries.test.ts |
| C2 evidence disclosure | Require current-user access to Jira, registry, deployment and evidence for reads and actions; omit restricted history records | access.service.ts; comparison.resolver.ts; mutation.resolver.ts |
| H1 Graph SDK incompatibility | Upgrade Forge API; typed current-user Graph calls; validate page ARIs and bounded pagination | package.json; teamwork-graph.service.ts; Forge lint |
| H2 deployment identity | Carry immutable deployment ID from discovery through confirmation | useReviewState.ts; EvidenceRedline.tsx; confirmation-flow.test.ts |
| H3 duplicate external writes | Conditional SQL claim before creation; exact marker reconciliation; uncertain writes never blindly retry; audit failures preserve created state | mutation.resolver.ts; repository.ts; followup-idempotency.test.ts; sql-action-claim.test.ts |
| H4 stale approval | Bind both source revisions and baseline identity; fetch and compare again immediately before approval | review-integrity.service.ts; confirmation.resolver.ts; mutation.resolver.ts; confirm-staleness.test.ts |
| H5 missing grounding | Require accessible current baseline, exact quotes, per-condition provenance and live graph membership | agent/brain.ts; discovery-flow.test.ts |
| H6 ambiguous identity | Resolve within configured site; exactly one matching zone/deployment; otherwise Unknown | brain.ts; access.service.ts; discovery-flow.test.ts |
| H7 rediscovery collisions | Include source fingerprint, site, zone, deployment, evidence and proposed condition in candidate identity | brain.ts; discovery-flow.test.ts |
| H8 unsafe confirmation | Bind submitted values to candidate; conditional candidate claim; deterministic review identity and resumable persistence | confirmation.resolver.ts; repository.ts; confirmation-flow.test.ts |
| H9 inert queue | Persist actor-scoped jobs, execute LLM in queue consumer, poll results, recheck sources in user context, expire retained jobs | discovery-jobs.ts; queue-consumer.ts; discovery.resolver.ts; useDiscovery.ts; discovery-jobs.test.ts |
| H10 fake local backend | Remove success-shaped stub and injected bridge; require actual Forge runtime | scripts/dev-server.ts; static/frontend/src/dev-bridge.ts |
| H11 registration revisions | Validate live source quotes/version; stable entity IDs; deterministic evidence identity; publish one current baseline in one SQL statement | admin.resolver.ts; repository.ts |
| H12 misleading tests | Repair integration contracts; active model catalog; remove simulated live smoke/evaluation claims | test/integration; llm.service.ts; evals/run-evals.js; scripts/run-llm-smoke.js |
| M1 UI scope mismatch | Project/global pages show actual registry; expose administration; unsupported prototype workflows remain unmounted | App.tsx; FacilityGlobalView.tsx |
| M2 fake metrics/claims | Remove generated telemetry and simulated QR verification; honest stale/source states and README | data/store.ts; QRScannerModal.tsx; StaleRibbon.tsx; README.md |
| M3 unsafe follow-up content | Server builds reference-only proposal; fixed configured target; gap-only mutation; no client excerpt copying | mutation.resolver.ts; ReviewPackage.tsx |
| M4 owner dismissal | Resolve actual deployment before reviewer authorization | confirmation.resolver.ts; confirmation-flow.test.ts |
| M5 swallowed migration/event errors | Propagate failures; periodic migration/retention maintenance; schema diagnostics | handlers/install.ts; handlers/maintenance.ts; handlers/*events.ts; diagnostics.resolver.ts |
| M6 history truncation | Bounded history pages with load-more; source authorization on each page; visible request failures | queries.ts; admin.resolver.ts; DecisionHistoryView.tsx |
| M7 extraction claims | Validate allowed values and exact quote/location; absent timing stays absent; do not present model confidence as evidence | llm.service.ts; brain.ts |
| L1 accessibility/errors | Native confirmation dialog, accessible controls, truthful stale banner, registry/history failures surfaced | EvidenceRedline.tsx; StaleRibbon.tsx; *View.tsx |
| L2 secrets/dependencies | Quarantine credential-shaped local file outside release sources; improve scanner; upgrade dependencies and lockfiles | .private-local (ignored); scripts/secret-scan.js; both package-lock.json files |

## Remaining live release gates — in priority order

1. **Authentication and deployment — completed:** refreshed Forge authentication verified, all local CI checks passed, and development version 2.12.0 deployed directly from this project. Continue live verification on one-atlas-jeta.atlassian.net; no ZIP operations are needed.
2. **Verify migrations:** Administration diagnostics must confirm new candidate columns and discovery_jobs storage. Inspect `forge logs --environment development` after upgrade if schema checks fail. Maintenance retries migrations hourly; do not bypass a failed schema check.
3. **Configure actual source data:** registry page ID, follow-up project, reviewer accounts, unique zone/deployment, and current quoted baseline. Never substitute sample identifiers. Republish legacy baselines and rediscover legacy candidates that lack provenance/bindings.
4. **Run live inference and Graph:** on a real issue, observe queued extraction complete, accessible graph links, exact quotes, and source versions. Catalog availability alone is insufficient. Record an actual success plus a source-denied and no-link Unknown case.
5. **Verify real approval:** authorized reviewer confirms one grounded gap; one follow-up is created. Repeat the action and verify the same issue is returned. Revoke source access and verify reads/actions are denied. Edit Jira/Confluence between review and approval and verify creation is blocked.
6. **Check browser behavior:** keyboard dialog focus/escape, loading and failure states, narrow Jira panel, and screen-reader names. Automated TypeScript/build checks cannot establish these results.
7. **Review credential exposure:** a credential-shaped file was preserved at `.private-local/credential-review.txt`, not deleted or shipped. If it contains a real token that was shared or committed previously, revoke/rotate it through the provider. Do not copy it into source or the report.
8. **Promote only after live checks:** production deployment/installation and public hackathon submission were not performed. Keep test evidence and the recording honest about the supported workflow.

## Operational boundaries and follow-on work

- The MVP deliberately supports one unambiguous active deployment for a discovered zone. Multiple-deployment selection is not implemented; ambiguous input fails closed.
- Graph traversal has a bounded page budget; excess results produce Unknown rather than silently incomplete evidence. Registry listing still performs per-deployment source checks: load-test a large tenant before claiming enterprise-scale latency.
- History paging uses ordered offsets and de-duplicates displayed IDs; concurrent inserts can change page boundaries. Refresh for a fresh snapshot. Use cursor pagination for strict historical snapshot browsing at scale.
- Jira issue type metadata is checked for an available non-subtask Task. Projects with required custom creation fields require additional configuration work; failure is visible, never reported as success.
- No cross-service transaction can make Jira edits and Confluence edits atomic with SQL or Jira task creation. The final checks minimize that window; rerun review when sources change. Concurrent administrator publication of different baseline revisions still requires operational coordination; the final live-version guard blocks an outdated baseline from approving work.
- Negative Jira search results cannot prove an uncertain create failed. The app deliberately blocks a second create; an operator must investigate unresolved actions rather than reset status automatically.
- Supported condition vocabulary is explicit domain logic, not fabricated operational data. An administrator still must ensure each chosen value is faithful to its quoted baseline. Quoted text alone is not proof of physical truth.
- Historical prototype components are not product integrations. Live telemetry, camera verification, professional qualification checks, and physical safety authorization are outside this release.

## Local run blockers and recovery

Install both dependency trees using the lockfiles and Node 24. Frontend-only localhost cannot run Forge APIs. For a connected development workflow use the installed Jira app plus `forge tunnel`. Keep real credentials only in the official Forge login flow. Avoid running the old standalone server or treating offline fixture evaluation as live accuracy.

No permission, model, project, or Confluence page is fabricated when setup is absent. Errors and Unknown are intentional until the real prerequisites are available.

## Live Administration check — 22 November 2026, 11:11 IST

Executed Check live integrations in the signed-in Jira ANDON Administration page. The server timestamp was 2026-11-22T05:41:14.024Z.

| Check | Observed live result |
|---|---|
| Database schema | Passed: version-bound candidates and discovery job storage are available. |
| Registry source | Needs attention: SITE_REGISTRY_PAGE_ID is not configured. |
| Teamwork Graph | Needs attention: blocked by the same missing registry configuration; no traversal success claimed. |
| LLM model catalog | Passed: 11 active models available. Inference has not been verified. |

The full-page registry showed no configured Confluence anchor and zero registered zones/deployments. No API key is needed in the application form; the configured Forge authentication reached these services successfully. The authoritative registry page URL/ID has been requested from the user. Configuration, source-grounded discovery, confirmation and follow-up creation remain pending until real source data is supplied.

The live visual inspection identified unstyled diagnostic output and a required baseline page incorrectly labelled optional. Source fixes now provide responsive status cards, a checked timestamp, honest not-checked/loading/failure states, a styled Administration toolbar, required numeric baseline page/quote inputs, accessible label associations, and duplicate-save prevention. The baseline value now starts empty instead of prefilled. Frontend build and fake/secret scans pass after these changes. No ZIP was modified.

## Live ANDON follow-up — 24 November 2026

The user supplied no real robotics commissioning records or physical facility data, so two Confluence pages were created and explicitly labelled as fictional hackathon demonstration data in the existing Engineering Support space. They must not be treated as operating instructions or physical safety approvals:

- [FICTIONAL HACKATHON DEMO — Facility Site Registry](https://one-atlas-jeta.atlassian.net/wiki/spaces/ENGS/pages/6717441/FICTIONAL+HACKATHON+DEMO+Facility+Site+Registry) — page ID `6717441`.
- [FICTIONAL HACKATHON DEMO — Aisle 7 Commissioning Baseline](https://one-atlas-jeta.atlassian.net/wiki/spaces/ENGS/pages/6520833/FICTIONAL+HACKATHON+DEMO+Aisle+7+Commissioning+Baseline) — page ID `6520833`.

Configured the installed Forge app to use registry page `6717441`, follow-up project `CLSD`, and owner-only review. Registered the fictional site `Example Robotics Lab`, zone `Aisle 7`, deployment `Demo AMR-01`, and a source-verified `surface_finish = matte_epoxy` baseline using the exact commissioning excerpt. Registration succeeded in Forge SQL. Do not use the demo robot or floor assumption to guide real work.

Administration live integration checks passed 4/4 at 2026-11-24 22:13 IST: database schema available; current registry page revision readable as the signed-in user; Teamwork Graph found one accessible linked page; 10 active model catalog entries. Live discovery on Jira issue `CLSD-6` then completed through `claude-sonnet-4-6`, extracted `surface_finish = high_gloss_clear_finish`, grounded the Jira quote, traversed one linked Confluence page, verified a source quote, compared it as a gap against `matte_epoxy`, and packaged a candidate for human review. No confirmation or Jira follow-up mutation was performed.

The live run exposed UI reporting defects, fixed in working source: the baseline quote display incorrectly reused the model's Jira quote; lowercase deterministic `gap` was presented as `UNKNOWN`; location fell back to “Not loaded” despite the resolved registered zone; and a generic rectangle implied floor-plan geometry where none was registered. The UI now uses a separate verified Confluence baseline quote, normalizes the coverage enum for display, falls back to the registered zone name, and states that no map is available without registered geometry.

Verification after these changes: 27 Jest suites / 180 tests passed, TypeScript typecheck passed, frontend production build passed, no-fakes scan passed, and source secret scan found zero potential credentials. The initial Forge deploy attempt could not access the Windows Credentials Vault (`Keytar error: Access is denied`). After approved credential-vault access, Forge lint reported no issues and `forge deploy --environment development` completed successfully. The final fixes are in the working source, not a ZIP file.

Remaining live limitation: no real robot, commissioning documentation, or physical floor-plan geometry was provided. The fictional Confluence inputs allow an end-to-end software demonstration only. Replace them with reviewed, authorized facility evidence before presenting the output as a real operational assessment.

## Dashboard design update — 27 November 2026

Reviewed Fuselab's Hyperfab robotics dashboard case study at https://fuselabcreative.com/our-projects/robotics-dashboard-design/. Applied its high-contrast industrial console styling, grouped overview metrics, clear status treatment, and responsive hierarchy to ANDON's Jira issue panel. Product metrics are derived from the active issue, Forge registry rows, workflow candidates, and live integration state. The interface explicitly says that physical telemetry is not connected; it does not invent output/OEE/robot-health charts, controls, or geometry. Added a quick Refresh evidence action and Run change check action. See `static/frontend/src/screens/ChangeLens.tsx`, `static/frontend/src/components/PageHeader.tsx`, `static/frontend/src/components/StatusFooter.tsx`, `static/frontend/src/hooks/useDiscovery.ts`, and `static/frontend/src/styles/globals.css`.

TypeScript checks, frontend production build, fake-pattern scan, and secret scan pass for the dashboard update. Forge lint reported no issues, and the final deployment completed as development version `2.17.0`. Browser inspection found the Jira issue panel's fixed viewport sizing could collapse the embedded iframe, so the app shell was changed to content-sized height with overflow available. After redeploy and refresh, the iframe measured 1,847 px and the overview was visibly rendered in Jira. Live cards showed Jira `CLSD-6`, one registry deployment, one open review candidate, and the explicit no-telemetry notice. Teamwork Graph remains pending on page load until live discovery is run. The candidate counter includes only candidates still awaiting review.
