import { requireAdministrator, requireIntent } from '../../src/services/access.service';
import { handleUpdateAppConfig, handleRegisterDeployment } from '../../src/resolvers/admin.resolver';
import * as auth from '../../src/services/authorization.service';
import * as repository from '../../src/db/repository';
import * as config from '../../src/services/config.service';
jest.mock('@forge/api', () => ({ __esModule: true, default: { asUser: () => ({ requestJira: mockRequest }) }, route: jest.fn() }));
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/db/repository');
jest.mock('../../src/services/config.service');
const mockRequest = jest.fn();
beforeEach(() => { jest.resetAllMocks(); (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'ordinary-user' }); mockRequest.mockResolvedValue({ ok: true, json: async () => ({ permissions: { ADMINISTER: { havePermission: false } } }) }); });
it('ordinary users cannot promote themselves through the configuration endpoint', async () => {
  await expect(handleUpdateAppConfig({ reviewerPolicy: { mode: 'configured_list', allowed_account_ids: ['ordinary-user'] } }, {})).rejects.toThrow('administrator');
  expect(config.updateConfiguration).not.toHaveBeenCalled();
});
it('ordinary users cannot create approved registry evidence', async () => {
  await expect(handleRegisterDeployment({}, {})).rejects.toThrow('administrator');
  expect(repository.insertEvidenceRevision).not.toHaveBeenCalled();
});
it('admin permission lookup failure denies access', async () => {
  mockRequest.mockRejectedValue(new Error('network failure'));
  await expect(requireAdministrator()).rejects.toThrow('administrator');
});
it('missing source permission prevents whole-object disclosure', async () => {
  (repository.getChangeIntentById as jest.Mock).mockResolvedValue({ jira_issue_id: 'private', source_quoted_text: 'private content' });
  (auth.canAccessSource as jest.Mock).mockResolvedValue(false);
  await expect(requireIntent('id', 'ordinary-user')).rejects.toThrow('permission');
});

it('history pages omit restricted evidence while preserving pagination', async () => {
  const { handleGetAssessmentHistory } = await import('../../src/resolvers/admin.resolver');
  (repository.getAllReviewDecisions as jest.Mock).mockResolvedValue(Array.from({ length: 21 }, (_, i) => ({ id: String(i), change_intent_id: 'private' })));
  (repository.getChangeIntentById as jest.Mock).mockResolvedValue({ jira_issue_id: 'private', source_quoted_text: 'restricted' });
  (auth.canAccessSource as jest.Mock).mockResolvedValue(false);
  await expect(handleGetAssessmentHistory({ offset: 20 })).resolves.toEqual({ decisions: [], nextOffset: 40 });
  expect(repository.getAllReviewDecisions).toHaveBeenCalledWith(20);
});
it('rejects invalid history offsets before querying records', async () => {
  const { handleGetAssessmentHistory } = await import('../../src/resolvers/admin.resolver');
  await expect(handleGetAssessmentHistory({ offset: -1 })).rejects.toThrow('offset');
  expect(repository.getAllReviewDecisions).not.toHaveBeenCalled();
});
