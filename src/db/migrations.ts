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
