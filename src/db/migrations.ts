/**
 * @module migrations
 * @description Schema migration runner applying Forge SQL DDL statements.
 * Uses chained migrationRunner.enqueue(...).run() without runtime fs.readFileSync or sql.executeDDL fallback.
 */

import { migrationRunner } from '@forge/sql';
import { DDL_STATEMENTS, SCHEMA_VERSION } from './schema';
import { DISCOVERY_JOBS_DDL } from './discovery-jobs';

/**
 * Applies database DDL statements using chained migrationRunner.enqueue(...).run().
 * Called ONLY from the install and upgrade trigger handlers.
 */
export async function runMigrations(): Promise<{ success: boolean; appliedCount: number; errors: string[] }> {
  try {
    let runner = migrationRunner;
    for (let i = 0; i < DDL_STATEMENTS.length; i++) {
      const stepName = `${SCHEMA_VERSION}_step_${i + 1}`;
      runner = runner.enqueue(stepName, DDL_STATEMENTS[i]);
    }
    runner = runner.enqueue('v2_discovery_jobs', DISCOVERY_JOBS_DDL);
    runner = runner.enqueue('v3_candidate_deployment', 'ALTER TABLE change_intents ADD COLUMN deployment_id VARCHAR(128) NULL');
    runner = runner.enqueue('v3_candidate_baseline', 'ALTER TABLE change_intents ADD COLUMN baseline_evidence_id VARCHAR(128) NULL');
    runner = runner.enqueue('v4_needs_review_intake', `CREATE TABLE IF NOT EXISTS needs_review_intake (
      id VARCHAR(128) PRIMARY KEY,
      jira_issue_id VARCHAR(128) NOT NULL,
      jira_issue_key VARCHAR(128) NOT NULL,
      project_key VARCHAR(128) NOT NULL,
      content_fingerprint VARCHAR(128) NULL,
      event_revision VARCHAR(128) NULL,
      event_timestamp VARCHAR(128) NOT NULL,
      issue_state VARCHAR(128) NULL,
      lifecycle_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      checked_by VARCHAR(128) NULL,
      checked_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_needs_review_issue (jira_issue_id),
      INDEX idx_needs_review_status (lifecycle_status),
      INDEX idx_needs_review_timestamp (event_timestamp)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const applied = await runner.run();
    return {
      success: true,
      appliedCount: applied ? applied.length : DDL_STATEMENTS.length,
      errors: [],
    };
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('[ANDON Migration Error]', errorMsg);
    return {
      success: false,
      appliedCount: 0,
      errors: [errorMsg],
    };
  }
}
