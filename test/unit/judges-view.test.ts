import { buildReviewerVerdictModel } from '../../static/frontend/src/lib/reviewerViewModel';
import { CandidateStatus } from '../../static/frontend/src/types';

describe('reviewer verdict view-model', () => {
  const candidate = {
    status: CandidateStatus.CANDIDATE,
    currentValue: 'matte_epoxy',
    proposedValue: 'high_gloss_clear_finish',
    coverageResult: 'GAP',
    pipelineReason: 'The selected baseline does not establish coverage of the proposed condition.',
  } as const;

  it('makes a grounded gap actionable without claiming safety clearance', () => {
    const model = buildReviewerVerdictModel({
      candidate,
      trace: { coverageResult: 'GAP', reason: candidate.pipelineReason, quoteVerified: true, linkedPageCount: 1 },
    });

    expect(model.state).toBe('GAP');
    expect(model.beforeValue).toBe('matte_epoxy');
    expect(model.afterValue).toBe('high_gloss_clear_finish');
    expect(model.action).toBe('inspect');
    expect(model.actionLabel).toContain('Inspect evidence');
    expect(model.summary).toContain('does not establish coverage');
  });

  it('keeps an absent coverage result as unknown, not as a gap', () => {
    const model = buildReviewerVerdictModel({
      candidate: { ...candidate, coverageResult: null },
    });

    expect(model.state).toBe('UNKNOWN');
    expect(model.tone).toBe('unknown');
    expect(model.title).toBe('Coverage is not established');
    expect(model.action).toBe('inspect');
  });

  it('distinguishes no candidate from an unknown candidate and offers a safe retry', () => {
    const model = buildReviewerVerdictModel({});

    expect(model.state).toBe('MISSING');
    expect(model.beforeValue).toBe('No candidate');
    expect(model.afterValue).toBe('No candidate');
    expect(model.action).toBe('retry');
    expect(model.actionLabel).toBe('Run change check');
  });

  it('surfaces a completed UNKNOWN trace and does not reuse an older candidate', () => {
    const model = buildReviewerVerdictModel({
      candidate,
      trace: { status: 'UNKNOWN', coverageResult: null, reason: 'Graph returned nothing.', quoteVerified: false, linkedPageCount: 0 },
    });

    expect(model.state).toBe('UNKNOWN');
    expect(model.summary).toBe('Graph returned nothing.');
    expect(model.beforeValue).toBe('No candidate');
    expect(model.afterValue).toBe('No candidate');
    expect(model.action).toBe('retry');
    expect(model.actionLabel).toBe('Re-run change check');
  });

  it('requires revalidation for stale evidence instead of reusing its old verdict', () => {
    const model = buildReviewerVerdictModel({
      candidate: { ...candidate, status: CandidateStatus.STALE, coverageResult: 'GAP' },
    });

    expect(model.state).toBe('STALE');
    expect(model.actionLabel).toBe('Re-run change check');
    expect(model.summary).toContain('before relying');
  });

  it('surfaces resolver failure as unavailable and keeps the retry action explicit', () => {
    const model = buildReviewerVerdictModel({ candidate, error: 'Confluence is unavailable.' });

    expect(model.state).toBe('UNAVAILABLE');
    expect(model.tone).toBe('crit');
    expect(model.summary).toBe('Confluence is unavailable.');
    expect(model.actionLabel).toBe('Retry evidence check');
  });
});
