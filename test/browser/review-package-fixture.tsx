import React from 'react';
import { createRoot } from 'react-dom/client';
import { ReviewPackage } from '../../static/frontend/src/screens/ReviewPackage';
import '../../static/frontend/src/styles/globals.css';
import '../../static/frontend/src/styles/theme.css';
import '../../static/frontend/src/styles/hyperfab.css';
import './fixture.css';

function BrowserReviewPackageFixture() {
  return (
    <div className="fixture-shell">
      <div className="fixture-banner" role="note">
        DEVELOPMENT-ONLY BROWSER FIXTURE · permission-safe review package · no Forge session
      </div>
      <div className="andon-dashboard-shell hf-shell fixture-dashboard">
        <main className="andon-content-body fixture-content" role="main">
          <ReviewPackage reviewDecisionId="fixture-review" onBack={() => undefined} />
        </main>
      </div>
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Review package fixture root is missing.');
createRoot(rootElement).render(<BrowserReviewPackageFixture />);
