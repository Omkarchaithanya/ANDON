import React, { useCallback, useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import { Icon, KpiTile, Panel, StatusPill } from '../components/hf/Primitives';
import { ActivityChart, AlertToast } from '../components/hf/Widgets';
import { SourceLink } from '../components/SourceLink';
import { coverageTone } from '../lib/status';

interface DecisionHistoryViewProps {
  onBack: () => void;
  onOpenReviewPackage?: (reviewDecisionId: string) => void;
  refreshToken?: number;
}

interface DecisionRow {
  id: string;
  timestamp: string;
  originalRequestKey?: string;
  workRequestKey: string;
  recordedDueDate?: string | null;
  deploymentIdentifier: string;
  zoneName: string;
  decisionStatus: string;
  coverageResult: string;
  reviewerAccountId: string;
  followupKey?: string;
  followupStatus?: 'not_started' | 'created' | 'replayed' | 'pending' | 'uncertain' | 'failed';
}

const outcomeLabel = (row: DecisionRow) => {
  if (row.followupKey) return row.followupStatus === 'replayed' ? 'Replayed' : 'Created';
  if (row.followupStatus === 'pending') return 'Pending — no second create';
  if (row.followupStatus === 'uncertain') return 'Uncertain — no second create';
  if (row.followupStatus === 'failed') return 'Failed';
  return 'Not started';
};

export const DecisionHistoryView: React.FC<DecisionHistoryViewProps> = ({ onBack, onOpenReviewPackage, refreshToken = 0 }) => {
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextOffset, setNextOffset] = useState<number | null>(null);

  const loadHistory = useCallback(async (offset = 0) => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await invoke('getContinuityHistory', { offset });
      if (res && Array.isArray(res.decisions)) {
        setDecisions(previous => offset ? [...previous, ...res.decisions.filter((row: DecisionRow) => !previous.some(p => p.id === row.id))] : res.decisions);
        setNextOffset(res.nextOffset ?? null);
      } else {
        setDecisions([]);
        setNextOffset(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load assessment history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadHistory(); }, [loadHistory, refreshToken]);

  const by = (r: string) => decisions.filter(d => (d.coverageResult || '').toLowerCase() === r).length;
  const dash = loading && !decisions.length;

  return (
    <div className="hf-dashboard" aria-label="Decision History View">
      <div className="hf-page-head">
        <button type="button" className="hf-btn hf-btn--ghost" onClick={onBack}>← Overview</button>
        <div><h1>Decision history</h1><p>Recorded reviewer decisions and follow-up tasks visible to your account.</p></div>
        <button type="button" className="hf-btn" onClick={() => void loadHistory()} disabled={loading}><Icon name="refresh" size={15} /> Refresh</button>
      </div>
      {error && <AlertToast title="History unavailable">{error}</AlertToast>}
      <div className="hf-kpis hf-kpis--row">
        <KpiTile label="Decisions" value={dash ? '—' : decisions.length} unit="Recorded" icon="history" />
        <KpiTile label="Covered" value={dash ? '—' : by('covered')} unit="By baseline" icon="check" tone="ok" />
        <KpiTile label="Gaps" value={dash ? '—' : by('gap')} unit="Confirmed" icon="alert" tone="crit" />
        <KpiTile label="Follow-ups" value={dash ? '—' : decisions.filter(d => d.followupKey || d.followupStatus === 'pending' || d.followupStatus === 'uncertain').length} unit="Jira tasks / outcomes" icon="ticket" tone="warn" />
      </div>
      <Panel icon="chart" title="Review decisions over time" meta={<span className="hf-muted">Forge SQL ledger</span>}>
        <ActivityChart records={decisions} loading={loading && !decisions.length} />
      </Panel>
      <Panel icon="history" title="Review audit trail" meta={<span className="hf-count">{decisions.length}</span>}>
        {loading && !decisions.length ? <p className="hf-empty">Loading ledger records from Forge SQL…</p>
          : decisions.length === 0 ? <p className="hf-empty"><strong>No review decisions recorded.</strong> Decisions appear here once candidates are reviewed on Jira work requests.</p>
          : <div className="hf-table-wrap"><table className="hf-table">
            <thead><tr><th>Timestamp</th><th>Original request</th><th>Recorded due date</th><th>Deployment</th><th>Coverage</th><th>Decision</th><th>Reviewer</th><th>Follow-up</th><th>Package</th></tr></thead>
            <tbody>{decisions.map(d => {
              const originalRequestKey = d.originalRequestKey || d.workRequestKey;
              return (
                <tr key={d.id}>
                  <td>{d.timestamp ? new Date(d.timestamp).toLocaleString() : 'Unknown'}</td>
                  <td><SourceLink kind="jira" id={originalRequestKey} label={originalRequestKey || 'Request unavailable'} /></td>
                  <td>{d.recordedDueDate ? <time dateTime={d.recordedDueDate}>{d.recordedDueDate}</time> : <span className="hf-muted">No date recorded</span>}</td>
                  <td>{d.deploymentIdentifier ? <>{d.deploymentIdentifier} <small>{d.zoneName || 'General'}</small></> : 'Unknown'}</td>
                  <td><StatusPill tone={coverageTone(d.coverageResult) || 'unknown'}>{(d.coverageResult || 'unknown').toUpperCase()}</StatusPill></td>
                  <td>{d.decisionStatus || 'REVIEWED'}</td>
                  <td><code>{d.reviewerAccountId || 'Unknown'}</code></td>
                  <td>{d.followupKey ? <><SourceLink kind="jira" id={d.followupKey} label={d.followupKey} /></> : <span className={`handoff-history-state handoff-history-state--${d.followupStatus || 'not_started'}`}>{outcomeLabel(d)}</span>}</td>
                  <td>{onOpenReviewPackage ? <button type="button" className="hf-btn hf-btn--small" onClick={() => onOpenReviewPackage(d.id)}>Open review package</button> : 'Use Jira review context'}</td>
                </tr>
              );
            })}</tbody>
          </table></div>}
        {nextOffset !== null && <button type="button" className="hf-btn hf-btn--full" disabled={loading} onClick={() => void loadHistory(nextOffset)}>Load more decisions</button>}
      </Panel>
    </div>
  );
};
export default DecisionHistoryView;
