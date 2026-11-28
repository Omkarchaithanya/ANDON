import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import { Panel, StatusPill } from '../components/hf/Primitives';
import { AlertToast } from '../components/hf/Widgets';
import { FloorMap } from '../components/hf/FloorMap';
import { quotedShare } from '../lib/status';

interface SiteRegistryViewProps {
  onBack: () => void;
}
interface RegistryRow {
  zoneName: string;
  zoneType?: string;
  deploymentIdentifier: string;
  baselinePageId?: string;
  baselineVersion?: number | string;
  baselineStatus?: string;
  sensorRig?: string;
  conditions?: Array<{ attributeName: string; attributeValue: string; quotedText?: string }>;
}

export const SiteRegistryView: React.FC<SiteRegistryViewProps> = ({ onBack }) => {
  const [siteRegistryPageId, setSiteRegistryPageId] = useState<string | null>(null);
  const [rows, setRows] = useState<RegistryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState('');

  useEffect(() => {
    async function loadRegistry() {
      setLoading(true);
      setError(null);
      try {
        const config: any = await invoke('getAppConfig');
        const pageId = config?.siteRegistryPageId;
        setSiteRegistryPageId(pageId || null);
        if (pageId) {
          const registryData: any = await invoke('getSiteRegistry', { pageId });
          setRows(registryData && Array.isArray(registryData.rows) ? registryData.rows : []);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load site registry.');
      } finally {
        setLoading(false);
      }
    }
    void loadRegistry();
  }, []);

  const keyOf = (r: RegistryRow) => `${r.zoneName}/${r.deploymentIdentifier}`;
  const items = rows.map(r => ({ key: keyOf(r), deployment: r.deploymentIdentifier, zone: r.zoneName, tone: (r.baselineStatus === 'unknown' ? 'unknown' : 'idle') as 'unknown' | 'idle', ring: quotedShare(r.conditions) }));

  return (
    <div className="hf-dashboard" aria-label="Site Registry View">
      <div className="hf-page-head">
        <button type="button" className="hf-btn hf-btn--ghost" onClick={onBack}>← Overview</button>
        <div><h1>Facility site registry</h1><p>Registered zones, robot deployments and their commissioning baselines{siteRegistryPageId ? ` · Confluence page ${siteRegistryPageId}` : ''}.</p></div>
        {siteRegistryPageId ? <StatusPill tone="ok">Configured</StatusPill> : !loading && <StatusPill tone="warn">Not configured</StatusPill>}
      </div>
      {error && <AlertToast title="Registry unavailable">{error}</AlertToast>}
      <Panel icon="map" title="Registry floor">
        <FloorMap items={items} selectedKey={selected || items[0]?.key} onSelect={setSelected}
          emptyMessage={loading ? 'Loading site registry…' : !siteRegistryPageId ? 'Set the Confluence registry page ID in Settings to map facility zones.' : `No registered zones or deployments found in Confluence page ${siteRegistryPageId}.`} />
      </Panel>
      <Panel icon="registry" title="Registry records" meta={<span className="hf-count">{rows.length}</span>}>
        {loading ? <p className="hf-empty">Loading site registry records…</p>
          : !rows.length ? <p className="hf-empty">No records to display.</p>
          : <div className="hf-table-wrap"><table className="hf-table">
            <thead><tr><th>Zone</th><th>Zone type</th><th>Deployment</th><th>Active baseline</th><th>Conditions</th><th>Sensor rig (declared)</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={keyOf(row)} className={keyOf(row) === (selected || items[0]?.key) ? 'is-selected' : ''} onClick={() => setSelected(keyOf(row))}>
                <td><strong>{row.zoneName}</strong></td>
                <td>{row.zoneType || 'General zone'}</td>
                <td><strong>{row.deploymentIdentifier}</strong></td>
                <td>{row.baselinePageId ? `Confluence page ${row.baselinePageId} rev ${row.baselineVersion || 1}` : 'None'}</td>
                <td>{row.conditions?.length ?? 0}</td>
                <td>{row.sensorRig || 'Not declared'}</td>
              </tr>
            ))}</tbody>
          </table></div>}
      </Panel>
    </div>
  );
};
export default SiteRegistryView;
