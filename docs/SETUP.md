# Install ANDON for development or judging

**Judge or site administrator?** Start with the owner’s external Forge installation link and the [blank-site judge quickstart](JUDGE-QUICKSTART.md). A code repository or private issue URL is not an installation link. Judges should not run `forge register`. No synthetic seeding button is needed: two real Confluence pages, a native link, and a Jira ticket with fictional text exercise the actual integration.

**Developer?** Start in the extracted source root. Use a maintained Node 24.x release at least 24.22.1, or 22.x at least 22.23.4. The Forge backend manifest uses `nodejs24.x`. Pinning the project to these two major versions does not imply they are the only runtimes accepted by every Forge CLI release.

```sh
npm ci
npm --prefix static/frontend ci
npm run ci
npm run judge:replay
```

The replay calls the same deterministic comparator used by discovery and confirmation. It requires no tenant. Its three fictional inputs do not test Forge LLM extraction or perform writes.

For a real developer installation, use an authorized account for the Forge app in `manifest.yml` and a Jira + Confluence Cloud site. Run `forge login`, `forge lint`, `forge deploy -e development`, and then `forge install -e development`, selecting the intended site and Jira. See [INSTALL.md](INSTALL.md) for environment details. Register a **new app ID only for a separate fork**; do not replace the owner’s app identity when preparing the competition build. Never commit a token or ask a judge to supply a developer token.

On the development site, follow the [site owner’s first-run runbook](OWNER-FIRST-RUN.md) for registration and diagnostics; the [completed product review](JUDGE-GUIDE.md) records the positive and negative cases. A public submission additionally needs production deployment, external sharing, and a separate installation test. See [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/).
