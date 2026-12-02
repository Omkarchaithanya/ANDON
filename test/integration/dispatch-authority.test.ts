import { handleApproveFollowup } from '../../src/resolvers/mutation.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as confluence from '../../src/services/confluence.service';
import * as staleness from '../../src/services/staleness.service';
import * as jira from '../../src/services/jira.service';
import * as config from '../../src/services/config.service';
import * as graph from '../../src/services/teamwork-graph.service';

jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/staleness.service');
jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/services/teamwork-graph.service');

const payload = {
  reviewDecisionId: 'review',
  targetProjectKey: 'ENG',
  summary: 'client supplied summary must not be trusted',
  description: 'client supplied description must not be trusted',
};

function setup(overrides: {
  coverageResult?: string;
  reviewStatus?: string;
  coverageDetail?: unknown;
  sourceIsStale?: boolean;
  evidenceScope?: unknown;
} = {}) {
  const intent: any = {
    id: 'intent',
    jira_issue_id: '100',
    jira_issue_key: 'OPS-1',
    site_id: 'site',
    zone_id: 'zone',
    deployment_id: 'dep',
    baseline_evidence_id: 'ev',
    discovery_status: 'confirmed',
    proposed_attribute: 'surface_finish',
    proposed_value: 'high_gloss_clear_finish',
    content_fingerprint: 'fingerprint',
  };
  const deployment: any = {
    id: 'dep',
    zone_id: 'zone',
    deployment_identifier: 'Robot North',
    status: 'active',
    confluence_page_id: '200',
    owner_account_id: 'reviewer',
  };
  const evidence: any = {
    id: 'ev',
    deployment_id: 'dep',
    status: 'current',
    confluence_page_id: '200',
    confluence_page_version: 3,
    source_quoted_text: 'matte epoxy',
    declared_scope: overrides.evidenceScope ?? {
      conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }],
    },
  };
  const review: any = {
    id: 'review',
    change_intent_id: 'intent',
    deployment_id: 'dep',
    evidence_revision_id: 'ev',
    review_status: overrides.reviewStatus ?? 'confirmed_gap',
    coverage_result: overrides.coverageResult ?? 'gap',
    coverage_detail: overrides.coverageDetail ?? {
      result: 'gap',
      conditions: [{
        attribute_name: 'surface_finish',
        status: 'GAP',
        declared_value: 'matte_epoxy',
        proposed_value: 'high_gloss_clear_finish',
        detail: 'The selected baseline does not establish coverage.',
      }],
    },
    followup_creation_status: 'not_started',
    source_versions_at_review: {
      sources: [
        { source_type: 'jira_issue', source_id: '100', version: 'fingerprint', checked_at: '2026-11-21T00:00:00Z' },
        { source_type: 'confluence_page', source_id: '200', version: '3', checked_at: '2026-11-21T00:00:00Z' },
        { source_type: 'confluence_page', source_id: '300', version: '3', checked_at: '2026-11-21T00:00:00Z' },
      ],
      membership: { root_page_id: '300', target_page_id: '200', relationship: 'direct_linked_confluence_page', checked_at: '2026-11-21T00:00:00Z' },
    },
  };

  (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'reviewer', displayName: 'Reviewer' });
  (auth.canAccessSource as jest.Mock).mockResolvedValue(true);
  (auth.canApproveFollowup as jest.Mock).mockResolvedValue(true);
  (repository.getSiteById as jest.Mock).mockResolvedValue({ id: 'site', confluence_page_id: '300' });
  (repository.getChangeIntentById as jest.Mock).mockResolvedValue(intent);
  (repository.getDeploymentById as jest.Mock).mockResolvedValue(deployment);
  (repository.getEvidenceRevisionById as jest.Mock).mockResolvedValue(evidence);
  (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([evidence]);
  (repository.getReviewDecisionById as jest.Mock).mockResolvedValue(review);
  (repository.setFollowupPendingWithKey as jest.Mock).mockResolvedValue(true);
  (repository.updateReviewDecisionFollowup as jest.Mock).mockResolvedValue(undefined);
  (repository.insertAuditLog as jest.Mock).mockResolvedValue(undefined);
  (config.getValidatedConfig as jest.Mock).mockResolvedValue({ siteRegistryPageId: '300', defaultFollowupProjectKey: 'ENG' });
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: '200', title: 'Commissioning' }]);
  (staleness.checkSourceStaleness as jest.Mock).mockResolvedValue({
    isStale: overrides.sourceIsStale ?? false,
  });
  (confluence.getPageWithVersion as jest.Mock).mockResolvedValue({
    version: 3,
    content: 'Baseline applies to matte epoxy',
    title: 'Commissioning',
  });
  (jira.getTaskIssueTypeId as jest.Mock).mockResolvedValue('task-id');
  (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([]);
  (jira.createIssue as jest.Mock).mockResolvedValue({ id: 'external-id', key: 'ENG-2' });

  return { intent, evidence, review };
}

describe('server-side follow-up dispatch authority', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it.each([
    ['UNKNOWN', 'unknown', 'outcome_uncertain'],
    ['COVERED', 'covered', 'confirmed_covered'],
  ])('does not dispatch a %s review even when the client requests approval', async (_label, coverageResult, reviewStatus) => {
    setup({ coverageResult, reviewStatus });

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('Only a current');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('does not dispatch when the Jira source is stale at final approval', async () => {
    setup({ sourceIsStale: true });

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow();
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('does not dispatch a contradictory package whose stored detail says covered', async () => {
    setup({ coverageDetail: {
      result: 'gap',
      conditions: [
        { attribute_name: 'surface_finish', status: 'GAP', declared_value: 'matte_epoxy', proposed_value: 'high_gloss_clear_finish' },
        { attribute_name: 'surface_finish', status: 'MATCHED', declared_value: 'high_gloss_clear_finish', proposed_value: 'high_gloss_clear_finish' },
      ],
    } });

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('contradictory');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it.each([
    ['a valid row alongside a different proposed value for the same attribute', { result: 'gap', conditions: [
      { attribute_name: 'surface_finish', status: 'GAP', declared_value: 'matte_epoxy', proposed_value: 'high_gloss_clear_finish' },
      { attribute_name: 'surface_finish', status: 'GAP', declared_value: 'matte_epoxy', proposed_value: 'brushed_steel' },
    ] }],
    ['result-only GAP', { result: 'gap' }],
    ['GAP for another attribute', {
      result: 'gap',
      conditions: [{ attribute_name: 'payload_mass', status: 'GAP', declared_value: '100kg', proposed_value: '200kg' }],
    }],
    ['GAP for another proposed value', {
      result: 'gap',
      conditions: [{ attribute_name: 'surface_finish', status: 'GAP', declared_value: 'matte_epoxy', proposed_value: 'brushed_steel' }],
    }],
  ])('does not dispatch an unsupported %s package', async (_label, coverageDetail) => {
    setup({ coverageDetail });

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('attribute/value-bound');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('recomputes the current evidence scope before allowing a genuine gap to dispatch', async () => {
    setup();

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).resolves.toMatchObject({ success: true, issueKey: 'ENG-2' });
    expect(jira.createIssue).toHaveBeenCalledTimes(1);
  });

  it('does not dispatch after the configured registry revision changes', async () => {
    setup();
    (confluence.getPageWithVersion as jest.Mock).mockImplementation(async (pageId: string) => ({
      version: pageId === '300' ? 4 : 3,
      content: 'Baseline applies to matte epoxy',
      title: pageId === '300' ? 'Site Registry' : 'Commissioning',
    }));

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('reviewed sources are missing or changed');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('does not dispatch when the registry now links only an unrelated page', async () => {
    setup();
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: '999', title: 'Unrelated page' }]);

    await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('not linked');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });
});
