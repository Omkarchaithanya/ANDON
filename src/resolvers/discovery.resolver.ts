import { ValidationError, AuthorizationError } from '../utils/errors';
import * as repository from '../db/repository';
import * as jira from '../services/jira.service';
import * as auth from '../services/authorization.service';
import * as access from '../services/access.service';
import { getValidatedConfig } from '../services/config.service';
import { computeJiraIssueFingerprint } from '../utils/content-fingerprint';
import { adfToPlainText } from '../utils/adf';
import { executeBoundedPipeline, PipelineStep } from '../agent/brain';
import { createJob, readJob } from '../db/discovery-jobs';
import { createHash, randomUUID } from 'crypto';
import { Queue } from '@forge/events';
import { DiscoveryStatus } from '../models/enums';
import * as comparison from '../services/scope-comparison.service';
import * as intakeRepository from '../db/intake.repository';

function issueReference(payload: any, context: any): string {
  const id = context?.extension?.issue?.id || context?.extension?.issue?.key || payload?.issueId || payload?.issueKey;
  if (typeof id !== 'string' || !id.trim()) throw new ValidationError('Open a Jira issue or enter an issue key to begin.');
  return id;
}

export async function handleGetDiscoveryContext(payload: any, context: any): Promise<any> {
  const user = await auth.getCurrentUser();
  const issue = await jira.getIssue(issueReference(payload, context));
  const fingerprint = computeJiraIssueFingerprint(issue.fields.summary, issue.fields.description);
  const changeIntents = [];
  for (const stored of await repository.getChangeIntentsByJiraIssueId(issue.id)) {
    try {
      const intent = await access.requireIntent(stored.id, user.accountId);
      if (intent.content_fingerprint !== fingerprint && intent.discovery_status === 'candidate') {
        await repository.updateChangeIntentStatus(intent.id, DiscoveryStatus.STALE);
        intent.discovery_status = DiscoveryStatus.STALE;
      }
      const deployment = await access.resolveIntentDeployment(intent);
      await access.requireDeployment(deployment.id, user.accountId);
      const zone = intent.zone_id ? await repository.getZoneById(intent.zone_id) : null;
      const evidence = access.selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(deployment.id));
      await access.requireEvidence(evidence, user.accountId);
      const condition = (evidence.declared_scope as any)?.conditions?.find((c: any) => c.attribute_name === intent.proposed_attribute);
      // Recompute the deterministic coverage verdict from the stored baseline so a
      // reloaded panel shows the same GAP/COVERED result as the run that created it.
      let coverageResult: string | null = null;
      try {
        if (intent.proposed_attribute && (evidence.declared_scope as any)?.conditions?.length) {
          coverageResult = comparison.evaluateCoverage({ attribute_name: intent.proposed_attribute, proposed_value: intent.proposed_value || '' }, evidence.declared_scope as any).result;
        }
      } catch { coverageResult = null; }
      changeIntents.push({ ...intent, coverageResult, deploymentId: deployment.id, zoneName: zone?.name, zone_name: zone?.name,
        deploymentIdentifier: deployment.deployment_identifier, deployment_identifier: deployment.deployment_identifier,
        currentValue: condition?.declared_value ?? condition?.attribute_value ?? null });
    } catch { /* A restricted or ambiguous candidate must not be disclosed. */ }
  }
  const config = await getValidatedConfig().catch(() => null);
  return { issue: { id: issue.id, key: issue.key, summary: issue.fields.summary, description: adfToPlainText(issue.fields.description), status: issue.fields.status?.name },
    location: null, effectiveDate: null, changeIntents, siteRegistryPageId: config?.siteRegistryPageId || null,
    defaultFollowupProjectKey: config?.defaultFollowupProjectKey || '', isConfigured: Boolean(config),
    graphContext: null, graphError: 'Graph is queried during discovery; no traversal has been verified by this context read.' };
}

export async function handleRunDiscovery(payload: any, context: any): Promise<any> {
  const user = await auth.getCurrentUser();
  const issue = await jira.getIssue(issueReference(payload, context));
  const fingerprint = computeJiraIssueFingerprint(issue.fields.summary, issue.fields.description);
  if (!payload?.jobId) {
    await getValidatedConfig();
    const text = [issue.fields.summary, adfToPlainText(issue.fields.description)].filter(Boolean).join('\n');
    if (text.length > 40000) throw new ValidationError('Work request exceeds the extraction limit. Shorten the description.');
    // Actor and revision scoped key prevents shared extraction results across permissions.
    const id = createHash('sha256').update(JSON.stringify([user.accountId, issue.id, fingerprint, payload?.retry === true ? randomUUID() : ''])).digest('hex');
    let job = await readJob(id);
    if (!job) {
      await createJob({ id, actor_id: user.accountId, issue_id: issue.id, fingerprint, input_text: text });
      job = await readJob(id);
    }
    if (job?.status === 'queued') {
      await new Queue({ key: 'andon-events' }).push({ body: { jobId: id }, concurrency: { key: id, limit: 1 } });
    }
    return { status: 'PENDING', jobId: id, reason: 'Extracting the work request using Forge LLM.' };
  }
  const job = await readJob(payload.jobId);
  if (!job || job.actor_id !== user.accountId || job.issue_id !== issue.id) throw new AuthorizationError('Discovery job is unavailable.');
  if (job.fingerprint !== fingerprint) throw new ValidationError('Ticket changed during discovery. Start a new run.');
  if (job.status !== 'completed') return { status: 'PENDING', jobId: job.id };
  const result = JSON.parse(job.result_json || '{}');
  if (result.error) return { status: 'UNKNOWN', stepReached: PipelineStep.INTAKE, reason: result.error, model: '', extraction: null, quoteVerified: false, linkedPageCount: 0, coverageResult: null, changeIntentId: null };
  const pipelineResult = await executeBoundedPipeline(issue.id, undefined, context?.cloudId, result);
  // Completion is only possible after this authorized, issue-context discovery run. Match both
  // fingerprint and revision so a reordered/newer event cannot be cleared by a stale result.
  await intakeRepository.completeNeedsReviewAfterDiscovery(
    issue.id,
    fingerprint,
    typeof issue.fields.updated === 'string' ? issue.fields.updated : null,
    user.accountId,
    pipelineResult.status === 'UNKNOWN' ? 'checked_unknown' : 'checked',
  );
  return pipelineResult;
}

export async function handleGetChangeIntent(payload: any, _context?: any) {
  if (typeof payload?.id !== 'string' || !payload.id) throw new ValidationError('Change intent ID is required.');
  const user = await auth.getCurrentUser();
  const intent = await access.requireIntent(payload.id, user.accountId);
  const dep = await access.resolveIntentDeployment(intent);
  await access.requireDeployment(dep.id, user.accountId);
  return intent;
}
