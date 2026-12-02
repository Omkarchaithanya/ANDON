import { handleRunDiscovery } from '../../src/resolvers/discovery.resolver';
import * as auth from '../../src/services/authorization.service';
import * as jira from '../../src/services/jira.service';
import * as jobs from '../../src/db/discovery-jobs';
import * as brain from '../../src/agent/brain';
import * as intakeRepository from '../../src/db/intake.repository';
import { computeJiraIssueFingerprint } from '../../src/utils/content-fingerprint';

jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/jira.service');
jest.mock('../../src/db/discovery-jobs');
jest.mock('../../src/agent/brain');
jest.mock('../../src/db/intake.repository');
jest.mock('../../src/services/config.service');
jest.mock('../../src/db/repository');
jest.mock('../../src/services/llm.service', () => ({
  extractChangeAttributes: jest.fn(),
  resolveActiveModel: jest.fn(),
}));
jest.mock('@forge/events', () => ({ Queue: jest.fn() }));

describe('Needs Review completion through issue-context discovery', () => {
  it('completes only after the terminal current-user pipeline result with exact fingerprint and revision', async () => {
    const issue = { id: '10001', key: 'FAC-104', fields: { summary: 'Change', description: '', updated: '2026-12-01T17:00:00.000Z' } };
    const fingerprint = computeJiraIssueFingerprint(issue.fields.summary, issue.fields.description);
    jest.resetAllMocks();
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'reviewer-1', displayName: 'Reviewer' });
    (jira.getIssue as jest.Mock).mockResolvedValue(issue);
    (jobs.readJob as jest.Mock).mockResolvedValue({ id: 'job-1', actor_id: 'reviewer-1', issue_id: '10001', fingerprint, status: 'completed', result_json: '{}' });
    (brain.executeBoundedPipeline as jest.Mock).mockResolvedValue({ status: 'UNKNOWN', stepReached: 'COMPARE', model: '', extraction: null, quoteVerified: false, linkedPageCount: 0, coverageResult: null, changeIntentId: null, reason: 'unknown' });
    (intakeRepository.completeNeedsReviewAfterDiscovery as jest.Mock).mockResolvedValue(true);

    const result = await handleRunDiscovery({ jobId: 'job-1', issueId: '10001' }, {});
    expect(result.status).toBe('UNKNOWN');
    expect(intakeRepository.completeNeedsReviewAfterDiscovery).toHaveBeenCalledWith('10001', fingerprint, '2026-12-01T17:00:00.000Z', 'reviewer-1', 'checked_unknown');

    (brain.executeBoundedPipeline as jest.Mock).mockResolvedValue({ status: 'COMPLETED', stepReached: 'PACKAGE', model: '', extraction: null, quoteVerified: true, linkedPageCount: 1, coverageResult: 'gap', changeIntentId: 'intent-1' });
    await handleRunDiscovery({ jobId: 'job-1', issueId: '10001' }, {});
    expect(intakeRepository.completeNeedsReviewAfterDiscovery).toHaveBeenLastCalledWith('10001', fingerprint, '2026-12-01T17:00:00.000Z', 'reviewer-1', 'checked');
  });
});
