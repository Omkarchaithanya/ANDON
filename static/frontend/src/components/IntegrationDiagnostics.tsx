import { useState } from 'react';
import { invoke } from '@forge/bridge';

interface DiagnosticResult {
  checkedAt: string;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
}

export function IntegrationDiagnostics({ disabled }: { disabled: boolean }) {
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  async function runChecks() {
    setChecking(true);
    setError('');
    setResult(null);
    try {
      setResult(await invoke<DiagnosticResult>('runDiagnostics'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Integration checks failed. Please retry.');
    } finally { setChecking(false); }
  }
  return <section className="integration-diagnostics" aria-labelledby="integration-title" aria-busy={checking}>
    <div className="integration-heading">
      <div><p className="integration-eyebrow">ADMINISTRATION</p><h2 id="integration-title">Live integrations</h2>
        <p>Check the connected services before reviewing a work request.</p></div>
      <button className="btn btn-primary" disabled={disabled || checking} onClick={() => void runChecks()}>
        {checking ? 'Checking services…' : 'Check live integrations'}
      </button>
    </div>
    {error && <p className="integration-error" role="alert">{error}</p>}
    <div role="status" aria-live="polite">
      {!result && !error && <p className="integration-note">{checking ? 'Reading current service responses. This may take a moment.' : 'Not checked in this session. Run the checks to see current results.'}</p>}
      {result && <><p className="integration-note">{result.checks.filter(c => c.ok).length} of {result.checks.length} checks passed · Checked {new Date(result.checkedAt).toLocaleString()}</p>
        <div className="integration-grid">{result.checks.map(check => <article key={check.name} className={`integration-check ${check.ok ? 'integration-pass' : 'integration-attention'}`}>
          <span className="integration-badge">{check.ok ? '✓ Passed' : '! Needs attention'}</span>
          <h3>{check.name}</h3><p>{check.detail}</p>
        </article>)}</div>
        <p className="integration-note">Model availability does not verify inference. Run discovery on a Jira work request after configuring the registry.</p>
      </>}
    </div>
  </section>;
}
