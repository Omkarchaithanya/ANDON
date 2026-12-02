import {
  completeNeedsReviewAfterDiscovery,
  INTAKE_MAX_ROWS,
  INTAKE_RETENTION_DAYS,
  upsertNeedsReviewIntakeEvent,
  pruneNeedsReviewIntake,
} from '../../src/db/intake.repository';

const mockExecute = jest.fn();
const mockBind = jest.fn();
const mockPrepare = jest.fn();
jest.mock('@forge/sql', () => ({ sql: { prepare: (...args: any[]) => mockPrepare(...args) } }));

const existing = {
  id: 'row-1', jira_issue_id: '10001', jira_issue_key: 'FAC-104', project_key: 'FAC',
  content_fingerprint: 'a'.repeat(64), event_revision: 'rev-1', event_timestamp: '2026-12-01T17:00:00.000Z',
  issue_state: 'In progress', lifecycle_status: 'checked', checked_by: 'reviewer-1', checked_at: '2026-12-01T17:30:00.000Z',
  created_at: '2026-12-01T17:00:00.000Z', updated_at: '2026-12-01T17:30:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPrepare.mockImplementation(() => ({ bindParams: mockBind, execute: mockExecute }));
});

test('retention policy is finite and same-fingerprint newer events refresh metadata without reopening review', async () => {
  expect(INTAKE_RETENTION_DAYS).toBe(30);
  expect(INTAKE_MAX_ROWS).toBe(500);
  mockExecute
    .mockResolvedValueOnce({ rows: [existing] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } })
    .mockResolvedValueOnce({ rows: [{ ...existing, event_revision: 'rev-2', event_timestamp: '2026-12-01T18:00:00.000Z', issue_state: 'Done' }] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } })
    .mockResolvedValueOnce({ rows: [] });

  const result = await upsertNeedsReviewIntakeEvent({
    jiraIssueId: '10001', jiraIssueKey: 'FAC-104', projectKey: 'FAC', contentFingerprint: existing.content_fingerprint,
    eventRevision: 'rev-2', eventTimestamp: '2026-12-01T18:00:00.000Z', issueState: 'Done',
  });
  expect(result).toMatchObject({ changed: true, duplicate: false, row: { lifecycle_status: 'checked', event_revision: 'rev-2' } });
  expect(mockPrepare.mock.calls[1][0]).toContain('COALESCE');
  expect(mockPrepare.mock.calls[1][0]).toContain('event_timestamp <= ?');
  expect(mockPrepare.mock.calls[1][0]).toContain('content_fingerprint = ?');
  expect(mockPrepare.mock.calls[1][0]).toContain('event_revision = ?');
  expect(mockPrepare.mock.calls[3][0]).toContain('DELETE FROM needs_review_intake');
});

test('a concurrent newer row causes one reread and one CAS reapply, never an older overwrite', async () => {
  const newer = { ...existing, content_fingerprint: 'b'.repeat(64), event_revision: 'rev-2', event_timestamp: '2026-12-01T18:00:00.000Z' };
  mockExecute
    .mockResolvedValueOnce({ rows: [existing] })
    .mockResolvedValueOnce({ rows: { affectedRows: 0 } })
    .mockResolvedValueOnce({ rows: [newer] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } })
    .mockResolvedValueOnce({ rows: [{ ...newer, content_fingerprint: 'c'.repeat(64), event_revision: 'rev-3', event_timestamp: '2026-12-01T19:00:00.000Z', lifecycle_status: 'pending' }] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } })
    .mockResolvedValueOnce({ rows: [] });

  const result = await upsertNeedsReviewIntakeEvent({
    jiraIssueId: '10001', jiraIssueKey: 'FAC-104', projectKey: 'FAC', contentFingerprint: 'c'.repeat(64),
    eventRevision: 'rev-3', eventTimestamp: '2026-12-01T19:00:00.000Z', issueState: 'Done',
  });
  expect(result.row.event_revision).toBe('rev-3');
  expect(mockPrepare.mock.calls[1][0]).toContain('event_timestamp <= ?');
  expect(mockPrepare.mock.calls[3][0]).toContain('event_timestamp <= ?');
});

test('a newly inserted event is not its own duplicate and always enforces retention', async () => {
  const inserted = { ...existing, lifecycle_status: 'pending', checked_by: null, checked_at: null };
  mockExecute
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } })
    .mockResolvedValueOnce({ rows: [inserted] })
    .mockResolvedValueOnce({ rows: { affectedRows: 0 } })
    .mockResolvedValueOnce({ rows: [] });
  const result = await upsertNeedsReviewIntakeEvent({
    jiraIssueId: '10001', jiraIssueKey: 'FAC-104', projectKey: 'FAC', contentFingerprint: existing.content_fingerprint,
    eventRevision: existing.event_revision, eventTimestamp: existing.event_timestamp, issueState: 'In progress',
  });
  expect(result).toMatchObject({ changed: true, duplicate: false });
  expect(mockPrepare.mock.calls[3][0]).toContain('DELETE FROM needs_review_intake');
  expect(mockPrepare.mock.calls[4][0]).toContain('LIMIT 501');
});

test('one bounded retention scan removes all rows older than the 500-row boundary', async () => {
  const rows = Array.from({ length: 501 }, (_, index) => ({ id: `row-${index}`, event_timestamp: existing.event_timestamp }));
  mockExecute.mockResolvedValueOnce({ rows: { affectedRows: 0 } })
    .mockResolvedValueOnce({ rows })
    .mockResolvedValueOnce({ rows: { affectedRows: 12 } });
  await pruneNeedsReviewIntake(new Date('2026-12-01T18:00:00.000Z'));
  expect(mockPrepare.mock.calls[1][0]).toContain('LIMIT 501');
  expect(mockPrepare.mock.calls[2][0]).toContain('event_timestamp < ? OR (event_timestamp = ? AND id <= ?)');
  expect(mockBind.mock.calls[1]).toEqual([existing.event_timestamp, existing.event_timestamp, 'row-500']);
});

test('terminal completion requires exact fingerprint and revision and uses requested lifecycle', async () => {
  mockExecute
    .mockResolvedValueOnce({ rows: [existing] })
    .mockResolvedValueOnce({ rows: { affectedRows: 1 } });
  await expect(completeNeedsReviewAfterDiscovery('10001', existing.content_fingerprint, 'rev-1', 'reviewer-1', 'checked_unknown')).resolves.toBe(true);
  expect(mockPrepare.mock.calls[1][0]).toContain('event_revision');
  expect(mockPrepare.mock.calls[1][0]).toContain("lifecycle_status = 'pending'");
});
