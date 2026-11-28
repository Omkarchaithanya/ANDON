import { ValidationError } from '../utils/errors';
import * as repository from '../db/repository';
import * as comparison from '../services/scope-comparison.service';
import * as auth from '../services/authorization.service';
import * as access from '../services/access.service';
import { verifyReviewSources } from '../services/review-integrity.service';
import { SourceType } from '../models/enums';
import { DeclaredScope } from '../models/entities';

export async function handleEvaluateCoverage(payload: any, _context: any) {
  const user = await auth.getCurrentUser();
  if (!payload?.deploymentId || !payload?.proposedAttribute) throw new ValidationError('Deployment and attribute are required.');
  await access.requireDeployment(payload.deploymentId, user.accountId);
  const evidence = access.selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(payload.deploymentId));
  await access.requireEvidence(evidence, user.accountId);
  const { getPageWithVersion } = await import('../services/confluence.service');
  const page = await getPageWithVersion(evidence.confluence_page_id!);
  if (page.version !== evidence.confluence_page_version) throw new ValidationError('Baseline is stale; publish a reviewed revision.');
  const evaluation = comparison.evaluateCoverage({ attribute_name: payload.proposedAttribute, proposed_value: payload.proposedValue || '' }, evidence.declared_scope as DeclaredScope);
  return { evaluation, coverageDetail: comparison.buildCoverageDetail(evaluation) };
}

export async function handleGetEvidenceRedline(payload: any, _context: any) {
  if (!payload?.changeIntentId) throw new ValidationError('changeIntentId is required.');
  const user = await auth.getCurrentUser();
  const intent = await access.requireIntent(payload.changeIntentId, user.accountId);
  const selected = await access.resolveIntentDeployment(intent);
  const deployment = await access.requireDeployment(selected.id, user.accountId);
  const zone = await repository.getZoneById(deployment.zone_id);
  const site = zone ? await repository.getSiteById(zone.site_id) : null;
  const evidence = access.selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(deployment.id));
  if (evidence.id !== intent.baseline_evidence_id) throw new ValidationError('Candidate baseline changed. Run discovery again.');
  await access.requireEvidence(evidence, user.accountId);
  // All content in this response is from the explicitly authorized baseline.
  const scope = evidence.declared_scope as DeclaredScope;
  const conditions = scope.conditions.map(c => ({ attribute_name: c.attribute_name, attribute_value: c.declared_value ?? c.attribute_value }));
  let isStale = true;
  let freshnessReason: string | null = null;
  let checkedAt: string | null = null;
  try {
    const snapshot = await verifyReviewSources(intent, evidence);
    checkedAt = snapshot.sources[0].checked_at;
    isStale = false;
  } catch (err) { freshnessReason = err instanceof Error ? err.message : 'Source verification unavailable'; }
  return {
    changeIntent: intent, deployment, zone, conditions,
    evidence: { id: evidence.id, confluence_page_id: evidence.confluence_page_id,
      confluence_page_version: evidence.confluence_page_version, source_quoted_text: evidence.source_quoted_text, declared_scope: scope },
    isStale, freshnessReason, checkedAt,
    graphContext: { path: [{ label: site?.name || 'Unknown site', type: 'site' }, { label: zone?.name || 'Unknown zone', type: 'zone' },
      { label: deployment.deployment_identifier, type: 'commissioning' }], ownerAccountId: deployment.owner_account_id || null },
  };
}
