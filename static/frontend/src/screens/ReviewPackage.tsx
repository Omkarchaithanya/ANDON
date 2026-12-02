import React, { useEffect, useState } from 'react';
import { useReviewState } from '../hooks/useReviewState';
import { dispatchBlockReason } from '../lib/reviewPackageViewModel';
import { SourceLink } from '../components/SourceLink';
import { HandoffOutcomeStatus } from '../types';

interface ReviewPackageProps {
  reviewDecisionId: string;
  onBack: () => void;
  onMutationComplete?: () => void;
}

export const ReviewPackage: React.FC<ReviewPackageProps> = ({
  reviewDecisionId,
  onBack,
  onMutationComplete,
}) => {
  const {
    packageData,
    loading,
    error,
    loadReviewPackage,
    approveFollowup,
    checkFollowupOutcome,
  } = useReviewState();

  const [createdIssueKey, setCreatedIssueKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [handoffOutcome, setHandoffOutcome] = useState<{ status: HandoffOutcomeStatus; issueKey?: string; readOnly?: boolean } | null>(null);
  const [isCheckingOutcome, setIsCheckingOutcome] = useState(false);

  const [targetProject, setTargetProject] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (reviewDecisionId) {
      loadReviewPackage(reviewDecisionId);
    }
  }, [reviewDecisionId, loadReviewPackage]);

  useEffect(() => {
    if (packageData?.createdIssueKey) {
      setCreatedIssueKey(packageData.createdIssueKey);
    }
    if (packageData?.handoffOutcome) setHandoffOutcome(packageData.handoffOutcome);
    if (packageData?.followUp) {
      if (packageData.followUp.projectKey) setTargetProject(packageData.followUp.projectKey);
      if (packageData.followUp.summary) setSummary(packageData.followUp.summary);
      if (packageData.followUp.description) setDescription(packageData.followUp.description);
    }
  }, [packageData]);

  const handleApprove = async () => {
    if (handoffOutcome?.status === 'pending' || handoffOutcome?.status === 'uncertain') return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const sanitizedDescription = description;

      const res: any = await approveFollowup(
        reviewDecisionId,
        targetProject,
        summary,
        sanitizedDescription
      );

      if (res && (res.issueKey || res.createdIssueKey)) {
        const issueKey = res.issueKey || res.createdIssueKey;
        setCreatedIssueKey(issueKey);
        setHandoffOutcome({ status: res.duplicate ? 'replayed' : 'created', issueKey });
        onMutationComplete?.();
      } else if (res?.status) {
        setHandoffOutcome({ status: res.status, issueKey: res.issueKey, readOnly: true });
      } else {
        throw new Error('Follow-up task created without returned issue key.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to dispatch follow-up task.');
      // A timeout or pending claim is resolved only through a read-only check;
      // never retry creation from the browser after an ambiguous response.
      try {
        const checked: any = await checkFollowupOutcome(reviewDecisionId);
        if (checked?.status === 'pending' || checked?.status === 'uncertain' || checked?.status === 'created') {
          setHandoffOutcome({ status: checked.reconciled || checked.duplicate ? 'replayed' : checked.status, issueKey: checked.issueKey, readOnly: true });
          setSubmitError(null);
          onMutationComplete?.();
        }
      } catch { /* Preserve the original mutation error and let the user retry the read-only check. */ }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckOutcome = async () => {
    setIsCheckingOutcome(true);
    setSubmitError(null);
    try {
      const checked: any = await checkFollowupOutcome(reviewDecisionId);
      setHandoffOutcome({ status: checked?.status || 'uncertain', issueKey: checked?.issueKey, readOnly: true });
      if (checked?.issueKey) setCreatedIssueKey(checked.issueKey);
    } catch (err: any) {
      setSubmitError(err?.message || 'The persisted handoff outcome could not be checked.');
    } finally {
      setIsCheckingOutcome(false);
    }
  };

  if (loading) {
    return (
      <div className="review-package-view">
        <div className="redline-top-action-bar">
          <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
            ← Back to overview
          </button>
        </div>
        <div className="andon-card" style={{ marginTop: '20px', textAlign: 'center', padding: '40px' }}>
          <p className="empty-state-text">Loading review package from platform...</p>
          <button
            className="btn btn-outline-subtle btn-sm"
            onClick={() => reviewDecisionId && loadReviewPackage(reviewDecisionId)}
          >
            ↻ Retry Resolver Call
          </button>
        </div>
      </div>
    );
  }

  if (!reviewDecisionId || !packageData) {
    return (
      <div className="review-package-view">
        {error && <div className="redline-alert-box alert-error" role="alert"><strong>Review package unavailable:</strong> {error}</div>}
        <div className="empty-state-card andon-card">
          <div className="empty-state-glyph">📦</div>
          <h3 className="empty-state-title">
            No Review Package Selected
          </h3>
          <p className="empty-state-text">
            Confirm an evidence candidate in Change Intake and Evidence Redline to generate a review package.
          </p>
          <button className="btn btn-primary" onClick={onBack}>
            ← Back to Change Intake
          </button>
        </div>
      </div>
    );
  }

  const dispatchBlockedReason = dispatchBlockReason(packageData);
  const statusClass = packageData.decisionBasis.integrityIssue ? 'pill-unknown' : packageData.coverageStatus === 'GAP' ? 'pill-gap' : packageData.coverageStatus === 'COVERED' ? 'pill-covered' : 'pill-unknown';

  return (
    <div className="review-package-view" aria-label="Review Package &amp; Handoff Screen">
      {/* Top Action Bar */}
      <div className="redline-top-action-bar">
        <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
          ← Back to overview
        </button>
        <div className="redline-header-titles">
          <h2 className="redline-main-title">Deterministic Coverage Evaluation &amp; Engineering Handoff</h2>
          <p className="redline-main-subtitle">
            Evaluating planned changes against {packageData.reviewer?.deployment || 'declared'} commissioning baseline scope
          </p>
        </div>
      </div>

      {(error || submitError) && (
        <div className="redline-alert-box alert-error">
          <strong>Dispatch Notice:</strong> {error || submitError}
        </div>
      )}

      <div className="andon-card continuity-source-receipt" aria-label="Authorized source receipt">
        <div><span className="basis-label">ORIGINAL REQUEST</span><SourceLink kind="jira" id={packageData.originalRequestKey} label={packageData.originalRequestKey || 'Request unavailable'} /></div>
        <div><span className="basis-label">RECORDED DUE DATE</span><strong>{packageData.recordedDueDate || 'No date recorded'}</strong></div>
        <div><span className="basis-label">BASELINE</span><SourceLink kind="confluence" id={packageData.sourcePageId} label={packageData.evidenceSourceRef} /></div>
      </div>

      {/* Coverage Status Evaluation Card */}
      <div className="andon-card coverage-evaluation-card">
        <div className="coverage-eval-header">
          <div className="eval-status-group">
            <span className={`eval-status-pill ${statusClass}`}>
              {packageData.decisionBasis.integrityIssue
                ? 'RECORDED RESULT · EVIDENCE INCOMPLETE'
                : packageData.coverageStatus === 'UNKNOWN'
                ? 'UNKNOWN COVERAGE STATUS'
                : packageData.coverageStatus === 'GAP'
                ? 'PROSPECTIVE COVERAGE GAP'
                : 'COVERED BY BASELINE'}
            </span>
            <span className="eval-mode-tag">DETERMINISTIC ENGINE // SET MEMBERSHIP</span>
          </div>
          <span className="source-ref-badge">{packageData.evidenceSourceRef}</span>
        </div>

        <div className="coverage-finding-quote">
          “{packageData.gapExplanation}”
        </div>

        {/* Condition Comparison Breakdown Table */}
        <div className="coverage-breakdown-table-wrap">
          <table className="coverage-table">
            <thead>
              <tr>
                <th>OPERATING ATTRIBUTE</th>
                <th>DECLARED COMMISSIONING BASELINE</th>
                <th>PROPOSED FACILITIES WORK</th>
                <th>EVALUATION RESULT</th>
              </tr>
            </thead>
            <tbody>
              {packageData.coverageDetails.length > 0 ? (
                packageData.coverageDetails.map((cond, idx) => (
                  <tr key={idx}>
                    <td><strong>{cond.conditionName}</strong></td>
                    <td>
                      <code>{cond.actualValue || 'Unavailable'}</code>
                      {cond.allowedValues && cond.allowedValues.length > 0 && (
                        <div className="allowed-set-note">Registered set: {cond.allowedValues.join(' · ')}</div>
                      )}
                    </td>
                    <td><code className="code-proposed">{cond.expectedValue}</code></td>
                    <td>
                      <span className={cond.status === 'COVERED' ? 'badge-covered' : cond.status === 'GAP' ? 'badge-gap' : 'badge-unknown'}>
                        {cond.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>
                    No conditions recorded in baseline scope. Status is Unknown.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="andon-card decision-basis-card" aria-label="Decision basis">
        <div className="card-top-row">
          <div className="card-title-group">
            <span className="header-icon">⊙</span>
            <h3 className="card-heading">Decision basis</h3>
          </div>
          <span className={`source-state-tag source-state-${packageData.sourceState.toLowerCase()}`}>{packageData.sourceState}</span>
        </div>
        <div className="decision-basis-grid">
          <div><span className="basis-label">MATCHED</span><p>{packageData.decisionBasis.matched.length > 0 ? packageData.decisionBasis.matched.join(', ') : 'None recorded'}</p></div>
          <div><span className="basis-label">DID NOT MATCH</span><p>{packageData.decisionBasis.didNotMatch.length > 0 ? packageData.decisionBasis.didNotMatch.join(', ') : 'None recorded'}</p></div>
          <div><span className="basis-label">MISSING / UNAVAILABLE</span><p>{packageData.decisionBasis.missing.length > 0 ? packageData.decisionBasis.missing.join(', ') : 'None recorded'}</p></div>
        </div>
        {packageData.decisionBasis.integrityIssue && <p role="status"><strong>Evidence check:</strong> {packageData.decisionBasis.integrityIssue}</p>}
        <p className="decision-basis-source"><strong>Source revision:</strong> {packageData.decisionBasis.sourceRevision}</p>
        {packageData.sourceStateReason && <p className="decision-basis-source"><strong>Source verification:</strong> {packageData.sourceStateReason}</p>}
        <p className="decision-basis-action"><strong>Human action:</strong> {packageData.decisionBasis.humanAction}</p>
        <p className="decision-basis-disclaimer">{packageData.decisionBasis.notAuthorization}</p>
      </div>

      {/* Two-Clock Timeline Card */}
      <div className="andon-card timeline-card">
        <div className="card-top-row">
          <div className="card-title-group">
            <span className="header-icon">⏱️</span>
            <h3 className="card-heading">Two-Clock Revalidation Timeline</h3>
          </div>
          <span className="meta-value">Coordination Window</span>
        </div>

        <div className="two-clock-grid">
          <div className="clock-col clock-facilities">
            <div className="clock-col-header">
              <span className="clock-icon">🏢</span>
              <strong>Clock 1: Facilities Execution Window</strong>
            </div>
            <p className="clock-time">Consult the source work request</p>
            <p className="clock-desc">
              ANDON does not authorize or schedule physical modifications.
            </p>
          </div>

          <div className="clock-divider-arrow">➔</div>

          <div className="clock-col clock-robotics">
            <div className="clock-col-header">
              <span className="clock-icon">🤖</span>
              <strong>Clock 2: Robotics Revalidation Deadline</strong>
            </div>
            <p className="clock-time">Deadline requires reviewer agreement</p>
            <p className="clock-desc">
              Coordinate the review with the responsible engineering and facilities teams.
            </p>
          </div>
        </div>
      </div>

      {/* Engineering Handoff Dispatch Card */}
      <div className="andon-card handoff-dispatch-card">
        <div className="card-top-row">
          <div className="card-title-group">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
            <h3 className="card-heading">Engineering Handoff &amp; Dispatch</h3>
          </div>
          <span className="jira-key-pill">Target Project: {targetProject}</span>
        </div>

        {createdIssueKey ? (
          <div className="dispatch-success-banner">
            <div className="success-icon-wrap">✓</div>
            <div className="success-content">
              <h4 className="success-title">Follow-up Task Dispatched Successfully</h4>
              <p className="success-msg">
                {handoffOutcome?.status === 'replayed' ? 'Replayed the recorded Jira engineering task' : 'Created Jira engineering task'} <strong>{createdIssueKey}</strong> in project <strong>{targetProject}</strong>.
              </p>
              <SourceLink kind="jira" id={createdIssueKey} label={`Open ${createdIssueKey}`} />
            </div>
          </div>
        ) : (
          <div className="handoff-form">
            <div className="form-row-2col">
              <div className="form-group">
                <label className="form-label">Target Engineering Project</label>
                <input
                  type="text"
                  className="form-input"
                  value={targetProject}
                  readOnly
                  placeholder="e.g. ROBOT"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Qualified Reviewer</label>
                <input
                  type="text"
                  className="form-input"
                  value={packageData.reviewer?.name || 'Qualified Reviewer'}
                  disabled
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Follow-up Issue Summary</label>
              <input
                type="text"
                className="form-input"
                value={summary}
                readOnly
                placeholder="Issue summary"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Structured Description &amp; Provenance Pointers</label>
              <textarea
                className="form-textarea"
                rows={4}
                value={description}
                readOnly
                placeholder="Description"
              />
            </div>

            <p>Follow-ups contain a review reference only. Source excerpts remain protected by Jira and Confluence permissions.</p>

            {handoffOutcome && ['pending', 'uncertain'].includes(handoffOutcome.status) && (
              <div className="handoff-outcome-warning" role="status">
                <strong>{handoffOutcome.status === 'pending' ? 'Follow-up creation is pending.' : 'Follow-up outcome is uncertain.'}</strong>
                <span>No second Jira task will be created while this outcome is {handoffOutcome.status}. Check the persisted outcome instead.</span>
                <button type="button" className="btn btn-outline-subtle btn-sm" onClick={() => void handleCheckOutcome()} disabled={isCheckingOutcome}>
                  {isCheckingOutcome ? 'Checking persisted outcome…' : 'Check outcome (read-only)'}
                </button>
              </div>
            )}
            {handoffOutcome?.status === 'failed' && <p className="handoff-outcome-failed" role="status">The recorded handoff failed. No task key is available; review the error before retrying.</p>}

            <div className="form-actions-row">
              <button
                className="btn btn-inspect-orange btn-lg"
                onClick={handleApprove}
                disabled={isSubmitting || isCheckingOutcome || !targetProject.trim() || Boolean(dispatchBlockedReason) || handoffOutcome?.status === 'pending' || handoffOutcome?.status === 'uncertain'}
              >
                {isSubmitting ? 'Dispatching Task...' : `Approve & Dispatch Engineering Follow-up (${targetProject}) ➔`}
              </button>
              {dispatchBlockedReason && <p className="dispatch-blocked-reason" role="status">{dispatchBlockedReason}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
