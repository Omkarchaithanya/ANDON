import { ActionType, FollowupCreationStatus, CoverageResult, ReviewStatus } from '../models/enums';
import { ValidationError, NotFoundError, AuthorizationError } from '../utils/errors';
import * as repository from '../db/repository';
import * as jira from '../services/jira.service';
import * as auth from '../services/authorization.service';
import * as access from '../services/access.service';
import { verifyReviewSources, assertSnapshotMatches, assertDispatchableCoverage } from '../services/review-integrity.service';
import * as configService from '../services/config.service';
import { createHash } from 'crypto';

async function loadAuthorizedReview(id: string) {
  if (typeof id !== 'string' || !id.trim()) throw new ValidationError('Review decision ID is required.');
  const user = await auth.getCurrentUser();
  const review = await repository.getReviewDecisionById(id);
  if (!review) throw new NotFoundError('ReviewDecision', id);
  const intent = await access.requireIntent(review.change_intent_id, user.accountId);
  const deployment = await access.requireDeployment(review.deployment_id, user.accountId);
  const evidence = review.evidence_revision_id ? await repository.getEvidenceRevisionById(review.evidence_revision_id) : null;
  if (!evidence) throw new ValidationError('Review baseline is missing.');
  await access.requireEvidence(evidence, user.accountId);
  return { user, review, intent, deployment, evidence };
}

function followupText(reviewId: string) {
  // Copy no private Jira/Confluence excerpts, inferred conditions, or identifiers into another project.
  return {
    summary: 'ANDON evidence coverage review',
    description: 'An authorized reviewer requested an engineering evidence review. Open ANDON with your own source permissions to inspect the version-bound decision. Review reference: ' + reviewId + '. This task is not a safety certification or authorization for physical work.',
  };
}

export async function handleApproveFollowup(payload: any, context: any): Promise<any> {
  const { user, review, intent, deployment, evidence } = await loadAuthorizedReview(payload?.reviewDecisionId);
  if (!(await auth.canApproveFollowup(user.accountId, deployment.id))) throw new AuthorizationError('Reviewer permission is required.');
  if (review.followup_creation_status === FollowupCreationStatus.CREATED) {
    await jira.getIssue(review.followup_jira_issue_id!);
    return { success: true, issueKey: review.followup_jira_issue_key, issueId: review.followup_jira_issue_id, duplicate: true };
  }
  const key = createHash('sha256').update('followup:' + review.id).digest('hex');
  const marker = 'andon-' + key;
  if ([FollowupCreationStatus.PENDING, FollowupCreationStatus.UNCERTAIN].includes(review.followup_creation_status!)) {
    const found = await jira.findIssuesByLabel(marker);
    if (found.length === 1) {
      await repository.updateReviewDecisionFollowup(review.id, found[0].id, found[0].key, FollowupCreationStatus.CREATED);
      return { success: true, issueId: found[0].id, issueKey: found[0].key, duplicate: true };
    }
    throw new ValidationError('Creation is pending or uncertain. Reconciliation found no single visible issue. Retry checking later; no second task has been created.');
  }
  if (review.review_status !== ReviewStatus.CONFIRMED_GAP || review.coverage_result !== CoverageResult.GAP || intent.discovery_status !== 'confirmed') {
    throw new ValidationError('Only a current confirmed coverage gap can create follow-up work.');
  }
  const current = access.selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(deployment.id));
  if (current.id !== evidence.id) throw new ValidationError('A new baseline was published. Rediscover and review it.');
  assertSnapshotMatches(review, await verifyReviewSources(intent, evidence, context?.cloudId));
  assertDispatchableCoverage(intent, evidence, review);
  const config = await configService.getValidatedConfig();
  const projectKey = config.defaultFollowupProjectKey;
  if (!projectKey || payload.targetProjectKey !== projectKey) throw new ValidationError('Use the administrator-configured follow-up project.');
  // Fetch issue types before claiming so configuration errors are recoverable without an ambiguous write.
  const issueTypeId = await jira.getTaskIssueTypeId(projectKey);
  if (!(await repository.setFollowupPendingWithKey(review.id, key, FollowupCreationStatus.PENDING))) {
    throw new ValidationError('Another request already claimed this action. Refresh to check its outcome.');
  }
  const text = followupText(review.id);
  let created;
  try {
    created = await jira.createIssue({ projectKey, ...text, issueTypeName: 'Task', additionalFields: { issuetype: { id: issueTypeId }, labels: [marker] } });
    await repository.updateReviewDecisionFollowup(review.id, created.id, created.key, FollowupCreationStatus.CREATED);
  } catch (err) {
    await repository.markFollowupUncertain(review.id);
    throw err;
  }
  // An audit outage must not turn an accepted external mutation back into an uncertain action.
  try {
    await repository.insertAuditLog({ action_type: ActionType.FOLLOWUP_CREATED, entity_type: 'review_decision', entity_id: review.id,
      actor_account_id: user.accountId, detail: { createdIssueKey: created.key, idempotencyKey: key } });
  } catch { console.error('followup_audit_failed', { reviewDecisionId: review.id }); }
  return { success: true, issueId: created.id, issueKey: created.key };
}

export async function handleGetReviewPackage(payload: any, context: any): Promise<any> {
  const { review, intent, deployment, evidence } = await loadAuthorizedReview(payload?.reviewDecisionId);
  const zone = await repository.getZoneById(deployment.zone_id);
  const coverageDetail = typeof review.coverage_detail === 'string' ? JSON.parse(review.coverage_detail) : review.coverage_detail;
  const sourceIssue = await jira.getIssue(intent.jira_issue_id);
  const sourceDueDate = sourceIssue.fields?.duedate;
  const recordedDueDate = typeof sourceDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sourceDueDate) ? sourceDueDate : null;
  const config = await configService.getValidatedConfig();
  const procedures = Array.isArray(evidence.metadata?.procedures) ? evidence.metadata.procedures : [];
  const declaredScope = evidence.declared_scope && typeof evidence.declared_scope === 'object' ? evidence.declared_scope : null;
  const relevantAttribute = String(intent.proposed_attribute || '').trim().toLowerCase();
  const registeredValues = Array.isArray(declaredScope?.conditions)
    ? declaredScope.conditions
      .filter((condition: any) => String(condition?.attribute_name || '').trim().toLowerCase() === relevantAttribute)
      .map((condition: any) => condition?.declared_value ?? condition?.attribute_value)
      .filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0)
    : [];
  let sourceState = evidence.status === 'current' && review.review_status !== ReviewStatus.STALE ? 'CURRENT' : 'STALE';
  let sourceStateReason: string | undefined;
  if (sourceState === 'CURRENT') {
    try {
      assertSnapshotMatches(review, await verifyReviewSources(intent, evidence, context?.cloudId));
    } catch {
      sourceState = 'STALE';
      sourceStateReason = 'Current source revisions or registry membership could not be verified. Rediscover before dispatch.';
    }
  }
  return {
    reviewDecision: review, changeIntent: intent, deployment, evidence, coverageDetail,
    sourceState, sourceStateReason, recordedDueDate,
    registeredConditionSet: { attributeName: intent.proposed_attribute, values: registeredValues },
    responsibleReviewer: { accountId: deployment.owner_account_id || null, displayName: deployment.owner_account_id || 'Unassigned',
      deploymentIdentifier: deployment.deployment_identifier, zoneName: zone?.name || 'Unknown' },
    applicableProcedures: procedures, requiresExpertDefinition: procedures.length === 0,
    proposedFollowup: { targetProjectKey: config.defaultFollowupProjectKey, ...followupText(review.id) },
  };
}
