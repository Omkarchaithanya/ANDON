import { handleGetNeedsReviewInbox } from '../../src/resolvers/intake.resolver';
import * as auth from '../../src/services/authorization.service';
import * as intakeService from '../../src/services/intake.service';
import * as intakeRepository from '../../src/db/intake.repository';

jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/intake.service');
jest.mock('../../src/db/intake.repository');

describe('Needs Review intake authorization and lifecycle', () => {
  const row = (overrides: any = {}) => ({
    id: 'row-1', jira_issue_id: '10001', jira_issue_key: 'FAC-104', project_key: 'FAC',
    content_fingerprint: 'a'.repeat(64), event_revision: 'rev-1', event_timestamp: '2026-12-01T17:00:00.000Z',
    issue_state: 'In progress', lifecycle_status: 'pending', checked_by: null, checked_at: null,
    created_at: '2026-12-01T17:00:00.000Z', updated_at: '2026-12-01T17:00:00.000Z', ...overrides,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    (intakeService.getNeedsReviewIntakeProjectKey as jest.Mock).mockResolvedValue('FAC');
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'user-1', displayName: 'Reviewer' });
    (intakeRepository.listNeedsReviewIntake as jest.Mock).mockResolvedValue([row(), row({ id: 'row-2', jira_issue_id: '10002', jira_issue_key: 'FAC-105' })]);
    (auth.canAccessSource as jest.Mock).mockImplementation(async (_account: string, _type: string, id: string) => id === '10001');
  });

  it('returns no candidates when the opt-in is disabled', async () => {
    (intakeService.getNeedsReviewIntakeProjectKey as jest.Mock).mockResolvedValue('');
    await expect(handleGetNeedsReviewInbox({}, {})).resolves.toMatchObject({ enabled: false, rows: [] });
    expect(auth.getCurrentUser).not.toHaveBeenCalled();
  });

  it('checks current-user Jira access for every scanned row and omits inaccessible keys', async () => {
    const result = await handleGetNeedsReviewInbox({ limit: 25 }, {});
    expect(auth.canAccessSource).toHaveBeenCalledTimes(2);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ issueId: '10001', issueKey: 'FAC-104' });
    expect(JSON.stringify(result)).not.toContain('FAC-105');
  });

  it('returns an empty inbox without inventing candidates', async () => {
    (intakeRepository.listNeedsReviewIntake as jest.Mock).mockResolvedValue([]);
    await expect(handleGetNeedsReviewInbox({}, {})).resolves.toMatchObject({ enabled: true, rows: [], truncated: false });
  });

});
