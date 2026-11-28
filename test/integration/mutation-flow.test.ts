import { handleGetReviewPackage } from '../../src/resolvers/mutation.resolver';
import { handleGetEvidenceRedline } from '../../src/resolvers/comparison.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as confluence from '../../src/services/confluence.service';
import * as staleness from '../../src/services/staleness.service';
import * as config from '../../src/services/config.service';
import { reviewFixture, configureReviewMocks } from '../fixtures/review-workflow';
jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/staleness.service');
jest.mock('../../src/services/config.service');
beforeEach(() => { jest.resetAllMocks(); configureReviewMocks(repository, auth, confluence, staleness, reviewFixture()); (config.getValidatedConfig as jest.Mock).mockResolvedValue({ defaultFollowupProjectKey: 'ENG' }); });
it('returns the authorized current review package', async () => {
  const result = await handleGetReviewPackage({ reviewDecisionId: 'review' }, {});
  expect(result.reviewDecision.id).toBe('review');
  expect(result.proposedFollowup.description).not.toContain('matte epoxy');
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
  const result = await handleGetEvidenceRedline({ changeIntentId: 'intent' }, {});
  expect(result.deployment.id).toBe('dep');
  expect(result.isStale).toBe(false);
  expect(result.checkedAt).toBeTruthy();
});
