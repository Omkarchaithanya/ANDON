import { handleApproveFollowup } from '../../src/resolvers/mutation.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as confluence from '../../src/services/confluence.service';
import * as staleness from '../../src/services/staleness.service';
import * as jira from '../../src/services/jira.service';
import * as config from '../../src/services/config.service';
import { reviewFixture, configureReviewMocks } from '../fixtures/review-workflow';
jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/staleness.service');
jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/services/teamwork-graph.service');
let f: ReturnType<typeof reviewFixture>;
const payload = { reviewDecisionId: 'review', targetProjectKey: 'ENG', description: 'private excerpt', summary: 'private title' };
beforeEach(() => {
  jest.resetAllMocks(); f = reviewFixture(); f.intent.discovery_status = 'confirmed';
  configureReviewMocks(repository, auth, confluence, staleness, f);
  (config.getValidatedConfig as jest.Mock).mockResolvedValue({ siteRegistryPageId: '300', defaultFollowupProjectKey: 'ENG' });
  (jira.getTaskIssueTypeId as jest.Mock).mockResolvedValue('task-id');
  (jira.createIssue as jest.Mock).mockResolvedValue({ id: 'external-id', key: 'ENG-2' });
  (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([]);
  (repository.setFollowupPendingWithKey as jest.Mock).mockImplementation(async () => {
    if (f.review.followup_creation_status !== 'not_started') return false;
    f.review.followup_creation_status = 'pending'; return true;
  });
  (repository.updateReviewDecisionFollowup as jest.Mock).mockImplementation(async (_id, issueId, issueKey) => {
    Object.assign(f.review, { followup_creation_status: 'created', followup_jira_issue_id: issueId, followup_jira_issue_key: issueKey });
  });
  (repository.markFollowupUncertain as jest.Mock).mockImplementation(async () => { f.review.followup_creation_status = 'uncertain'; });
});
it('claims durably before one external mutation and sends no client excerpts', async () => {
  await handleApproveFollowup(payload, { cloudId: 'cloud' });
  expect(jira.createIssue).toHaveBeenCalledTimes(1);
  expect((repository.setFollowupPendingWithKey as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan((jira.createIssue as jest.Mock).mock.invocationCallOrder[0]);
  expect((jira.createIssue as jest.Mock).mock.calls[0][0].description).not.toContain('private excerpt');
});
it('concurrent requests create at most one issue', async () => {
  await Promise.allSettled([handleApproveFollowup(payload, { cloudId: 'cloud' }), handleApproveFollowup(payload, { cloudId: 'cloud' })]);
  expect(jira.createIssue).toHaveBeenCalledTimes(1);
});
it('replaying CREATED returns existing issue without creating again', async () => {
  Object.assign(f.review, { followup_creation_status: 'created', followup_jira_issue_id: 'external-id', followup_jira_issue_key: 'ENG-2' });
  const result = await handleApproveFollowup(payload, { cloudId: 'cloud' });
  expect(result.duplicate).toBe(true); expect(jira.createIssue).not.toHaveBeenCalled();
});
it('does not re-create after an ambiguous timeout', async () => {
  (jira.createIssue as jest.Mock).mockRejectedValueOnce(new Error('response lost'));
  await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('response lost');
  await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('uncertain');
  expect(jira.createIssue).toHaveBeenCalledTimes(1);
});
it('reconciles a remotely accepted issue from its marker', async () => {
  f.review.followup_creation_status = 'uncertain';
  (jira.findIssuesByLabel as jest.Mock).mockResolvedValue([{ id: 'external-id', key: 'ENG-2' }]);
  expect((await handleApproveFollowup(payload, { cloudId: 'cloud' })).issueKey).toBe('ENG-2');
  expect(jira.createIssue).not.toHaveBeenCalled();
});
it('audit failure cannot change created state to uncertain', async () => {
  (repository.insertAuditLog as jest.Mock).mockRejectedValue(new Error('audit down'));
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  try { await handleApproveFollowup(payload, { cloudId: 'cloud' }); expect(repository.markFollowupUncertain).not.toHaveBeenCalled(); } finally { spy.mockRestore(); }
});
it('rejects stale Jira at final approval', async () => {
  (staleness.checkSourceStaleness as jest.Mock).mockResolvedValue({ isStale: true });
  await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow();
  expect(jira.createIssue).not.toHaveBeenCalled();
});
it('cannot create work for a covered decision', async () => {
  f.review.coverage_result = 'covered'; f.review.review_status = 'confirmed_covered';
  await expect(handleApproveFollowup(payload, { cloudId: 'cloud' })).rejects.toThrow('Only a current');
  expect(jira.createIssue).not.toHaveBeenCalled();
});
