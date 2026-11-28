/**
 * Regression: Forge occasionally returns transient 502 UPSTREAM_FAILURE for
 * /rest/api/3/myself. A single hiccup must not surface as an authorization
 * failure in the evidence redline.
 */
const mockRequest = jest.fn();
jest.mock('@forge/api', () => ({
  __esModule: true,
  default: { asUser: () => ({ requestJira: mockRequest }), asApp: () => ({ requestJira: mockRequest }) },
  route: (strings: TemplateStringsArray) => strings.join(''),
}));

import { getCurrentUser } from '../../src/services/authorization.service';

const okResponse = {
  ok: true,
  status: 200,
  json: async () => ({ accountId: 'acc-1', displayName: 'Reviewer One' }),
};

describe('getCurrentUser transient retry', () => {
  beforeEach(() => mockRequest.mockReset());

  it('retries after a thrown upstream failure and succeeds', async () => {
    mockRequest
      .mockRejectedValueOnce(new Error('Forge platform failed to process runtime HTTP request - 502 - UPSTREAM_FAILURE'))
      .mockResolvedValueOnce(okResponse);
    const user = await getCurrentUser();
    expect(user.accountId).toBe('acc-1');
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('retries a 5xx response', async () => {
    mockRequest.mockResolvedValueOnce({ ok: false, status: 502 }).mockResolvedValueOnce(okResponse);
    const user = await getCurrentUser();
    expect(user.accountId).toBe('acc-1');
  });

  it('does not retry a 403 and still fails closed', async () => {
    mockRequest.mockResolvedValue({ ok: false, status: 403 });
    await expect(getCurrentUser()).rejects.toThrow(/No authenticated user context/);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('fails after exhausting attempts on repeated throws', async () => {
    mockRequest.mockRejectedValue(new Error('UPSTREAM_FAILURE'));
    await expect(getCurrentUser()).rejects.toThrow(/Failed to get current user/);
    expect(mockRequest).toHaveBeenCalledTimes(3);
  });
});
