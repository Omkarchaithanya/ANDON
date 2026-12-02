/**
 * @file ChangeLens.tsx
 * @description Operations overview for a Jira work request, laid out like the Hyperfab robotics
 * console: pipeline timeline rail, data overview column, isometric registry floor, assessment
 * panel with KPI tiles, evidence indicators and grouped candidate list.
 * Every number comes from Forge resolvers; nothing is simulated and no telemetry is implied.
 */
import React, { useMemo, useState } from 'react';
import { useDiscovery } from '../hooks/useDiscovery';
import { ArcGauge, GaugeRing, Icon, IconName, IconTile, IndicatorTile, KpiTile, Panel, StatusPill } from '../components/hf/Primitives';
import { AlertToast, DeviceAccordion, StageRail } from '../components/hf/Widgets';
import { FloorItem, FloorMap } from '../components/hf/FloorMap';
import { candidateTone, coverageTone, pad2, quotedShare, Tone, TONE_LABEL, worstTone } from '../lib/status';
import { buildReviewerVerdictModel } from '../lib/reviewerViewModel';
import { ReviewerVerdictCard } from '../components/ReviewerVerdictCard';

const keyOf = (deployment?: string, zone?: string) => `${zone || 'Unassigned zone'}/${deployment || 'Unknown deployment'}`;
const statusTone = (s: string): Tone => (s === 'Verified' ? 'ok' : s === 'Failed' ? 'crit' : 'unknown');

/** Allow condition tokens like high_gloss_clear_finish to wrap at underscores, not mid-word. */
const wrapToken = (value?: string): React.ReactNode =>
  value ? value.split('_').map((part, i, all) => (i < all.length - 1 ? <React.Fragment key={i}>{part}_<wbr /></React.Fragment> : <React.Fragment key={i}>{part}</React.Fragment>)) : value;

export const ChangeLens: React.FC<{ onSelectCandidate: (id: string) => void; onOpenRegistry?: () => void }> = ({ onSelectCandidate, onOpenRegistry }) => {
  const { context, candidates, pipelineTrace, registeredZones, loading, error, jiraStatus, confluenceStatus, graphStatus, loadContext, triggerDiscovery } = useDiscovery();
  const [selectedId, setSelectedId] = useState('');
  const [selectedKey, setSelectedKey] = useState('');

  // Once a run exists, only its candidate may be shown. In particular, an
  // UNKNOWN trace must not fall back to a prior successful candidate.
  const candidate = pipelineTrace
    ? pipelineTrace.status === 'COMPLETED' && pipelineTrace.changeIntentId
      ? candidates.find(item => item.id === pipelineTrace.changeIntentId)
      : undefined
    : candidates.find(item => item.id === selectedId) || candidates[0];
  const trace = pipelineTrace;
  const verdict = error ? 'UNAVAILABLE' : candidate?.status === 'STALE' ? 'STALE' : (trace?.coverageResult || candidate?.coverageResult)?.toUpperCase() || 'UNKNOWN';
  const verdictTone: Tone = error ? 'crit' : verdict === 'STALE' ? 'warn' : coverageTone(trace?.coverageResult || candidate?.coverageResult) || 'unknown';
  const reviewerVerdict = buildReviewerVerdictModel({ candidate, trace, error });
  const deployment = candidate?.deploymentIdentifier || candidate?.deployment;
  const zone = candidate?.zoneName || candidate?.zone;
  const registryReady = !loading && !error && confluenceStatus === 'Verified';

  const toneForCandidate = (id: string, status: string): Tone => {
    const fromTrace = pipelineTrace?.changeIntentId === id ? coverageTone(pipelineTrace.coverageResult) : null;
    const stored = candidates.find(c => c.id === id)?.coverageResult;
    // Stale or dismissed candidates keep their lifecycle tone; open ones show the verdict.
    const fromStored = stored && status !== 'STALE' && status !== 'DISMISSED' ? coverageTone(stored) : null;
    return fromTrace || fromStored || candidateTone(status);
  };

  /* Registry rows plus any candidate deployments the registry did not return. */
  const floorItems: FloorItem[] = useMemo(() => {
    if (error) return [];
    const items = new Map<string, FloorItem>();
    for (const row of registeredZones) {
      const key = keyOf(row.deploymentIdentifier, row.zoneName);
      items.set(key, { key, deployment: row.deploymentIdentifier, zone: row.zoneName || 'Unassigned zone', tone: 'idle', ring: quotedShare(row.conditions) });
    }
    for (const c of candidates) {
      const key = keyOf(c.deploymentIdentifier, c.zoneName);
      const existing: FloorItem = items.get(key) || { key, deployment: c.deploymentIdentifier || c.deployment, zone: c.zoneName || c.zone, tone: 'idle', ring: null };
      existing.tone = worstTone([existing.tone, toneForCandidate(c.id, c.status)]);
      items.set(key, existing);
    }
    return [...items.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registeredZones, candidates, pipelineTrace, error]);

  const activeKey = selectedKey || (candidate ? keyOf(candidate.deploymentIdentifier, candidate.zoneName) : floorItems[0]?.key);
  const rowFor = (key: string) => registeredZones.find(r => keyOf(r.deploymentIdentifier, r.zoneName) === key);

  const selectDeployment = (key: string) => {
    setSelectedKey(key);
    const match = candidates.find(c => keyOf(c.deploymentIdentifier, c.zoneName) === key);
    if (match) setSelectedId(match.id);
  };
  const selectCandidate = (id: string) => {
    setSelectedId(id);
    const c = candidates.find(x => x.id === id);
    if (c) setSelectedKey(keyOf(c.deploymentIdentifier, c.zoneName));
  };

  const count = (statuses: string[]) => candidates.filter(c => statuses.includes(c.status)).length;
  const dash = loading || !!error;
  const deploymentsCount = new Set(registeredZones.map(row => row.deploymentIdentifier).filter(Boolean)).size;
  const reviewed = count(['CONFIRMED', 'DISMISSED']);

  const stages = [
    { name: 'Intake', detail: trace?.extraction ? 'Proposal extracted' : 'Awaiting extraction', done: !!trace?.extraction },
    { name: 'Context', detail: trace ? `${trace.linkedPageCount} linked pages` : 'Awaiting graph', done: !!trace?.linkedPageCount },
    { name: 'Ground', detail: trace?.quoteVerified ? 'Quote verified' : 'Not verified', done: !!trace?.quoteVerified },
    { name: 'Compare', detail: trace?.coverageResult || 'Not evaluated', done: !!trace?.coverageResult, tone: coverageTone(trace?.coverageResult) || undefined },
    { name: 'Package', detail: trace?.changeIntentId ? 'Candidate saved' : 'No candidate saved', done: !!trace?.changeIntentId },
  ];

  const groups = useMemo(() => {
    const byZone = new Map<string, typeof candidates>();
    for (const c of candidates) {
      const z = c.zoneName || 'Zone unknown';
      byZone.set(z, [...(byZone.get(z) || []), c]);
    }
    return [...byZone.entries()].map(([name, rows]) => ({
      name, icon: 'map' as IconName,
      rows: rows.map(c => ({ key: c.id, title: c.deploymentIdentifier || c.deployment || c.label, subtitle: `${c.changedAttribute} · ${c.currentValue} → ${c.proposedValue}`, tone: toneForCandidate(c.id, c.status), badge: c.status })),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, pipelineTrace]);

  const connections: Array<[string, string, IconName]> = [['Jira', jiraStatus, 'ticket'], ['Confluence', confluenceStatus, 'evidence'], ['Teamwork Graph', graphStatus, 'graph']];

  return <div className="hf-dashboard" aria-label="Robotics evidence dashboard" aria-busy={loading}>
    <StageRail contextLabel="Work request" contextValue={context?.issueKey || (loading ? 'Loading…' : 'Unavailable')} stages={stages} busy={loading}
      actionLabel="Run change check" onAction={() => void triggerDiscovery()} actionDisabled={loading || !context?.issueKey}
      secondary={<button type="button" className="hf-btn hf-btn--ghost" onClick={() => void loadContext()} disabled={loading} title="Refresh context"><Icon name="refresh" size={16} /><span>Refresh</span></button>} />

    {error && <AlertToast title="Evidence unavailable" action={<button type="button" className="hf-btn" onClick={() => void loadContext()} disabled={loading}>Retry</button>}>{error}</AlertToast>}

    <div className="hf-ops-grid">
      <div className="hf-col hf-col--left">
        <Panel icon="overview" title="Data overview" className="hf-panel--compact">
          <ul className="hf-datalist">
            <li><GaugeRing value={jiraStatus === 'Verified' ? 100 : null} size={36} tone={statusTone(jiraStatus)} label={`Jira ${jiraStatus}`} /><span><small>Work request</small><strong>{context?.issueKey || '—'}</strong></span><i className={`hf-dot hf-tone-${statusTone(jiraStatus)}`} /></li>
            <li><GaugeRing value={registryReady ? 100 : null} size={36} tone={registryReady ? 'ok' : 'unknown'} label="Registry" /><span><small>Registered deployments</small><strong>{registryReady ? pad2(deploymentsCount) : '—'}</strong></span><i className={`hf-dot hf-tone-${statusTone(confluenceStatus)}`} /></li>
            <li><GaugeRing value={dash || !candidates.length ? null : Math.round((reviewed / candidates.length) * 100)} size={36} tone="warn" label="Reviewed share" /><span><small>Awaiting human review</small><strong>{dash ? '—' : pad2(count(['CANDIDATE', 'CONFIRMING']))}</strong></span><i className="hf-dot hf-tone-warn" /></li>
            <li><GaugeRing value={trace ? Math.min(100, trace.linkedPageCount * 25) : null} size={36} tone={statusTone(graphStatus)} label="Graph pages" /><span><small>Graph context</small><strong>{trace ? `${trace.linkedPageCount} pages` : graphStatus}</strong></span><i className={`hf-dot hf-tone-${statusTone(graphStatus)}`} /></li>
          </ul>
        </Panel>
        <Panel icon="target" title="Review progress" meta={<span className="hf-muted">This request</span>} className="hf-panel--compact">
          <ArcGauge done={dash ? null : reviewed} total={dash ? null : candidates.length} doneLabel="Reviewed" totalLabel="Discovered" />
        </Panel>
      </div>

      <Panel icon="map" title="Deployment floor" className="hf-panel--floor"
        meta={<><span className="hf-zone-select"><small>Zone</small><strong>{zone || 'All zones'}</strong></span><button type="button" className="hf-btn hf-btn--ghost" onClick={onOpenRegistry}>Registry <Icon name="arrowUpRight" size={14} /></button></>}>
        <FloorMap items={floorItems} selectedKey={activeKey} onSelect={selectDeployment}
          emptyMessage={error ? 'Restore the evidence connection to load the registry.' : loading ? 'Loading registry…' : 'Configure the Confluence registry in Settings and register a deployment.'}
          renderDetail={item => {
            const row = rowFor(item.key);
            const related = candidates.filter(c => keyOf(c.deploymentIdentifier, c.zoneName) === item.key);
            return <div className={`hf-unit-card hf-unit-card--${item.tone}`}>
              <header><span className="hf-unit-card__icon"><Icon name="robot" size={14} /></span><span>{item.zone}</span><strong>{item.deployment}</strong></header>
              <dl>
                <div><dt>Status</dt><dd><StatusPill tone={item.tone}>{TONE_LABEL[item.tone]}</StatusPill></dd></div>
                <div><dt>Baseline page</dt><dd>{row?.baselinePageId || 'Not recorded'}</dd></div>
                <div><dt>Version</dt><dd>{row?.baselineVersion ? `rev ${row.baselineVersion}` : '—'}</dd></div>
                <div><dt>Conditions</dt><dd>{row?.conditions?.length ?? '—'}</dd></div>
                <div><dt>Candidates</dt><dd>{related.length ? related.map(r => r.status).join(', ') : 'None'}</dd></div>
              </dl>
            </div>;
          }}
          overlay={!error && verdict === 'GAP' && candidate
            ? <AlertToast title={`Coverage gap detected – ${deployment}`} action={<button type="button" className="hf-btn" onClick={() => onSelectCandidate(candidate.id)}>Inspect</button>}>
                <span>{candidate.changedAttribute}: {candidate.currentValue} → {candidate.proposedValue}</span><span>Location: <b className="hf-loc">{zone}</b></span><span>Request: {context?.issueKey}</span>
              </AlertToast>
            : !error && candidate?.status === 'STALE'
              ? <AlertToast tone="warn" title={`Source changed since discovery – ${deployment}`}><span>Re-run the change check before review.</span></AlertToast>
              : null} />
      </Panel>

      <div className="hf-col hf-col--right">
        <Panel icon="cpu" title={<>Assessment <b className="hf-accent">{deployment || '—'}</b></>} meta={<StatusPill tone={verdictTone}>{verdict}</StatusPill>} className="hf-panel--compact hf-assess">
          <ReviewerVerdictCard
            model={reviewerVerdict}
            onInspect={() => candidate && onSelectCandidate(candidate.id)}
            onRetry={() => void (error ? loadContext() : triggerDiscovery())}
            busy={loading}
          />
          <div className="hf-subpanel"><h3><span className="hf-plus">+</span>Work request</h3><p>{context?.plannedWorkSummary || 'Waiting for Jira context'}</p></div>
          <div className="hf-subpanel"><h3><span className="hf-plus">+</span>Condition change</h3>
            <div className="hf-fields">
              <label>Attribute<span>{wrapToken(candidate?.changedAttribute) || 'Not extracted'}</span></label>
              <label>Baseline<span>{wrapToken(candidate?.currentValue) || 'Not recorded'}</span></label>
              <label className="is-proposed">Proposed<span>{wrapToken(candidate?.proposedValue) || 'Not extracted'}</span></label>
            </div>
          </div>
          <div className="hf-subpanel"><p className="hf-muted">{error ? 'Restore the evidence connection to continue.' : trace?.reason || candidate?.pipelineReason || 'Run a change check to compare this request with its commissioning evidence.'}</p>
            <small className="hf-note">Human review required. This is not robot safety clearance.</small>
          </div>
        </Panel>
        <div className="hf-kpis">
          <KpiTile wide label="Review candidates" value={dash ? '—' : candidates.length} unit="Candidates" icon="cpu" tone="ok" />
          <KpiTile label="Awaiting review" value={dash ? '—' : count(['CANDIDATE', 'CONFIRMING'])} unit="Open" icon="queue" tone="warn" />
          <KpiTile label="Confirmed" value={dash ? '—' : count(['CONFIRMED'])} unit="Linked" icon="check" tone="ok" />
          <KpiTile wide label="Stale or dismissed" value={dash ? '—' : count(['STALE', 'DISMISSED'])} unit="Closed / outdated" icon="alert" tone="warn" />
        </div>
      </div>
    </div>

    <Panel icon="bolt" title="Evidence indicators" meta={<span className="hf-muted">{pipelineTrace?.model ? `Model · ${pipelineTrace.model}` : 'No model execution in this session'}</span>}>
      <div className="hf-indicators">
        <IndicatorTile icon="layers" label="Changed attribute" value={candidate?.changedAttribute || '—'} accent="green" />
        <IndicatorTile icon="evidence" label="Baseline condition" value={candidate?.currentValue || '—'} accent="cyan" />
        <IndicatorTile icon="swap" label="Proposed condition" value={candidate?.proposedValue || '—'} accent="orange" tone={candidate ? 'warn' : undefined} />
        <IndicatorTile icon="target" label="Coverage result" value={verdict} accent={verdictTone === 'crit' ? 'orange' : verdictTone === 'ok' ? 'green' : 'blue'} tone={verdictTone} />
        <IndicatorTile icon="quote" label="Quote grounding" value={trace ? (trace.quoteVerified ? 'Verified' : 'Not verified') : '—'} accent="yellow" />
        <IndicatorTile icon="graph" label="Linked graph pages" value={trace ? trace.linkedPageCount : '—'} unit={trace ? 'pages' : undefined} accent="blue" />
        <IndicatorTile icon="map" label="Operating zone" value={zone || '—'} accent="cyan" />
        <IndicatorTile icon="wifiOff" label="Robot telemetry" value="Not connected" accent="yellow" />
      </div>
    </Panel>

    <div className="hf-bottom-grid">
      <Panel icon="quote" title="Evidence comparison" meta={<span className="hf-muted">Source-grounded review</span>}>
        <div className="hf-quotes">
          <article><span className="hf-eyebrow"><Icon name="ticket" size={13} /> Jira · planned work</span><blockquote>{error ? 'Source unavailable' : context?.plannedWorkSummary || 'No Jira source loaded.'}</blockquote></article>
          <article><span className="hf-eyebrow"><Icon name="evidence" size={13} /> Confluence · commissioning baseline</span><blockquote>{error ? 'Source unavailable' : trace?.baselineQuote || 'No verified baseline excerpt in this session. Open evidence review for the saved candidate.'}</blockquote></article>
        </div>
      </Panel>
      <Panel icon="robot" title="Devices" meta={<span className="hf-count">{dash ? '—' : candidates.length}</span>}>
        <DeviceAccordion groups={dash ? [] : groups} selectedKey={candidate?.id} onSelect={selectCandidate}
          empty={loading ? 'Loading work request…' : error ? 'Unavailable.' : 'No candidates yet. Run a change check to discover affected deployments.'} />
      </Panel>
      <Panel icon="link" title="Source connections" meta={<span className="hf-muted">Current session</span>}>
        <ul className="hf-connections">{connections.map(([name, status, icon]) => <li key={name}><IconTile name={icon} tone={status === 'Verified' ? 'green' : status === 'Failed' ? 'orange' : 'blue'} /><span>{name}</span><StatusPill tone={statusTone(status)}>{status}</StatusPill></li>)}</ul>
        <p className="hf-rail-foot" role="status"><span>{loading ? 'Loading evidence…' : pipelineTrace?.reason || 'Ready to check the current work request.'}</span><span>Refreshed {context?.lastChecked ? new Date(context.lastChecked).toLocaleTimeString() : '—'}</span></p>
      </Panel>
    </div>
  </div>;
};
