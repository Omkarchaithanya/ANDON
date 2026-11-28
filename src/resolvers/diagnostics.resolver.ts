import { sql } from '@forge/sql';
import { list } from '@forge/llm';
import { requireAdministrator } from '../services/access.service';
import { getValidatedConfig } from '../services/config.service';
import { getPageWithVersion } from '../services/confluence.service';
import { getLinkedConfluencePages } from '../services/teamwork-graph.service';
export async function handleRunDiagnostics(_payload: unknown, context: any) {
  await requireAdministrator();
  const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
  async function check(name: string, run: () => Promise<string>) {
    try { checks.push({ name, ok: true, detail: await run() }); }
    catch (err) { checks.push({ name, ok: false, detail: err instanceof Error ? err.message : 'Check failed' }); }
  }
  await check('Database schema', async () => {
    await sql.prepare('SELECT deployment_id, baseline_evidence_id FROM change_intents LIMIT 1').execute();
    await sql.prepare('SELECT id FROM discovery_jobs LIMIT 1').execute();
    return 'Version-bound candidates and discovery job storage are available.';
  });
  await check('Registry source', async () => {
    const config = await getValidatedConfig();
    const page = await getPageWithVersion(config.siteRegistryPageId);
    return 'Read current Confluence revision ' + page.version + ' as the current user.';
  });
  await check('Teamwork Graph', async () => {
    const config = await getValidatedConfig();
    const pages = await getLinkedConfluencePages(config.siteRegistryPageId, context.cloudId);
    if (!pages.length) throw new Error('Graph returned no accessible links. Check source relationships and granted scopes.');
    return 'Live traversal returned ' + pages.length + ' accessible linked pages.';
  });
  await check('LLM model catalog', async () => {
    const models = await list();
    const active = models.models.filter(m => m.status === 'active');
    if (!active.length) throw new Error('No active models available.');
    return active.length + ' active models available. Run discovery on a Jira issue to verify inference.';
  });
  return { checkedAt: new Date().toISOString(), checks };
}
