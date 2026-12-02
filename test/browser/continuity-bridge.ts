const routerCalls: unknown[] = [];
const pause = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));
const reviewId = 'continuity-review-1';
const historyRow = {
  id: reviewId,
  originalRequestKey: 'OPS-4177',
  workRequestKey: 'OPS-4177',
  recordedDueDate: null,
  deploymentIdentifier: 'RB-07',
  zoneName: 'Aisle 7',
  coverageResult: 'gap',
  decisionStatus: 'confirmed_gap',
  reviewerAccountId: 'reviewer-1',
  followupStatus: 'uncertain',
  timestamp: '2026-12-01T13:00:00.000Z',
};
const reviewPackage = {
  reviewDecision: {
    id: reviewId,
    coverage_result: 'gap',
    review_status: 'confirmed_gap',
    followup_creation_status: 'uncertain',
  },
  changeIntent: {
    id: 'continuity-intent-1',
    jira_issue_key: 'OPS-4177',
    proposed_attribute: 'surface_finish',
    proposed_value: 'high_gloss_clear_finish',
    effective_date: null,
  },
  evidence: {
    id: 'continuity-evidence-1',
    confluence_page_id: '4177001',
    confluence_page_version: 4,
    source_quoted_text: 'The commissioning baseline records matte epoxy for Aisle 7.',
    status: 'current',
  },
  coverageDetail: {
    result: 'gap',
    conditions: [{ attribute_name: 'surface_finish', status: 'GAP', proposed_value: 'high_gloss_clear_finish', declared_value: 'matte_epoxy' }],
    explanation: 'The proposed finish is not established by the selected commissioning baseline.',
  },
  responsibleReviewer: { displayName: 'Reviewer 1', deploymentIdentifier: 'RB-07', zoneName: 'Aisle 7' },
  proposedFollowup: { targetProjectKey: 'ENG', summary: 'ANDON evidence coverage review', description: 'Review reference only.' },
  sourceState: 'CURRENT',
};
let approveAttempts = 0;
export async function invoke<T = unknown>(resolverName: string): Promise<T> {
  await pause(20);
  if (resolverName === 'getAppConfig') return { siteRegistryPageId: '4177000' } as T;
  if (resolverName === 'getSiteRegistry') return { rows: [] } as T;
  if (resolverName === 'getAssessmentHistory') return { decisions: [historyRow], nextOffset: null } as T;
  if (resolverName === 'getContinuityHistory') return { decisions: [historyRow], nextOffset: null } as T;
  if (resolverName === 'getReviewPackage') return reviewPackage as T;
  if (resolverName === 'checkFollowupOutcome') return { reviewDecisionId: reviewId, status: 'uncertain', readOnly: true, noSecondCreate: true } as T;
  if (resolverName === 'approveFollowup') { approveAttempts += 1; throw new Error('Fixture must not create another task.'); }
  throw new Error(`Continuity fixture does not implement resolver: ${resolverName}`);
}
export const router = {
  open: async (location: unknown) => { routerCalls.push(location); },
  navigate: async (location: unknown) => { routerCalls.push(location); },
  reload: async () => undefined,
};
export const NavigationTarget = { Issue: 'issue', ContentView: 'contentView' } as const;
export const view = {
  getContext: async () => ({ moduleKey: 'andon-global-page', extension: { type: 'jira:globalPage' } }),
  createHistory: async () => {
    let location = { pathname: sessionStorage.getItem('__continuity_pathname') || '/history', search: sessionStorage.getItem('__continuity_search') || '', state: {} };
    const listeners = new Set<(next: typeof location) => void>();
    const move = (next: typeof location) => { location = next; sessionStorage.setItem('__continuity_pathname', next.pathname); sessionStorage.setItem('__continuity_search', next.search); listeners.forEach(listener => listener(next)); };
    return {
      length: 1,
      action: 'POP' as const,
      get location() { return location; },
      push: (next: any) => move({ pathname: next.pathname || '/', search: next.search || '', state: next.state || {} }),
      replace: (next: any) => move({ pathname: next.pathname || '/', search: next.search || '', state: next.state || {} }),
      go: () => undefined,
      goBack: () => undefined,
      goForward: () => undefined,
      block: () => () => undefined,
      listen: (listener: (next: typeof location) => void) => { listeners.add(listener); return () => listeners.delete(listener); },
      createHref: (next: any) => `${next.pathname || '/'}${next.search || ''}`,
    };
  },
};
(window as any).__continuity = {
  getRouterCalls: () => routerCalls,
  getApproveAttempts: () => approveAttempts,
};
