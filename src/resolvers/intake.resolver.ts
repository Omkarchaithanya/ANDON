import { SourceType } from '../models/enums';
import { ValidationError } from '../utils/errors';
import * as auth from '../services/authorization.service';
import * as intakeService from '../services/intake.service';
import * as intakeRepository from '../db/intake.repository';

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;

function boundedLimit(value: unknown): number {
  if (value === undefined) return DEFAULT_LIMIT;
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > MAX_LIMIT) {
    throw new ValidationError(`Needs Review limit must be an integer between 1 and ${MAX_LIMIT}.`);
  }
  return value as number;
}

/**
 * Global-page reader. Storage is bounded first, then every candidate is checked with
 * the current user's Jira permissions before any issue key or row metadata is returned.
 */
export async function handleGetNeedsReviewInbox(payload?: any, _context?: any) {
  const projectKey = await intakeService.getNeedsReviewIntakeProjectKey();
  if (!projectKey) return { enabled: false, projectKey: null, rows: [], truncated: false };

  const user = await auth.getCurrentUser();
  const limit = boundedLimit(payload?.limit);
  const candidates = await intakeRepository.listNeedsReviewIntake(limit);
  const rows: Array<Record<string, unknown>> = [];

  for (const row of candidates) {
    // Never return the key, fingerprint, or timestamps before this check succeeds.
    if (!(await auth.canAccessSource(user.accountId, SourceType.JIRA_ISSUE, row.jira_issue_id))) continue;
    rows.push({
      id: row.id,
      issueId: row.jira_issue_id,
      issueKey: row.jira_issue_key,
      projectKey: row.project_key,
      fingerprint: row.content_fingerprint,
      revision: row.event_revision,
      eventTimestamp: row.event_timestamp,
      issueState: row.issue_state,
      lifecycleStatus: row.lifecycle_status,
      checkedAt: row.checked_at,
    });
  }

  return { enabled: true, projectKey, rows, truncated: candidates.length >= limit };
}

// Parent resolver registration uses this product-facing name.
export const handleGetNeedsReviewIntake = handleGetNeedsReviewInbox;
