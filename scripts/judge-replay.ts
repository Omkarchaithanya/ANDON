/** Reproducible, offline judge exercise. No tenant access, LLM calls or Jira writes. */
import { evaluateCoverage } from '../src/services/scope-comparison.service';
import { CoverageResult } from '../src/models/enums';
import type { DeclaredScope } from '../src/models/entities';

const checks = [
  { baseline: 'matte_epoxy', proposed: 'high_gloss_clear_finish', expected: CoverageResult.GAP },
  { baseline: 'matte_epoxy', proposed: 'matte_epoxy', expected: CoverageResult.COVERED },
  { baseline: null, proposed: 'high_gloss_clear_finish', expected: CoverageResult.UNKNOWN },
];
const cases = checks.map(({ baseline, proposed, expected }) => {
  const scope: DeclaredScope = {conditions: baseline ? [{attribute_name: 'surface_finish', attribute_value: baseline}] : []};
  const { result, explanation } = evaluateCoverage({attribute_name: 'surface_finish', proposed_value: proposed}, scope);
  return {baseline, proposed, expected, result, pass: result === expected, explanation};
});
console.log(JSON.stringify({environment: 'local production comparator; synthetic inputs; no external services',cases}, null, 2));
if (cases.some(c => !c.pass)) process.exitCode = 1;
