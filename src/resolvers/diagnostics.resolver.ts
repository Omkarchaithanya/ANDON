import { sql } from '@forge/sql';
import { list } from '@forge/llm';
import { requireAdministrator } from '../services/access.service';
import { getValidatedConfig } from '../services/config.service';
import { getPageWithVersion } from '../services/confluence.service';
import { getLinkedConfluencePages } from '../services/teamwork-graph.service';
import { getReviewerPolicy } from '../services/authorization.service';
import * as repository from '../db/repository';
import { verifyExactQuote } from '../utils/quote-verifier';

type CheckOutcome = string | { ok: boolean; detail: string };
const MAX_REGISTRATION_SCAN = 25;

export interface DiagnosticCheck {
  name: string;
  ok: boolean;
  detail: string;
}

async function findSourceVerifiedRegistrations(
  siteRegistryPageId: string,
  accessibleGraphPageIds: Set<string> | null,
): Promise<{ ok: boolean; detail: string }> {
  if (!accessibleGraphPageIds || accessibleGraphPageIds.size === 0) {
    return { ok: false, detail: 'No accessible Graph page IDs are available to verify a registered baseline source.' };
  }
  const site = await repository.getSiteByConfluencePageId(siteRegistryPageId);
  if (!site) {
    return { ok: false, detail: 'No registered site was found for the saved registry source.' };
  }

  const zones = await repository.getZonesBySiteId(site.id);
  let activeRegistrations = 0;
  let verifiedRegistrations = 0;
  let incompleteRegistrations = 0;
  let scanTruncated = false;

  for (const zone of zones) {
    if (activeRegistrations >= MAX_REGISTRATION_SCAN) {
      scanTruncated = true;
      break;
    }
    const deployments = await repository.getDeploymentsByZoneId(zone.id);
    for (const deployment of deployments) {
      if (activeRegistrations >= MAX_REGISTRATION_SCAN) {
        scanTruncated = true;
        break;
      }
      activeRegistrations += 1;
      const currentEvidence = (await repository.getEvidenceRevisionsByDeploymentId(deployment.id))
        .filter(evidence => evidence.status === 'current');
      if (currentEvidence.length !== 1) {
        incompleteRegistrations += 1;
        continue;
      }

      const evidence = currentEvidence[0];
      if (
        !evidence.confluence_page_id ||
        !evidence.confluence_page_version ||
        !evidence.source_quoted_text ||
        !evidence.approved_by
      ) {
        incompleteRegistrations += 1;
        continue;
      }
      if (!accessibleGraphPageIds.has(evidence.confluence_page_id)) {
        incompleteRegistrations += 1;
        continue;
      }

      const sourcePage = await getPageWithVersion(evidence.confluence_page_id);
      const sourceStillMatches =
        sourcePage.version === evidence.confluence_page_version &&
        verifyExactQuote(sourcePage.content, evidence.source_quoted_text).verified;
      if (sourceStillMatches) verifiedRegistrations += 1;
      else incompleteRegistrations += 1;
    }
  }

  if (activeRegistrations === 0) {
    return { ok: false, detail: 'No active deployment registration with a current baseline was found.' };
  }
  if (scanTruncated) {
    return {
      ok: false,
      detail: `Registration scan stopped after ${MAX_REGISTRATION_SCAN} active registration(s); the bounded scan was truncated and readiness remains blocked.`,
    };
  }
  if (incompleteRegistrations > 0 || verifiedRegistrations !== activeRegistrations) {
    return {
      ok: false,
      detail: `${verifiedRegistrations} of ${activeRegistrations} active registration(s) have current, source-verified baseline evidence; ${incompleteRegistrations} need attention.`,
    };
  }
  return {
    ok: true,
    detail: `${verifiedRegistrations} active registration(s) have current, source-verified baseline evidence.`,
  };
}

export async function handleRunDiagnostics(_payload: unknown, context: any) {
  await requireAdministrator();
  const checks: DiagnosticCheck[] = [];
  let accessibleGraphPageIds: Set<string> | null = null;
  async function check(name: string, run: () => Promise<CheckOutcome>) {
    try {
      const outcome = await run();
      if (typeof outcome === 'string') checks.push({ name, ok: true, detail: outcome });
      else if (outcome && typeof outcome.ok === 'boolean' && typeof outcome.detail === 'string') {
        checks.push({ name, ok: outcome.ok, detail: outcome.detail });
      } else {
        checks.push({ name, ok: false, detail: 'Check returned an incomplete response.' });
      }
    } catch (err) {
      checks.push({ name, ok: false, detail: err instanceof Error ? err.message : 'Check failed' });
    }
  }

  await check('Saved configuration', async () => {
    const config = await getValidatedConfig();
    if (!/^\d+$/.test(config.siteRegistryPageId ?? '')) {
      return { ok: false, detail: 'The saved Confluence registry page ID must be numeric.' };
    }
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(config.defaultFollowupProjectKey ?? '')) {
      return { ok: false, detail: 'A valid follow-up Jira project key is not saved.' };
    }
    const policy = await getReviewerPolicy();
    if (policy.mode === 'configured_list' && !(policy.allowed_account_ids?.length)) {
      return { ok: false, detail: 'Reviewer policy is configured_list with 0 allowed reviewers; it will fail closed.' };
    }
    if (policy.mode !== 'configured_list' && policy.mode !== 'owner_only') {
      return { ok: false, detail: 'Reviewer policy is not an allowed fail-closed mode.' };
    }
    const policyDetail = policy.mode === 'owner_only'
      ? 'owner-only policy'
      : `configured reviewer list (${policy.allowed_account_ids?.length || 0} account(s))`;
    return `Registry source, follow-up project, and ${policyDetail} are saved.`;
  });

  await check('Database schema', async () => {
    await sql.prepare('SELECT deployment_id, baseline_evidence_id FROM change_intents LIMIT 1').execute();
    await sql.prepare('SELECT id FROM discovery_jobs LIMIT 1').execute();
    return 'Version-bound candidates and discovery job storage are available.';
  });
  await check('Registry source', async () => {
    const config = await getValidatedConfig();
    const page = await getPageWithVersion(config.siteRegistryPageId);
    if (!page.version || typeof page.content !== 'string') {
      return { ok: false, detail: 'The saved registry source returned incomplete page evidence.' };
    }
    return 'Read the current registry revision as the current user.';
  });
  await check('Teamwork Graph', async () => {
    const config = await getValidatedConfig();
    const pages = await getLinkedConfluencePages(config.siteRegistryPageId, context.cloudId);
    if (!Array.isArray(pages)) {
      return { ok: false, detail: 'Teamwork Graph returned an incomplete links response.' };
    }
    if (!pages.every(page => page && typeof page.id === 'string' && page.id.trim())) {
      return { ok: false, detail: 'Teamwork Graph returned an incomplete linked-page item.' };
    }
    accessibleGraphPageIds = new Set(pages.map(page => page.id));
    if (!pages.length) {
      return { ok: false, detail: 'Live traversal returned 0 accessible linked pages. Check source relationships and granted scopes.' };
    }
    return `Live traversal returned ${pages.length} accessible linked pages.`;
  });
  await check('LLM model catalog', async () => {
    const models = await list();
    if (!models || !Array.isArray(models.models)) {
      return { ok: false, detail: 'Model catalog returned an incomplete response.' };
    }
    const active = models.models.filter(m => m.status === 'active');
    if (!active.length) return { ok: false, detail: 'No active models available.' };
    return `${active.length} active models available. Run discovery on a Jira issue to verify inference.`;
  });
  await check('Source-verified registration', async () => {
    const config = await getValidatedConfig();
    return findSourceVerifiedRegistrations(config.siteRegistryPageId, accessibleGraphPageIds);
  });

  return { checkedAt: new Date().toISOString(), checks };
}
