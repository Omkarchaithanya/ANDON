import { setFollowupPendingWithKey, insertReviewDecision } from '../../src/db/repository';
import { FollowupCreationStatus } from '../../src/models/enums';
const mockExecute = jest.fn();
const mockBind = jest.fn();
const mockPrepare = jest.fn();
jest.mock('@forge/sql', () => ({ sql: { prepare: (...args: any[]) => mockPrepare(...args) } }));
beforeEach(() => { jest.clearAllMocks(); mockPrepare.mockImplementation(() => ({ bindParams: mockBind, execute: mockExecute })); });
it('uses a conditional DB transition and requires exactly one affected row', async () => {
  mockExecute.mockResolvedValueOnce({ rows: { affectedRows: 1 } }).mockResolvedValueOnce({ rows: { affectedRows: 0 } });
  expect(await setFollowupPendingWithKey('review', 'key', FollowupCreationStatus.PENDING)).toBe(true);
  expect(await setFollowupPendingWithKey('review', 'key', FollowupCreationStatus.PENDING)).toBe(false);
  expect(mockPrepare.mock.calls[0][0]).toContain("followup_creation_status = 'not_started'");
});
it('fails closed on an unexpected database response shape', async () => {
  mockExecute.mockResolvedValue({ rows: [] });
  expect(await setFollowupPendingWithKey('review', 'key', FollowupCreationStatus.PENDING)).toBe(false);
});
