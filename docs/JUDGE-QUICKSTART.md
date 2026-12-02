# First-run assessment

**The tested app can distinguish a saved configuration from a ready deployment. A fresh external installation has not been verified.**

The actual Settings screen was tested locally with a mocked Forge bridge. Before diagnostics, the screen did not present the registration as verified. Once six named, successful findings were supplied, it showed readiness for that configuration. Resolver tests separately exercised the underlying checks using simulated Atlassian responses. An accessible but unrelated page, a missing registry link, or a truncated registration scan did not pass.

The historical development-site recording shows four integration checks. The revised app requires six. Neither a model listing nor a local green screen establishes a production model call, a Jira write or a fresh-site installation.

The [completed product review](JUDGE-GUIDE.md) explains the case result and the counterexample. Prerequisites, installation scope and the actual registration sequence are maintained separately in the [site owner's runbook](OWNER-FIRST-RUN.md).
