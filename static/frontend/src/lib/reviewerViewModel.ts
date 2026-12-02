import { ChangeIntent, PipelineTracePayload } from '../types';
import { coverageTone, Tone } from './status';

export type ReviewerVerdictState = 'GAP' | 'COVERED' | 'UNKNOWN' | 'STALE' | 'UNAVAILABLE' | 'MISSING';
export type ReviewerVerdictAction = 'inspect' | 'retry' | 'none';

export interface ReviewerVerdictModel {
  state: ReviewerVerdictState;
  tone: Tone;
  eyebrow: string;
  title: string;
  summary: string;
  beforeValue: string;
  afterValue: string;
  sourceLabel: string;
  action: ReviewerVerdictAction;
  actionLabel: string;
}

export interface ReviewerVerdictInput {
  candidate?: Pick<ChangeIntent, 'status' | 'currentValue' | 'proposedValue' | 'coverageResult' | 'pipelineReason'> | null;
  trace?: Pick<PipelineTracePayload, 'coverageResult' | 'reason' | 'quoteVerified' | 'linkedPageCount'> & { status?: PipelineTracePayload['status'] } | null;
  error?: string | null;
}

const isMissing = (value?: string | null) => {
  const normalized = (value || '').trim().toLowerCase();
  return !normalized || normalized === 'not loaded' || normalized === 'not recorded' || normalized === 'not extracted';
};

const displayValue = (value: string | null | undefined, fallback: string) => isMissing(value) ? fallback : value as string;

const sourceLabel = (trace: ReviewerVerdictInput['trace']) => {
  if (!trace) return 'No comparison trace in this session';
  if (!trace.quoteVerified) return 'Baseline quote not verified';
  return trace.linkedPageCount > 0
    ? `Verified baseline quote · ${trace.linkedPageCount} linked ${trace.linkedPageCount === 1 ? 'page' : 'pages'}`
    : 'Verified baseline quote';
};

/**
 * Build the reviewer-facing decision signal without inventing counts, telemetry, or safety claims.
 * A missing candidate is intentionally different from a candidate whose coverage result is unknown.
 */
export function buildReviewerVerdictModel({ candidate, trace, error }: ReviewerVerdictInput): ReviewerVerdictModel {
  const traceIsUnknown = trace?.status === 'UNKNOWN';
  const effectiveCandidate = traceIsUnknown ? undefined : candidate;
  const beforeValue = displayValue(effectiveCandidate?.currentValue, 'Not recorded');
  const afterValue = displayValue(effectiveCandidate?.proposedValue, 'Not extracted');
  const source = sourceLabel(trace);

  if (error) {
    return {
      state: 'UNAVAILABLE',
      tone: 'crit',
      eyebrow: 'Decision unavailable',
      title: 'Evidence connection failed',
      summary: error,
      beforeValue,
      afterValue,
      sourceLabel: 'Source response unavailable',
      action: 'retry',
      actionLabel: 'Retry evidence check',
    };
  }

  if (traceIsUnknown) {
    return {
      state: 'UNKNOWN',
      tone: 'unknown',
      eyebrow: 'Discovery inconclusive',
      title: 'Coverage could not be established',
      summary: trace?.reason || 'The change check returned UNKNOWN. Re-run it before reviewing a candidate.',
      beforeValue: 'No candidate',
      afterValue: 'No candidate',
      sourceLabel: 'No verified candidate from this run',
      action: 'retry',
      actionLabel: 'Re-run change check',
    };
  }

  if (!effectiveCandidate) {
    return {
      state: 'MISSING',
      tone: 'unknown',
      eyebrow: 'No candidate returned',
      title: 'No coverage verdict is available',
      summary: 'Run a change check to return a candidate before reviewing a condition delta.',
      beforeValue: 'No candidate',
      afterValue: 'No candidate',
      sourceLabel: 'No candidate to compare',
      action: 'retry',
      actionLabel: 'Run change check',
    };
  }

  if (effectiveCandidate.status === 'STALE') {
    return {
      state: 'STALE',
      tone: 'warn',
      eyebrow: 'Revalidation required',
      title: 'Source changed since discovery',
      summary: 'Re-run the change check before relying on this candidate’s verdict.',
      beforeValue,
      afterValue,
      sourceLabel: source,
      action: 'retry',
      actionLabel: 'Re-run change check',
    };
  }

  const result = (trace?.coverageResult || effectiveCandidate.coverageResult || '').toUpperCase();
  if (result === 'GAP') {
    return {
      state: 'GAP',
      tone: 'crit',
      eyebrow: 'Grounded comparison',
      title: 'Proposed condition is outside the baseline',
      summary: trace?.reason || effectiveCandidate.pipelineReason || 'The registered commissioning baseline does not establish coverage for the proposed condition.',
      beforeValue,
      afterValue,
      sourceLabel: source,
      action: 'inspect',
      actionLabel: 'Inspect evidence before review',
    };
  }

  if (result === 'COVERED') {
    return {
      state: 'COVERED',
      tone: 'ok',
      eyebrow: 'Grounded comparison',
      title: 'Proposed condition matches the baseline',
      summary: trace?.reason || effectiveCandidate.pipelineReason || 'The proposed value is established by the registered commissioning baseline.',
      beforeValue,
      afterValue,
      sourceLabel: source,
      action: 'inspect',
      actionLabel: 'Inspect evidence before review',
    };
  }

  return {
    state: 'UNKNOWN',
    tone: coverageTone(result) || 'unknown',
    eyebrow: 'Comparison incomplete',
    title: 'Coverage is not established',
    summary: trace?.reason || effectiveCandidate.pipelineReason || 'The source comparison did not return a coverage result. Review the evidence before deciding.',
    beforeValue,
    afterValue,
    sourceLabel: source,
    action: 'inspect',
    actionLabel: 'Inspect evidence to resolve',
  };
}
