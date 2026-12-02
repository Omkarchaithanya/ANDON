type FixtureMode = 'gap' | 'retry';

const params = new URLSearchParams(window.location.search);
const mode: FixtureMode = params.get('fixture') === 'retry' ? 'retry' : 'gap';
let contextCalls = 0;

const targetCandidate = {
  id: 'fixture-aisle-7-surface-finish',
  discovery_status: 'CANDIDATE',
  proposed_attribute: 'surface_finish',
  current_value: 'matte_epoxy',
  proposed_value: 'high_gloss_clear_finish',
  deployment_identifier: 'RB-07',
  zone_name: 'Aisle 7',
  coverageResult: 'GAP',
  created_at: '2026-12-01T13:00:00.000Z',
};

const coveredCandidate = {
  id: 'fixture-aisle-7-lubricant',
  discovery_status: 'CANDIDATE',
  proposed_attribute: 'lubricant_grade',
  current_value: 'L-46',
  proposed_value: 'L-46',
  deployment_identifier: 'RB-08',
  zone_name: 'Aisle 7',
  coverageResult: 'COVERED',
  created_at: '2026-12-01T13:00:00.000Z',
};

const successContext = {
  isConfigured: true,
  issue: {
    key: 'OPS-ANON-7',
    summary: 'Anonymous Aisle 7 coating change for robot cell validation',
  },
  location: 'Aisle 7',
  effectiveDate: '2026-12-04',
  changeIntents: mode === 'retry' ? [] : [targetCandidate, coveredCandidate],
};

const registry = {
  rows: [
    {
      deploymentIdentifier: 'RB-07',
      zoneName: 'Aisle 7',
      baselinePageId: 'CONF-ANON-A7',
      baselineVersion: 12,
      conditions: ['surface_finish', 'lubricant_grade'],
    },
    {
      deploymentIdentifier: 'RB-08',
      zoneName: 'Aisle 7',
      baselinePageId: 'CONF-ANON-A7',
      baselineVersion: 12,
      conditions: ['lubricant_grade'],
    },
  ],
};

const completedGapTrace = {
  status: 'COMPLETED',
  stepReached: 'PACKAGE',
  reason: 'The requested finish is not established by the verified Aisle 7 commissioning baseline.',
  model: 'fixture-anonymous-review',
  extraction: {
    attribute: 'surface_finish',
    proposedValue: 'high_gloss_clear_finish',
    location: 'Aisle 7',
    quote: 'Robot cells in Aisle 7 use matte epoxy surface treatment for optical inspection.',
  },
  baselineQuote: 'Robot cells in Aisle 7 use matte epoxy surface treatment for optical inspection.',
  quoteVerified: true,
  linkedPageCount: 2,
  coverageResult: 'GAP',
  changeIntentId: targetCandidate.id,
};

const completedMissingTrace = {
  status: 'NO_CHANGE_FOUND',
  stepReached: 'CONTEXT',
  reason: 'No candidate was returned for this anonymous fixture request.',
  model: 'fixture-anonymous-review',
  extraction: null,
  baselineQuote: null,
  quoteVerified: false,
  linkedPageCount: 0,
  coverageResult: null,
  changeIntentId: null,
};

const pause = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

export async function invoke<T = unknown>(resolverName: string): Promise<T> {
  await pause(35);

  if (mode === 'retry' && resolverName === 'getDiscoveryContext' && contextCalls++ === 0) {
    throw new Error('Synthetic fixture: evidence connection unavailable; retry is expected.');
  }

  if (resolverName === 'getDiscoveryContext') return successContext as T;
  if (resolverName === 'getSiteRegistry') return registry as T;
  if (resolverName === 'runDiscovery') return (mode === 'retry' ? completedMissingTrace : completedGapTrace) as T;

  throw new Error(`Synthetic fixture does not implement resolver: ${resolverName}`);
}

export const view = {
  getContext: async () => ({
    moduleKey: 'andon-fixture',
    extension: { issue: { key: 'OPS-ANON-7' } },
  }),
};

// Host-navigation boundary only; this fixture never opens a real Atlassian site.
export const NavigationTarget = { Issue: 'issue', ContentView: 'contentView' } as const;
export const router = { open: async (target: unknown) => { (window as any).__fixtureRouterTarget = target; } };
