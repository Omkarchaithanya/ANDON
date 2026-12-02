import { ActionType, DeploymentStatus, EvidenceStatus, EvidenceType, SourceType, ZoneType } from '../models/enums';
import { ValidationError } from '../utils/errors';
import * as repository from '../db/repository';
import * as auth from '../services/authorization.service';
import * as configService from '../services/config.service';
import { getPageWithVersion } from '../services/confluence.service';
import { requireAdministrator, requireSource, isAdministrator, requireIntent, requireDeployment } from '../services/access.service';
import { verifyExactQuote } from '../utils/quote-verifier';
import { defaultConditionRegistry } from '../domain/condition-registry';
import { verifyRegistryMembership } from '../services/review-integrity.service';
import { z } from 'zod';

export async function handleGetAppConfig(_payload: any, _context: any) {
  const user = await auth.getCurrentUser();
  const admin = await isAdministrator();
  return {
    user, isAdministrator: admin,
    siteRegistryPageId: await repository.getAppConfig('SITE_REGISTRY_PAGE_ID') || '',
    defaultFollowupProjectKey: await repository.getAppConfig('DEFAULT_FOLLOWUP_PROJECT_KEY') || '',
    needsReviewIntakeProjectKey: await repository.getAppConfig('NEEDS_REVIEW_INTAKE_PROJECT_KEY') || '',
    environment: await repository.getAppConfig('ENVIRONMENT') || 'production',
    reviewerPolicy: admin ? await auth.getReviewerPolicy() : undefined,
  };
}

export async function handleUpdateAppConfig(payload: any, _context: any) {
  const user = await requireAdministrator();
  const { siteRegistryPageId, defaultFollowupProjectKey, needsReviewIntakeProjectKey, reviewerPolicy, environment } = payload || {};
  if (siteRegistryPageId) await requireSource(user.accountId, SourceType.CONFLUENCE_PAGE, siteRegistryPageId);
  await configService.updateConfiguration({ siteRegistryPageId, defaultFollowupProjectKey, needsReviewIntakeProjectKey, environment,
    reviewerPolicyMode: reviewerPolicy?.mode, allowedReviewerAccountIds: reviewerPolicy?.allowed_account_ids });
  await repository.insertAuditLog({ action_type: ActionType.CONFIG_UPDATED, entity_type: 'app_config', entity_id: 'settings', actor_account_id: user.accountId });
  return { success: true };
}

export async function handleGetSiteRegistry(_payload: any, _context: any) {
  const user = await auth.getCurrentUser();
  const pageId = await repository.getAppConfig('SITE_REGISTRY_PAGE_ID');
  if (!pageId) return { rows: [] };
  await requireSource(user.accountId, SourceType.CONFLUENCE_PAGE, pageId);
  const site = await repository.getSiteByConfluencePageId(pageId);
  if (!site) return { rows: [] };
  const zones = await repository.getZonesBySiteId(site.id);
  const rows: any[] = [];
  for (const zone of zones) {
    for (const dep of await repository.getDeploymentsByZoneId(zone.id)) {
      if (!dep.confluence_page_id || !(await auth.canAccessSource(user.accountId, SourceType.CONFLUENCE_PAGE, dep.confluence_page_id))) continue;
      const current = (await repository.getEvidenceRevisionsByDeploymentId(dep.id)).filter(e => e.status === 'current');
      const evidence = current.length === 1 ? current[0] : null;
      if (evidence?.confluence_page_id && !(await auth.canAccessSource(user.accountId, SourceType.CONFLUENCE_PAGE, evidence.confluence_page_id))) continue;
      const conditions = (evidence?.metadata?.conditions || []) as Array<{ attribute_name: string; attribute_value: string; quoted_text: string }>;
      rows.push({ zoneId: zone.id, zoneName: zone.name, zoneType: zone.zone_type, deploymentId: dep.id,
        deploymentIdentifier: dep.deployment_identifier, baselinePageId: evidence?.confluence_page_id || null,
        baselineVersion: evidence?.confluence_page_version || null, sensorRig: dep.metadata?.sensorRig || null,
        baselineStatus: evidence ? 'current' : 'unknown',
        conditions: conditions.map(c => ({ attributeName: c.attribute_name, attributeValue: c.attribute_value, quotedText: c.quoted_text, pageId: evidence?.confluence_page_id })) });
    }
  }
  return { rows };
}

const registrationSchema = z.object({
  siteName: z.string().trim().min(1).max(255), zoneName: z.string().trim().min(1).max(255),
  zoneType: z.nativeEnum(ZoneType).default(ZoneType.AISLE),
  deploymentIdentifier: z.string().trim().min(1).max(128),
  ownerAccountId: z.string().trim().max(128).optional(),
  confluenceCommissioningPageId: z.string().regex(/^\d+$/),
  conditions: z.array(z.object({ attribute_name: z.string().trim().min(1), attribute_value: z.string().trim().min(1),
    quoted_text: z.string().trim().min(1).max(10000) })).min(1).max(30),
  commissioningSummary: z.string().trim().min(1).max(10000),
}).strict();

export async function handleRegisterDeployment(payload: any, context: any) {
  const user = await requireAdministrator();
  const parsed = registrationSchema.safeParse(payload);
  if (!parsed.success) throw new ValidationError(parsed.error.issues.map(i => i.path.join('.') + ': ' + i.message).join('; '));
  const input = parsed.data;
  const config = await configService.getValidatedConfig();
  const registryPage = await getPageWithVersion(config.siteRegistryPageId);
  if (!verifyExactQuote(registryPage.content, input.zoneName).verified) throw new ValidationError('Zone name must occur verbatim in the configured registry.');
  const page = await getPageWithVersion(input.confluenceCommissioningPageId);
  if (!page.version || !verifyExactQuote(page.content, input.commissioningSummary).verified) throw new ValidationError('Commissioning summary must quote the current source verbatim.');
  await verifyRegistryMembership(config.siteRegistryPageId, input.confluenceCommissioningPageId, context?.cloudId);
  const names = new Set<string>();
  for (const condition of input.conditions) {
    const value = defaultConditionRegistry.resolveAllowedValue(condition.attribute_name, condition.attribute_value);
    if (!value || names.has(condition.attribute_name)) throw new ValidationError('Conditions must have unique supported attributes and allowed values.');
    condition.attribute_value = value;
    names.add(condition.attribute_name);
    if (!verifyExactQuote(page.content, condition.quoted_text).verified) throw new ValidationError('Every condition must have a verified source quote.');
  }
  // Stable keys make retries of partially completed onboarding safe.
  const site = await repository.getSiteByConfluencePageId(config.siteRegistryPageId) || await repository.insertSite({
    name: input.siteName, confluence_page_id: config.siteRegistryPageId, confluence_page_version: registryPage.version, metadata: { registeredBy: user.accountId } });
  const zone = await repository.getZoneByNameAndSiteId(input.zoneName, site.id) || await repository.insertZone({
    site_id: site.id, name: input.zoneName, zone_type: input.zoneType, confluence_page_id: config.siteRegistryPageId });
  const existing = (await repository.getDeploymentsByZoneId(zone.id)).filter(d => d.deployment_identifier === input.deploymentIdentifier);
  const deployment = existing[0] || await repository.insertDeployment({
    zone_id: zone.id, deployment_identifier: input.deploymentIdentifier, confluence_page_id: input.confluenceCommissioningPageId,
    confluence_page_version: page.version, owner_account_id: input.ownerAccountId || user.accountId, status: DeploymentStatus.ACTIVE });
  if (deployment.confluence_page_id !== input.confluenceCommissioningPageId) throw new ValidationError('A deployment cannot silently change its source page. Register a distinct deployment.');
  const evidence = await repository.insertEvidenceRevision({
    deployment_id: deployment.id, evidence_type: EvidenceType.COMMISSIONING,
    confluence_page_id: input.confluenceCommissioningPageId, confluence_page_version: page.version,
    source_quoted_text: input.commissioningSummary,
    declared_scope: { conditions: input.conditions.map(c => ({ attribute_name: c.attribute_name, declared_value: c.attribute_value })), zone_id: zone.id },
    approved_by: user.accountId, approved_at: new Date().toISOString(), status: EvidenceStatus.SUPERSEDED,
    metadata: { conditions: input.conditions },
  });
  // One statement publishes a baseline and supersedes every prior baseline.
  await repository.publishEvidence(deployment.id, evidence.id);
  await repository.insertAuditLog({ action_type: ActionType.CONFIG_UPDATED, entity_type: 'deployment', entity_id: deployment.id, actor_account_id: user.accountId, detail: { evidenceId: evidence.id, sourceVersion: page.version } });
  return { success: true, deploymentId: deployment.id, evidenceId: evidence.id, message: 'Source-verified baseline published.' };
}

export async function handleGetAssessmentHistory(payload?: any, _context?: any) {
  const user = await auth.getCurrentUser();
  if (payload?.entityType || payload?.entityId) {
    await requireAdministrator();
    return repository.getActionLogsByEntity(payload.entityType, payload.entityId);
  }
  const offset = payload?.offset ?? 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('Invalid history offset.');
  const page = await repository.getAllReviewDecisions(offset);
  const decisions = [];
  for (const review of page.slice(0, 20)) {
    try {
      const intent = await requireIntent(review.change_intent_id, user.accountId);
      const dep = await requireDeployment(review.deployment_id, user.accountId);
      if (review.evidence_revision_id) {
        const evidence = await repository.getEvidenceRevisionById(review.evidence_revision_id);
        await requireSource(user.accountId, SourceType.CONFLUENCE_PAGE, evidence?.confluence_page_id);
      }
      const zone = await repository.getZoneById(dep.zone_id);
      decisions.push({ id: review.id, issueKey: intent.jira_issue_key, workRequestKey: intent.jira_issue_key, zone: zone?.name,
        zoneName: zone?.name, deployment: dep.deployment_identifier, deploymentIdentifier: dep.deployment_identifier,
        coverage: review.coverage_result, coverageResult: review.coverage_result, reviewer: review.reviewer_account_id,
        reviewerAccountId: review.reviewer_account_id, followUpKey: review.followup_jira_issue_key,
        followupKey: review.followup_jira_issue_key, decisionStatus: review.review_status, timestamp: review.created_at, createdAt: review.created_at });
    } catch { /* Restricted or unavailable records are omitted, never partially disclosed. */ }
  }
  return { decisions, nextOffset: page.length > 20 ? offset + 20 : null };
}
