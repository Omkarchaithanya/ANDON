import { computeJiraIssueFingerprint } from '../utils/content-fingerprint';
import * as configService from './config.service';
import * as intakeRepository from '../db/intake.repository';

export interface IntakeIngestResult {
  accepted: boolean;
  reason?: 'disabled' | 'outside_project' | 'incomplete_event' | 'recorded';
  changed?: boolean;
  duplicate?: boolean;
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim();
}

function normaliseTimestamp(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  return undefined;
}

function boundedState(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  return value.trim().slice(0, 128);
}

function readProjectKey(event: any): string | undefined {
  return firstString(
    event?.issue?.fields?.project?.key,
    event?.issue?.project?.key,
    event?.project?.key,
    event?.projectKey,
  )?.toUpperCase();
}

function readIssueId(event: any): string | undefined {
  return firstString(event?.issue?.id, event?.issueId);
}

function readIssueKey(event: any): string | undefined {
  return firstString(event?.issue?.key, event?.issueKey);
}

function readIssueState(event: any): string | null {
  return boundedState(
    event?.issue?.fields?.status?.name ??
    event?.issue?.status?.name ??
    event?.issue?.state ??
    event?.state
  );
}

function readRevision(event: any): string | null {
  return firstString(
    event?.issue?.fields?.updated,
    event?.issue?.updated,
    event?.issue?.version,
    event?.revision,
    event?.issueRevision,
  )?.slice(0, 128) || null;
}

/**
 * Native event path: no Jira/Graph/LLM calls, and no issue text is persisted. Complete
 * summary/description payloads are reduced to a one-way fingerprint before storage.
 */
export async function ingestJiraEvent(event: any): Promise<IntakeIngestResult> {
  const configuredProject = await configService.getNeedsReviewIntakeProjectKey();
  if (!configuredProject) return { accepted: false, reason: 'disabled' };

  const projectKey = readProjectKey(event);
  if (!projectKey || projectKey !== configuredProject) {
    return { accepted: false, reason: 'outside_project' };
  }

  const jiraIssueId = readIssueId(event);
  const jiraIssueKey = readIssueKey(event);
  const eventTimestamp = normaliseTimestamp(
    event?.timestamp ?? event?.eventTimestamp ?? event?.eventTime ?? event?.created
  );
  if (!jiraIssueId || !jiraIssueKey || !eventTimestamp) {
    return { accepted: false, reason: 'incomplete_event' };
  }

  const summaryValue = event?.issue?.fields?.summary ?? event?.issue?.summary;
  const hasSummary = typeof summaryValue === 'string' && summaryValue.trim().length > 0;
  const hasDescription = Object.prototype.hasOwnProperty.call(event?.issue?.fields || {}, 'description') ||
    Object.prototype.hasOwnProperty.call(event?.issue || {}, 'description');
  let contentFingerprint: string | null = null;
  if (hasSummary && hasDescription) {
    const summary = summaryValue;
    const description = event?.issue?.fields?.description ?? event?.issue?.description;
    // Convert only in memory. The source text is never written to the intake table.
    contentFingerprint = computeJiraIssueFingerprint(summary, description);
  }

  const result = await intakeRepository.upsertNeedsReviewIntakeEvent({
    jiraIssueId,
    jiraIssueKey,
    projectKey,
    contentFingerprint,
    eventRevision: readRevision(event),
    eventTimestamp,
    issueState: readIssueState(event),
  });
  return { accepted: true, reason: 'recorded', changed: result.changed, duplicate: result.duplicate };
}

export async function getNeedsReviewIntakeProjectKey(): Promise<string> {
  return configService.getNeedsReviewIntakeProjectKey();
}
