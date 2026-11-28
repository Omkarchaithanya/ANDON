import React, { useEffect, useState } from 'react';
import { useReviewState } from '../hooks/useReviewState';

interface ReviewPackageProps {
  reviewDecisionId: string;
  onBack: () => void;
}

export const ReviewPackage: React.FC<ReviewPackageProps> = ({
  reviewDecisionId,
  onBack,
}) => {
  const {
    packageData,
    loading,
    error,
    loadReviewPackage,
    approveFollowup,
  } = useReviewState();

  const [createdIssueKey, setCreatedIssueKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
    if (packageData?.followUp) {
      if (packageData.followUp.projectKey) setTargetProject(packageData.followUp.projectKey);
      if (packageData.followUp.summary) setSummary(packageData.followUp.summary);
      if (packageData.followUp.description) setDescription(packageData.followUp.description);
    }
  }, [packageData]);

  const handleApprove = async () => {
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
        setCreatedIssueKey(res.issueKey || res.createdIssueKey);
      } else {
        throw new Error('Follow-up task created without returned issue key.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to dispatch follow-up task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="review-package-view">
        <div className="redline-top-action-bar">
          <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
            ← Back to Evidence Redline
          </button>
        </div>
        <div className="andon-card" style={{ marginTop: '20px', textAlign: 'center', padding: '40px' }}>
          <p style={{ color: '#64748B', marginBottom: '12px' }}>Loading review package from platform...</p>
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
        <div className="empty-state-card andon-card" style={{ textAlign: 'center', padding: '48px 24px', background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: '8px', maxWidth: '520px', margin: '30px auto' }}>
          <div style={{ fontSize: '32px', marginBottom: '12px' }}>📦</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#111827', marginBottom: '8px' }}>
            No Review Package Selected
          </h3>
          <p style={{ fontSize: '13px', color: '#6B7280', lineHeight: 1.5, marginBottom: '24px' }}>
            Confirm an evidence candidate in Change Intake and Evidence Redline to generate a review package.
          </p>
          <button className="btn btn-primary" onClick={onBack} style={{ background: '#2563EB', color: '#FFFFFF', border: 'none', padding: '8px 18px', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
            ← Back to Change Intake
          </button>
        </div>
      </div>
    );
  }

  const isGap = packageData.coverageStatus !== 'COVERED';

  return (
    <div className="review-package-view" aria-label="Review Package &amp; Handoff Screen">
      {/* Top Action Bar */}
      <div className="redline-top-action-bar">
        <button className="btn btn-outline-subtle btn-sm" onClick={onBack}>
          ← Back to Evidence Redline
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

      {/* Coverage Status Evaluation Card */}
      <div className="andon-card coverage-evaluation-card">
        <div className="coverage-eval-header">
          <div className="eval-status-group">
            <span className={`eval-status-pill ${isGap ? 'pill-gap' : 'pill-covered'}`}>
              {packageData.coverageStatus === 'UNKNOWN'
                ? 'UNKNOWN COVERAGE STATUS'
                : isGap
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
                    <td><code>{cond.actualValue}</code></td>
                    <td><code className="code-proposed">{cond.expectedValue}</code></td>
                    <td>
                      <span className={cond.isCovered ? 'badge-covered' : 'badge-gap'}>
                        {cond.isCovered ? 'COVERED' : 'GAP'}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: '#64748B' }}>
                    No conditions recorded in baseline scope. Status is Unknown.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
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
                Created Jira engineering task <strong>{createdIssueKey}</strong> in project <strong>{targetProject}</strong>.
              </p>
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

            <div className="form-actions-row">
              <button
                className="btn btn-inspect-orange btn-lg"
                onClick={handleApprove}
                disabled={isSubmitting || !targetProject.trim() || packageData.coverageStatus !== 'GAP'}
              >
                {isSubmitting ? 'Dispatching Task...' : `Approve & Dispatch Engineering Follow-up (${targetProject}) ➔`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
