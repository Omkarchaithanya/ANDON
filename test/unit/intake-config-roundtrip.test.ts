import { handleGetAppConfig, handleUpdateAppConfig } from '../../src/resolvers/admin.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as access from '../../src/services/access.service';

const config = new Map<string, string>();

jest.mock('../../src/db/repository', () => ({
  getAppConfig: jest.fn(async (key: string) => config.get(key) || null),
  setAppConfig: jest.fn(async (key: string, value: string) => { config.set(key, value); }),
  insertAuditLog: jest.fn(),
}));
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/access.service');

describe('Needs Review intake configuration wrapper', () => {
  beforeEach(() => {
    config.clear();
    jest.clearAllMocks();
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'admin-1', displayName: 'Admin' });
    (access.isAdministrator as jest.Mock).mockResolvedValue(true);
    (access.requireAdministrator as jest.Mock).mockResolvedValue({ accountId: 'admin-1', displayName: 'Admin' });
    (access.requireSource as jest.Mock).mockResolvedValue(undefined);
  });

  it('is off by default and round-trips the opt-in key without using the follow-up project', async () => {
    await expect(handleGetAppConfig({}, {})).resolves.toMatchObject({ needsReviewIntakeProjectKey: '' });

    await handleUpdateAppConfig({ needsReviewIntakeProjectKey: 'fac' }, {});
    expect(repository.setAppConfig).toHaveBeenCalledWith('NEEDS_REVIEW_INTAKE_PROJECT_KEY', 'FAC');
    await expect(handleGetAppConfig({}, {})).resolves.toMatchObject({ needsReviewIntakeProjectKey: 'FAC' });
  });
});
