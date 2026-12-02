# What If the request changed?

Evidence Redline now includes a read-only hypothetical comparison. A reviewer can type a proposed value or use the loaded baseline/request shortcuts. The control calls the existing `evaluateCoverage` resolver and displays the resolver’s result and explanation.

The request carries the loaded deployment, attribute, and (when available) `expectedEvidenceId` plus `expectedPageRevision`. The resolver still selects exactly one current evidence revision, checks the caller’s source access, and reads the current Confluence page revision. If the expected evidence or registered page revision changed, it rejects the simulation rather than comparing against a replacement baseline. Callers that omit the optional expectations retain the existing resolver contract.

Blank input is rejected in the UI and no resolver call is made. Authorization failures, stale/replaced baselines, pending state, and incomplete resolver responses are shown as non-results. The experiment has no confirm, dismiss, SQL, Jira, or review-state write path. A covered result means only that the typed value matches the registered evidence scope; it is not a safety, approval, or physical-effect conclusion.
