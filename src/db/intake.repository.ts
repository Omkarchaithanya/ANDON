import { sql } from '@forge/sql';
import { createHash } from 'crypto';

export type IntakeLifecycleStatus = 'pending' | 'checked' | 'checked_unknown';
export type IntakeCompletionStatus = 'checked' | 'checked_unknown';

export const INTAKE_RETENTION_DAYS = 30;
export const INTAKE_MAX_ROWS = 500;

export interface NeedsReviewIntakeEvent {
  jiraIssueId: string;
  jiraIssueKey: string;
  projectKey: string;
  contentFingerprint?: string | null;
  eventRevision?: string | null;
  eventTimestamp: string;
  issueState?: string | null;
}

export interface NeedsReviewIntakeRow {
  id: string;
  jira_issue_id: string;
  jira_issue_key: string;
  project_key: string;
  content_fingerprint: string | null;
  event_revision: string | null;
  event_timestamp: string;
  issue_state: string | null;
  lifecycle_status: IntakeLifecycleStatus;
  checked_by: string | null;
  checked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IntakeUpsertResult {
  row: NeedsReviewIntakeRow;
  changed: boolean;
  duplicate: boolean;
}

const ROW_COLUMNS = [
  'id', 'jira_issue_id', 'jira_issue_key', 'project_key', 'content_fingerprint',
  'event_revision', 'event_timestamp', 'issue_state', 'lifecycle_status',
  'checked_by', 'checked_at', 'created_at', 'updated_at',
];

async function executeSql(query: string, params: any[] = []): Promise<any> {
  const statement = sql.prepare(query);
  if (params.length) statement.bindParams(...params);
  return statement.execute();
}

function mapRow(row: any): NeedsReviewIntakeRow {
  if (Array.isArray(row)) {
    const mapped: Record<string, unknown> = {};
    ROW_COLUMNS.forEach((column, index) => { mapped[column] = row[index]; });
    return mapped as unknown as NeedsReviewIntakeRow;
  }
  return row as NeedsReviewIntakeRow;
}

function stableId(issueId: string): string {
  return createHash('sha256').update(`needs-review-intake:${issueId}`).digest('hex');
}

function sameNullable(left: string | null | undefined, right: string | null | undefined): boolean {
  return (left || null) === (right || null);
}

function isOlderEvent(incoming: string, existing: string): boolean {
  const incomingMs = Date.parse(incoming);
  const existingMs = Date.parse(existing);
  return Number.isFinite(incomingMs) && Number.isFinite(existingMs) && incomingMs < existingMs;
}

function sameRevision(input: NeedsReviewIntakeEvent, row: NeedsReviewIntakeRow): boolean {
  return Boolean(input.eventRevision && row.event_revision === input.eventRevision);
}

function sameFingerprint(input: NeedsReviewIntakeEvent, row: NeedsReviewIntakeRow): boolean {
  return Boolean(input.contentFingerprint && row.content_fingerprint === input.contentFingerprint);
}

function retentionCutoff(now = new Date()): string {
  return new Date(now.getTime() - INTAKE_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** Enforces finite durable retention, not merely a bounded reader scan. */
export async function pruneNeedsReviewIntake(now = new Date()): Promise<void> {
  await executeSql('DELETE FROM needs_review_intake WHERE event_timestamp < ?', [retentionCutoff(now)]);
  const overflow = await executeSql(
    `SELECT id, event_timestamp FROM needs_review_intake ORDER BY event_timestamp DESC, id DESC LIMIT ${INTAKE_MAX_ROWS + 1}`
  );
  const boundary = overflow.rows?.[INTAKE_MAX_ROWS];
  if (!boundary) return;
  const id = Array.isArray(boundary) ? boundary[0] : boundary.id;
  const timestamp = Array.isArray(boundary) ? boundary[1] : boundary.event_timestamp;
  if (typeof id !== 'string' || typeof timestamp !== 'string') return;
  await executeSql(
    'DELETE FROM needs_review_intake WHERE event_timestamp < ? OR (event_timestamp = ? AND id <= ?)',
    [timestamp, timestamp, id]
  );
}

export async function getNeedsReviewIntakeById(id: string): Promise<NeedsReviewIntakeRow | null> {
  const result = await executeSql(`SELECT ${ROW_COLUMNS.join(', ')} FROM needs_review_intake WHERE id = ?`, [id]);
  return result.rows?.[0] ? mapRow(result.rows[0]) : null;
}

export async function getNeedsReviewIntakeByIssueId(issueId: string): Promise<NeedsReviewIntakeRow | null> {
  const result = await executeSql(`SELECT ${ROW_COLUMNS.join(', ')} FROM needs_review_intake WHERE jira_issue_id = ?`, [issueId]);
  return result.rows?.[0] ? mapRow(result.rows[0]) : null;
}

function metadataChanged(input: NeedsReviewIntakeEvent, row: NeedsReviewIntakeRow): boolean {
  return input.eventTimestamp !== row.event_timestamp || input.jiraIssueKey !== row.jira_issue_key ||
    input.projectKey !== row.project_key || input.issueState !== row.issue_state ||
    Boolean(input.eventRevision && input.eventRevision !== row.event_revision);
}

async function updateSameFingerprintMetadata(input: NeedsReviewIntakeEvent, row: NeedsReviewIntakeRow): Promise<any> {
  return executeSql(
    `UPDATE needs_review_intake
     SET jira_issue_key = ?, project_key = ?, event_revision = COALESCE(?, event_revision),
         event_timestamp = ?, issue_state = ?, updated_at = NOW()
     WHERE id = ? AND event_timestamp <= ? AND content_fingerprint = ?
       AND ((event_revision = ?) OR (event_revision IS NULL AND ? IS NULL))`,
    [input.jiraIssueKey, input.projectKey, input.eventRevision || null, input.eventTimestamp, input.issueState || null,
      row.id, input.eventTimestamp, row.content_fingerprint, row.event_revision, row.event_revision]
  );
}

async function updateChangedEvent(input: NeedsReviewIntakeEvent, row: NeedsReviewIntakeRow): Promise<any> {
  return executeSql(
    `UPDATE needs_review_intake
     SET jira_issue_key = ?, project_key = ?, content_fingerprint = ?, event_revision = ?,
         event_timestamp = ?, issue_state = ?, lifecycle_status = 'pending',
         checked_by = NULL, checked_at = NULL, updated_at = NOW()
     WHERE id = ? AND event_timestamp <= ?
       AND ((content_fingerprint = ?) OR (content_fingerprint IS NULL AND ? IS NULL))
       AND ((event_revision = ?) OR (event_revision IS NULL AND ? IS NULL))`,
    [input.jiraIssueKey, input.projectKey, input.contentFingerprint || null, input.eventRevision || null,
      input.eventTimestamp, input.issueState || null, row.id, input.eventTimestamp,
      row.content_fingerprint, row.content_fingerprint, row.event_revision, row.event_revision]
  );
}

/** Applies one event against a snapshot; at most one reread/reapply is allowed on a CAS race. */
async function applyExistingEvent(input: NeedsReviewIntakeEvent, snapshot: NeedsReviewIntakeRow, allowReapply: boolean): Promise<IntakeUpsertResult> {
  if (isOlderEvent(input.eventTimestamp, snapshot.event_timestamp) || sameRevision(input, snapshot)) {
    return { row: snapshot, changed: false, duplicate: true };
  }

  if (sameFingerprint(input, snapshot)) {
    if (!metadataChanged(input, snapshot)) return { row: snapshot, changed: false, duplicate: true };
    const result = await updateSameFingerprintMetadata(input, snapshot);
    if (result.rows?.affectedRows === 1) {
      const row = (await getNeedsReviewIntakeById(snapshot.id))!;
      await pruneNeedsReviewIntake();
      return { row, changed: true, duplicate: false };
    }
  } else {
    const result = await updateChangedEvent(input, snapshot);
    if (result.rows?.affectedRows === 1) {
      const row = (await getNeedsReviewIntakeById(snapshot.id))!;
      await pruneNeedsReviewIntake();
      return { row, changed: true, duplicate: false };
    }
  }

  if (allowReapply) {
    const latest = await getNeedsReviewIntakeByIssueId(input.jiraIssueId);
    if (latest && !isOlderEvent(input.eventTimestamp, latest.event_timestamp) && !sameRevision(input, latest)) {
      return applyExistingEvent(input, latest, false);
    }
    if (latest) return { row: latest, changed: false, duplicate: true };
  }
  const latest = await getNeedsReviewIntakeByIssueId(input.jiraIssueId);
  return { row: latest || snapshot, changed: false, duplicate: true };
}

/** Stores bounded metadata only; duplicate/reordered native events are idempotent. */
export async function upsertNeedsReviewIntakeEvent(input: NeedsReviewIntakeEvent): Promise<IntakeUpsertResult> {
  const existing = await getNeedsReviewIntakeByIssueId(input.jiraIssueId);
  if (existing) return applyExistingEvent(input, existing, true);

  const id = stableId(input.jiraIssueId);
  await executeSql(
    `INSERT INTO needs_review_intake
      (id, jira_issue_id, jira_issue_key, project_key, content_fingerprint, event_revision,
       event_timestamp, issue_state, lifecycle_status, checked_by, checked_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, NOW(), NOW())
     ON DUPLICATE KEY UPDATE id = id`,
    [id, input.jiraIssueId, input.jiraIssueKey, input.projectKey, input.contentFingerprint || null,
      input.eventRevision || null, input.eventTimestamp, input.issueState || null]
  );
  const row = (await getNeedsReviewIntakeById(id))!;
  await pruneNeedsReviewIntake();
  const exactEventSnapshot = row && row.event_timestamp === input.eventTimestamp
    && sameNullable(row.content_fingerprint, input.contentFingerprint);
  // A concurrent insert may have won with a newer row. Reapply once through the same CAS path.
  if (row && (isOlderEvent(input.eventTimestamp, row.event_timestamp) || (!exactEventSnapshot && sameRevision(input, row)))) {
    return { row, changed: false, duplicate: true };
  }
  if (row && (row.event_timestamp !== input.eventTimestamp || !sameNullable(row.content_fingerprint, input.contentFingerprint))) {
    return applyExistingEvent(input, row, false);
  }
  return { row, changed: true, duplicate: false };
}

export async function listNeedsReviewIntake(limit = 25): Promise<NeedsReviewIntakeRow[]> {
  const safeLimit = Math.min(Math.max(Number.isSafeInteger(limit) ? limit : 25, 1), 50);
  await pruneNeedsReviewIntake();
  const result = await executeSql(
    `SELECT ${ROW_COLUMNS.join(', ')} FROM needs_review_intake
     WHERE event_timestamp >= ? ORDER BY event_timestamp DESC, id DESC LIMIT ${safeLimit}`,
    [retentionCutoff()]
  );
  return (result.rows || []).map(mapRow);
}

/** Server-only exact completion after current-user discovery; no frontend mutation calls this. */
export async function completeNeedsReviewAfterDiscovery(
  issueId: string, expectedFingerprint: string | null, expectedRevision: string | null,
  accountId: string, completionStatus: IntakeCompletionStatus,
): Promise<boolean> {
  const current = await getNeedsReviewIntakeByIssueId(issueId);
  if (!current || !expectedFingerprint || !sameNullable(current.content_fingerprint, expectedFingerprint) || !sameNullable(current.event_revision, expectedRevision)) return false;
  const result = await executeSql(
    `UPDATE needs_review_intake
     SET lifecycle_status = ?, checked_by = ?, checked_at = NOW(), updated_at = NOW()
     WHERE jira_issue_id = ? AND content_fingerprint = ?
       AND ((event_revision = ?) OR (event_revision IS NULL AND ? IS NULL))
       AND lifecycle_status = 'pending'`,
    [completionStatus, accountId, issueId, expectedFingerprint, expectedRevision, expectedRevision]
  );
  return result.rows?.affectedRows === 1;
}
