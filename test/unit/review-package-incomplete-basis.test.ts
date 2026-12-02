import { dispatchBlockReason, mapReviewPackageResponse } from '../../static/frontend/src/lib/reviewPackageViewModel';

const mismatch = { attribute: 'surface_finish', expected: 'gloss', actual: 'matte' };
const view = (detail: unknown, revision: unknown = 1, sourceState: unknown = 'CURRENT') => mapReviewPackageResponse({
  reviewDecision: { id: 'r', coverage_result: 'gap', review_status: 'confirmed_gap' },
  changeIntent: { id: 'i', proposed_attribute: 'surface_finish', proposed_value: 'gloss' },
  evidence: { confluence_page_id: '6520833', confluence_page_version: revision, status: 'current' },
  sourceState, coverageDetail: detail,
}, 'r');

describe('review package needs a specific positive basis', () => {
  it('cannot manufacture a mismatch row from an aggregate label alone', () => {
    const pkg = view({ result: 'gap' });
    expect(dispatchBlockReason(pkg)).not.toBeNull();
    expect(pkg.decisionBasis.didNotMatch).toEqual([]);
    expect(pkg.coverageDetails[0].status).toBe('UNKNOWN');
  });
  it.each([
    [{ ...mismatch, attribute: 'lighting' }],
    [{ ...mismatch, expected: '' }],
    [{ ...mismatch, actual: '' }],
    [{ ...mismatch, expected: 'a different change' }],
  ])('blocks dispatch when a recorded mismatch is unrelated or incomplete (%j)', (row) => {
    expect(dispatchBlockReason(view({ result: 'gap', unmatched_conditions: [row] }))).not.toBeNull();
  });
  it('blocks contradictory matched and unmatched findings for the same attribute', () => {
    expect(dispatchBlockReason(view({ result: 'gap', unmatched_conditions: [mismatch], matched_conditions: [{ attribute: 'surface_finish', value: 'matte' }] }))).not.toBeNull();
  });
  it.each(['', 0, -1, 'not a revision', 1.5])('rejects an unusable source revision (%j)', revision => {
    expect(view({ result: 'gap', unmatched_conditions: [mismatch] }, revision).sourceState).toBe('UNAVAILABLE');
  });
  it('does not treat an unrecognized explicit source state as current', () => {
    expect(view({ result: 'gap', unmatched_conditions: [mismatch] }, 1, 'ERROR').sourceState).toBe('UNAVAILABLE');
  });
  it('can display a legacy mismatch summary but cannot dispatch it without its producer condition record', () => {
    const pkg = view({ result: 'gap', unmatched_conditions: [mismatch] });
    expect(pkg.decisionBasis.didNotMatch).toEqual(['surface_finish']);
    expect(dispatchBlockReason(pkg)).not.toBeNull();
  });
  it('retains a usable human action for a grounded mismatch on the actual change', () => {
    const pkg = view({ result: 'gap', conditions: [{ attribute_name: mismatch.attribute, status: 'GAP', proposed_value: mismatch.expected, declared_value: mismatch.actual }], unmatched_conditions: [mismatch] });
    expect(pkg.decisionBasis.didNotMatch).toEqual(['surface_finish']);
    expect(dispatchBlockReason(pkg)).toBeNull();
  });
});
