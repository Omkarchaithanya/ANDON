import { handleGetReviewPackage } from '../../src/resolvers/mutation.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as access from '../../src/services/access.service';
import * as config from '../../src/services/config.service';
import * as integrity from '../../src/services/review-integrity.service';
import * as jira from '../../src/services/jira.service';
import { SourceType } from '../../src/models/enums';

jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/access.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/review-integrity.service', () => ({
  ...jest.requireActual('../../src/services/review-integrity.service'),
  verifyReviewSources: jest.fn(),
}));

const current: any = {
  sources: [
    { source_type: SourceType.JIRA_ISSUE, source_id: '100', version: 'fingerprint', checked_at: '2026-12-01T00:00:00Z' },
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: '200', version: '3', checked_at: '2026-12-01T00:00:00Z' },
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: '300', version: '7', checked_at: '2026-12-01T00:00:00Z' },
  ],
  membership: { root_page_id: '300', target_page_id: '200', relationship: 'direct_linked_confluence_page', checked_at: '2026-12-01T00:00:00Z' },
};
let review: any;

describe('durable review reopening revalidates current source authority', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    review = { id: 'review-1', change_intent_id: 'intent-1', deployment_id: 'dep-1', evidence_revision_id: 'ev-1',
      review_status: 'confirmed_gap', coverage_detail: { result: 'GAP', conditions: [] }, source_versions_at_review: current };
    (repository.getReviewDecisionById as jest.Mock).mockImplementation(async () => review);
    (repository.getEvidenceRevisionById as jest.Mock).mockResolvedValue({ id: 'ev-1', status: 'current', metadata: {}, declared_scope: { conditions: [] } });
    (repository.getZoneById as jest.Mock).mockResolvedValue({ name: 'Aisle 7' });
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'reviewer-1' });
    (access.requireIntent as jest.Mock).mockResolvedValue({ id: 'intent-1', jira_issue_id: '100', jira_issue_key: 'OPS-1', proposed_attribute: 'surface_finish' });
    (access.requireDeployment as jest.Mock).mockResolvedValue({ id: 'dep-1', zone_id: 'zone-1' });
    (access.requireEvidence as jest.Mock).mockResolvedValue(undefined);
    (config.getValidatedConfig as jest.Mock).mockResolvedValue({ defaultFollowupProjectKey: 'ENG' });
    (jira.getIssue as jest.Mock).mockResolvedValue({ fields: { duedate: null } });
    (integrity.verifyReviewSources as jest.Mock).mockResolvedValue(current);
  });

  it('reopens a matching package via current-user authorization and live cloud context', async () => {
    const response = await handleGetReviewPackage({ reviewDecisionId: 'review-1' }, { cloudId: 'cloud-1' });
    expect(response.sourceState).toBe('CURRENT');
    expect(access.requireIntent).toHaveBeenCalledWith('intent-1', 'reviewer-1');
    expect(integrity.verifyReviewSources).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'cloud-1');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('keeps the historical package inspectable but stale when the registry link disappears', async () => {
    (integrity.verifyReviewSources as jest.Mock).mockRejectedValue(new Error('No accessible live registry link'));
    const response = await handleGetReviewPackage({ reviewDecisionId: 'review-1' }, { cloudId: 'cloud-1' });
    expect(response.sourceState).toBe('STALE');
    expect(response.sourceStateReason).toContain('Rediscover');
    expect(response.reviewDecision.id).toBe('review-1');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('does not label a legacy two-source review current', async () => {
    review.source_versions_at_review = { sources: current.sources.slice(0, 2) };
    const response = await handleGetReviewPackage({ reviewDecisionId: 'review-1' }, { cloudId: 'cloud-1' });
    expect(response.sourceState).toBe('STALE');
    expect(jira.createIssue).not.toHaveBeenCalled();
  });

  it('returns only the actual Jira due-date field, not model-extracted timing', async () => {
    (access.requireIntent as jest.Mock).mockResolvedValue({ id: 'intent-1', jira_issue_id: '100', effective_date: 'next Saturday' });
    const absent = await handleGetReviewPackage({ reviewDecisionId: 'review-1' }, {});
    expect(absent.recordedDueDate).toBeNull();
    (jira.getIssue as jest.Mock).mockResolvedValue({ fields: { duedate: '2026-12-05' } });
    const recorded = await handleGetReviewPackage({ reviewDecisionId: 'review-1' }, {});
    expect(recorded.recordedDueDate).toBe('2026-12-05');
  });

  it('denies reopening when source authorization is lost', async () => {
    (access.requireEvidence as jest.Mock).mockRejectedValueOnce(new Error('Permission denied'));
    await expect(handleGetReviewPackage({ reviewDecisionId: 'review-1' }, {})).rejects.toThrow('Permission denied');
    expect(integrity.verifyReviewSources).not.toHaveBeenCalled();
    expect(jira.createIssue).not.toHaveBeenCalled();
  });
});
