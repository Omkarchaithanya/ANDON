/**
 * @file App.tsx
 * @description Master Application Shell for ANDON (Shadow-Change Radar for Robotized Workplaces).
 * Renders the production 3-step Safety Workflow (Change Lens -> Evidence Redline -> Review Package)
 * inside the Atlassian Forge Jira Issue Panel.
 */

import { useState, useEffect } from 'react';
import { view } from '@forge/bridge';
import { Screen } from './types';
import { Sidebar } from './components/Sidebar';
import { PageHeader } from './components/PageHeader';
import { StatusFooter } from './components/StatusFooter';
import { ChangeLens } from './screens/ChangeLens';
import { EvidenceRedline } from './screens/EvidenceRedline';
import { ReviewPackage } from './screens/ReviewPackage';
import { SiteRegistryView } from './screens/SiteRegistryView';
import { DecisionHistoryView } from './screens/DecisionHistoryView';
import { AdminSettingsView } from './screens/AdminSettingsView';
import { FacilityGlobalView } from './screens/FacilityGlobalView';
import { ErrorBoundary } from './components/ErrorBoundary';

import './styles/globals.css';
import './styles/theme.css';
import './styles/hyperfab.css';

export function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>(Screen.CHANGE_LENS);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [selectedReviewDecisionId, setSelectedReviewDecisionId] = useState<string>('');
  // null = Forge context not resolved yet. Rendering the issue workflow before this resolves made
  // project/global pages call issue-scoped resolvers without an issue (ValidationError in prod logs).
  const [isGlobalPage, setIsGlobalPage] = useState<boolean | null>(null);

  useEffect(() => {
    let settled = false;
    const settle = (global: boolean) => { if (!settled) { settled = true; setIsGlobalPage(global); } };
    try {
      if (typeof view?.getContext === 'function') {
        view.getContext().then((ctx: any) => {
          settle(Boolean(
            ctx?.moduleKey === 'andon-global-page' ||
            ctx?.moduleKey === 'andon-project-page' ||
            ctx?.extension?.type === 'jira:globalPage' || ctx?.extension?.type === 'jira:projectPage' ||
            (!ctx?.extension?.issue && (ctx?.extension?.project || ctx?.moduleKey?.includes('page')))
          ));
        }).catch(() => {
          settle(false); // Keep default issue panel workflow if getContext is unavailable
        });
      } else {
        settle(false);
      }
    } catch {
      settle(false);
    }
  }, []);

  if (isGlobalPage === null) {
    return (
      <div className="andon-dashboard-shell hf-shell hf-shell--loading" aria-busy="true">
        <div className="hf-boot"><span className="hf-dot hf-tone-ok" /> Loading ANDON…</div>
      </div>
    );
  }

  if (isGlobalPage) {
    return (
      <ErrorBoundary fallbackTitle="Global Facility View Error">
        <div className="andon-dashboard-shell hf-shell hf-shell--global">
          <div className="andon-main-wrapper">
            <PageHeader global currentScreen={currentScreen} onSelectScreen={setCurrentScreen} />
            <main className="andon-content-body" role="main">
              {currentScreen === Screen.ADMINISTRATION ? <AdminSettingsView onBack={() => setCurrentScreen(Screen.CHANGE_LENS)} />
                : currentScreen === Screen.DECISION_HISTORY ? <DecisionHistoryView onBack={() => setCurrentScreen(Screen.CHANGE_LENS)} />
                : <FacilityGlobalView />}
            </main>
            <StatusFooter />
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary fallbackTitle="Application Error" onReset={() => setCurrentScreen(Screen.CHANGE_LENS)}>
      <div className="andon-dashboard-shell hf-shell">
        <Sidebar currentScreen={currentScreen} onNavigate={(screen) => setCurrentScreen(screen)} />

        <div className="andon-main-wrapper">
          <PageHeader currentScreen={currentScreen} onSelectScreen={(screen) => setCurrentScreen(screen)} />
          <main className="andon-content-body" role="main">
            {currentScreen === Screen.CHANGE_LENS && (
              <ChangeLens
                onSelectCandidate={(id) => {
                  setSelectedCandidateId(id);
                  setCurrentScreen(Screen.EVIDENCE_REDLINE);
                }}
                onOpenRegistry={() => setCurrentScreen(Screen.SITE_REGISTRY)}
              />
            )}

            {currentScreen === Screen.EVIDENCE_REDLINE && (
              <EvidenceRedline
                changeIntentId={selectedCandidateId}
                onBack={() => setCurrentScreen(Screen.CHANGE_LENS)}
                onProceedToReview={(reviewDecisionId) => {
                  setSelectedReviewDecisionId(reviewDecisionId);
                  setCurrentScreen(Screen.REVIEW_PACKAGE);
                }}
              />
            )}

            {currentScreen === Screen.REVIEW_PACKAGE && (
              <ReviewPackage
                reviewDecisionId={selectedReviewDecisionId}
                onBack={() => setCurrentScreen(Screen.CHANGE_LENS)}
              />
            )}

            {currentScreen === Screen.DECISION_HISTORY && (
              <DecisionHistoryView onBack={() => setCurrentScreen(Screen.CHANGE_LENS)} />
            )}

            {currentScreen === Screen.SITE_REGISTRY && (
              <SiteRegistryView onBack={() => setCurrentScreen(Screen.CHANGE_LENS)} />
            )}

            {currentScreen === Screen.ADMINISTRATION && (
              <AdminSettingsView onBack={() => setCurrentScreen(Screen.CHANGE_LENS)} />
            )}
          </main>
          <StatusFooter />
        </div>
      </div>
    </ErrorBoundary>
  );
}

export default App;
