import React, { useState } from 'react';
import { invokeWithTimeout } from '../hooks/useResolver';

interface WhatIfComparisonProps {
  candidateId?: string;
  deploymentId?: string;
  attribute: string;
  baselineValue: string;
  requestedValue: string;
  expectedEvidenceId?: string;
  expectedPageRevision?: number | string | null;
  isStale?: boolean;
}

interface CoverageResponse {
  evaluation?: {
    result?: string;
    explanation?: string;
  };
  coverageDetail?: {
    explanation?: string;
  };
}

const usableShortcut = (value: string) => {
  const normalized = value.trim().toLowerCase();
  return Boolean(normalized) && !['unknown', 'not recorded', 'not extracted'].includes(normalized);
};

const errorMessage = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error || 'Unknown resolver error');
  if (/permission denied|not authorized|unauthorized|forbidden|access denied/i.test(message)) {
    return 'This read-only comparison was denied because the baseline or deployment is not available to your current account.';
  }
  if (/stale|changed|revision|replaced/i.test(message)) {
    return 'This simulation was rejected because the registered baseline changed after this redline loaded. Refresh the redline before trying again.';
  }
  return `The read-only comparison is temporarily unavailable: ${message}. No result was returned; retry after checking the source.`;
};

const outcomeTitle = (result: string) => {
  switch (result.toLowerCase()) {
    case 'covered': return 'The hypothetical matches the registered baseline';
    case 'gap': return 'The hypothetical differs from the registered baseline';
    case 'alternative_path': return 'An alternative evidence path was returned';
    case 'unknown': return 'Coverage is not established';
    default: return 'The comparison returned an unclassified result';
  }
};

export const WhatIfComparison: React.FC<WhatIfComparisonProps> = ({
  deploymentId,
  attribute,
  baselineValue,
  requestedValue,
  expectedEvidenceId,
  expectedPageRevision,
  isStale = false,
}) => {
  const [hypotheticalValue, setHypotheticalValue] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ title: string; reason: string } | null>(null);
  const hasExpectedBinding = Boolean(
    expectedEvidenceId &&
    expectedPageRevision !== undefined &&
    expectedPageRevision !== null &&
    String(expectedPageRevision).trim()
  );
  const canCompare = Boolean(
    !isStale &&
    hasExpectedBinding &&
    deploymentId &&
    attribute.trim() &&
    hypotheticalValue.trim()
  );
  const setHypothetical = (value: string) => {
    setHypotheticalValue(value);
    setError(null);
    setOutcome(null);
  };

  const compare = async () => {
    const value = hypotheticalValue.trim();
    setError(null);
    setOutcome(null);
    if (!value) {
      setError('Enter a hypothetical value or use one of the loaded-value shortcuts. No comparison was run.');
      return;
    }
    if (!deploymentId || !attribute.trim()) {
      setError('The deployment or attribute is not available in this redline. Refresh before simulating.');
      return;
    }
    if (isStale || !hasExpectedBinding) {
      setError('This redline is stale or missing its evidence/page binding. Refresh before simulating.');
      return;
    }
    setPending(true);
    try {
      const response = await invokeWithTimeout<CoverageResponse>('evaluateCoverage', {
        deploymentId,
        proposedAttribute: attribute,
        proposedValue: value,
        expectedEvidenceId,
        expectedPageRevision,
      });
      const result = response?.evaluation?.result?.trim();
      const reason = response?.evaluation?.explanation || response?.coverageDetail?.explanation;
      if (!result || !reason) {
        throw new Error('The resolver returned no complete coverage result; no conclusion was fabricated.');
      }
      setOutcome({ title: outcomeTitle(result), reason });
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="andon-card" aria-labelledby="what-if-title" style={{ marginTop: '20px' }}>
      <div className="card-heading-row">
        <div>
          <h3 id="what-if-title" className="card-heading">What if the request changed?</h3>
          <p className="empty-state-text" style={{ marginBottom: 0 }}>
            Read-only comparison against the currently loaded, version-matched baseline. This does not change the candidate, review, Jira, or SQL.
          </p>
        </div>
        <span className="semantics-badge">EXPERIMENT ONLY · NOT SAFETY OR APPROVAL</span>
      </div>
      <div style={{ display: 'grid', gap: '12px', marginTop: '16px' }}>
        <label htmlFor="what-if-value"><strong>Hypothetical {attribute || 'condition'} value</strong></label>
        <input
          id="what-if-value"
          className="modal-textarea"
          type="text"
          value={hypotheticalValue}
          onChange={event => setHypothetical(event.target.value)}
          placeholder="Type a value to compare"
          disabled={pending}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            className="btn btn-outline-subtle btn-sm"
            type="button"
            onClick={() => setHypothetical(baselineValue)}
            disabled={pending || !usableShortcut(baselineValue)}
          >
            Use baseline: {baselineValue || 'not recorded'}
          </button>
          <button
            className="btn btn-outline-subtle btn-sm"
            type="button"
            onClick={() => setHypothetical(requestedValue)}
            disabled={pending || !usableShortcut(requestedValue)}
          >
            Use request: {requestedValue || 'not recorded'}
          </button>
          <button className="btn btn-primary btn-sm" type="button" onClick={compare} disabled={pending || !canCompare}>
            {pending ? 'Comparing…' : 'Run read-only comparison'}
          </button>
        </div>
        {isStale && <p role="alert" className="empty-state-text">Simulation disabled: the loaded redline is stale. Refresh it before comparing.</p>}
        {!isStale && !hasExpectedBinding && <p role="alert" className="empty-state-text">Simulation disabled: no expected evidence ID and page revision are bound to this redline.</p>}
        {pending && <p role="status" aria-live="polite" className="empty-state-text">Checking the authorized baseline; no record is being changed.</p>}
        {error && <p role="alert" className="empty-state-text">{error}</p>}
        {outcome && (
          <div role="status" aria-live="polite" className="redline-alert-box" style={{ marginTop: '4px' }}>
            <strong>{outcome.title}</strong>
            <p style={{ margin: '6px 0 0' }}>{outcome.reason}</p>
          </div>
        )}
      </div>
    </section>
  );
};
