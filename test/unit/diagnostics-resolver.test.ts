jest.mock('@forge/sql', () => ({ sql: { prepare: jest.fn() } }), { virtual: true });
jest.mock('@forge/llm', () => ({ list: jest.fn() }), { virtual: true });
jest.mock('../../src/services/access.service');
jest.mock('../../src/services/config.service');
jest.mock('../../src/services/confluence.service');
jest.mock('../../src/services/teamwork-graph.service');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/db/repository');

import { sql } from '@forge/sql';
import { list } from '@forge/llm';
import { handleRunDiagnostics } from '../../src/resolvers/diagnostics.resolver';
import * as access from '../../src/services/access.service';
import * as configService from '../../src/services/config.service';
import * as confluence from '../../src/services/confluence.service';
import * as graph from '../../src/services/teamwork-graph.service';
import * as authorization from '../../src/services/authorization.service';
import * as repository from '../../src/db/repository';
import { isDiagnosticResult, savedConfigurationReady } from '../../static/frontend/src/lib/readiness';

describe('first-run diagnostics readiness', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (access.requireAdministrator as jest.Mock).mockResolvedValue({ accountId: 'admin' });
    (configService.getValidatedConfig as jest.Mock).mockResolvedValue({
      siteRegistryPageId: '730001',
      defaultFollowupProjectKey: 'OPS',
      environment: 'production',
      reviewerPolicyMode: 'owner_only',
    });
    (authorization.getReviewerPolicy as jest.Mock).mockResolvedValue({ mode: 'owner_only' });
    (confluence.getPageWithVersion as jest.Mock).mockResolvedValue({ version: 4, content: 'registry content' });
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: 'linked-page', title: 'Linked page' }]);
    (list as jest.Mock).mockResolvedValue({ models: [{ status: 'active' }] });
    (sql.prepare as jest.Mock).mockReturnValue({ execute: jest.fn().mockResolvedValue({ rows: [] }) });
    (repository.getSiteByConfluencePageId as jest.Mock).mockResolvedValue(null);
  });

  it('keeps zero linked pages as an explicit failed finding instead of hiding the result in an exception', async () => {
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([]);
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    const graphCheck = response.checks.find(check => check.name === 'Teamwork Graph');
    expect(graphCheck).toEqual(expect.objectContaining({ ok: false }));
    expect(graphCheck?.detail).toContain('0 accessible linked pages');
    expect(response.checks.find(check => check.name === 'Source-verified registration')?.ok).toBe(false);
  });

  it('fails the model finding when the upstream response is incomplete', async () => {
    (list as jest.Mock).mockResolvedValue({});
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    expect(response.checks.find(check => check.name === 'LLM model catalog')).toEqual({
      name: 'LLM model catalog', ok: false, detail: 'Model catalog returned an incomplete response.',
    });
  });

  it('only passes source-verified registration when current persisted evidence still matches its source', async () => {
    (repository.getSiteByConfluencePageId as jest.Mock).mockResolvedValue({ id: 'site' });
    (repository.getZonesBySiteId as jest.Mock).mockResolvedValue([{ id: 'zone' }]);
    (repository.getDeploymentsByZoneId as jest.Mock).mockResolvedValue([{ id: 'deployment' }]);
    (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([{
      status: 'current', confluence_page_id: 'baseline-page', confluence_page_version: 4,
      source_quoted_text: 'verified baseline quote', approved_by: 'admin',
    }]);
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: 'baseline-page', title: 'Baseline page' }]);
    (confluence.getPageWithVersion as jest.Mock).mockImplementation(async (pageId: string) => ({
      version: pageId === 'baseline-page' ? 4 : 4,
      content: pageId === 'baseline-page' ? 'verified baseline quote' : 'registry content',
    }));
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    expect(response.checks.find(check => check.name === 'Source-verified registration')).toEqual(expect.objectContaining({ ok: true }));
  });

  it('does not pass registration when the baseline is readable but not in accessible Graph pages', async () => {
    (repository.getSiteByConfluencePageId as jest.Mock).mockResolvedValue({ id: 'site' });
    (repository.getZonesBySiteId as jest.Mock).mockResolvedValue([{ id: 'zone' }]);
    (repository.getDeploymentsByZoneId as jest.Mock).mockResolvedValue([{ id: 'deployment' }]);
    (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([{
      status: 'current', confluence_page_id: 'unlinked-baseline-page', confluence_page_version: 4,
      source_quoted_text: 'verified baseline quote', approved_by: 'admin',
    }]);
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: 'unrelated-page', title: 'Unrelated page' }]);
    (confluence.getPageWithVersion as jest.Mock).mockResolvedValue({ version: 4, content: 'verified baseline quote' });
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    const registrationCheck = response.checks.find(check => check.name === 'Source-verified registration');
    expect(registrationCheck).toEqual(expect.objectContaining({ ok: false }));
    expect(registrationCheck?.detail).toContain('0 of 1');
    expect(confluence.getPageWithVersion).not.toHaveBeenCalledWith('unlinked-baseline-page');
  });

  it('fails closed when the bounded site-wide registration scan is truncated', async () => {
    (repository.getSiteByConfluencePageId as jest.Mock).mockResolvedValue({ id: 'site' });
    (repository.getZonesBySiteId as jest.Mock).mockResolvedValue([{ id: 'zone' }]);
    (repository.getDeploymentsByZoneId as jest.Mock).mockResolvedValue(
      Array.from({ length: 26 }, (_, index) => ({ id: `deployment-${index}` })),
    );
    (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([]);
    (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: 'baseline-page', title: 'Baseline page' }]);
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    const registrationCheck = response.checks.find(check => check.name === 'Source-verified registration');
    expect(registrationCheck).toEqual(expect.objectContaining({ ok: false }));
    expect(registrationCheck?.detail).toContain('bounded scan was truncated');
  });

  it.each([['wrong-page', 'OPS'], ['730001', 'OPS-DEMO']])('does not mark malformed saved fields as ready (%s, %s)', async (siteRegistryPageId, defaultFollowupProjectKey) => {
    const config = { siteRegistryPageId, defaultFollowupProjectKey, reviewerPolicyMode: 'owner_only' as const, allowedReviewerCount: 0 };
    (configService.getValidatedConfig as jest.Mock).mockResolvedValue(config);
    expect(savedConfigurationReady(config)).toBe(false);
    const response = await handleRunDiagnostics({}, { cloudId: 'cloud' });
    expect(response.checks.find(check => check.name === 'Saved configuration')?.ok).toBe(false);
  });

  it('rejects empty or malformed frontend results and incomplete saved configuration', () => {
    expect(isDiagnosticResult({ checkedAt: new Date().toISOString(), checks: [] })).toBe(false);
    expect(isDiagnosticResult({ checkedAt: new Date().toISOString(), checks: [{ name: 'Saved configuration', ok: true, detail: 'Looks good' }] })).toBe(false);
    expect(isDiagnosticResult({ checkedAt: new Date().toISOString(), checks: [{ name: 'Graph', ok: false }] })).toBe(false);
    expect(savedConfigurationReady({ siteRegistryPageId: '730001', defaultFollowupProjectKey: 'OPS', reviewerPolicyMode: 'configured_list', allowedReviewerCount: 0 })).toBe(false);
    expect(savedConfigurationReady({ siteRegistryPageId: '730001', defaultFollowupProjectKey: 'OPS', reviewerPolicyMode: 'owner_only', allowedReviewerCount: 0 })).toBe(true);
  });
});
