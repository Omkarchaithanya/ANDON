import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChangeLens } from '../../static/frontend/src/screens/ChangeLens';
import '../../static/frontend/src/styles/globals.css';
import '../../static/frontend/src/styles/theme.css';
import '../../static/frontend/src/styles/hyperfab.css';
import './fixture.css';

function BrowserFixture() {
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  return (
    <div className="fixture-shell">
      <div className="fixture-banner" role="note">
        DEVELOPMENT-ONLY BROWSER FIXTURE · anonymous Aisle 7 evidence · no Forge session
      </div>
      <div className="andon-dashboard-shell hf-shell fixture-dashboard">
        <main className="andon-content-body fixture-content" role="main">
          <ChangeLens
            onSelectCandidate={setSelectedCandidateId}
            onOpenRegistry={() => undefined}
          />
        </main>
      </div>
      <span data-testid="fixture-selected-candidate" hidden>{selectedCandidateId}</span>
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Browser fixture root is missing.');

createRoot(rootElement).render(<BrowserFixture />);
