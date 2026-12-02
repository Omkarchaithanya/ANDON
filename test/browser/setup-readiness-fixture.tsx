import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdminSettingsView } from '../../static/frontend/src/screens/AdminSettingsView';
import '../../static/frontend/src/styles/globals.css';
import '../../static/frontend/src/styles/theme.css';
import '../../static/frontend/src/styles/hyperfab.css';
import './setup-readiness-fixture.css';

function SetupReadinessFixture() {
  return (
    <div className="fixture-shell">
      <div className="fixture-banner" role="note">
        SETUP-ONLY BROWSER FIXTURE · bridge mocked · synthetic non-private configuration
      </div>
      <div className="andon-dashboard-shell hf-shell">
        <main className="andon-content-body" role="main">
          <AdminSettingsView onBack={() => undefined} />
        </main>
      </div>
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Setup readiness fixture root is missing.');
createRoot(rootElement).render(<SetupReadinessFixture />);
