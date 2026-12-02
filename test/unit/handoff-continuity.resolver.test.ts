import { handleCheckFollowupOutcome, handleGetContinuityHistory } from '../../src/resolvers/handoff.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as access from '../../src/services/access.service';
import * as jira from '../../src/services/jira.service';

jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/access.service');
jest.mock('../../src/services/jira.service');

describe('read-only continuity resolver', () => {
  const intent: any = { id: 'intent-1', jira_issue_id: '100', jira_issue_key: 'OPS-4177', effective_date: null };
  const deployment: any = { id: 'dep-1', zone_id: 'zone-1', deployment_identifier: 'RB-07' };
  const evidence: any = { id: 'ev-1', confluence_page_id: '4177001', confluence_page_version: 4 };
  const review: any = { id: 'review-1', change_intent_id: 'intent-1', deployment_id: 'dep-1', evidence_revision_id: 'ev-1', followup_creation_status: 'uncertain', followup_jira_issue_key: null, coverage_result: 'gap', review_status: 'confirmed_gap', created_at: '2026-12-01T00:00:00Z' };

  beforeEach(() => {
    jest.resetAllMocks();
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'reviewer-1' });
    (auth.canApproveFollowup as jest.Mock).mockResolvedValue(true);
    (access.requireIntent as jest.Mock).mockResolvedValue(intent);
    (access.requireDeployment as jest.Mock).mockResolvedValue(deployment);
    (access.requireEvidence as jest.Mock).mockResolvedValue(undefined);
    (repository.getReviewDecisionById as jest.Mock).mockResolvedValue(review);
    (repository.getEvidenceRevisionById as jest.Mock).mockResolvedValue(evidence);
    (repository.getZoneById as jest.Mock).mockResolvedValue({ id: 'zone-1', name: 'Aisle 7' });
    (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([]);
    (jira.getIssue as jest.Mock).mockResolvedValue({ fields: { duedate: null } });
    (repository.updateReviewDecisionFollowup as jest.Mock).mockResolvedValue(undefined);
  });

  it('returns uncertain with an explicit no-second-create guard when no marker match is visible', async () => {
    const result = await handleCheckFollowupOutcome({ reviewDecisionId: 'review-1' }, {});
    expect(result).toMatchObject({ status: 'uncertain', readOnly: true, noSecondCreate: true });
    expect(repository.getReviewDecisionById).toHaveBeenCalledWith('review-1');
    expect(jira.findIssuesByLabel).toHaveBeenCalledTimes(1);
    expect(repository.updateReviewDecisionFollowup).not.toHaveBeenCalled();
    expect(repository.resolveUncertainAction).not.toHaveBeenCalled();
    expect(repository.markFollowupUncertain).not.toHaveBeenCalled();
  });

  it('reconciles exactly one visible marker match without creating a Jira issue', async () => {
    (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([{ id: 'jira-1', key: 'ENG-4177' }]);
    const result = await handleCheckFollowupOutcome({ reviewDecisionId: 'review-1' }, {});
    expect(result).toMatchObject({ status: 'created', issueKey: 'ENG-4177', duplicate: true, reconciled: true, readOnly: true });
    expect(repository.updateReviewDecisionFollowup).toHaveBeenCalledWith('review-1', 'jira-1', 'ENG-4177', 'created');
    expect((jira as any).createIssue).not.toHaveBeenCalled();
  });

  it('keeps an ambiguous marker match unresolved and does not update or create', async () => {
    (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([{ id: 'jira-1', key: 'ENG-1' }, { id: 'jira-2', key: 'ENG-2' }]);
    const result = await handleCheckFollowupOutcome({ reviewDecisionId: 'review-1' }, {});
    expect(result).toMatchObject({ status: 'uncertain', readOnly: true, noSecondCreate: true });
    expect(result.unresolvedReason).toContain('Multiple');
    expect(repository.updateReviewDecisionFollowup).not.toHaveBeenCalled();
    expect((jira as any).createIssue).not.toHaveBeenCalled();
  });

  it('returns source-backed history identity and an explicit missing date', async () => {
    (repository.getAllReviewDecisions as jest.Mock).mockResolvedValue([review]);
    const result = await handleGetContinuityHistory({ offset: 0 }, {});
    expect(result.decisions).toEqual([expect.objectContaining({ originalRequestKey: 'OPS-4177', recordedDueDate: null, followupStatus: 'uncertain' })]);
  });

  it('uses a direct authorized Jira due date when present, never effective_date', async () => {
    (repository.getAllReviewDecisions as jest.Mock).mockResolvedValue([review]);
    (jira.getIssue as jest.Mock).mockResolvedValue({ fields: { duedate: '2026-12-04' } });
    const result = await handleGetContinuityHistory({ offset: 0 }, {});
    expect(result.decisions[0].recordedDueDate).toBe('2026-12-04');
  });

  it('does not disclose a restricted history record', async () => {
    (repository.getAllReviewDecisions as jest.Mock).mockResolvedValue([review]);
    (access.requireIntent as jest.Mock).mockRejectedValue(new Error('denied'));
    const result = await handleGetContinuityHistory({ offset: 0 }, {});
    expect(result.decisions).toEqual([]);
  });
});
