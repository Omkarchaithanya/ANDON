import React, { useState } from 'react';
import { canOpenConfluencePage, canOpenJiraIssue, openConfluencePage, openJiraIssue, SourceLinkKind } from '../lib/forgeNavigation';

interface SourceLinkProps {
  kind: SourceLinkKind;
  id?: string | null;
  label: string;
  className?: string;
}

export const SourceLink: React.FC<SourceLinkProps> = ({ kind, id, label, className = '' }) => {
  const [error, setError] = useState<string | null>(null);
  const canOpen = kind === 'jira' ? canOpenJiraIssue(id) : canOpenConfluencePage(id);

  const onOpen = async () => {
    if (!canOpen) return;
    setError(null);
    try {
      if (kind === 'jira') await openJiraIssue(id as string);
      else await openConfluencePage(id as string);
    } catch (err: any) {
      setError(err?.message || 'The Forge host could not open this source.');
    }
  };

  return (
    <span className="source-link-wrap">
      <button
        type="button"
        className={`source-link-button ${className}`.trim()}
        onClick={() => void onOpen()}
        disabled={!canOpen}
        aria-label={canOpen ? `Open ${label}` : `${label} is unavailable`}
        title={canOpen ? `Open ${label} in Jira/Confluence` : `${label} is unavailable`}
      >
        {label} ↗
      </button>
      {error && <span className="source-link-error" role="alert">{error}</span>}
    </span>
  );
};
