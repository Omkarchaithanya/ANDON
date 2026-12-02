import React, { useEffect, useState, useRef } from 'react';
import { useReviewState } from '../hooks/useReviewState';
import { StaleRibbon } from '../components/StaleRibbon';
import { WhatIfComparison } from '../components/WhatIfComparison';
import { SourceLink } from '../components/SourceLink';

interface EvidenceRedlineProps {
  changeIntentId: string;
  onBack: () => void;
  onProceedToReview: (reviewDecisionId: string) => void;
}

export const EvidenceRedline: React.FC<EvidenceRedlineProps> = ({
  changeIntentId,
  onBack,
  onProceedToReview,
}) => {
  const {
    redlineData,
    loading,
    error,
    loadRedline,
    confirmCandidate,
    dismissCandidate,
  } = useReviewState();

  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [dismissModalOpen, setDismissModalOpen] = useState(false);
  const [dismissReason, setDismissReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dismissModalOpen && dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [dismissModalOpen]);

  useEffect(() => {
    if (changeIntentId) {
      loadRedline(changeIntentId);
    }
  }, [changeIntentId, loadRedline]);

  const handleConfirm = async () => {
    if (!redlineData || !redlineData.changeIntent) return;
    setConfirmError(null);
    setIsProcessing(true);
    try {
      const reviewDecisionId = await confirmCandidate(
        changeIntentId,
        redlineData.changeIntent.deploymentId || '',
        redlineData.changeIntent.changedAttribute,
        redlineData.changeIntent.proposedValue
      );
      onProceedToReview(reviewDecisionId);
    } catch (err: any) {
      setConfirmError(err?.message || 'Failed to record relationship confirmation.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDismiss = async () => {
    if (!dismissReason.trim()) return;
    setConfirmError(null);
    setIsProcessing(true);
    try {
      await dismissCandidate(changeIntentId, dismissReason.trim());
      setDismissModalOpen(false);
      onBack();
    } catch (err: any) {
      setConfirmError(err?.message || 'Failed to dismiss the relationship. Your reason has been preserved; try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (loading && !isProcessing) {
    return (
      <div className="evidence-redline-view">
        <div className="redline-top-action-bar">
          <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
            ← Back to overview
          </button>
        </div>
        <div className="andon-card" style={{ marginTop: '20px', textAlign: 'center', padding: '40px' }}>
          <p className="empty-state-text">Loading evidence redline from platform...</p>
          <button
            className="btn btn-outline-subtle btn-sm"
            style={{ marginTop: '12px' }}
            onClick={() => loadRedline(changeIntentId)}
          >
            ↻ Retry Resolver Call
          </button>
        </div>
      </div>
    );
  }

  if (changeIntentId && error && !redlineData) {
    return (
      <div className="evidence-redline-view">
        <div className="empty-state-card andon-card" role="alert">
          <div className="empty-state-glyph">⚠️</div>
          <h3 className="empty-state-title">Evidence could not be loaded</h3>
          <p className="empty-state-text">{String((error as any)?.message || error)}</p>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => loadRedline(changeIntentId)}>↻ Retry</button>
            <button className="btn btn-outline-subtle" onClick={onBack}>← Back to overview</button>
          </div>
        </div>
      </div>
    );
  }
  if (changeIntentId && !redlineData && !error) {
    return (
      <div className="evidence-redline-view">
        <div className="andon-card" style={{ marginTop: '20px', textAlign: 'center', padding: '40px' }}>
          <p className="empty-state-text">Loading evidence redline from platform...</p>
        </div>
      </div>
    );
  }
  if (!changeIntentId || !redlineData || !redlineData.changeIntent) {
    return (
      <div className="evidence-redline-view">
        <div className="empty-state-card andon-card">
          <div className="empty-state-glyph">📋</div>
          <h3 className="empty-state-title">
            No Candidate Selected
          </h3>
          <p className="empty-state-text">
            Select an operating-assumption candidate from Change Intake to inspect the evidence redline.
          </p>
          <button className="btn btn-primary" onClick={onBack}>
            ← Back to Change Intake
          </button>
        </div>
      </div>
    );
  }

  const candidate = redlineData.changeIntent;
  const proposed = redlineData.proposedSource;
  const baseline = redlineData.commissionedSource;
  const normalise = (value: string) => value.trim().toLowerCase();
  const hasRecordedDelta = Boolean(candidate.currentValue && candidate.proposedValue) &&
    !['unknown', 'not recorded', 'not extracted'].includes(normalise(candidate.currentValue)) &&
    !['unknown', 'not recorded', 'not extracted'].includes(normalise(candidate.proposedValue)) &&
    normalise(candidate.currentValue) !== normalise(candidate.proposedValue);
  const proposedReadLabel = proposed.isStale ? 'Source needs refresh' : 'Source returned';
  const baselineReadLabel = baseline.isStale ? 'Baseline needs refresh' : 'Baseline returned';
  const verifiedMembership = redlineData.graphContext?.verifiedRootToBaseline === true;
  const localRegistryLabel = redlineData.graphContext?.path?.length ? 'Local registry context' : 'No local context';
  const baselineMembershipLabel = verifiedMembership ? 'Verified root → baseline membership' : 'Membership not verified';
  const ownerLabel = redlineData.graphContext?.ownerName && redlineData.graphContext.ownerName !== 'Unknown Owner'
    ? 'Owner ID returned'
    : 'Owner not recorded';

  return (
    <div className="evidence-redline-view" aria-label="Evidence Redline Screen">
      {/* Top Navigation & Header */}
      <div className="redline-top-action-bar">
        <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
          ← Back to overview
        </button>
        <div className="redline-header-titles">
          <h2 className="redline-main-title">Evidence Redline &amp; Provenance Inspection</h2>
          <p className="redline-main-subtitle">
            Side-by-side examination: Jira Work Order ({proposed.sourceRef}) vs Confluence Commissioning Baseline ({baseline.sourceRef} rev {baseline.version})
          </p>
        </div>
      </div>

      {(error || confirmError) && (
        <div className="redline-alert-box alert-error">
          <strong>Verification Notice:</strong> {error || confirmError}
        </div>
      )}

      {baseline.isStale && (
        <div style={{ marginBottom: '16px' }}>
          <StaleRibbon
            sourceRef={baseline.sourceRef}
            reviewedVersion={baseline.version}
            currentVersion={null}
            onRefreshReview={() => loadRedline(changeIntentId)}
          />
        </div>
      )}

      {/* Dual Side-by-Side Comparison Cards with Center Divergence */}
      <div className="redline-comparison-grid">
        {/* Left Card: Jira Work Order */}
        <div className="andon-card redline-source-card source-jira">
          <div className="source-card-header">
            <div className="source-badge-wrap">
              <span className="source-type-pill pill-jira">SOURCE 1: JIRA WORK REQUEST</span>
              <span className="source-ref-badge">{proposed.sourceRef}</span>
              <SourceLink kind="jira" id={proposed.sourceId} label={`Open ${proposed.sourceRef}`} />
            </div>
            <span className="source-status-live">{proposedReadLabel}</span>
          </div>

          <div className="source-card-meta">
            <span>Target Zone: <strong>{candidate.zone || 'Unknown'}</strong></span>
            <span>Recorded due date: <strong>{redlineData.recordedDueDate || 'No date recorded'}</strong></span>
          </div>

          <div className="source-quote-container">
            <span className="quote-label">VERBATIM QUOTE FROM JIRA WORK REQUEST:</span>
            <blockquote className="source-quote-text">
              “{proposed.text}”
            </blockquote>
          </div>

          <div className="source-extracted-condition">
            <div className="extracted-pill proposed-pill">
              <span className="dot-orange">●</span>
              <span>Proposed Value: <code>{candidate.proposedValue}</code></span>
            </div>
            <span className="extracted-hint">Extracted condition candidate from facilities text</span>
          </div>

          <div className="source-card-footer">
            <span>READ RESULT: Jira content returned</span>
            <span>SOURCE: Jira resolver response</span>
          </div>
        </div>

        {/* Center Divergence Badge Column */}
        <div className="redline-center-divergence-col">
          <div className="divergence-indicator-card">
            <span className="divergence-glyph">{hasRecordedDelta ? '≠' : '?'}</span>
            <span className="divergence-label">{hasRecordedDelta ? 'VALUE DIFFERENCE' : 'COMPARISON UNAVAILABLE'}</span>
            <div className="divergence-diff">
              <span className="diff-val diff-old">{candidate.currentValue}</span>
              <span className="diff-arrow">➔</span>
              <span className="diff-val diff-new">{candidate.proposedValue}</span>
            </div>
          </div>
        </div>

        {/* Right Card: Confluence Commissioning Baseline */}
        <div className="andon-card redline-source-card source-confluence">
          <div className="source-card-header">
            <div className="source-badge-wrap">
              <span className="source-type-pill pill-confluence">SOURCE 2: CONFLUENCE BASELINE</span>
              <span className="source-ref-badge">{baseline.sourceRef} rev {baseline.version}</span>
              <SourceLink kind="confluence" id={baseline.sourceId} label={`Open ${baseline.sourceRef}`} />
            </div>
            <span className="source-status-live">{baselineReadLabel}</span>
          </div>

          <div className="source-card-meta">
            <span>Deployment: <strong>{candidate.deployment || 'Unknown'}</strong></span>
            <span>Attribute: <strong>{candidate.changedAttribute || 'Unknown'}</strong></span>
          </div>

          <div className="source-quote-container">
            <span className="quote-label">REGISTERED BASELINE CLAUSE:</span>
            <blockquote className="source-quote-text">
              “{baseline.text}”
            </blockquote>
          </div>

          <div className="source-extracted-condition">
            <div className="extracted-pill documented-pill">
              <span className="dot-blue">●</span>
              <span>Documented Baseline: <code>{candidate.currentValue}</code></span>
            </div>
            <span className="extracted-hint">Declared in {candidate.deployment || 'Robot'} Commissioning Baseline</span>
          </div>

          <div className="source-card-footer">
            <span>READ RESULT: Baseline content returned</span>
            <span>SOURCE: Confluence resolver response</span>
          </div>
        </div>
      </div>

      {/* Teamwork Graph Traversal Card */}
      <div className="andon-card graph-traversal-fullcard">
        <div className="graph-traversal-header">
          <div className="traversal-title-group">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <h3 className="card-heading">Registry Context &amp; Provenance</h3>
          </div>
          <span className="semantics-badge">{verifiedMembership ? 'VERIFIED ROOT → BASELINE MEMBERSHIP' : 'RECORDED REGISTRY CONTEXT · GRAPH EDGES NOT VERIFIED'}</span>
        </div>

        <div className="traversal-chain-row">
          <div className="chain-step-pill">
            <span className="step-icon">🏢</span>
            <div className="step-info">
              <span className="step-type">SITE REGISTRY</span>
              <strong className="step-title">Site Registry Anchor</strong>
            </div>
            <span className="step-perm-tag">{localRegistryLabel}</span>
          </div>

          <span className="chain-step-arrow">➔</span>

          <div className="chain-step-pill">
            <span className="step-icon">📍</span>
            <div className="step-info">
              <span className="step-type">FACILITY ZONE</span>
              <strong className="step-title">Zone: {candidate.zone || 'Unknown'}</strong>
            </div>
            <span className="step-perm-tag">{localRegistryLabel}</span>
          </div>

          <span className="chain-step-arrow">➔</span>

          <div className="chain-step-pill">
            <span className="step-icon">🤖</span>
            <div className="step-info">
              <span className="step-type">ROBOT DEPLOYMENT</span>
              <strong className="step-title">Deployment: {candidate.deployment || 'Unknown'}</strong>
            </div>
            <span className="step-perm-tag">{localRegistryLabel}</span>
          </div>

          <span className="chain-step-arrow">➔</span>

          <div className="chain-step-pill">
            <span className="step-icon">📋</span>
            <div className="step-info">
              <span className="step-type">COMMISSIONING ODD</span>
              <strong className="step-title">{baseline.sourceRef}</strong>
            </div>
            <span className="step-perm-tag">{baselineMembershipLabel}</span>
          </div>

          <span className="chain-step-arrow">➔</span>

          <div className="chain-step-pill owner-pill">
            <span className="step-icon">👤</span>
            <div className="step-info">
              <span className="step-type">DOCUMENT OWNER</span>
              <strong className="step-title">{redlineData.graphContext?.ownerName || 'Owner not recorded'}</strong>
            </div>
            <span className="step-perm-tag">{ownerLabel}</span>
          </div>
        </div>
      </div>

      {/* The Stamp: Human Confirmation Ceremony */}
      <div className="andon-card the-stamp-card">
        <div className="stamp-header">
          <div className="stamp-badge">
            <span>ANDON REVIEW</span>
            <span>HUMAN RELATIONSHIP CONFIRMATION</span>
          </div>
          <div className="stamp-authority-info">
            ACTION: HUMAN CONFIRMATION (SEPARATE WRITE ACTION)
          </div>
        </div>

        <div className="stamp-body">
          <h3 className="stamp-title">
            Confirm Operating Assumption Relationship
          </h3>
          <p className="stamp-description">
            Confirming this candidate asserts that the planned {candidate.changedAttribute || 'condition'} modification in {candidate.zone || 'the zone'}{' '}
            intersects the declared operating conditions of {candidate.deployment || 'the deployment'}. This generates an evidence coverage
            evaluation and review package.
          </p>

          <div className="stamp-summary-box">
            <div className="stamp-summary-item">
              <span className="item-label">Deployment:</span>
              <strong>{candidate.deployment}</strong>
            </div>
            <div className="stamp-summary-item">
              <span className="item-label">Location:</span>
              <strong>{candidate.zone}</strong>
            </div>
            <div className="stamp-summary-item">
              <span className="item-label">Attribute:</span>
              <strong>{candidate.changedAttribute}</strong>
            </div>
            <div className="stamp-summary-item">
              <span className="item-label">Evaluation:</span>
              <strong className="code-proposed">{candidate.currentValue} ➔ {candidate.proposedValue}</strong>
            </div>
          </div>

          <div className="stamp-action-row">
            <button
              className="btn btn-inspect-orange btn-lg"
              onClick={handleConfirm}
              disabled={loading || isProcessing || proposed.isStale || baseline.isStale || !candidate.deploymentId}
            >
              {isProcessing ? 'Computing Coverage...' : 'Confirm Relationship & Compute Coverage ➔'}
            </button>
            <button
              className="btn btn-outline-subtle btn-lg"
              onClick={() => setDismissModalOpen(true)}
              disabled={loading || isProcessing}
            >
              Dismiss Candidate (Not Related)
            </button>
          </div>
        </div>
      </div>

      <WhatIfComparison
        key={`${candidate.id}:${baseline.evidenceId || ''}:${baseline.version ?? ''}`}
        candidateId={candidate.id}
        deploymentId={candidate.deploymentId}
        attribute={candidate.changedAttribute}
        baselineValue={candidate.currentValue}
        requestedValue={candidate.proposedValue}
        expectedEvidenceId={baseline.evidenceId}
        expectedPageRevision={baseline.version}
        isStale={proposed.isStale || baseline.isStale}
      />

      {/* Dismissal Dialog Modal */}
      {dismissModalOpen && (
        <dialog ref={dialogRef} className="andon-modal-overlay" aria-labelledby="dismiss-title" onCancel={e => { if (isProcessing) e.preventDefault(); else setDismissModalOpen(false); }}>
          <div className="andon-modal-card">
            <div className="modal-header">
              <h3 id="dismiss-title" className="modal-title">Dismiss Candidate Relationship</h3>
              <button
                className="modal-close-btn"
                aria-label="Close dismissal dialog"
                disabled={isProcessing}
                onClick={() => setDismissModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <p className="modal-description">
              Provide an engineering justification for why this facilities work order does not intersect {candidate.deployment || 'the robot deployment'}.
            </p>
            <textarea
              className="modal-textarea"
              aria-label="Dismissal reason"
              autoFocus
              rows={3}
              placeholder="e.g. Facilities work applies exclusively to overhead ducting."
              value={dismissReason}
              disabled={isProcessing}
              onChange={(e) => setDismissReason(e.target.value)}
            />
            {confirmError && <p role="alert">{confirmError}</p>}
            <div className="modal-actions">
              <button
                className="btn btn-outline-subtle"
                onClick={() => setDismissModalOpen(false)}
                disabled={isProcessing}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={handleDismiss}
                disabled={isProcessing || !dismissReason.trim()}
              >
                {isProcessing ? 'Recording...' : 'Confirm Dismissal'}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
};
