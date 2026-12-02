import { handleGetReviewPackage } from '../../src/resolvers/mutation.resolver';
import { handleGetEvidenceRedline } from '../../src/resolvers/comparison.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as confluence from '../../src/services/confluence.service';
import * as staleness from '../../src/services/staleness.service';
import * as config from '../../src/services/config.service';
import * as jira from '../../src/services/jira.service';
import { reviewFixture, configureReviewMocks } from '../fixtures/review-workflow';
jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/staleness.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/services/teamwork-graph.service');
jest.mock('../../src/services/jira.service');
beforeEach(() => { jest.resetAllMocks(); configureReviewMocks(repository, auth, confluence, staleness, reviewFixture()); (config.getValidatedConfig as jest.Mock).mockResolvedValue({ siteRegistryPageId: '300', defaultFollowupProjectKey: 'ENG' }); (jira.getIssue as jest.Mock).mockResolvedValue({ fields: { duedate: null } }); });
it('returns the authorized current review package', async () => {
  const result = await handleGetReviewPackage({ reviewDecisionId: 'review' }, { cloudId: 'cloud' });
  expect(result.reviewDecision.id).toBe('review');
  expect(result.proposedFollowup.description).not.toContain('matte epoxy');
  expect(result.sourceState).toBe('CURRENT');
  expect(result.recordedDueDate).toBeNull();
  expect(confluence.getPageWithVersion).toHaveBeenCalledWith('300');
});
it('denies the entire package if a source permission was revoked', async () => {
  (auth.canAccessSource as jest.Mock).mockImplementation(async (_actor, _type, id) => id !== '200');
  await expect(handleGetReviewPackage({ reviewDecisionId: 'review' }, {})).rejects.toThrow('permission');
});
it('denies redline rather than leaking condition rows after revocation', async () => {
  (auth.canAccessSource as jest.Mock).mockImplementation(async (_actor, _type, id) => id !== '200');
  await expect(handleGetEvidenceRedline({ changeIntentId: 'intent' }, {})).rejects.toThrow('permission');
});
it('returns actual deployment ID and checked-at status', async () => {
  const result = await handleGetEvidenceRedline({ changeIntentId: 'intent' }, { cloudId: 'cloud' });
  expect(result.deployment.id).toBe('dep');
  expect(result.isStale).toBe(false);
  expect(result.checkedAt).toBeTruthy();
  expect(result.graphContext.provenance.membership).toEqual(expect.objectContaining({ root_page_id: '300', target_page_id: '200' }));
  expect(result.graphContext.localContextIsGraphVerified).toBe(false);
});
