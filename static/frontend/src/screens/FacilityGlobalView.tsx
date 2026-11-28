import React, { useState, useEffect } from 'react';
import { invoke } from '@forge/bridge';
import { DeploymentVisual } from '../components/DeploymentVisual';

interface RegistryCondition {
  id: string;
  attributeName: string;
  attributeValue: string;
  quotedText?: string;
  pageId?: string;
}

interface FacilityZoneRow {
  zoneName: string;
  zoneType?: string;
  deploymentIdentifier: string;
  baselinePageId?: string;
  baselineVersion?: number | string;
  sensorRig?: string;
  conditions?: RegistryCondition[];
}

export const FacilityGlobalView: React.FC = () => {
  const [rows, setRows] = useState<FacilityZoneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [siteRegistryPageId, setSiteRegistryPageId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const filtered = rows.filter(row => (row.deploymentIdentifier + ' ' + row.zoneName).toLowerCase().includes(query.toLowerCase()));
  const active = filtered.find(row => row.zoneName + '/' + row.deploymentIdentifier === selected) || filtered[0];
  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const config: any = await invoke('getAppConfig');
      setSiteRegistryPageId(config?.siteRegistryPageId || null);

      const registryData: any = await invoke('getSiteRegistry', { pageId: config?.siteRegistryPageId });
      if (registryData && Array.isArray(registryData.rows)) {
        setRows(registryData.rows);
      } else {
        setRows([]);
      }
    } catch (err: any) {
      setRows([]);
      setError(err?.message || 'Failed to query facility site registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return <div className="rc-dashboard" aria-busy={loading}>
    <div className="rc-heading"><div><span className="rc-eyebrow">OPERATIONS / FACILITY INTELLIGENCE</span><h1>Facility overview<span className="rc-title-dot">.</span></h1><p>Registered robotics deployments and their commissioning conditions.</p></div><button className="rc-primary" onClick={() => void loadData()} disabled={loading}>{loading ? 'Loading…' : 'Refresh registry ↻'}</button></div>
    {error && <div className="rc-alert" role="alert">{error}</div>}
    <div className="rc-metrics"><article><span>01 / DEPLOYMENTS</span><strong>{loading || error ? '—' : new Set(rows.map(row => row.deploymentIdentifier)).size}</strong><small>Registered assets</small></article><article><span>02 / ZONES</span><strong>{loading || error ? '—' : new Set(rows.map(row => row.zoneName)).size}</strong><small>Confluence registry</small></article><article><span>03 / CONDITIONS</span><strong>{loading || error ? '—' : rows.reduce((sum, row) => sum + (row.conditions?.length || 0), 0)}</strong><small>Commissioning parameters</small></article><article><span>04 / TELEMETRY</span><strong className="rc-metric-status">Unavailable</strong><small>No robot source connected</small></article></div>
    <div className="rc-workspace-grid"><section className="rc-panel rc-viewport"><header><h2><span className="rc-square">⌘</span> Deployment workspace</h2><span className="rc-chip">REGISTRY VIEW</span></header><DeploymentVisual deployment={active?.deploymentIdentifier} zone={active?.zoneName}/><div className="rc-viewport-caption"><span>Conceptual illustration · not a physical floor plan</span><span>Confluence page {siteRegistryPageId || 'not configured'}</span></div><div className="rc-asset-strip"><div><small>ZONE</small><strong>{active?.zoneName || 'Not selected'}</strong></div><div><small>BASELINE PAGE</small><strong>{active?.baselinePageId || 'Not recorded'}</strong></div><div><small>VERSION</small><strong>{active?.baselineVersion || 'Not recorded'}</strong></div></div></section>
    <section className="rc-panel"><header><h2>Deployment directory</h2><span className="rc-chip">{filtered.length} records</span></header><div className="rc-candidates"><input className="rc-search" aria-label="Search deployments or zones" placeholder="Search deployment or zone…" value={query} onChange={event => setQuery(event.target.value)} /></div><div className="rc-registry-list">{filtered.map(row => <button key={row.zoneName + '/' + row.deploymentIdentifier} className={'rc-candidate ' + (active === row ? 'is-selected' : '')} aria-pressed={active === row} onClick={() => setSelected(row.zoneName + '/' + row.deploymentIdentifier)}><span className="rc-candidate-icon">◇</span><span><strong>{row.deploymentIdentifier}</strong><small>{row.zoneName}</small></span><span aria-hidden="true">↗</span></button>)}{!filtered.length && <p className="rc-empty">{loading ? 'Loading registry…' : query ? 'No matching deployments.' : 'No deployments loaded. Configure your Confluence registry in Administration.'}</p>}</div></section></div>
    <section className="rc-panel"><header><h2>Commissioning conditions</h2><span className="rc-muted">{active?.deploymentIdentifier || 'Select a deployment'}</span></header><div className="rc-evidence-grid">{active?.conditions?.map((condition, index) => <article key={condition.id || index}><span className="rc-eyebrow">{condition.attributeName}</span><h3>{condition.attributeValue}</h3><blockquote>{condition.quotedText || 'No source excerpt recorded.'}</blockquote></article>)}</div>{!active?.conditions?.length && <p className="rc-empty">No commissioning conditions available for this selection.</p>}</section>
  </div>;
};
