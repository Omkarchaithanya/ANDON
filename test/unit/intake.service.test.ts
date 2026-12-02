import { ingestJiraEvent } from '../../src/services/intake.service';
import * as configService from '../../src/services/config.service';
import * as intakeRepository from '../../src/db/intake.repository';

jest.mock('../../src/services/config.service');
jest.mock('../../src/db/intake.repository');

describe('bounded native Jira intake', () => {
  const event = (overrides: any = {}) => ({
    timestamp: '2026-12-01T17:00:00.000Z',
    issue: {
      id: '10001', key: 'FAC-104',
      fields: { project: { key: 'FAC' }, summary: 'Change', description: { type: 'doc', content: [] }, status: { name: 'In progress' }, updated: '2026-12-01T17:00:00.000Z' },
    },
    ...overrides,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    (configService.getNeedsReviewIntakeProjectKey as jest.Mock).mockResolvedValue('FAC');
    (intakeRepository.upsertNeedsReviewIntakeEvent as jest.Mock).mockResolvedValue({ changed: true, duplicate: false, row: {} });
  });

  it('keeps intake disabled when no project is opted in', async () => {
    (configService.getNeedsReviewIntakeProjectKey as jest.Mock).mockResolvedValue('');
    await expect(ingestJiraEvent(event())).resolves.toMatchObject({ accepted: false, reason: 'disabled' });
    expect(intakeRepository.upsertNeedsReviewIntakeEvent).not.toHaveBeenCalled();
  });

  it('ignores events outside the configured project', async () => {
    await expect(ingestJiraEvent(event({ issue: { ...event().issue, fields: { ...event().issue.fields, project: { key: 'ENG' } } } }))).resolves.toMatchObject({ accepted: false, reason: 'outside_project' });
    expect(intakeRepository.upsertNeedsReviewIntakeEvent).not.toHaveBeenCalled();
  });

  it('does not create a row from incomplete native event metadata', async () => {
    await expect(ingestJiraEvent({ issue: { fields: { project: { key: 'FAC' } } } })).resolves.toMatchObject({ accepted: false, reason: 'incomplete_event' });
    expect(intakeRepository.upsertNeedsReviewIntakeEvent).not.toHaveBeenCalled();
  });

  it('persists only identifiers, state, timestamp, revision, and a fingerprint—not issue text', async () => {
    await ingestJiraEvent(event());
    const input = (intakeRepository.upsertNeedsReviewIntakeEvent as jest.Mock).mock.calls[0][0];
    expect(input).toMatchObject({ jiraIssueId: '10001', jiraIssueKey: 'FAC-104', projectKey: 'FAC', eventTimestamp: '2026-12-01T17:00:00.000Z', issueState: 'In progress' });
    expect(input.contentFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(input)).not.toContain('Change');
    expect(JSON.stringify(input)).not.toContain('description');
  });

  it('keeps an empty summary payload fingerprintless rather than resurrecting a candidate', async () => {
    await ingestJiraEvent(event({ issue: { ...event().issue, fields: { ...event().issue.fields, summary: '', description: '' } } }));
    const input = (intakeRepository.upsertNeedsReviewIntakeEvent as jest.Mock).mock.calls[0][0];
    expect(input.contentFingerprint).toBeNull();
  });

  it('surfaces repository duplicate and changed outcomes without making remote calls', async () => {
    (intakeRepository.upsertNeedsReviewIntakeEvent as jest.Mock).mockResolvedValueOnce({ changed: false, duplicate: true, row: {} });
    await expect(ingestJiraEvent(event())).resolves.toMatchObject({ accepted: true, duplicate: true, changed: false });
    (intakeRepository.upsertNeedsReviewIntakeEvent as jest.Mock).mockResolvedValueOnce({ changed: true, duplicate: false, row: {} });
    await expect(ingestJiraEvent(event({ timestamp: '2026-12-01T18:00:00.000Z' }))).resolves.toMatchObject({ accepted: true, duplicate: false, changed: true });
  });
});
