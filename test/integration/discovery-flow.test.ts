import { executeBoundedPipeline } from '../../src/agent/brain';
import * as jira from '../../src/services/jira.service';
import * as graph from '../../src/services/teamwork-graph.service';
import * as confluence from '../../src/services/confluence.service';
import * as config from '../../src/services/config.service';
import * as repository from '../../src/db/repository';
import { computeJiraIssueFingerprint } from '../../src/utils/content-fingerprint';
jest.mock('../../src/services/jira.service');
jest.mock('../../src/services/teamwork-graph.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/db/repository');
// These tests provide prepared extraction; importing the real LLM service can
// initialize Forge runtime through another auto-mocked dependency in serial runs.
jest.mock('../../src/services/llm.service', () => ({
  extractChangeAttributes: jest.fn(),
  resolveActiveModel: jest.fn(),
}));
jest.mock('@forge/llm', () => ({ chat: jest.fn(), list: jest.fn() }));
const summary = 'Apply high-gloss clear finish in North Bay tomorrow';
let prepared: any;
beforeEach(() => {
  jest.resetAllMocks();
  prepared = { model: 'test-model', fingerprint: computeJiraIssueFingerprint(summary, ''), extraction: { attribute: 'surface_finish', proposedValue: 'high_gloss_clear_finish', location: 'North Bay', valueQuote: 'high-gloss clear finish', timing: 'tomorrow' } };
  (jira.getIssue as jest.Mock).mockResolvedValue({ id: '100', key: 'OPS-1', fields: { summary, description: '' } });
  (config.getValidatedConfig as jest.Mock).mockResolvedValue({ siteRegistryPageId: '300' });
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: '200', title: 'Baseline' }]);
  (confluence.getPageWithVersion as jest.Mock).mockImplementation(async id => id === '300' ? { version: 1, content: 'North Bay' } : { version: 3, content: 'matte epoxy' });
  (repository.getSiteByConfluencePageId as jest.Mock).mockResolvedValue({ id: 'site' });
  (repository.getZonesBySiteId as jest.Mock).mockResolvedValue([{ id: 'zone', site_id: 'site', name: 'North Bay' }]);
  (repository.getDeploymentsByZoneId as jest.Mock).mockResolvedValue([{ id: 'dep', status: 'active' }]);
  (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([{ id: 'ev', status: 'current', confluence_page_id: '200', confluence_page_version: 3, source_quoted_text: 'matte epoxy',
    declared_scope: { conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }] },
    metadata: { conditions: [{ attribute_name: 'surface_finish', quoted_text: 'matte epoxy' }] } }]);
  (repository.insertChangeIntent as jest.Mock).mockImplementation(async input => ({ id: 'intent', ...input }));
});
it('discovers through the live graph service contract and binds baseline IDs', async () => {
  const result = await executeBoundedPipeline('100', undefined, 'cloud', prepared);
  expect(result.status).toBe('COMPLETED');
  expect(result.quoteVerified).toBe(true);
  expect(result.changeIntentId).toBe('intent');
  expect(repository.insertChangeIntent).toHaveBeenCalledWith(expect.objectContaining({ deployment_id: 'dep', baseline_evidence_id: 'ev' }));
});
it('returns Unknown when graph has no accessible links', async () => {
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([]);
  const result = await executeBoundedPipeline('100', undefined, 'cloud', prepared);
  expect(result.status).toBe('UNKNOWN'); expect(result.reason).toContain('Graph returned nothing');
  expect(result.quoteVerified).toBe(false);
  expect(repository.insertChangeIntent).not.toHaveBeenCalled();
});

it('does not mark quotes verified when the baseline revision is stale', async () => {
  (confluence.getPageWithVersion as jest.Mock).mockImplementation(async id => id === '300' ? { version: 1, content: 'North Bay' } : { version: 4, content: 'matte epoxy' });
  const result = await executeBoundedPipeline('100', undefined, 'cloud', prepared);
  expect(result.status).toBe('UNKNOWN');
  expect(result.reason).toContain('Baseline revision or quote changed');
  expect(result.quoteVerified).toBe(false);
  expect(repository.insertChangeIntent).not.toHaveBeenCalled();
});
it('never skips a missing baseline from graph', async () => {
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: 'other' }]);
  expect((await executeBoundedPipeline('100', undefined, 'cloud', prepared)).status).toBe('UNKNOWN');
  expect(repository.insertChangeIntent).not.toHaveBeenCalled();
});
it('never chooses the first of ambiguous deployments', async () => {
  (repository.getDeploymentsByZoneId as jest.Mock).mockResolvedValue([{ id: 'a', status: 'active' }, { id: 'b', status: 'active' }]);
  expect((await executeBoundedPipeline('100', undefined, 'cloud', prepared)).reason).toContain('exactly one');
  expect(repository.insertChangeIntent).not.toHaveBeenCalled();
});
it('source edits change the persisted idempotency key', async () => {
  await executeBoundedPipeline('100', undefined, 'cloud', prepared);
  const first = (repository.insertChangeIntent as jest.Mock).mock.calls[0][0].idempotency_key;
  (jira.getIssue as jest.Mock).mockResolvedValue({ id: '100', key: 'OPS-1', fields: { summary: summary + ' evening', description: '' } });
  prepared.fingerprint = computeJiraIssueFingerprint(summary + ' evening', '');
  await executeBoundedPipeline('100', undefined, 'cloud', prepared);
  expect((repository.insertChangeIntent as jest.Mock).mock.calls[1][0].idempotency_key).not.toBe(first);
});
