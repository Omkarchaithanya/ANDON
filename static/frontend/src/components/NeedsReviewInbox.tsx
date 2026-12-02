import React, { useCallback, useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import { Icon, StatusPill } from './hf/Primitives';
import {
  formatEventTime,
  lifecycleLabel,
  lifecycleTone,
  NeedsReviewInboxResponse,
} from '../lib/needsReviewInbox';
import '../styles/needs-review-inbox.css';

interface NeedsReviewInboxProps {
  loadInbox?: () => Promise<NeedsReviewInboxResponse>;
  openIssue?: (issueKey: string) => Promise<void>;
}

const defaultLoadInbox = async (): Promise<NeedsReviewInboxResponse> => invoke('getNeedsReviewInbox', { limit: 25 });
const defaultOpenIssue = async (issueKey: string) => router.open({ target: 'issue', issueKey });

export const NeedsReviewInbox: React.FC<NeedsReviewInboxProps> = ({
  loadInbox = defaultLoadInbox,
  openIssue = defaultOpenIssue,
}) => {
  const [response, setResponse] = useState<NeedsReviewInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResponse(await loadInbox());
    } catch (err: any) {
      setResponse(null);
      setError(err?.message || 'Needs Review intake is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [loadInbox]);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <section className="needs-review-inbox" aria-labelledby="needs-review-title" aria-busy={loading}>
      <header className="needs-review-inbox__head">
        <div>
          <div className="needs-review-inbox__eyebrow"><Icon name="queue" size={14} /> Native Jira intake</div>
          <h2 id="needs-review-title">Needs review</h2>
          <p>Bounded event intake only. Open the source issue for a human check; ANDON does not assess it automatically.</p>
        </div>
        <div className="needs-review-inbox__actions">
          {response?.projectKey && <span className="needs-review-inbox__project">Project {response.projectKey}</span>}
          <button type="button" className="hf-btn hf-btn--ghost" onClick={() => void refresh()} disabled={loading}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        </div>
      </header>

      {error && <div className="needs-review-inbox__error" role="alert">{error}</div>}
      {loading && <p className="needs-review-inbox__empty">Loading bounded intake…</p>}
      {!loading && !error && response && !response.enabled && (
        <p className="needs-review-inbox__empty">Intake is off. An administrator must opt in with a Jira project key.</p>
      )}
      {!loading && !error && response?.enabled && response.rows.length === 0 && (
        <p className="needs-review-inbox__empty">No accessible issues are awaiting or recorded as checked.</p>
      )}
      {!loading && !error && response?.enabled && response.rows.length > 0 && (
        <div className="needs-review-inbox__list">
          {response.rows.map(row => (
            <article className="needs-review-row" key={row.id}>
              <div className="needs-review-row__main">
                <div className="needs-review-row__title"><span>{row.issueKey}</span><StatusPill tone={lifecycleTone(row.lifecycleStatus)}>{lifecycleLabel(row.lifecycleStatus)}</StatusPill></div>
                <div className="needs-review-row__meta">
                  <span>{row.issueState || 'State unavailable'}</span>
                  <span>{formatEventTime(row.eventTimestamp)}</span>
                  {row.revision ? <span>revision recorded</span> : row.fingerprint ? <span>fingerprint recorded</span> : <span>metadata incomplete</span>}
                </div>
              </div>
              <div className="needs-review-row__actions">
                <button type="button" className="hf-btn" onClick={() => void openIssue(row.issueKey)}>
                  Open source issue <Icon name="arrowUpRight" size={13} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && response?.truncated && <p className="needs-review-inbox__footnote">Showing the newest bounded rows. Older rows remain outside this scan.</p>}
    </section>
  );
};

export default NeedsReviewInbox;
