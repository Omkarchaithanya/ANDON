import { readJob, completeJob } from '../db/discovery-jobs';
import { extractChangeAttributes, resolveActiveModel } from '../services/llm.service';

// Only server-persisted text is processed. No user-context source API runs unattended.
export async function processQueueEvent(event: { body?: { jobId?: string } }) {
  const id = event.body?.jobId;
  if (!id) throw new Error('Discovery job ID is required.');
  const job = await readJob(id);
  if (!job || job.status === 'completed') return;
  if (!job.input_text) throw new Error('Discovery job input is unavailable.');
  try {
    const model = await resolveActiveModel();
    const extraction = await extractChangeAttributes(job.input_text, model);
    await completeJob(id, { extraction, model, fingerprint: job.fingerprint });
  } catch (err) {
    console.error('discovery_extraction_failed', { jobId: id, errorType: err instanceof Error ? err.name : 'unknown' });
    await completeJob(id, { error: 'Extraction could not produce a verified candidate. Check model availability and source wording.' });
  }
}
