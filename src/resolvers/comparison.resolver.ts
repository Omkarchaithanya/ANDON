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
  if (payload.expectedEvidenceId && evidence.id !== payload.expectedEvidenceId) {
    throw new ValidationError('Baseline changed since this comparison was loaded. Refresh the evidence redline.');
  }
  if (payload.expectedPageRevision !== undefined && payload.expectedPageRevision !== null &&
      String(evidence.confluence_page_version) !== String(payload.expectedPageRevision)) {
    throw new ValidationError('Baseline page revision changed since this comparison was loaded. Refresh the evidence redline.');
  }
  await access.requireEvidence(evidence, user.accountId);
  const { getPageWithVersion } = await import('../services/confluence.service');
  const page = await getPageWithVersion(evidence.confluence_page_id!);
  if (page.version !== evidence.confluence_page_version) throw new ValidationError('Baseline is stale; publish a reviewed revision.');
  const evaluation = comparison.evaluateCoverage({ attribute_name: payload.proposedAttribute, proposed_value: payload.proposedValue || '' }, evidence.declared_scope as DeclaredScope);
  return { evaluation, coverageDetail: comparison.buildCoverageDetail(evaluation) };
}

export async function handleGetEvidenceRedline(payload: any, context: any) {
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
  let provenance: any = null;
  try {
    const snapshot = await verifyReviewSources(intent, evidence, context?.cloudId);
    const membership = snapshot.membership;
    if (!membership) throw new ValidationError('Verified registry membership is unavailable.');
    checkedAt = snapshot.sources[0].checked_at;
    provenance = {
      registry: snapshot.sources.find(source => source.source_id === membership.root_page_id) || null,
      baseline: snapshot.sources.find(source => source.source_id === membership.target_page_id) || null,
      membership,
    };
    isStale = false;
  } catch (err) { freshnessReason = err instanceof Error ? err.message : 'Source verification unavailable'; }
  return {
    changeIntent: intent, deployment, zone, conditions,
    evidence: { id: evidence.id, confluence_page_id: evidence.confluence_page_id,
      confluence_page_version: evidence.confluence_page_version, source_quoted_text: evidence.source_quoted_text, declared_scope: scope },
    isStale, freshnessReason, checkedAt,
    graphContext: {
      provenance,
      registryContext: provenance?.registry ? {
        pageId: provenance.registry.source_id,
        revision: provenance.registry.version,
      } : null,
      rootMembership: provenance?.membership || null,
      localContext: { siteName: site?.name || null, zoneName: zone?.name || null, deploymentIdentifier: deployment.deployment_identifier },
      localContextIsGraphVerified: false,
      ownerAccountId: deployment.owner_account_id || null,
    },
  };
}
