import { handleConfirmRelationship, handleDismissRelationship } from '../../src/resolvers/confirmation.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as confluence from '../../src/services/confluence.service';
import * as staleness from '../../src/services/staleness.service';
import { reviewFixture, configureReviewMocks } from '../fixtures/review-workflow';
jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/staleness.service');
jest.mock('../../src/services/teamwork-graph.service');
jest.mock('../../src/services/config.service');
let f: ReturnType<typeof reviewFixture>;
beforeEach(() => { jest.resetAllMocks(); f = reviewFixture(); configureReviewMocks(repository, auth, confluence, staleness, f); });
it('confirms a source-backed gap with both source revisions', async () => {
  const result: any = await handleConfirmRelationship(f.payload, { cloudId: 'cloud' });
  expect(result.coverage_result).toBe('gap');
  expect(result.source_versions_at_review.sources).toHaveLength(3);
  expect(result.source_versions_at_review.membership).toEqual(expect.objectContaining({ root_page_id: '300', target_page_id: '200' }));
  expect(repository.confirmChangeIntent).toHaveBeenCalledWith('intent', 'reviewer');
});
it('rejects a display identifier instead of the immutable ID', async () => {
  (repository.getDeploymentById as jest.Mock).mockResolvedValue(null);
  await expect(handleConfirmRelationship({ ...f.payload, deploymentId: 'Robot North' }, {})).rejects.toThrow();
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
it('rejects a client-edited value and never claims confirmation', async () => {
  await expect(handleConfirmRelationship({ ...f.payload, confirmedValue: 'matte_epoxy' }, {})).rejects.toThrow('must match');
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
it('resumes confirmation after decision persistence failed', async () => {
  (repository.insertReviewDecision as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow('storage unavailable');
  expect(f.intent.discovery_status).toBe('confirming');
  const result: any = await handleConfirmRelationship(f.payload, { cloudId: 'cloud' });
  expect(result.id).toBe('review');
  expect(f.intent.discovery_status).toBe('confirmed');
});
it('allows owner-authorized dismissal with the real deployment ID', async () => {
  await expect(handleDismissRelationship({ changeIntentId: 'intent', reason: 'Not applicable' }, {})).resolves.toEqual({ success: true });
  expect(auth.canConfirmRelationship).toHaveBeenCalledWith('reviewer', 'dep');
});
it('denies inaccessible Jira sources before mutation', async () => {
  (auth.canAccessSource as jest.Mock).mockResolvedValue(false);
  await expect(handleConfirmRelationship(f.payload, {})).rejects.toThrow('permission');
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
