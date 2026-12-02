# Review lifecycle and source authority

ANDON is an engineering evidence-review add-on, not a robot safety certifier. Its implemented condition families are `surface_finish` and `lighting_configuration`. A `GAP` means a proposed value is outside the documented commissioned set. `COVERED` means it is in that set. Neither result proves physical safety or grants permission to carry out work.

## Incoming work

The **Needs review** inbox is opt-in. An administrator sets a dedicated Jira intake project key in Settings; a blank value leaves intake off. This key is separate from the engineering follow-up project. New native Jira issue-create and issue-update events can surface work before an ANDON candidate exists. Enabling intake does not backfill old issues.

The event handler stores issue identifiers, a one-way content fingerprint when complete event text is present, revision, event time, issue state and lifecycle metadata. It does not store descriptions or quotes in the intake table. It does not invoke Jira, Confluence, Teamwork Graph or a language model on behalf of an unattended user, and it cannot create follow-up tasks.

Intake pruning retains the newest 500 current issue rows within 30 days. Each read scans at most 50 rows before permission filtering. Duplicate events do not restart a check. A changed request returns to pending; a stale discovery result cannot clear a newer fingerprint/revision. A completed manual check is labeled checked or checked/unknown, not safe.

The global page returns only bounded inbox rows after checking the current user's access to each source issue. **Open source issue** uses the Forge host router. The reviewer then runs the existing issue-panel change check in their own user context. Incoming work is surfaced automatically; evidence assessment remains human-initiated.

## Linked registration and review

Before registration publishes a usable commissioning baseline, the backend verifies that the current configured registry directly links the selected baseline through the supported live Teamwork Graph query. It also verifies the registry's zone text and commissioning quotes. Missing links or inaccessible Graph data do not produce a successful registration. If Confluence indexing is delayed, correct the link and retry when the supported query can verify it.

A confirmed review snapshots the Jira fingerprint, the baseline page revision, the configured registry identity and revision, and direct registry-to-baseline membership. SQL site, zone and deployment associations remain **local registry context**, not evidence that Graph returned a site-to-zone-to-device traversal.

Reopening the review package rechecks its source snapshot. If source revisions or live membership cannot be verified, the historical package remains inspectable but is marked stale. A new Jira dispatch independently repeats the source and membership checks, permissions and deterministic GAP basis. Registry edits, removed links and legacy snapshots cannot authorize a new dispatch. There is no transaction spanning Atlassian services; these are current checks at each action boundary, not a guarantee that external sources can never change afterward.

## Durable handoff

The global and project history can reopen the actual review package through authorized resolvers. Where Forge supports `view.createHistory()` on these page contexts, a review-id locator restores the selected package after refresh; the server still supplies all authorized source data. Issue panels do not promise unsupported host deep links. Source buttons use Forge's router rather than guessed tenant URLs. An absent source-recorded date is shown as **No date recorded**.

A confirmed GAP can create one reference-only engineering task in the administrator-configured follow-up project. Protected Jira and Confluence excerpts are not copied to another project. The in-app package supplies the already-authorized source context and actionable links.

If creation is pending or uncertain, the interface disables a second create. **Check outcome** is a bounded reconciliation action, never another Jira create. A unique visible issue carrying the existing idempotency marker can be reconciled to the local receipt. No match, multiple matches or unavailable Jira access remain unresolved; the interface does not pretend the task was created or silently retry creation.

## Upgrade and owner release

The Forge installation/upgrade migration adds the intake table through a new named migration step, preserving existing tables and review records. Intake stays off unless the administrator opts in. Existing reviews lacking the new registry snapshot must be rediscovered and reviewed before another dispatch; already-created follow-ups remain idempotent receipts, not a reason to create again.

These source changes require an owner-authenticated Forge deployment to update an installed app. A source archive, app ID or development URL is not an external installation link. Production distribution and a separately installable Jira + Confluence site are still release prerequisites. Nothing in this document claims that the local source package has been deployed.
