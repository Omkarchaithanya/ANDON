import { DiscoveryStatus, ActionType, ReviewStatus, CoverageResult } from '../models/enums';
import { ValidationError, AuthorizationError } from '../utils/errors';
import { validateConfirmationInput, validateDismissalInput } from '../models/schemas';
import * as repository from '../db/repository';
import * as auth from '../services/authorization.service';
import * as access from '../services/access.service';
import { verifyReviewSources } from '../services/review-integrity.service';
import { evaluateCoverage, buildCoverageDetail } from '../services/scope-comparison.service';
import { DeclaredScope } from '../models/entities';

export async function handleConfirmRelationship(payload: any, context: any) {
  validateConfirmationInput(payload);
  const user = await auth.getCurrentUser();
  const intent = await access.requireIntent(payload.changeIntentId, user.accountId);
  const deployment = await access.requireDeployment(payload.deploymentId, user.accountId);
  const selected = await access.resolveIntentDeployment(intent);
  if (selected.id !== deployment.id || payload.confirmedAttribute !== intent.proposed_attribute || payload.confirmedValue !== intent.proposed_value) {
    throw new ValidationError('The confirmed deployment and condition must match the candidate. Rediscover changed source data.');
  }
  if (!(await auth.canConfirmRelationship(user.accountId, deployment.id))) throw new AuthorizationError('Reviewer permission is required.');
  const evidence = access.selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(deployment.id));
  if (evidence.id !== intent.baseline_evidence_id) throw new ValidationError('Candidate baseline changed. Run discovery again.');
  await access.requireEvidence(evidence, user.accountId);
  const scope = evidence.declared_scope as DeclaredScope;
  if (!scope?.conditions?.length) return { status: 'unknown', coverage_result: CoverageResult.UNKNOWN, reason: 'The baseline has no declared operating scope.' };
  const sources = await verifyReviewSources(intent, evidence, context?.cloudId);
  const evaluation = evaluateCoverage({ attribute_name: intent.proposed_attribute!, proposed_value: intent.proposed_value! }, scope);
  if (evaluation.result === CoverageResult.UNKNOWN) return { status: 'unknown', coverage_result: evaluation.result, reason: evaluation.explanation };

  if (intent.discovery_status === DiscoveryStatus.CANDIDATE) {
    if (!(await repository.claimConfirmation(intent.id, user.accountId))) throw new ValidationError('Another action changed this candidate. Reload and retry.');
  } else if (!['confirming', 'confirmed'].includes(intent.discovery_status) || intent.confirmed_by !== user.accountId) {
    throw new ValidationError('This candidate is no longer available for confirmation.');
  }
  // Deterministic primary key makes resuming after intermediate failure safe.
  const review = await repository.insertReviewDecision({
    change_intent_id: intent.id, deployment_id: deployment.id, evidence_revision_id: evidence.id,
    coverage_result: evaluation.result, coverage_detail: buildCoverageDetail(evaluation),
    reviewer_account_id: user.accountId,
    review_status: evaluation.result === CoverageResult.GAP ? ReviewStatus.CONFIRMED_GAP : ReviewStatus.CONFIRMED_COVERED,
    source_versions_at_review: sources,
  });
  if (review.evidence_revision_id !== evidence.id || review.deployment_id !== deployment.id) throw new ValidationError('The existing review uses a different baseline. Rediscover before proceeding.');
  await repository.confirmChangeIntent(intent.id, user.accountId);
  await repository.insertAuditLog({ action_type: ActionType.RELATIONSHIP_CONFIRMED, entity_type: 'review_decision', entity_id: review.id, actor_account_id: user.accountId, detail: { deploymentId: deployment.id, coverageResult: review.coverage_result } });
  return review;
}

export async function handleDismissRelationship(payload: any, _context: any) {
  validateDismissalInput(payload);
  const user = await auth.getCurrentUser();
  const intent = await access.requireIntent(payload.changeIntentId, user.accountId);
  const deployment = await access.resolveIntentDeployment(intent);
  await access.requireDeployment(deployment.id, user.accountId);
  if (!(await auth.canConfirmRelationship(user.accountId, deployment.id))) throw new AuthorizationError('Reviewer permission is required.');
  if (intent.discovery_status === DiscoveryStatus.DISMISSED && intent.dismissed_by === user.accountId) return { success: true };
  await repository.dismissChangeIntent(intent.id, user.accountId, payload.reason.trim());
  await repository.insertAuditLog({ action_type: ActionType.RELATIONSHIP_DISMISSED, entity_type: 'change_intent', entity_id: intent.id, actor_account_id: user.accountId, detail: { reason: payload.reason.trim() } });
  return { success: true };
}
