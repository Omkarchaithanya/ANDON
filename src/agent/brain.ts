import { extractChangeAttributes, ExtractedChange, resolveActiveModel } from '../services/llm.service';
import { getLinkedConfluencePages } from '../services/teamwork-graph.service';
import { getPageWithVersion } from '../services/confluence.service';
import { verifyExactQuote } from '../utils/quote-verifier';
import { evaluateCoverage } from '../services/scope-comparison.service';
import { getIssue } from '../services/jira.service';
import { DeclaredScope } from '../models/entities';
import { DiscoveryStatus } from '../models/enums';
import { computeJiraIssueFingerprint } from '../utils/content-fingerprint';
import { adfToPlainText } from '../utils/adf';
import { getValidatedConfig } from '../services/config.service';
import { selectCurrentEvidence } from '../services/access.service';
import * as repository from '../db/repository';
import { createHash } from 'crypto';

export enum PipelineStep { INTAKE = 'INTAKE', CONTEXT = 'CONTEXT', GROUND = 'GROUND', COMPARE = 'COMPARE', PACKAGE = 'PACKAGE' }
export interface PipelineResult {
  status: 'COMPLETED' | 'UNKNOWN' | 'NO_CHANGE_FOUND'; stepReached: PipelineStep; reason?: string; model: string;
  extraction: { attribute: string | null; proposedValue: string | null; location: string | null; quote: string | null } | null;
  baselineQuote?: string | null;
  quoteVerified: boolean; linkedPageCount: number; coverageResult: string | null; changeIntentId: string | null;
  details?: Record<string, unknown>;
}

export async function executeBoundedPipeline(
  issueKeyOrId: string, preloadedGraphPages?: Array<{ id: string; title: string }>, cloudId?: string,
  preloadedExtraction?: { extraction: ExtractedChange; model: string; fingerprint: string },
): Promise<PipelineResult> {
  const result: PipelineResult = { status: 'UNKNOWN', stepReached: PipelineStep.INTAKE, model: preloadedExtraction?.model || '',
    extraction: null, quoteVerified: false, linkedPageCount: 0, coverageResult: null, changeIntentId: null };
  try {
    const issue = await getIssue(issueKeyOrId);
    const text = [issue.fields.summary, adfToPlainText(issue.fields.description)].filter(Boolean).join('\n');
    const fingerprint = computeJiraIssueFingerprint(issue.fields.summary, issue.fields.description);
    if (preloadedExtraction && preloadedExtraction.fingerprint !== fingerprint) throw new Error('Ticket changed during extraction. Run discovery again.');
    const extraction = preloadedExtraction?.extraction || await extractChangeAttributes(text);
    result.model = preloadedExtraction?.model || await resolveActiveModel();
    result.extraction = { attribute: extraction.attribute, proposedValue: extraction.proposedValue, location: extraction.location, quote: extraction.valueQuote };
    if (!extraction.attribute || !extraction.proposedValue) {
      result.reason = 'No grounded physical condition change was extracted. Clarify the work request.';
      return result;
    }
    result.stepReached = PipelineStep.GROUND;
    if (!extraction.valueQuote || !verifyExactQuote(text, extraction.valueQuote).verified || !extraction.location || !verifyExactQuote(text, extraction.location).verified) {
      throw new Error('The proposed value and location must be grounded in the ticket.');
    }
    result.quoteVerified = true;
    result.stepReached = PipelineStep.CONTEXT;
    const config = await getValidatedConfig();
    // Independent current-user reads overlap; both must succeed before proceeding.
    const [registryPage, linked] = await Promise.all([
      getPageWithVersion(config.siteRegistryPageId),
      preloadedGraphPages ? Promise.resolve(preloadedGraphPages) : getLinkedConfluencePages(config.siteRegistryPageId, cloudId),
    ]);
    result.linkedPageCount = linked.length;
    if (!linked.length) throw new Error('Graph returned nothing. That is not the same as no relationship.');
    const site = await repository.getSiteByConfluencePageId(config.siteRegistryPageId);
    if (!site || !verifyExactQuote(registryPage.content, extraction.location).verified) throw new Error('Location is not verified in the configured site registry.');
    const zones = (await repository.getZonesBySiteId(site.id)).filter(z => z.name.normalize('NFKC').toLowerCase() === extraction.location!.normalize('NFKC').trim().toLowerCase());
    if (zones.length !== 1) throw new Error('Location mapping is missing or ambiguous. Configure a unique zone.');
    const deployments = (await repository.getDeploymentsByZoneId(zones[0].id)).filter(d => d.status === 'active');
    if (deployments.length !== 1) throw new Error('Zone mapping must identify exactly one active deployment.');
    const deployment = deployments[0];
    const evidence = selectCurrentEvidence(await repository.getEvidenceRevisionsByDeploymentId(deployment.id));
    if (!evidence.confluence_page_id || !linked.some(p => p.id === evidence.confluence_page_id)) throw new Error('The baseline is not linked from the registry in the accessible live graph.');
    result.stepReached = PipelineStep.GROUND;
    const baseline = await getPageWithVersion(evidence.confluence_page_id);
    if (baseline.version !== evidence.confluence_page_version || !evidence.source_quoted_text || !verifyExactQuote(baseline.content, evidence.source_quoted_text).verified) {
      throw new Error('Baseline revision or quote changed. Publish a reviewed current baseline.');
    }
    const scope = evidence.declared_scope as DeclaredScope;
    const condition = scope.conditions?.find(c => c.attribute_name === extraction.attribute);
    const provenance = (evidence.metadata?.conditions as Array<{ attribute_name: string; quoted_text: string }> | undefined)?.find(c => c.attribute_name === extraction.attribute);
    if (!condition || !provenance?.quoted_text || !verifyExactQuote(baseline.content, provenance.quoted_text).verified) throw new Error('Condition has no verified baseline provenance. Republish the baseline.');
    result.stepReached = PipelineStep.COMPARE;
    const coverage = evaluateCoverage({ attribute_name: extraction.attribute, proposed_value: extraction.proposedValue }, scope);
    result.coverageResult = coverage.result;
    if (coverage.result === 'unknown') throw new Error(coverage.explanation);
    result.stepReached = PipelineStep.PACKAGE;
    const key = createHash('sha256').update(JSON.stringify([issue.id, fingerprint, site.id, zones[0].id, deployment.id, evidence.id, extraction.attribute, extraction.proposedValue])).digest('hex');
    const existing = await repository.getChangeIntentByIdempotencyKey(key);
    if (existing && ['stale', 'dismissed'].includes(existing.discovery_status)) throw new Error('This source revision was already dismissed or invalidated. Update the source before creating a new candidate.');
    const candidate = existing || await repository.insertChangeIntent({
      jira_issue_id: issue.id, jira_issue_key: issue.key, site_id: site.id, zone_id: zones[0].id,
      deployment_id: deployment.id, baseline_evidence_id: evidence.id,
      proposed_attribute: extraction.attribute, proposed_value: extraction.proposedValue, effective_date: extraction.timing || null,
      source_quoted_text: extraction.valueQuote, content_fingerprint: fingerprint, discovery_status: DiscoveryStatus.CANDIDATE,
      idempotency_key: key,
    });
    return { ...result, status: 'COMPLETED', reason: 'Source-grounded candidate ready for human review.', changeIntentId: candidate.id,
      baselineQuote: evidence.source_quoted_text };
  } catch (err) {
    return { ...result, status: 'UNKNOWN', reason: err instanceof Error ? err.message : 'Discovery could not verify the required sources.' };
  }
}
