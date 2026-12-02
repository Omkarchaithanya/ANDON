const mockRequestTeamworkGraph = jest.fn();

jest.mock('@forge/api', () => ({
  __esModule: true,
  default: {
    asUser: () => ({ requestTeamworkGraph: mockRequestTeamworkGraph }),
  },
}));

import {
  buildConfluencePageAri,
  discoverGraphContext,
  getLinkedConfluencePages,
} from '../../src/services/teamwork-graph.service';
import { ExternalApiError, PermissionDeniedError, ValidationError } from '../../src/utils/errors';

function graphResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

function linkedPageBody(
  edges: Array<{ node: { id: string; title?: string } | null }>,
  hasNextPage = false,
  endCursor: string | null = null,
) {
  return {
    data: {
      confluencePageLinkedConfluencePages: {
        edges,
        pageInfo: { hasNextPage, endCursor },
      },
    },
  };
}

describe('Teamwork Graph judge regressions', () => {
  beforeEach(() => {
    mockRequestTeamworkGraph.mockReset();
  });

  it('requires a same-site cloud ID for page ARIs and rejects cross-site input', () => {
    expect(buildConfluencePageAri('123', 'cloud-a')).toBe('ari:cloud:confluence:cloud-a:page/123');
    expect(buildConfluencePageAri('ari:cloud:confluence:cloud-a:page/123', 'cloud-a'))
      .toBe('ari:cloud:confluence:cloud-a:page/123');
    expect(() => buildConfluencePageAri('ari:cloud:confluence:cloud-b:page/123', 'cloud-a'))
      .toThrow(ValidationError);
    expect(() => buildConfluencePageAri('ari:cloud:jira:cloud-a:issue/123', 'cloud-a'))
      .toThrow(ValidationError);
    expect(() => buildConfluencePageAri('123')).toThrow(ValidationError);
  });

  it('follows a valid cursor and returns pages from every page', async () => {
    mockRequestTeamworkGraph
      .mockResolvedValueOnce(graphResponse(linkedPageBody([
        { node: { id: 'ari:cloud:confluence:cloud-a:page/101', title: 'Registry' } },
      ], true, 'cursor-1')))
      .mockResolvedValueOnce(graphResponse(linkedPageBody([
        { node: { id: 'ari:cloud:confluence:cloud-a:page/102', title: 'Baseline' } },
      ])));

    await expect(getLinkedConfluencePages('100', 'cloud-a')).resolves.toEqual([
      { id: '101', title: 'Registry' },
      { id: '102', title: 'Baseline' },
    ]);
    expect(mockRequestTeamworkGraph).toHaveBeenCalledTimes(2);
    expect(mockRequestTeamworkGraph.mock.calls[1][1]).toEqual(expect.objectContaining({
      id: 'ari:cloud:confluence:cloud-a:page/100',
      first: 25,
      after: 'cursor-1',
    }));
  });

  it('fails closed when Graph returns a next page without an advancing cursor', async () => {
    mockRequestTeamworkGraph.mockResolvedValue(graphResponse(linkedPageBody([], true, null)));

    await expect(getLinkedConfluencePages('100', 'cloud-a')).rejects.toThrow(ExternalApiError);
    expect(mockRequestTeamworkGraph).toHaveBeenCalledTimes(1);
  });

  it('distinguishes a valid empty relationship from a malformed missing connection', async () => {
    mockRequestTeamworkGraph.mockResolvedValueOnce(graphResponse(linkedPageBody([])));
    await expect(getLinkedConfluencePages('100', 'cloud-a')).resolves.toEqual([]);

    mockRequestTeamworkGraph.mockResolvedValueOnce(graphResponse({ data: {} }));
    await expect(getLinkedConfluencePages('100', 'cloud-a')).rejects.toThrow(ExternalApiError);
  });

  it('preserves current-user denial instead of converting it to a generic API failure', async () => {
    mockRequestTeamworkGraph.mockResolvedValue(graphResponse({ errors: [{ message: 'forbidden' }] }, 403));

    await expect(getLinkedConfluencePages('100', 'cloud-a')).rejects.toThrow(PermissionDeniedError);
  });

  it('does not turn owner denial into an empty owner list or registry fallback', async () => {
    mockRequestTeamworkGraph
      .mockResolvedValueOnce(graphResponse(linkedPageBody([])))
      .mockResolvedValueOnce(graphResponse({ data: {} }, 403));

    await expect(discoverGraphContext('100', 'cloud-a')).rejects.toThrow(PermissionDeniedError);
    expect(mockRequestTeamworkGraph).toHaveBeenCalledTimes(2);
  });
});
