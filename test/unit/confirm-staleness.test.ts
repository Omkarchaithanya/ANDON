import { handleConfirmRelationship } from '../../src/resolvers/confirmation.resolver';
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
import * as graph from '../../src/services/teamwork-graph.service';
let f: ReturnType<typeof reviewFixture>;
beforeEach(() => { jest.resetAllMocks(); f = reviewFixture(); configureReviewMocks(repository, auth, confluence, staleness, f); });
it('rejects a changed Jira fingerprint before claiming', async () => {
  (staleness.checkSourceStaleness as jest.Mock).mockResolvedValue({ isStale: true, currentVersion: 'changed' });
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow();
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
it('rejects a changed Confluence version before claiming', async () => {
  (confluence.getPageWithVersion as jest.Mock).mockResolvedValue({ version: 4, content: 'matte epoxy' });
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow();
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
it('rejects a newly published baseline', async () => {
  f.evidence.id = 'replacement';
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow('baseline changed');
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});

it('rejects a candidate when the baseline link disappears before confirmation', async () => {
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([]);
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow('not linked');
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});

it('rejects an unrelated Graph page instead of treating it as membership', async () => {
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: '999', title: 'Unrelated page' }]);
  await expect(handleConfirmRelationship(f.payload, { cloudId: 'cloud' })).rejects.toThrow('not linked');
  expect(repository.claimConfirmation).not.toHaveBeenCalled();
});
