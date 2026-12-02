/**
 * @file FacilityGlobalView.tsx
 * @description Facility-wide console (Jira global/project page): registry floor schematic,
 * zone-grouped device list, commissioning condition indicators, KPI tiles and a chart of
 * recorded review decisions. Sources: getAppConfig, getSiteRegistry, getAssessmentHistory.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { invoke } from '@forge/bridge';
import { GaugeRing, Icon, IndicatorTile, KpiTile, Panel, StatusPill } from '../components/hf/Primitives';
import { ActivityChart, ActivityRecord, AlertToast, DeviceAccordion } from '../components/hf/Widgets';
import { FloorItem, FloorMap } from '../components/hf/FloorMap';
import { NeedsReviewInbox } from '../components/NeedsReviewInbox';
import { coverageTone, pad2, quotedShare, Tone, worstTone } from '../lib/status';

interface RegistryCondition { id?: string; attributeName: string; attributeValue: string; quotedText?: string; pageId?: string }
interface FacilityZoneRow { zoneName: string; zoneType?: string; deploymentIdentifier: string; baselinePageId?: string; baselineVersion?: number | string; baselineStatus?: string; conditions?: RegistryCondition[] }
interface DecisionRow extends ActivityRecord { id: string; deploymentIdentifier?: string; zoneName?: string; workRequestKey?: string; followupKey?: string }

const keyOf = (row: { zoneName?: string; deploymentIdentifier?: string }) => `${row.zoneName}/${row.deploymentIdentifier}`;
const ACCENTS = ['green', 'cyan', 'orange', 'blue', 'yellow'] as const;

export const FacilityGlobalView: React.FC = () => {
  const [rows, setRows] = useState<FacilityZoneRow[]>([]);
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [siteRegistryPageId, setSiteRegistryPageId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');

  const loadData = async () => {
    setLoading(true); setHistoryLoading(true); setError(null); setHistoryError(null);
    try {
      const config: any = await invoke('getAppConfig');
      setSiteRegistryPageId(config?.siteRegistryPageId || null);
      const registryData: any = await invoke('getSiteRegistry', { pageId: config?.siteRegistryPageId });
      setRows(registryData && Array.isArray(registryData.rows) ? registryData.rows : []);
    } catch (err: any) {
      setRows([]);
      setError(err?.message || 'Failed to query facility site registry.');
    } finally {
      setLoading(false);
    }
    try {
      const res: any = await invoke('getAssessmentHistory', { offset: 0 });
      setDecisions(Array.isArray(res?.decisions) ? res.decisions : []);
    } catch (err: any) {
      setDecisions([]);
      setHistoryError(err?.message || 'Decision history unavailable.');
    } finally {
      setHistoryLoading(false);
    }
  };
  useEffect(() => { void loadData(); }, []);

  const filtered = rows.filter(row => `${row.deploymentIdentifier} ${row.zoneName}`.toLowerCase().includes(query.toLowerCase()));
  const active = filtered.find(row => keyOf(row) === selected) || filtered[0];

  /* Tone per deployment from its most recent recorded decisions (gap > unknown > covered). */
  const toneByKey = useMemo(() => {
    const map = new Map<string, Tone>();
    for (const d of decisions) {
      const k = `${d.zoneName}/${d.deploymentIdentifier}`;
      const t = coverageTone(d.coverageResult) || 'unknown';
      map.set(k, worstTone([map.get(k) || 'idle', t]));
    }
    return map;
  }, [decisions]);

  const items: FloorItem[] = filtered.map(row => ({
    key: keyOf(row), deployment: row.deploymentIdentifier, zone: row.zoneName || 'Unassigned zone',
    tone: row.baselineStatus === 'unknown' ? 'unknown' : toneByKey.get(keyOf(row)) || 'idle', ring: quotedShare(row.conditions),
  }));
  const groups = (() => {
    const byZone = new Map<string, FloorItem[]>();
    for (const it of items) byZone.set(it.zone, [...(byZone.get(it.zone) || []), it]);
    return [...byZone.entries()].map(([name, list]) => ({
      name, icon: 'map' as const,
      rows: list.map(it => {
        const row = rows.find(r => keyOf(r) === it.key);
        return { key: it.key, title: it.deployment, subtitle: `${row?.conditions?.length || 0} conditions · ${row?.baselineVersion ? 'rev ' + row.baselineVersion : 'no baseline'}`, tone: it.tone, badge: it.ring === null ? 'NO QUOTES' : `${it.ring}%` };
      }),
    }));
  })();

  const dash = loading || !!error;
  const allConditions = rows.flatMap(r => r.conditions || []);
  const overallQuoted = quotedShare(allConditions);
  const gaps = decisions.filter(d => (d.coverageResult || '').toLowerCase() === 'gap');
  const followups = decisions.filter(d => d.followupKey).length;
  const latestGap = gaps[0];

  return <div className="hf-dashboard" aria-busy={loading}>
    <div className="hf-rail hf-rail--simple">
      <div className="hf-rail__context"><small>Site registry</small><strong>{siteRegistryPageId ? `Page ${siteRegistryPageId}` : loading ? 'Loading…' : 'Not configured'}</strong></div>
      <label className="hf-search"><Icon name="target" size={15} /><input aria-label="Search deployments or zones" placeholder="Search deployment or zone…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <div className="hf-rail__actions"><button type="button" className="hf-ai-btn" onClick={() => void loadData()} disabled={loading}><Icon name="refresh" size={17} /><span>{loading ? 'Loading…' : 'Refresh registry'}</span></button></div>
    </div>
    {error && <AlertToast title="Registry unavailable" action={<button type="button" className="hf-btn" onClick={() => void loadData()}>Retry</button>}>{error}</AlertToast>}

    <div className="hf-ops-grid hf-ops-grid--global">
      <div className="hf-col hf-col--left">
        <Panel icon="robot" title="Devices" meta={<span className="hf-count">{dash ? '—' : filtered.length}</span>} className="hf-panel--compact hf-panel--scroll">
          <DeviceAccordion groups={dash ? [] : groups} selectedKey={active ? keyOf(active) : undefined} onSelect={setSelected}
            empty={loading ? 'Loading registry…' : error ? 'Unavailable.' : query ? 'No matching deployments.' : 'No deployments loaded. Configure your Confluence registry in Settings.'} />
        </Panel>
      </div>
      <Panel icon="map" title="Facility floor" className="hf-panel--floor" meta={<span className="hf-zone-select"><small>Zone</small><strong>{active?.zoneName || 'All zones'}</strong></span>}>
        <FloorMap items={dash ? [] : items} selectedKey={active ? keyOf(active) : undefined} onSelect={setSelected}
          emptyMessage={error ? 'Restore the registry connection.' : loading ? 'Loading registry…' : 'Configure the registry page in Settings, then register deployments.'}
          renderDetail={item => {
            const row = rows.find(r => keyOf(r) === item.key);
            const recent = decisions.filter(d => `${d.zoneName}/${d.deploymentIdentifier}` === item.key);
            return <div className={`hf-unit-card hf-unit-card--${item.tone}`}>
              <header><span className="hf-unit-card__icon"><Icon name="robot" size={14} /></span><span>{item.zone}</span><strong>{item.deployment}</strong></header>
              <dl>
                <div><dt>Baseline page</dt><dd>{row?.baselinePageId || 'Not recorded'}</dd></div>
                <div><dt>Version</dt><dd>{row?.baselineVersion ? `rev ${row.baselineVersion}` : '—'}</dd></div>
                <div><dt>Conditions</dt><dd>{row?.conditions?.length ?? 0}</dd></div>
                <div><dt>Quoted</dt><dd>{item.ring === null ? '—' : `${item.ring}%`}</dd></div>
                <div><dt>Decisions</dt><dd>{recent.length}</dd></div>
              </dl>
            </div>;
          }}
          overlay={latestGap ? <AlertToast title={`Recorded coverage gap – ${latestGap.deploymentIdentifier}`}><span>Location: <b className="hf-loc">{latestGap.zoneName}</b></span><span>Request: {latestGap.workRequestKey}</span>{latestGap.followupKey && <span>Follow-up: {latestGap.followupKey}</span>}</AlertToast> : null} />
      </Panel>
      <div className="hf-col hf-col--right">
        <div className="hf-kpis">
          <KpiTile wide label="Registered deployments" value={dash ? '—' : new Set(rows.map(r => r.deploymentIdentifier)).size} unit="Devices" icon="cpu" />
          <KpiTile label="Zones" value={dash ? '—' : new Set(rows.map(r => r.zoneName)).size} unit="Zones" icon="map" />
          <KpiTile label="Conditions" value={dash ? '—' : allConditions.length} unit="Baseline" icon="evidence" />
          <KpiTile label="Recorded gaps" value={historyLoading ? '—' : gaps.length} unit="Gaps" icon="alert" tone="warn" />
          <KpiTile label="Follow-ups" value={historyLoading ? '—' : followups} unit="Tasks" icon="ticket" />
        </div>
        <Panel icon="quote" title="Evidence quality" className="hf-panel--compact">
          <div className="hf-quality"><GaugeRing value={dash ? null : overallQuoted} size={84} stroke={6} tone={overallQuoted !== null && overallQuoted >= 100 ? 'ok' : 'warn'} label="Quoted baseline conditions" />
            <p><strong>Quoted baseline conditions</strong><span>Share of registered commissioning conditions backed by a verbatim Confluence quote.</span></p></div>
        </Panel>
      </div>
    </div>

    <NeedsReviewInbox />

    <Panel icon="bolt" title={<>Commissioning conditions <b className="hf-accent">{active?.deploymentIdentifier || ''}</b></>} meta={active ? <StatusPill tone={active.baselineStatus === 'unknown' ? 'unknown' : 'ok'}>{active.baselineStatus === 'unknown' ? 'No current baseline' : `Baseline rev ${active.baselineVersion ?? '—'}`}</StatusPill> : undefined}>
      {active?.conditions?.length ? <div className="hf-indicators">
        {active.conditions.map((c, i) => <IndicatorTile key={c.id || c.attributeName + i} icon={c.quotedText ? 'quote' : 'alert'} label={c.attributeName} value={c.attributeValue} accent={ACCENTS[i % ACCENTS.length]} tone={c.quotedText ? undefined : 'warn'} />)}
      </div> : <p className="hf-empty">No commissioning conditions available for this selection.</p>}
      {active?.conditions?.some(c => c.quotedText) && <div className="hf-quotes hf-quotes--list">{active.conditions.filter(c => c.quotedText).map((c, i) => <article key={i}><span className="hf-eyebrow">{c.attributeName}</span><blockquote>{c.quotedText}</blockquote></article>)}</div>}
    </Panel>

    <Panel icon="chart" title="Review decisions over time" meta={<span className="hf-muted">{historyError ? historyError : `${pad2(decisions.length)} recorded · visible to you`}</span>}>
      <ActivityChart records={decisions} loading={historyLoading} />
    </Panel>
  </div>;
};
