import React, { useState, useEffect } from 'react';
import { invoke } from '@forge/bridge';
import { IntegrationDiagnostics } from '../components/IntegrationDiagnostics';
import type { SavedConfiguration } from '../lib/readiness';

interface AdminSettingsViewProps {
  onBack: () => void;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({ onBack }) => {
  const [siteRegistryId, setSiteRegistryId] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [intakeProjectKey, setIntakeProjectKey] = useState('');
  const [reviewerPolicyMode, setReviewerPolicyMode] = useState<'configured_list' | 'owner_only'>('configured_list');
  const [allowedReviewersText, setAllowedReviewersText] = useState('');
  const [saved, setSaved] = useState(false);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLocalPreview, setIsLocalPreview] = useState(false);
  const [isAdministrator, setIsAdministrator] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedConfiguration, setSavedConfiguration] = useState<SavedConfiguration | null>(null);
  const [savedIntakeProjectKey, setSavedIntakeProjectKey] = useState('');
  const [configurationRevision, setConfigurationRevision] = useState(0);

  const markConfigurationChanged = () => setConfigurationRevision((revision) => revision + 1);
  const draftConfiguration: SavedConfiguration = {
    siteRegistryPageId: siteRegistryId,
    defaultFollowupProjectKey: projectKey,
    reviewerPolicyMode,
    allowedReviewerCount: allowedReviewersText.split(',').map((value) => value.trim()).filter(Boolean).length,
  };
  const draftDirty = Boolean(savedConfiguration && (
    savedConfiguration.siteRegistryPageId !== draftConfiguration.siteRegistryPageId ||
    savedConfiguration.defaultFollowupProjectKey !== draftConfiguration.defaultFollowupProjectKey ||
    savedIntakeProjectKey !== intakeProjectKey.trim().toUpperCase() ||
    savedConfiguration.reviewerPolicyMode !== draftConfiguration.reviewerPolicyMode ||
    savedConfiguration.allowedReviewerCount !== draftConfiguration.allowedReviewerCount
  ));

  useEffect(() => {
    async function loadCurrentConfig() {
      try {
        const res: any = await invoke('getAppConfig');
        if (res) {
          setIsAdministrator(res.isAdministrator === true);
          if (res.siteRegistryPageId) setSiteRegistryId(res.siteRegistryPageId);
          if (res.defaultFollowupProjectKey) setProjectKey(res.defaultFollowupProjectKey);
          if (typeof res.needsReviewIntakeProjectKey === 'string') setIntakeProjectKey(res.needsReviewIntakeProjectKey);
          if (res.reviewerPolicy?.mode) {
            setReviewerPolicyMode(res.reviewerPolicy.mode === 'owner_only' ? 'owner_only' : 'configured_list');
          }
          if (Array.isArray(res.reviewerPolicy?.allowed_account_ids)) {
            setAllowedReviewersText(res.reviewerPolicy.allowed_account_ids.join(', '));
          }
          setSavedConfiguration({
            siteRegistryPageId: res.siteRegistryPageId || '',
            defaultFollowupProjectKey: res.defaultFollowupProjectKey || '',
            reviewerPolicyMode: res.reviewerPolicy?.mode === 'owner_only' ? 'owner_only' : 'configured_list',
            allowedReviewerCount: Array.isArray(res.reviewerPolicy?.allowed_account_ids) ? res.reviewerPolicy.allowed_account_ids.length : 0,
          });
          setSavedIntakeProjectKey(typeof res.needsReviewIntakeProjectKey === 'string' ? res.needsReviewIntakeProjectKey : '');
        }
      } catch (err: any) {
        const msg = err?.message || '';
        if (msg.includes('Forge bridge unavailable') || msg.includes('failed to fetch') || typeof window !== 'undefined' && window.location.hostname === 'localhost') {
          setIsLocalPreview(true);
        } else {
          setError(msg || 'Failed to load initial app configuration.');
        }
      } finally {
        setLoadingConfig(false);
      }
    }
    loadCurrentConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const allowedIds = allowedReviewersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await invoke('updateAppConfig', {
        siteRegistryPageId: siteRegistryId.trim(),
        defaultFollowupProjectKey: projectKey.trim().toUpperCase(),
        needsReviewIntakeProjectKey: intakeProjectKey.trim().toUpperCase(),
        reviewerPolicy: {
          mode: reviewerPolicyMode,
          allowed_account_ids: allowedIds,
        },
      });

      setSavedConfiguration(draftConfiguration);
      setSavedIntakeProjectKey(intakeProjectKey.trim().toUpperCase());
      markConfigurationChanged();
      setSaved(true);
      setTimeout(() => setSaved(false), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  if (!loadingConfig && !isAdministrator) return <div role="alert"><p>Jira administrator permission is required to configure ANDON.</p>{error && <p>{error}</p>}<button onClick={onBack}>Back</button></div>;

  return (
    <div className="admin-settings-view" aria-label="System Administration View" style={{ padding: '4px 0' }}>
      <IntegrationDiagnostics
        disabled={loadingConfig || saving}
        savedConfiguration={savedConfiguration}
        draftDirty={draftDirty}
        configurationRevision={configurationRevision}
      />
      {/* Top Navigation Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
        <button
          className="btn btn-outline-subtle btn-sm"
          onClick={onBack}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#c9d6d0' }}
        >
          ← Back to ANDON
        </button>
        <span style={{ fontSize: '11.5px', color: '#8fa39b', background: '#15221e', padding: '4px 10px', borderRadius: '4px', border: '1px solid #26372f' }}>
          Atlassian Forge SQL Secure Storage
        </span>
      </div>

      {isLocalPreview && (
        <div
          style={{
            background: 'rgba(70,110,230,0.14)',
            border: '1px solid #2f4fb5',
            color: '#a9c0ff',
            padding: '10px 14px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '12.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>ℹ️</span>
          <span>
            <strong>Localhost Preview Mode:</strong> Running outside Jira. Configuration will synchronize with Forge SQL once opened inside your Jira Cloud workspace.
          </span>
        </div>
      )}

      {error && (
        <div
          className="redline-alert-box alert-error"
          style={{
            background: 'rgba(242,104,60,0.14)',
            border: '1px solid #8a3f2a',
            color: '#ffb59c',
            padding: '12px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          <strong>Configuration Error:</strong> {error}
        </div>
      )}

      {saved && (
        <div
          style={{
            background: 'rgba(110,224,74,0.12)',
            border: '1px solid #3f6b3a',
            color: '#a6f08a',
            padding: '10px 14px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          ✓ Configuration saved successfully to Forge secure storage.
        </div>
      )}

      {/* Two-Column Responsive Layout */}
      <div className="admin-form-grid">
        {/* Card 1: Enterprise Registry & Routing Parameters */}
        <div className="andon-card" style={{ background: '#15221e', border: '1px solid #26372f', borderRadius: '8px', padding: '24px' }}>
          <div className="card-top-row" style={{ marginBottom: '16px', borderBottom: '1px solid #22322c', paddingBottom: '12px' }}>
            <div className="card-title-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '18px' }}>⚙️</span>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#eef5f1', margin: 0 }}>
                Registry &amp; Routing Parameters
              </h3>
            </div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: '#6ee04a',
                background: 'rgba(70,110,230,0.14)',
                padding: '2px 8px',
                borderRadius: '4px',
                border: '1px solid #2f4fb5',
              }}
            >
              Enterprise Config
            </span>
          </div>

          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="andon-siteRegistryId" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
                Confluence Site Registry Page ID
              </label>
              <input
                type="text"
                className="form-input"
                id="andon-siteRegistryId" value={siteRegistryId}
                onChange={(e) => { setSiteRegistryId(e.target.value); markConfigurationChanged(); }}
                placeholder="e.g. Confluence Page ID"
                disabled={loadingConfig || saving}
                style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
                required
              />
              <span style={{ fontSize: '11px', color: '#8fa39b', marginTop: '4px', display: 'block' }}>
                The root Confluence page containing facility zones and robot deployment table.
              </span>
            </div>

            <div className="form-group">
              <label htmlFor="andon-projectKey" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
                Default Follow-up Jira Project Key
              </label>
              <input
                type="text"
                className="form-input"
                id="andon-projectKey" value={projectKey}
                onChange={(e) => { setProjectKey(e.target.value); markConfigurationChanged(); }}
                placeholder="e.g. ROBOT"
                disabled={loadingConfig || saving}
                style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
                required
              />
              <span style={{ fontSize: '11px', color: '#8fa39b', marginTop: '4px', display: 'block' }}>
                The engineering project where follow-up revalidation tasks are dispatched.
              </span>
            </div>

            <div className="form-group">
              <label htmlFor="andon-intakeProjectKey" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
                Needs Review Intake Jira Project Key <span style={{ color: '#8fa39b', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                type="text"
                className="form-input"
                id="andon-intakeProjectKey" value={intakeProjectKey}
                onChange={(e) => { setIntakeProjectKey(e.target.value); markConfigurationChanged(); }}
                placeholder="Leave empty to keep native intake off"
                disabled={loadingConfig || saving}
                pattern="[A-Za-z][A-Za-z0-9_]*"
                style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              />
              <span style={{ fontSize: '11px', color: '#8fa39b', marginTop: '4px', display: 'block' }}>
                Only Jira create/update events from this project enter the bounded inbox. This is not the follow-up project.
              </span>
            </div>

            <div className="form-group">
              <label htmlFor="andon-reviewerPolicyMode" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
                Reviewer Authorization Policy
              </label>
              <select
                className="form-input"
                id="andon-reviewerPolicyMode" value={reviewerPolicyMode}
                onChange={(e) => { setReviewerPolicyMode(e.target.value as 'configured_list' | 'owner_only'); markConfigurationChanged(); }}
                disabled={loadingConfig || saving}
                style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px', background: '#15221e' }}
              >
                <option value="configured_list">Configured List (Designated reviewer account IDs)</option>
                <option value="owner_only">Owner Only (Only deployment creator can review)</option>
              </select>
              <span style={{ fontSize: '11px', color: '#8fa39b', marginTop: '4px', display: 'block' }}>
                Strict fail-closed policy controlling who is authorized to confirm candidates or approve follow-ups.
              </span>
            </div>

            {reviewerPolicyMode === 'configured_list' && (
              <div className="form-group">
                <label htmlFor="andon-allowedReviewersText" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
                  Allowed Reviewer Account IDs (Comma-separated)
                </label>
                <input
                  type="text"
                  className="form-input"
                  id="andon-allowedReviewersText" value={allowedReviewersText}
                  onChange={(e) => { setAllowedReviewersText(e.target.value); markConfigurationChanged(); }}
                  placeholder="e.g. 557058:..., 712020:..."
                  disabled={loadingConfig || saving}
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
                />
                <span style={{ fontSize: '11px', color: '#8fa39b', marginTop: '4px', display: 'block' }}>
                  Leave empty to fail-closed (no reviewer authorized until account IDs populated).
                </span>
              </div>
            )}

            <div style={{ marginTop: '8px' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loadingConfig || saving}
                style={{
                  background: '#6ee04a',
                  color: '#15221e',
                  border: 'none',
                  padding: '9px 18px',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: loadingConfig ? 'not-allowed' : 'pointer',
                }}
              >
                {saving ? 'Saving settings…' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>

        {/* Card 2: Deployment & Baseline Registration Form */}
        {!loadingConfig && <RegisterDeploymentCard onRegistered={() => { setSaved(true); markConfigurationChanged(); }} />}
      </div>
    </div>
  );
};

interface RegisterDeploymentCardProps {
  onRegistered?: () => void;
}

const RegisterDeploymentCard: React.FC<RegisterDeploymentCardProps> = ({ onRegistered }) => {
  const [siteName, setSiteName] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [deploymentIdentifier, setDeploymentIdentifier] = useState('');
  const [commissioningPageId, setCommissioningPageId] = useState('');
  const [attributeName, setAttributeName] = useState('surface_finish');
  const [attributeValue, setAttributeValue] = useState('');
  const [quotedText, setQuotedText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setRegError(null);
    setSuccessMsg(null);

    try {
      const res: any = await invoke('registerDeployment', {
        siteName: siteName.trim(),
        zoneName: zoneName.trim(),
        deploymentIdentifier: deploymentIdentifier.trim(),
        confluenceCommissioningPageId: commissioningPageId.trim() || undefined,
        conditions: [
          {
            attribute_name: attributeName.trim(),
            attribute_value: attributeValue.trim(),
            quoted_text: quotedText.trim() || undefined,
          },
        ],
        commissioningSummary: quotedText.trim(),
      });

      setSuccessMsg(res?.message || `Deployment "${deploymentIdentifier}" registered successfully.`);
      onRegistered?.();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setRegError(err?.message || 'Failed to register deployment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="andon-card" style={{ background: '#15221e', border: '1px solid #26372f', borderRadius: '8px', padding: '24px' }}>
      <div className="card-top-row" style={{ marginBottom: '16px', borderBottom: '1px solid #22322c', paddingBottom: '12px' }}>
        <div className="card-title-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '18px' }}>🤖</span>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#eef5f1', margin: 0 }}>
            Register Robotics Deployment
          </h3>
        </div>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: '#6ee04a',
            background: 'rgba(110,224,74,0.12)',
            padding: '2px 8px',
            borderRadius: '4px',
            border: '1px solid #3f6b3a',
          }}
        >
          Forge SQL
        </span>
      </div>

      <p style={{ fontSize: '12.5px', color: '#a9b8b1', margin: '0 0 16px 0', lineHeight: 1.5 }}>
        Registers an autonomous robotics deployment, facility zone, and commissioning baseline into Forge SQL.
        A current Confluence baseline page and verbatim source quotes are required. Configure the site registry first.
      </p>

      {successMsg && (
        <div style={{ background: 'rgba(110,224,74,0.12)', border: '1px solid #3f6b3a', color: '#a6f08a', padding: '10px 14px', borderRadius: '6px', marginBottom: '16px', fontSize: '13px' }}>
          ✓ {successMsg}
        </div>
      )}

      {regError && (
        <div
          className="redline-alert-box alert-error"
          style={{
            background: 'rgba(242,104,60,0.14)',
            border: '1px solid #8a3f2a',
            color: '#ffb59c',
            padding: '12px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          <strong>Registration Error:</strong> {regError}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label htmlFor="andon-siteName" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Facility Site Name
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-siteName" value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="e.g. Factory Site"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="andon-zoneName" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Zone Name
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-zoneName" value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="e.g. Assembly Bay 1"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              required
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label htmlFor="andon-deploymentIdentifier" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Deployment Identifier
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-deploymentIdentifier" value={deploymentIdentifier}
              onChange={(e) => setDeploymentIdentifier(e.target.value)}
              placeholder="e.g. Robot Fleet Unit"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="andon-commissioningPageId" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Baseline Confluence Page ID
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-commissioningPageId" value={commissioningPageId}
              required
              pattern="[0-9]+"
              inputMode="numeric"
              onChange={(e) => setCommissioningPageId(e.target.value)}
              placeholder="e.g. Commissioning Page ID"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label htmlFor="andon-attributeName" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Operating Attribute
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-attributeName" value={attributeName}
              onChange={(e) => setAttributeName(e.target.value)}
              placeholder="e.g. surface_finish"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="andon-attributeValue" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
              Declared Baseline Value
            </label>
            <input
              type="text"
              className="form-input"
              id="andon-attributeValue" value={attributeValue}
              onChange={(e) => setAttributeValue(e.target.value)}
              placeholder="e.g. matte_epoxy"
              style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px' }}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="andon-quotedText" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#c9d6d0', marginBottom: '4px' }}>
            Verbatim Commissioning Quote / Excerpt
          </label>
          <textarea
            className="form-input"
            rows={3}
            id="andon-quotedText" value={quotedText}
            required
            onChange={(e) => setQuotedText(e.target.value)}
            placeholder="Verbatim quote from the Confluence commissioning page establishing this baseline..."
            style={{ width: '100%', padding: '8px 12px', fontSize: '13px', border: '1px solid #2f443c', borderRadius: '6px', resize: 'vertical' }}
          />
        </div>

        <div style={{ marginTop: '4px' }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
            style={{
              background: '#6ee04a',
              color: '#15221e',
              border: 'none',
              padding: '9px 18px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            {isSubmitting ? 'Verifying & Registering...' : 'Register Deployment into Forge SQL'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AdminSettingsView;
