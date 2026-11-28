import { sql } from '@forge/sql';
export const DISCOVERY_JOBS_DDL = `CREATE TABLE IF NOT EXISTS discovery_jobs (
  id VARCHAR(128) PRIMARY KEY, actor_id VARCHAR(128) NOT NULL, issue_id VARCHAR(128) NOT NULL,
  fingerprint VARCHAR(128) NOT NULL, status VARCHAR(32) NOT NULL, input_text MEDIUMTEXT,
  result_json MEDIUMTEXT, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_job_age (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
export interface DiscoveryJob { id: string; actor_id: string; issue_id: string; fingerprint: string; status: string; input_text: string | null; result_json: string | null; created_at: string; updated_at: string }
export async function readJob(id: string): Promise<DiscoveryJob | null> {
  const result = await sql.prepare<DiscoveryJob>('SELECT * FROM discovery_jobs WHERE id = ?').bindParams(id).execute();
  return result.rows[0] || null;
}
export async function createJob(job: Pick<DiscoveryJob, 'id' | 'actor_id' | 'issue_id' | 'fingerprint' | 'input_text'>) {
  await sql.prepare("INSERT INTO discovery_jobs (id, actor_id, issue_id, fingerprint, status, input_text) VALUES (?, ?, ?, ?, 'queued', ?) ON DUPLICATE KEY UPDATE id = id")
    .bindParams(job.id, job.actor_id, job.issue_id, job.fingerprint, job.input_text).execute();
}
export async function completeJob(id: string, result: unknown) {
  await sql.prepare("UPDATE discovery_jobs SET status = 'completed', result_json = ?, input_text = NULL WHERE id = ? AND status = 'queued'")
    .bindParams(JSON.stringify(result), id).execute();
}
export async function expireJobs() {
  await sql.prepare('DELETE FROM discovery_jobs WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)').execute();
}
