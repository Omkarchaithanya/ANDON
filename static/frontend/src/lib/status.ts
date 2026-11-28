/**
 * @file status.ts
 * @description Maps ANDON's real review states onto the industrial colour convention used by
 * the Hyperfab-style console: green = covered by evidence, amber = needs human attention,
 * red = confirmed coverage gap or unavailable source, grey = unknown / not evaluated.
 * Neutral teal is used for registered deployments with no candidate from the current request;
 * it intentionally does NOT mean "safe" — ANDON never certifies physical safety.
 */
export type Tone = 'ok' | 'warn' | 'crit' | 'unknown' | 'idle';

export const TONE_LABEL: Record<Tone, string> = {
  ok: 'Covered by baseline',
  warn: 'Needs review',
  crit: 'Coverage gap',
  unknown: 'Unknown',
  idle: 'No candidate',
};

/** Tone for a coverage result string returned by the backend (gap / covered / unknown). */
export function coverageTone(result?: string | null): Tone | null {
  const value = (result || '').toLowerCase();
  if (value === 'gap') return 'crit';
  if (value === 'covered') return 'ok';
  if (value === 'unknown') return 'unknown';
  return null;
}

/** Tone for a candidate discovery status. */
export function candidateTone(status?: string | null): Tone {
  switch ((status || '').toUpperCase()) {
    case 'CANDIDATE':
    case 'CONFIRMING':
    case 'CONFIRMED':
    case 'STALE':
      return 'warn';
    case 'DISMISSED':
      return 'idle';
    default:
      return 'unknown';
  }
}

/** Most severe tone wins when several candidates touch the same deployment. */
const SEVERITY: Tone[] = ['idle', 'ok', 'unknown', 'warn', 'crit'];
export function worstTone(tones: Tone[]): Tone {
  return tones.reduce<Tone>((worst, tone) => (SEVERITY.indexOf(tone) > SEVERITY.indexOf(worst) ? tone : worst), 'idle');
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

/** Share of registered baseline conditions that carry a verbatim source quote (0..100). */
export function quotedShare(conditions?: Array<{ quotedText?: string }>): number | null {
  if (!conditions || conditions.length === 0) return null;
  const quoted = conditions.filter(c => (c.quotedText || '').trim().length > 0).length;
  return Math.round((quoted / conditions.length) * 100);
}
