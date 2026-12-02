// Shared source-backed records used exclusively by automated tests.
import * as graph from '../../src/services/teamwork-graph.service';
import * as config from '../../src/services/config.service';

export function reviewFixture() {
  const intent: any = { id: 'intent', jira_issue_id: '100', jira_issue_key: 'OPS-1', site_id: 'site', zone_id: 'zone', deployment_id: 'dep', baseline_evidence_id: 'ev',
    discovery_status: 'candidate', proposed_attribute: 'surface_finish', proposed_value: 'high_gloss_clear_finish', content_fingerprint: 'fingerprint' };
  const deployment: any = { id: 'dep', zone_id: 'zone', deployment_identifier: 'Robot North', status: 'active', confluence_page_id: '200', owner_account_id: 'reviewer' };
  const evidence: any = { id: 'ev', deployment_id: 'dep', status: 'current', confluence_page_id: '200', confluence_page_version: 3, source_quoted_text: 'matte epoxy',
    declared_scope: { conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }] } };
  const snapshot = { sources: [{ source_type: 'jira_issue', source_id: '100', version: 'fingerprint', checked_at: '2026-11-21T00:00:00Z' },
    { source_type: 'confluence_page', source_id: '200', version: '3', checked_at: '2026-11-21T00:00:00Z' },
    { source_type: 'confluence_page', source_id: '300', version: '7', checked_at: '2026-11-21T00:00:00Z' }],
    membership: { root_page_id: '300', target_page_id: '200', relationship: 'direct_linked_confluence_page', checked_at: '2026-11-21T00:00:00Z' } };
  const review: any = { id: 'review', change_intent_id: 'intent', deployment_id: 'dep', evidence_revision_id: 'ev', review_status: 'confirmed_gap',
    coverage_result: 'gap', followup_creation_status: 'not_started', coverage_detail: {
      result: 'gap',
      conditions: [{ attribute_name: 'surface_finish', status: 'GAP', declared_value: 'matte_epoxy', proposed_value: 'high_gloss_clear_finish', detail: 'The selected baseline does not establish coverage.' }],
      unmatched_conditions: [{ attribute: 'surface_finish', expected: 'high_gloss_clear_finish', actual: 'matte_epoxy' }],
    }, source_versions_at_review: snapshot };
  const payload = { changeIntentId: 'intent', deploymentId: 'dep', confirmedAttribute: 'surface_finish', confirmedValue: 'high_gloss_clear_finish' };
  return { intent, deployment, evidence, review, payload, snapshot };
}

export function configureReviewMocks(repository: any, auth: any, confluence: any, staleness: any, fixture: ReturnType<typeof reviewFixture>) {
  const { intent, deployment, evidence, review } = fixture;
  auth.getCurrentUser.mockResolvedValue({ accountId: 'reviewer', displayName: 'Reviewer' });
  auth.canAccessSource.mockResolvedValue(true);
  auth.canConfirmRelationship.mockResolvedValue(true);
  auth.canApproveFollowup.mockResolvedValue(true);
  repository.getSiteById.mockResolvedValue({ id: 'site', confluence_page_id: '300' });
  repository.getChangeIntentById.mockImplementation(async () => ({ ...intent }));
  repository.getDeploymentById.mockResolvedValue(deployment);
  repository.getDeploymentsByZoneId.mockResolvedValue([deployment]);
  repository.getEvidenceRevisionsByDeploymentId.mockResolvedValue([evidence]);
  repository.getEvidenceRevisionById.mockResolvedValue(evidence);
  repository.getReviewDecisionById.mockImplementation(async () => ({ ...review }));
  repository.claimConfirmation.mockImplementation(async () => {
    if (intent.discovery_status !== 'candidate') return false;
    intent.discovery_status = 'confirming'; intent.confirmed_by = 'reviewer'; return true;
  });
  repository.insertReviewDecision.mockImplementation(async (input: any) => ({ id: 'review', ...input }));
  repository.confirmChangeIntent.mockImplementation(async () => { intent.discovery_status = 'confirmed'; });
  repository.insertAuditLog.mockResolvedValue(undefined);
  staleness.checkSourceStaleness.mockResolvedValue({ isStale: false });
  (config.getValidatedConfig as jest.Mock).mockResolvedValue({ siteRegistryPageId: '300', defaultFollowupProjectKey: 'ENG' });
  (graph.getLinkedConfluencePages as jest.Mock).mockResolvedValue([{ id: '200', title: 'Commissioning' }]);
  confluence.getPageWithVersion.mockImplementation(async (pageId: string) => pageId === '300'
    ? { version: 7, content: 'Zone', title: 'Site Registry' }
    : { version: 3, content: 'Baseline applies to matte epoxy', title: 'Commissioning' });
}
