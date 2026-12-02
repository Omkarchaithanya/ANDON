import { dispatchBlockReason, mapReviewPackageResponse } from '../../static/frontend/src/lib/reviewPackageViewModel';

const baseResponse = (coverageResult: string, coverageDetail: any, overrides: any = {}) => ({
  reviewDecision: { id: 'review-1', coverage_result: coverageResult, review_status: 'confirmed_gap' },
  changeIntent: { id: 'intent-1', proposed_attribute: 'surface_finish', proposed_value: 'high_gloss_clear_finish' },
  evidence: { confluence_page_id: 'CONF-7', confluence_page_version: 12, status: 'current' },
  registeredConditionSet: { attributeName: 'surface_finish', values: ['matte_epoxy', 'matte epoxy'] },
  coverageDetail,
  responsibleReviewer: { displayName: 'Reviewer', deploymentIdentifier: 'RB-07', zoneName: 'Aisle 7' },
  proposedFollowup: { targetProjectKey: 'ENG', summary: 'Review', description: 'Reference review-1' },
  ...overrides,
});

describe('review package view model', () => {
  it('keeps a gap finding distinct from the aggregate result and retains the registered set', () => {
    const pkg = mapReviewPackageResponse(baseResponse('gap', {
      result: 'gap',
      conditions: [{ attribute_name: 'surface_finish', status: 'GAP', proposed_value: 'high_gloss_clear_finish', declared_value: 'matte_epoxy, matte epoxy' }],
      unmatched_conditions: [{ attribute: 'surface_finish', expected: 'high_gloss_clear_finish', actual: 'matte_epoxy, matte epoxy' }],
      explanation: 'The proposed finish is not in the baseline set.',
    }), 'review-1');

    expect(pkg.coverageStatus).toBe('GAP');
    expect(pkg.coverageDetails[0]).toMatchObject({ status: 'GAP', allowedValues: ['matte_epoxy', 'matte epoxy'] });
    expect(pkg.decisionBasis.didNotMatch).toEqual(['surface_finish']);
    expect(dispatchBlockReason(pkg)).toBeNull();
  });

  it('marks a matched condition COVERED rather than inferring a gap from falsey fields', () => {
    const pkg = mapReviewPackageResponse(baseResponse('covered', {
      result: 'covered',
      matched_conditions: [{ attribute: 'surface_finish', value: 'matte_epoxy' }],
      explanation: 'The proposed value is registered.',
    }, { reviewDecision: { id: 'review-1', coverage_result: 'covered', review_status: 'confirmed_covered' } }), 'review-1');

    expect(pkg.coverageStatus).toBe('COVERED');
    expect(pkg.coverageDetails[0].status).toBe('COVERED');
    expect(dispatchBlockReason(pkg)).toContain('covered');
  });

  it('keeps UNKNOWN aggregate and simple repeated rows UNKNOWN, never GAP', () => {
    const pkg = mapReviewPackageResponse(baseResponse('unknown', {
      result: 'unknown',
      explanation: 'The baseline source is unavailable.',
    }), 'review-1');

    expect(pkg.coverageStatus).toBe('UNKNOWN');
    expect(pkg.coverageDetails[0].status).toBe('UNKNOWN');
    expect(pkg.decisionBasis.missing).toEqual(['surface_finish']);
    expect(dispatchBlockReason(pkg)).toContain('unknown');
  });

  it('represents missing conditions as unavailable and does not show them as gaps', () => {
    const pkg = mapReviewPackageResponse(baseResponse('unknown', {
      result: 'unknown',
      missing_conditions: [{ attribute: 'surface_finish' }],
      explanation: 'The attribute is not declared in the baseline.',
    }), 'review-1');

    expect(pkg.coverageDetails[0]).toMatchObject({ status: 'UNKNOWN', actualValue: null, expectedValue: 'Unavailable' });
    expect(pkg.decisionBasis.didNotMatch).toEqual([]);
    expect(pkg.decisionBasis.missing).toEqual(['surface_finish']);
  });

  it('blocks dispatch for a source failure and a stale review even when the old result was a gap', () => {
    const failed = mapReviewPackageResponse(baseResponse('gap', { result: 'gap', unmatched_conditions: [{ attribute: 'surface_finish', expected: 'new', actual: 'old' }] }, { sourceState: 'UNAVAILABLE' }), 'review-1');
    const stale = mapReviewPackageResponse(baseResponse('gap', { result: 'gap', unmatched_conditions: [{ attribute: 'surface_finish', expected: 'new', actual: 'old' }] }, { sourceState: 'STALE' }), 'review-1');

    expect(failed.sourceState).toBe('UNAVAILABLE');
    expect(dispatchBlockReason(failed)).toContain('source');
    expect(stale.sourceState).toBe('STALE');
    expect(dispatchBlockReason(stale)).toContain('source');
  });

  it('preserves multiple registered values and aliases on a covered condition', () => {
    const pkg = mapReviewPackageResponse(baseResponse('covered', {
      conditions: [{ attribute_name: 'surface_finish', status: 'MATCHED', declared_value: 'matte_epoxy', proposed_value: 'matte epoxy' }],
      explanation: 'Alias resolves to the registered set.',
    }, { registeredConditionSet: { attributeName: 'surface_finish', values: ['matte_epoxy', 'matte epoxy', 'low-glare epoxy'] } }), 'review-1');

    expect(pkg.coverageDetails[0].status).toBe('COVERED');
    expect(pkg.coverageDetails[0].allowedValues).toEqual(['matte_epoxy', 'matte epoxy', 'low-glare epoxy']);
  });
});


describe('review package client fail-closed guards', () => {
  it('does not enable dispatch when page id or revision is missing', () => {
    const pkg = mapReviewPackageResponse(baseResponse('gap', {
      result: 'gap', unmatched_conditions: [{ attribute: 'surface_finish', expected: 'new', actual: 'old' }],
    }, { evidence: { status: 'current', confluence_page_id: 'CONF-7' } }), 'review-1');
    expect(pkg.sourceState).toBe('UNAVAILABLE');
    expect(dispatchBlockReason(pkg)).toContain('source');
  });

  it('does not enable dispatch for contradictory aggregate and detail results', () => {
    const pkg = mapReviewPackageResponse(baseResponse('gap', {
      result: 'covered', matched_conditions: [{ attribute: 'surface_finish', value: 'matte_epoxy' }],
    }), 'review-1');
    expect(pkg.coverageStatus).toBe('GAP');
    expect(dispatchBlockReason(pkg)).toContain('findings');
  });

  it('does not enable dispatch when the source is explicitly unavailable', () => {
    const pkg = mapReviewPackageResponse(baseResponse('gap', {
      result: 'gap', unmatched_conditions: [{ attribute: 'surface_finish', expected: 'new', actual: 'old' }],
    }, { sourceState: 'UNAVAILABLE' }), 'review-1');
    expect(dispatchBlockReason(pkg)).toContain('source');
  });

  it('does not attach a registered set to an unrelated condition row', () => {
    const pkg = mapReviewPackageResponse(baseResponse('unknown', {
      result: 'unknown',
      conditions: [
        { attribute_name: 'surface_finish', status: 'UNKNOWN', declared_value: null, proposed_value: null },
        { attribute_name: 'lighting', status: 'UNKNOWN', declared_value: null, proposed_value: null },
      ],
    }), 'review-1');
    expect(pkg.coverageDetails[0].allowedValues).toEqual(['matte_epoxy', 'matte epoxy']);
    expect(pkg.coverageDetails[1].allowedValues).toBeUndefined();
  });
});
