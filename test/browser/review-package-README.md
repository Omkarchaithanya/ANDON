# ReviewPackage browser acceptance fixture

This development-only harness mounts the real `static/frontend/src/screens/ReviewPackage.tsx` through a local Vite bridge. The bridge returns three in-memory, permission-safe fixtures: a current GAP with a multi-value registered set (including aliases), an UNKNOWN/unavailable stale-source result, and a damaged legacy GAP missing the condition comparison. It never connects to Forge, Jira, or Confluence and never permits a write.

Run from the repository root:

```bash
ANDON_EVIDENCE_DIR=./artifacts/review-package \
python3 test/browser/review-package-acceptance.py
```

The runner writes screenshots and its JSON receipt to the selected directory. The receipt records that the actual package screen rendered, the decision basis appeared, the current GAP offered the human dispatch action while the inconclusive package did not, and no external requests or browser errors occurred.
