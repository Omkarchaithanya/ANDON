const params = new URLSearchParams(window.location.search);
const mode = params.get('fixture') === 'unknown' ? 'unknown' : params.get('fixture') === 'incomplete' ? 'incomplete' : 'gap';

const common = {
  changeIntent: {
    id: 'fixture-intent',
    proposed_attribute: 'surface_finish',
    proposed_value: mode === 'unknown' ? 'unverified_finish' : 'high_gloss_clear_finish',
  },
  evidence: {
    confluence_page_id: 'CONF-ANON-A7',
    confluence_page_version: 12,
    status: mode === 'unknown' ? 'stale' : 'current',
  },
  registeredConditionSet: {
    attributeName: 'surface_finish',
    values: ['matte_epoxy', 'matte epoxy', 'low-glare epoxy'],
  },
  responsibleReviewer: {
    displayName: 'Fixture Reviewer',
    deploymentIdentifier: 'RB-07',
    zoneName: 'Aisle 7',
  },
  applicableProcedures: [],
  proposedFollowup: {
    targetProjectKey: 'ENG',
    summary: 'Review Aisle 7 surface finish coverage',
    description: 'Review reference only; source excerpts remain permission-bound.',
  },
};

const packages = {
  gap: {
    ...common,
    reviewDecision: { id: 'fixture-review-gap', coverage_result: 'gap', review_status: 'confirmed_gap' },
    coverageDetail: {
      result: 'gap',
      conditions: [{ attribute_name: 'surface_finish', status: 'GAP', proposed_value: 'high_gloss_clear_finish', declared_value: 'matte_epoxy, matte epoxy, low-glare epoxy' }],
      unmatched_conditions: [{ attribute: 'surface_finish', expected: 'high_gloss_clear_finish', actual: 'matte_epoxy, matte epoxy, low-glare epoxy' }],
      explanation: 'The proposed finish is not established by the current Aisle 7 commissioning baseline.',
    },
    sourceState: 'CURRENT',
  },
  incomplete: {
    ...common,
    reviewDecision: { id: 'fixture-review-incomplete', coverage_result: 'gap', review_status: 'confirmed_gap' },
    coverageDetail: { result: 'gap' },
    sourceState: 'CURRENT',
  },
  unknown: {
    ...common,
    reviewDecision: { id: 'fixture-review-unknown', coverage_result: 'unknown', review_status: 'outcome_uncertain' },
    coverageDetail: {
      result: 'unknown',
      missing_conditions: [{ attribute: 'surface_finish' }],
      explanation: 'The registered source revision is stale, so coverage cannot be determined.',
    },
    sourceState: 'UNAVAILABLE',
  },
};

export async function invoke<T = unknown>(resolverName: string): Promise<T> {
  if (resolverName === 'getReviewPackage') return packages[mode] as T;
  if (resolverName === 'approveFollowup') throw new Error('Fixture does not permit writes.');
  throw new Error(`Fixture does not implement resolver: ${resolverName}`);
}

// Host-navigation boundary only; this fixture never opens a real Atlassian site.
export const NavigationTarget = { Issue: 'issue', ContentView: 'contentView' } as const;
export const router = { open: async (target: unknown) => { (window as any).__fixtureRouterTarget = target; } };
