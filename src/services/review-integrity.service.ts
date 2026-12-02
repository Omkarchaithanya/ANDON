import { ChangeIntent, DeclaredScope, EvidenceRevision, ReviewDecision, SourceMembershipEvidence, SourceVersionSnapshot } from '../models/entities';
import { CoverageResult, ReviewStatus, SourceType } from '../models/enums';
import { StaleSourceError, ValidationError } from '../utils/errors';
import * as staleness from './staleness.service';
import * as confluence from './confluence.service';
import * as teamworkGraph from './teamwork-graph.service';
import * as configService from './config.service';
import { verifyExactQuote } from '../utils/quote-verifier';
import { compareConditionValue, evaluateCoverage } from './scope-comparison.service';

export interface RegistryMembershipVerification {
  registryPageId: string;
  registryPageVersion: number;
  membership: SourceMembershipEvidence;
}

/**
 * Verifies the configured registry's current revision and the exact direct
 * Confluence-page relationship returned by the current user's live Graph.
 * SQL associations are deliberately not used as graph evidence.
 */
export async function verifyRegistryMembership(
  registryPageId: string,
  baselinePageId: string,
  cloudId?: string,
): Promise<RegistryMembershipVerification> {
  if (!registryPageId || !baselinePageId) {
    throw new ValidationError('A configured registry and linked baseline page are required.');
  }
  const registryPage = await confluence.getPageWithVersion(registryPageId);
  if (!registryPage.version) {
    throw new ValidationError('The configured registry did not return a usable current revision.');
  }
  const linkedPages = await teamworkGraph.getLinkedConfluencePages(registryPageId, cloudId);
  if (!Array.isArray(linkedPages)) {
    throw new ValidationError('The live Graph registry membership response is unavailable.');
  }
  const linked = linkedPages.find(page => String(page?.id) === String(baselinePageId));
  if (!linked) {
    throw new ValidationError('The baseline is not linked from the configured registry in the accessible live graph.');
  }
  const checked_at = new Date().toISOString();
  return {
    registryPageId: String(registryPageId),
    registryPageVersion: registryPage.version,
    membership: {
      root_page_id: String(registryPageId),
      target_page_id: String(baselinePageId),
      relationship: 'direct_linked_confluence_page',
      checked_at,
    },
  };
}

export async function verifyReviewSources(
  intent: ChangeIntent,
  evidence: EvidenceRevision,
  cloudId?: string,
): Promise<SourceVersionSnapshot> {
  if (!intent.content_fingerprint || !evidence.confluence_page_id || !evidence.confluence_page_version || evidence.status !== 'current') {
    throw new ValidationError('A current, version-bound source baseline is required.');
  }
  const config = await configService.getValidatedConfig();
  const registry = await verifyRegistryMembership(config.siteRegistryPageId, evidence.confluence_page_id, cloudId);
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
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: registry.registryPageId, version: String(registry.registryPageVersion), checked_at },
  ], membership: registry.membership };
}

/**
 * Re-evaluates the proposed condition at the external-write boundary.
 *
 * The review row is persisted state, not authority: a malformed or manually
 * altered row must not turn an UNKNOWN/COVERED package into a Jira mutation.
 * Confirmation already computes this result, but dispatch must repeat the
 * pure check because the UI is not a security boundary and the evidence row
 * may have changed since the package was rendered.
 */
export function assertDispatchableCoverage(
  intent: ChangeIntent,
  evidence: EvidenceRevision,
  review: ReviewDecision,
): void {
  if (review.review_status !== ReviewStatus.CONFIRMED_GAP || review.coverage_result !== CoverageResult.GAP) {
    throw new ValidationError('Only a current confirmed coverage gap can create follow-up work.');
  }

  const detail = (() => {
    const rawDetail: unknown = review.coverage_detail;
    if (rawDetail && typeof rawDetail === 'object' && !Array.isArray(rawDetail)) return rawDetail as unknown as Record<string, unknown>;
    if (typeof rawDetail !== 'string') return null;
    try {
      return JSON.parse(rawDetail) as Record<string, unknown>;
    } catch {
      throw new ValidationError('The reviewed coverage package is invalid. Create a new review.');
    }
  })();
  if (!detail || detail.result !== CoverageResult.GAP) {
    throw new ValidationError('The reviewed coverage package is contradictory. Create a new review.');
  }

  const scope = (() => {
    if (typeof evidence.declared_scope === 'object' && evidence.declared_scope !== null) return evidence.declared_scope;
    if (typeof evidence.declared_scope !== 'string') return null;
    try {
      return JSON.parse(evidence.declared_scope) as DeclaredScope;
    } catch {
      return null;
    }
  })();
  if (!scope || !Array.isArray(scope.conditions)
    || typeof intent.proposed_attribute !== 'string' || !intent.proposed_attribute.trim()
    || typeof intent.proposed_value !== 'string' || !intent.proposed_value.trim()) {
    throw new ValidationError('The reviewed coverage package is incomplete. Create a new review.');
  }

  const proposedAttribute = intent.proposed_attribute.trim().toLowerCase();
  const proposedValue = intent.proposed_value.trim();
  const conditionRows = Array.isArray(detail.conditions) ? detail.conditions : [];
  const sameAttributeRows = conditionRows.filter((condition: any) =>
    typeof condition?.attribute_name === 'string'
      && condition.attribute_name.trim().toLowerCase() === proposedAttribute);
  const contradictoryRow = sameAttributeRows.find((condition: any) => condition?.status !== 'GAP');
  if (contradictoryRow) {
    throw new ValidationError('The reviewed coverage package has contradictory per-attribute evidence. Create a new review.');
  }
  const matchingGap = sameAttributeRows.length > 0 && sameAttributeRows.every((condition: any) =>
    condition?.status === 'GAP'
      && typeof condition?.declared_value === 'string'
      && condition.declared_value.trim().length > 0
      && typeof condition?.proposed_value === 'string'
      && compareConditionValue(
        intent.proposed_attribute!,
        condition.proposed_value,
        intent.proposed_attribute!,
        proposedValue,
      ).matches);
  if (!matchingGap) {
    throw new ValidationError('The reviewed coverage package has no attribute/value-bound GAP basis. Create a new review.');
  }

  const evaluation = evaluateCoverage({
    attribute_name: intent.proposed_attribute,
    proposed_value: intent.proposed_value,
  }, scope);
  if (evaluation.result !== CoverageResult.GAP) {
    throw new ValidationError('The reviewed sources no longer establish a coverage gap. Rediscover and review it.');
  }
}

export function assertSnapshotMatches(review: ReviewDecision, current: SourceVersionSnapshot): void {
  const mismatch = () => { throw new ValidationError('The reviewed sources are missing or changed. Create a new review.'); };
  let snapshot: SourceVersionSnapshot | null;
  try {
    snapshot = typeof review.source_versions_at_review === 'string'
      ? JSON.parse(review.source_versions_at_review)
      : review.source_versions_at_review ?? null;
  } catch {
    mismatch();
    return;
  }
  const snapshotSources = snapshot?.sources;
  const currentSources = current?.sources;
  if (!Array.isArray(snapshotSources) || !Array.isArray(currentSources) || snapshotSources.length !== currentSources.length) {
    mismatch();
    return;
  }
  const identity = (source: SourceVersionSnapshot['sources'][number]) => `${source.source_type}\u0000${source.source_id}`;
  const snapshotByIdentity = new Map<string, string>();
  for (const source of snapshotSources) {
    if (!source || typeof source !== 'object'
      || typeof source.source_type !== 'string' || !source.source_type
      || typeof source.source_id !== 'string' || !source.source_id
      || typeof source.version !== 'string' || !source.version
      || typeof source.checked_at !== 'string' || !source.checked_at) {
      mismatch();
      return;
    }
    const key = identity(source);
    if (snapshotByIdentity.has(key)) {
      mismatch();
      return;
    }
    snapshotByIdentity.set(key, source.version);
  }
  const currentIdentities = new Set<string>();
  for (const source of currentSources) {
    if (!source || typeof source !== 'object'
      || typeof source.source_type !== 'string' || !source.source_type
      || typeof source.source_id !== 'string' || !source.source_id
      || typeof source.version !== 'string' || !source.version
      || snapshotByIdentity.get(identity(source)) !== source.version) {
      mismatch();
      return;
    }
    const key = identity(source);
    if (currentIdentities.has(key)) {
      mismatch();
      return;
    }
    currentIdentities.add(key);
  }
  const snapshotMembership = snapshot?.membership;
  const currentMembership = current?.membership;
  if (!snapshotMembership || !currentMembership
    || snapshotMembership.root_page_id !== currentMembership.root_page_id
    || snapshotMembership.target_page_id !== currentMembership.target_page_id
    || snapshotMembership.relationship !== currentMembership.relationship
    || typeof snapshotMembership.checked_at !== 'string' || !snapshotMembership.checked_at
    || typeof currentMembership.checked_at !== 'string' || !currentMembership.checked_at) {
    mismatch();
  }
}
