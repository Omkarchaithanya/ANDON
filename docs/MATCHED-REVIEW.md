# Matched review regression

The recorded fictional request CLSD-10 proposes a `high-gloss clear finish` in Aisle 7. Its source pair is Demo AMR-01’s commissioning baseline, Confluence `6520833` revision `1`, which says: “For this fictional demonstration only, the commissioning baseline assumes a matte epoxy floor finish in Aisle 7.” A desk reconstruction and a prepared local replay reach the same conclusion: `GAP` in documented coverage, not a physical-risk judgment. The separate historical Jira recording shows CLSD-11 after authorized dispatch; the local replay does not make that write.

`test/integration/matched-review.test.ts` calls the actual `executeBoundedPipeline` and `evaluateCoverage` implementations. Jira, Confluence, SQL, Graph, and model extraction use fixed test adapters. The primary fixture reproduces the recorded values, not a live tenant request. A synthetic matte-on-matte control completes with `COVERED`. A second control retains gloss and the matte scope but removes the Graph relationship. A value-only comparison can still return `GAP`; the full pipeline stops at `CONTEXT`, returns `UNKNOWN`, and does not create a candidate.

The suite runs in `npm run ci`. For a focused maintainer run after installing the locked dependencies:

```sh
npm test -- --runInBand --runTestsByPath test/integration/matched-review.test.ts
```

Set `ANDON_MATCHED_RECEIPT` to an existing writable directory’s output filename if a JSON receipt is needed. The default run writes no receipt. No Forge login or tenant writes are required. Test runtime is not a measure of time saved by a human reviewer.
