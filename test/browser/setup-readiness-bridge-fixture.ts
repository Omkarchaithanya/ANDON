let configurationSaved = false;

const checks = [
  { name: 'Saved configuration', ok: true, detail: 'Registry source, follow-up project, and owner-only policy are saved.' },
  { name: 'Database schema', ok: true, detail: 'Version-bound candidates and discovery job storage are available.' },
  { name: 'Registry source', ok: true, detail: 'Read the current registry revision as the current user.' },
  { name: 'Teamwork Graph', ok: true, detail: 'Live traversal returned 1 accessible linked page.' },
  { name: 'LLM model catalog', ok: true, detail: '1 active model available. Run discovery on a Jira issue to verify inference.' },
  { name: 'Source-verified registration', ok: true, detail: '1 active registration has current, source-verified baseline evidence.' },
];

const pause = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

export async function invoke<T = unknown>(resolverName: string): Promise<T> {
  await pause(resolverName === 'runDiagnostics' ? 500 : 20);
  if (resolverName === 'getAppConfig') {
    return {
      isAdministrator: true,
      siteRegistryPageId: '',
      defaultFollowupProjectKey: '',
      reviewerPolicy: { mode: 'owner_only', allowed_account_ids: [] },
    } as T;
  }
  if (resolverName === 'updateAppConfig') {
    configurationSaved = true;
    return { success: true } as T;
  }
  if (resolverName === 'runDiagnostics' && configurationSaved) {
    return { checkedAt: '2026-12-01T00:00:00.000Z', checks } as T;
  }
  if (resolverName === 'registerDeployment') {
    return { success: true, message: 'Source-verified baseline published.' } as T;
  }
  throw new Error(`Setup fixture does not implement resolver: ${resolverName}`);
}

export const view = {
  getContext: async () => ({ moduleKey: 'andon-setup-readiness-fixture' }),
};

// Host-navigation boundary only; this fixture never opens a real Atlassian site.
export const NavigationTarget = { Issue: 'issue', ContentView: 'contentView' } as const;
export const router = { open: async (target: unknown) => { (window as any).__fixtureRouterTarget = target; } };
