import { runMigrations } from '../db/migrations';
import { expireJobs } from '../db/discovery-jobs';
export async function onMaintenance() {
  const result = await runMigrations();
  if (!result.success) throw new Error('Schema maintenance failed; inspect migration logs.');
  await expireJobs();
}
