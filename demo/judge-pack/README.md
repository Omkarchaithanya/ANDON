# ANDON judge pack

These Markdown files are **non-executable example text** for a blank-site judge rehearsal. They are not imported by the app, do not seed Forge SQL, and do not contain credentials or a distribution link.

- `registry-page.md` — copyable Confluence site-registry content;
- `commissioning-baseline.md` — copyable Confluence commissioning content and exact source quote;
- `jira-inputs.md` — positive, control, negative, unknown-zone, unsupported-value, and stale-source Jira examples.

Replace every `<ACTUAL_...>` placeholder with a value read from the judge's own site. In particular, use real numeric Confluence page IDs, a real existing Jira project key, and a real reviewer account ID only inside the private test site. Create the registry-to-baseline relationship with Confluence's native link picker so Teamwork Graph can traverse it.

All names and records in this pack are explicitly fictional. They are examples to exercise source verification and deterministic coverage comparison against real Atlassian services.
