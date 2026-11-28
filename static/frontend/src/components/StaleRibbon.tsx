import React from 'react';
export interface StaleRibbonProps {
  sourceRef: string;
  reviewedVersion: number | string | null;
  currentVersion?: number | string | null;
  onRefreshReview?: () => void;
}
export const StaleRibbon: React.FC<StaleRibbonProps> = ({ sourceRef, reviewedVersion, onRefreshReview }) => (
  <div className="stale-ribbon-banner" role="alert">
    <div className="stale-message">
      <strong>Source freshness is not verified. Confirmation is locked.</strong>
      <span>Recheck {sourceRef}; recorded revision: {reviewedVersion ?? 'Unknown'}. Update the registered baseline if the source changed.</span>
    </div>
    {onRefreshReview && <button className="btn btn-primary btn-sm" onClick={onRefreshReview}>Recheck sources</button>}
  </div>
);
