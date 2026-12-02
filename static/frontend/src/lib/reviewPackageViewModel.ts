import { CoverageDetail, CoverageStatus, DecisionBasis, HandoffOutcomeStatus, ReviewPackage } from '../types';

type CoverageResult = CoverageStatus;

const asText = (value: unknown, fallback = ''): string =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

const normalizeResult = (value: unknown): CoverageResult => {
  const normalized = asText(value).toUpperCase();
  return normalized === 'COVERED'
    ? CoverageStatus.COVERED
    : normalized === 'GAP'
    ? CoverageStatus.GAP
    : CoverageStatus.UNKNOWN;
};

const unique = (values: string[]): string[] => Array.from(new Set(values.filter(Boolean)));

function allowedValuesFor(attribute: string, registeredConditionSet: any): string[] {
  if (!registeredConditionSet || asText(registeredConditionSet.attributeName).toLowerCase() !== attribute.trim().toLowerCase()) return [];
  return Array.isArray(registeredConditionSet.values)
    ? unique(registeredConditionSet.values.map((value: unknown) => asText(value)))
    : [];
}

function row(
  attribute: string,
  status: CoverageDetail['status'],
  expectedValue: unknown,
  actualValue: unknown,
  allowedValues: string[],
): CoverageDetail {
  // An aggregate label is not evidence of a recorded value comparison.
  if (status !== 'UNKNOWN' && (!asText(expectedValue) || !asText(actualValue) || attribute === 'Unknown attribute')) status = 'UNKNOWN';
  return {
    conditionName: attribute,
    status,
    isCovered: status === 'COVERED',
    expectedValue: asText(expectedValue, status === 'UNKNOWN' ? 'Unavailable' : 'Unknown'),
    actualValue: typeof actualValue === 'string' && actualValue.trim() ? actualValue.trim() : null,
    ...(allowedValues.length > 0 ? { allowedValues } : {}),
  };
}

function validRevision(revision: unknown): boolean {
  if (typeof revision !== 'number' && (typeof revision !== 'string' || !/^[1-9]\d*$/.test(revision))) return false;
  return Number.isSafeInteger(Number(revision)) && Number(revision) > 0;
}

function sourceState(response: any): ReviewPackage['sourceState'] {
  const explicit = asText(response?.sourceState).toUpperCase();
  if (explicit === 'STALE' || explicit === 'UNAVAILABLE') return explicit;
  if (response?.sourceState !== undefined && explicit !== 'CURRENT') return 'UNAVAILABLE';
  if (!asText(response?.evidence?.confluence_page_id) || !validRevision(response?.evidence?.confluence_page_version)) return 'UNAVAILABLE';
  if (asText(response?.evidence?.status).toLowerCase() !== 'current') return 'STALE';
  if (asText(response?.reviewDecision?.review_status).toLowerCase() === 'stale') return 'STALE';
  return 'CURRENT';
}

function sourceRevision(response: any): string {
  const page = asText(response?.evidence?.confluence_page_id, 'unknown page');
  const revision = response?.evidence?.confluence_page_version;
  if (validRevision(revision)) {
    return `Confluence page ${page} · revision ${revision}`;
  }
  return `Confluence page ${page} · revision unavailable`;
}

function handoffStatus(response: any): HandoffOutcomeStatus {
  const status = asText(response?.reviewDecision?.followup_creation_status).toLowerCase();
  if (status === 'created') return 'created';
  if (status === 'pending') return 'pending';
  if (status === 'uncertain' || status === 'outcome_uncertain') return 'uncertain';
  if (status === 'failed' || status === 'creation_failed') return 'failed';
  return 'not_started';
}

function buildRows(response: any): CoverageDetail[] {
  const detail = response?.coverageDetail || {};
  const attribute = asText(response?.changeIntent?.proposed_attribute, 'Unknown attribute');
  const registered = allowedValuesFor(attribute, response?.registeredConditionSet);
  const conditions = Array.isArray(detail.conditions) ? detail.conditions : [];
  if (conditions.length > 0) {
    return conditions.map((condition: any) => {
      const conditionAttribute = asText(condition?.attribute_name, 'Unknown attribute');
      const status = condition?.status === 'MATCHED'
        ? 'COVERED'
        : condition?.status === 'GAP'
        ? 'GAP'
        : 'UNKNOWN';
      const rowAllowed = conditionAttribute.trim().toLowerCase() === attribute.trim().toLowerCase() ? registered : [];
      return row(conditionAttribute, status, condition?.proposed_value, condition?.declared_value, rowAllowed);
    });
  }

  const unmatched = Array.isArray(detail.unmatched_conditions) ? detail.unmatched_conditions : [];
  const matched = Array.isArray(detail.matched_conditions) ? detail.matched_conditions : [];
  const missing = Array.isArray(detail.missing_conditions) ? detail.missing_conditions : [];
  const rows = [
    ...unmatched.map((item: any) => { const itemAttribute = asText(item?.attribute, 'Unknown attribute'); return row(itemAttribute, 'GAP', item?.expected, item?.actual, itemAttribute.toLowerCase() === attribute.toLowerCase() ? registered : []); }),
    ...matched.map((item: any) => { const itemAttribute = asText(item?.attribute, 'Unknown attribute'); return row(itemAttribute, 'COVERED', item?.value, item?.value, itemAttribute.toLowerCase() === attribute.toLowerCase() ? registered : []); }),
    ...missing.map((item: any) => { const itemAttribute = asText(item?.attribute, 'Unknown attribute'); return row(itemAttribute, 'UNKNOWN', 'Unavailable', null, itemAttribute.toLowerCase() === attribute.toLowerCase() ? registered : []); }),
  ];
  if (rows.length > 0) return rows;
  return [row(attribute, 'UNKNOWN', response?.changeIntent?.proposed_value, null, registered)];
}

function buildBasis(rows: CoverageDetail[], response: any, state: ReviewPackage['sourceState']): DecisionBasis {
  const matched = unique(rows.filter(item => item.status === 'COVERED').map(item => item.conditionName));
  const didNotMatch = unique(rows.filter(item => item.status === 'GAP').map(item => item.conditionName));
  const missing = unique(rows.filter(item => item.status === 'UNKNOWN').map(item => item.conditionName));
  const overall = normalizeResult(response?.reviewDecision?.coverage_result);
  const reviewStatus = asText(response?.reviewDecision?.review_status, 'unknown').replace(/_/g, ' ');
  const humanAction = state !== 'CURRENT'
    ? 'Refresh the source and create a new review before taking action.'
    : overall === 'GAP'
    ? `Inspect the evidence and decide whether to dispatch; review status is ${reviewStatus}.`
    : overall === 'COVERED'
    ? `No follow-up is proposed; review status is ${reviewStatus}.`
    : 'Resolve the unavailable evidence before taking action.';
  return {
    matched,
    didNotMatch,
    missing,
    sourceRevision: sourceRevision(response),
    humanAction,
    notAuthorization: 'This evidence package informs human review; it is not authorization for physical work.',
  };
}

export function mapReviewPackageResponse(response: any, reviewDecisionId: string): ReviewPackage {
  const overall = normalizeResult(response?.reviewDecision?.coverage_result || response?.coverageDetail?.result);
  const state = sourceState(response);
  const coverageDetails = buildRows(response);
  const detailResult = normalizeResult(response?.coverageDetail?.result || response?.reviewDecision?.coverage_result);
  const detailContradiction = Boolean(response?.coverageDetail?.result) && detailResult !== overall;
  const attribute = asText(response?.changeIntent?.proposed_attribute).toLowerCase();
  const proposed = asText(response?.changeIntent?.proposed_value);
  const relevant = coverageDetails.filter(item => item.conditionName.toLowerCase() === attribute);
  const hasSpecificGap = Array.isArray(response?.coverageDetail?.conditions) && response.coverageDetail.conditions.length > 0 &&
    normalizeResult(response?.coverageDetail?.result) === 'GAP' && Boolean(attribute && proposed && relevant.length) &&
    relevant.every(item => item.status === 'GAP' && item.expectedValue === proposed && Boolean(item.actualValue));
  const basis = buildBasis(coverageDetails, response, state);
  const issue = detailContradiction ? 'The stored decision and its findings disagree.'
    : overall === 'GAP' && (!hasSpecificGap || !asText(response?.reviewDecision?.coverage_result))
    ? 'The findings do not establish a mismatch for the proposed attribute and value.' : null;
  if (issue) {
    basis.integrityIssue = issue;
    basis.humanAction = 'Refresh or re-run this review before dispatching a follow-up.';
  }
  return {
    id: asText(response?.reviewDecision?.id, reviewDecisionId),
    status: response?.reviewDecision?.review_status,
    coverageStatus: overall,
    gapExplanation: asText(response?.coverageDetail?.explanation, 'The outcome is unavailable. Refresh the review before proceeding.'),
    evidenceSourceRef: response?.evidence?.confluence_page_id
      ? `Confluence Page ${response.evidence.confluence_page_id}`
      : 'Unknown Baseline Document',
    sourcePageId: asText(response?.evidence?.confluence_page_id) || null,
    coverageDetails,
    reviewer: {
      name: asText(response?.responsibleReviewer?.displayName, 'Unknown Reviewer'),
      role: 'Configured deployment reviewer',
      deployment: asText(response?.responsibleReviewer?.deploymentIdentifier, 'Unknown'),
      zone: asText(response?.responsibleReviewer?.zoneName, 'Unknown'),
    },
    procedures: (Array.isArray(response?.applicableProcedures) ? response.applicableProcedures : []).map((procedure: any) =>
      typeof procedure === 'string' ? procedure : `${procedure.name}: ${procedure.description}`,
    ),
    followUp: {
      projectKey: asText(response?.proposedFollowup?.targetProjectKey),
      summary: asText(response?.proposedFollowup?.summary),
      description: asText(response?.proposedFollowup?.description),
    },
    changeIntentId: asText(response?.changeIntent?.id),
    createdIssueKey: response?.reviewDecision?.followup_jira_issue_key || undefined,
    originalRequestKey: asText(response?.changeIntent?.jira_issue_key) || undefined,
    recordedDueDate: asText(response?.recordedDueDate) || null,
    handoffOutcome: {
      status: handoffStatus(response),
      issueKey: asText(response?.reviewDecision?.followup_jira_issue_key) || undefined,
      readOnly: false,
    },
    sourceState: state,
    sourceStateReason: asText(response?.sourceStateReason) || null,
    decisionBasis: basis,
  };
}

export function dispatchBlockReason(packageData: ReviewPackage): string | null {
  if (packageData.sourceState !== 'CURRENT') return 'Dispatch is disabled until the source is current and a new review is available.';
  if (packageData.coverageStatus !== 'GAP') return packageData.coverageStatus === 'UNKNOWN'
    ? 'Dispatch is disabled because coverage is unknown or unavailable.'
    : 'Dispatch is disabled because the proposed change is covered.';
  if (String(packageData.status).toLowerCase() !== 'confirmed_gap') return 'Dispatch is disabled until the server records a confirmed current gap.';
  if (packageData.decisionBasis.integrityIssue || packageData.decisionBasis.didNotMatch.length === 0) return 'Dispatch is disabled because the package findings do not confirm a gap.';
  return null;
}
