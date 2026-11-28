import { ChangeIntent, EvidenceRevision, ReviewDecision, SourceVersionSnapshot } from '../models/entities';
import { SourceType } from '../models/enums';
import { StaleSourceError, ValidationError } from '../utils/errors';
import * as staleness from './staleness.service';
import * as confluence from './confluence.service';
import { verifyExactQuote } from '../utils/quote-verifier';

export async function verifyReviewSources(intent: ChangeIntent, evidence: EvidenceRevision): Promise<SourceVersionSnapshot> {
  if (!intent.content_fingerprint || !evidence.confluence_page_id || !evidence.confluence_page_version || evidence.status !== 'current') {
    throw new ValidationError('A current, version-bound source baseline is required.');
  }
  const jiraCheck = await staleness.checkSourceStaleness(SourceType.JIRA_ISSUE, intent.jira_issue_id, intent.content_fingerprint);
  if (jiraCheck.isStale) throw new StaleSourceError(intent.jira_issue_id, jiraCheck.currentVersion || 'unknown');
  const page = await confluence.getPageWithVersion(evidence.confluence_page_id);
  if (page.version !== evidence.confluence_page_version) throw new StaleSourceError(evidence.confluence_page_id, String(page.version));
  if (!evidence.source_quoted_text || !verifyExactQuote(page.content, evidence.source_quoted_text).verified) {
    throw new ValidationError('The baseline quote cannot be verified against its current source.');
  }
  const checked_at = new Date().toISOString();
  return { sources: [
    { source_type: SourceType.JIRA_ISSUE, source_id: intent.jira_issue_id, version: intent.content_fingerprint, checked_at },
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: evidence.confluence_page_id, version: String(page.version), checked_at },
  ] };
}

export function assertSnapshotMatches(review: ReviewDecision, current: SourceVersionSnapshot): void {
  const snapshot = typeof review.source_versions_at_review === 'string' ? JSON.parse(review.source_versions_at_review) : review.source_versions_at_review;
  if (!snapshot?.sources || current.sources.some(s => !snapshot.sources.some((old: SourceVersionSnapshot['sources'][number]) => old.source_type === s.source_type && old.source_id === s.source_id && old.version === s.version))) {
    throw new ValidationError('The reviewed sources are missing or changed. Create a new review.');
  }
}
