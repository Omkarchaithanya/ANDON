import { useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import '../styles/setup-readiness.css';
import { isDiagnosticResult, savedConfigurationReady, DiagnosticResult, SavedConfiguration } from '../lib/readiness';

interface IntegrationDiagnosticsProps {
  disabled: boolean;
  savedConfiguration: SavedConfiguration | null;
  draftDirty: boolean;
  configurationRevision: number;
}

function configurationSummary(configuration: SavedConfiguration | null): string {
  if (!configuration) return 'Configuration has not loaded.';
  if (!configuration.siteRegistryPageId.trim() || !configuration.defaultFollowupProjectKey.trim()) {
    return 'Registry source and follow-up project must both be saved.';
  }
  if (configuration.reviewerPolicyMode === 'configured_list' && configuration.allowedReviewerCount === 0) {
    return 'Reviewer list is empty; authorization will fail closed.';
  }
  return 'Required settings are saved. Live evidence is still required.';
}

export function IntegrationDiagnostics({
  disabled,
  savedConfiguration,
  draftDirty,
  configurationRevision,
}: IntegrationDiagnosticsProps) {
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  useEffect(() => {
    requestVersion.current += 1;
    setResult(null);
    setError('');
    setChecking(false);
  }, [configurationRevision]);

  const configReady = savedConfigurationReady(savedConfiguration);
  const registrationCheck = result?.checks.find(check => check.name === 'Source-verified registration');
  const allChecksPassed = Boolean(result && result.checks.length > 0 && result.checks.every(check => check.ok));
  const ready = configReady && !draftDirty && allChecksPassed;

  async function runChecks() {
    const thisRequestVersion = ++requestVersion.current;
    setChecking(true);
    setError('');
    setResult(null);
    try {
      const response: unknown = await invoke<unknown>('runDiagnostics');
      if (requestVersion.current !== thisRequestVersion) return;
      if (!isDiagnosticResult(response)) {
        throw new Error('Live diagnostics returned an incomplete or malformed response; readiness remains blocked.');
      }
      setResult(response);
    } catch (err) {
      if (requestVersion.current !== thisRequestVersion) return;
      setError(err instanceof Error ? err.message : 'Integration checks failed. Please retry.');
    } finally {
      if (requestVersion.current === thisRequestVersion) setChecking(false);
    }
  }

  let nextBlockingStep = 'Save the required registry, project, and reviewer policy settings.';
  if (configReady && draftDirty) nextBlockingStep = 'Save the changed settings before running live diagnostics.';
  else if (configReady && !result && !error) nextBlockingStep = 'Run live diagnostics. Registration is unverified until a current source-backed baseline is found.';
  else if (error) nextBlockingStep = 'Resolve the diagnostic response or service error, then run the checks again.';
  else if (result && !allChecksPassed) {
    const failed = result.checks.find(check => !check.ok);
    nextBlockingStep = failed ? `${failed.name}: ${failed.detail}` : 'Resolve each attention item before proceeding.';
  } else if (ready) {
    nextBlockingStep = 'No setup blocker found. Continue with a real Jira work request; production installation is not proven by these checks.';
  }

  return (
    <section className="first-run-readiness" aria-labelledby="first-run-readiness-title" aria-busy={checking}>
      <div className="readiness-heading">
        <div>
          <p className="readiness-eyebrow">FIRST-RUN SETUP</p>
          <h2 id="first-run-readiness-title">First-run readiness</h2>
          <p>Use saved configuration and user-triggered live findings to decide what blocks the first real run.</p>
        </div>
        <span className={`readiness-status ${ready ? 'readiness-status-ready' : 'readiness-status-blocked'}`} aria-live="polite">
          {ready ? 'READY TO PROCEED' : 'NOT READY'}
        </span>
      </div>

      <div className="readiness-columns">
        <article className="readiness-panel" aria-labelledby="saved-configuration-title">
          <div className="readiness-panel-heading">
            <h3 id="saved-configuration-title">Saved configuration</h3>
            <span className={configReady && !draftDirty ? 'readiness-chip readiness-chip-pass' : 'readiness-chip readiness-chip-attention'}>
              {draftDirty ? 'Unsaved changes' : configReady ? 'Saved' : 'Incomplete'}
            </span>
          </div>
          <dl className="readiness-facts">
            <div><dt>Registry source</dt><dd>{savedConfiguration?.siteRegistryPageId.trim() ? 'Configured' : 'Not saved'}</dd></div>
            <div><dt>Follow-up project</dt><dd>{savedConfiguration?.defaultFollowupProjectKey.trim() ? 'Configured' : 'Not saved'}</dd></div>
            <div><dt>Reviewer policy</dt><dd>{savedConfiguration?.reviewerPolicyMode === 'owner_only' ? 'Owner only' : savedConfiguration?.allowedReviewerCount ? `Configured list · ${savedConfiguration.allowedReviewerCount} account(s)` : 'Configured list · 0 accounts'}</dd></div>
          </dl>
          <p className="readiness-note">{configurationSummary(savedConfiguration)}</p>
        </article>

        <article className="readiness-panel" aria-labelledby="registration-evidence-title">
          <div className="readiness-panel-heading">
            <h3 id="registration-evidence-title">Source-verified registration</h3>
            <span className={`readiness-chip ${registrationCheck?.ok ? 'readiness-chip-pass' : 'readiness-chip-attention'}`}>
              {registrationCheck ? (registrationCheck.ok ? 'Verified' : 'Needs attention') : 'Unverified'}
            </span>
          </div>
          <p className="readiness-panel-copy">
            A green configuration row is not registration evidence. The live check must find current baseline evidence whose source quote and revision still match the source.
          </p>
          <p className="readiness-detail">{registrationCheck?.detail || 'No live registration finding yet. Register a deployment, then run diagnostics.'}</p>
        </article>
      </div>

      {(draftDirty || error) && (
        <div className="readiness-blocker" role="alert">
          {draftDirty ? 'The form has unsaved changes. Previous green diagnostics were cleared and cannot describe this draft.' : error}
        </div>
      )}

      <div className="readiness-next-step" role="status" aria-live="polite">
        <strong>Next blocking step:</strong> {nextBlockingStep}
      </div>

      <div className="live-diagnostics" aria-labelledby="live-diagnostics-title">
        <div className="readiness-panel-heading">
          <div>
            <h3 id="live-diagnostics-title">Live diagnostic results</h3>
            <p className="readiness-note">Checks run only when an administrator presses the button. A failed, empty, or malformed response stays blocked.</p>
          </div>
          <button
            className="btn btn-primary readiness-check-button"
            disabled={disabled || checking || draftDirty || !configReady}
            onClick={() => void runChecks()}
          >
            {checking ? 'Checking services…' : 'Check live integrations'}
          </button>
        </div>
        <div role="status" aria-live="polite">
          {!result && !error && <p className="readiness-note">{configReady ? 'Not checked in this session. Run the checks to see current results.' : 'Complete and save the required configuration before checking live integrations.'}</p>}
          {result && (
            <>
              <p className="readiness-note">{result.checks.filter(check => check.ok).length} of {result.checks.length} individual checks passed · Checked {new Date(result.checkedAt).toLocaleString()}</p>
              <div className="readiness-check-grid">
                {result.checks.map(check => (
                  <article key={check.name} className={`readiness-check ${check.ok ? 'readiness-check-pass' : 'readiness-check-attention'}`}>
                    <span className="readiness-check-badge">{check.ok ? '✓ Passed' : '! Needs attention'}</span>
                    <h4>{check.name}</h4>
                    <p>{check.detail}</p>
                  </article>
                ))}
              </div>
              <p className="readiness-note">Passing these checks proves current-user responses in this app context, not an external production installation, end-to-end inference, or downstream Jira write.</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
