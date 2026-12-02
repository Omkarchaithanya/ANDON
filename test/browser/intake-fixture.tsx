import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { NeedsReviewInbox } from '../../static/frontend/src/components/NeedsReviewInbox';
import type { NeedsReviewInboxResponse, NeedsReviewRow } from '../../static/frontend/src/lib/needsReviewInbox';
import '../../static/frontend/src/styles/globals.css';
import '../../static/frontend/src/styles/theme.css';
import '../../static/frontend/src/styles/hyperfab.css';

const allRows: NeedsReviewRow[] = [
  {
    id: 'fixture-row-1', issueId: '10001', issueKey: 'FAC-104', projectKey: 'FAC',
    fingerprint: 'a'.repeat(64), revision: '2026-12-01T17:00:00.000Z',
    eventTimestamp: '2026-12-01T17:00:00.000Z', issueState: 'In progress', lifecycleStatus: 'pending', checkedAt: null,
  },
  {
    id: 'fixture-row-2', issueId: '10002', issueKey: 'FAC-103', projectKey: 'FAC',
    fingerprint: null, revision: null, eventTimestamp: '2026-12-01T16:00:00.000Z',
    issueState: 'To do', lifecycleStatus: 'checked_unknown', checkedAt: '2026-12-01T16:30:00.000Z',
  },
];

function IntakeFixture() {
  const mode = new URLSearchParams(window.location.search).get('mode') || 'pending';
  const [openedIssue, setOpenedIssue] = useState('');
  const response = useMemo<NeedsReviewInboxResponse>(() => {
    if (mode === 'off') return { enabled: false, projectKey: null, rows: [], truncated: false };
    if (mode === 'filtered') return { enabled: true, projectKey: 'FAC', rows: [allRows[0]], truncated: false };
    if (mode === 'reset') return { enabled: true, projectKey: 'FAC', rows: [{ ...allRows[0], lifecycleStatus: 'pending', checkedAt: null }], truncated: false };
    return { enabled: true, projectKey: 'FAC', rows: allRows, truncated: false };
  }, [mode]);

  return (
    <div className="andon-dashboard-shell hf-shell" style={{ minHeight: '100vh', padding: 24 }}>
      <div className="fixture-banner" role="note">STANDALONE NEEDS REVIEW FIXTURE · port 4176 · mode {mode}</div>
      <NeedsReviewInbox
        loadInbox={async () => response}
        openIssue={async (issueKey) => { setOpenedIssue(issueKey); document.body.dataset.openedIssue = issueKey; }}
      />
      {openedIssue && <p data-testid="opened-source">Opened source issue: {openedIssue}</p>}
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Needs Review fixture root is missing.');
createRoot(rootElement).render(<IntakeFixture />);
