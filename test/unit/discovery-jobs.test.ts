import { handleRunDiscovery } from '../../src/resolvers/discovery.resolver';
import { processQueueEvent } from '../../src/handlers/queue-consumer';
import * as jobs from '../../src/db/discovery-jobs';
import * as auth from '../../src/services/authorization.service';
import * as jira from '../../src/services/jira.service';
import * as llm from '../../src/services/llm.service';
import { computeJiraIssueFingerprint } from '../../src/utils/content-fingerprint';
jest.mock('../../src/db/discovery-jobs');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/llm.service', () => ({ resolveActiveModel: jest.fn(), extractChangeAttributes: jest.fn() }));
jest.mock('@forge/events', () => ({ Queue: jest.fn() }));
beforeEach(() => {
  jest.resetAllMocks();
  (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'caller' });
  (jira.getIssue as jest.Mock).mockResolvedValue({ id: '100', fields: { summary: 'request', description: '' } });
});
it('rejects another user reading a completed extraction job', async () => {
  (jobs.readJob as jest.Mock).mockResolvedValue({ actor_id: 'other', issue_id: '100', status: 'completed' });
  await expect(handleRunDiscovery({ issueId: '100', jobId: 'job' }, {})).rejects.toThrow('unavailable');
});
it('rejects a changed Jira revision while waiting for extraction', async () => {
  (jobs.readJob as jest.Mock).mockResolvedValue({ actor_id: 'caller', issue_id: '100', fingerprint: 'old', status: 'completed' });
  await expect(handleRunDiscovery({ issueId: '100', jobId: 'job' }, {})).rejects.toThrow('changed');
});
it('worker processes persisted text without user-context APIs', async () => {
  (jobs.readJob as jest.Mock).mockResolvedValue({ status: 'queued', input_text: 'request', fingerprint: computeJiraIssueFingerprint('request', '') });
  (llm.resolveActiveModel as jest.Mock).mockResolvedValue('active-model');
  (llm.extractChangeAttributes as jest.Mock).mockResolvedValue({ attribute: null });
  await processQueueEvent({ body: { jobId: 'job' } });
  expect(jira.getIssue).not.toHaveBeenCalled();
  expect(auth.getCurrentUser).not.toHaveBeenCalled();
  expect(jobs.completeJob).toHaveBeenCalledWith('job', expect.objectContaining({ model: 'active-model' }));
});
it('replayed completed worker job does not call the model', async () => {
  (jobs.readJob as jest.Mock).mockResolvedValue({ status: 'completed' });
  await processQueueEvent({ body: { jobId: 'job' } });
  expect(llm.extractChangeAttributes).not.toHaveBeenCalled();
});
