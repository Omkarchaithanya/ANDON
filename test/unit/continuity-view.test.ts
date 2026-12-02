import { mapReviewPackageResponse } from '../../static/frontend/src/lib/reviewPackageViewModel';

describe('product continuity view model', () => {
  const response = (overrides: any = {}) => ({
    reviewDecision: { id: 'review-1', coverage_result: 'gap', review_status: 'confirmed_gap', followup_creation_status: 'uncertain' },
    changeIntent: { id: 'intent-1', jira_issue_key: 'OPS-4177', effective_date: null, proposed_attribute: 'surface_finish', proposed_value: 'new' },
    evidence: { confluence_page_id: '4177001', confluence_page_version: 4, status: 'current' },
    coverageDetail: { result: 'gap', conditions: [{ attribute_name: 'surface_finish', status: 'GAP', proposed_value: 'new', declared_value: 'old' }] },
    responsibleReviewer: { displayName: 'Reviewer', deploymentIdentifier: 'RB-07', zoneName: 'Aisle 7' },
    proposedFollowup: { targetProjectKey: 'ENG', summary: 'Review', description: 'Reference only' },
    ...overrides,
  });

  it('keeps original request identity and explicitly shows no date when source has none', () => {
    const pkg = mapReviewPackageResponse(response(), 'review-1');
    expect(pkg.originalRequestKey).toBe('OPS-4177');
    expect(pkg.recordedDueDate).toBeNull();
    expect(pkg.sourcePageId).toBe('4177001');
    expect(pkg.handoffOutcome).toMatchObject({ status: 'uncertain', readOnly: false });
  });

  it('does not relabel extraction timing as a source-recorded due date', () => {
    const pkg = mapReviewPackageResponse(response({ changeIntent: { ...response().changeIntent, effective_date: 'next Saturday' } }), 'review-1');
    expect(pkg.recordedDueDate).toBeNull();
  });

  it('passes through only the parent-provided authorized Jira due date', () => {
    const pkg = mapReviewPackageResponse(response({ recordedDueDate: '2026-12-04' }), 'review-1');
    expect(pkg.recordedDueDate).toBe('2026-12-04');
  });

  it.each([
    ['created', 'created'], ['pending', 'pending'], ['uncertain', 'uncertain'], ['creation_failed', 'failed'], [undefined, 'not_started'],
  ])('maps persisted follow-up status %s to a distinct UI state', (stored, expected) => {
    expect(mapReviewPackageResponse(response({ reviewDecision: { ...response().reviewDecision, followup_creation_status: stored } }), 'review-1').handoffOutcome.status).toBe(expected);
  });
});
