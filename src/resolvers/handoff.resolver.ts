import { FollowupCreationStatus } from '../models/enums';
import * as repository from '../db/repository';
import * as auth from '../services/authorization.service';
import * as access from '../services/access.service';
import * as jira from '../services/jira.service';
import { createHash } from 'crypto';
import { AuthorizationError, NotFoundError, ValidationError } from '../utils/errors';

function validateReviewId(reviewDecisionId: unknown): string {
  if (typeof reviewDecisionId !== 'string' || !reviewDecisionId.trim()) {
    throw new ValidationError('Review decision ID is required.');
  }
  return reviewDecisionId.trim();
}

function outcomeStatus(value: unknown): string {
  switch (value) {
    case FollowupCreationStatus.CREATED: return 'created';
    case FollowupCreationStatus.PENDING: return 'pending';
    case FollowupCreationStatus.UNCERTAIN: return 'uncertain';
    case FollowupCreationStatus.FAILED: return 'failed';
    default: return 'not_started';
  }
}

/**
 * Re-checks persisted state and, only for pending/uncertain records, performs
 * the same bounded idempotency-marker lookup used by the mutation resolver.
 * This function never creates Jira issues or injects an assignee.
 */
export async function handleCheckFollowupOutcome(payload: any, _context: any): Promise<any> {
  const reviewDecisionId = validateReviewId(payload?.reviewDecisionId);
  const user = await auth.getCurrentUser();
  const review = await repository.getReviewDecisionById(reviewDecisionId);
  if (!review) throw new NotFoundError('ReviewDecision', reviewDecisionId);
  const intent = await access.requireIntent(review.change_intent_id, user.accountId);
  const deployment = await access.requireDeployment(review.deployment_id, user.accountId);
  const evidence = review.evidence_revision_id ? await repository.getEvidenceRevisionById(review.evidence_revision_id) : null;
  if (!evidence) throw new ValidationError('Review baseline is missing.');
  await access.requireEvidence(evidence, user.accountId);
  if (!(await auth.canApproveFollowup(user.accountId, deployment.id))) {
    throw new AuthorizationError('Reviewer permission is required.');
  }
  const status = outcomeStatus(review.followup_creation_status);
  if (status === 'pending' || status === 'uncertain') {
    const key = createHash('sha256').update('followup:' + review.id).digest('hex');
    const marker = 'andon-' + key;
    const found = await jira.findIssuesByLabel(marker);
    if (found.length === 1) {
      await repository.updateReviewDecisionFollowup(review.id, found[0].id, found[0].key, FollowupCreationStatus.CREATED);
      return {
        reviewDecisionId: review.id,
        status: 'created',
        issueKey: found[0].key,
        duplicate: true,
        reconciled: true,
        readOnly: true,
        noSecondCreate: false,
        originalRequestKey: intent.jira_issue_key,
      };
    }
    return {
      reviewDecisionId: review.id,
      status,
      readOnly: true,
      noSecondCreate: true,
      unresolvedReason: found.length === 0 ? 'No single visible Jira issue matched the idempotency marker.' : 'Multiple visible Jira issues matched the idempotency marker; no issue was selected.',
      originalRequestKey: intent.jira_issue_key,
    };
  }
  return {
    reviewDecisionId: review.id,
    status,
    issueKey: review.followup_jira_issue_key || undefined,
    readOnly: true,
    noSecondCreate: status === 'pending' || status === 'uncertain',
    originalRequestKey: intent.jira_issue_key,
  };
}

/**
 * Returns a permission-filtered history projection for global/project pages.
 * It carries identifiers and the source-recorded date only; excerpts are not
 * exported and reopening still goes through getReviewPackage.
 */
export async function handleGetContinuityHistory(payload?: any, _context?: any): Promise<any> {
  const user = await auth.getCurrentUser();
  const offset = payload?.offset ?? 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) {
    throw new ValidationError('Invalid history offset.');
  }
  const page = await repository.getAllReviewDecisions(offset);
  const decisions: any[] = [];
  for (const review of page.slice(0, 20)) {
    try {
      const intent = await access.requireIntent(review.change_intent_id, user.accountId);
      const deployment = await access.requireDeployment(review.deployment_id, user.accountId);
      const evidence = review.evidence_revision_id ? await repository.getEvidenceRevisionById(review.evidence_revision_id) : null;
      if (!evidence) continue;
      await access.requireEvidence(evidence, user.accountId);
      const zone = await repository.getZoneById(deployment.zone_id);
      let recordedDueDate: string | null = null;
      try {
        const sourceIssue = await jira.getIssue(intent.jira_issue_id);
        const dueDate = sourceIssue.fields?.duedate;
        if (typeof dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)) recordedDueDate = dueDate;
      } catch {
        // A missing/unavailable direct due-date field is not an extraction date.
      }
      decisions.push({
        id: review.id,
        originalRequestKey: intent.jira_issue_key,
        workRequestKey: intent.jira_issue_key,
        recordedDueDate,
        deploymentIdentifier: deployment.deployment_identifier,
        zoneName: zone?.name,
        coverageResult: review.coverage_result,
        decisionStatus: review.review_status,
        reviewerAccountId: review.reviewer_account_id,
        followupKey: review.followup_jira_issue_key || undefined,
        followupStatus: outcomeStatus(review.followup_creation_status),
        sourcePageId: evidence.confluence_page_id,
        sourcePageVersion: evidence.confluence_page_version,
        timestamp: review.created_at,
      });
    } catch {
      // Restricted or unavailable records are omitted, never partially disclosed.
    }
  }
  return { decisions, nextOffset: page.length > 20 ? offset + 20 : null };
}
