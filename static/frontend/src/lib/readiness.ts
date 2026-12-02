export interface DiagnosticCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DiagnosticResult {
  checkedAt: string;
  checks: DiagnosticCheck[];
}

export interface SavedConfiguration {
  siteRegistryPageId: string;
  defaultFollowupProjectKey: string;
  reviewerPolicyMode: 'configured_list' | 'owner_only';
  allowedReviewerCount: number;
}

export const REQUIRED_DIAGNOSTIC_CHECK_NAMES = [
  'Saved configuration',
  'Database schema',
  'Registry source',
  'Teamwork Graph',
  'LLM model catalog',
  'Source-verified registration',
] as const;

export function isDiagnosticResult(value: unknown): value is DiagnosticResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const result = value as Partial<DiagnosticResult>;
  if (typeof result.checkedAt !== 'string' || Number.isNaN(Date.parse(result.checkedAt))) return false;
  if (!Array.isArray(result.checks) || result.checks.length !== REQUIRED_DIAGNOSTIC_CHECK_NAMES.length) return false;
  const names = new Set<string>();
  return result.checks.every((check, index) => {
    if (!check || typeof check !== 'object' || Array.isArray(check)) return false;
    const candidate = check as Partial<DiagnosticCheck>;
    if (
      typeof candidate.name !== 'string' || candidate.name !== REQUIRED_DIAGNOSTIC_CHECK_NAMES[index] || names.has(candidate.name) ||
      typeof candidate.ok !== 'boolean' || typeof candidate.detail !== 'string' || !candidate.detail.trim()
    ) return false;
    names.add(candidate.name);
    return true;
  });
}

export function savedConfigurationReady(configuration: SavedConfiguration | null): boolean {
  if (!configuration) return false;
  if (!/^\d+$/.test(configuration.siteRegistryPageId?.trim() ?? '') ||
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(configuration.defaultFollowupProjectKey?.trim() ?? '')) return false;
  return configuration.reviewerPolicyMode === 'owner_only' || (configuration.reviewerPolicyMode === 'configured_list' && configuration.allowedReviewerCount > 0);
}
