import fs from 'fs';

import { computeJiraIssueFingerprint } from '../../src/utils/content-fingerprint';
import { executeBoundedPipeline } from '../../src/agent/brain';
import { evaluateCoverage } from '../../src/services/scope-comparison.service';
import * as jira from '../../src/services/jira.service';
import * as graph from '../../src/services/teamwork-graph.service';
import * as confluence from '../../src/services/confluence.service';
import * as config from '../../src/services/config.service';
import * as repository from '../../src/db/repository';

type CaseDefinition = {
  id: string;
  label: string;
  synthetic: boolean;
  issueId: string;
  issueKey: string;
  summary: string;
  proposedValue: string;
  valueQuote: string;
  linkedPages: Array<{ id: string; title: string }>;
  expectedPipeline: string;
  expectedLocalComparator: string;
};

jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/teamwork-graph.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/db/repository');
jest.mock('../../src/services/llm.service', () => ({
  extractChangeAttributes: jest.fn(),
  resolveActiveModel: jest.fn(),
}));

const jiraMock = jira as jest.Mocked<typeof jira>;
const graphMock = graph as jest.Mocked<typeof graph>;
const confluenceMock = confluence as jest.Mocked<typeof confluence>;
const configMock = config as jest.Mocked<typeof config>;
const repositoryMock = repository as jest.Mocked<typeof repository>;

const BASELINE_PAGE_ID = '6520833';
const REGISTRY_PAGE_ID = 'synthetic-registry-for-film-harness';
const BASELINE_REVISION = 1;
const DEPLOYMENT_ID = 'demo-amr-01';
const ZONE_ID = 'aisle-7';
const SITE_ID = 'fictional-example-robotics-lab';
const BASELINE_QUOTE = 'For this fictional demonstration only, the commissioning baseline assumes a matte epoxy floor finish in Aisle 7.';
const BASELINE_CONTENT = `Example Robotics Lab — Aisle 7 — Demo AMR-01 Baseline\n\n${BASELINE_QUOTE}`;
const REGISTRY_CONTENT = 'Example Robotics Lab Site Registry\n\nZone: Aisle 7\nDeployment: Demo AMR-01\nCommissioning baseline page: 6520833';
const SCOPE = {
  conditions: [{ attribute_name: 'surface_finish', attribute_value: 'matte_epoxy' }],
  configuration_id: 'Demo AMR-01',
  zone_id: ZONE_ID,
};

const CASES: CaseDefinition[] = [
  {
    id: 'FILM-CLSD-10-GAP',
    label: 'Primary historical film case',
    synthetic: false,
    issueId: 'historical-clsd-10',
    issueKey: 'CLSD-10',
    summary: 'Recoat Aisle 7 floor with high-gloss clear finish this Sunday night',
    proposedValue: 'high_gloss_clear_finish',
    valueQuote: 'high-gloss clear finish',
    linkedPages: [{ id: BASELINE_PAGE_ID, title: 'Commissioning baseline — page 6520833' }],
    expectedPipeline: 'GAP',
    expectedLocalComparator: 'GAP',
  },
  {
    id: 'SYNTH-COVERED-CONTROL',
    label: 'Synthetic covered control',
    synthetic: true,
    issueId: 'synthetic-covered-01',
    issueKey: 'SYN-COVERED-01',
    summary: 'Recoat Aisle 7 floor with matte epoxy this Sunday night',
    proposedValue: 'matte_epoxy',
    valueQuote: 'matte epoxy',
    linkedPages: [{ id: BASELINE_PAGE_ID, title: 'Commissioning baseline — page 6520833' }],
    expectedPipeline: 'COVERED',
    expectedLocalComparator: 'COVERED',
  },
  {
    id: 'SYNTH-GRAPH-MISSING',
    label: 'Synthetic graph-missing control',
    synthetic: true,
    issueId: 'synthetic-graph-missing-01',
    issueKey: 'SYN-GRAPH-01',
    summary: 'Recoat Aisle 7 floor with high-gloss clear finish this Sunday night',
    proposedValue: 'high_gloss_clear_finish',
    valueQuote: 'high-gloss clear finish',
    linkedPages: [],
    expectedPipeline: 'UNKNOWN',
    // The local comparator intentionally has no graph/source context; it still sees the same proposed value and scope.
    expectedLocalComparator: 'GAP',
  },
];

function prepareMocks(testCase: CaseDefinition) {
  jest.clearAllMocks();
  const description = '';
  const fingerprint = computeJiraIssueFingerprint(testCase.summary, description);
  jiraMock.getIssue.mockResolvedValue({
    id: testCase.issueId,
    key: testCase.issueKey,
    fields: { summary: testCase.summary, description },
  } as any);
  configMock.getValidatedConfig.mockResolvedValue({ siteRegistryPageId: REGISTRY_PAGE_ID } as any);
  graphMock.getLinkedConfluencePages.mockResolvedValue(testCase.linkedPages as any);
  confluenceMock.getPageWithVersion.mockImplementation(async (id: string) => {
    if (id === REGISTRY_PAGE_ID) return { version: 1, content: REGISTRY_CONTENT } as any;
    return { version: BASELINE_REVISION, content: BASELINE_CONTENT } as any;
  });
  repositoryMock.getSiteByConfluencePageId.mockResolvedValue({ id: SITE_ID } as any);
  repositoryMock.getZonesBySiteId.mockResolvedValue([{ id: ZONE_ID, site_id: SITE_ID, name: 'Aisle 7' }] as any);
  repositoryMock.getDeploymentsByZoneId.mockResolvedValue([{
    id: DEPLOYMENT_ID,
    zone_id: ZONE_ID,
    deployment_identifier: 'Demo AMR-01',
    status: 'active',
  }] as any);
  repositoryMock.getEvidenceRevisionsByDeploymentId.mockResolvedValue([{
    id: 'baseline-evidence-6520833-r1',
    deployment_id: DEPLOYMENT_ID,
    status: 'current',
    confluence_page_id: BASELINE_PAGE_ID,
    confluence_page_version: BASELINE_REVISION,
    source_quoted_text: BASELINE_QUOTE,
    declared_scope: SCOPE,
    metadata: { conditions: [{ attribute_name: 'surface_finish', quoted_text: BASELINE_QUOTE }] },
  }] as any);
  repositoryMock.getChangeIntentByIdempotencyKey.mockResolvedValue(null as any);
  repositoryMock.insertChangeIntent.mockImplementation(async (input: any) => ({ id: `intent-${testCase.id}`, ...input } as any));
  return {
    model: 'prepared-fixture-model',
    fingerprint,
    extraction: {
      attribute: 'surface_finish',
      currentValue: 'matte_epoxy',
      proposedValue: testCase.proposedValue,
      location: 'Aisle 7',
      timing: 'this Sunday night',
      attributeQuote: testCase.valueQuote,
      valueQuote: testCase.valueQuote,
      confidence: 1,
      reasoning: 'Prepared extraction for a deterministic no-network harness.',
    },
  } as any;
}

test('runs matching local scope and production pipeline cases with an optional local receipt', async () => {
  const rows: any[] = [];
  for (const testCase of CASES) {
    const prepared = prepareMocks(testCase);
    const local = evaluateCoverage({ attribute_name: 'surface_finish', proposed_value: testCase.proposedValue }, SCOPE);
    const pipeline = await executeBoundedPipeline(testCase.issueId, undefined, 'synthetic-cloud', prepared);
    rows.push({
      caseId: testCase.id,
      label: testCase.label,
      synthetic: testCase.synthetic,
      sharedInputs: {
        issueKey: testCase.issueKey,
        summary: testCase.summary,
        location: 'Aisle 7',
        deployment: 'Demo AMR-01',
        attribute: 'surface_finish',
        proposedValue: testCase.proposedValue,
        valueQuote: testCase.valueQuote,
        baselinePageId: BASELINE_PAGE_ID,
        baselineRevision: BASELINE_REVISION,
        baselineQuote: BASELINE_QUOTE,
        graphLinkedPages: testCase.linkedPages,
      },
      localScopeComparator: {
        result: String(local.result).toUpperCase(),
        explanation: local.explanation,
        matched: local.matched,
        unmatched: local.unmatched,
        missing: local.missing,
      },
      productionPipeline: {
        status: pipeline.status,
        stepReached: pipeline.stepReached,
        reason: pipeline.reason || null,
        model: pipeline.model,
        extraction: pipeline.extraction,
        baselineQuote: pipeline.baselineQuote || null,
        quoteVerified: pipeline.quoteVerified,
        linkedPageCount: pipeline.linkedPageCount,
        coverageResult: pipeline.coverageResult ? String(pipeline.coverageResult).toUpperCase() : null,
        changeIntentId: pipeline.changeIntentId,
      },
      expected: {
        localScopeComparator: testCase.expectedLocalComparator,
        productionPipeline: testCase.expectedPipeline,
      },
    });
  }

  const output = {
    runType: 'no-network prepared-state production harness',
    generatedAt: new Date().toISOString(),
    sourceAuthority: {
      jiraIssueKey: 'CLSD-10',
      jiraSummary: 'Recoat Aisle 7 floor with high-gloss clear finish this Sunday night',
      confluencePageId: BASELINE_PAGE_ID,
      confluenceRevision: BASELINE_REVISION,
      deployment: 'Demo AMR-01',
      baselineQuote: BASELINE_QUOTE,
    },
    caveat: 'Prepared mocks replace Forge/Jira/Confluence/Graph I/O; production pipeline logic and deterministic comparator are imported from the repository. Graph-missing control is intentionally synthetic.',
    rows,
  };
  if (process.env.ANDON_MATCHED_RECEIPT) fs.writeFileSync(process.env.ANDON_MATCHED_RECEIPT, JSON.stringify(output, null, 2) + '\n');
  const failed = rows.filter((r) => r.localScopeComparator.result !== r.expected.localScopeComparator || r.productionPipeline.coverageResult !== (r.expected.productionPipeline === 'UNKNOWN' ? null : r.expected.productionPipeline) || (r.expected.productionPipeline === 'UNKNOWN' && r.productionPipeline.status !== 'UNKNOWN'));
  expect(failed).toEqual([]);
  expect(rows[0].productionPipeline.quoteVerified).toBe(true);
  expect(rows[2].productionPipeline.reason).toContain('Graph returned nothing');
});
