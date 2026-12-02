export type NeedsReviewLifecycle = 'pending' | 'checked' | 'checked_unknown';

export interface NeedsReviewRow {
  id: string;
  issueId: string;
  issueKey: string;
  projectKey: string;
  fingerprint: string | null;
  revision: string | null;
  eventTimestamp: string;
  issueState: string | null;
  lifecycleStatus: NeedsReviewLifecycle;
  checkedAt: string | null;
}

export interface NeedsReviewInboxResponse {
  enabled: boolean;
  projectKey: string | null;
  rows: NeedsReviewRow[];
  truncated: boolean;
}

export function lifecycleLabel(status: NeedsReviewLifecycle): string {
  if (status === 'pending') return 'Awaiting check';
  return status === 'checked_unknown' ? 'Checked · unknown' : 'Checked';
}

export function lifecycleTone(status: NeedsReviewLifecycle): 'warn' | 'ok' {
  return status === 'pending' ? 'warn' : 'ok';
}

export function formatEventTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleString();
}
