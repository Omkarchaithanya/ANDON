import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../static/frontend/src/App';
import '../../static/frontend/src/styles/globals.css';
import '../../static/frontend/src/styles/theme.css';
import '../../static/frontend/src/styles/hyperfab.css';
import './fixture.css';

function ContinuityFixture() {
  return <div className="fixture-shell"><div className="fixture-banner" role="note">DEVELOPMENT-ONLY CONTINUITY FIXTURE · authorized data shape only · no Forge session</div><App /></div>;
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Continuity fixture root is missing.');
createRoot(rootElement).render(<ContinuityFixture />);
